// lib/iki/cakupan.ts — cakupan indikator Renaksi di IKI (butir 10). PURE.

import { rapikanIndikator } from '@/lib/shared/nama-resmi';

export interface RenaksiCakupanRow {
  renaksi_id: number;
  level: string;
  entitas?: string;
  nama?: string;
  indikator: string;
  target_tahunan?: string;
}
export interface RhkCakupanRow {
  renaksi_id: number | null;
  dokumen_id: number;
  status: 'DRAFT' | 'FINAL' | string;
}

export interface BarisCakupan {
  renaksi_id: number;
  level: string;
  entitas: string;
  indikator: string;
  target_tahunan: string;
  dipakaiDraft: number;
  dipakaiFinal: number;
  dokumenDraft: number;
  dokumenFinal: number;
  dokumen: { id: number; status: string }[];
}

const LEVEL_IND = new Set(['tujuan', 'sasaran', 'program', 'kegiatan', 'sub-kegiatan']);

export function cakupanRenaksiIki(
  renaksiRows: readonly RenaksiCakupanRow[],
  rhkRows: readonly RhkCakupanRow[],
): { baris: BarisCakupan[]; tautanYatim: number } {
  const perId = new Map<number, RhkCakupanRow[]>();
  for (const r of rhkRows) {
    if (r.renaksi_id == null) continue;
    perId.set(r.renaksi_id, [...(perId.get(r.renaksi_id) ?? []), r]);
  }
  const idsRenaksi = new Set(renaksiRows.map(r => r.renaksi_id));
  let tautanYatim = 0;
  const yatimDok = new Set<string>();
  for (const [id, rows] of perId) {
    if (idsRenaksi.has(id)) continue;
    for (const r of rows) { tautanYatim++; yatimDok.add(`${r.dokumen_id}:${id}`); }
  }

  const baris: BarisCakupan[] = [];
  const sudah = new Set<number>();
  for (const r of renaksiRows) {
    if (sudah.has(r.renaksi_id)) continue;
    sudah.add(r.renaksi_id);
    if (!LEVEL_IND.has(r.level)) continue;
    if (!rapikanIndikator(r.indikator ?? '').trim()) continue;
    const pakai = perId.get(r.renaksi_id) ?? [];
    const draft = pakai.filter(p => p.status === 'DRAFT');
    const fin = pakai.filter(p => p.status === 'FINAL');
    const dok = new Map<number, string>();
    for (const p of pakai) dok.set(p.dokumen_id, p.status);
    baris.push({
      renaksi_id: r.renaksi_id, level: r.level, entitas: r.entitas ?? r.nama ?? '',
      indikator: r.indikator, target_tahunan: r.target_tahunan ?? '',
      dipakaiDraft: draft.length, dipakaiFinal: fin.length,
      dokumenDraft: new Set(draft.map(p => p.dokumen_id)).size,
      dokumenFinal: new Set(fin.map(p => p.dokumen_id)).size,
      dokumen: [...dok.entries()].map(([id, status]) => ({ id, status })),
    });
  }
  return { baris, tautanYatim };
}
