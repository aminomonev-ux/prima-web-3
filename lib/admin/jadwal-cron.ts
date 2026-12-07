// lib/admin/jadwal-cron.ts — daftar tugas terjadwal + aturan "masih hidup atau tidak" (Pusat Kendali K1).
// Konsep: docs/konsep/sistem/CONCEPT-pusat-kendali.md §2.1 K1, §4.1.
//
// BERKAS DAUN & MURNI: tanpa DB, aman-klien. Tab Tugas terjadwal, Pemeriksaan, dan `lib/bba/drive-kirim.ts`
// membaca jadwal dari SINI — jadwal di Task Scheduler kantor (panduan §9.2) tidak bisa dibaca kode, jadi
// angka di sini WAJIB sama dengan yang terpasang (uji membandingkannya dengan panduan).

export type JadwalCron =
  | { endpoint: string; label: string; tiapMenit: number; harian?: undefined }
  | { endpoint: string; label: string; harian: string; tiapMenit?: undefined };

export const JADWAL_CRON = [
  { endpoint: 'promotion-complete', label: 'Menuntaskan promosi peran', tiapMenit: 15 },
  { endpoint: 'promotion-expire',   label: 'Membatalkan promosi kedaluwarsa', tiapMenit: 60 },
  { endpoint: 'akses-kedaluwarsa',  label: 'Mencabut akses berjangka yang habis', harian: '08:30' },
  { endpoint: 'purge-retention',    label: 'Membersihkan data lewat masa simpan', harian: '08:40' },
  { endpoint: 'blud-cadangan-json', label: 'Cadangan JSON BLUD ke Drive', harian: '12:00' },
  { endpoint: 'bba-drive',          label: 'Laporan Buku Besar Aset ke Drive', tiapMenit: 2 },
  { endpoint: 'drive-arsip',        label: 'Merapikan arsip lampiran di Drive', tiapMenit: 6 },
  { endpoint: 'drive-laporan',      label: 'Laporan modul ke Drive', tiapMenit: 10 },
  { endpoint: 'penjaga',            label: 'Penjaga: mengenali pola dari jejak audit', tiapMenit: 2 },
] as const satisfies readonly JadwalCron[];

export type EndpointCron = typeof JADWAL_CRON[number]['endpoint'];

export function jadwalCron(endpoint: string): JadwalCron | undefined {
  return (JADWAL_CRON as readonly JadwalCron[]).find((j) => j.endpoint === endpoint);
}

/** Menit jadwal tugas berselang. Tugas harian → galat: pemanggilnya salah tugas. */
export function menitCron(endpoint: EndpointCron): number {
  const j = jadwalCron(endpoint);
  if (!j?.tiapMenit) throw new Error(`Tugas ${endpoint} bukan tugas berselang`);
  return j.tiapMenit;
}

export function teksJadwal(j: JadwalCron): string {
  if (j.harian !== undefined) return `harian ${j.harian.replace(':', '.')}`;
  return j.tiapMenit % 60 === 0 ? `tiap ${j.tiapMenit / 60} jam` : `tiap ${j.tiapMenit} menit`;
}

// ─── Jam kerja ───────────────────────────────────────────────────────────────

/** `hari`: 1 = Senin … 7 = Minggu. Jam 'HH:MM' WIB. */
export interface JamKerja { hari: number[]; mulai: string; selesai: string }

export const JAM_KERJA_BAWAAN: JamKerja = { hari: [1, 2, 3, 4, 5], mulai: '07:00', selesai: '17:00' };

const NAMA_HARI = ['', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];

export function teksJamKerja(j: JamKerja): string {
  const h = [...j.hari].sort((a, b) => a - b);
  const berurut = h.length > 1 && h.every((x, i) => i === 0 || x === h[i - 1] + 1);
  const hari = berurut ? `${NAMA_HARI[h[0]]}–${NAMA_HARI[h[h.length - 1]]}` : h.map((x) => NAMA_HARI[x]).join(', ');
  return `${hari} ${j.mulai.replace(':', '.')}–${j.selesai.replace(':', '.')}`;
}

const jamKeMenit = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

/** 'YYYY-MM-DD HH:MM[:SS]' (WIB) → menit sejak epoch; bentuk lain → NaN. */
export function menitWib(wib: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(wib);
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) / 60_000 : NaN;
}

export function menitKerjaSehari(j: JamKerja): number {
  return Math.max(0, jamKeMenit(j.selesai) - jamKeMenit(j.mulai));
}

/**
 * Menit yang jatuh di dalam jam kerja antara dua waktu WIB. Server PRIMA laptop yang dimatikan malam
 * dan akhir pekan: kalau keterlambatan dihitung jam dinding, SEMUA tugas merah tiap pagi (§12).
 */
export function menitKerja(dari: string, sampai: string, j: JamKerja): number {
  const a = menitWib(dari), b = menitWib(sampai);
  if (!(b > a)) return 0;
  const hari = new Set(j.hari);
  const mulai = jamKeMenit(j.mulai), selesai = jamKeMenit(j.selesai);
  let total = 0;
  const HARI = 24 * 60;
  // Batas 400 hari: tugas yang mati lebih lama dari itu sudah merah jauh sebelumnya.
  for (let d = Math.max(Math.floor(a / HARI), Math.floor(b / HARI) - 400); d <= Math.floor(b / HARI); d++) {
    const dow = new Date(d * HARI * 60_000).getUTCDay();
    if (!hari.has(((dow + 6) % 7) + 1)) continue;
    const s = Math.max(a, d * HARI + mulai), e = Math.min(b, d * HARI + selesai);
    if (e > s) total += e - s;
  }
  return total;
}

