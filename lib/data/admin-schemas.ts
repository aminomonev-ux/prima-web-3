// ═══ PRIMA — Admin API Schemas (SDL-Audit v1.1 Phase 1) ════════════════════
// Centralized Zod schemas untuk endpoint app/api/admin/*.
// Fixes: SDL-M12 (admin/users PATCH body cast), SDL-L4 (app_access whitelist).

import { z } from 'zod';
import { StrongPasswordSchema } from './auth-schemas';
import { BIDANG_ROLES, SUBBIDANG_ROLES } from '@/lib/constants';
import { KUNCI_GRANT } from '@/lib/registry/apps';
import { MAKS_ALASAN, MIN_ALASAN } from '@/lib/admin/permintaan-baris';
import { tanggalSah } from '@/lib/admin/berjangka-baris';
import { POLA_KUNCI_PAGU_BLUD, PERAN_PENGUBAH_PAGU } from '@/lib/shared/pagu-blud';
import { PERAN_MENU_USULAN } from '@/lib/usulan/peran';

// ─── Role enum ──────────────────────────────────────────────────────────────

/**
 * Role yang boleh di-assign via `admin/users` PATCH action='ubah-role'.
 * Tidak include `SUPER_ADMIN` (reject di handler — tidak boleh di-promote).
 *
 * Derive dari taksonomi role asli di lib/constants.ts (single source of truth)
 * supaya nilai dropdown (ROLE_GROUPS_OPTIONS) selalu match enum. Sebelumnya enum
 * pakai skema penamaan lama (SUB_RENBANG_PROGRAM/BIDANG_RENBANG/…) yang tidak
 * pernah cocok dengan role aktual → ubah-role ke sub bidang selalu 400.
 */
// Admin tier minus SUPER_ADMIN di-hardcode agar elemen pertama definite
// (z.enum butuh tuple `[string, ...string[]]`; `.filter` mengubahnya jadi rest-only).
const ASSIGNABLE_ROLES: [string, ...string[]] = [
  'ADMIN', 'ADMIN_KASUBAG', 'ADMIN_KABAG',
  ...BIDANG_ROLES,
  ...SUBBIDANG_ROLES,
];

export const AssignableRoleEnum = z.enum(ASSIGNABLE_ROLES);

/**
 * SDL-L4: whitelist app_access key. Sebelumnya `apps: string[]` di-`JSON.stringify`
 * tanpa cek isi → DB pollution.
 *
 * Fase B (Tahap 2): DITURUNKAN dari `lib/registry/apps.ts`, tidak lagi diketik.
 * B4 sekaligus ikut: `admin` KELUAR. Ia sempat jadi nilai yang sah di sini padahal
 * tidak ada satu pun kode yang membacanya sebagai grant — mencentangnya untuk seseorang
 * tidak pernah membuka Admin Panel, cuma menuliskan janji kosong ke `users.app_access`
 * yang kemudian terbaca seperti wewenang sungguhan waktu ada yang memeriksa (T-9).
 */
export const AppAccessKeyEnum = z.enum(KUNCI_GRANT as [string, ...string[]]);

// ─── User ID ────────────────────────────────────────────────────────────────

const UserIdSchema = z.number().int().positive();

/**
 * P9 (Tahap 7) — alasan singkat pada perubahan wewenang.
 *
 * Audit hari ini menjawab *apa* dan *siapa*, tidak pernah *kenapa*. Enam bulan kemudian
 * tidak ada yang ingat kenapa seorang staf gudang punya akses BLUD.
 *
 * `min(4)` bukan angka hiasan: alasan yang boleh kosong adalah alasan yang tidak pernah
 * diisi, dan kolom yang selalu berisi "-" lebih buruk daripada kolom yang tidak ada —
 * ia terbaca seperti sudah dijawab. Kalau memang boleh kosong, jangan ditanyakan.
 *
 * Dipakai HANYA pada: beri/cabut akses, ubah peran, hapus permanen. TIDAK pada
 * aktifkan/nonaktifkan rutin — di sana pertanyaannya sudah dijawab oleh keadaan
 * (orangnya berhenti / masuk lagi), dan meminta alasan pada aksi harian melatih orang
 * mengetik "-" lalu terbawa ke aksi yang benar-benar butuh dijelaskan.
 */
