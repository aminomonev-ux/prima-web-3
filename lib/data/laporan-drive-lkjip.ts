// lib/data/laporan-drive-lkjip.ts — salinan LKJIP di "08 Laporan Modul/LKJIP/<Tahun>" (CONCEPT-drive-laporan-modul §13).
// TIDAK otomatis (keputusan pemilik): diunggah saat tombol ditekan, memakai Word (dan PDF) yang SAMA dengan arsip versinya:
//   Simpan Versi → "<judul> - terkini.docx" ditimpa (Word saja: PDF butuh ± 10 detik LibreOffice tiap simpan);
//   Finalisasi   → "terkini" + "<judul> - FINAL.docx" + "<judul> - FINAL.pdf" (dokumen resmi yang diserahkan).
// Unggahnya lewat `tulisBerkasLaporan` — jalur & catatan status yang sama dengan cron laporan modul.
//
// Kunci `drive_laporan:lkjip` (satu untuk SEMUA dokumen LKJIP): dua Simpan Versi bersamaan dulu sama-sama membaca "belum
// ada berkas" lalu masing-masing mengunggah berkas baru (dua "terkini" kembar); dua dokumen setahun yang disimpan
// bersamaan pertama kali sama-sama membuat folder tahun (INSERT drive_folder_catatan kedua gagal). Dipegang juga saat
// dokumen dihapus, supaya Simpan Versi yang masih berjalan tidak menulis ulang berkas yang sedang dipindah ke _Dihapus.
// Folder induk disiapkan SEBELUM kunci — pembuatnya memegang kunci blud_locks sendiri (pola `kirimLaporanModul`).
import { createHash } from 'node:crypto';
import { sql, queryMany, queryOne, withTransaction } from '@/lib/data/db';
import { acquireBludLock } from '@/lib/data/locks';
import { buatPenjaminJalur } from '@/lib/data/drive-folder-jalur';
import { bacaStatusBerkas, sidikIsiBerkas, tulisBerkasLaporan } from '@/lib/data/laporan-drive';
import { folderUntuk, tujuanTerkonfigurasi } from '@/lib/services/drive-tujuan';
import { ringkasGalat } from '@/lib/services/drive-catatan';
import { pindahkanDrive, kodeGalatDrive } from '@/lib/services/drive';
import { namaFolderAman } from '@/lib/shared/arsip-folder';
import { MIME_DOCX, segmenDihapus, segmenModul, segmenTahun } from '@/lib/shared/laporan-drive';

/** Satu salinan LKJIP pada satu waktu — lihat kepala berkas. */
async function denganKunciLkjip<T>(kerja: () => Promise<T>): Promise<T> {
  return withTransaction(async ({ tx }) => {
    await acquireBludLock(tx, 'drive_laporan', 'lkjip');
    return kerja();
  });
}

export interface HasilSalinanLkjip {
  terkini: boolean;
  final: boolean;
  finalPdf: boolean;
  /** Isi sama dengan salinan terkini terakhir → tidak diunggah ulang. */
  terkiniSama: boolean;
  galat: string | null;
}

const MIME_PDF = 'application/pdf';

export const namaBerkasLkjip = (judul: string, jenis: 'terkini' | 'final', ext: 'docx' | 'pdf') =>
  `${namaFolderAman(judul)} - ${jenis === 'terkini' ? 'terkini' : 'FINAL'}.${ext}`;

