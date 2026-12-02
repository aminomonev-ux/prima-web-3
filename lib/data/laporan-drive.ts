// lib/data/laporan-drive.ts — cron "laporan modul ke Drive": Excel/Word tiap modul disalin otomatis ke
// "08 Laporan Modul/<Modul>/<Tahun>/…" (docs/konsep/sistem/CONCEPT-drive-laporan-modul.md). Aturan murni:
// lib/shared/laporan-drive.ts.
//
// - Satu arah. Jalur Simpan modul TIDAK pernah menyentuh Drive (L84): yang menyalin hanya cron & tombol Kirim sekarang.
// - Dua saringan supaya tiap putaran murah: `jejak` (DB, tanpa menyusun) lalu sidik ISI berkas (tanpa cap waktu) —
//   isi sama = tidak diunggah, jadi riwayat revisi Drive hanya memuat perubahan sungguhan.
// - Penyusun berkas = penyusun tombol Unduh (L78); penyedia per modul di `PENYEDIA_LAPORAN`.
// - Tidak pernah menghapus berkas Drive: catatan yang dihapus di PRIMA → berkasnya dipindah ke "<Modul>/_Dihapus".
import { createHash } from 'node:crypto';
import type ExcelJS from 'exceljs';
import PizZip from 'pizzip';
import { sql, queryMany, withTransaction, type TxSql } from '@/lib/data/db';
import { acquireBludLock } from '@/lib/data/locks';
import { buatPenjaminJalur } from '@/lib/data/drive-folder-jalur';
import { metadataBerkasDrive, pindahkanDrive, ubahNamaDrive, kodeGalatDrive, cariBerkasDiFolder } from '@/lib/services/drive';
import { folderUntuk, tujuanTerkonfigurasi } from '@/lib/services/drive-tujuan';
import { ringkasGalat, timpaDiTujuan } from '@/lib/services/drive-catatan';
import { tanggalHariIniWIB } from '@/lib/shared/waktu-wib';
import {
  MODUL_LAPORAN, MODUL_TERSEDIA, MODUL_MANUAL, LABEL_MODUL_LAPORAN, BATAS_LANGKAH_LAPORAN, BATAS_WAKTU_LAPORAN_MS, MIME_XLSX, MIME_DOCX,
  NAMA_LEMBAR_TENTANG, VERSI_PENYUSUN, putuskanLaporan, tahunBekuSebelum, kunciHilang, segmenModul, segmenDihapus, teksTentang,
  type BerkasLaporan, type ModulLaporan, type StatusLaporan,
} from '@/lib/shared/laporan-drive';
import { penyediaBlud } from '@/lib/data/laporan-drive-blud';
import { penyediaIki } from '@/lib/data/laporan-drive-iki';
import { penyediaPk } from '@/lib/data/laporan-drive-pk';
import { penyediaKinerja } from '@/lib/data/laporan-drive-kinerja';
import { penyediaUsulan } from '@/lib/data/laporan-drive-usulan';
import { penyediaRenaksi } from '@/lib/data/laporan-drive-renaksi';

/**
 * Isi satu berkas: workbook (mesin menambah lembar "Tentang berkas ini"), buffer jadi (Word FINAL apa adanya), atau
 * `lewat` = belum bisa disusun (mis. IKI belum lengkap untuk dicetak) — dicatat sebagai galat dan TIDAK dicoba lagi
 * sampai datanya berubah, supaya satu dokumen setengah jadi tidak memenuhi tiap putaran.
 */
export type IsiLaporan = { wb: ExcelJS.Workbook; catatan?: string } | { buffer: Buffer } | { lewat: string };

export interface PenyediaLaporan {
  daftar(tahunIni: number): Promise<BerkasLaporan[]>;
  tulis(b: BerkasLaporan): Promise<IsiLaporan>;
}