export const AlasanWewenangSchema = z.string().trim().min(4, 'Sebutkan alasannya (min. 4 huruf).').max(140);

// ─── Discriminated union per action ─────────────────────────────────────────

/**
 * SDL-M12: discriminated union untuk `admin/users` PATCH body.
 * Setiap action punya validasi field strict — runtime parsing menggantikan
 * body cast `as { id, action, role?, password? }`.
 */
export const AdminUsersPatchBodySchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('nonaktif'),
    id:     UserIdSchema,
  }),
  z.object({
    action: z.literal('aktifkan'),
    id:     UserIdSchema,
  }),
  z.object({
    action: z.literal('ubah-role'),
    id:     UserIdSchema,
    role:   AssignableRoleEnum,
    alasan: AlasanWewenangSchema,
  /**
   * A7 — putuskan sesinya begitu perannya berubah. Mati secara bawaan.
   *
   * Ganti peran sengaja TIDAK mencabut sesi (T-2): melempar orang ke /login di tengah
   * pengisian terlalu mahal untuk perubahan yang biasanya rutin, dan keepalive sudah
   * menyegarkan perannya dalam hitungan menit. Tapi angka itu hanya berlaku untuk
   * klien yang MENGIRIM keepalive — yang menutup tab lalu memakai cookie-nya dari
   * `curl` mempertahankan peran lamanya sampai batas diam 60 menit.
   *
   * Jadi ini pilihan, bukan aturan: beda antara "rutin" dan "mendesak" cuma diketahui
   * orang yang sedang menekan tombolnya. Untuk kasus "orangnya bermasalah", yang benar
   * tetap Nonaktifkan akun — sesi yang diputus bisa login lagi semenit kemudian.
   */
    putus_sesi: z.boolean().default(false),
  }),
  // `set-app-access` DIBUANG di Tahap 7. Layar yang memakainya (tab User Management)
  // sudah dimatikan Tahap 5, jadi sejak itu ia jalur tulis tanpa satu pun pintu — dan
  // yang lebih menentukan: ia memberi & mencabut akses TANPA melewati kewajiban alasan
  // yang baru dipasang P9. Pintu kedua yang melewati aturan barunya membuat aturan itu
  // jadi hiasan. Pemberian akses sekarang satu jalur: `PUT /api/admin/pusat-akses`.
  z.object({
    action:   z.literal('reset-password'),
    id:       UserIdSchema,
    password: StrongPasswordSchema,
  }),
  // Tahap 5: kartu SESI di Pusat Akses. Memutus sesi TANPA menonaktifkan akun —
  // dipakai saat seseorang lupa logout di komputer bersama. Sebelumnya satu-satunya
  // cara adalah menonaktifkan lalu mengaktifkan lagi, yang menabrak kuota di peran
  // yang sedang penuh, atau reset kata sandi, yang mengubah hal lain.
  z.object({
    action: z.literal('putus-sesi'),
    id:     UserIdSchema,
  }),
]);

export type AdminUsersPatchBody = z.infer<typeof AdminUsersPatchBodySchema>;

/**
 * INTRANET EDITION (D9 · docs/konsep/sistem/INTRANET-DELTA.md): body create-user via admin/users POST.
 * Registrasi publik dimatikan → Super Admin satu-satunya jalur pembuatan akun.
 * Role reuse AssignableRoleEnum (tanpa SUPER_ADMIN). Kuota di-enforce di handler.
 */
export const AdminUserCreateBodySchema = z.object({
  username:     z.string().min(3, 'Username minimal 3 karakter').max(50)
                 .regex(/^[a-zA-Z0-9_\-\.]+$/, 'Username hanya huruf, angka, _ - .'),
  // Opsional sejak 2026-12-07 (migration-users-email-opsional.sql): kosong / tidak dikirim = akun tanpa email (NULL).
  // Yang DIISI tetap harus berformat email dan unik — "-" atau teks karangan ditolak, bukan disimpan.
  email:        z.preprocess(
                  (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
                  z.string().trim().max(100, 'Email paling panjang 100 huruf').email('Format email tidak valid').optional(),
                ),
  password:     StrongPasswordSchema,
  role:         AssignableRoleEnum,
  nama_lengkap: z.string().max(100).optional(),
});

export type AdminUserCreateBody = z.infer<typeof AdminUserCreateBodySchema>;

// ─── Config schema ──────────────────────────────────────────────────────────

const NilaiBenarSalah = z.enum(['true', 'false'], { message: 'Nilai harus true atau false.' });
const TanggalAtauKosong = z.string().refine(v => v === '' || tanggalSah(v), 'Tanggal harus berformat YYYY-MM-DD dan benar-benar ada.');
const NominalRupiah = z.string().regex(/^\d{1,15}$/, 'Pagu harus angka rupiah bulat, tanpa titik atau koma.');
const EmailAtauKosong = z.string().max(254).refine(v => v === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), 'Alamat email tidak sah.');

