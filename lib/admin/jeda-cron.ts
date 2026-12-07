// lib/admin/jeda-cron.ts — Pusat Kendali §7.1 "Jeda tugas terjadwal" (keputusan #10, Tahap 9). MURNI, aman-klien (daun).
//
// Berguna saat migrasi/pindah server: tugas yang menyalin ke Drive atau memangkas data tidak boleh jalan di tengahnya.
// Tugas yang dijeda TETAP dipanggil Task Scheduler dan TETAP berdenyut (`denganDenyut` menulis denyut bertanda dijeda),
// tapi pekerjaannya tidak dijalankan — jadi tab Tugas terjadwal menampilkannya KUNING "dijeda", bukan merah "mati".
// Tenggat wajib: jeda yang lupa dicabut akan menghentikan cadangan & retensi diam-diam.
// Satu baris `app_config` `cron_jeda` (JSON) — nol migrasi. Waktu = WIB 'YYYY-MM-DD HH:MM:SS' (`waktuSekarangWIB`).
import { JADWAL_CRON, type EndpointCron } from './jadwal-cron';

export const KUNCI_JEDA_CRON = 'cron_jeda';
/**
 * Tidak bisa dijeda:
 * - penjaga: pemantau paling dibutuhkan justru saat aplikasi sedang dibongkar, dan ia juga pemicu cadangan peralihan
 *   "hentikan penyimpanan" (Tahap 8);
 * - akses-kedaluwarsa & promotion-expire: tenggat akses berjangka dan permintaan promosi HANYA ditegakkan cron ini
 *   (`hasAppAccess` tidak membaca tenggat) — menjedanya memperpanjang wewenang yang seharusnya sudah habis.
 */
export const TAK_BISA_DIJEDA: readonly EndpointCron[] = ['penjaga', 'akses-kedaluwarsa', 'promotion-expire'];
export const BISA_DIJEDA: readonly EndpointCron[] = JADWAL_CRON.map((j) => j.endpoint).filter((e) => !TAK_BISA_DIJEDA.includes(e));
export const PILIHAN_LAMA_JEDA_JAM = [0.5, 1, 2, 4, 8, 24] as const;
export const LAMA_JEDA_MAKS_JAM = 72;
export const MIN_ALASAN_JEDA = 10;

export interface JedaCron { tugas: EndpointCron[]; sampai: string; oleh: string; alasan: string; pada: string }

const POLA_WAKTU = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/;

/** Isi rusak = tidak ada jeda (arah aman: tugas tetap jalan). Tugas tak dikenal & yang tak boleh dijeda dibuang. */
export function bacaJedaCron(nilai: unknown): JedaCron | null {
  if (nilai == null || nilai === '') return null;
  let o: Record<string, unknown>;
  try {
    const v = JSON.parse(String(nilai)) as unknown;
    if (!v || typeof v !== 'object') return null;
    o = v as Record<string, unknown>;
  } catch { return null; }
  const sampai = typeof o.sampai === 'string' && POLA_WAKTU.test(o.sampai) ? o.sampai : null;
  const tugas = Array.isArray(o.tugas) ? (o.tugas.filter((t) => (BISA_DIJEDA as readonly string[]).includes(String(t))) as EndpointCron[]) : [];
  if (!sampai || tugas.length === 0) return null;
  return {
    tugas: [...new Set(tugas)], sampai,
    oleh: typeof o.oleh === 'string' ? o.oleh.slice(0, 50) : '', alasan: typeof o.alasan === 'string' ? o.alasan.slice(0, 500) : '',
    pada: typeof o.pada === 'string' && POLA_WAKTU.test(o.pada) ? o.pada : '',
  };
}

/** Tugas ini sedang dijeda pada `sekarang`? Tenggat yang lewat = otomatis jalan lagi, tanpa siapa pun mencabutnya. */
export function sedangDijeda(j: JedaCron | null, endpoint: string, sekarang: string): boolean {
  return !!j && sekarang < j.sampai && (j.tugas as readonly string[]).includes(endpoint);
}

export const jedaBerlaku = (j: JedaCron | null, sekarang: string): JedaCron | null => (j && sekarang < j.sampai ? j : null);

export function menitLamaJeda(jam: number): number | null {
  if (!Number.isFinite(jam)) return null;
  const m = Math.round(jam * 60);
  return m >= 30 && m <= LAMA_JEDA_MAKS_JAM * 60 ? m : null;
}

export const kalimatDijeda = (j: JedaCron) =>
  `Dijeda sampai ${j.sampai.slice(0, 16)}${j.oleh ? ` oleh ${j.oleh}` : ''}. Tugas tetap dipanggil Task Scheduler, tetapi pekerjaannya dilewati.`;
