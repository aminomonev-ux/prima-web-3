// ═══ PRIMA — Buku Besar Aset (BBA) — Zod + role + rate-limit ═══════
// Konsep: docs/session/buku-besar-aset/CONCEPT.md (v2).
import { POLA_RUAS } from '@/lib/bba/kelompok';
import { ALASAN_KOSONGKAN_MIN } from '@/lib/bba/master-data';
import { z } from 'zod';
import { NextResponse } from 'next/server';
import { checkRateLimit } from '@/lib/security/ratelimit';
import { bolehMasukModul, peranBawaanModul } from '@/lib/registry/apps';
import { isSafeHttpUrl } from '@/lib/shared/url';
import { tanggalSah } from '@/lib/admin/berjangka-baris';
import { SUMBER_REFERENSI, JENIS_BUKTI, MAKS_REFERENSI } from '@/lib/bba/referensi';
import { BBA_STATUSES, STATUS_PROSES } from '@/lib/bba/status';
import { PANJANG_NAMA_BARANG } from '@/lib/bba/barang';
import { JENIS_RENCANA, ANGGARAN } from '@/lib/bba/rencana';

// K5: akses dasar SUPER_ADMIN + ADMIN (staf). Role lain via users.app_access
// include 'buku_besar_aset' (diatur Admin Panel → User Management). Pola Rencana Aksi.
export const ASET_APP_KEY = 'buku_besar_aset';
export const ASET_ALLOWED_ROLES = peranBawaanModul(ASET_APP_KEY);

// Fase B (Tahap 2): daftar peran + aturan pintunya PINDAH ke `lib/registry/apps.ts`.
// Fungsi ini dipertahankan sebagai pembungkus tipis supaya 1 pemanggilnya tidak
// perlu disentuh — yang hilang cuma salinan aturannya, bukan bentuk pemanggilannya.
export function isAsetRole(role: string, appAccess: string[] | null | undefined): boolean {
  return bolehMasukModul('buku_besar_aset', role, appAccess);
}

/** Rate-limit per user+action (pola kinerjaRateLimit). Return 429 NextResponse atau null. */
export async function bbaRateLimit(userId: number, action: string, maxPerMinute: number): Promise<NextResponse | null> {
  const rl = await checkRateLimit(`bba-${action}:${userId}`, maxPerMinute, 60);
  if (!rl.allowed) {
    return NextResponse.json(
      { ok: false, message: `Terlalu cepat. Coba lagi dalam ${rl.resetIn} detik.` },
      { status: 429, headers: { 'Retry-After': String(rl.resetIn) } },
    );
  }
  return null;
}

// Status pindah ke lib/bba/status.ts (murni — layar ikut memakainya); diekspor ulang di sini.
export { BBA_STATUSES, type BbaStatus } from '@/lib/bba/status';

const StatusSchema = z.enum(BBA_STATUSES);
const SumberSchema = z.enum(['BLUD', 'APBD', 'DAK', 'LAINNYA']);
const TahunSchema  = z.coerce.number().int().min(2020, 'Tahun 2020-2100').max(2100, 'Tahun 2020-2100');

const OriginSchema    = z.enum(['MANUAL', 'USULAN']);
const KeputusanSchema = z.enum(['DISETUJUI', 'DITOLAK']);

export const BbaQuerySchema = z.object({
  tahun:          TahunSchema.optional(),
  status:         StatusSchema.optional(),
  sumber:         SumberSchema.optional(),
  kategori:       z.string().trim().max(100).optional(),
  jenis_kategori: z.string().trim().max(255).optional(),
  /** Saringan kelompok KIB (konsep §9.7): golongan memuat semua sub-nya, sub hanya dirinya. */
  kelompok:       z.string().trim().max(128).optional(),
  pj:             z.string().max(128).optional(),
  origin:         OriginSchema.optional(),
  keputusan:      KeputusanSchema.optional(),
  // Tahap D: 'KOSONG' = belum digolongkan (rencana lama)
  jenis:          z.union([z.enum(JENIS_RENCANA), z.literal('KOSONG')]).optional(),
  anggaran:       z.enum(ANGGARAN).optional(),
  q:              z.string().max(120).optional(),
  page:           z.coerce.number().int().min(1).default(1),
  limit:          z.coerce.number().int().min(1).max(1000).default(50),
});

