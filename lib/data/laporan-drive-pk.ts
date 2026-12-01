// lib/data/laporan-drive-pk.ts — penyedia laporan modul Perjanjian Kinerja ke Drive (CONCEPT-drive-laporan-modul §3).
// Hanya dokumen FINAL (keputusan pemilik butir 1): Word yang TERSIMPAN saat Finalisasi (`pk_dokumen.generated_file`),
// apa adanya — sama dengan Unduh Word di Riwayat. Lampiran BLUD per PJ tidak ikut: lampiran itu dipilih versinya saat
// unduh, bukan bagian berkas FINAL.
import { sql, queryMany, queryOne } from '@/lib/data/db';
import { namaFolderAman } from '@/lib/shared/arsip-folder';
import { segmenTahun, tahunDisalin, type BerkasLaporan } from '@/lib/shared/laporan-drive';
import type { IsiLaporan, PenyediaLaporan } from '@/lib/data/laporan-drive';

const LABEL_JENIS = { MURNI: 'Murni', PERUBAHAN: 'Perubahan' } as const;

export const penyediaPk: PenyediaLaporan = {
  async daftar(tahunIni) {
    const rows = await queryMany<{ id: number; tahun: string; jenis_pk: 'MURNI' | 'PERUBAHAN'; unit: string; nama: string; tgl: string; version: number; dibuat: string | null; ukuran: number | null }>(sql`
      SELECT id, tahun, jenis_pk, unit_pertama AS unit, nama_pertama AS nama, DATE_FORMAT(tanggal_dokumen, '%Y-%m-%d') AS tgl,
             version, DATE_FORMAT(generated_at, '%Y-%m-%d %H:%i:%s') AS dibuat, generated_filesize AS ukuran
        FROM pk_dokumen WHERE status = 'FINAL' AND generated_file IS NOT NULL ORDER BY tahun, jenis_pk, unit_pertama, id`);
    const daftar: BerkasLaporan[] = [];
    for (const r of rows) {
      const tahun = Number(r.tahun);
      if (!Number.isInteger(tahun) || !tahunDisalin(tahun, tahunIni)) continue;
      daftar.push({
        kunci: `pk:${r.id}`, modul: 'pk', jenis: 'docx', tahun,
        jalur: [segmenTahun('pk', tahun), { kunci: `laporan:pk:${tahun}:${r.jenis_pk}`, nama: LABEL_JENIS[r.jenis_pk] }],
        nama: `${namaFolderAman(r.unit)} - ${namaFolderAman(r.nama)} (${r.tgl}).docx`,
        jejak: `${r.version}:${r.dibuat ?? ''}:${r.ukuran ?? ''}`,
      });
    }
    return daftar;
  },

  async tulis(b): Promise<IsiLaporan> {
    const r = await queryOne<{ generated_file: Buffer | null }>(sql`
      SELECT generated_file FROM pk_dokumen WHERE id = ${Number(b.kunci.split(':')[1])} AND status = 'FINAL' LIMIT 1`);
    if (!r?.generated_file) throw new Error('Berkas Word FINAL tidak ditemukan.');
    return { buffer: Buffer.from(r.generated_file) };
  },
};