/**
 * `peran` = siapa yang boleh MENULIS kunci ini. Kunci ber-`menuUsulan` (Pusat Kendali Tahap 5b) dinilai lewat izin
 * menu Usulan — `peran`-nya hanya BAWAAN menu itu, Admin bisa membukanya per orang.
 */
export type AturanConfig = { nilai: z.ZodType<string>; peran: readonly string[]; menuUsulan?: 'pagu' | 'batas-waktu' };

// Layar Email menulis "Hanya Super Admin yang dapat mengubah pengaturan email" — pagarnya
// harus di API juga, bukan cuma tombol yang dimatikan (L82).
const HANYA_SUPER_ADMIN: readonly string[] = ['SUPER_ADMIN'];
const EMAIL_SAKELAR: AturanConfig = { nilai: NilaiBenarSalah, peran: HANYA_SUPER_ADMIN };

// Batas Waktu dulu `ADMIN_ROLES` (Kasubag/Kabag ikut) padahal panelnya hanya SA/ADMIN — pemilik memilih ikut layar.
const BATAS: Pick<AturanConfig, 'peran' | 'menuUsulan'> = { peran: PERAN_MENU_USULAN['batas-waktu'], menuUsulan: 'batas-waktu' };

const ATURAN_CONFIG: Record<string, AturanConfig> = {
  batas_mulai:   { nilai: TanggalAtauKosong, ...BATAS },
  batas_selesai: { nilai: TanggalAtauKosong, ...BATAS },
  batas_pesan:   { nilai: z.string().max(500, 'Pesan maksimal 500 karakter.'), ...BATAS },
  batas_aktif:   { nilai: NilaiBenarSalah, ...BATAS },
  email_notif_enabled:               EMAIL_SAKELAR,
  email_notif_usulan_baru:           EMAIL_SAKELAR,
  email_notif_disetujui:             EMAIL_SAKELAR,
  email_notif_ditolak:               EMAIL_SAKELAR,
  email_notif_revisi:                EMAIL_SAKELAR,
  email_notif_promotion_new_request: EMAIL_SAKELAR,
  email_notif_promotion_approved:    EMAIL_SAKELAR,
  email_notif_promotion_rejected:    EMAIL_SAKELAR,
  email_notif_promotion_bootstrap:   EMAIL_SAKELAR,
  email_notif_recipient:             { nilai: EmailAtauKosong, peran: HANYA_SUPER_ADMIN },
};

/**
 * I3 (audit 2026-09-29) + T-14: SATU daftar kunci yang boleh ditulis `POST /api/config`,
 * lengkap dengan bentuk nilainya dan siapa yang boleh. Dulu route punya daftar inline tanpa
 * pemeriksaan bentuk — `batas_mulai` berisi teks bebas membuat jendela pengajuan diam-diam
 * tidak berlaku — sementara `ConfigKeyEnum` di sini tidak dipakai siapa pun.
 * Pagu BLUD per tahun anggaran (B5): `pagu_blud_{tahun}`, diubah oleh `PERAN_PENGUBAH_PAGU`.
 */
export function aturanConfig(key: string): AturanConfig | null {
  if (POLA_KUNCI_PAGU_BLUD.test(key)) return { nilai: NominalRupiah, peran: PERAN_PENGUBAH_PAGU, menuUsulan: 'pagu' };
  return Object.prototype.hasOwnProperty.call(ATURAN_CONFIG, key) ? ATURAN_CONFIG[key] : null;
}

