// lib/lkjip/sumber/iki.ts — sumber "IKI · Indikator Kinerja Individu" (butir 1).
// Satu tabel = SATU dokumen IKI (satu pegawai), ditarik ulang tiap Perbarui lewat setelan.
// Memakai route baca IKI yang sudah ada → hak akses mengikuti layar IKI. Varian CUSTOM ditunda.

import type { BarisSumber, HasilTarik, JenisKolomSumber, KolomSumber } from '../tautan';
import type { SalinanModul } from '../salinan-modul';
import { GagalTarik, pesanDitolak, angkaDalam, type AmbilJson } from './umum';

const MODUL = 'IKI';
export interface SetelanIki {
  tahun: number;
  dokumen_id: number;
  nip: string;
  jabatan: string;
  jenis: '' | 'MURNI' | 'PERUBAHAN';
  status: '' | 'FINAL' | 'DRAFT';
  varian: '' | 'STANDAR' | 'DIREKTUR';
}

const kol = (kunci: string, label: string, jenis: JenisKolomSumber): KolomSumber => ({ kunci, label, jenis });
export const KOLOM_IKI: KolomSumber[] = [
  kol('no', 'No', 'angka'), kol('nip', 'NIP', 'teks'), kol('nama', 'Nama', 'teks'), kol('jabatan', 'Jabatan', 'teks'),
  kol('rhk_atasan', 'RHK Atasan', 'teks'), kol('rhk', 'RHK', 'teks'), kol('aspek_b', 'Cara hitung', 'teks'),
  kol('indikator', 'Indikator', 'teks'), kol('target_tahunan', 'Target Tahunan', 'angka'),
  kol('tw1', 'Target TW I', 'angka'), kol('tw2', 'Target TW II', 'angka'),
  kol('tw3', 'Target TW III', 'angka'), kol('tw4', 'Target TW IV', 'angka'),
  kol('uraian', 'Uraian', 'teks'), kol('target_aksi', 'Target Aksi', 'teks'),
];
export const KOLOM_BAWAAN_IKI = ['no', 'nip', 'nama', 'jabatan', 'rhk', 'indikator', 'target_tahunan', 'tw1', 'tw2', 'tw3', 'tw4'];
export const kolomIki = (): KolomSumber[] => KOLOM_IKI;

export function setelanIki(raw: unknown, tahunDokumen: number): SetelanIki {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const pilihan = <T extends string>(v: unknown, sah: readonly T[]): T | '' => (typeof v === 'string' && (sah as readonly string[]).includes(v) ? v as T : '');
  return {
    tahun: angkaDalam(o.tahun, 2000, 2100, tahunDokumen),
    dokumen_id: Number.isInteger(Number(o.dokumen_id)) && Number(o.dokumen_id) > 0 ? Number(o.dokumen_id) : 0,
    nip: typeof o.nip === 'string' ? o.nip.trim().slice(0, 50) : '',
    jabatan: typeof o.jabatan === 'string' ? o.jabatan.trim().slice(0, 255) : '',
    jenis: pilihan(o.jenis, ['MURNI', 'PERUBAHAN'] as const),
    status: pilihan(o.status, ['FINAL', 'DRAFT'] as const),
    varian: pilihan(o.varian, ['STANDAR', 'DIREKTUR'] as const),
  };
}

interface DokIki { id: number; tahun: string; nama: string; nip: string; jabatan: string; varian: string; jenis: string; status: string }
interface RhkIki { id: number; no_urut: number; rhk_intervensi: string | null; rhk: string; aspek_b: string; indikator: string; target_tahunan: string; triwulan: { triwulan: number; target_tw: string; uraian: string | null; target_aksi: string }[] }

function kunciUnik(dipakai: Map<string, number>, dasar: string): string {
  const n = (dipakai.get(dasar) ?? 0) + 1;
  dipakai.set(dasar, n);
  return n === 1 ? dasar : `${dasar}#${n}`;
}

