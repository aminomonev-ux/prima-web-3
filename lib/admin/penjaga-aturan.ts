// lib/admin/penjaga-aturan.ts — aturan Penjaga fase 1 (Pusat Kendali §6.2–6.3): mengenali pola dari jejak audit.
// Konsep: docs/konsep/sistem/CONCEPT-pusat-kendali.md §6.
//
// MURNI & aman-klien: baris audit masuk, dugaan keluar. DB, kunci, dan lonceng di `penjaga-data.ts`. Angka bawaan di
// bawah sengaja longgar — angka yang dipakai kantor diatur di panel (§6.2 "angka ambang tidak ditulis di repo":
// repo ini publik, ambang yang terbaca dari sini bisa dihindari dengan menebak satu di bawahnya).
import { z } from 'zod';
import { golonganPantau, type GolonganPantau } from '@/lib/security/pantau-audit';
import type { JamKerja } from '@/lib/admin/jadwal-cron';

export const KODE_ATURAN = ['A1a', 'A1b', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8'] as const;
export type KodeAturan = typeof KODE_ATURAN[number];

export const TINGKAT = ['RENDAH', 'SEDANG', 'TINGGI', 'KRITIS'] as const;
export type Tingkat = typeof TINGKAT[number];

export const STATUS_INSIDEN = ['BARU', 'DIPERIKSA', 'SELESAI', 'DIABAIKAN'] as const;
export type StatusInsiden = typeof STATUS_INSIDEN[number];
export const STATUS_TERBUKA: readonly StatusInsiden[] = ['BARU', 'DIPERIKSA'];

export interface InfoAturan {
  label: string;
  tingkat: Tingkat;
  golongan: GolonganPantau;
  /** Kabar saja: tercatat & tampil, tanpa lonceng (A3 — unduhan borongan bisa sah, mis. cetak akhir bulan). */
  kabarSaja?: boolean;
  /** Tidak bisa dimatikan / diatur ambangnya, tidak pernah ditenangkan (A7 Super Admin baru, A8 pemantau dilonggarkan). */
  tetap?: boolean;
  /** Arti angka ambang di panel. */
  satuan: string;
}

export const ATURAN_PENJAGA: Record<KodeAturan, InfoAturan> = {
  A1a: { label: 'Sandi salah berulang pada satu akun', tingkat: 'SEDANG', golongan: 'LOGIN_GAGAL', satuan: 'kali gagal' },
  A1b: { label: 'Sandi salah pada banyak akun berbeda', tingkat: 'TINGGI', golongan: 'LOGIN_GAGAL', satuan: 'akun berbeda' },
  A2: { label: 'Berulang ditolak membuka berkas orang lain', tingkat: 'TINGGI', golongan: 'BERKAS_DITOLAK', satuan: 'kali ditolak' },
  A3: { label: 'Unduhan atau ekspor borongan', tingkat: 'SEDANG', golongan: 'UNDUHAN', kabarSaja: true, satuan: 'unduhan' },
  A4: { label: 'Perubahan wewenang yang tidak lazim', tingkat: 'SEDANG', golongan: 'WEWENANG', satuan: 'perubahan pada satu orang' },
  A5: { label: 'Sakelar dimatikan-dinyalakan berulang', tingkat: 'SEDANG', golongan: 'SAKELAR', satuan: 'perubahan sakelar' },
  A6: { label: 'Penyalahgunaan yang dikenali modul', tingkat: 'SEDANG', golongan: 'PENYALAHGUNAAN', satuan: 'peristiwa' },
  A7: { label: 'Super Admin baru lahir', tingkat: 'TINGGI', golongan: 'WEWENANG', tetap: true, satuan: '' },
  // §5.2: melonggarkan ambang diam-diam = cara termudah membutakan pemantau. Tidak bisa diatur: kalau A8 bisa
  // dimatikan, mematikannya sendiri adalah pelonggaran yang tidak terlihat.
  A8: { label: 'Pemantau dilonggarkan', tingkat: 'TINGGI', golongan: 'PENJAGA', tetap: true, satuan: '' },
};

// ─── Pengaturan (§5.2, bagian `penjaga` dari `pusat_kendali_atur`) ──────────────

const AmbangSchema = z.object({
  aktif: z.boolean(),
  ambang: z.number().int().min(1, 'Ambang minimal 1').max(1000, 'Ambang paling banyak 1000'),
  jendelaMenit: z.number().int().min(1, 'Jendela minimal 1 menit').max(1440, 'Jendela paling lama 1440 menit (sehari)'),
});
export type Ambang = z.infer<typeof AmbangSchema>;

type KodeDiatur = Exclude<KodeAturan, 'A7' | 'A8'>;
export const KODE_BISA_DIATUR = KODE_ATURAN.filter((k) => !ATURAN_PENJAGA[k].tetap) as KodeDiatur[];

export const PenjagaAturSchema = z.object({
  aturan: z.object({
    A1a: AmbangSchema, A1b: AmbangSchema, A2: AmbangSchema, A3: AmbangSchema,
    A4: AmbangSchema, A5: AmbangSchema, A6: AmbangSchema,
  }),
  /** Dugaan yang sudah Selesai/Diabaikan tidak dibuka lagi sebelum lewat sekian jam (§6.3). */
  masaTenangJam: z.number().int().min(1).max(720),
  /** A3 "abaikan akun ini": lebih lama dari masa tenang biasa (§6.2). */
  abaikanA3Hari: z.number().int().min(1).max(90),
  /** Paling banyak satu lonceng per aturan per selang ini (§5.3). */
  selangLoncengJam: z.number().int().min(1).max(72),
});
export type PenjagaAtur = z.infer<typeof PenjagaAturSchema>;

export const PENJAGA_BAWAAN: PenjagaAtur = {
  aturan: {
    A1a: { aktif: true, ambang: 5, jendelaMenit: 15 },
    A1b: { aktif: true, ambang: 5, jendelaMenit: 10 },
    A2: { aktif: true, ambang: 3, jendelaMenit: 30 },
    A3: { aktif: true, ambang: 40, jendelaMenit: 60 },
    A4: { aktif: true, ambang: 3, jendelaMenit: 60 },
    A5: { aktif: true, ambang: 4, jendelaMenit: 30 },
    A6: { aktif: true, ambang: 2, jendelaMenit: 60 },
  },
  masaTenangJam: 24,
  abaikanA3Hari: 7,
  selangLoncengJam: 6,
};

/** Kalimat lama → baru untuk audit `PENJAGA_ATURAN_UBAH` — hanya yang berubah. */
export function bedaAtur(lama: PenjagaAtur, baru: PenjagaAtur): string[] {
  const out: string[] = [];
  for (const k of KODE_BISA_DIATUR) {
    const a = lama.aturan[k], b = baru.aturan[k];
    if (a.aktif !== b.aktif) out.push(`${k} ${b.aktif ? 'dinyalakan' : 'DIMATIKAN'}`);
    if (a.ambang !== b.ambang) out.push(`${k} ambang ${a.ambang} → ${b.ambang}`);
    if (a.jendelaMenit !== b.jendelaMenit) out.push(`${k} jendela ${a.jendelaMenit} → ${b.jendelaMenit} menit`);
  }
  if (lama.masaTenangJam !== baru.masaTenangJam) out.push(`masa tenang ${lama.masaTenangJam} → ${baru.masaTenangJam} jam`);
  if (lama.abaikanA3Hari !== baru.abaikanA3Hari) out.push(`abaikan A3 ${lama.abaikanA3Hari} → ${baru.abaikanA3Hari} hari`);
  if (lama.selangLoncengJam !== baru.selangLoncengJam) out.push(`selang lonceng ${lama.selangLoncengJam} → ${baru.selangLoncengJam} jam`);
  return out;
}

/**
 * A8 — perubahan yang MELONGGARKAN pemantau: aturan dimatikan, ambang dinaikkan, jendela dipendekkan, masa tenang /
 * abaikan A3 / selang lonceng dipanjangkan. Mengetatkan tidak dihitung.
 */
export function longgarAtur(lama: PenjagaAtur, baru: PenjagaAtur): string[] {
  const out: string[] = [];
  for (const k of KODE_BISA_DIATUR) {
    const a = lama.aturan[k], b = baru.aturan[k];
    if (a.aktif && !b.aktif) out.push(`${k} dimatikan`);
    if (b.ambang > a.ambang) out.push(`${k} ambang ${a.ambang} → ${b.ambang}`);
    if (b.jendelaMenit < a.jendelaMenit) out.push(`${k} jendela ${a.jendelaMenit} → ${b.jendelaMenit} menit`);
  }
  if (baru.masaTenangJam > lama.masaTenangJam) out.push(`masa tenang ${lama.masaTenangJam} → ${baru.masaTenangJam} jam`);
  if (baru.abaikanA3Hari > lama.abaikanA3Hari) out.push(`abaikan A3 ${lama.abaikanA3Hari} → ${baru.abaikanA3Hari} hari`);
  if (baru.selangLoncengJam > lama.selangLoncengJam) out.push(`selang lonceng ${lama.selangLoncengJam} → ${baru.selangLoncengJam} jam`);
  return out;
}

const RE_LONGGAR = /^\[MELONGGARKAN: ([^\]]*)\] /;