/** Key yang aman dilihat oleh non-admin (deadline pengajuan, info publik dalam org). */
export const PUBLIC_CONFIG_KEYS: ReadonlySet<string> = new Set([
  'batas_mulai', 'batas_selesai', 'batas_pesan', 'batas_aktif',
]);

/**
 * Keputusan pemilik aplikasi (30 Sep): angka pagu BLUD boleh dilihat SEMUA pengguna —
 * menggantikan penyaring lama SDL-M13 yang menyembunyikannya dari non-admin, padahal
 * layar Usulan (lewat `/api/usulan/kpi`) sudah menampilkannya ke semua peran.
 */
export const configTerbuka = (key: string): boolean =>
  PUBLIC_CONFIG_KEYS.has(key) || POLA_KUNCI_PAGU_BLUD.test(key);

// ─── Pusat Akses (Tahap 5 · Fase C) ─────────────────────────────────────────

/**
 * Satu Simpan untuk seluruh halaman: peran + pintu modul + perkecualian menu.
 *
 * `role_awal` bukan basa-basi. Sidik jari menu menjawab "apakah izin menunya berubah";
 * ia tidak menjawab "apakah orangnya masih berperan sama". Layar yang dimuat saat
 * seseorang masih PROGRAM lalu disimpan setelah orang lain memindahkannya ke KEUANGAN
 * akan menulis izin milik jabatan yang sudah ditinggalkan — tanpa satu pun pemeriksaan
 * yang ada hari ini menyalak.
 */
export const IzinMenuEnum = z.enum(['EDIT', 'LIHAT', 'TIDAK']);

export const PusatAksesSimpanSchema = z.object({
  user_id:    UserIdSchema,
  role:       AssignableRoleEnum,
  role_awal:  z.string().min(1),
  app_access: z.array(AppAccessKeyEnum).max(20),
  /**
   * P9. Dibiarkan OPSIONAL di sini dan diwajibkan di dalam transaksi — server yang
   * memutuskan "ada yang berubah atau tidak" dari baris yang sudah dikunci `FOR UPDATE`,
   * bukan dari tebakan klien. Menyimpan tanpa mengubah wewenang apa pun (mis. cuma
   * menggeser satu izin menu) tidak perlu ditanya alasannya.
   */
  alasan:     AlasanWewenangSchema.optional(),
  /**
   * A7 — putuskan sesinya begitu perannya berubah. Mati secara bawaan.
   *
   * Ganti peran sengaja TIDAK mencabut sesi (T-2): melempar orang ke /login di tengah
   * pengisian terlalu mahal untuk perubahan yang biasanya rutin, dan keepalive sudah
   * menyegarkan perannya dalam hitungan menit. Tapi angka itu hanya berlaku untuk
   * klien yang MENGIRIM keepalive — yang menutup tab lalu memakai cookie-nya dari
   * `curl` mempertahankan peran lamanya sampai batas diam 60 menit.
   *
   * Jadi ini pilihan, bukan aturan: beda antara "rutin" dan "mendesak" cuma diketahui
   * orang yang sedang menekan tombolnya. Untuk kasus "orangnya bermasalah", yang benar
   * tetap Nonaktifkan akun — sesi yang diputus bisa login lagi semenit kemudian.
   */
  putus_sesi: z.boolean().default(false),
  /**
   * Pusat Kendali W9 — saat peran diganti, pasang lagi perkecualian menu lama yang masih
   * BERBEDA dari bawaan peran baru (dan sah untuknya). Bawaan `false`: aturan "perkecualian
   * melekat pada jabatan" tetap berlaku kecuali admin sengaja memintanya.
   */
  pasang_lagi_menu: z.boolean().default(false),
  menu:       z.record(z.string(), z.record(z.string(), IzinMenuEnum)).default({}),
  versi:      z.record(z.string(), z.string()).default({}),
  /**
   * P2 — tenggat per modul. Kunci yang TIDAK disebut berarti tanpa batas waktu, jadi
   * menghilangkannya dari kiriman mencabut tenggatnya. Server menyaringnya lagi
   * terhadap grant yang benar-benar tersimpan (`jangkaYangBerarti`), jadi tanggal pada
   * modul yang tidak diberikan per orang tidak akan pernah mendarat di tabel.
   *
   * `max(20)` sama dengan `app_access` — tenggat tidak bisa lebih banyak dari pintunya.
   */
  berjangka: z.record(z.string(), z.object({
    // T10 — regex saja meloloskan 2026-13-45. Aturannya satu, di berkas daun yang juga
    // dipakai layar (`jangkaYangBerarti`).
    berakhir: z.string().refine(tanggalSah, 'Tanggal berakhir tidak valid (YYYY-MM-DD yang ada di kalender).'),
    alasan:   z.string().trim().min(4, 'Tulis dulu alasan peminjamannya.').max(255),
  })).default({}),
  /** Jejak P1: paket mana yang dipakai sebagai titik awal, dan berapa yang disunting. */
  asal_paket: z.object({
    nama:   z.string().min(1).max(60),
    diubah: z.number().int().min(0).max(999),
  }).nullable().optional(),
});

