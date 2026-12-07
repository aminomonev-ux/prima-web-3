// lib/admin/status-keamanan.ts — checklist tab Status Admin yang DIHITUNG, bukan diketik.
// Konsep: docs/konsep/sistem/CONCEPT-pusat-kendali.md §2.3 (S1, S3), prinsip 4 "jujur".
//
// MURNI (tanpa DB): fakta dikumpulkan `GET /api/admin/system-status` + header yang dibaca
// peramban, aturannya di sini supaya bisa diuji. Baris yang tidak bisa dibuktikan tidak ditulis.
import {
  BCRYPT_COST, LOCK_DURATION_MINUTES, LOGIN_IP_BURST, MAX_LOGIN_ATTEMPTS,
  RATE_LIMIT_REQUESTS, RATE_LIMIT_WINDOW_SECONDS, SESSION_ABSOLUTE_LIFETIME_HOURS, SESSION_INACTIVE_MINUTES,
} from '@/lib/constants';
import { putusanInduk, sisaTakTerbaca, type IndukDisimpulkan } from '@/lib/services/drive-status';

export type Nada = 'ok' | 'waspada' | 'bahaya' | 'catatan';

export interface BarisStatus { kunci: string; label: string; nada: Nada; nilai: string; catatan?: string }

export interface PeriksaBerbagiTersimpan {
  diperiksa: number; takTerbaca: number; publik: { nama: string; folderId: string }[];
  indukDisimpulkan?: IndukDisimpulkan;
}

export interface FaktaServer {
  /** Protokol permintaan yang dilihat server (`x-forwarded-proto` bila dipercaya, kalau tidak dari URL). */
  protokol: 'http' | 'https';
  cookieSecure: boolean;
  percayaHeaderProxy: boolean;
  backendRateLimit: 'upstash' | 'local' | 'none';
  /** Panjang minimum & syarat huruf/angka, DIUJI terhadap `StrongPasswordSchema`. */
  sandi: { minimal: number | null; besar: boolean; kecil: boolean; angka: boolean };
  /** `information_schema` — null = tak terbaca. */
  lebarKolomAudit: number | null;
  jenisAuditTerpanjang: { nama: string; panjang: number };
  enumEmailKurang: string[] | null;
  driveUji: { waktu: string; berbagi?: PeriksaBerbagiTersimpan } | null;
  /** 'YYYY-MM-DD HH:MM:SS' WIB. */
  sekarang: string;
}

/** Dibaca peramban dari jawaban halaman (HEAD) — `null` = belum/gagal diperiksa. */
export interface FaktaHeader { csp: boolean; xFrame: boolean; hsts: boolean }

export const BATAS_UMUR_UJI_DRIVE_HARI = 30;

function selisihHari(dari: string, sampai: string): number | null {
  const a = Date.parse(dari.replace(' ', 'T') + 'Z');
  const b = Date.parse(sampai.replace(' ', 'T') + 'Z');
  if (Number.isNaN(a) || Number.isNaN(b)) return null;
  return Math.floor((b - a) / 86_400_000);
}

/** S3 — berbagi folder Drive dari hasil Uji TERSIMPAN (Admin tidak memanggil Google). */
export function barisBerbagiDrive(f: Pick<FaktaServer, 'driveUji' | 'sekarang'>): BarisStatus {
  const dasar = { kunci: 'drive-berbagi', label: 'Berbagi folder Drive' };
  const u = f.driveUji;
  if (!u) return { ...dasar, nada: 'waspada', nilai: 'belum pernah diuji', catatan: 'Tekan Uji di tab Drive & Backup.' };
  if (!u.berbagi) {
    return { ...dasar, nada: 'waspada', nilai: 'belum diperiksa', catatan: 'Uji terakhir dibuat sebelum pemeriksaan berbagi ada. Tekan Uji lagi.' };
  }
  const b = u.berbagi;
  const induk = putusanInduk(b.indukDisimpulkan);
  if (b.publik.length > 0) {
    // Semua saksi melaporkannya (≥ 2) = hampir pasti folder INDUK yang dibuka; menutup subfolder satu per satu tidak menolong.
    const dariInduk = induk === 'publik' && (b.indukDisimpulkan?.anak ?? 0) >= 2
      ? ' Semua subfolder melaporkannya, jadi kemungkinan folder induknya yang dibuka. Tutup di folder induk.' : '';
    return {
      ...dasar, nada: 'bahaya', nilai: `${b.publik.length} folder publik`,
      catatan: `Dibagikan "siapa saja yang memiliki link": ${b.publik.map((p) => p.nama).join(', ')}. Ubah ke Restricted di Drive.${dariInduk}`,
    };
  }
  const umur = selisihHari(u.waktu, f.sekarang);
  if (umur !== null && umur > BATAS_UMUR_UJI_DRIVE_HARI) {
    return { ...dasar, nada: 'waspada', nilai: `uji ${umur} hari lalu`, catatan: 'Izin berbagi bisa diubah di Drive kapan saja. Tekan Uji lagi.' };
  }
  const sisa = sisaTakTerbaca(b);
  if (sisa > 0) {
    return {
      ...dasar, nada: 'waspada', nilai: `${sisa} folder tidak terbaca`,
      catatan: 'Akun PRIMA tidak bisa membaca izin folder ini, dan izinnya tidak bisa disimpulkan dari subfoldernya. Tekan Uji lagi. Kalau tetap begini, periksa langsung di Drive.',
    };
  }
  // Di sini tidak ada folder publik sama sekali, jadi semua saksi bersih: jumlahnya = `anak`.
  return induk === 'tertutup'
    ? { ...dasar, nada: 'ok', nilai: `${b.diperiksa} folder tertutup`, catatan: `Folder induk disimpulkan tertutup dari ${b.indukDisimpulkan!.anak} subfoldernya (izin folder menurun ke isinya).` }
    : { ...dasar, nada: 'ok', nilai: `${b.diperiksa} folder tertutup` };
}