/** Modul BARU yang ikut disalin WAJIB mendaftar di sini + `MODUL_TERSEDIA`. */
export const PENYEDIA_LAPORAN: Partial<Record<ModulLaporan, PenyediaLaporan>> = {
  blud: penyediaBlud,
  kinerja: penyediaKinerja,
  pk: penyediaPk,
  iki: penyediaIki,
  usulan: penyediaUsulan,
  renaksi: penyediaRenaksi,
};

/** Kolom `drive_laporan.jejak`/`jejak_menunggu` = VARCHAR(64). */
const PANJANG_JEJAK = 64;

/**
 * Jejak penyedia boleh panjang (mis. Rekap PJ = jejak tahun ini + tahun lalu = 65 huruf); yang dicatat diringkas jadi md5
 * di SATU tempat untuk semua penyedia. Uji server 2026-12-02: jejak 65 huruf menolak INSERT SESUDAH berkas terunggah,
 * jadi tiap putaran melahirkan salinan kembar di Drive.
 */
export function jejakAman(jejak: string): string {
  return jejak.length <= PANJANG_JEJAK ? jejak : createHash('md5').update(jejak).digest('hex');
}

/**
 * Jejak dari DB hanya melihat DATA. Bentuk berkas yang berubah lewat kode (kop, kolom, catatan) tidak menggesernya, jadi
 * salinan Drive tetap berformat lama sampai ada yang menyimpan — terlihat di server 2026-12-02: kop Rekap E-Anggaran baru
 * tidak sampai ke Drive. `VERSI_PENYUSUN` modul itu ikut jejak: menaikkannya = semua berkas modul itu disusun ulang sekali
 * (sidik isi yang memutuskan unggah). Modul tanpa versi = jejak persis seperti dulu.
 */
export function jejakBerversi(jejak: string, modul: ModulLaporan): string {
  const v = VERSI_PENYUSUN[modul];
  return v ? `${jejak}#p${v}` : jejak;
}

/** Kolom `drive_laporan.nama` = VARCHAR(255): PK = unit (≤120) + nama (≤120) + tanggal + ekstensi bisa 261. Ekstensi dipertahankan. */
const PANJANG_NAMA = 255;
export function namaAman(nama: string): string {
  if (nama.length <= PANJANG_NAMA) return nama;
  const titik = nama.lastIndexOf('.');
  const ext = titik > 0 && nama.length - titik <= 6 ? nama.slice(titik) : '';
  return nama.slice(0, PANJANG_NAMA - ext.length).trimEnd() + ext;
}

// ─── Sidik isi berkas ────────────────────────────────────────────────────────

/**
 * Sidik ISI xlsx/docx: semua bagian zip KECUALI `docProps/core.xml` & `app.xml` (cap waktu dibuat/diubah ditulis tiap
 * kali). Tanpa ini setiap penyusunan ulang dianggap berubah dan Drive menumpuk revisi kembar.
 */
export function sidikIsiBerkas(buffer: Buffer | Uint8Array): string {
  const zip = new PizZip(buffer);
  const h = createHash('sha256');
  for (const nama of Object.keys(zip.files).sort()) {
    const f = zip.files[nama];
    if (f.dir || nama === 'docProps/core.xml' || nama === 'docProps/app.xml') continue;
    h.update(nama).update('\u0000').update(f.asUint8Array()).update('\u0000');
  }
  return h.digest('hex');
}

/** Lembar keterangan selalu PALING BELAKANG dan tidak aktif — lembar pertama tetap yang dibuka orang. */
export function tambahLembarTentang(wb: ExcelJS.Workbook, modul: ModulLaporan, catatan?: string): void {
  if (wb.getWorksheet(NAMA_LEMBAR_TENTANG)) return;
  const ws = wb.addWorksheet(NAMA_LEMBAR_TENTANG);
  ws.getColumn(1).width = 110;
  teksTentang(modul, catatan).forEach((t, i) => {
    const c = ws.getCell(i + 1, 1);
    c.value = t;
    c.alignment = { wrapText: true, vertical: 'top' };
    if (i === 0) c.font = { bold: true };
  });
}

