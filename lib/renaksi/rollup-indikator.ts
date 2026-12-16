// lib/renaksi/rollup-indikator.ts — rollup angka E-Anggaran per indikator Renaksi.
// MURNI: tanpa DB, jaringan, maupun DOM. Aturannya sama dengan `susunPaguRenaksi`
// (lib/renaksi/pagu.ts): angka induk = langsung + anak yang tertaut; anak belum tertaut di
// entitas berindikator banyak TIDAK dibagi, tetapi tetap masuk total entitas.
// Konsep: docs/konsep/kinerja/CONCEPT-rollup-indikator-eanggaran.md §3.2.

import type { RaLevel } from '@/lib/data/rencana-aksi-schemas';
import { INDUK_LEVEL } from './rantai';
import { kunciEntitasRenaksi, kunciIndukRenaksi, type BarisKunciRenaksi } from './pagu';

export interface BarisIndikatorRollup extends BarisKunciRenaksi {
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

export interface AngkaRollup {
  pagu: number;
  realKeu: number;
}

export interface BelumTertautRollup {
  level: RaLevel;
  nama: string;
  induk: string | null;
  pagu: number;
  realKeu: number;
  jumlahAnak: number;
}

export interface TautanTidakSahRollup {
  id: number;
  level: RaLevel;
  indikator: string;
  induk_indikator_id: number;
}

export interface HasilRollupIndikator {
  /** Angka inklusif per id indikator (langsung + seluruh anak yang tertaut). */
  baris: Map<number, AngkaRollup>;
  belumTertaut: BelumTertautRollup[];
  tautanTidakSah: TautanTidakSahRollup[];
}

const URUTAN_NAIK: readonly RaLevel[] = ['kegiatan', 'program', 'sasaran', 'tujuan'];
const ANAK: Partial<Record<RaLevel, RaLevel>> = {
  kegiatan: 'sub-kegiatan', program: 'kegiatan', sasaran: 'program', tujuan: 'sasaran',
};

const namaEntitas = (r: BarisIndikatorRollup): string =>
  r.level === 'kegiatan' ? (r.kegiatan ?? '') : r.level === 'sub-kegiatan' ? (r.sub_kegiatan ?? '') : r.program;
const namaInduk = (r: BarisIndikatorRollup): string | null =>
  r.level === 'sub-kegiatan' ? (r.kegiatan ?? null)
    : r.level === 'kegiatan' ? r.program
    : r.level === 'program' ? (r.sasaran ?? null)
    : r.level === 'sasaran' ? (r.tujuan ?? null) : null;

const nol = (): AngkaRollup => ({ pagu: 0, realKeu: 0 });
const tambah = (a: AngkaRollup, b: AngkaRollup): void => { a.pagu += b.pagu; a.realKeu += b.realKeu; };

export function rollupIndikator(
  rows: readonly BarisIndikatorRollup[],
  langsung: ReadonlyMap<number, AngkaRollup>,
): HasilRollupIndikator {
  const byId = new Map<number, BarisIndikatorRollup>();
  for (const r of rows) byId.set(Number(r.id), r);

  // Tautan divalidasi dulu: tahun tidak dicek di sini (baris sudah setahun), tetapi level &
  // entitas harus cocok. Tautan tidak sah diperlakukan seperti NULL dan dilaporkan.
  const tautan = new Map<number, number | null>();
  const tautanTidakSah: TautanTidakSahRollup[] = [];
  for (const r of rows) {
    const id = Number(r.id);
    const link = r.induk_indikator_id == null ? null : Number(r.induk_indikator_id);
    if (link == null) { tautan.set(id, null); continue; }
    const p = byId.get(link);
    const sah = !!p && p.level === INDUK_LEVEL[r.level]
      && kunciEntitasRenaksi(p) === kunciIndukRenaksi(r) && link !== id;
    if (sah) tautan.set(id, link);
    else {
      tautan.set(id, null);
      tautanTidakSah.push({ id, level: r.level, indikator: r.indikator, induk_indikator_id: link });
    }
  }

  const baris = new Map<number, AngkaRollup>();
  for (const r of rows) {
    const d = langsung.get(Number(r.id));
    baris.set(Number(r.id), { pagu: d?.pagu ?? 0, realKeu: d?.realKeu ?? 0 });
  }
  // Penanda yang indikatornya tidak ada di daftar tetap dihitung apa adanya (tidak hilang diam-diam).
  for (const [id, d] of langsung) if (!baris.has(id)) baris.set(id, { pagu: d.pagu, realKeu: d.realKeu });

  const perLevel = new Map<RaLevel, Map<string, BarisIndikatorRollup[]>>();
  for (const r of rows) {
    const m = perLevel.get(r.level) ?? new Map<string, BarisIndikatorRollup[]>();
    perLevel.set(r.level, m);
    const k = kunciEntitasRenaksi(r);
    m.set(k, [...(m.get(k) ?? []), r]);
  }

  const totalEntitas = new Map<string, AngkaRollup>();
  for (const [k, rs] of perLevel.get('sub-kegiatan') ?? []) {
    const total = nol();
    for (const r of rs) tambah(total, baris.get(Number(r.id)) ?? nol());
    totalEntitas.set(`sub-kegiatan|${k}`, total);
  }

  const belumTertaut: BelumTertautRollup[] = [];
  for (const level of URUTAN_NAIK) {
    const anakLevel = ANAK[level];
    if (!anakLevel) continue;
    const anakPerInduk = new Map<string, BarisIndikatorRollup[]>();
    for (const rs of (perLevel.get(anakLevel) ?? new Map()).values()) {
      for (const r of rs) {
        const ki = kunciIndukRenaksi(r);
        if (ki == null) continue;
        anakPerInduk.set(ki, [...(anakPerInduk.get(ki) ?? []), r]);
      }
    }
    for (const [k, rs] of perLevel.get(level) ?? []) {
      const ids = new Set(rs.map(r => Number(r.id)));
      const milik = new Map<number, AngkaRollup>();
      const belum = { ...nol(), jumlahAnak: 0 };
      const total = nol();
      for (const r of rs) tambah(total, baris.get(Number(r.id)) ?? nol());

      const anak = anakPerInduk.get(k) ?? [];
      for (const c of anak) {
        const cid = Number(c.id);
        const angka = baris.get(cid) ?? nol();
        const tertaut = tautan.get(cid) ?? null;
        const pemilik = tertaut != null && ids.has(tertaut) ? tertaut : (ids.size === 1 ? [...ids][0] : null);
        if (pemilik == null) {
          belum.jumlahAnak += 1;
          belum.pagu += angka.pagu;
          belum.realKeu += angka.realKeu;
          continue;
        }
        const m = milik.get(pemilik) ?? nol();
        tambah(m, angka);
        milik.set(pemilik, m);
      }
      const entitasAnak = new Set(anak.map(c => `${anakLevel}|${kunciEntitasRenaksi(c)}`));
      for (const ke of entitasAnak) {
        const t = totalEntitas.get(ke);
        if (t) tambah(total, t);
      }
      totalEntitas.set(`${level}|${k}`, total);

      for (const r of rs) {
        const id = Number(r.id);
        const sendiri = langsung.get(id) ?? { pagu: 0, realKeu: 0 };
        const dariAnak = milik.get(id);
        baris.set(id, {
          pagu: sendiri.pagu + (dariAnak?.pagu ?? 0),
          realKeu: sendiri.realKeu + (dariAnak?.realKeu ?? 0),
        });
      }

      if (belum.jumlahAnak > 0) {
        const contoh = rs[0];
        belumTertaut.push({
          level, nama: namaEntitas(contoh), induk: namaInduk(contoh),
          pagu: belum.pagu, realKeu: belum.realKeu, jumlahAnak: belum.jumlahAnak,
        });
      }
    }
  }

  return { baris, belumTertaut, tautanTidakSah };
}
