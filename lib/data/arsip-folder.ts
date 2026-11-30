// lib/data/arsip-folder.ts — cron "rapikan arsip": lampiran tiap catatan dipindah ke folder catatannya di Drive terpusat
// (docs/konsep/bba/CONCEPT-bba-penawaran-master.md §5.1). Aturan murni: lib/shared/arsip-folder.ts.
//
// - Jalur Simpan tidak pernah menyentuh Drive; perapian menyusul tiap 10 menit, ≤ BATAS_LANGKAH_ARSIP tulisan per putaran.
// - Folder diingat lewat KUNCI catatan (`drive_folder_catatan`): nama berubah = diganti nama, induk berubah = dipindah.
// - Berkas yang sudah di tempatnya (`drive_arsip.folder_kunci`) tidak ditanyakan ulang ke Google → putaran kedua nol langkah.
// - Tidak pernah menghapus berkas. Berkas hilang/ditolak Drive dicatat di `drive_arsip.rapikan_galat` dan dilewati.
// - Hanya di mode folder induk: susunan per catatan milik Drive terpusat, bukan folder env lama.
// - Modul BARU yang menyimpan berkas WAJIB mendaftarkan penyedianya di `PENYEDIA_ARSIP` (aturan yang sama dengan `daftarLampiran`).
import { sql, queryMany, withTransaction, bulkInsert, type TxSql } from '@/lib/data/db';
import { acquireBludLock } from '@/lib/data/locks';
import { klaimArsipBba } from '@/lib/data/arsip-folder-bba';
import { klaimArsipUsulan, klaimArsipLkjip } from '@/lib/data/arsip-folder-usulan-lkjip';
import { pemilikDanPintasan, keadaanArsip, folderKlaim, BATAS_LANGKAH_ARSIP, BATAS_WAKTU_ARSIP_MS, type Klaim, type Segmen } from '@/lib/shared/arsip-folder';
import { buatFolderDrive, ubahNamaDrive, pindahkanDrive, buatPintasanDrive, aksesFolderDrive, kodeGalatDrive } from '@/lib/services/drive';
import { folderInduk, folderUntuk, type DriveTujuan } from '@/lib/services/drive-tujuan';
import { ringkasGalat } from '@/lib/services/drive-catatan';

/** Urutan = prioritas pemilik berkas lintas modul. */
export const PENYEDIA_ARSIP: ReadonlyArray<{ nama: string; klaim: () => Promise<Klaim[]> }> = [
  { nama: 'Buku Besar Aset', klaim: klaimArsipBba },
  { nama: 'Usulan', klaim: klaimArsipUsulan },
  { nama: 'LKJIP', klaim: klaimArsipLkjip },
];

export async function semuaKlaim(): Promise<Klaim[]> {
  return (await Promise.all(PENYEDIA_ARSIP.map(p => p.klaim()))).flat();
}

type BarisArsip = { file_id: string; folder_id: string | null; folder_kunci: string | null; rapikan_galat: string | null };
type BarisFolder = { kunci: string; folder_id: string; nama: string; induk_id: string };

const KUNCI_SIBUK = 3572;
/** Satu perapi pada satu waktu, TANPA menunggu (pola kunci pengirim laporan BBA): perapi kedua langsung "sibuk". */
async function kunciPerapi(tx: TxSql): Promise<boolean> {
  try {
    const ada = await tx`SELECT version FROM blud_locks WHERE entity = 'drive_arsip' AND key_id = 'rapikan' FOR UPDATE NOWAIT` as unknown[];
    if (ada.length === 0) await acquireBludLock(tx, 'drive_arsip', 'rapikan');
    return true;
  } catch (e) {
    if ((e as { errno?: number }).errno === KUNCI_SIBUK) return false;
    throw e;
  }
}

async function bacaArsip(ids: string[]): Promise<Map<string, BarisArsip>> {
  const m = new Map<string, BarisArsip>();
  for (let i = 0; i < ids.length; i += 500) {
    const potong = ids.slice(i, i + 500);
    for (const r of await queryMany<BarisArsip>(sql`SELECT file_id, folder_id, folder_kunci, rapikan_galat FROM drive_arsip WHERE file_id IN (${potong})`)) m.set(r.file_id, r);
  }
  return m;
}

export type HasilRapikan =
  | { status: 'belum-diatur' } | { status: 'sibuk' }
  | { status: 'selesai'; langkah: number; dipindah: number; pintasan: number; folder: number; galat: string[]; sisa: boolean };