export async function bufferIsi(isi: Exclude<IsiLaporan, { lewat: string }>, modul: ModulLaporan): Promise<Buffer> {
  if ('buffer' in isi) return isi.buffer;
  tambahLembarTentang(isi.wb, modul, isi.catatan);
  return Buffer.from(await isi.wb.xlsx.writeBuffer() as ArrayBuffer);
}

// ─── Unggah satu berkas (cron DAN tombol LKJIP) ──────────────────────────────

/**
 * Timpa (atau buat) satu berkas laporan di folder sasaran lalu catat statusnya di `drive_laporan` — SATU jalur untuk mesin
 * cron dan unggahan tombol Simpan Versi/Finalisasi LKJIP. Disunting di Drive sejak kiriman terakhir: tetap ditimpa
 * (satu arah, konsep §6) tapi dicatat; nama berubah: berkasnya diganti nama, tautannya tetap.
 */
export async function tulisBerkasLaporan(o: {
  kunci: string; modul: ModulLaporan; nama: string; mimeType: string; buffer: Buffer; sidik: string; jejak: string; folderId: string;
  lama: StatusLaporan | undefined;
}): Promise<{ fileId: string; luar: { oleh: string | null } | null; langkah: number }> {
  const hidup = !!o.lama?.file_id && !o.lama.dihapus_pada;
  let luar: { oleh: string | null } | null = null;
  let langkah = 0;
  if (hidup) {
    try {
      const m = await metadataBerkasDrive(o.lama!.file_id!);
      const [lama] = await queryMany<{ md5: string | null }>(sql`SELECT md5 FROM drive_laporan WHERE kunci = ${o.kunci}`);
      // md5 saja yang menentukan (pola BBA `periksaLuar`): Drive akun PRIMA sering = akun yang dipakai orang kantor
      // menyunting, jadi `lastModifyingUser.me` true pun bisa suntingan tangan. Siapa penyuntingnya hanya disebut.
      if (!m.trashed && lama?.md5 && m.md5 && m.md5 !== lama.md5) luar = { oleh: m.oleh };
    } catch (e) { if (kodeGalatDrive(e) !== 404) throw e; }
    if (o.lama!.nama !== o.nama) {
      try { await ubahNamaDrive(o.lama!.file_id!, o.nama); langkah++; } catch (e) { if (kodeGalatDrive(e) !== 404) throw e; }
    }
  }
  // Berkas yatim: unggahan sebelumnya sampai ke Drive tapi catatannya gagal ditulis (DB mati/galat sesudah unggah).
  // Tanpa ini tiap putaran berikutnya melahirkan salinan kembar. Hanya berkas yang TIDAK dicatat kunci lain yang
  // diambil — dua catatan yang kebetulan senama tidak boleh berbagi satu berkas.
  const yatim = hidup ? null : await ambilBerkasYatim(o.folderId, o.nama);
  const t = await timpaDiTujuan('laporan_modul', { buffer: o.buffer, name: o.nama, mimeType: o.mimeType, fileId: hidup ? o.lama!.file_id : yatim, folderId: o.folderId });
  langkah++;
  await sql`INSERT INTO drive_laporan (kunci, modul, nama, file_id, folder_id, jejak, jejak_menunggu, sidik, md5, terkirim_pada, galat, galat_pada, dihapus_pada, luar_pada, luar_oleh)
    VALUES (${o.kunci}, ${o.modul}, ${o.nama}, ${t.fileId}, ${o.folderId}, ${o.jejak}, ${o.jejak}, ${o.sidik}, ${t.md5 ?? null}, NOW(), NULL, NULL, NULL,
            ${luar ? sql`NOW()` : null}, ${luar?.oleh ?? null})
    ON DUPLICATE KEY UPDATE nama = VALUES(nama), file_id = VALUES(file_id), folder_id = VALUES(folder_id), jejak = VALUES(jejak),
      jejak_menunggu = VALUES(jejak_menunggu), sidik = VALUES(sidik), md5 = VALUES(md5), terkirim_pada = NOW(), galat = NULL,
      galat_pada = NULL, dihapus_pada = NULL,
      luar_pada = ${luar ? sql`NOW()` : sql`luar_pada`}, luar_oleh = ${luar ? (luar.oleh ?? null) : sql`luar_oleh`}`;
  return { fileId: t.fileId, luar, langkah };
}