// ─── Referensi harga & bukti dukung (CONCEPT-bba-perencanaan §4) ────────────
// Tanggal yang tidak ada di kalender (2026-02-31) lolos pola, lalu ditolak MySQL strict → 500, bukan 400.
export const TanggalSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format tanggal YYYY-MM-DD').refine(tanggalSah, 'Tanggal tidak ada di kalender');
export const TautanSchema = z.string().trim().max(2048).refine(isSafeHttpUrl, 'Tautan harus diawali http:// atau https://');
// Bentuk id berkas Drive — sama dengan `safeId` di /api/upload/download.
export const FileIdSchema  = z.string().regex(/^[\w-]{20,64}$/, 'Id berkas tidak valid');

export const ReferensiSchema = z.object({
  sumber:        z.enum(SUMBER_REFERENSI),
  nama_penyedia: z.string().trim().max(255).nullish(),
  merk_tipe:     z.string().trim().max(160).nullish(),
  url:           TautanSchema.nullish(),
  harga:         z.number().min(0).nullish(),
  tgl_cek:       TanggalSchema.nullish(),
  file_id:       FileIdSchema.nullish(),
  penawaran_item_id: z.number().int().positive().nullish(),
}).refine(r => !!(r.nama_penyedia || r.merk_tipe || r.url || r.harga || r.tgl_cek || r.file_id), 'Referensi harga kosong');

// L87: `undefined` = jangan sentuh referensi tersimpan; larik (termasuk kosong) = ganti semua.
const ReferensiDaftarSchema = z.array(ReferensiSchema).max(MAKS_REFERENSI, `Referensi harga paling banyak ${MAKS_REFERENSI}`).optional();

export const BuktiCreateSchema = z.object({
  aset_id:    z.number().int().positive(),
  jenis:      z.enum(JENIS_BUKTI),
  nama:       z.string().trim().min(1, 'Nama bukti wajib').max(255),
  url:        TautanSchema.nullish(),
  file_id:    FileIdSchema.nullish(),
  keterangan: z.string().trim().max(500).nullish(),
}).refine(b => !!(b.url || b.file_id), 'Bukti perlu berkas atau tautan');
export const BuktiDeleteSchema = z.object({ id: z.coerce.number().int().positive() });
export const BbaDetailSchema   = z.object({ id: z.coerce.number().int().positive() });

// Master Barang (§5.1). `barang_baru` = buat (atau pakai yang bernama sama) SAAT Simpan item,
// di transaksi yang sama — tidak ada tulisan lain di luar tombol Simpan (L78).
const BarangIdSchema   = z.number().int().positive();
const NamaBarangSchema = z.string().trim().min(1, 'Nama barang wajib').max(PANJANG_NAMA_BARANG);
const satuBarang = (b: { barang_id?: number | null; barang_baru?: string | null }) => !(b.barang_id && b.barang_baru);
const PESAN_SATU_BARANG = 'Pilih barang yang ada ATAU buat barang baru, bukan keduanya';

// Tahap D buku aset (docs/konsep/bba/CONCEPT-bba-buku-aset.md §7.3). Aset sasaran: `undefined` = jangan sentuh
// (L87), larik = ganti semua di transaksi Simpan item yang sama.
export const MAKS_ASET_SASARAN = 200;
const JenisRencanaSchema = z.enum(JENIS_RENCANA);
const AlasanSchema = z.string().trim().max(1000);
const AsetSasaranSchema = z.array(z.number().int().positive()).max(MAKS_ASET_SASARAN, `Aset sasaran paling banyak ${MAKS_ASET_SASARAN}`)
  .refine(xs => new Set(xs).size === xs.length, 'Aset sasaran yang sama muncul dua kali').optional();

export const BbaCreateSchema = z.object({
  tahun_anggaran:    TahunSchema,
  kode_rekening:     z.string().trim().max(64).nullish(),
  uraian:            z.string().min(1, 'Uraian wajib').max(2000),
  kategori_aset:     z.string().trim().max(64).nullish(),
  kategori_id:       z.number().int().positive().nullish(),
  jenis_kategori_id: z.number().int().positive().nullish(),
  kategori:          z.string().trim().max(100).nullish(),
  jenis_kategori:    z.string().trim().max(255).nullish(),
  kelompok_kib:      z.string().trim().max(128).nullish(),
  barang_id:         BarangIdSchema.nullish(),
  barang_baru:       NamaBarangSchema.nullish(),
  sumber_anggaran:   SumberSchema.default('BLUD'),
  vol:               z.number().min(0).default(0),
  satuan:            z.string().max(32).nullish(),
  harga:             z.number().min(0).default(0),
  penanggung_jawab:  z.string().max(128).nullish(),
  keterangan:        z.string().max(4000).nullish(),
  referensi:         ReferensiDaftarSchema,
  jenis_rencana:     JenisRencanaSchema.nullish(),
  alasan:            AlasanSchema.nullish(),
  aset_sasaran:      AsetSasaranSchema,
}).refine(satuBarang, PESAN_SATU_BARANG);