export async function rapikanArsip(batas = BATAS_LANGKAH_ARSIP, batasWaktuMs = BATAS_WAKTU_ARSIP_MS): Promise<HasilRapikan> {
  const mulai = Date.now();
  if (!(await folderInduk()).id) return { status: 'belum-diatur' };
  return withTransaction(async ({ tx }) => {
    if (!(await kunciPerapi(tx))) return { status: 'sibuk' } as const;
    const peta = pemilikDanPintasan(await semuaKlaim());
    const ids = [...peta.keys()];
    const arsip = await bacaArsip(ids);
    // Berkas lama (sebelum manifest) dicatat dulu — tanpa baris, "sudah rapi" tidak bisa diingat.
    const tanpaBaris = ids.filter(id => !arsip.has(id));
    await bulkInsert('drive_arsip', ['tujuan', 'file_id', 'nama', 'sumber'],
      tanpaBaris.map(id => { const k = peta.get(id)!.pemilik; return [k.tujuan, id, k.nama.slice(0, 255), 'aplikasi']; }), undefined, { abaikanKembar: true });
    for (const id of tanpaBaris) arsip.set(id, { file_id: id, folder_id: null, folder_kunci: null, rapikan_galat: null });
    const folder = new Map((await queryMany<BarisFolder>(sql`SELECT kunci, folder_id, nama, induk_id FROM drive_folder_catatan`)).map(f => [f.kunci, f]));
    const pintasanAda = new Set((await queryMany<{ file_id: string; folder_kunci: string }>(sql`SELECT file_id, folder_kunci FROM drive_pintasan`)).map(p => `${p.file_id}|${p.folder_kunci}`));
    const akar = new Map<DriveTujuan, string>();
    const sudah = new Set<string>();
    const h = { langkah: 0, dipindah: 0, pintasan: 0, folder: 0, galat: [] as string[] };
    const habis = () => h.langkah >= batas || Date.now() - mulai > batasWaktuMs;

    /** Folder catatan untuk jalur — dibuat/diganti nama/dipindah seperlunya. `null` = batas langkah tercapai. */
    const pastikan = async (tujuan: DriveTujuan, jalur: Segmen[]): Promise<string | null> => {
      if (!akar.has(tujuan)) akar.set(tujuan, await folderUntuk(tujuan));
      let induk = akar.get(tujuan)!;
      for (const s of jalur) {
        let f = folder.get(s.kunci);
        if (f && sudah.has(s.kunci)) { induk = f.folder_id; continue; }
        if (f && (f.nama !== s.nama || f.induk_id !== induk)) {
          // Folder catatan dihapus orang di Drive → catatannya dilepas lalu dibuat ulang (bukan semua berkasnya jadi galat).
          try {
            if (habis()) return null;
            if (f.nama !== s.nama) { await ubahNamaDrive(f.folder_id, s.nama); h.langkah++; await sql`UPDATE drive_folder_catatan SET nama = ${s.nama} WHERE kunci = ${s.kunci}`; f.nama = s.nama; }
            // Induk berubah (mis. rekanan surat diganti): folder catatan pindah; folder rekanan lama yang kosong dibiarkan.
            if (f.induk_id !== induk) {
              if (habis()) return null;
              await pindahkanDrive(f.folder_id, induk); h.langkah++;
              await sql`UPDATE drive_folder_catatan SET induk_id = ${induk} WHERE kunci = ${s.kunci}`;
              f.induk_id = induk;
            }
          } catch (e) {
            if (kodeGalatDrive(e) !== 404) throw e;
            await sql`DELETE FROM drive_folder_catatan WHERE kunci = ${s.kunci}`;
            folder.delete(s.kunci); f = undefined;
          }
        }
        if (!f) {
          if (habis()) return null;
          const id = await buatFolderDrive(induk, s.nama); h.langkah++; h.folder++;
          await sql`INSERT INTO drive_folder_catatan (kunci, folder_id, nama, induk_id) VALUES (${s.kunci}, ${id}, ${s.nama}, ${induk})`;
          folder.set(s.kunci, { kunci: s.kunci, folder_id: id, nama: s.nama, induk_id: induk });
        }
        sudah.add(s.kunci);
        induk = folder.get(s.kunci)!.folder_id;
      }
      return induk;
    };

    const catatGalat = async (fileId: string, teks: string) => {
      await sql`UPDATE drive_arsip SET rapikan_galat = ${teks.slice(0, 255)}, rapikan_pada = NOW() WHERE file_id = ${fileId}`;
      h.galat.push(`${fileId}: ${teks}`);
    };

    for (const [fileId, { pemilik, pintasan }] of peta) {
      if (habis()) break;
      const a = arsip.get(fileId)!;
      if (a.rapikan_galat) continue;
      try {
        const tujuanKunci = folderKlaim(pemilik).kunci;
        const sasaran = await pastikan(pemilik.tujuan, pemilik.jalur);
        if (sasaran === null) break;
        if (keadaanArsip(pemilik, a) !== 'rapi' || a.folder_id !== sasaran) {
          if (habis()) break;
          try {
            const { dipindah } = await pindahkanDrive(fileId, sasaran);
            if (dipindah) { h.langkah++; h.dipindah++; }
            await sql`UPDATE drive_arsip SET folder_id = ${sasaran}, folder_kunci = ${tujuanKunci}, rapikan_pada = NOW() WHERE file_id = ${fileId}`;
          } catch (e) {
            const kode = kodeGalatDrive(e);
            if (kode === 404) { await catatGalat(fileId, 'berkas tidak ada lagi di Drive (404)'); continue; }
            if (kode !== 403) throw e;
            // Token aplikasi tidak boleh melepas berkas dari folder lamanya (folder buatan tangan) → pintasan di folder catatan.
            if (habis()) break;
            await buatPintasanDrive(fileId, sasaran, pemilik.nama); h.langkah++; h.pintasan++;
            await sql`INSERT IGNORE INTO drive_pintasan (file_id, folder_kunci, pintasan_id) VALUES (${fileId}, ${tujuanKunci}, 'pintasan-403')`;
            await catatGalat(fileId, 'tidak bisa dipindah (403) — dibuat pintasan di folder catatannya');
            continue;
          }
        }
        for (const p of pintasan) {
          const k = folderKlaim(p).kunci;
          if (pintasanAda.has(`${fileId}|${k}`)) continue;
          const f = await pastikan(p.tujuan, p.jalur);
          if (f === null || habis()) break;
          const pid = await buatPintasanDrive(fileId, f, pemilik.nama); h.langkah++; h.pintasan++;
          await sql`INSERT IGNORE INTO drive_pintasan (file_id, folder_kunci, pintasan_id) VALUES (${fileId}, ${k}, ${pid})`;
          pintasanAda.add(`${fileId}|${k}`);
        }
      } catch (e) {
        // Satu berkas gagal tidak menghentikan putaran: dicatat, putaran berikutnya melewatinya.
        await catatGalat(fileId, ringkasGalat(e));
      }
    }
    return { status: 'selesai' as const, ...h, sisa: habis() };
  });
}