// ─── Denyut & keadaan ─────────────────────────────────────────────────────────

/** Yang ditulis tiap putaran ke `app_config` `cron_denyut:<endpoint>`. Waktu WIB 'YYYY-MM-DD HH:MM:SS'. */
export interface Denyut {
  mulai: string;
  selesai: string;
  ok: boolean;
  /** Kode HTTP balasan route. */
  kode: number;
  ringkas: string;
  /** Selesai terakhir yang berhasil — dipertahankan saat putaran berikutnya gagal. */
  terakhirOk: string | null;
  /** Tahap 9 — putaran ini dipanggil saat tugasnya dijeda: tanda hidup, pekerjaannya dilewati. */
  dijeda?: boolean;
}

export type Keadaan = 'hijau' | 'kuning' | 'merah' | 'menunggu';

export const KALI_KUNING = 2;
export const KALI_MERAH = 6;

/** Selang yang diharapkan dalam MENIT KERJA: tugas harian = satu hari kerja. */
export function selangKerja(jadwal: JadwalCron, j: JamKerja): number {
  return jadwal.tiapMenit ?? menitKerjaSehari(j);
}

/**
 * §4.1: hijau < 2× selang, kuning ≥ 2×, merah ≥ 6× / galat terakhir / belum pernah jalan sejak dikenal
 * aplikasi lebih dari 2× selang. "Menunggu" = belum pernah jalan tapi baru dikenal — tugas harian yang
 * dipasang siang hari tidak boleh merah sebelum jadwal pertamanya sempat lewat.
 */
export function keadaanCron(
  jadwal: JadwalCron, denyut: Denyut | null, dikenal: string | null, sekarang: string, j: JamKerja,
  /** Tahap 9 — jeda yang SEDANG berlaku untuk tugas ini (`jeda-cron.ts`). Dijeda = kuning, bukan merah: disengaja. */
  jeda: { sampai: string; oleh: string } | null = null,
): { keadaan: Keadaan; kalimat: string } {
  if (jeda) {
    return { keadaan: 'kuning', kalimat: `Dijeda sampai ${jeda.sampai.slice(0, 16)}${jeda.oleh ? ` oleh ${jeda.oleh}` : ''}. Tugas tetap dipanggil Task Scheduler, tetapi pekerjaannya dilewati.` };
  }
  const selang = selangKerja(jadwal, j);
  if (!denyut) {
    const sejak = dikenal ?? sekarang;
    if (selang > 0 && menitKerja(sejak, sekarang, j) >= KALI_KUNING * selang) {
      return { keadaan: 'merah', kalimat: `Belum pernah jalan sejak dikenal aplikasi (${sejak.slice(0, 16)}). Periksa tugasnya di Task Scheduler.` };
    }
    return { keadaan: 'menunggu', kalimat: 'Menunggu putaran pertama.' };
  }
  if (!denyut.ok) {
    return { keadaan: 'merah', kalimat: `Putaran terakhir gagal (${denyut.kode}): ${denyut.ringkas}` };
  }
  const telat = menitKerja(denyut.selesai, sekarang, j);
  if (selang > 0 && telat >= KALI_MERAH * selang) {
    return { keadaan: 'merah', kalimat: `Tidak jalan selama ${teksDurasi(telat)} jam kerja (jadwal ${teksJadwal(jadwal)}).` };
  }
  if (selang > 0 && telat >= KALI_KUNING * selang) {
    return { keadaan: 'kuning', kalimat: `Terlambat ${teksDurasi(telat)} jam kerja (jadwal ${teksJadwal(jadwal)}).` };
  }
  return { keadaan: 'hijau', kalimat: '' };
}

export function teksDurasi(menit: number): string {
  if (menit < 60) return `${menit} menit`;
  const jam = Math.floor(menit / 60), sisa = menit % 60;
  return sisa ? `${jam} jam ${sisa} menit` : `${jam} jam`;
}

/**
 * Ringkasan sebaris dari balasan JSON route cron — tanpa menulis ringkasan khusus di delapan route.
 * Angka & panjang larik yang bukan nol, plus `status` bila ada (mis. 'sibuk', 'belum-diatur').
 */
export function ringkasHasilCron(isi: unknown): string {
  if (!isi || typeof isi !== 'object') return '';
  const o = isi as Record<string, unknown>;
  if (o.ok === false) return String(o.message ?? 'gagal').slice(0, 200);
  const bagian: string[] = [];
  if (typeof o.status === 'string') bagian.push(o.status);
  for (const [k, v] of Object.entries(o)) {
    if (k === 'ok' || k === 'status' || /^(durasi|duration)_ms$/.test(k)) continue;
    const n = typeof v === 'number' ? v : Array.isArray(v) ? v.length : null;
    if (n) bagian.push(`${k.replace(/_/g, ' ')} ${n}`);
  }
  return (bagian.length ? bagian.join(' · ') : 'tidak ada yang dikerjakan').slice(0, 200);
}