// Status TIDAK lagi diubah lewat sini — status proses lewat `ubahStatusProses`, status diterima turunan penerimaan (Tahap E).
export const BbaUpdateSchema = z.object({
  id:                z.number().int().positive(),
  expected_version:  z.number().int().min(0),
  kode_rekening:     z.string().trim().max(64).nullish(),
  uraian:            z.string().min(1).max(2000).optional(),
  kategori_aset:     z.string().trim().max(64).nullish(),
  kategori_id:       z.number().int().positive().nullish(),
  jenis_kategori_id: z.number().int().positive().nullish(),
  kategori:          z.string().trim().max(100).nullish(),
  jenis_kategori:    z.string().trim().max(255).nullish(),
  kelompok_kib:      z.string().trim().max(128).nullish(),
  // undefined = jangan sentuh, null = lepas tautan barang
  barang_id:         BarangIdSchema.nullish(),
  barang_baru:      NamaBarangSchema.nullish(),
  sumber_anggaran:  SumberSchema.optional(),
  vol:              z.number().min(0).optional(),
  satuan:           z.string().max(32).nullish(),
  harga:            z.number().min(0).optional(),
  penanggung_jawab: z.string().max(128).nullish(),
  keterangan:       z.string().max(4000).nullish(),
  referensi:        ReferensiDaftarSchema,
  jenis_rencana:    JenisRencanaSchema.nullish(),
  alasan:           AlasanSchema.nullish(),
  aset_sasaran:     AsetSasaranSchema,
}).refine(satuBarang, PESAN_SATU_BARANG);

/**
 * Tanda anggaran (§7.4) — tiap item membawa angka kuncinya; satu basi = seluruhnya 409. Keputusan per item
 * (lembar keputusan, CONCEPT-bba-revamp-alur §6) ATAU satu keputusan untuk semua (bentuk lama, tab lama).
 */
export const AnggaranSchema = z.object({
  anggaran: z.enum(ANGGARAN).optional(),
  item: z.array(z.object({ id: z.number().int().positive(), expected_version: z.number().int().min(0), anggaran: z.enum(ANGGARAN).optional() }))
    .min(1, 'Belum ada rencana yang dipilih').max(1000)
    .refine(xs => new Set(xs.map(x => x.id)).size === xs.length, 'Rencana yang sama muncul dua kali'),
}).refine(d => d.item.every(x => (x.anggaran ?? d.anggaran) !== undefined), 'Keputusan anggaran belum dipilih');

/** Salin rencana tahun lalu yang tidak didanai ke tahun `tahun` (§14). */
export const SalinTahunLaluSchema = z.object({
  tahun: TahunSchema,
  ids: z.array(z.number().int().positive()).min(1, 'Belum ada rencana yang dipilih').max(500),
});

// Tahap E: hanya status proses — angka realisasi turunan Σ penerimaan (lib/data/bba-penerimaan.ts).
export const BbaProsesSchema = z.object({
  id:               z.number().int().positive(),
  expected_version: z.number().int().min(0),
  // Dipakai hanya bila status DIPROSES (tanggal pesan/kontrak); status lain mengabaikannya.
  tgl_proses:       TanggalSchema.nullish(),
  status:           z.enum(STATUS_PROSES),
});

export const BbaDeleteSchema = z.object({ id: z.coerce.number().int().positive() });

// Import Belanja Modal dari Usulan Kebutuhan — pagarnya izin EDIT bagian Rencana (route).
export const BbaImportUsulanSchema = z.discriminatedUnion('mode', [
  z.object({ mode: z.literal('preview'), tahun: TahunSchema }),
  z.object({ mode: z.literal('commit'),  tahun: TahunSchema }),
]);