/** Kalimat audit `PENJAGA_ATURAN_UBAH`: penanda pelonggaran di depan, supaya A8 tidak menebak arah dari angka. */
export function detailAturUbah(beda: readonly string[], longgar: readonly string[]): string {
  const awal = longgar.length ? `[MELONGGARKAN: ${longgar.join('; ').replace(/\]/g, ')')}] ` : '';
  return `${awal}Ambang Penjaga: ${beda.join('; ')}`.slice(0, 2000);
}

/** Isi pelonggaran dari baris audit, atau null bila perubahan itu tidak melonggarkan. */
export function isiLonggar(b: { event_type: string; detail: string | null }): string | null {
  if (b.event_type !== 'PENJAGA_ATURAN_UBAH') return null;
  return RE_LONGGAR.exec(b.detail ?? '')?.[1] ?? null;
}

export function masihBawaan(a: PenjagaAtur): boolean {
  return KODE_BISA_DIATUR.every((k) => a.aturan[k].ambang === PENJAGA_BAWAAN.aturan[k].ambang
    && a.aturan[k].jendelaMenit === PENJAGA_BAWAAN.aturan[k].jendelaMenit);
}

// ─── Waktu ('YYYY-MM-DD HH:MM:SS' jam WIB server, apa adanya — §6.1 tanpa CONVERT_TZ) ───

