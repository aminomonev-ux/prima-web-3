// lib/security/pembekuan.ts — "Hentikan penyimpanan sementara" (Pusat Kendali Tahap 8, §7.1): aturan MURNI, aman-klien.
//
// SUPER_ADMIN mengirim pesan + alasan + jeda + lama. Tiap tab menampilkan hitung mundur; saat batas lewat
// sakelar SELURUH APLIKASI (`app_status_global`) ditulis `readonly`, jadi semua pagar lama ikut tanpa satu
// route pun disentuh: tulis 503 `MODUL_BACA_SAJA`, baca/cetak/unduh tetap jalan, SUPER_ADMIN menembus
// (`PERAN_TEMBUS_SAKELAR`). Saat tenggat lewat sakelar dikembalikan ke keadaan sebelumnya — HANYA bila
// tidak diubah orang di tengah jalan (pesannya masih pesan kita), supaya tenggat tidak menimpa keputusan
// yang diambil sesudahnya di tab Sakelar.
// Jadwalnya SATU baris `app_config` berisi JSON — nol migrasi. Waktu = jam MySQL berbentuk teks (lihat
// `jadwal-keluar.ts`), dibandingkan sebagai teks.

import { bacaKeadaan } from '@/lib/registry/apps';
import { detikAntara, formatSisa, kapanDari } from './jadwal-keluar';

export const KUNCI_JADWAL_BEKU = 'pembekuan_jadwal';
export const PILIHAN_JEDA_BEKU_MENIT = [1, 5, 10, 15] as const;
export const JEDA_BEKU_BAWAAN_MENIT = 5;
export const PILIHAN_LAMA_BEKU_JAM = [0.5, 1, 2, 4, 8, 24] as const;
export const LAMA_BEKU_BAWAAN_JAM = 2;
export const LAMA_BEKU_MIN_JAM = 0.5;
/** Tenggat wajib dan tidak boleh "selamanya": penghentian yang lupa dibuka menahan seluruh kantor. */
export const LAMA_BEKU_MAKS_JAM = 72;
export const MIN_ALASAN_BEKU = 10;

export const PESAN_BEKU_BAWAAN =
  'Penyimpanan dihentikan sementara untuk pemeriksaan keamanan. Anda masih bisa membuka dan mencetak data. Simpan pekerjaan Anda sebelum hitungan selesai.';
export const PESAN_LAMA_BEKU_TIDAK_SAH = `Lama penghentian 30 menit sampai ${LAMA_BEKU_MAKS_JAM} jam.`;
export const PESAN_ALASAN_BEKU = `Alasan minimal ${MIN_ALASAN_BEKU} huruf.`;

export const TAHAP_BEKU = ['MENUNGGU', 'BERLAKU', 'SELESAI'] as const;
export type TahapBeku = (typeof TAHAP_BEKU)[number];

/**
 * Cara penghentian berakhir:
 * TENGGAT   = kembali sendiri saat tenggat; DIBUKA = dibuka SA lebih awal (berlaku); DIBATALKAN = dibatalkan
 * sebelum mulai; DILEWATI = saat batas, sakelar sedang PEMELIHARAAN (menulis HANYA BACA akan melonggarkannya);
 * DIUBAH = sakelar global diubah orang di tengah jalan, dibiarkan apa adanya; TERLEWAT = server tidak berjalan
 * sepanjang jendela, tak pernah diberlakukan.
 */
export const CARA_SELESAI = ['TENGGAT', 'DIBUKA', 'DIBATALKAN', 'DILEWATI', 'DIUBAH', 'TERLEWAT'] as const;
export type CaraSelesai = (typeof CARA_SELESAI)[number];

/** Keadaan sakelar global SEBELUM diberlakukan — yang dipulihkan saat selesai. */
export interface SakelarSebelum { nilai: string; pesan: string; sampai: string }

export interface JadwalBeku {
  pesan: string;
  alasan: string;
  dikirim: string;
  batas: string;
  sampai: string;
  oleh: string;
  tahap: TahapBeku;
  sebelum: SakelarSebelum | null;
  selesai_pada: string;
  selesai_cara: CaraSelesai | '';
  /** Yang membuka/membatalkan lebih awal + alasannya (keputusan #4). */
  dibuka_oleh: string;
  dibuka_alasan: string;
}

const POLA_WAKTU = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/;
const teks = (v: unknown, maks = 500) => (typeof v === 'string' ? v.slice(0, maks) : '');