// ─── Master Kategori 2 Tingkat ──────────────────────────────────────────────
export const JenisKategoriCreateSchema = z.object({
  kategori_id:    z.coerce.number().int().positive().optional(),
  kategori:       z.string().trim().min(1).max(100).optional(),
  jenis_kategori: z.string().trim().min(1, 'Nama jenis kategori wajib').max(255),
  kode_rekening:  z.string().trim().max(64).nullish(),
  kelompok_kib:   z.string().trim().max(128).nullish(),
}).refine(d => !!(d.kategori_id || d.kategori), 'Kategori induk wajib dipilih');

export const JenisKategoriUpdateSchema = z.object({
  id:             z.coerce.number().int().positive(),
  kategori_id:    z.coerce.number().int().positive().optional(),
  kategori:       z.string().trim().min(1).max(100).optional(),
  jenis_kategori: z.string().trim().min(1, 'Nama jenis kategori wajib').max(255).optional(),
  kode_rekening:  z.string().trim().max(64).nullish(),
  kelompok_kib:   z.string().trim().max(128).nullish(),
});

/** Ruas kode rekening sebuah kelompok ("2.07", "5", beberapa dipisah koma) — bentuknya `POLA_RUAS` (lib/bba/kelompok.ts). */
const RuasKelompok = z.string().trim().max(64).regex(POLA_RUAS, 'Ruas kode ditulis seperti 2.07 atau 2; beberapa dipisah koma').or(z.literal('')).nullish();

/** Ganti nama, pindah induk, atau ubah ruas kelompok KIB. `induk_id`/`ruas` tidak dikirim = jangan sentuh (L87). */
export const KelompokKibUpdateSchema = z.object({
  aksi: z.literal('kelompok_kib'),
  id: z.coerce.number().int().positive(),
  nama: z.string().trim().min(1, 'Nama kelompok KIB wajib').max(128),
  induk_id: z.coerce.number().int().positive().nullable().optional(),
  ruas: RuasKelompok,
});

export const KategoriPostSchema = z.discriminatedUnion('aksi', [
  z.object({
    aksi: z.literal('induk'),
    nama: z.string().trim().min(1, 'Nama kategori induk wajib').max(100),
  }),
  z.object({
    aksi: z.literal('kelompok_kib'),
    nama: z.string().trim().min(1, 'Nama kelompok KIB wajib').max(128),
    /** Terisi = sub kelompok di bawah golongan itu. */
    induk_id: z.coerce.number().int().positive().nullish(),
    ruas: RuasKelompok,
  }),
  z.object({
    aksi:           z.literal('jenis'),
    kategori_id:    z.coerce.number().int().positive().optional(),
    kategori:       z.string().trim().min(1).max(100).optional(),
    jenis_kategori: z.string().trim().min(1, 'Nama jenis kategori wajib').max(255),
    kode_rekening:  z.string().trim().max(64).nullish(),
    kelompok_kib:   z.string().trim().max(128).nullish(),
  }).refine(d => !!(d.kategori_id || d.kategori), 'Kategori induk wajib dipilih'),
]);

/** Kosongkan Master (CONCEPT-bba-master-pohon §6): pratinjau tidak menulis; hapus butuh alasan + jumlah yang diketik. */
export const KosongkanMasterSchema = z.discriminatedUnion('step', [
  z.object({ step: z.literal('pratinjau'), barang: z.boolean(), rekening: z.boolean() }),
  z.object({
    step: z.literal('hapus'), barang: z.boolean(), rekening: z.boolean(),
    alasan: z.string().trim().min(ALASAN_KOSONGKAN_MIN, `Tulis alasannya (paling sedikit ${ALASAN_KOSONGKAN_MIN} huruf)`).max(500),
    jumlah_diketik: z.number().int().min(1),
  }),
]).refine(d => d.barang || d.rekening, { message: 'Pilih barang, rekening, atau keduanya' });

export const KategoriDeleteSchema = z.object({
  id:   z.coerce.number().int().positive(),
  aksi: z.enum(['jenis', 'induk', 'kelompok_kib']).default('jenis'),
});

export const RekeningBludQuerySchema = z.object({
  q: z.string().trim().max(100).default(''),
});