export function detikWib(w: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/.exec(w);
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] ?? 0)) / 1000 : NaN;
}

export function wibDariDetik(d: number): string {
  return new Date(d * 1000).toISOString().slice(0, 19).replace('T', ' ');
}

export function diJamKerja(w: string, jk: JamKerja): boolean {
  const d = detikWib(w);
  if (Number.isNaN(d)) return true;
  const t = new Date(d * 1000);
  const hari = ((t.getUTCDay() + 6) % 7) + 1;
  if (!jk.hari.includes(hari)) return false;
  const menit = t.getUTCHours() * 60 + t.getUTCMinutes();
  const ke = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));
  return menit >= ke(jk.mulai) && menit < ke(jk.selesai);
}

// ─── Penilaian ────────────────────────────────────────────────────────────────

export interface BarisPantau {
  id: number;
  user_id: number | null;
  username: string | null;
  event_type: string;
  target_user_id: number | null;
  detail: string | null;
  waktu: string;
}

export interface Dugaan {
  kode: KodeAturan;
  user_id: number | null;
  username: string | null;
  /** id audit yang menyusun dugaan ini (baris jendela, termasuk konteks lama). Urut naik. */
  ids: number[];
  jendela_mulai: string;
  jendela_akhir: string;
  /** Keterangan tambahan untuk kalimat (mis. "pada 6 akun berbeda"). */
  rinci: string;
}

