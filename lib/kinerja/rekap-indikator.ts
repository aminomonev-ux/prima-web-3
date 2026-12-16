// lib/kinerja/rekap-indikator.ts — kelompok Rekap/Laporan E-Anggaran per indikator Renaksi (§10.3).
// PURE: tidak menyentuh DB; memakai bahan Rekap yang sama dengan layar.
// Tahap 3 rollup: baris indikator inklusif (induk = langsung + anak tertaut), total = Rekap Semua.

import type { RealRow } from '@/app/(dashboard)/kinerja/_types';
import type { ItemSskAktif, LaporanYatim } from './rekap';
import { kumpulkanItem } from './rekap';
import {
  penandaUntukUraianSsk, labelLevelIndikator, type IndikatorRenaksi, type MasterSskRingkas,
} from './indikator-renaksi';
import {
  rollupIndikator, type BarisIndikatorRollup, type BelumTertautRollup, type TautanTidakSahRollup,
} from '@/lib/renaksi/rollup-indikator';

export interface BarisRekapIndikator {
  id: number;
  indikator: string;
  level: string;
  levelLabel: string;
  program: string | null;
  kegiatan: string | null;
  subKegiatan: string | null;
  pagu: number;
  realKeu: number;
  pctKeu: number;
  sisa: number;
  /** Angka langsung yang menempel di indikator ini (tanpa anak) — untuk audit, tidak dijumlahkan ke total. */
  langsung?: { pagu: number; realKeu: number };
}

export interface HasilRekapIndikator {
  baris: BarisRekapIndikator[];
  total: { pagu: number; realKeu: number; pctKeu: number; sisa: number };
  /** Item SSK yang uraian SSK-nya belum bertanda indikator / indikatornya tidak ditemukan. */
  tanpaPenanda: { jumlahItem: number; pagu: number; realKeu: number };
  /** Anak belum tertaut di entitas berindikator banyak (tidak dibagi, tetap masuk total entitas). */
  belumTertaut: BelumTertautRollup[];
  /** Tautan `induk_indikator_id` yang beda level/entitas — diabaikan rollup. */
  tautanTidakSah: TautanTidakSahRollup[];
  /** Sama dengan `HitungRekap.tanpaRealisasi`: belum ada realisasi di semua item, bukan hanya yang bertanda. */
  tanpaRealisasi: boolean;
  /** Realisasi tanpa jangkar SSK — dibawa agar catatan sumber LKJIP tetap sama dengan Rekap biasa. */
  yatim: LaporanYatim;
}

const bulat2 = (n: number) => Math.round(n * 100) / 100;

function barisHasil(
  id: number, indikator: string, level: string,
  program: string | null, kegiatan: string | null, subKegiatan: string | null,
  pagu: number, realKeu: number, langsung?: { pagu: number; realKeu: number },
): BarisRekapIndikator {
  return {
    id, indikator, level, levelLabel: labelLevelIndikator(level), program, kegiatan, subKegiatan,
    pagu, realKeu,
    pctKeu: pagu > 0 ? bulat2((realKeu / pagu) * 100) : 0,
    sisa: pagu - realKeu,
    ...(langsung ? { langsung } : {}),
  };
}

