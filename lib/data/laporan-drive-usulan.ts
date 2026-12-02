// lib/data/laporan-drive-usulan.ts — penyedia laporan modul Usulan Kebutuhan ke Drive (CONCEPT-drive-laporan-modul §14).
// Satu berkas per tahun anggaran: Usulan/<tahun>/Rekap Usulan <tahun>.xlsx — Ringkasan + satu lembar per sub-bidang,
// lewat `buatWorkbookUsulan` yang sama dengan tombol Excel di layar Usulan (L78).
//
// Lingkup = usulan yang sudah sampai ke perencanaan, sama dengan tampilan Admin (`whereVerifStage` di GET /api/usulan):
// Draft dan yang masih di tahap Bidang (diajukan/revisi/ditolak Bidang) belum menjadi usulan rumah sakit.
// Folder ini berisi SEMUA sub-bidang — dibagikan hanya ke pimpinan/perencanaan (konsep §8). Lampiran tidak ikut.
import { createHash } from 'node:crypto';
import { sql, queryMany } from '@/lib/data/db';
import { buatWorkbookUsulan } from '@/app/(dashboard)/usulan-kebutuhan/_exports';
import type { UsulanHeader, UsulanItem } from '@/app/(dashboard)/usulan-kebutuhan/_types';
import { segmenTahun, tahunDisalin, type BerkasLaporan } from '@/lib/shared/laporan-drive';
import type { IsiLaporan, PenyediaLaporan } from '@/lib/data/laporan-drive';

/** Status yang BELUM sampai ke perencanaan — cermin daftar Admin di GET /api/usulan. */
export const STATUS_BELUM_KE_PERENCANAAN = ['DRAFT', 'DIAJUKAN_REVIEW', 'REVISI_BIDANG', 'DITOLAK_BIDANG'] as const;

const KETERANGAN_DRIVE = 'Usulan yang sudah sampai ke perencanaan, semua status';

/**
 * Header & item persis seperti yang diterima layar: lewat JSON (DATE → teks ISO, DECIMAL → teks), sebab penyusunnya
 * ditulis untuk bentuk itu (`fmtTgl(r.tanggal)`, `Number(it.qty)`). Item = kolom balasan POST /api/usulan/export.
 */
export async function bacaRekapUsulan(tahun: number): Promise<{ rows: UsulanHeader[]; items: Record<number, UsulanItem[]> }> {
  const headers = await queryMany<Record<string, unknown>>(sql`
    SELECT h.*, u.nama_lengkap AS pembuat
      FROM usulan_headers h LEFT JOIN users u ON h.created_by = u.id
     WHERE h.tahun_anggaran = ${String(tahun)} AND h.status_ringkas NOT IN (${[...STATUS_BELUM_KE_PERENCANAAN]})
     ORDER BY h.sub_bidang, h.tanggal, h.id`);
  const ids = headers.map(h => Number(h.id));
  const itemRows = ids.length ? await queryMany<Record<string, unknown>>(sql`
    SELECT usulan_id, no_item, nama_barang, spesifikasi, qty, satuan, harga_est, total_est, prioritas, status,
           admin_nominal, kasubag_nominal, nominal_disetujui
      FROM usulan_items WHERE usulan_id IN (${ids}) ORDER BY usulan_id, no_item`) : [];
  const items: Record<number, Record<string, unknown>[]> = {};
  for (const it of itemRows) (items[Number(it.usulan_id)] ??= []).push(it);
  return JSON.parse(JSON.stringify({ rows: headers, items }));
}

export const penyediaUsulan: PenyediaLaporan = {
  async daftar(tahunIni) {
    const rows = await queryMany<{ tahun: string; n: number; a: string | null; b: string | Date | null; i: string | null; c: string | Date | null }>(sql`
      SELECT h.tahun_anggaran AS tahun, COUNT(DISTINCT h.id) AS n, CONCAT(MAX(h.id), '/', COUNT(i.id), '/', COALESCE(MAX(i.id), 0)) AS a,
             MAX(h.updated_at) AS b, MD5(GROUP_CONCAT(DISTINCT CONCAT(h.id, ':', h.status_ringkas) ORDER BY h.id)) AS i, MAX(i.updated_at) AS c
        FROM usulan_headers h LEFT JOIN usulan_items i ON i.usulan_id = h.id
       WHERE h.status_ringkas NOT IN (${[...STATUS_BELUM_KE_PERENCANAAN]})
       GROUP BY h.tahun_anggaran`);
    const daftar: BerkasLaporan[] = [];
    for (const r of rows) {
      const tahun = Number(r.tahun);
      if (!Number.isInteger(tahun) || !tahunDisalin(tahun, tahunIni) || Number(r.n) === 0) continue;
      const waktu = (v: string | Date | null) => (v instanceof Date ? v.getTime() : v ?? '');
      daftar.push({
        kunci: `usulan:${tahun}`, modul: 'usulan', jenis: 'xlsx', tahun,
        jalur: [segmenTahun('usulan', tahun)], nama: `Rekap Usulan ${tahun}.xlsx`,
        jejak: createHash('md5').update(`${r.n}:${r.a}:${waktu(r.b)}:${r.i}:${waktu(r.c)}`).digest('hex'),
      });
    }
    return daftar;
  },

  async tulis(b): Promise<IsiLaporan> {
    const tahun = Number(b.kunci.split(':')[1]);
    const { rows, items } = await bacaRekapUsulan(tahun);
    if (rows.length === 0) return { lewat: 'belum ada usulan yang sampai ke perencanaan' };
    return {
      wb: await buatWorkbookUsulan(rows, items, `Rekap Usulan Kebutuhan ${tahun}`, KETERANGAN_DRIVE),
      catatan: 'Berisi usulan SEMUA sub-bidang. Lampiran usulan tidak ikut — tetap dibuka lewat PRIMA.',
    };
  },
};
