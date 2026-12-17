// lib/pk/banding-murni-perubahan.ts — banding dokumen PK Murni ↔ PK Perubahan (butir 13). PURE.
// Pasangan baris memakai kunci isi (bukan id lampiran); baris kembar dipasangkan berurutan.

import { angkaTarget, satuanTarget } from '@/lib/shared/target-renaksi';
import { rapikanIndikator, rapikanNamaEntitas } from '@/lib/shared/nama-resmi';

export interface LampiranBanding {
  level: string;
  program?: string | null;
  kegiatan?: string | null;
  subkegiatan?: string | null;
  uraian: string;
  indikator?: string | null;
  target?: string | null;
  satuan?: string | null;
}
export interface AnggaranBanding {
  level?: string;
  program?: string | null;
  kegiatan?: string | null;
  subkegiatan?: string | null;
  uraian: string;
  keterangan_sumber?: string | null;
  nominal?: number | string | null;
}
export interface DokumenBanding {
  lampiran: readonly LampiranBanding[];
  anggaran: readonly AnggaranBanding[];
}
export interface BarisBerubahBanding {
  kunci: string;
  label: string;
  kolom: [string, string, string][];
}
export interface HasilBandingMurniPerubahan {
  berubah: BarisBerubahBanding[];
  baru: { bagian: 'lampiran' | 'anggaran'; label: string }[];
  hilang: { bagian: 'lampiran' | 'anggaran'; label: string }[];
  tetap: number;
}
export interface BarisBandingTampil {
  bagian: 'lampiran' | 'anggaran';
  jenis: 'berubah' | 'baru' | 'hilang';
  label: string;
  kolom: [string, string, string][];
}

const t = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ').trim();
const kN = (s: string | null | undefined) => rapikanNamaEntitas(s ?? '').toLowerCase();
const kI = (s: string | null | undefined) => rapikanIndikator(s ?? '').toLowerCase();

// Indikator tidak masuk kunci pasangan: perubahan indikator pada uraian yang sama = baris BERUBAH.
const kunciLampiran = (r: LampiranBanding) =>
  [r.level, kN(r.program), kN(r.kegiatan), kN(r.subkegiatan), kN(r.uraian)].join('|');
const kunciAnggaran = (r: AnggaranBanding) =>
  [r.level ?? '', kN(r.program), kN(r.kegiatan), kN(r.subkegiatan), kN(r.uraian), kN(r.keterangan_sumber)].join('|');

const labelLampiran = (r: LampiranBanding) =>
  [t(r.program), t(r.kegiatan), t(r.subkegiatan), t(r.uraian), t(r.indikator)].filter(Boolean).join(' · ') || '(tanpa uraian)';
const labelAnggaran = (r: AnggaranBanding) =>
  [t(r.program), t(r.kegiatan), t(r.subkegiatan), t(r.uraian), t(r.keterangan_sumber)].filter(Boolean).join(' · ') || '(tanpa uraian)';

function pasangkan<T>(lama: readonly T[], baru: readonly T[], kunci: (r: T) => string) {
  const antre = new Map<string, T[]>();
  for (const r of lama) {
    const k = kunci(r);
    antre.set(k, [...(antre.get(k) ?? []), r]);
  }
  const pasangan: [T, T][] = [];
  const sisaBaru: T[] = [];
  for (const r of baru) {
    const k = kunci(r);
    const a = antre.get(k);
    if (a && a.length) pasangan.push([a.shift() as T, r]);
    else sisaBaru.push(r);
  }
  const sisaLama = [...antre.values()].flat();
  return { pasangan, sisaLama, sisaBaru };
}

export function bandingMurniPerubahan(murni: DokumenBanding, perubahan: DokumenBanding): HasilBandingMurniPerubahan {
  const keluar: HasilBandingMurniPerubahan = { berubah: [], baru: [], hilang: [], tetap: 0 };

  const L = pasangkan(murni.lampiran, perubahan.lampiran, kunciLampiran);
  for (const [a, b] of L.pasangan) {
    const kolom: [string, string, string][] = [];
    if (kI(a.indikator) !== kI(b.indikator)) kolom.push(['Indikator', t(a.indikator), t(b.indikator)]);
    if (t(a.target) !== t(b.target)) kolom.push(['Target', t(a.target), t(b.target)]);
    if (t(a.satuan) !== t(b.satuan)) kolom.push(['Satuan', t(a.satuan), t(b.satuan)]);
    if (t(a.uraian) !== t(b.uraian)) kolom.push(['Uraian', t(a.uraian), t(b.uraian)]);
    if (kolom.length) keluar.berubah.push({ kunci: kunciLampiran(a), label: labelLampiran(a), kolom });
    else keluar.tetap++;
  }
  for (const r of L.sisaLama) keluar.hilang.push({ bagian: 'lampiran', label: labelLampiran(r) });
  for (const r of L.sisaBaru) keluar.baru.push({ bagian: 'lampiran', label: labelLampiran(r) });

  const A = pasangkan(murni.anggaran, perubahan.anggaran, kunciAnggaran);
  for (const [a, b] of A.pasangan) {
    const kolom: [string, string, string][] = [];
    const na = Number(a.nominal ?? 0) || 0;
    const nb = Number(b.nominal ?? 0) || 0;
    if (na !== nb) kolom.push(['Nominal', String(Math.round(na)), String(Math.round(nb))]);
    if (kN(a.keterangan_sumber) !== kN(b.keterangan_sumber)) kolom.push(['Sumber dana', t(a.keterangan_sumber), t(b.keterangan_sumber)]);
    if (t(a.uraian) !== t(b.uraian)) kolom.push(['Uraian', t(a.uraian), t(b.uraian)]);
    if (kolom.length) keluar.berubah.push({ kunci: kunciAnggaran(a), label: labelAnggaran(a), kolom });
    else keluar.tetap++;
  }
  for (const r of A.sisaLama) keluar.hilang.push({ bagian: 'anggaran', label: labelAnggaran(r) });
  for (const r of A.sisaBaru) keluar.baru.push({ bagian: 'anggaran', label: labelAnggaran(r) });

  return keluar;
}

export function barisTampilBanding(h: HasilBandingMurniPerubahan): BarisBandingTampil[] {
  const out: BarisBandingTampil[] = [];
  for (const b of h.berubah) out.push({ bagian: 'lampiran', jenis: 'berubah', label: b.label, kolom: b.kolom });
  for (const b of h.baru) out.push({ bagian: b.bagian, jenis: 'baru', label: b.label, kolom: [] });
  for (const b of h.hilang) out.push({ bagian: b.bagian, jenis: 'hilang', label: b.label, kolom: [] });
  return out;
}

export function kalimatRingkasBanding(h: HasilBandingMurniPerubahan): string {
  return `${h.berubah.length} baris berubah, ${h.baru.length} baru, ${h.hilang.length} hilang`
    + (h.tetap ? ` · ${h.tetap} tetap sama` : '');
}

export { angkaTarget, satuanTarget };
