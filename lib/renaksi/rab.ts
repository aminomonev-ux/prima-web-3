// lib/renaksi/rab.ts — aturan RAB (Rencana Anggaran Biaya) sub kegiatan. MURNI, aman-klien.
// Konsep: docs/konsep/renaksi/CONCEPT-renaksi-rab.md. Dipakai layar DAN server: satu rumus jumlah,
// satu pengelompok, satu pembanding pagu.
import { bulatkanDesimal } from '@/lib/shared/desimal';
import { kunciSumber, type Pagu } from '@/lib/renaksi/pagu';

export const BATAS_BARIS_RAB = 500;
export const BATAS_FAKTOR = 4;
export const PANJANG_JUDUL_RAB = 200;
export const PANJANG_URAIAN_RAB = 500;
/** Jumlah baris lama sejak mana "turun lebih dari separuh" ditanyakan dulu (L87). */
export const AMBANG_TURUN_RAB = 10;

export type TipeBarisRab = 'KELOMPOK' | 'RINCIAN';
export type JenisRab = 'MURNI' | 'PERUBAHAN';
export type StatusRab = 'DRAFT' | 'FINAL';

/** Satu faktor koefisien: `240 orang`. Volume = hasil kali semua faktor. */
export interface FaktorKoefisien { n: number; s: string }

export interface BarisRab {
  tipe: TipeBarisRab;
  uraian: string;
  rekening_kode: string | null;
  rekening_nama: string | null;
  /** Terisi = volume dihitung dari sini dan sel Volume hanya baca; null = volume diketik. */
  koefisien: FaktorKoefisien[] | null;
  volume: number | null;
  satuan: string | null;
  harga_satuan: number | null;
  keterangan: string | null;
}

export interface KopRab {
  judul: string;
  sumber: string;
  pagu: number | null;
  catatan: string | null;
}

const teks = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ').trim();
const teksAtauNull = (s: string | null | undefined) => teks(s) || null;

/** Faktor yang sah saja: angka > 0. Kosong semua = bukan koefisien. */
export function rapikanKoefisien(k: readonly FaktorKoefisien[] | null | undefined): FaktorKoefisien[] | null {
  const sah = (k ?? [])
    .filter(f => Number.isFinite(f.n) && f.n > 0)
    .slice(0, BATAS_FAKTOR)
    .map(f => ({ n: bulatkanDesimal(f.n, 2), s: teks(f.s).slice(0, 30) }));
  return sah.length ? sah : null;
}

/** `240 orang × 3 kali` → 720. null bila tanpa koefisien. */
export function volumeDariKoefisien(k: readonly FaktorKoefisien[] | null | undefined): number | null {
  const sah = rapikanKoefisien(k);
  if (!sah) return null;
  return bulatkanDesimal(sah.reduce((a, f) => a * f.n, 1), 2);
}

/** Volume yang berlaku: hasil koefisien bila ada, kalau tidak isian. */
export function volumeBaris(b: Pick<BarisRab, 'koefisien' | 'volume'>): number | null {
  return volumeDariKoefisien(b.koefisien) ?? (b.volume == null ? null : bulatkanDesimal(b.volume, 2));
}

/** Rupiah bulat. null = volume atau harga belum diisi (beda dengan nol sungguhan). */
export function jumlahRincian(b: Pick<BarisRab, 'tipe' | 'koefisien' | 'volume' | 'harga_satuan'>): number | null {
  if (b.tipe !== 'RINCIAN') return null;
  const v = volumeBaris(b);
  if (v == null || b.harga_satuan == null) return null;
  return bulatkanDesimal(v * b.harga_satuan, 0);
}

export function tulisKoefisien(k: readonly FaktorKoefisien[] | null | undefined): string {
  const sah = rapikanKoefisien(k);
  if (!sah) return '';
  return sah.map(f => `${f.n.toLocaleString('id-ID', { maximumFractionDigits: 2 })}${f.s ? ` ${f.s}` : ''}`).join(' × ');
}