export interface MasukanPantau {
  /** Baris konteks (id ≤ titik, masih dalam jendela terpanjang) + baris baru, urut id naik. */
  baris: readonly BarisPantau[];
  /** Titik terakhir: baris ber-id > ini yang BARU. Hanya baris baru yang bisa menyalakan aturan. */
  titik: number;
  atur: PenjagaAtur;
  jamKerja: JamKerja;
  /** Peran yang memegang wewenang khusus (W1, `WEWENANG_KHUSUS`) — dioper server, modul ini tidak menyeret mysql2. */
  peranWewenang: ReadonlySet<string>;
}

type Akun = { key: string; user_id: number | null; username: string | null };

function akunBaris(b: BarisPantau): Akun | null {
  if (b.user_id != null) return { key: `u${b.user_id}`, user_id: b.user_id, username: b.username };
  const n = b.username?.trim();
  return n ? { key: `n${n.toLowerCase()}`, user_id: null, username: n } : null;
}

const pelakuBaris = (b: BarisPantau): Akun | null =>
  b.user_id != null ? { key: `u${b.user_id}`, user_id: b.user_id, username: b.username } : null;

/** Peran tujuan dari kalimat audit perubahan peran: `… → ADMIN …` (ROLE_CHANGE) atau `role=ADMIN` (USER_CREATE). */
export function peranTujuan(b: BarisPantau): string | null {
  const d = b.detail ?? '';
  if (b.event_type === 'ROLE_CHANGE') return /→\s*([A-Z_]+)/.exec(d)?.[1] ?? null;
  if (b.event_type === 'USER_CREATE') return /\brole=([A-Z_]+)/.exec(d)?.[1] ?? null;
  return null;
}

/** A7 — Super Admin baru lahir, lewat jalur mana pun. */
export function lahirSuperAdmin(b: BarisPantau): boolean {
  if (b.event_type === 'PROMOTION_BOOTSTRAP_SUPER_ADMIN' || b.event_type === 'PROMOTION_RECOVERY_USED') return true;
  return peranTujuan(b) === 'SUPER_ADMIN';
}

/** A5 — sakelar modul (`app_status_*`) dari Admin Panel, atau pesan keluar otomatis. */
export function barisSakelar(b: BarisPantau): boolean {
  if (b.event_type === 'PEMELIHARAAN_KELUAR') return true;
  // Tahap 8 — peralihan otomatis (mulai/selesai, pelaku SISTEM) bukan perbuatan orang; yang dihitung hanya kirim/buka.
  if (b.event_type === 'PEMELIHARAAN_BEKU') return b.user_id != null;
  if (b.event_type === 'CRON_JEDA') return true;
  return b.event_type === 'CONFIG_UPDATE' && /\bapp_status_[a-z_]+ = /.test(b.detail ?? '');
}

function jendelaDari(rows: readonly BarisPantau[]): { mulai: string; akhir: string } {
  let a = Infinity, z = -Infinity;
  for (const r of rows) { const d = detikWib(r.waktu); if (d < a) a = d; if (d > z) z = d; }
  return { mulai: wibDariDetik(a), akhir: wibDariDetik(z) };
}

/**
 * Jendela geser per kelompok: tiap baris BARU r menilai baris kelompoknya dalam (r − jendela, r]. Bila `cukup(jendela)`,
 * seluruh baris jendela itu ikut dugaan. Baris konteks lama tidak pernah menyalakan sendiri — kalau tidak, satu
 * dugaan yang sudah tercatat dinyalakan ulang tiap putaran.
 */
function geser(
  rows: readonly BarisPantau[], titik: number, jendelaMenit: number,
  cukup: (w: readonly BarisPantau[]) => boolean,
): BarisPantau[] {
  // Dua penunjuk (urut id ≈ urut waktu) — unduhan satu akun bisa ribuan baris, filter per baris jadi kuadrat.
  const ikut = new Map<number, BarisPantau>();
  const J = jendelaMenit * 60;
  const urut = [...rows].sort((a, b) => a.id - b.id);
  const t = urut.map((r) => detikWib(r.waktu));
  let kiri = 0;
  for (let i = 0; i < urut.length; i++) {
    while (kiri < i && t[kiri] <= t[i] - J) kiri++;
    if (urut[i].id <= titik) continue;
    const w = urut.slice(kiri, i + 1).filter((_, k) => t[kiri + k] <= t[i]);
    if (cukup(w)) for (const x of w) ikut.set(x.id, x);
  }
  return [...ikut.values()].sort((a, b) => a.id - b.id);
}