export type PusatAksesSimpanBody = z.infer<typeof PusatAksesSimpanSchema>;

/**
 * Badan DELETE. `id` & `mode` tetap di query string, alasannya TIDAK: teks bebas di URL
 * berakhir di log akses Nginx dan riwayat peramban, dan yang ditulis di sini kadang
 * menyebut nama orang atau sebab pemberhentiannya.
 */
export const PusatAksesHapusSchema = z.object({
  alasan: AlasanWewenangSchema,
});

/**
 * P1 — Paket Akses. Disimpan sebagai SATU baris `app_config` (`akses_paket`), bukan
 * tabel: `value` bertipe TEXT tanpa bentuk, jadi yang menjaganya cuma skema ini —
 * divalidasi saat BACA dan saat TULIS. Baris yang rusak (disunting tangan di MySQL)
 * harus jatuh jadi "tidak ada paket", bukan merobohkan layarnya.
 */
export const PaketAksesSchema = z.object({
  nama:       z.string().min(1).max(60),
  keterangan: z.string().max(200).default(''),
  app_access: z.array(AppAccessKeyEnum).max(20),
  menu:       z.record(z.string(), z.record(z.string(), IzinMenuEnum)).default({}),
});

/**
 * Paket TIDAK boleh memuat peran. Memberi peran punya kuota, mencabut sesi, dan
 * membatalkan probation — itu aksi tersendiri, bukan isi paket (§12 P1).
 */
export const DaftarPaketSchema = z.array(PaketAksesSchema).max(20);

export type PaketAkses = z.infer<typeof PaketAksesSchema>;

// ─── Permintaan akses mandiri (Tahap 11 · P4) ───────────────────────────────

/**
 * Badan POST `/api/akses/permintaan` — dikirim pemakai biasa dari kartu /menu.
 *
 * `app_key` DITERIMA sebagai kunci grant apa pun yang dikenal registry, dan yang
 * memutuskan boleh-tidaknya bukan skema ini melainkan `bolehDimintaOleh` di route:
 * jawabannya bergantung pada peran & grant orang yang bertanya, sesuatu yang tidak
 * diketahui sebuah skema. Yang dijaga di sini bentuknya saja.
 *
 * Panjang alasan mengikuti konstanta di berkas daun, bukan angka yang diketik ulang —
 * batas yang hidup di dua tempat cepat atau lambat berbeda, dan yang pertama pecah
 * adalah kolom DB-nya (aturan 11.5).
 */
export const PermintaanAksesSchema = z.object({
  app_key: AppAccessKeyEnum,
  alasan:  z.string().trim()
    .min(MIN_ALASAN, `Ceritakan sedikit keperluannya (min. ${MIN_ALASAN} huruf).`)
    .max(MAKS_ALASAN),
});

/**
 * Badan PATCH `/api/admin/permintaan-akses` — penolakan.
 *
 * Catatannya WAJIB, dan ini justru gesekan yang aturan 11.4 minta dipasang: penolakan
 * tanpa sebab mengirim orangnya kembali bertanya lewat WhatsApp — antrean yang persis
 * sedang dipindahkan ke dalam aplikasi. Menyetujui, sebaliknya, tidak ditanya apa pun:
 * alasannya sudah ditulis pemohon (§12 P9).
 */
export const TolakPermintaanSchema = z.object({
  id:      UserIdSchema,
  catatan: z.string().trim().min(MIN_ALASAN, `Sebutkan sebab penolakannya (min. ${MIN_ALASAN} huruf).`).max(255),
});
