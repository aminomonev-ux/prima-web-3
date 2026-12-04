// lib/admin/kesehatan-sistem.ts — mengumpulkan fakta Kesehatan Sistem (Pusat Kendali K1–K5) + lonceng §5.3. SERVER.
// Konsep: docs/konsep/sistem/CONCEPT-pusat-kendali.md §2.1, §4, §5.3.
//
// Hanya membaca DB & berkas lokal — tidak pernah memanggil Google atau menjalankan LibreOffice (§12: panel tidak boleh
// menggantung karena layanan luar). Aturannya di `kesehatan-aturan.ts`.
import { bacaLaporanBba } from './laporan-bba-drive-data';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { sql, queryMany, execWrite } from '@/lib/data/db';
import { addNotif, NOTIF_SUPER_ADMIN } from '@/lib/services/notifications';
import { waktuSekarangWIB } from '@/lib/shared/waktu-wib';
import { bacaStatusTugas } from '@/lib/admin/denyut-cron';
import { migrasiBelumJalan, tabelPenanda, type FaktaSkema } from '@/lib/admin/migrasi-wajib';
import {
  temuanSistem, temuanUntukLonceng, type FaktaMesin, type FaktaSistem, type FaktaVersi, type VersiBuild,
} from '@/lib/admin/kesehatan-aturan';
import type { Temuan } from '@/lib/admin/pemeriksaan';
import type { PeriksaBerbagiTersimpan } from '@/lib/admin/status-keamanan';
import { statusBackup, KUNCI_UJI_TERAKHIR } from '@/lib/services/drive-uji';
import { LABEL_TUJUAN } from '@/lib/services/drive-status';
import { lokasiLibreOffice } from '@/lib/services/docx-pdf';
import { cariLibreOffice } from '@/lib/lkjip/pdf';
import { bacaCommitGit } from '@/scripts/versi-git.mjs';

/** Kapan proses ini mulai — dari uptime, bukan saat modul dimuat (modul dimuat malas). */
export function prosesMulaiWIB(): string {
  return waktuSekarangWIB(Date.now() - process.uptime() * 1000);
}

async function bacaVersi(): Promise<FaktaVersi> {
  const akar = process.cwd();
  let build: VersiBuild | null = null;
  try {
    const j = JSON.parse(await readFile(path.join(akar, '.next', 'prima-versi.json'), 'utf8')) as Partial<VersiBuild>;
    if (typeof j.waktu_build === 'string') build = { commit: typeof j.commit === 'string' ? j.commit : null, waktu_build: j.waktu_build };
  } catch { build = null; }
  return { build, folder: bacaCommitGit(akar), prosesMulai: prosesMulaiWIB() };
}

async function bacaSkema(): Promise<FaktaSkema | null> {
  const tabel = tabelPenanda();
  try {
    const [t, k, i] = await Promise.all([
      queryMany<{ t: string }>(sql`SELECT LOWER(TABLE_NAME) AS t FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND LOWER(TABLE_NAME) IN (${tabel})`),
      queryMany<{ t: string; c: string; tipe: string; n: string }>(sql`
        SELECT LOWER(TABLE_NAME) AS t, LOWER(COLUMN_NAME) AS c, COLUMN_TYPE AS tipe, IS_NULLABLE AS n
          FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND LOWER(TABLE_NAME) IN (${tabel})`),
      queryMany<{ t: string; i: string }>(sql`
        SELECT DISTINCT LOWER(TABLE_NAME) AS t, LOWER(INDEX_NAME) AS i
          FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND LOWER(TABLE_NAME) IN (${tabel})`),
    ]);
    return {
      tabel: new Set(t.map((r) => r.t)),
      kolom: new Map(k.map((r) => [`${r.t}.${r.c}`, { tipe: String(r.tipe), bolehNull: r.n === 'YES' }])),
      indeks: new Set(i.map((r) => `${r.t}.${r.i}`)),
    };
  } catch { return null; }
}

export async function kumpulkanFaktaMesin(): Promise<FaktaMesin> {
  const [versi, skema, pk] = await Promise.all([bacaVersi(), bacaSkema(), lokasiLibreOffice()]);
  return {
    versi,
    migrasiBelum: skema ? migrasiBelumJalan(skema) : null,
    libreOffice: { pk, lkjip: cariLibreOffice()?.soffice ?? null },
  };
}

function wib(v: unknown): string {
  if (v instanceof Date) return waktuSekarangWIB(v.getTime());
  return String(v ?? '').slice(0, 19).replace('T', ' ');
}