export function hitungRekapIndikator(params: {
  items: readonly ItemSskAktif[];
  rows: readonly RealRow[];
  sdBulan: number;
  sskRows: readonly MasterSskRingkas[];
  daftarIndikator: readonly IndikatorRenaksi[];
  /**
   * true (bawaan) = rollup semua level & angka inklusif, total = Rekap Semua.
   * false = perilaku lama hanya indikator bertanda langsung (dokumen LKJIP lama).
   */
  gulung?: boolean;
}): HasilRekapIndikator {
  const { items, rows, sdBulan, sskRows, daftarIndikator, gulung = true } = params;
  const hasil = kumpulkanItem([...rows], [...items], sdBulan);
  const tanpaPenanda = { jumlahItem: 0, pagu: 0, realKeu: 0 };
  const langsung = new Map<number, { pagu: number; realKeu: number }>();
  const labelLangsung = new Map<number, string>();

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
    const a = langsung.get(penanda.id) ?? { pagu: 0, realKeu: 0 };
    a.pagu += it.pagu;
    a.realKeu += it.realKeu;
    langsung.set(penanda.id, a);
    labelLangsung.set(penanda.id, penanda.label);
  }

  const urutDaftar = new Map(daftarIndikator.map((x, i) => [x.id, i]));
  const olehId = new Map(daftarIndikator.map(x => [x.id, x]));
  const totalSemua = {
    pagu: hasil.items.reduce((n, it) => n + it.pagu, 0),
    realKeu: hasil.items.reduce((n, it) => n + it.realKeu, 0),
  };
  const totalDari = (pagu: number, realKeu: number) => ({
    pagu, realKeu,
    pctKeu: pagu > 0 ? bulat2((realKeu / pagu) * 100) : 0,
    sisa: pagu - realKeu,
  });

  if (!gulung) {
    const baris = [...langsung.entries()]
      .sort(([a], [b]) => (urutDaftar.get(a) ?? Number.MAX_SAFE_INTEGER) - (urutDaftar.get(b) ?? Number.MAX_SAFE_INTEGER) || a - b)
      .map(([id, a]) => {
        const ind = olehId.get(id);
        return barisHasil(id, ind?.indikator ?? labelLangsung.get(id) ?? 'Indikator tidak ditemukan',
          ind?.level ?? '-', ind?.program ?? null, ind?.kegiatan ?? null, ind?.sub_kegiatan ?? null,
          a.pagu, a.realKeu);
      });
    const jumlah = baris.reduce((n, b) => ({ pagu: n.pagu + b.pagu, realKeu: n.realKeu + b.realKeu }), { pagu: 0, realKeu: 0 });
    return {
      baris, total: totalDari(jumlah.pagu, jumlah.realKeu), tanpaPenanda,
      belumTertaut: [], tautanTidakSah: [], tanpaRealisasi: hasil.items.every(i => i.realKeu === 0), yatim: hasil.yatim,
    };
  }

  const rowsRollup: BarisIndikatorRollup[] = daftarIndikator.map(x => ({
    id: x.id,
    level: x.level,
    program: x.program ?? '',
    kegiatan: x.kegiatan ?? null,
    sub_kegiatan: x.sub_kegiatan ?? null,
    tujuan: x.tujuan ?? null,
    sasaran: x.sasaran ?? null,
    indikator: x.indikator,
    induk_indikator_id: x.induk_indikator_id ?? null,
  }));
  const roll = rollupIndikator(rowsRollup, langsung);

  const baris: BarisRekapIndikator[] = [...roll.baris.entries()]
    .filter(([id, a]) => langsung.has(id) || a.pagu !== 0 || a.realKeu !== 0)
    .sort(([a], [b]) => (urutDaftar.get(a) ?? Number.MAX_SAFE_INTEGER) - (urutDaftar.get(b) ?? Number.MAX_SAFE_INTEGER) || a - b)
    .map(([id, a]) => {
      const ind = olehId.get(id);
      return barisHasil(id, ind?.indikator ?? labelLangsung.get(id) ?? 'Indikator tidak ditemukan',
        ind?.level ?? '-', ind?.program ?? null, ind?.kegiatan ?? null, ind?.sub_kegiatan ?? null,
        a.pagu, a.realKeu, langsung.get(id) ?? { pagu: 0, realKeu: 0 });
    });

  return {
    baris,
    total: totalDari(totalSemua.pagu, totalSemua.realKeu),
    tanpaPenanda,
    belumTertaut: roll.belumTertaut,
    tautanTidakSah: roll.tautanTidakSah,
    tanpaRealisasi: hasil.items.every(i => i.realKeu === 0),
    yatim: hasil.yatim,
  };
}