/**
 * Bentuk baku satu baris — yang disimpan DAN yang dibandingkan ("isi sama tidak menulis"). Baris kelompok
 * tidak membawa angka; volume ber-koefisien selalu hasil hitung, isian kliennya diabaikan.
 */
export function bakukanBaris(b: BarisRab): BarisRab {
  if (b.tipe === 'KELOMPOK') {
    return {
      tipe: 'KELOMPOK', uraian: teks(b.uraian), rekening_kode: null, rekening_nama: null,
      koefisien: null, volume: null, satuan: null, harga_satuan: null, keterangan: teksAtauNull(b.keterangan),
    };
  }
  const koefisien = rapikanKoefisien(b.koefisien);
  return {
    tipe: 'RINCIAN',
    uraian: teks(b.uraian),
    rekening_kode: teksAtauNull(b.rekening_kode),
    rekening_nama: teksAtauNull(b.rekening_nama),
    koefisien,
    volume: volumeBaris({ koefisien, volume: b.volume }),
    satuan: teksAtauNull(b.satuan),
    harga_satuan: b.harga_satuan == null ? null : Math.round(b.harga_satuan),
    keterangan: teksAtauNull(b.keterangan),
  };
}

export function bakukanKop(k: KopRab): KopRab {
  return { judul: teks(k.judul), sumber: teks(k.sumber), pagu: k.pagu == null ? null : Math.round(k.pagu), catatan: teksAtauNull(k.catatan) };
}

/** Sidik isi dokumen — sama = Simpan tidak menulis apa pun, dan layar tidak menandai "belum tersimpan". */
export function sidikRab(kop: KopRab, baris: readonly BarisRab[]): string {
  return JSON.stringify([bakukanKop(kop), baris.map(bakukanBaris)]);
}

export interface KelompokRab {
  /** Indeks baris KELOMPOK; -1 = rincian sebelum kelompok pertama. */
  indeks: number;
  /** Urutan kelompok (0, 1, …) untuk penomoran A, B, C; -1 untuk yang tanpa kelompok. */
  nomor: number;
  rincian: number[];
  total: number;
}

/**
 * Rincian milik baris KELOMPOK terdekat DI ATASNYA. Urutan baris dipegang PRIMA (ditulis server berurutan), jadi
 * ia memang pohonnya — beda dengan berkas impor yang urutannya tidak bisa dipercaya.
 */
export function kelompokkanRab(baris: readonly BarisRab[]): KelompokRab[] {
  const hasil: KelompokRab[] = [];
  let kini: KelompokRab | null = null;
  let nomor = 0;
  baris.forEach((b, i) => {
    if (b.tipe === 'KELOMPOK') {
      kini = { indeks: i, nomor: nomor++, rincian: [], total: 0 };
      hasil.push(kini);
      return;
    }
    if (!kini) { kini = { indeks: -1, nomor: -1, rincian: [], total: 0 }; hasil.push(kini); }
    kini.rincian.push(i);
    kini.total += jumlahRincian(b) ?? 0;
  });
  return hasil;
}

export function totalRab(baris: readonly BarisRab[]): number {
  return baris.reduce((a, b) => a + (jumlahRincian(b) ?? 0), 0);
}

/** A, B, … Z, AA, AB — nomor kelompok dihitung saat digambar, tidak disimpan. */
export function hurufKelompok(nomor: number): string {
  let n = nomor, s = '';
  do { s = String.fromCharCode(65 + (n % 26)) + s; n = Math.floor(n / 26) - 1; } while (n >= 0);
  return s;
}