function kelompok(rows: readonly BarisPantau[], kunci: (b: BarisPantau) => Akun | null): Map<string, { akun: Akun; rows: BarisPantau[] }> {
  const m = new Map<string, { akun: Akun; rows: BarisPantau[] }>();
  for (const r of rows) {
    const a = kunci(r);
    if (!a) continue;
    const g = m.get(a.key);
    if (g) g.rows.push(r); else m.set(a.key, { akun: a, rows: [r] });
  }
  return m;
}

function dugaanDari(kode: KodeAturan, akun: Akun | null, rows: readonly BarisPantau[], rinci = ''): Dugaan {
  const j = jendelaDari(rows);
  return {
    kode, user_id: akun?.user_id ?? null, username: akun?.username ?? null,
    ids: rows.map((r) => r.id), jendela_mulai: j.mulai, jendela_akhir: j.akhir, rinci,
  };
}

/** Aturan hitungan biasa: ≥ ambang baris per akun dalam jendela. */
function hitungPerAkun(
  kode: KodeAturan, rows: readonly BarisPantau[], m: MasukanPantau, kunci: (b: BarisPantau) => Akun | null,
): Dugaan[] {
  const a = m.atur.aturan[kode as KodeDiatur];
  if (!a.aktif) return [];
  const out: Dugaan[] = [];
  for (const { akun, rows: rs } of kelompok(rows, kunci).values()) {
    const ikut = geser(rs, m.titik, a.jendelaMenit, (w) => w.length >= a.ambang);
    if (ikut.length) out.push(dugaanDari(kode, akun, ikut));
  }
  return out;
}