export async function tarikIki(s: SetelanIki, ambil: AmbilJson): Promise<HasilTarik> {
  const kolom = KOLOM_IKI;
  const kosong = (catatan: string): HasilTarik => ({ kolom, baris: [], catatan: [catatan], ringkas: `IKI ${s.tahun}` });
  const d = await ambil(`/api/iki?tahun=${encodeURIComponent(String(s.tahun))}`);
  if (!d.ok) throw new GagalTarik(pesanDitolak(MODUL, d.status, d.message ?? ''));
  const daftar = ((d as { data?: DokIki[] }).data ?? []);
  if (!daftar.length) return kosong(`Tidak ada dokumen IKI tahun ${s.tahun}.`);
  const cocok = daftar.filter(x =>
    (s.dokumen_id ? x.id === s.dokumen_id : true)
    && (s.nip ? x.nip === s.nip : true)
    && (s.jabatan ? x.jabatan === s.jabatan : true)
    && (s.jenis ? x.jenis === s.jenis : true)
    && (s.status ? x.status === s.status : true)
    && (s.varian ? x.varian === s.varian : true));
  if (!cocok.length) return kosong(`Tidak ada dokumen IKI ${s.tahun} yang cocok dengan setelan ini.`);
  const milih = cocok.find(x => x.varian !== 'CUSTOM');
  if (!milih) return kosong('Dokumen IKI yang cocok berformat CUSTOM — varian CUSTOM belum didukung sebagai sumber tabel.');
  const detail = await ambil(`/api/iki/${milih.id}`);
  if (!detail.ok) throw new GagalTarik(pesanDitolak(MODUL, detail.status, detail.message ?? ''));
  const doc = (detail as { data?: { id: number; tahun: string; nama: string; nip: string; jabatan: string; varian: string; jenis: string; status: string; rhk: RhkIki[] } }).data;
  if (!doc) return kosong('Dokumen IKI tidak ditemukan.');
  const dipakai = new Map<string, number>();
  const baris: BarisSumber[] = (doc.rhk ?? []).map((r, i) => {
    const tw = (q: number) => r.triwulan?.find(t => Number(t.triwulan) === q);
    const sel: BarisSumber['sel'] = {
      no: i + 1, nip: doc.nip, nama: doc.nama, jabatan: doc.jabatan,
      rhk_atasan: r.rhk_intervensi ?? '', rhk: r.rhk, aspek_b: r.aspek_b, indikator: r.indikator,
      target_tahunan: r.target_tahunan,
      tw1: tw(1)?.target_tw ?? '', tw2: tw(2)?.target_tw ?? '', tw3: tw(3)?.target_tw ?? '', tw4: tw(4)?.target_tw ?? '',
      uraian: tw(1)?.uraian ?? '', target_aksi: tw(1)?.target_aksi ?? '',
    };
    return { kunci: kunciUnik(dipakai, `iki:${r.id ?? i}`), label: r.rhk, sel };
  });
  const catatan: string[] = [];
  if (doc.status === 'DRAFT') catatan.push('Dokumen IKI masih DRAFT — angkanya bisa berubah.');
  if (cocok.length > 1) catatan.push(`Ada ${cocok.length} dokumen IKI yang cocok; dipakai ${doc.jabatan} (${doc.nama}). Persempit NIP/Jabatan/status bila perlu.`);
  if (!baris.length) catatan.push('Dokumen IKI tidak memuat kartu RHK.');
  return {
    kolom, baris, catatan,
    ringkas: `IKI · ${doc.nama} ${doc.tahun} · ${doc.jenis === 'PERUBAHAN' ? 'Perubahan' : 'Murni'} ${doc.status === 'DRAFT' ? 'draf' : 'final'}`,
    pilihan: { dokumen: cocok.map(x => String(x.id)) },
  };
}

/** Resep "Salin ke LKJIP" dari layar IKI yang sedang dibuka (butir 2). */
export function salinanIki(s: SetelanIki): SalinanModul {
  return {
    v: 1, sumber: 'iki', setelan: { ...s },
    kolom: KOLOM_BAWAAN_IKI, judul: `Indikator Kinerja Individu ${s.jabatan || s.nip || ''} ${s.tahun}`.replace(/\s+/g, ' ').trim(),
  };
}