async function ambilBerkasYatim(folderId: string, nama: string): Promise<string | null> {
  // Pencarian gagal = unggah berkas baru seperti dulu (paling buruk satu salinan kembar), bukan menggagalkan kiriman.
  const ids = await cariBerkasDiFolder(folderId, nama).catch(() => [] as string[]);
  if (ids.length === 0) return null;
  const tercatat = new Set((await queryMany<{ file_id: string }>(sql`SELECT file_id FROM drive_laporan WHERE file_id IN (${ids})`)).map(r => r.file_id));
  return ids.find(id => !tercatat.has(id)) ?? null;
}

export async function bacaStatusBerkas(kunci: string): Promise<StatusLaporan | undefined> {
  return (await bacaStatus(kunci)).get(kunci);
}

// ─── Pengaturan (sakelar per modul) ──────────────────────────────────────────

export const KUNCI_PENGATURAN = 'drive_laporan_modul';
export type PengaturanLaporan = Partial<Record<ModulLaporan, boolean>>;

export async function bacaPengaturan(): Promise<PengaturanLaporan> {
  const [r] = await queryMany<{ value: string | null }>(sql`SELECT value FROM app_config WHERE \`key\` = ${KUNCI_PENGATURAN} LIMIT 1`);
  try {
    const o = JSON.parse(r?.value ?? '{}') as Record<string, unknown>;
    return Object.fromEntries(MODUL_LAPORAN.filter(m => o[m] === true).map(m => [m, true]));
  } catch { return {}; }
}

export async function aturModul(modul: ModulLaporan, nyala: boolean): Promise<PengaturanLaporan> {
  const p = { ...(await bacaPengaturan()), [modul]: nyala };
  await sql`INSERT INTO app_config (\`key\`, value) VALUES (${KUNCI_PENGATURAN}, ${JSON.stringify(p)}) ON DUPLICATE KEY UPDATE value = VALUES(value)`;
  return p;
}

// ─── Mesin ───────────────────────────────────────────────────────────────────

const KUNCI_SIBUK = 3572;
async function kunciPengirim(tx: TxSql): Promise<boolean> {
  try {
    const ada = await tx`SELECT version FROM blud_locks WHERE entity = 'drive_laporan' AND key_id = 'kirim' FOR UPDATE NOWAIT` as unknown[];
    if (ada.length === 0) await acquireBludLock(tx, 'drive_laporan', 'kirim');
    return true;
  } catch (e) {
    if ((e as { errno?: number }).errno === KUNCI_SIBUK) return false;
    throw e;
  }
}

async function bacaStatus(kunci?: string): Promise<Map<string, StatusLaporan>> {
  const rows = await queryMany<StatusLaporan & { berubah_ms: number | string | null }>(sql`
    SELECT kunci, modul, nama, file_id, jejak, jejak_menunggu, berubah_ms, sidik,
           DATE_FORMAT(dihapus_pada, '%Y-%m-%d %H:%i:%s') AS dihapus_pada
      FROM drive_laporan ${kunci === undefined ? sql`` : sql`WHERE kunci = ${kunci}`}`);
  return new Map(rows.map(r => [r.kunci, { ...r, berubah_ms: r.berubah_ms === null ? null : Number(r.berubah_ms) }]));
}

