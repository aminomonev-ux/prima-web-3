// lib/lkjip/grafik.ts — model & penolong murni grafik LKJIP (multi-seri, format angka, tempel, templat).
import { angkaKetikanId, angkaSel, type TabelCell } from './tabel';

export const GRAFIK_COLORS = ['#7C5CFC', '#EF9F27', '#1D9E75', '#E24B4A', '#3B82F6', '#EC4899', '#14B8A6', '#BA7517', '#06B6D4', '#8B5CF6'];
export type GrafikChartType = 'pie' | 'bar' | 'line' | 'combo';
export type GrafikOrientasi = 'vertikal' | 'horizontal';
export type GrafikFormatAngka = 'angka' | 'desimal' | 'rupiah' | 'persen' | 'ringkas';
export type GrafikPosisiLegenda = 'atas' | 'bawah' | 'sembunyi';
export type GrafikSeries = { id: string; nama: string; warna: string };
export type GrafikDatum = { label: string; value: number; values?: Record<string, number> };

export const SERI_BAWAAN: GrafikSeries = { id: 'nilai', nama: 'Nilai', warna: '' };

// Tampilan grafik lama dipertahankan: pie berlabel (dengan legenda), bar/line tanpa legenda.
export function labelAngkaBawaan(chartType: string): boolean {
  return chartType === 'pie';
}

export function posisiLegendaBawaan(chartType: string): GrafikPosisiLegenda {
  return chartType === 'pie' ? 'atas' : 'sembunyi';
}

export function normalisasiSeries(series?: GrafikSeries[] | null): GrafikSeries[] {
  const bersih: GrafikSeries[] = [];
  for (const s of series ?? []) {
    if (!s || !s.id) continue;
    const dasar = String(s.id).slice(0, 40);
    let id = dasar;
    let n = 2;
    while (bersih.some(x => x.id === id)) id = `${dasar.slice(0, 36)}-${n++}`;
    bersih.push({
      id,
      nama: String(s.nama ?? '').slice(0, 80) || `Seri ${bersih.length + 1}`,
      warna: String(s.warna ?? '').slice(0, 20),
    });
  }
  return bersih.length ? bersih : [{ ...SERI_BAWAAN }];
}

export function idSeriBaru(series: GrafikSeries[]): string {
  const ada = new Set(series.map(s => s.id));
  let i = series.length + 1;
  while (ada.has(`seri-${i}`)) i++;
  return `seri-${i}`;
}

export function nilaiSeri(row: GrafikDatum, seriesId: string, index: number): number {
  const v = row.values?.[seriesId];
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  return index === 0 && Number.isFinite(row.value) ? row.value : 0;
}

export function warnaSeri(series: GrafikSeries, index: number): string {
  return series.warna || GRAFIK_COLORS[index % GRAFIK_COLORS.length];
}

/** Nilai grafik ditulis seperti nominal di dokumen: titik ribuan, koma desimal (id-ID). */
export function tulisNilaiGrafik(n: number): string {
  return Number.isFinite(n) ? n.toLocaleString('id-ID', { maximumFractionDigits: 6 }) : '';
}

/**
 * Ketikan nilai grafik dengan aturan yang sama seperti tampilannya: titik = ribuan, koma = desimal.
 * Titik tidak pernah dibaca desimal, jadi "68.292" yang dilanjutkan ketikan tetap "68.292.764", bukan
 * berubah jadi desimal berkoma saat pindah tab.
 */
export function bacaNilaiGrafik(teks: string): number | null {
  const bersih = teks.trim().replace(/^rp\s?/i, '').replace(/\s/g, '');
  if (!/^-?\d[\d.,]*$/.test(bersih)) return null;
  const neg = bersih.startsWith('-');
  const isi = neg ? bersih.slice(1) : bersih;
  const koma = (isi.match(/,/g) ?? []).length;
  let angka: number;
  if (koma === 1) {
    const [bulat, pecahan] = isi.split(',');
    if (/[.,]/.test(pecahan)) return null;
    angka = Number(`${bulat.replace(/\./g, '')}.${pecahan}`);
  } else {
    angka = Number(isi.replace(/[.,]/g, ''));
  }
  if (!Number.isFinite(angka)) return null;
  return neg ? -angka : angka;
}

export function formatAngkaGrafik(nilai: number, format: GrafikFormatAngka): string {
  if (!Number.isFinite(nilai)) return '';
  switch (format) {
    case 'rupiah': return `Rp ${nilai.toLocaleString('id-ID', { maximumFractionDigits: 0 })}`;
    case 'persen': return `${nilai.toLocaleString('id-ID', { maximumFractionDigits: 2 })}%`;
    case 'desimal': return nilai.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    case 'ringkas': return nilai.toLocaleString('id-ID', { notation: 'compact', maximumFractionDigits: 1 });
    default: return nilai.toLocaleString('id-ID', { maximumFractionDigits: 6 });
  }
}