/** Isi rusak = tidak ada jadwal (sama arahnya dengan `bacaJadwal` keluar otomatis). */
export function bacaJadwalBeku(nilai: string | null | undefined): JadwalBeku | null {
  if (!nilai) return null;
  let o: Record<string, unknown>;
  try {
    const v = JSON.parse(nilai) as unknown;
    if (!v || typeof v !== 'object') return null;
    o = v as Record<string, unknown>;
  } catch { return null; }
  const waktu = (k: string) => (typeof o[k] === 'string' && POLA_WAKTU.test(o[k] as string) ? (o[k] as string) : null);
  const dikirim = waktu('dikirim'), batas = waktu('batas'), sampai = waktu('sampai');
  if (!dikirim || !batas || !sampai || batas < dikirim || sampai <= batas) return null;
  const tahap = (TAHAP_BEKU as readonly string[]).includes(o.tahap as string) ? (o.tahap as TahapBeku) : null;
  if (!tahap) return null;
  const s = o.sebelum as Record<string, unknown> | null | undefined;
  const sebelum = s && typeof s === 'object' && typeof s.nilai === 'string'
    ? { nilai: s.nilai, pesan: teks(s.pesan, 1000), sampai: teks(s.sampai, 40) } : null;
  const cara = (CARA_SELESAI as readonly string[]).includes(o.selesai_cara as string) ? (o.selesai_cara as CaraSelesai) : '';
  return {
    pesan: teks(o.pesan), alasan: teks(o.alasan), dikirim, batas, sampai, oleh: teks(o.oleh, 50), tahap, sebelum,
    selesai_pada: waktu('selesai_pada') ?? '', selesai_cara: cara,
    dibuka_oleh: teks(o.dibuka_oleh, 50), dibuka_alasan: teks(o.dibuka_alasan),
  };
}

/** Lama dalam MENIT; `null` = di luar 30 menit–72 jam atau bukan angka. */
export function menitLamaBeku(jam: number): number | null {
  if (!Number.isFinite(jam)) return null;
  const menit = Math.round(jam * 60);
  return menit >= LAMA_BEKU_MIN_JAM * 60 && menit <= LAMA_BEKU_MAKS_JAM * 60 ? menit : null;
}

export function labelLamaBeku(jam: number): string {
  const menit = menitLamaBeku(jam);
  if (menit === null) return '';
  if (menit < 60) return `${menit} menit`;
  return `${(menit / 60).toLocaleString('id-ID', { maximumFractionDigits: 2 })} jam`;
}

export const alasanBekuSah = (alasan: string) => alasan.trim().length >= MIN_ALASAN_BEKU;

/** Penghentian baru ditolak selama ada yang menunggu/berlaku — dua tenggat sekaligus tidak bisa dijelaskan. */
export function alasanTolakBekukan(lama: JadwalBeku | null, sekarang: string): string | null {
  if (!lama || lama.tahap === 'SELESAI') return null;
  return lama.tahap === 'MENUNGGU'
    ? `Masih ada penghentian penyimpanan yang menunggu (mulai ${kapanDari(lama.batas, sekarang)}). Batalkan dulu kalau ingin mengubahnya.`
    : `Penyimpanan sedang dihentikan sampai ${kapanDari(lama.sampai, sekarang)}. Buka dulu kalau ingin mengubahnya.`;
}

export function alasanTolakBukaBeku(j: JadwalBeku | null, alasan: string): string | null {
  if (!j || j.tahap === 'SELESAI') return 'Tidak ada penghentian penyimpanan yang berjalan.';
  return alasanBekuSah(alasan) ? null : PESAN_ALASAN_BEKU;
}

/** `'2026-12-04 10:30:00'` → `'2026-12-04T10:30'` (bentuk `app_status_*_sampai`, `RE_SAMPAI`). */
export const keSampaiSakelar = (waktu: string) => waktu.slice(0, 16).replace(' ', 'T');

/** Ada peralihan yang harus dijalankan? Tanpa membaca sakelar — isi langkahnya ditentukan di bawah kunci. */
export function jatuhTempo(j: JadwalBeku | null, sekarang: string): boolean {
  if (!j) return false;
  return (j.tahap === 'MENUNGGU' && sekarang >= j.batas) || (j.tahap === 'BERLAKU' && sekarang >= j.sampai);
}

export type LangkahBeku =
  | { jenis: 'MULAI'; nilai: 'readonly'; pesan: string; sampai: string; sebelum: SakelarSebelum }
  | { jenis: 'LEWATI'; cara: 'DILEWATI' | 'TERLEWAT' }
  | { jenis: 'AKHIRI'; pulihkan: SakelarSebelum | null; cara: 'TENGGAT' | 'DIUBAH' };

/**
 * Langkah yang jatuh tempo pada `sekarang`, dengan keadaan sakelar global yang SEDANG tersimpan.
 * Satu pemanggilan = paling banyak satu langkah; pemanggil (`terapkanPembekuan`) mengulang sampai `null`,
 * jadi server yang mati melewati batas DAN tenggat tidak memberlakukan apa pun (TERLEWAT).
 */