export type HasilKirimLaporan =
  | { status: 'belum-diatur' } | { status: 'mati' } | { status: 'sibuk' }
  | { status: 'selesai'; dikirim: string[]; tetap: number; dipindah: string[]; galat: string[]; luar: string[]; sisa: boolean };

/** `tahunIni`/`bekuSebelum`/`saringKunci` hanya untuk uji (kotak pasir) — pemanggil aplikasi tidak mengirimnya.
 *  `bekuSebelum` tanpa isian = `tahunIni` bila dioper uji, selain itu `tahunBekuSebelum(hari ini WIB)`. */
export interface OpsiKirimLaporan { batas?: number; batasWaktuMs?: number; tahunIni?: number; bekuSebelum?: number; saringKunci?: (kunci: string) => boolean }

export async function kirimLaporanModul(paksa = false, opsi: OpsiKirimLaporan = {}): Promise<HasilKirimLaporan> {
  const mulai = Date.now();
  const { batas = BATAS_LANGKAH_LAPORAN, batasWaktuMs = BATAS_WAKTU_LAPORAN_MS, saringKunci = () => true } = opsi;
  if (!(await tujuanTerkonfigurasi('laporan_modul'))) return { status: 'belum-diatur' };
  const nyala = await bacaPengaturan();
  const aktif = MODUL_LAPORAN.filter(m => nyala[m] && MODUL_TERSEDIA.has(m) && PENYEDIA_LAPORAN[m]);
  if (!aktif.length) return { status: 'mati' };
  // Subfolder "08 Laporan Modul" disiapkan SEBELUM kunci pengirim: pembuatnya mengambil kunci `drive_folder:otomatis`
  // di transaksinya sendiri, dan kunci celah dari `FOR UPDATE NOWAIT` pengirim di blud_locks membuatnya menunggu selamanya.
  const akar = await folderUntuk('laporan_modul');

  return withTransaction(async ({ tx }) => {
    if (!(await kunciPengirim(tx))) return { status: 'sibuk' } as const;
    const status = new Map([...(await bacaStatus())].filter(([k]) => saringKunci(k)));
    const hariIni = tanggalHariIniWIB();
    const tahunIni = opsi.tahunIni ?? Number(hariIni.slice(0, 4));
    const bekuSebelum = opsi.bekuSebelum ?? opsi.tahunIni ?? tahunBekuSebelum(hariIni);
    const h = { langkah: 0, dikirim: [] as string[], tetap: 0, dipindah: [] as string[], galat: [] as string[], luar: [] as string[] };
    const habis = () => h.langkah >= batas || Date.now() - mulai > batasWaktuMs;
    const pastikan = await buatPenjaminJalur({ habis, langkah: () => { h.langkah++; } });

    for (const modul of aktif) {
      if (habis()) break;
      const p = PENYEDIA_LAPORAN[modul]!;
      let daftar: BerkasLaporan[];
      try { daftar = (await p.daftar(tahunIni)).filter(b => saringKunci(b.kunci)).map(b => ({ ...b, jejak: jejakAman(jejakBerversi(b.jejak, modul)), nama: namaAman(b.nama) })); }
      catch (e) { h.galat.push(`${LABEL_MODUL_LAPORAN[modul]}: daftar berkas gagal dibaca — ${ringkasGalat(e)}`); continue; }

      for (const b of daftar) {
        if (habis()) break;
        const r = status.get(b.kunci);
        const putusan = putuskanLaporan(r, b, Date.now(), bekuSebelum, paksa);
        if (putusan.aksi === 'lewati') continue;
        if (putusan.aksi === 'tunda') {
          if (putusan.catat) {
            await sql`INSERT INTO drive_laporan (kunci, modul, nama, jejak_menunggu, berubah_ms) VALUES (${b.kunci}, ${modul}, ${b.nama}, ${b.jejak}, ${Date.now()})
              ON DUPLICATE KEY UPDATE jejak_menunggu = VALUES(jejak_menunggu), berubah_ms = VALUES(berubah_ms)`;
            status.set(b.kunci, { ...(r ?? { kunci: b.kunci, modul, nama: b.nama, file_id: null, jejak: null, sidik: null, dihapus_pada: null }), jejak_menunggu: b.jejak, berubah_ms: Date.now() });
          }
          h.tetap++;
          continue;
        }
        try {
          const isi = await p.tulis(b);
          if ('lewat' in isi) {
            // Nama ikut dicatat (berkas yang sudah ada diganti namanya dulu) — kalau tidak, nama lama ≠ nama baru membuat
            // `putuskanLaporan` menyusun ulang dokumen setengah jadi tiap putaran, dan tiap putaran menulis audit.
            if (r?.file_id && !r.dihapus_pada && r.nama !== b.nama) {
              try { await ubahNamaDrive(r.file_id, b.nama); h.langkah++; } catch (e) { if (kodeGalatDrive(e) !== 404) throw e; }
            }
            await sql`INSERT INTO drive_laporan (kunci, modul, nama, jejak, jejak_menunggu, galat, galat_pada) VALUES (${b.kunci}, ${modul}, ${b.nama}, ${b.jejak}, ${b.jejak}, ${isi.lewat.slice(0, 500)}, NOW())
              ON DUPLICATE KEY UPDATE nama = VALUES(nama), jejak = VALUES(jejak), jejak_menunggu = VALUES(jejak_menunggu), galat = VALUES(galat), galat_pada = NOW()`;
            h.galat.push(`${b.nama}: ${isi.lewat}`);
            continue;
          }
          const buffer = await bufferIsi(isi, modul);
          const sidik = sidikIsiBerkas(buffer);
          const hidup = !!r?.file_id && !r.dihapus_pada;
          // Isi sama dengan kiriman terakhir (mis. jejak bergeser karena simpanan tanpa perubahan) → cukup catat jejaknya.
          if (hidup && r!.sidik === sidik && r!.nama === b.nama) {
            await sql`UPDATE drive_laporan SET jejak = ${b.jejak}, jejak_menunggu = ${b.jejak} WHERE kunci = ${b.kunci}`;
            h.tetap++;
            continue;
          }
          const folderId = await pastikan(akar, [segmenModul(modul), ...b.jalur]);
          if (folderId === null) break;
          const t = await tulisBerkasLaporan({
            kunci: b.kunci, modul, nama: b.nama, mimeType: b.jenis === 'docx' ? MIME_DOCX : MIME_XLSX, buffer, sidik, jejak: b.jejak, folderId, lama: r,
          });
          h.langkah += t.langkah;
          const luar = t.luar;
          h.dikirim.push(`${LABEL_MODUL_LAPORAN[modul]}: ${b.nama}`);
          if (luar) h.luar.push(`${b.nama}${luar.oleh ? ` (disunting ${luar.oleh})` : ''}`);
        } catch (e) {
          // Satu berkas gagal tidak menghentikan putaran: dicatat, putaran berikutnya mencoba lagi (jejaknya belum maju).
          const teks = ringkasGalat(e);
          await sql`INSERT INTO drive_laporan (kunci, modul, nama, galat, galat_pada) VALUES (${b.kunci}, ${modul}, ${b.nama}, ${teks.slice(0, 500)}, NOW())
            ON DUPLICATE KEY UPDATE galat = VALUES(galat), galat_pada = NOW()`;
          h.galat.push(`${b.nama}: ${teks}`);
        }
      }

      // Catatan yang hilang sebelum sempat terkirim: baris statusnya saja yang dibuang (tidak ada berkas Drive).
      const ditawarkan = new Set(daftar.map(b => b.kunci));
      const hantu = [...status.values()].filter(s => s.modul === modul && !s.file_id && !ditawarkan.has(s.kunci)).map(s => s.kunci);
      if (hantu.length) await sql`DELETE FROM drive_laporan WHERE file_id IS NULL AND kunci IN (${hantu})`;

      // Catatan yang dihapus di PRIMA: berkasnya dipindah ke _Dihapus, TIDAK dihapus. Hanya bila daftar terbaca utuh.
      for (const s of kunciHilang([...status.values()], modul, ditawarkan)) {
        if (habis()) break;
        try {
          const f = await pastikan(akar, [segmenModul(modul), segmenDihapus(modul)]);
          if (f === null) break;
          await pindahkanDrive(s.file_id!, f); h.langkah++;
        } catch (e) { if (kodeGalatDrive(e) !== 404) { h.galat.push(`${s.nama}: ${ringkasGalat(e)}`); continue; } }
        await sql`UPDATE drive_laporan SET dihapus_pada = NOW() WHERE kunci = ${s.kunci}`;
        h.dipindah.push(`${LABEL_MODUL_LAPORAN[modul]}: ${s.nama}`);
      }
    }
    return { status: 'selesai' as const, ...h, sisa: habis() };
  });
}

