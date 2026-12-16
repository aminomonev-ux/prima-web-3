// lib/kinerja/indikator-renaksi.ts — aturan murni penanda indikator Renaksi di E-Anggaran.
// Konsep: docs/konsep/lkjip/CONCEPT-lkjip-tabel-dari-modul-peningkatan.md §10.

import { buangBintang, cocokInduk } from './master-nama';

export type LevelIndikator = 'program' | 'kegiatan' | 'sub-kegiatan';
export const LEVEL_INDIKATOR: readonly LevelIndikator[] = ['program', 'kegiatan', 'sub-kegiatan'];

export interface IndikatorRenaksi {
  id: number;
  level: LevelIndikator;
  program: string | null;
  kegiatan: string | null;
  sub_kegiatan: string | null;
  indikator: string;
}

export interface JalurIndikator {
  program?: string | null;
  kegiatan?: string | null;
  subkegiatan?: string | null;
}

const norm = (v: string | null | undefined) => buangBintang(v ?? '').trim().toLowerCase();

/** Indikator yang berada di bawah jalur program/kegiatan/sub kegiatan baris Master. */
export function indikatorUntukJalur(
  daftar: readonly IndikatorRenaksi[],
  jalur: JalurIndikator,
): IndikatorRenaksi[] {
  const p = norm(jalur.program);
  const k = norm(jalur.kegiatan);
  const s = norm(jalur.subkegiatan);
  if (!p) return [];
  return daftar.filter(x => {
    if (x.level === 'program') return norm(x.program) === p;
    if (x.level === 'kegiatan') return norm(x.program) === p && !!k && norm(x.kegiatan) === k;
    return norm(x.program) === p && !!k && norm(x.kegiatan) === k && !!s && norm(x.sub_kegiatan) === s;
  });
}

/** Entitas dengan tepat satu indikator → otomatis bertanda; beberapa → kosong (tidak menebak). */
export function idIndikatorTunggal(daftar: readonly IndikatorRenaksi[]): number | null {
  return daftar.length === 1 ? daftar[0].id : null;
}

export function labelIndikator(id: number | null | undefined, daftar: readonly IndikatorRenaksi[]): string {
  if (id == null) return '—';
  return daftar.find(x => x.id === id)?.indikator ?? 'Indikator tidak ditemukan';
}

export interface MasterSskRingkas {
  id: number;
  nama: string;
  program_ref: string | null;
  kegiatan_ref: string | null;
  subkegiatan_ref: string | null;
  renaksi_indikator_id?: number | null;
}

/**
 * Penanda turunan untuk satu baris Rekening/SSK: cari baris Master uraian_ssk yang
 * jalurnya cocok dengan baris data dan namanya sama dengan `uraian_ssk`-nya.
 */
export function penandaUntukUraianSsk<T extends MasterSskRingkas>(
  sskRows: readonly T[],
  daftar: readonly IndikatorRenaksi[],
  jalur: { program?: string | null; kegiatan?: string | null; subkegiatan?: string | null; uraian_ssk?: string | null },
): { master: T | null; id: number | null; label: string } {
  const uraian = norm(jalur.uraian_ssk);
  if (!uraian) return { master: null, id: null, label: '—' };
  const master = sskRows.find(s => norm(s.nama) === uraian && cocokInduk(s, {
    program: jalur.program, kegiatan: jalur.kegiatan, subkegiatan: jalur.subkegiatan,
  })) ?? null;
  const id = master?.renaksi_indikator_id ?? null;
  return { master, id, label: labelIndikator(id, daftar) };
}

/** Kunci baris indikator Renaksi untuk pencocokan sumber kedua LKJIP (`ra:<id>`). */
export const kunciIndikatorRenaksi = (id: number) => `ra:${id}`;