export function nilaiPantau(m: MasukanPantau): Dugaan[] {
  const per = new Map<GolonganPantau, BarisPantau[]>();
  for (const b of m.baris) {
    const g = golonganPantau(b.event_type);
    if (!g) continue;
    (per.get(g) ?? per.set(g, []).get(g)!).push(b);
  }
  const g = (x: GolonganPantau) => per.get(x) ?? [];
  const out: Dugaan[] = [];

  // A1a / A1b — sandi salah. Akun = akun yang DICOBA (pelakunya tak dikenal sebelum fase 4 per IP).
  const login = g('LOGIN_GAGAL');
  out.push(...hitungPerAkun('A1a', login, m, akunBaris));
  const a1b = m.atur.aturan.A1b;
  if (a1b.aktif) {
    const berakun = login.filter((b) => akunBaris(b));
    const banyak = (w: readonly BarisPantau[]) => new Set(w.map((b) => akunBaris(b)!.key)).size;
    const ikut = geser(berakun, m.titik, a1b.jendelaMenit, (w) => banyak(w) >= a1b.ambang);
    if (ikut.length) out.push(dugaanDari('A1b', null, ikut, `pada ${banyak(ikut)} akun berbeda`));
  }

  out.push(...hitungPerAkun('A2', g('BERKAS_DITOLAK'), m, pelakuBaris));
  out.push(...hitungPerAkun('A3', g('UNDUHAN'), m, pelakuBaris));
  out.push(...hitungPerAkun('A5', g('SAKELAR').filter(barisSakelar), m, pelakuBaris));
  out.push(...hitungPerAkun('A6', g('PENYALAHGUNAAN'), m, akunBaris));

  // A7 — tiap kelahiran Super Admin, selalu (tanpa ambang, tanpa sakelar).
  const wew = g('WEWENANG');
  for (const { akun, rows } of kelompok(wew.filter((b) => b.id > m.titik && lahirSuperAdmin(b)), akunBaris).values()) {
    out.push(dugaanDari('A7', akun, rows));
  }

  // A8 — tiap pelonggaran pemantau, selalu (tanpa ambang, tanpa sakelar), dikelompokkan per pelaku.
  for (const { akun, rows } of kelompok(g('PENJAGA').filter((b) => b.id > m.titik && isiLonggar(b) !== null), pelakuBaris).values()) {
    out.push(dugaanDari('A8', akun, rows, String(isiLonggar(rows[rows.length - 1])).slice(0, 120)));
  }

  // A4 — perubahan wewenang ORANG LAIN (pelaku ≠ sasaran; reset sandi sendiri bukan perubahan wewenang).
  const a4 = m.atur.aturan.A4;
  if (a4.aktif) {
    const ubah = wew.filter((b) => b.user_id != null && b.target_user_id != null && b.target_user_id !== b.user_id && !lahirSuperAdmin(b));
    for (const { akun, rows } of kelompok(ubah, pelakuBaris).values()) {
      const ikut = new Map<number, BarisPantau>();
      let luar = 0, khusus = 0, ulang = 0;
      for (const r of rows) {
        if (r.id <= m.titik) continue;
        if (!diJamKerja(r.waktu, m.jamKerja)) { ikut.set(r.id, r); luar++; }
        const tuju = peranTujuan(r);
        if (tuju && m.peranWewenang.has(tuju)) { ikut.set(r.id, r); khusus++; }
      }
      for (const sas of new Set(rows.map((r) => r.target_user_id))) {
        const w = geser(rows.filter((r) => r.target_user_id === sas), m.titik, a4.jendelaMenit, (x) => x.length >= a4.ambang);
        if (w.length) { ulang++; for (const x of w) ikut.set(x.id, x); }
      }
      if (!ikut.size) continue;
      const sebab = [
        luar && `${luar} di luar jam kerja`, khusus && `${khusus} membuka wewenang khusus`, ulang && `${ulang} orang diubah berulang`,
      ].filter(Boolean).join(' · ');
      out.push(dugaanDari('A4', akun, [...ikut.values()].sort((a, b) => a.id - b.id), sebab));
    }
  }
  return out;
}

// ─── Satu dugaan, satu baris (§6.3) ──────────────────────────────────────────

const URUT_TINGKAT: Record<Tingkat, number> = { RENDAH: 0, SEDANG: 1, TINGGI: 2, KRITIS: 3 };
export const tingkatLebih = (a: Tingkat, b: Tingkat) => URUT_TINGKAT[a] > URUT_TINGKAT[b];
export const tingkatMaks = (a: Tingkat, b: Tingkat): Tingkat => (tingkatLebih(a, b) ? a : b);
export function naikSatu(t: Tingkat): Tingkat { return TINGKAT[Math.min(URUT_TINGKAT[t] + 1, TINGKAT.length - 1)]; }

/** Selang yang dianggap "satu jendela" saat dua aturan berbeda menyala untuk akun yang sama (§6.2). */
export const SELANG_GABUNG_MENIT = 60;

export interface InsidenRingkas {
  id: number; kode: KodeAturan; status: StatusInsiden; tingkat: Tingkat;
  user_id: number | null; username: string | null;
  jendela_mulai: string; jendela_akhir: string; ditangani_pada: string | null;
}

/** Tingkat naik satu bila aturan LAIN yang masih terbuka menyala untuk akun yang sama dalam selang berdekatan. */
export function tingkatDugaan(d: Dugaan, terbukaAkunIni: readonly InsidenRingkas[]): Tingkat {
  const dasar = ATURAN_PENJAGA[d.kode].tingkat;
  if (d.user_id == null) return dasar;
  const s = SELANG_GABUNG_MENIT * 60;
  const a = detikWib(d.jendela_mulai) - s, z = detikWib(d.jendela_akhir) + s;
  const lain = terbukaAkunIni.some((i) => i.kode !== d.kode && i.user_id === d.user_id
    && STATUS_TERBUKA.includes(i.status) && detikWib(i.jendela_akhir) >= a && detikWib(i.jendela_mulai) <= z);
  return lain ? naikSatu(dasar) : dasar;
}

