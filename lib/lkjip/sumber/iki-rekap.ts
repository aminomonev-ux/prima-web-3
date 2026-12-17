// lib/lkjip/sumber/iki-rekap.ts — sumber "IKI · Rekap per Unit" (butir 21).
// Satu tabel = semua kartu RHK dokumen IKI satu unit/OPD setahun (ditarik dari route rekap).

import type { BarisSumber, HasilTarik, JenisKolomSumber, KolomSumber } from '../tautan';
import type { SalinanModul } from '../salinan-modul';
import { GagalTarik, pesanDitolak, angkaDalam, type AmbilJson } from './umum';

const MODUL = 'IKI';
export interface SetelanIkiRekap {
  tahun: number;
  opd: string;
  varian: '' | 'STANDAR' | 'DIREKTUR';
  jenis: '' | 'MURNI' | 'PERUBAHAN';
  /** Bawaan FINAL (keputusan pemilik); '' = semua status. */
  status: '' | 'FINAL' | 'DRAFT';
}

const kol = (kunci: string, label: string, jenis: JenisKolomSumber): KolomSumber => ({ kunci, label, jenis });
export const KOLOM_IKI_REKAP: KolomSumber[] = [
  kol('no', 'No', 'angka'), kol('nama', 'Nama', 'teks'), kol('nip', 'NIP', 'teks'), kol('jabatan', 'Jabatan', 'teks'),
  kol('opd', 'OPD', 'teks'), kol('rhk_atasan', 'RHK Atasan', 'teks'), kol('rhk', 'RHK', 'teks'),
  kol('aspek_b', 'Cara hitung', 'teks'), kol('indikator', 'Indikator', 'teks'), kol('target_tahunan', 'Target Tahunan', 'angka'),
  kol('tw1', 'Target TW I', 'angka'), kol('tw2', 'Target TW II', 'angka'),
  kol('tw3', 'Target TW III', 'angka'), kol('tw4', 'Target TW IV', 'angka'),
];
export const KOLOM_BAWAAN_IKI_REKAP = ['no', 'nama', 'nip', 'jabatan', 'rhk', 'indikator', 'target_tahunan', 'tw1', 'tw2', 'tw3', 'tw4'];
export const kolomIkiRekap = (): KolomSumber[] => KOLOM_IKI_REKAP;

export function setelanIkiRekap(raw: unknown, tahunDokumen: number): SetelanIkiRekap {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const pilihan = <T extends string>(v: unknown, sah: readonly T[], cadangan: T | ''): T | '' =>
    (typeof v === 'string' ? (v === '' ? '' : ((sah as readonly string[]).includes(v) ? v as T : cadangan)) : cadangan);
  return {
    tahun: angkaDalam(o.tahun, 2000, 2100, tahunDokumen),
    opd: typeof o.opd === 'string' ? o.opd.trim().slice(0, 255) : '',
    varian: pilihan(o.varian, ['STANDAR', 'DIREKTUR'] as const, ''),
    jenis: pilihan(o.jenis, ['MURNI', 'PERUBAHAN'] as const, ''),
    // Status kosong sengaja dihormati ("semua status"); tidak ada field = bawaan FINAL.
    status: o.status === undefined ? 'FINAL' : pilihan(o.status, ['FINAL', 'DRAFT'] as const, 'FINAL'),
  };
}

interface BarisMentah {
  rhk_id: number; dokumen_id: number; tahun: string; opd: string; nama: string; nip: string; jabatan: string;
  varian: string; jenis: string; status: string; no_urut: number; rhk_intervensi: string | null; rhk: string;
  aspek_b: string; indikator: string; target_tahunan: string; target_tw: string[]; renaksi_id: number | null;
}

export async function tarikIkiRekap(s: SetelanIkiRekap, ambil: AmbilJson): Promise<HasilTarik> {
  const q = new URLSearchParams({ tahun: String(s.tahun) });
  if (s.opd) q.set('opd', s.opd);
  if (s.varian) q.set('varian', s.varian);
  if (s.jenis) q.set('jenis', s.jenis);
  if (s.status) q.set('status', s.status);
  const d = await ambil(`/api/iki/rekap?${q.toString()}`);
  if (!d.ok) throw new GagalTarik(pesanDitolak(MODUL, d.status, d.message ?? ''));
  const isi = d as { rows?: BarisMentah[]; catatan?: string[] };
  const rows = isi.rows ?? [];
  const baris: BarisSumber[] = rows.map((r, i) => ({
    kunci: `iki-rekap:${r.rhk_id}`,
    label: r.rhk,
    sel: {
      no: i + 1, nama: r.nama, nip: r.nip, jabatan: r.jabatan, opd: r.opd,
      rhk_atasan: r.rhk_intervensi ?? '', rhk: r.rhk, aspek_b: r.aspek_b, indikator: r.indikator,
      target_tahunan: r.target_tahunan,
      tw1: r.target_tw?.[0] ?? '', tw2: r.target_tw?.[1] ?? '', tw3: r.target_tw?.[2] ?? '', tw4: r.target_tw?.[3] ?? '',
    },
  }));
  const catatan = [...(isi.catatan ?? [])];
  if (!baris.length && !catatan.length) catatan.push(`Tidak ada kartu RHK IKI tahun ${s.tahun} yang cocok.`);
  const statusLabel = s.status === '' ? 'semua status' : s.status === 'DRAFT' ? 'draf' : 'final';
  return {
    kolom: KOLOM_IKI_REKAP, baris, catatan,
    ringkas: `IKI · Rekap ${s.opd || 'semua unit'} ${s.tahun} · ${statusLabel}${catatan.length ? ` · ${catatan.join(' ')}` : ''}`,
  };
}

export function salinanIkiRekap(s: SetelanIkiRekap): SalinanModul {
  return {
    v: 1, sumber: 'iki-rekap', setelan: { ...s },
    kolom: KOLOM_BAWAAN_IKI_REKAP,
    judul: `Rekap IKI ${s.opd || 'Semua Unit'} ${s.tahun}`,
  };
}