// ─── Master Barang (§5.1) ───────────────────────────────────────────────────
export const BarangCreateSchema = z.object({
  nama:              NamaBarangSchema,
  kategori_aset:     z.string().trim().max(64).nullish(),
  kategori_id:       z.number().int().positive().nullish(),
  jenis_kategori_id: z.number().int().positive().nullish(),
  kategori:          z.string().trim().max(100).nullish(),
  jenis_kategori:    z.string().trim().max(255).nullish(),
  kode_rekening:     z.string().trim().max(64).nullish(),
  kelompok_kib:      z.string().trim().max(128).nullish(),
  satuan:            z.string().trim().max(32).nullish(),
});
export const BarangUpdateSchema = z.object({
  id:                BarangIdSchema,
  nama:              NamaBarangSchema.optional(),
  kategori_aset:     z.string().trim().max(64).nullish(),
  kategori_id:       z.number().int().positive().nullish(),
  jenis_kategori_id: z.number().int().positive().nullish(),
  kategori:          z.string().trim().max(100).nullish(),
  jenis_kategori:    z.string().trim().max(255).nullish(),
  kode_rekening:     z.string().trim().max(64).nullish(),
  kelompok_kib:      z.string().trim().max(128).nullish(),
  satuan:            z.string().trim().max(32).nullish(),
});
export const BarangDeleteSchema = z.object({ id: z.coerce.number().int().positive() });
export const BarangGabungSchema = z.object({ dari: BarangIdSchema, ke: BarangIdSchema })
  .refine(g => g.dari !== g.ke, 'Barang asal dan tujuan tidak boleh sama');
export const BarangQuerySchema = z.object({
  id:      z.coerce.number().int().positive().optional(),
  tahun:   TahunSchema.optional(),
  ringkas: z.enum(['1']).optional(),
});
// Tautkan sekaligus: hanya item yang MASIH belum bertaut yang diisi (bukan CAS versi — daftarnya
// dipotret dari tabel yang bisa basi, L77; "masih kosong" adalah pertanyaan yang tepat).
export const BarangTautkanSchema = z.object({
  pasangan: z.array(z.object({
    aset_id:     z.number().int().positive(),
    barang_id:   BarangIdSchema.nullish(),
    barang_baru: NamaBarangSchema.nullish(),
  }).refine(p => !!p.barang_id !== !!p.barang_baru, PESAN_SATU_BARANG)).min(1, 'Tidak ada item yang ditautkan').max(200),
});

export type BbaCreateInput       = z.infer<typeof BbaCreateSchema>;
export type BbaUpdateInput       = z.infer<typeof BbaUpdateSchema>;
export type BbaProsesInput       = z.infer<typeof BbaProsesSchema>;
export type BbaQuery             = z.infer<typeof BbaQuerySchema>;
export type BbaImportUsulanInput = z.infer<typeof BbaImportUsulanSchema>;
export type ReferensiInput       = z.infer<typeof ReferensiSchema>;
// ─── Master Ruangan (Tahap C, docs/konsep/bba/CONCEPT-bba-buku-aset.md §15) ─────────────
const NamaLokasiSchema = z.string().trim().min(1, 'Nama ruangan wajib').max(160);
export const LokasiCreateSchema = z.object({ nama: NamaLokasiSchema });
/** Kolom yang tidak dikirim = jangan disentuh; null = kosongkan. */
export const LokasiUpdateSchema = z.object({
  id: z.number().int().positive(),
  nama: NamaLokasiSchema.optional(),
  gedung_aset_id: z.number().int().positive().nullable().optional(),
  luas: z.number().min(0).max(99_999_999).nullable().optional(),
  pj_nama: z.string().trim().max(120).nullable().optional(),
  pj_nip: z.string().trim().max(40).nullable().optional(),
});
export const LokasiDeleteSchema = z.object({ id: z.coerce.number().int().positive() });

export type BuktiCreateInput     = z.infer<typeof BuktiCreateSchema>;
export type LokasiUpdateInput    = z.infer<typeof LokasiUpdateSchema>;
export type AnggaranInput        = z.infer<typeof AnggaranSchema>;
export type SalinTahunLaluInput  = z.infer<typeof SalinTahunLaluSchema>;
export type BarangCreateInput      = z.infer<typeof BarangCreateSchema>;
export type BarangUpdateInput      = z.infer<typeof BarangUpdateSchema>;
export type BarangTautkanInput     = z.infer<typeof BarangTautkanSchema>;
export type JenisKategoriCreateInput = z.infer<typeof JenisKategoriCreateSchema>;
export type JenisKategoriUpdateInput = z.infer<typeof JenisKategoriUpdateSchema>;
export type KategoriPostInput      = z.infer<typeof KategoriPostSchema>;
