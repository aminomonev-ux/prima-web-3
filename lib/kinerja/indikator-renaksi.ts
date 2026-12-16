// lib/kinerja/indikator-renaksi.ts — aturan murni penanda indikator Renaksi di E-Anggaran.
// Konsep: docs/konsep/lkjip/CONCEPT-lkjip-tabel-dari-modul-peningkatan.md §10.

import { buangBintang, cocokInduk } from './master-nama';

export type LevelIndikator = 'tujuan' | 'sasaran' | 'program' | 'kegiatan' | 'sub-kegiatan';
export const LEVEL_INDIKATOR: readonly LevelIndikator[] = ['tujuan', 'sasaran', 'program', 'kegiatan', 'sub-kegiatan'];

export const LABEL_LEVEL_INDIKATOR: Record<LevelIndikator, string> = {
  tujuan: 'Tujuan', sasaran: 'Sasaran', program: 'Program', kegiatan: 'Kegiatan', 'sub-kegiatan': 'Sub Kegiatan',
};

export const labelLevelIndikator = (level: string | null | undefined): string =>
  LABEL_LEVEL_INDIKATOR[level as LevelIndikator] ?? level ?? '—';

export interface IndikatorRenaksi {
  id: number;
  level: LevelIndikator;
  program: string | null;
  kegiatan: string | null;
  sub_kegiatan: string | null;
  indikator: string;
  /** Hanya terisi oleh pembaca semua level (rollup). */
  tujuan?: string | null;
  sasaran?: string | null;
  induk_indikator_id?: number | null;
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
    if (x.level === 'sub-kegiatan') return norm(x.program) === p && !!k && norm(x.kegiatan) === k && !!s && norm(x.sub_kegiatan) === s;
    return false;
  });
}

/** Indikator sub-kegiatan di bawah jalur — satu-satunya tanda BARU yang boleh dipilih. */
export function indikatorSubKegiatanUntukJalur(
  daftar: readonly IndikatorRenaksi[],
  jalur: JalurIndikator,
): IndikatorRenaksi[] {
  return indikatorUntukJalur(daftar, jalur).filter(x => x.level === 'sub-kegiatan');
}

function adaSubJalur(daftar: readonly IndikatorRenaksi[], jalur: JalurIndikator): boolean {
  return indikatorSubKegiatanUntukJalur(daftar, jalur).length > 0;
}

/**
 * Cadangan selama masa peralihan: hanya jika sub kegiatan belum punya indikator sama sekali,
 * indikator Kegiatan/Program di bawah jalur yang sama boleh dipilih dengan label levelnya.
 */
export function indikatorCadanganUntukJalur(
  daftar: readonly IndikatorRenaksi[],
  jalur: JalurIndikator,
): IndikatorRenaksi[] {
  if (adaSubJalur(daftar, jalur)) return [];
  return indikatorUntukJalur(daftar, jalur).filter(x => x.level === 'kegiatan' || x.level === 'program');
}

export interface OpsiIndikatorMaster extends IndikatorRenaksi {
  cadangan: boolean;
  lama: boolean;
}

/**
 * Pilihan dropdown Master/Rekening:
 * - utama: indikator sub-kegiatan yang jalurnya cocok;
 * - cadangan berlabel level bila sub kegiatan belum punya indikator;
 * - tag lama level atas tetap ditampilkan agar tidak hilang saat edit.
 */
export function opsiIndikatorMaster(
  daftar: readonly IndikatorRenaksi[],
  jalur: JalurIndikator,
  idLama?: number | null,
): { opsi: OpsiIndikatorMaster[]; pesan: string | null } {
  const sub = indikatorSubKegiatanUntukJalur(daftar, jalur);
  const cadangan = sub.length === 0 ? indikatorCadanganUntukJalur(daftar, jalur) : [];
  const opsi: OpsiIndikatorMaster[] = [
    ...sub.map(x => ({ ...x, cadangan: false, lama: false })),
    ...cadangan.map(x => ({ ...x, cadangan: true, lama: false })),
  ];
  if (idLama != null && !opsi.some(x => x.id === idLama)) {
    const lama = daftar.find(x => x.id === idLama);
    if (lama) opsi.push({ ...lama, cadangan: true, lama: true });
  }
  const pesan = sub.length > 0 ? null
    : cadangan.length > 0
      ? 'Sub kegiatan ini belum punya indikator Renaksi — pilihan cadangan dari level di atasnya (berlabel level).'
      : opsi.length > 0 ? 'Tag lama level atas dipertahankan.' : 'Belum ada indikator Renaksi di bawah jalur ini.';
  return { opsi, pesan };
}

/** Label opsi: level selalu ditulis untuk cadangan/tag lama. */
export function labelOpsiIndikator(x: Pick<IndikatorRenaksi, 'indikator' | 'level'> & { cadangan?: boolean; lama?: boolean }): string {
  return x.cadangan || x.lama || x.level !== 'sub-kegiatan'
    ? `${x.indikator} (${LABEL_LEVEL_INDIKATOR[x.level]})`
    : x.indikator;
}

/**
 * Apakah `id` boleh menjadi penanda baris berjalur ini?
 * - indikator sub-kegiatan yang cocok selalu boleh;
 * - tag lama yang tidak diubah (`id === idLama`) boleh selama jalurnya masih cocok;
 * - cadangan level atas boleh hanya bila sub kegiatan tidak punya indikator sama sekali.
 */
export function indikatorSahUntukJalur(
  daftar: readonly IndikatorRenaksi[],
  jalur: JalurIndikator,
  id: number,
  idLama?: number | null,
): boolean {
  const semuaJalur = indikatorUntukJalur(daftar, jalur);
  if (semuaJalur.some(x => x.id === id && x.level === 'sub-kegiatan')) return true;
  if (idLama != null && id === idLama) return semuaJalur.some(x => x.id === id);
  if (!adaSubJalur(daftar, jalur)) {
    return semuaJalur.some(x => x.id === id && (x.level === 'kegiatan' || x.level === 'program'));
  }
  return false;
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
