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

const bersih = (s: string | null | undefined) => (s ?? '').trim();

// Kunci grup = entitas anak beserta induknya yang tercatat di kolom baris. Nama program bisa
// berulang di dua sasaran berbeda; tanpa sasaran, baris-baris itu menyatu dan calon induk dari
// sasaran kedua hilang. Kegiatan tidak menyimpan sasaran, jadi tetap dikunci program + kegiatan.
function kunciGrupTautan(r: BarisTautanInduk): string {
  switch (r.level) {
    case 'sasaran': return `${bersih(r.tujuan)}\u0000${r.program}`;
    case 'program': return `${bersih(r.sasaran)}\u0000${r.program}`;
    case 'kegiatan': return `${r.program}\u0000${bersih(r.kegiatan)}`;
    case 'sub-kegiatan': return `${r.program}\u0000${bersih(r.kegiatan)}\u0000${bersih(r.sub_kegiatan)}`;
    default: return kunciEntitasRenaksi(r);
  }
}

/** Aturan yang sama dengan `assertIndukIndikator`: induk langsung baris ini, nama entitas cocok. */
function cocokInduk(anak: BarisTautanInduk, induk: BarisTautanInduk): boolean {
  if (induk.level !== INDUK_LEVEL[anak.level]) return false;
  switch (anak.level) {
    case 'sasaran': return bersih(anak.tujuan) === bersih(induk.program);
    case 'program': return bersih(anak.sasaran) === bersih(induk.program);
    case 'kegiatan': return bersih(anak.program) === bersih(induk.program);
    case 'sub-kegiatan':
      return bersih(anak.program) === bersih(induk.program)
        && bersih(anak.kegiatan) === bersih(induk.kegiatan);
    default: return false;
  }
}

export function susunTautanInduk(rows: readonly BarisTautanInduk[]): {
  ringkasan: RingkasanTautanInduk;
  grup: GrupTautanInduk[];
} {
  const perLevel = new Map<RaLevel, Map<string, BarisTautanInduk[]>>();
  const semuaLevel = new Map<RaLevel, BarisTautanInduk[]>();
  for (const r of rows) {
    semuaLevel.set(r.level, [...(semuaLevel.get(r.level) ?? []), r]);
    const m = perLevel.get(r.level) ?? new Map<string, BarisTautanInduk[]>();
    perLevel.set(r.level, m);
    const k = kunciGrupTautan(r);
    m.set(k, [...(m.get(k) ?? []), r]);
  }

  const grup: GrupTautanInduk[] = [];
  let total = 0, tertaut = 0;
  for (const levelAnak of URUTAN_LEVEL_TAUTAN) {
    const levelInduk = INDUK_LEVEL[levelAnak];
    if (!levelInduk) continue;
    const petaAnak = perLevel.get(levelAnak) ?? new Map<string, BarisTautanInduk[]>();
    const indukRows = semuaLevel.get(levelInduk) ?? [];
    for (const [kunci, anakRows] of petaAnak) {
      const kunciInduk = kunciIndukRenaksi(anakRows[0]);
      const calon: CalonInduk[] = indukRows
        .filter(r => cocokInduk(anakRows[0], r))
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