export interface StatusArsip { rapi: number; menunggu: number; galat: number; contohGalat: string[] }

/** Admin Panel → Drive & Backup: dari DB saja (tanpa Google). */
export async function statusArsip(): Promise<StatusArsip> {
  const peta = pemilikDanPintasan(await semuaKlaim());
  const arsip = await bacaArsip([...peta.keys()]);
  const s: StatusArsip = { rapi: 0, menunggu: 0, galat: 0, contohGalat: [] };
  for (const [id, { pemilik }] of peta) {
    const k = keadaanArsip(pemilik, arsip.get(id));
    s[k]++;
    if (k === 'galat' && s.contohGalat.length < 3) s.contohGalat.push(`${pemilik.nama}: ${arsip.get(id)!.rapikan_galat}`);
  }
  return s;
}

/** Folder Drive catatan (tombol "Buka folder Drive"); `null` = belum dirapikan. */
export async function folderCatatan(kunci: string): Promise<string | null> {
  const [r] = await queryMany<{ folder_id: string }>(sql`SELECT folder_id FROM drive_folder_catatan WHERE kunci = ${kunci} LIMIT 1`);
  return r?.folder_id ?? null;
}

// ─── Siapa boleh melihat tombol "Buka folder Drive" ──────────────────────────
// Folder induk tetap Restricted; tombolnya hanya bagi akun yang surel PRIMA-nya memang punya akses Google ke folder itu
// (kalau tidak, tautannya cuma berujung "Minta akses"). Daftarnya dibaca dari folder tujuan buatan aplikasi — izin folder
// induk ikut terwariskan ke sana, dan token `drive.file` tidak bisa membaca folder induk buatan tangan.
const KUNCI_AKSES = 'drive_akses_folder';

export async function segarkanAksesFolder(tujuan: DriveTujuan = 'bba'): Promise<boolean> {
  const id = await folderUntuk(tujuan);
  const a = id ? await aksesFolderDrive(id) : null;
  if (!a) return false;
  await sql`INSERT INTO app_config (\`key\`, value) VALUES (${KUNCI_AKSES}, ${JSON.stringify({ ...a, pada: new Date().toISOString() })}) ON DUPLICATE KEY UPDATE value = VALUES(value)`;
  return true;
}

export async function bolehBukaFolder(userId: number): Promise<boolean> {
  const [[c], [u]] = await Promise.all([
    queryMany<{ value: string | null }>(sql`SELECT value FROM app_config WHERE \`key\` = ${KUNCI_AKSES} LIMIT 1`),
    queryMany<{ email: string | null }>(sql`SELECT email FROM users WHERE id = ${userId} LIMIT 1`),
  ]);
  try {
    const a = JSON.parse(c?.value ?? 'null') as { semua?: boolean; email?: string[] } | null;
    return !!a && (!!a.semua || (!!u?.email && (a.email ?? []).includes(u.email.toLowerCase())));
  } catch { return false; }
}
