// lib/data/kinerja-indikator.ts — pembaca/penulis penanda indikator Renaksi di E-Anggaran.
// Soft-FK: `kinerja_master.renaksi_indikator_id` menunjuk `rencana_aksi.id` tahun yang sama.

import { sql, type Penanya } from './db';
import {
  indikatorUntukJalur, indikatorSubKegiatanUntukJalur, idIndikatorTunggal,
  type IndikatorRenaksi, type JalurIndikator,
} from '@/lib/kinerja/indikator-renaksi';

export async function daftarIndikatorRenaksi(
  tahun: string,
  q: Penanya = sql,
  jalur?: JalurIndikator,
): Promise<IndikatorRenaksi[]> {
  const rows = await q`
    SELECT id, level, program, kegiatan, sub_kegiatan, indikator
    FROM rencana_aksi
    WHERE tahun = ${Number(tahun)} AND level IN ('program','kegiatan','sub-kegiatan')
    ORDER BY FIELD(level, 'program', 'kegiatan', 'sub-kegiatan'), id
  ` as IndikatorRenaksi[];
  const bersih = rows.map(r => ({
    id: Number(r.id),
    level: r.level,
    program: r.program ?? null,
    kegiatan: r.kegiatan ?? null,
    sub_kegiatan: r.sub_kegiatan ?? null,
    indikator: r.indikator,
  }));
  return jalur ? indikatorUntukJalur(bersih, jalur) : bersih;
}

/**
 * Pembaca semua level + `induk_indikator_id` untuk rollup E-Anggaran.
 * Validasi jalur Master tetap memakai `daftarIndikatorRenaksi` (tiga level di bawah).
 */
export async function daftarIndikatorRenaksiRollup(
  tahun: string,
  q: Penanya = sql,
): Promise<IndikatorRenaksi[]> {
  const rows = await q`
    SELECT id, level, program, kegiatan, sub_kegiatan, tujuan, sasaran, indikator, induk_indikator_id
    FROM rencana_aksi
    WHERE tahun = ${Number(tahun)}
    ORDER BY FIELD(level, 'tujuan', 'sasaran', 'program', 'kegiatan', 'sub-kegiatan'), id
  ` as IndikatorRenaksi[];
  return rows.map(r => ({
    id: Number(r.id),
    level: r.level,
    program: r.program ?? null,
    kegiatan: r.kegiatan ?? null,
    sub_kegiatan: r.sub_kegiatan ?? null,
    tujuan: r.tujuan ?? null,
    sasaran: r.sasaran ?? null,
    indikator: r.indikator,
    induk_indikator_id: r.induk_indikator_id == null ? null : Number(r.induk_indikator_id),
  }));
}

/**
 * Isi bawaan penanda untuk baris Master uraian_ssk yang belum bertanda: hanya entitas
 * dengan TEPAT SATU indikator sub-kegiatan di bawah jalurnya yang diisi; yang punya beberapa
 * dibiarkan kosong supaya orangnya memilih (konsep §10.2 & rollup §2).
 */
/** Jumlah baris Master uraian_ssk yang masih menandai indikator tertentu (untuk laporan hapus). */
export async function jumlahPenandaUntukIndikator(q: Penanya, indikatorId: number): Promise<number> {
  const [r] = await q`SELECT COUNT(*) AS n FROM kinerja_master WHERE renaksi_indikator_id = ${indikatorId}` as { n: unknown }[];
  return Number(r?.n ?? 0);
}

export interface CalonDefaultIndikator { id: number; nama: string; indikatorId: number; indikator: string }

/** Pratinjau: baris Master uraian_ssk tanpa penanda yang jalurnya punya TEPAT SATU indikator sub-kegiatan. */
export async function calonDefaultIndikatorRenaksi(tahun: string, q: Penanya = sql): Promise<CalonDefaultIndikator[]> {
  const daftar = await daftarIndikatorRenaksi(tahun, q);
  if (daftar.length === 0) return [];
  const rows = await q`
    SELECT id, nama, program_ref, kegiatan_ref, subkegiatan_ref
    FROM kinerja_master
    WHERE tahun = ${tahun} AND tipe = 'uraian_ssk' AND renaksi_indikator_id IS NULL
  ` as { id: number; nama: string; program_ref: string | null; kegiatan_ref: string | null; subkegiatan_ref: string | null }[];
  const calon: CalonDefaultIndikator[] = [];
  for (const r of rows) {
    const id = idIndikatorTunggal(indikatorSubKegiatanUntukJalur(daftar, {
      program: r.program_ref, kegiatan: r.kegiatan_ref, subkegiatan: r.subkegiatan_ref,
    }));
    if (id == null) continue;
    const indikator = daftar.find(x => x.id === id)?.indikator ?? '';
    calon.push({ id: r.id, nama: r.nama, indikatorId: id, indikator });
  }
  return calon;
}

export async function isiDefaultIndikatorRenaksi(q: Penanya, tahun: string): Promise<number> {
  const calon = await calonDefaultIndikatorRenaksi(tahun, q);
  for (const c of calon) {
    await q`UPDATE kinerja_master SET renaksi_indikator_id = ${c.indikatorId} WHERE id = ${c.id}`;
  }
  return calon.length;
}
