// lib/renaksi/tautan-induk.ts — bahan layar "Tautan Induk" Renaksi. MURNI.
// Mengelompokkan indikator anak per entitas beserta calon indikator induk (satu tingkat di atas,
// entitas & tahun sama). Tidak menebak bila calon lebih dari satu.

import type { RaLevel } from '@/lib/data/rencana-aksi-schemas';
import { INDUK_LEVEL } from './rantai';
import { kunciEntitasRenaksi, kunciIndukRenaksi, type BarisKunciRenaksi } from './pagu';

export interface BarisTautanInduk extends BarisKunciRenaksi {
  id: number;
  level: RaLevel;
  program: string;
  kegiatan: string | null;
  sub_kegiatan: string | null;
  tujuan: string | null;
  sasaran: string | null;
  indikator: string;
  induk_indikator_id: number | null;
}

export interface CalonInduk {
  id: number;
  indikator: string;
  level: RaLevel;
}

export interface AnakTautan {
  id: number;
  level: RaLevel;
  indikator: string;
  induk_indikator_id: number | null;
  /** Hanya terisi bila calon induk tepat satu — saran untuk mengisi otomatis. */
  saran: number | null;
}

export interface GrupTautanInduk {
  kunci: string;
  levelAnak: RaLevel;
  levelInduk: RaLevel;
  namaEntitas: string;
  namaInduk: string | null;
  calon: CalonInduk[];
  anak: AnakTautan[];
  perluKeputusan: boolean;
}

export interface RingkasanTautanInduk {
  total: number;
  tertaut: number;
  kosong: number;
  perluKeputusan: number;
}

export const URUTAN_LEVEL_TAUTAN: readonly RaLevel[] = ['sasaran', 'program', 'kegiatan', 'sub-kegiatan'];

export const LABEL_LEVEL_TAUTAN: Record<RaLevel, string> = {
  tujuan: 'Tujuan', sasaran: 'Sasaran', program: 'Program', kegiatan: 'Kegiatan', 'sub-kegiatan': 'Sub Kegiatan',
};

const namaEntitas = (r: BarisTautanInduk): string =>
  r.level === 'kegiatan' ? (r.kegiatan ?? '') : r.level === 'sub-kegiatan' ? (r.sub_kegiatan ?? '') : r.program;

export function susunTautanInduk(rows: readonly BarisTautanInduk[]): {
  ringkasan: RingkasanTautanInduk;
  grup: GrupTautanInduk[];
} {
  const perLevel = new Map<RaLevel, Map<string, BarisTautanInduk[]>>();
  for (const r of rows) {
    const m = perLevel.get(r.level) ?? new Map<string, BarisTautanInduk[]>();
    perLevel.set(r.level, m);
    const k = kunciEntitasRenaksi(r);
    m.set(k, [...(m.get(k) ?? []), r]);
  }

  const grup: GrupTautanInduk[] = [];
  let total = 0, tertaut = 0;
  for (const levelAnak of URUTAN_LEVEL_TAUTAN) {
    const levelInduk = INDUK_LEVEL[levelAnak];
    if (!levelInduk) continue;
    const petaAnak = perLevel.get(levelAnak) ?? new Map<string, BarisTautanInduk[]>();
    const petaInduk = perLevel.get(levelInduk) ?? new Map<string, BarisTautanInduk[]>();
    for (const [kunci, anakRows] of petaAnak) {
      // Kunci grup = entitas ANAK; calon induk dicari lewat entitas INDUK baris anak.
      const kunciInduk = kunciIndukRenaksi(anakRows[0]);
      const calon: CalonInduk[] = kunciInduk == null ? [] : [...petaInduk.entries()]
        .filter(([k]) => k === kunciInduk)
        .flatMap(([, rs]) => rs)
        .map(r => ({ id: Number(r.id), indikator: r.indikator, level: r.level }))
        .sort((a, b) => a.indikator.localeCompare(b.indikator, 'id'));
      const namaInduk = kunciInduk == null ? null
        : kunciInduk.includes('\u0000') ? kunciInduk.split('\u0000').filter(Boolean).join(' › ') : kunciInduk;
      const anak: AnakTautan[] = anakRows
        .map(r => ({
          id: Number(r.id),
          level: r.level,
          indikator: r.indikator,
          induk_indikator_id: r.induk_indikator_id == null ? null : Number(r.induk_indikator_id),
          saran: r.induk_indikator_id == null && calon.length === 1 ? calon[0].id : null,
        }))
        .sort((a, b) => a.indikator.localeCompare(b.indikator, 'id'));
      total += anak.length;
      tertaut += anak.filter(a => a.induk_indikator_id != null).length;
      const perluKeputusan = calon.length > 1 && anak.some(a => a.induk_indikator_id == null);
      grup.push({
        kunci: `${levelAnak}|${kunci}`,
        levelAnak,
        levelInduk,
        namaEntitas: namaEntitas(anakRows[0]),
        namaInduk,
        calon,
        anak,
        perluKeputusan,
      });
    }
  }

  return {
    ringkasan: {
      total,
      tertaut,
      kosong: total - tertaut,
      perluKeputusan: grup.filter(g => g.perluKeputusan).length,
    },
    grup,
  };
}