export async function kumpulkanFaktaSistem(): Promise<FaktaSistem> {
  const [mesin, tugas, backup, driveGagal, laporanGalat, uji, bba] = await Promise.all([
    kumpulkanFaktaMesin(),
    bacaStatusTugas(),
    statusBackup(),
    queryMany<{ tujuan: string; pesan: string | null; pada: unknown }>(sql`
      SELECT tujuan, pesan, terakhir_gagal_at AS pada FROM drive_health
       WHERE terakhir_gagal_at IS NOT NULL AND (terakhir_ok_at IS NULL OR terakhir_gagal_at > terakhir_ok_at)
       ORDER BY terakhir_gagal_at DESC`).catch(() => []),
    queryMany<{ nama: string; galat: string }>(sql`
      SELECT nama, galat FROM drive_laporan WHERE galat IS NOT NULL AND dihapus_pada IS NULL ORDER BY galat_pada DESC`).catch(() => []),
    queryMany<{ value: string }>(sql`SELECT value FROM app_config WHERE \`key\` = ${KUNCI_UJI_TERAKHIR} LIMIT 1`).catch(() => []),
    bacaLaporanBba(),
  ]);
  let driveUji: FaktaSistem['driveUji'] = null;
  try {
    const u = uji[0]?.value ? JSON.parse(uji[0].value) as { waktu?: string; berbagi?: PeriksaBerbagiTersimpan } : null;
    if (u?.waktu) driveUji = { waktu: u.waktu, berbagi: u.berbagi };
  } catch { driveUji = null; }
  return {
    ...mesin,
    tugas: tugas.map((t) => ({ label: t.label, keadaan: t.keadaan, kalimat: t.kalimat, terakhir: t.denyut?.terakhirOk ?? null })),
    backup,
    driveGagal: driveGagal.map((d) => ({
      label: (LABEL_TUJUAN as Record<string, string>)[d.tujuan] ?? d.tujuan, pesan: d.pesan ?? 'gagal', pada: wib(d.pada),
    })),
    laporanGalat: laporanGalat.map((r) => `${r.nama}: ${r.galat}`),
    driveUji,
    bbaDrive: bba?.diatur ? bba.baris : null,
    sekarang: waktuSekarangWIB(),
  };
}

export async function jalankanPemeriksaanSistem(): Promise<Temuan[]> {
  return temuanSistem(await kumpulkanFaktaSistem());
}

// ─── Jalur kabar §5.3 ────────────────────────────────────────────────────────

/** Paling banyak satu lonceng per temuan per selang ini. */
export const SELANG_LONCENG_JAM = 6;
/** Hitungan merah di-cache per proses — tanya 30 detik dari tiap tab SA tidak boleh menjalankan semua kueri tiap kali. */
const SEGAR_MS = 2 * 60_000;
const AWALAN_LONCENG = 'kabar_lonceng:';

let cache: { pada: number; merah: number } | null = null;
let berjalan: Promise<number> | null = null;

/**
 * Klaim atomik "boleh membunyikan lonceng X sekarang". Dua langkah, masing-masing atomik: baris baru (INSERT IGNORE) atau
 * mengganti baris yang lonceng terakhirnya sudah lewat selang (UPDATE … WHERE). Bukan satu INSERT … ON DUPLICATE KEY
 * UPDATE: dengan bendera FOUND_ROWS mysql2, "baris baru" dan "tidak berubah" sama-sama menjawab affectedRows 1.
 * Aman untuk dua tab/proses yang menilai bersamaan — hanya satu yang mendapat 1.
 */
export async function klaimLonceng(id: string, sekarang: string, selangJam: number = SELANG_LONCENG_JAM): Promise<boolean> {
  const kunci = AWALAN_LONCENG + id;
  const baru = await execWrite(sql`INSERT IGNORE INTO app_config (\`key\`, value) VALUES (${kunci}, ${sekarang})`);
  if (baru.affectedRows > 0) return true;
  const batas = waktuSekarangWIB(Date.now() - selangJam * 3_600_000);
  const ganti = await execWrite(sql`UPDATE app_config SET value = ${sekarang} WHERE \`key\` = ${kunci} AND value < ${batas}`);
  return ganti.affectedRows > 0;
}

async function nilaiDanBunyikan(): Promise<number> {
  const temuan = await jalankanPemeriksaanSistem();
  const merah = temuan.filter((t) => t.keparahan === 'merah');
  const lonceng = temuanUntukLonceng(temuan);
  // Alamat antrean SA (status baca per orang di `notifikasi_dibaca`), bukan satu baris per akun.
  const sekarang = waktuSekarangWIB();
  for (const t of lonceng) {
    try {
      if (await klaimLonceng(t.id, sekarang)) await addNotif(NOTIF_SUPER_ADMIN, 'SUPER_ADMIN', 'KESEHATAN_SISTEM', t.kabar!);
    } catch (e) { console.error('[kabar sistem] lonceng', t.id, e); }
  }
  return merah.length;
}

/**
 * Jumlah temuan Kesehatan Sistem yang merah, untuk lencana — dipanggil dari tanya 30 detik `PenjagaPemeliharaan`
 * (SUPER_ADMIN saja). Sekalian membunyikan lonceng; tanpa SA yang sedang masuk, lonceng memang tidak ada yang membaca.
 */
export async function merahSistem(): Promise<number> {
  if (cache && Date.now() - cache.pada < SEGAR_MS) return cache.merah;
  if (!berjalan) {
    berjalan = nilaiDanBunyikan()
      .then((n) => { cache = { pada: Date.now(), merah: n }; return n; })
      .catch((e) => { console.error('[kabar sistem]', e); return cache?.merah ?? 0; })
      .finally(() => { berjalan = null; });
  }
  return berjalan;
}