/** Isian yang membuat dokumen tidak bisa disimpan. null = sah. Dipakai server (penentu) dan layar. */
export function alasanTolakRab(kop: KopRab, baris: readonly BarisRab[]): string | null {
  if (teks(kop.judul).length > PANJANG_JUDUL_RAB) return `Judul paling panjang ${PANJANG_JUDUL_RAB} huruf.`;
  if (kop.pagu != null && (!Number.isFinite(kop.pagu) || kop.pagu < 0)) return 'Pagu dokumen harus rupiah bulat, tidak negatif.';
  if (baris.length > BATAS_BARIS_RAB) return `Paling banyak ${BATAS_BARIS_RAB} baris per dokumen.`;
  for (let i = 0; i < baris.length; i++) {
    const b = baris[i];
    const di = `Baris ${i + 1}`;
    if (!teks(b.uraian)) return `${di}: uraian belum diisi.`;
    if (teks(b.uraian).length > PANJANG_URAIAN_RAB) return `${di}: uraian paling panjang ${PANJANG_URAIAN_RAB} huruf.`;
    if (b.tipe !== 'RINCIAN') continue;
    if ((b.koefisien?.length ?? 0) > BATAS_FAKTOR) return `${di}: koefisien paling banyak ${BATAS_FAKTOR} faktor.`;
    if (b.koefisien?.some(f => !Number.isFinite(f.n) || f.n < 0)) return `${di}: angka koefisien tidak boleh negatif.`;
    if (b.volume != null && (!Number.isFinite(b.volume) || b.volume < 0)) return `${di}: volume tidak boleh negatif.`;
    if (b.harga_satuan != null && (!Number.isFinite(b.harga_satuan) || b.harga_satuan < 0)) return `${di}: harga satuan tidak boleh negatif.`;
    const j = jumlahRincian(b);
    if (j != null && j > Number.MAX_SAFE_INTEGER) return `${di}: jumlahnya terlalu besar.`;
  }
  return null;
}

export interface PeringatanRab { indeks: number; pesan: string }

/** Yang perlu dilihat tapi tidak menghalangi Simpan — ditulis sebaris di layar, bukan dialog. */
export function peringatanRab(baris: readonly BarisRab[]): PeringatanRab[] {
  const p: PeringatanRab[] = [];
  for (const k of kelompokkanRab(baris)) {
    const dilihat = new Map<string, number>();
    if (k.indeks >= 0 && k.rincian.length === 0) p.push({ indeks: k.indeks, pesan: 'Kelompok ini belum punya rincian.' });
    for (const i of k.rincian) {
      const b = baris[i];
      if (k.indeks < 0) p.push({ indeks: i, pesan: 'Rincian ini belum masuk kelompok mana pun.' });
      const v = volumeBaris(b);
      if (v == null) p.push({ indeks: i, pesan: 'Volume belum diisi.' });
      else if (v === 0) p.push({ indeks: i, pesan: 'Volume nol, jadi jumlahnya nol.' });
      if (b.harga_satuan == null) p.push({ indeks: i, pesan: 'Harga satuan belum diisi.' });
      const kunci = teks(b.uraian).toLowerCase();
      if (kunci && dilihat.has(kunci)) p.push({ indeks: i, pesan: `Uraian sama dengan baris ${dilihat.get(kunci)! + 1} di kelompok ini.` });
      else if (kunci) dilihat.set(kunci, i);
    }
  }
  return p;
}

export type KeadaanPagu = 'tanpa-pagu' | 'pas' | 'kurang' | 'lebih';

/** `selisih` = pagu − total (positif = masih sisa). */
export function bandingPaguDokumen(total: number, pagu: number | null): { keadaan: KeadaanPagu; selisih: number } {
  if (pagu == null) return { keadaan: 'tanpa-pagu', selisih: 0 };
  const selisih = pagu - total;
  return { keadaan: selisih === 0 ? 'pas' : selisih > 0 ? 'kurang' : 'lebih', selisih };
}

export const kunciSubRab = (program: string, kegiatan: string | null, sub: string | null): string =>
  `${program}\u0000${kegiatan ?? ''}\u0000${sub ?? ''}`;

/** Ringkas satu dokumen sejauh yang dibutuhkan daftar & pembanding pagu sub kegiatan. */
export interface RingkasDokumen {
  id: number;
  program: string;
  kegiatan: string;
  sub_kegiatan: string;
  jenis: JenisRab;
  sumber: string;
  pagu: number | null;
  total: number;
}

