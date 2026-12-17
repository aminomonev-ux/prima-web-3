// lib/kinerja/kelompok-belanja.ts — aturan murni pengelompokan belanja (tabel LKJIP 25–28).
// Satu tempat untuk kunci pencocokan Rekening↔SSK, status turunan, dan label jenis.

export type JenisKelompokBelanja = 'PEGAWAI' | 'BARANG_JASA' | 'MODAL';

export const JENIS_KELOMPOK_BELANJA: readonly JenisKelompokBelanja[] = ['PEGAWAI', 'BARANG_JASA', 'MODAL'];

export const LABEL_JENIS_KELOMPOK_BELANJA: Record<JenisKelompokBelanja, string> = {
  PEGAWAI: 'Pegawai',
  BARANG_JASA: 'Barang dan Jasa',
  MODAL: 'Modal',
};

export interface KelompokBelanjaRingkas {
  id: number;
  jenis: JenisKelompokBelanja;
  nama: string;
  urut: number;
}

export interface BarisKelompokSsk {
  uraian_ssk?: string | null;
  uraian?: string | null;
  kelompok_belanja_id?: number | null;
}

export interface BarisKelompokRekening {
  uraian_ssk?: string | null;
  uraian?: string | null;
}

export const kunciKelompokRekening = (r: BarisKelompokRekening): string =>
  `${r.uraian_ssk ?? ''}||${r.uraian ?? ''}`;

export type ModeCocokKelompok = 'rekening' | 'uraian' | 'keduanya';

export interface OpsiCocokKelompok {
  cari: string;
  mode: ModeCocokKelompok;
  hanyaBelum: boolean;
}

/** Cocokkan kata kunci dengan uraian rekening dan/atau uraian SSK (huruf kecil, potongan teks). */
export function cocokCariKelompok(r: BarisKelompokSsk, cari: string, mode: ModeCocokKelompok): boolean {
  const q = cari.trim().toLowerCase();
  if (!q) return false;
  const rek = String(r.uraian ?? '').toLowerCase();
  const uraianSsk = String(r.uraian_ssk ?? '').toLowerCase();
  if (mode === 'rekening') return rek.includes(q);
  if (mode === 'uraian') return uraianSsk.includes(q);
  return rek.includes(q) || uraianSsk.includes(q);
}

/** Indeks baris yang cocok untuk pengelompokan massal; kata kunci kosong = tidak ada yang cocok. */
export function indeksCocokKelompok(
  rows: readonly BarisKelompokSsk[],
  opsi: OpsiCocokKelompok,
): number[] {
  if (!opsi.cari.trim()) return [];
  const hasil: number[] = [];
  rows.forEach((r, i) => {
    if (opsi.hanyaBelum && r.kelompok_belanja_id != null) return;
    if (cocokCariKelompok(r, opsi.cari, opsi.mode)) hasil.push(i);
  });
  return hasil;
}

export type StatusKelompok =
  | { status: 'cocok'; jenis: JenisKelompokBelanja; nama: string }
  | { status: 'belum' }
  | { status: 'campur' }
  | { status: 'tanpa' };

export function petaKelompokSsk(
  sskRows: readonly BarisKelompokSsk[],
  master: readonly KelompokBelanjaRingkas[],
): Map<string, StatusKelompok> {
  const perKunci = new Map<string, Set<number | null>>();
  for (const r of sskRows) {
    const k = kunciKelompokRekening(r);
    const set = perKunci.get(k) ?? new Set<number | null>();
    set.add(r.kelompok_belanja_id ?? null);
    perKunci.set(k, set);
  }
  const perId = new Map(master.map(m => [m.id, m]));
  const hasil = new Map<string, StatusKelompok>();
  for (const [k, set] of perKunci) {
    if (set.size > 1) { hasil.set(k, { status: 'campur' }); continue; }
    const id = [...set][0];
    if (id == null) { hasil.set(k, { status: 'belum' }); continue; }
    const m = perId.get(id);
    hasil.set(k, m ? { status: 'cocok', jenis: m.jenis, nama: m.nama } : { status: 'belum' });
  }
  return hasil;
}

export function kelompokUntukRekening(
  r: BarisKelompokRekening,
  peta: ReadonlyMap<string, StatusKelompok>,
): { jenis: string; sub: string } {
  const s = peta.get(kunciKelompokRekening(r));
  if (!s || s.status === 'tanpa') return { jenis: '—', sub: '—' };
  if (s.status === 'belum') return { jenis: 'Belum dikelompokkan', sub: 'Belum dikelompokkan' };
  if (s.status === 'campur') return { jenis: 'Campur', sub: 'Campur' };
  return { jenis: LABEL_JENIS_KELOMPOK_BELANJA[s.jenis], sub: s.nama };
}