export function bangunDataTabel(
  rows: TabelCell[][], kepala: number, labelCol: number, valueCols: number[], kolom: string[],
): { series: GrafikSeries[]; data: GrafikDatum[] } {
  const cols = [...new Set(valueCols.filter(c => Number.isInteger(c) && c >= 0))].slice(0, 8);
  const dipakai = cols.length ? cols : [1];
  const series = dipakai.map(c => ({
    id: `kolom-${c}`,
    nama: String(kolom[c] ?? '').trim() || `Kolom ${c + 1}`,
    warna: '',
  }));
  const data = rows.slice(kepala).map((r, i) => {
    const values: Record<string, number> = {};
    for (const c of dipakai) values[`kolom-${c}`] = angkaSel(rows, kepala + i, c);
    return {
      label: String(r[labelCol]?.v ?? '').trim() || `Baris ${i + 1}`,
      value: values[`kolom-${dipakai[0]}`] ?? 0,
      values,
    };
  });
  return { series, data };
}

function bacaAngkaSel(teks: string): number {
  const n = angkaKetikanId(teks);
  if (n != null) return n;
  return /^\d[\d.,\s-]*$/.test(teks.trim()) ? Number(teks.replace(/[.,\s]/g, '')) || 0 : 0;
}

/** Tempel dari Excel: kolom pertama label, sisanya nilai seri. Baris kepala opsional. */
export function parseTempelGrafik(teks: string, seriesLama: GrafikSeries[]): { series: GrafikSeries[]; data: GrafikDatum[] } | null {
  const baris = teks.replace(/\r/g, '').split('\n')
    .map(l => l.split('\t').map(c => c.trim()))
    .filter(c => c.some(x => x !== ''));
  if (!baris.length) return null;
  const selKepala = baris[0].slice(1);
  const adaTeksKepala = selKepala.some(c => c !== '' && angkaKetikanId(c) == null);
  const labelKepala = /^(kategori|label|uraian|tahun|bulan|nama|program|kegiatan|indikator|satuan|no|kode)$/i.test((baris[0][0] ?? '').trim());
  const adaKepala = baris.length > 1 && (adaTeksKepala || labelKepala);
  const namaSeri = adaKepala ? selKepala.slice(0, 8) : [];
  const isi = adaKepala ? baris.slice(1) : baris;
  const jumlahSeri = Math.max(1, Math.min(8, adaKepala ? namaSeri.length : Math.max(1, seriesLama.length)));
  const dipakai = new Set<string>();
  const series: GrafikSeries[] = Array.from({ length: jumlahSeri }, (_, i) => {
    const lama = seriesLama[i];
    let id = lama?.id && !dipakai.has(lama.id) ? lama.id : `seri-${i + 1}`;
    let n = i + 1;
    while (dipakai.has(id)) id = `seri-${++n}`;
    dipakai.add(id);
    return {
      id,
      nama: (adaKepala ? namaSeri[i] : lama?.nama) || `Seri ${i + 1}`,
      warna: lama?.warna ?? '',
    };
  });
  const data = isi.slice(0, 50).map((cells, i) => {
    const values: Record<string, number> = {};
    series.forEach((s, j) => { values[s.id] = bacaAngkaSel(cells[j + 1] ?? ''); });
    return { label: cells[0] || `Baris ${i + 1}`, value: values[series[0].id] ?? 0, values };
  });
  return data.length ? { series, data } : null;
}

export const TEMPLAT_GRAFIK = {
  'anggaran-realisasi': {
    judul: 'Belanja APBD Tahun 2024 - 2025',
    chartType: 'bar' as GrafikChartType,
    orientation: 'horizontal' as GrafikOrientasi,
    stacked: false,
    series: [
      { id: 'anggaran', nama: 'ANGGARAN', warna: '' },
      { id: 'realisasi', nama: 'REALISASI', warna: '' },
    ],
    data: [
      { label: '2024', value: 0, values: { anggaran: 0, realisasi: 0 } },
      { label: '2025', value: 0, values: { anggaran: 0, realisasi: 0 } },
    ],
    showDataLabels: true,
    formatAngka: 'angka' as GrafikFormatAngka,
    tampilkanJudul: true,
    posisiLegenda: 'atas' as GrafikPosisiLegenda,
    tampilkanGrid: true,
    tampilkanLabelSumbu: true,
    judulSumbuX: '',
    judulSumbuY: '',
  },
  bulan: {
    judul: 'Realisasi per Bulan',
    chartType: 'line' as GrafikChartType,
    orientation: 'vertikal' as GrafikOrientasi,
    stacked: false,
    series: [{ id: 'realisasi', nama: 'REALISASI', warna: '' }],
    data: ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']
      .map(label => ({ label, value: 0, values: { realisasi: 0 } })),
    showDataLabels: false,
    formatAngka: 'ringkas' as GrafikFormatAngka,
    tampilkanJudul: true,
    posisiLegenda: 'sembunyi' as GrafikPosisiLegenda,
    tampilkanGrid: true,
    tampilkanLabelSumbu: true,
    judulSumbuX: '',
    judulSumbuY: '',
  },
} as const;