// ─── Status untuk Admin Panel (dari DB saja, tanpa Google) ───────────────────

export interface StatusModulLaporan {
  modul: ModulLaporan;
  label: string;
  tersedia: boolean;
  /** Diunggah lewat tombol modulnya, bukan cron — tanpa sakelar. */
  manual: boolean;
  nyala: boolean;
  berkas: number;
  menunggu: number;
  galat: number;
  contohGalat: string[];
  luar: string[];
  terakhir: string | null;
  folder_id: string | null;
}

export async function statusLaporanModul(): Promise<{ diatur: boolean; modul: StatusModulLaporan[] }> {
  const [nyala, diatur, rows, folder] = await Promise.all([
    bacaPengaturan(),
    tujuanTerkonfigurasi('laporan_modul'),
    queryMany<{ modul: string; nama: string; file_id: string | null; jejak: string | null; jejak_menunggu: string | null; galat: string | null; luar: string | null; luar_oleh: string | null; terkirim: string | null }>(sql`
      SELECT modul, nama, file_id, jejak, jejak_menunggu, galat,
             DATE_FORMAT(luar_pada, '%Y-%m-%d %H:%i') AS luar, luar_oleh,
             DATE_FORMAT(terkirim_pada, '%Y-%m-%d %H:%i') AS terkirim
        FROM drive_laporan WHERE dihapus_pada IS NULL`),
    queryMany<{ kunci: string; folder_id: string }>(sql`SELECT kunci, folder_id FROM drive_folder_catatan WHERE kunci LIKE 'laporan:%' AND kunci NOT LIKE 'laporan:%:%'`),
  ]);
  const folderModul = new Map(folder.map(f => [f.kunci, f.folder_id]));
  return {
    diatur,
    modul: MODUL_LAPORAN.map(m => {
      const milik = rows.filter(r => r.modul === m);
      const galat = milik.filter(r => r.galat);
      const luar = milik.filter(r => r.luar).sort((a, b) => (b.luar ?? '').localeCompare(a.luar ?? ''));
      const terkirim = milik.map(r => r.terkirim).filter((x): x is string => !!x).sort();
      return {
        modul: m, label: LABEL_MODUL_LAPORAN[m], tersedia: MODUL_TERSEDIA.has(m), manual: MODUL_MANUAL.has(m), nyala: !!nyala[m],
        berkas: milik.filter(r => r.file_id).length,
        menunggu: milik.filter(r => !r.file_id || r.jejak !== r.jejak_menunggu).length,
        galat: galat.length,
        contohGalat: galat.slice(0, 3).map(r => `${r.nama}: ${r.galat}`),
        luar: luar.slice(0, 3).map(r => `${r.nama} — ${r.luar}${r.luar_oleh ? ` oleh ${r.luar_oleh}` : ''}`),
        terakhir: terkirim.at(-1) ?? null,
        folder_id: folderModul.get(`laporan:${m}`) ?? null,
      };
    }),
  };
}