/**
 * Dugaan yang sudah Selesai/Diabaikan untuk (aturan + akun) yang sama tidak dibuka lagi sebelum masa tenang lewat.
 * Aturan `tetap` (A7, A8) tidak pernah ditenangkan: tiap kejadiannya dikabarkan.
 */
export function masihTenang(kode: KodeAturan, ditutup: readonly Pick<InsidenRingkas, 'status' | 'ditangani_pada'>[], sekarang: string, atur: PenjagaAtur): boolean {
  if (ATURAN_PENJAGA[kode].tetap) return false;
  const kini = detikWib(sekarang);
  return ditutup.some((i) => {
    if (!i.ditangani_pada || STATUS_TERBUKA.includes(i.status)) return false;
    const jam = kode === 'A3' && i.status === 'DIABAIKAN' ? atur.abaikanA3Hari * 24 : atur.masaTenangJam;
    return detikWib(i.ditangani_pada) + jam * 3600 > kini;
  });
}

const tglPendek = (w: string) => {
  const bln = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  return `${w.slice(8, 10)} ${bln[Number(w.slice(5, 7)) - 1] ?? '?'} ${w.slice(11, 13)}.${w.slice(14, 16)}`;
};

/** §5.3: judul + tiga angka (berapa, siapa/apa, sejak kapan), tanpa kiasan. */
export function kalimatInsiden(kode: KodeAturan, i: { jumlah: number; username: string | null; jendela_mulai: string; rinci?: string }): string {
  const siapa = i.username ? `akun ${i.username}` : kode === 'A1b' ? 'banyak akun' : 'akun tak dikenal';
  const rinci = i.rinci ? ` (${i.rinci})` : '';
  return `${ATURAN_PENJAGA[kode].label}: ${i.jumlah} peristiwa · ${siapa} · sejak ${tglPendek(i.jendela_mulai)}${rinci}`.slice(0, 255);
}

/** Lonceng hanya untuk Tinggi ke atas yang baru lahir atau baru naik tingkat, dan bukan aturan kabar-saja. */
export function perluLonceng(kode: KodeAturan, tingkat: Tingkat, tingkatLama: Tingkat | null): boolean {
  if (ATURAN_PENJAGA[kode].kabarSaja) return false;
  if (URUT_TINGKAT[tingkat] < URUT_TINGKAT.TINGGI) return false;
  return tingkatLama === null || tingkatLebih(tingkat, tingkatLama);
}

/** Jenis audit yang menyusun dugaan suatu aturan — untuk membaca rincian lewat rentang id (§6.4). */
export function golonganAturan(kode: KodeAturan): GolonganPantau { return ATURAN_PENJAGA[kode].golongan; }

// ─── Penanganan (§6.4) ───────────────────────────────────────────────────────

export const MIN_ALASAN_ABAIKAN = 10;

/** Status tujuan yang ditawarkan dari status sekarang. Dugaan yang sudah ditutup tidak dibuka lagi — sinyal baru
 *  sesudah masa tenang melahirkan dugaan baru. */
export function tujuanStatus(s: StatusInsiden): StatusInsiden[] {
  if (s === 'BARU') return ['DIPERIKSA', 'SELESAI', 'DIABAIKAN'];
  if (s === 'DIPERIKSA') return ['SELESAI', 'DIABAIKAN'];
  return [];
}

export function alasanTolakUbah(lama: StatusInsiden, baru: StatusInsiden, catatan: string): string | null {
  if (!tujuanStatus(lama).includes(baru)) {
    return STATUS_TERBUKA.includes(lama) ? 'Perubahan status itu tidak bisa.' : 'Dugaan ini sudah ditutup.';
  }
  if (baru === 'DIABAIKAN' && catatan.trim().length < MIN_ALASAN_ABAIKAN) {
    return `Tulis alasan mengabaikan, minimal ${MIN_ALASAN_ABAIKAN} huruf.`;
  }
  return null;
}