/**
 * Yang "diklaim" dokumen dari pagu sub kegiatan: pagu dokumennya, atau totalnya bila ia sudah melebihi pagu itu
 * (atau belum berpagu). Dokumen yang jebol pagunya sendiri tidak boleh terlihat patuh di tingkat sub kegiatan.
 */
export const bebanDokumen = (d: Pick<RingkasDokumen, 'pagu' | 'total'>): number => Math.max(d.pagu ?? 0, d.total);

export interface RingkasSub {
  kunci: string;
  dokumen: RingkasDokumen[];
  totalRab: number;
  beban: number;
  /** Pagu Renaksi sub kegiatan pada jenis yang dipilih; null = sub kegiatan belum berpagu. */
  paguRenaksi: number | null;
  /** Beban melebihi pagu Renaksi (total), atau salah satu sumber dana melebihi pagu sumbernya. */
  lebihTotal: number;
  lebihSumber: { sumber: string; beban: number; pagu: number }[];
}

/**
 * Jumlah dokumen satu sub kegiatan lawan pagu Renaksi-nya. Per sumber dana hanya untuk dokumen yang BERSUMBER dan
 * sumbernya memang ada di pagu Renaksi — dokumen tanpa sumber hanya ikut pembanding total.
 */
export function ringkasSub(kunci: string, dokumen: readonly RingkasDokumen[], pagu: Pagu | null): RingkasSub {
  const beban = dokumen.reduce((a, d) => a + bebanDokumen(d), 0);
  const perSumber = new Map<string, { sumber: string; beban: number }>();
  for (const d of dokumen) {
    if (!d.sumber) continue;
    const k = kunciSumber(d.sumber);
    const ada = perSumber.get(k) ?? { sumber: d.sumber, beban: 0 };
    ada.beban += bebanDokumen(d);
    perSumber.set(k, ada);
  }
  const lebihSumber: RingkasSub['lebihSumber'] = [];
  for (const [k, v] of perSumber) {
    const p = pagu?.perSumber.find(s => kunciSumber(s.sumber) === k);
    if (p && v.beban > p.nilai) lebihSumber.push({ sumber: v.sumber, beban: v.beban, pagu: p.nilai });
  }
  return {
    kunci, dokumen: [...dokumen],
    totalRab: dokumen.reduce((a, d) => a + d.total, 0),
    beban,
    paguRenaksi: pagu ? pagu.total : null,
    lebihTotal: pagu && beban > pagu.total ? beban - pagu.total : 0,
    lebihSumber,
  };
}

export const subMelebihiPagu = (r: RingkasSub): boolean => r.lebihTotal > 0 || r.lebihSumber.length > 0;

/**
 * Ketikan rupiah → bilangan bulat. "15.000", "15000", "Rp 15.000,00" → 15000; kosong → null.
 * Hanya KOMA yang dibaca sebagai pemisah sen: titik itu pemisah ribuan, dan "1.00" adalah "1.000" yang sedang
 * dihapus satu angkanya (= 100), bukan satu rupiah.
 */
export function bacaRupiah(s: string): number | null {
  const [bulat, sen] = s.trim().split(/,(?=\d{0,2}$)/);
  const angka = bulat.replace(/\D/g, '');
  if (!angka) return null;
  const n = Number(angka) + (sen && Number(`0.${sen}`) >= 0.5 ? 1 : 0);
  return Number.isSafeInteger(n) ? n : null;
}

export const tulisRupiah = (n: number | null | undefined): string =>
  n == null || !Number.isFinite(n) ? '' : Math.round(n).toLocaleString('id-ID');

/** Baris kosong untuk form. */
export const barisBaru = (tipe: TipeBarisRab): BarisRab => ({
  tipe, uraian: '', rekening_kode: null, rekening_nama: null, koefisien: null, volume: null, satuan: null, harga_satuan: null, keterangan: null,
});
