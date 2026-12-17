// lib/iki/capaian.ts — penyaring angka E-Anggaran untuk kartu IKI ber-renaksi_id (butir 11). PURE.
// Hanya realisasi KEUANGAN (bukan capaian kinerja). Indikator tanpa angka tidak ditampilkan.

export interface BarisCapaianSumber {
  id: number;
  pagu: number;
  realKeu: number;
}

export interface CapaianIndikator {
  pagu: number;
  realKeu: number;
  /** null bila pagu 0 — jangan tampilkan "0%". */
  persen: number | null;
}

/** Saring hasil rekap E-Anggaran ke id Renaksi yang diminta; id tanpa angka dilewati. */
export function petakanCapaianRenaksi(
  rows: readonly BarisCapaianSumber[],
  ids: readonly number[],
): Map<number, CapaianIndikator> {
  const m = new Map<number, CapaianIndikator>();
  const diminta = new Set(ids.map(Number));
  for (const r of rows) {
    const id = Number(r.id);
    if (!diminta.has(id)) continue;
    if (!(r.pagu > 0 || r.realKeu > 0)) continue;
    m.set(id, {
      pagu: r.pagu, realKeu: r.realKeu,
      persen: r.pagu > 0 ? Math.round((r.realKeu / r.pagu) * 10000) / 100 : null,
    });
  }
  return m;
}

/** "Rp 1.234.567 dari pagu Rp 2.000.000 (61,7%)" — teks baca-saja ringkas. */
export function kalimatCapaianKeuangan(c: CapaianIndikator): string {
  const rp = (n: number) => 'Rp ' + Math.round(n).toLocaleString('id-ID');
  return `Realisasi keuangan E-Anggaran: ${rp(c.realKeu)} dari pagu ${rp(c.pagu)}${c.persen == null ? '' : ` (${c.persen.toLocaleString('id-ID')}%)`}`;
}
