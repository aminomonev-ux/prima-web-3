// lib/data/renaksi-rab-schemas.ts — Zod RAB sub kegiatan (docs/konsep/renaksi/CONCEPT-renaksi-rab.md §6).
// `jumlah` tidak pernah diterima dari klien: server menghitungnya dari volume × harga.
import { z } from 'zod';
import { TahunSchema } from '@/lib/data/rencana-aksi-schemas';
import { BATAS_BARIS_RAB, BATAS_FAKTOR, BATAS_TINGKAT_RAB, PANJANG_JUDUL_RAB, PANJANG_UID_RAB, PANJANG_URAIAN_RAB } from '@/lib/renaksi/rab';
import { PANJANG_SUMBER } from '@/lib/renaksi/pagu';

const IdSchema = z.number().int().positive();
const Rupiah = z.number().int().min(0).max(9_000_000_000_000);
const teksOpsional = (maks: number) => z.string().max(maks).nullable().optional();

const FaktorSchema = z.object({
  n: z.number().finite().min(0).max(1_000_000_000),
  s: z.string().max(30),
});

export const BarisRabSchema = z.object({
  // Tidak dikirim (tab lama) = server memberi identitas baru; isian yang bukan bentuk uid ditolak, bukan dirapikan diam-diam.
  uid: z.string().regex(new RegExp(`^[a-z0-9]{0,${PANJANG_UID_RAB}}$`), 'uid baris tidak sah').optional(),
  tipe: z.enum(['KELOMPOK', 'RINCIAN']),
  tingkat: z.number().int().min(1).max(BATAS_TINGKAT_RAB).optional(),
  uraian: z.string().trim().min(1, 'Uraian belum diisi').max(PANJANG_URAIAN_RAB),
  rekening_kode: teksOpsional(64),
  rekening_nama: teksOpsional(255),
  koefisien: z.array(FaktorSchema).max(BATAS_FAKTOR).nullable().optional(),
  volume: z.number().finite().min(0).max(999_999_999_999.99).nullable().optional(),
  satuan: teksOpsional(50),
  harga_satuan: Rupiah.nullable().optional(),
  keterangan: teksOpsional(255),
});

const Kop = {
  judul: z.string().max(PANJANG_JUDUL_RAB).default(''),
  sumber: z.string().max(PANJANG_SUMBER).default(''),
  pagu: Rupiah.nullable().default(null),
};

export const BuatRabSchema = z.object({
  tahun: TahunSchema,
  program: z.string().trim().min(1).max(255),
  kegiatan: z.string().trim().max(255).default(''),
  sub_kegiatan: z.string().trim().min(1).max(255),
  jenis: z.enum(['MURNI', 'PERUBAHAN']).default('MURNI'),
  ...Kop,
});
export type BuatRabInput = z.infer<typeof BuatRabSchema>;

export const SimpanRabSchema = z.object({
  id: IdSchema,
  tahun: TahunSchema,
  expected_version: z.number().int().min(0),
  ...Kop,
  catatan: teksOpsional(500),
  baris: z.array(BarisRabSchema).max(BATAS_BARIS_RAB),
  /** Menyatakan sengaja: baris berkurang banyak atau dikosongkan (L87). */
  force: z.boolean().optional(),
});
export type SimpanRabInput = z.infer<typeof SimpanRabSchema>;

export const HapusRabSchema = z.object({
  id: IdSchema,
  tahun: TahunSchema,
  expected_version: z.number().int().min(0),
});

export const FinalRabSchema = HapusRabSchema;

export const PANJANG_ALASAN_BUKA_RAB = { min: 10, maks: 300 } as const;
export const BukaRabSchema = HapusRabSchema.extend({
  alasan: z.string().trim().min(PANJANG_ALASAN_BUKA_RAB.min, `Alasan paling sedikit ${PANJANG_ALASAN_BUKA_RAB.min} huruf`).max(PANJANG_ALASAN_BUKA_RAB.maks),
});
