// lib/iki/banding-renaksi-custom.ts — pembanding Renaksi untuk IKI CUSTOM (butir 3a/8). PURE.
// CUSTOM tidak menyimpan renaksi_id per baris: pasangan dihitung ulang dari teks RHK + indikator
// (pasangan tunggal saja), lalu penerap menulis lewat `isiDariImpor` (berhenti di form).

import { kunciNamaRenaksi } from '@/lib/kinerja/asal-renaksi';
import { rapikanIndikator } from '@/lib/shared/nama-resmi';
import { itemDariTabel, tataLetak, teksAspek, type BentukBerperan } from './peran';
import type { RenaksiImportRow } from '@/app/(dashboard)/iki/_lib/types';

export interface ButirBerubahCustom {
  indeksItem: number;
  baris: number;
  renaksiId: number;
  ke: { rhk: string; indikator: string; cara_hitung: string; target_tahunan: string; tw: (string | null)[] };
  kolom: [string, string, string][];
}

export interface HasilBandingCustom {
  berubah: ButirBerubahCustom[];
  ambigu: number;
  tanpaPeran: string[];
}

const TW = ['I', 'II', 'III', 'IV'];
const kunci = (rhk: string, indikator: string) =>
  `${kunciNamaRenaksi((rhk ?? '').replace(/\s+/g, ' ').trim())}|${rapikanIndikator(indikator ?? '').replace(/\s+/g, ' ').trim().toLowerCase()}`;
const rapat = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ').trim();

export function bandingRenaksiCustom(
  tabel: BentukBerperan,
  renaksi: readonly RenaksiImportRow[],
): HasilBandingCustom {
  const p = tabel.peran;
  const tanpaPeran: string[] = [];
  if (p.rhk === undefined) tanpaPeran.push('RHK');
  if (p.indikator === undefined) tanpaPeran.push('Indikator');
  const items = itemDariTabel(tabel);
  if (tanpaPeran.length) return { berubah: [], ambigu: 0, tanpaPeran };

  // Kelompokkan baris Renaksi per kunci; hanya kunci yang tunggal yang dinilai.
  const perKunci = new Map<string, RenaksiImportRow[]>();
  for (const r of renaksi) {
    const k = kunci(r.rhk, r.indikator);
    perKunci.set(k, [...(perKunci.get(k) ?? []), r]);
  }
  const hitungItem = new Map<string, number>();
  for (const it of items) {
    const k = kunci(it.rhk, it.indikator);
    hitungItem.set(k, (hitungItem.get(k) ?? 0) + 1);
  }

  const berubah: ButirBerubahCustom[] = [];
  let ambigu = 0;
  items.forEach((it, indeksItem) => {
    if (!rapat(it.rhk) && !rapat(it.indikator)) return;
    const k = kunci(it.rhk, it.indikator);
    const calon = perKunci.get(k) ?? [];
    if (calon.length === 0) return;
    if (calon.length > 1 || (hitungItem.get(k) ?? 0) > 1) { ambigu++; return; }
    const src = calon[0];
    const ke = {
      rhk: src.rhk, indikator: src.indikator, cara_hitung: src.jenis,
      target_tahunan: src.target_tahunan, tw: src.target_tw as (string | null)[],
    };
    const kolom: [string, string, string][] = [];
    if (kunciNamaRenaksi(it.rhk) !== kunciNamaRenaksi(ke.rhk)) kolom.push(['RHK', it.rhk, ke.rhk]);
    if (rapikanIndikator(it.indikator).toLowerCase() !== rapikanIndikator(ke.indikator).toLowerCase()) kolom.push(['Indikator', it.indikator, ke.indikator]);
    if (rapat(it.cara_hitung) !== rapat(ke.cara_hitung)) kolom.push(['Cara hitung', it.cara_hitung, ke.cara_hitung]);
    if (rapat(it.target_tahunan) !== rapat(ke.target_tahunan)) kolom.push(['Target tahunan', it.target_tahunan, ke.target_tahunan]);
    ke.tw.forEach((v, i) => {
      const lama = it.tw?.[i] ?? '';
      if (rapat(lama) !== rapat(v ?? '')) kolom.push([`Target TW ${TW[i]}`, lama, v ?? '']);
    });
    if (kolom.length) berubah.push({ indeksItem, baris: it.baris, renaksiId: src.renaksi_id, ke, kolom });
  });
  return { berubah, ambigu, tanpaPeran };
}

export const kunciPilihCustom = (indeksItem: number) => `c${indeksItem}`;
export const jumlahPerubahanCustom = (h: HasilBandingCustom) => h.berubah.length;

/**
 * Terapkan butir terpilih ke tabel lewat `isiDariImpor` — berhenti di form (L78).
 * Uraian & Target Aksi tidak ada di ItemImpor sehingga tidak tersentuh.
 */
export function terapkanBandingCustom(
  tabel: BentukBerperan,
  h: HasilBandingCustom,
  pilih: ReadonlySet<string>,
): BentukBerperan {
  const items = itemDariTabel(tabel);
  const terpilih = h.berubah.filter(b => pilih.has(kunciPilihCustom(b.indeksItem)));
  if (!terpilih.length) return tabel;
  const p = tabel.peran;
  const rows = tabel.rows.map(r => r.map(c => ({ ...c })));
  const tulis = (r: number, k: keyof typeof p, v: string | null | undefined) => {
    const c = p[k];
    if (c === undefined || !rows[r]?.[c] || rows[r][c].h) return;
    rows[r][c].v = (v ?? '').trim();
  };
  const menurun = tataLetak(p) === 'menurun';
  const ROMAWI = ['I', 'II', 'III', 'IV'];
  for (const b of terpilih) {
    const it = items[b.indeksItem];
    if (!it) continue;
    const r0 = it.baris - 1;
    tulis(r0, 'rhk', b.ke.rhk);
    tulis(r0, 'indikator', b.ke.indikator);
    tulis(r0, 'cara_hitung', b.ke.cara_hitung);
    if ((b.ke.cara_hitung ?? '').trim()) tulis(r0, 'aspek', teksAspek(b.ke.cara_hitung.trim()));
    tulis(r0, 'target_tahunan', b.ke.target_tahunan);
    if (menurun) {
      for (let i = 0; i < 4; i++) {
        tulis(r0 + i, 'triwulan', ROMAWI[i]);
        tulis(r0 + i, 'target_tw', b.ke.tw?.[i]);
      }
    } else {
      (['tw1', 'tw2', 'tw3', 'tw4'] as const).forEach((k, i) => tulis(r0, k, b.ke.tw?.[i]));
    }
  }
  return { ...tabel, rows };
}

export function kalimatSpandukCustom(h: HasilBandingCustom, tahun: number | string): string | null {
  if (!h.berubah.length) return null;
  const ekstra = h.ambigu > 0 ? ` (${h.ambigu} butir ambigu tidak dibandingkan)` : '';
  return `Rencana Aksi ${tahun} berubah: ${h.berubah.length} baris isinya berbeda${ekstra}.`;
}