export function susunStatusKeamanan(f: FaktaServer, h: FaktaHeader | null): BarisStatus[] {
  const baris: BarisStatus[] = [];
  const http = f.protokol === 'http';

  baris.push({ kunci: 'kunci-akun', label: 'Kunci akun', nada: 'ok', nilai: `${MAX_LOGIN_ATTEMPTS} kali salah, terkunci ${LOCK_DURATION_MINUTES} menit`, catatan: 'Disimpan di MySQL, jadi tidak hilang saat aplikasi dijalankan ulang.' });

  baris.push(f.percayaHeaderProxy
    ? { kunci: 'rem-login', label: 'Rem login per IP', nada: 'ok', nilai: `${LOGIN_IP_BURST}/menit per IP` }
    : { kunci: 'rem-login', label: 'Rem login per IP', nada: 'catatan', nilai: `${LOGIN_IP_BURST}/menit, dihitung bersama untuk seluruh kantor`, catatan: 'Alamat IP pengguna tidak terbaca tanpa Nginx (TRUST_PROXY_HEADERS=false). Akun tetap dijaga oleh kunci per akun di atas.' });

  baris.push(f.backendRateLimit === 'none'
    ? { kunci: 'rem-laju', label: 'Rem laju API', nada: 'catatan', nilai: `${RATE_LIMIT_REQUESTS}/${RATE_LIMIT_WINDOW_SECONDS} dtk · memori`, catatan: 'Hitungan per proses, kembali nol saat PM2 restart. Normal untuk satu proses (panduan §11.3).' }
    : { kunci: 'rem-laju', label: 'Rem laju API', nada: 'ok', nilai: `${RATE_LIMIT_REQUESTS}/${RATE_LIMIT_WINDOW_SECONDS} dtk · ${f.backendRateLimit === 'local' ? 'Redis lokal' : 'Upstash'}` });

  const s = f.sandi;
  const sandiKuat = s.minimal !== null && s.minimal >= 8 && s.besar && s.kecil && s.angka;
  baris.push({
    kunci: 'sandi', label: 'Aturan kata sandi', nada: sandiKuat ? 'ok' : 'bahaya',
    nilai: s.minimal === null ? 'tak terbaca' : `min ${s.minimal}${s.besar ? ' + A-Z' : ''}${s.kecil ? ' + a-z' : ''}${s.angka ? ' + 0-9' : ''}`,
  });

  baris.push({ kunci: 'bcrypt', label: 'Hash kata sandi', nada: BCRYPT_COST >= 10 ? 'ok' : 'bahaya', nilai: `bcrypt cost ${BCRYPT_COST}` });

  baris.push({ kunci: 'sesi', label: 'Batas sesi', nada: 'ok', nilai: `${SESSION_INACTIVE_MINUTES} menit diam · maks ${SESSION_ABSOLUTE_LIFETIME_HOURS / 24} hari` });

  if (http) {
    baris.push({ kunci: 'cookie', label: 'Cookie sesi', nada: 'catatan', nilai: 'HTTP-Only, tanpa Secure', catatan: 'Server HTTP di LAN: cookie Secure tidak bisa dipakai (panduan §11.1).' });
  } else {
    baris.push(f.cookieSecure
      ? { kunci: 'cookie', label: 'Cookie sesi', nada: 'ok', nilai: 'HTTP-Only + Secure' }
      : { kunci: 'cookie', label: 'Cookie sesi', nada: 'bahaya', nilai: 'HTTPS tapi tanpa Secure', catatan: 'Hapus COOKIE_SECURE=false dari .env.local.' });
  }

  if (http) {
    baris.push({ kunci: 'https', label: 'HTTPS / HSTS', nada: 'waspada', nilai: 'tidak berlaku (HTTP)', catatan: 'Lalu lintas LAN tidak terenkripsi. HSTS diabaikan peramban lewat HTTP. Lihat panduan §11.2.' });
  } else if (h === null) {
    baris.push({ kunci: 'https', label: 'HTTPS / HSTS', nada: 'catatan', nilai: 'HTTPS · HSTS belum diperiksa' });
  } else {
    baris.push(h.hsts
      ? { kunci: 'https', label: 'HTTPS / HSTS', nada: 'ok', nilai: 'HTTPS + HSTS' }
      : { kunci: 'https', label: 'HTTPS / HSTS', nada: 'waspada', nilai: 'HTTPS tanpa HSTS' });
  }

  if (h === null) {
    baris.push({ kunci: 'csp', label: 'Header keamanan', nada: 'catatan', nilai: 'belum diperiksa' });
  } else {
    const kurang = [!h.csp && 'Content-Security-Policy', !h.xFrame && 'X-Frame-Options'].filter(Boolean) as string[];
    baris.push(kurang.length === 0
      ? { kunci: 'csp', label: 'Header keamanan', nada: 'ok', nilai: 'CSP nonce + X-Frame-Options' }
      : { kunci: 'csp', label: 'Header keamanan', nada: 'bahaya', nilai: `tidak ada: ${kurang.join(', ')}`, catatan: 'Periksa proxy.ts & next.config.ts di server.' });
  }

  const t = f.jenisAuditTerpanjang;
  if (f.lebarKolomAudit === null) {
    baris.push({ kunci: 'audit', label: 'Jejak audit', nada: 'waspada', nilai: 'lebar kolom tidak terbaca' });
  } else if (f.lebarKolomAudit < t.panjang) {
    baris.push({
      kunci: 'audit', label: 'Jejak audit', nada: 'bahaya', nilai: `kolom ${f.lebarKolomAudit} < ${t.panjang} huruf`,
      catatan: `Peristiwa ${t.nama} (dan yang sepanjang itu) tidak pernah tercatat. Jalankan migration-audit-email-lebar.sql.`,
    });
  } else {
    baris.push({ kunci: 'audit', label: 'Jejak audit', nada: 'ok', nilai: `kolom ${f.lebarKolomAudit} ≥ ${t.panjang} huruf` });
  }

  if (f.enumEmailKurang === null) {
    baris.push({ kunci: 'log-email', label: 'Log email', nada: 'waspada', nilai: 'status tidak terbaca' });
  } else if (f.enumEmailKurang.length > 0) {
    baris.push({ kunci: 'log-email', label: 'Log email', nada: 'bahaya', nilai: `status hilang: ${f.enumEmailKurang.join(', ')}`, catatan: 'Catatan email ditolak tanpa pesan. Jalankan migration-audit-email-lebar.sql.' });
  } else {
    baris.push({ kunci: 'log-email', label: 'Log email', nada: 'ok', nilai: 'semua status tercatat' });
  }

  baris.push(barisBerbagiDrive(f));
  return baris;
}

