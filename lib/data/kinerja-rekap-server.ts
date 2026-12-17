// lib/data/kinerja-rekap-server.ts — Rekap per Indikator Renaksi versi SERVER (dipakai route IKI
// capaian & halaman Keselarasan). Memakai jalur yang sama dengan Cetak/Laporan: muatBahanRekap +
// hitungRekapIndikator, jadi angkanya tidak lahir dari rumus kedua (L78/L88).
import { sql, queryMany } from '@/lib/data/db';
import { getMasterRows } from '@/lib/data/kinerja';
import { daftarIndikatorRenaksiRollup } from '@/lib/data/kinerja-indikator';
import { ambilKinerjaServer } from '@/lib/data/kinerja-baca';
import { muatBahanRekap } from '@/lib/kinerja/muat-rekap';
import { hitungRekapIndikator, type HasilRekapIndikator } from '@/lib/kinerja/rekap-indikator';

export async function rekapIndikatorServer(
  tahun: number,
  pilihan: 'berlaku' | 'murni' = 'berlaku',
  sdBulan = 12,
): Promise<{ hasil: HasilRekapIndikator; adaData: boolean }> {
  const bahan = await muatBahanRekap(String(tahun), pilihan, ambilKinerjaServer);
  const [master, daftarIndikator] = await Promise.all([
    getMasterRows(String(tahun), 'uraian_ssk', null),
    daftarIndikatorRenaksiRollup(String(tahun)),
  ]);
  const hasil = hitungRekapIndikator({
    items: bahan.items, rows: bahan.rows, sdBulan, sskRows: master, daftarIndikator, gulung: true,
  });
  return { hasil, adaData: bahan.items.length > 0 || bahan.rows.length > 0 };
}

/** Id indikator Renaksi yang ditunjuk penanda indikator di Master E-Anggaran tahun itu. */
export async function indikatorTertautEanggaranServer(tahun: number): Promise<Set<number>> {
  const rows = await queryMany<{ renaksi_indikator_id: number | null }>(sql`
    SELECT DISTINCT renaksi_indikator_id FROM kinerja_master
    WHERE tahun = ${String(tahun)} AND renaksi_indikator_id IS NOT NULL
  `);
  return new Set(rows.map(r => Number(r.renaksi_indikator_id)).filter(n => Number.isFinite(n)));
}