export function langkahBeku(j: JadwalBeku | null, sekarang: string, global: SakelarSebelum): LangkahBeku | null {
  if (!j || j.tahap === 'SELESAI') return null;
  if (j.tahap === 'MENUNGGU') {
    if (sekarang < j.batas) return null;
    if (sekarang >= j.sampai) return { jenis: 'LEWATI', cara: 'TERLEWAT' };
    // PEMELIHARAAN lebih membatasi daripada HANYA BACA: menimpanya membuka modul yang sengaja ditutup.
    if (bacaKeadaan(global.nilai) === 'maintenance') return { jenis: 'LEWATI', cara: 'DILEWATI' };
    return { jenis: 'MULAI', nilai: 'readonly', pesan: j.pesan, sampai: keSampaiSakelar(j.sampai), sebelum: global };
  }
  if (sekarang < j.sampai) return null;
  return { jenis: 'AKHIRI', ...rencanaPulih(j, global, 'TENGGAT') };
}

/**
 * Sakelar dipulihkan hanya bila masih persis yang ditulis penghentian ini (HANYA BACA + pesan kita).
 * Kalau SA sudah mengubahnya di tab Sakelar, keputusan itu yang menang — tenggat tidak menimpanya.
 */
export function rencanaPulih<C extends 'TENGGAT' | 'DIBUKA'>(j: JadwalBeku, global: SakelarSebelum, cara: C):
  { pulihkan: SakelarSebelum | null; cara: C | 'DIUBAH' } {
  const masihKita = bacaKeadaan(global.nilai) === 'readonly' && global.pesan.trim() === j.pesan.trim();
  if (!masihKita || !j.sebelum) return { pulihkan: null, cara: cara === 'DIBUKA' ? cara : 'DIUBAH' };
  return { pulihkan: j.sebelum, cara };
}

/** Jawaban untuk tab pengguna. Hitung mundur selama MENUNGGU; spanduk selama BERLAKU. */
export type StatusBekuTab =
  | { aktif: false }
  | { aktif: true; tahap: 'MENUNGGU' | 'BERLAKU'; pesan: string; sisa_detik: number; sampai: string; kunci: string };

export function statusBekuTab(j: JadwalBeku | null, sekarang: string): StatusBekuTab {
  if (!j || j.tahap === 'SELESAI' || sekarang >= j.sampai) return { aktif: false };
  const menunggu = j.tahap === 'MENUNGGU' && sekarang < j.batas;
  return {
    aktif: true, tahap: menunggu ? 'MENUNGGU' : 'BERLAKU', pesan: j.pesan,
    sisa_detik: Math.max(0, detikAntara(sekarang, menunggu ? j.batas : j.sampai)),
    sampai: kapanDari(j.sampai, sekarang),
    // Pengenal jadwal (jam kirim) — tab yang menutup spanduknya tidak dibuka lagi kecuali jadwalnya berganti.
    kunci: j.dikirim,
  };
}

export interface RingkasBeku {
  pesan: string; alasan: string; oleh: string; dikirim: string; batas: string; sampai: string;
  tahap: TahapBeku; sekarang: string; sisa_detik: number;
  selesai_pada: string; selesai_cara: CaraSelesai | ''; dibuka_oleh: string; dibuka_alasan: string;
}

export function ringkasBeku(j: JadwalBeku | null, sekarang: string): RingkasBeku | null {
  if (!j) return null;
  const tujuan = j.tahap === 'MENUNGGU' ? j.batas : j.tahap === 'BERLAKU' ? j.sampai : sekarang;
  return {
    pesan: j.pesan, alasan: j.alasan, oleh: j.oleh, dikirim: j.dikirim, batas: j.batas, sampai: j.sampai,
    tahap: j.tahap, sekarang, sisa_detik: Math.max(0, detikAntara(sekarang, tujuan)),
    selesai_pada: j.selesai_pada, selesai_cara: j.selesai_cara, dibuka_oleh: j.dibuka_oleh, dibuka_alasan: j.dibuka_alasan,
  };
}

const LABEL_CARA: Record<CaraSelesai, string> = {
  TENGGAT: 'kembali normal sendiri saat tenggat',
  DIBUKA: 'dibuka lebih awal',
  DIBATALKAN: 'dibatalkan sebelum mulai',
  DILEWATI: 'tidak diberlakukan karena sakelar seluruh aplikasi sedang PEMELIHARAAN',
  DIUBAH: 'sakelar seluruh aplikasi sudah diubah di tab Sakelar, jadi dibiarkan apa adanya',
  TERLEWAT: 'tidak pernah diberlakukan karena server tidak berjalan sepanjang jendelanya',
};

/** Kalimat jejak audit & panel untuk akhir sebuah penghentian. */
export function kalimatSelesai(j: JadwalBeku): string {
  const cara = j.selesai_cara ? LABEL_CARA[j.selesai_cara] : 'selesai';
  const oleh = j.dibuka_oleh ? ` oleh ${j.dibuka_oleh}` : '';
  const alasan = j.dibuka_alasan ? ` (alasan: ${j.dibuka_alasan})` : '';
  return `Penghentian penyimpanan ${cara}${oleh}${alasan}.`;
}

export const kalimatHitungMundur = (sisa: number) => `Penyimpanan dihentikan sementara dalam ${formatSisa(sisa)}.`;