export type TingkatKeamanan = 'AMAN' | 'PERLU PERHATIAN' | 'BAHAYA';

/** Baris `catatan` (keterbatasan LAN yang sudah diketahui) tidak menurunkan tingkat. */
export function tingkatKeamanan(baris: BarisStatus[]): TingkatKeamanan {
  if (baris.some((b) => b.nada === 'bahaya')) return 'BAHAYA';
  if (baris.some((b) => b.nada === 'waspada')) return 'PERLU PERHATIAN';
  return 'AMAN';
}

/** S1: panjang minimum kata sandi DIUJI pada skema sungguhan, bukan disalin angkanya. */
export function ujiAturanSandi(lolos: (calon: string) => boolean): FaktaServer['sandi'] {
  let minimal: number | null = null;
  for (let n = 3; n <= 64; n++) {
    if (lolos('Aa1' + 'b'.repeat(n - 3))) { minimal = n; break; }
  }
  const panjang = Math.max(minimal ?? 12, 12);
  const isi = (dasar: string) => dasar + 'x'.repeat(Math.max(0, panjang - dasar.length));
  return {
    minimal,
    besar: !lolos(isi('aa1')),
    kecil: !lolos(isi('AA1').toUpperCase()),
    angka: !lolos(isi('Aab')),
  };
}
