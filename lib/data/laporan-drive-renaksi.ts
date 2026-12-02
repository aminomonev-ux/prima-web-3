// lib/data/laporan-drive-renaksi.ts — penyedia laporan modul Rencana Aksi ke Drive (CONCEPT-drive-laporan-modul §14).
// Per tahun, di Rencana Aksi/<tahun>/:
//   Cetak Renaksi <tahun>.xlsx — Cetak gabungan dengan setelan bawaan layar Cetak (`DEFAULT_CETAK_FILTER`);
//   Matriks Bulanan <tahun>.xlsx — Matriks Realisasi Bulanan baris sub kegiatan (bisa diimpor balik lewat kolom ID).
// Baris = `listRencanaAksi` per tingkat, digabung seperti `apiListAll` layar (GET /api/rencana-aksi memanggil fungsi
// yang sama); penyusun = `lib/renaksi/ekspor.ts` yang juga dipakai tombol Unduh (L78).
import { createHash } from 'node:crypto';
import { sql, queryMany } from '@/lib/data/db';
import { listRencanaAksi } from '@/lib/data/rencana-aksi';
import { buatWorkbookGabungan, buatWorkbookMatriks } from '@/lib/renaksi/ekspor';
import { DEFAULT_CETAK_FILTER } from '@/app/(dashboard)/rencana-aksi/_lib/cetak-filter';
import type { RaLevel, RaRow } from '@/app/(dashboard)/rencana-aksi/_lib/types';
import { segmenTahun, tahunDisalin, type BerkasLaporan } from '@/lib/shared/laporan-drive';
import type { IsiLaporan, PenyediaLaporan } from '@/lib/data/laporan-drive';

const TINGKAT: RaLevel[] = ['tujuan', 'sasaran', 'program', 'kegiatan', 'sub-kegiatan'];

/** Semua baris setahun persis seperti yang diterima layar Cetak (lewat JSON, bentuk balasan route). */
export async function bacaSemuaRenaksi(tahun: number): Promise<RaRow[]> {
  const per = await Promise.all(TINGKAT.map(l => listRencanaAksi(tahun, l)));
  return JSON.parse(JSON.stringify(per.flat()));
}

export const penyediaRenaksi: PenyediaLaporan = {
  async daftar(tahunIni) {
    // Satu jejak per tahun: Simpan/Impor/Duplikasi menaikkan `version`/`updated_at` baris; rincian pagu & babak
    // Perubahan ikut tercetak (kolom anggaran & catatan pagu), jadi dibaca isinya.
    const rows = await queryMany<{ tahun: number; n: number; sub: number; a: string | null; b: string | Date | null; p: string | null; pb: string | null }>(sql`
      SELECT r.tahun, COUNT(*) AS n, SUM(r.level = 'sub-kegiatan') AS sub, CONCAT(MAX(r.id), '/', SUM(r.version)) AS a, MAX(r.updated_at) AS b,
             (SELECT MD5(GROUP_CONCAT(CONCAT_WS('|', p.id, p.rencana_aksi_id, p.sumber, p.pagu, p.pagu_perubahan, p.urutan) ORDER BY p.id))
                FROM rencana_aksi_pagu p JOIN rencana_aksi x ON x.id = p.rencana_aksi_id WHERE x.tahun = r.tahun) AS p,
             (SELECT dimulai_pada FROM renaksi_pagu_perubahan pp WHERE pp.tahun = r.tahun) AS pb
        FROM rencana_aksi r GROUP BY r.tahun`);
    const daftar: BerkasLaporan[] = [];
    for (const r of rows) {
      const tahun = Number(r.tahun);
      if (!tahunDisalin(tahun, tahunIni) || Number(r.n) === 0) continue;
      const waktu = r.b instanceof Date ? r.b.getTime() : r.b ?? '';
      const jejak = createHash('md5').update(`${r.n}:${r.a}:${waktu}:${r.p ?? '-'}:${r.pb ?? '-'}`).digest('hex');
      const dasar = { modul: 'renaksi' as const, jenis: 'xlsx' as const, tahun, jejak, jalur: [segmenTahun('renaksi', tahun)] };
      daftar.push({ ...dasar, kunci: `renaksi:${tahun}:cetak`, nama: `Cetak Renaksi ${tahun}.xlsx` });
      if (Number(r.sub) > 0) daftar.push({ ...dasar, kunci: `renaksi:${tahun}:matriks`, nama: `Matriks Bulanan ${tahun}.xlsx` });
    }
    return daftar;
  },

  async tulis(b): Promise<IsiLaporan> {
    const [, tahunTeks, jenis] = b.kunci.split(':');
    const tahun = Number(tahunTeks);
    const semua = await bacaSemuaRenaksi(tahun);
    if (jenis === 'cetak') {
      if (semua.length === 0) return { lewat: 'belum ada data Rencana Aksi' };
      return {
        wb: await buatWorkbookGabungan(semua, DEFAULT_CETAK_FILTER, tahun),
        catatan: 'Setelan cetak bawaan layar Cetak Rencana Aksi: semua tingkat, Target & Realisasi, anggaran, outcome, triwulan.',
      };
    }
    if (jenis === 'matriks') {
      const sub = semua.filter(r => r.level === 'sub-kegiatan');
      if (sub.length === 0) return { lewat: 'belum ada sub kegiatan' };
      return {
        wb: await buatWorkbookMatriks(sub, tahun),
        catatan: 'Berkas ini bisa diunduh, diisi, lalu dimasukkan lewat Impor di Matriks Bulanan PRIMA (baris dicocokkan lewat kolom ID).',
      };
    }
    throw new Error(`Berkas Rencana Aksi tidak dikenal: ${b.kunci}`);
  },
};