/** `null` = folder induk Drive belum diatur (laporan modul hanya hidup di bawah folder induk). Tidak pernah melempar. */
export async function salinLaporanLkjip(dokumenId: number, final: boolean, word: Buffer, pdf: Buffer | null): Promise<HasilSalinanLkjip | null> {
  if (!(await tujuanTerkonfigurasi('laporan_modul'))) return null;
  const h: HasilSalinanLkjip = { terkini: false, final: false, finalPdf: false, terkiniSama: false, galat: null };
  try {
    const akar = await folderUntuk('laporan_modul');
    await denganKunciLkjip(async () => {
      const dok = await queryOne<{ tahun: number; judul: string }>(sql`SELECT tahun, judul FROM lkjip_dokumen WHERE id = ${dokumenId} LIMIT 1`);
      if (!dok) throw new Error('dokumen tidak ditemukan');
      const tahun = Number(dok.tahun);
      const pastikan = await buatPenjaminJalur({ habis: () => false, langkah: () => {} });
      const folderId = await pastikan(akar, [segmenModul('lkjip'), segmenTahun('lkjip', tahun)]);
      if (!folderId) throw new Error('folder LKJIP di Drive tidak bisa disiapkan');
      const sidikWord = sidikIsiBerkas(word);
      const unggah = async (kunci: string, nama: string, mimeType: string, buffer: Buffer, sidik: string) =>
        tulisBerkasLaporan({ kunci, modul: 'lkjip', nama, mimeType, buffer, sidik, jejak: 'manual', folderId, lama: await bacaStatusBerkas(kunci) });

      const kTerkini = `lkjip:${dokumenId}:terkini`;
      const lama = await bacaStatusBerkas(kTerkini);
      const namaTerkini = namaBerkasLkjip(dok.judul, 'terkini', 'docx');
      // Simpan Versi tanpa perubahan isi = tidak membuat revisi Drive baru.
      if (lama?.file_id && !lama.dihapus_pada && lama.sidik === sidikWord && lama.nama === namaTerkini) h.terkiniSama = true;
      else { await unggah(kTerkini, namaTerkini, MIME_DOCX, word, sidikWord); h.terkini = true; }

      if (final) {
        await unggah(`lkjip:${dokumenId}:final`, namaBerkasLkjip(dok.judul, 'final', 'docx'), MIME_DOCX, word, sidikWord);
        h.final = true;
        if (pdf) {
          await unggah(`lkjip:${dokumenId}:final-pdf`, namaBerkasLkjip(dok.judul, 'final', 'pdf'), MIME_PDF, pdf, createHash('sha256').update(pdf).digest('hex'));
          h.finalPdf = true;
        }
      }
    });
  } catch (e) {
    console.error('[LKJIP salinan Drive]', e);
    h.galat = ringkasGalat(e);
  }
  return h;
}

/**
 * Dokumen LKJIP dihapus di PRIMA → berkas "terkini"/FINAL-nya di "08 Laporan Modul/LKJIP" dipindah ke "LKJIP/_Dihapus"
 * (berkas Drive tidak pernah dihapus — aturan yang sama dengan cron laporan modul). Dipanggil SESUDAH penghapusan
 * berhasil. Tidak pernah melempar; `null` = tidak ada berkas / folder induk belum diatur.
 */
export async function pindahkanLaporanLkjip(dokumenId: number): Promise<{ dipindah: number; galat: string | null } | null> {
  if (!(await tujuanTerkonfigurasi('laporan_modul'))) return null;
  try {
    const akar = await folderUntuk('laporan_modul');
    return await denganKunciLkjip(async () => {
      const rows = await queryMany<{ kunci: string; file_id: string }>(sql`
        SELECT kunci, file_id FROM drive_laporan
         WHERE kunci LIKE ${`lkjip:${dokumenId}:%`} AND file_id IS NOT NULL AND dihapus_pada IS NULL`);
      if (!rows.length) return null;
      const pastikan = await buatPenjaminJalur({ habis: () => false, langkah: () => {} });
      const folderId = await pastikan(akar, [segmenModul('lkjip'), segmenDihapus('lkjip')]);
      if (!folderId) throw new Error('folder LKJIP/_Dihapus di Drive tidak bisa disiapkan');
      let dipindah = 0;
      for (const r of rows) {
        try { await pindahkanDrive(r.file_id, folderId); } catch (e) { if (kodeGalatDrive(e) !== 404) throw e; }
        await sql`UPDATE drive_laporan SET dihapus_pada = NOW() WHERE kunci = ${r.kunci}`;
        dipindah++;
      }
      return { dipindah, galat: null };
    });
  } catch (e) {
    console.error('[LKJIP salinan Drive — pindah ke _Dihapus]', e);
    return { dipindah: 0, galat: ringkasGalat(e) };
  }
}
