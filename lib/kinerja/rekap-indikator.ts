// lib/kinerja/rekap-indikator.ts — kelompok Rekap/Laporan E-Anggaran per indikator Renaksi (§10.3).
// PURE: tidak menyentuh DB; memakai bahan Rekap yang sama dengan layar.

import type { RealRow } from '@/app/(dashboard)/kinerja/_types';
import type { ItemSskAktif, LaporanYatim } from './rekap';
import { kumpulkanItem } from './rekap';
import {
  penandaUntukUraianSsk, type IndikatorRenaksi, type MasterSskRingkas,
} from './indikator-renaksi';

export interface BarisRekapIndikator {
  id: number;
  indikator: string;
  level: string;
  program: string | null;
  kegiatan: string | null;
  subKegiatan: string | null;
  pagu: number;
  realKeu: number;
  pctKeu: number;
  sisa: number;
}

export interface HasilRekapIndikator {
  baris: BarisRekapIndikator[];
  total: { pagu: number; realKeu: number; pctKeu: number; sisa: number };
  /** Item SSK yang uraian SSK-nya belum bertanda indikator / indikatornya tidak ditemukan. */
  tanpaPenanda: { jumlahItem: number; pagu: number; realKeu: number };
  /** Sama dengan `HitungRekap.tanpaRealisasi`: belum ada realisasi di semua item, bukan hanya yang bertanda. */
  tanpaRealisasi: boolean;
  /** Realisasi tanpa jangkar SSK — dibawa agar catatan sumber LKJIP tetap sama dengan Rekap biasa. */
  yatim: LaporanYatim;
}

const bulat2 = (n: number) => Math.round(n * 100) / 100;

export function hitungRekapIndikator(params: {
  items: readonly ItemSskAktif[];
  rows: readonly RealRow[];
  sdBulan: number;
  sskRows: readonly MasterSskRingkas[];
  daftarIndikator: readonly IndikatorRenaksi[];
}): HasilRekapIndikator {
  const { items, rows, sdBulan, sskRows, daftarIndikator } = params;
  const hasil = kumpulkanItem([...rows], [...items], sdBulan);
  const peta = new Map<number, { indikator: string; level: string; program: string | null; kegiatan: string | null; subKegiatan: string | null; pagu: number; realKeu: number }>();
  const tanpaPenanda = { jumlahItem: 0, pagu: 0, realKeu: 0 };

  for (const it of hasil.items) {
    const penanda = penandaUntukUraianSsk(sskRows, daftarIndikator, {
      program: it.program, kegiatan: it.kegiatan, subkegiatan: it.subkegiatan, uraian_ssk: it.uraianSsk,
    });
    if (penanda.id == null) {
      tanpaPenanda.jumlahItem += 1;
      tanpaPenanda.pagu += it.pagu;
      tanpaPenanda.realKeu += it.realKeu;
      continue;
    }
    const ind = daftarIndikator.find(x => x.id === penanda.id);
    const a = peta.get(penanda.id) ?? {
      indikator: ind?.indikator ?? penanda.label,
      level: ind?.level ?? '-',
      program: ind?.program ?? null,
      kegiatan: ind?.kegiatan ?? null,
      subKegiatan: ind?.sub_kegiatan ?? null,
      pagu: 0,
      realKeu: 0,
    };
    a.pagu += it.pagu;
    a.realKeu += it.realKeu;
    peta.set(penanda.id, a);
  }

  const urutDaftar = new Map(daftarIndikator.map((x, i) => [x.id, i]));
  const baris: BarisRekapIndikator[] = [...peta.entries()]
    .sort(([a], [b]) => (urutDaftar.get(a) ?? Number.MAX_SAFE_INTEGER) - (urutDaftar.get(b) ?? Number.MAX_SAFE_INTEGER) || a - b)
    .map(([id, a]) => ({
      id,
      indikator: a.indikator,
      level: a.level,
      program: a.program,
      kegiatan: a.kegiatan,
      subKegiatan: a.subKegiatan,
      pagu: a.pagu,
      realKeu: a.realKeu,
      pctKeu: a.pagu > 0 ? bulat2((a.realKeu / a.pagu) * 100) : 0,
      sisa: a.pagu - a.realKeu,
    }));

  const total = {
    pagu: baris.reduce((n, b) => n + b.pagu, 0),
    realKeu: baris.reduce((n, b) => n + b.realKeu, 0),
    pctKeu: 0,
    sisa: 0,
  };
  total.pctKeu = total.pagu > 0 ? bulat2((total.realKeu / total.pagu) * 100) : 0;
  total.sisa = total.pagu - total.realKeu;

  return { baris, total, tanpaPenanda, tanpaRealisasi: hasil.items.every(i => i.realKeu === 0), yatim: hasil.yatim };
}
