// lib/lkjip/sumber/kinerja-rekap.ts — sumber "E-Anggaran · Rekap Semua Sumber" (Cetak → Rekap).
//
// Angkanya WAJIB sama dengan layar Cetak: pemuatan lewat `muatBahanRekap` dan hitungan lewat
// `hitungRekap` — dua fungsi yang sama yang dipakai layar itu. Judul kolom & kalimat catatan
// diambil dari unduhan Rekap (`REKAP_HEADER`, `catatan*`), bukan ditulis ulang.

import { muatBahanRekap } from '@/lib/kinerja/muat-rekap';
import { hitungRekap, saringItemRekap, kumpulkanItem, type KedalamanRekap, type BarisRekap } from '@/lib/kinerja/rekap';
import { ringkasVersiRekap, kalimatVersiLebihBaru, type PilihanVersiRekap } from '@/lib/kinerja/versi';
import { SUMBER_LIST, CRR_BULAN_LABELS } from '@/app/(dashboard)/kinerja/_utils';
import { REKAP_HEADER, LABEL_TOTAL_REKAP, catatanDinolkan, catatanTanpaRealisasi, catatanYatim } from '@/app/(dashboard)/kinerja/_exports';
import type { HasilTarik, JenisKolomSumber, KolomSumber } from '../tautan';
import { GagalTarik, pesanDitolak, angkaDalam, type AmbilJson } from './umum';
import type { SalinanModul } from '../salinan-modul';
import {
  penandaUntukUraianSsk, kunciIndikatorRenaksi,
  type IndikatorRenaksi, type MasterSskRingkas,
} from '@/lib/kinerja/indikator-renaksi';

export interface SetelanKinerjaRekap {
  tahun:     number;
  sdBulan:   number;
  versi:     PilihanVersiRekap;
  kedalaman: KedalamanRekap;
  /** hierarki = Rekap biasa; indikator = baris per indikator Renaksi bertanda (§10.4). */
  kelompok?: 'hierarki' | 'indikator';
  /** Penyaring baris tampil sekaligus lingkup hitung — induk = jumlah anak yang tampil (§11). Kosong = semua. */
  fProgram?: string[];
  fKegiatan?: string[];
  fSubKegiatan?: string[];
}

const KEDALAMAN: KedalamanRekap[] = ['program', 'kegiatan', 'subkegiatan', 'ssk', 'full'];
export const LABEL_KEDALAMAN: Record<KedalamanRekap, string> = {
  program: 'S/D Program', kegiatan: 'S/D Kegiatan', subkegiatan: 'S/D Subkegiatan',
  ssk: 'S/D Uraian SSK', full: 'Termasuk Rekening Belanja',
};

/** Sejajar `REKAP_HEADER` — urutan yang sama dengan `rekapAoa`. */
const KOLOM: { kunci: keyof BarisRekap; jenis: JenisKolomSumber }[] = [
  { kunci: 'no', jenis: 'angka' }, { kunci: 'label', jenis: 'teks' }, { kunci: 'pagu', jenis: 'rp' },
  { kunci: 'targetPct', jenis: 'persen' }, { kunci: 'realFisik', jenis: 'rp' }, { kunci: 'pctFisik', jenis: 'persen' },
  { kunci: 'devFisik', jenis: 'persen' }, { kunci: 'capaianFisik', jenis: 'persen' }, { kunci: 'targetRp', jenis: 'rp' },
  { kunci: 'realKeuBulanIni', jenis: 'rp' }, { kunci: 'realKeu', jenis: 'rp' }, { kunci: 'pctKeu', jenis: 'persen' },
  { kunci: 'devKeu', jenis: 'persen' },
];
export const KOLOM_KINERJA_REKAP: KolomSumber[] =
  KOLOM.map((k, i) => ({ kunci: k.kunci, label: REKAP_HEADER[i], jenis: k.jenis }));

/** Pemetaan bawaan tabel baru: Uraian · Anggaran · Realisasi Keu s/d · % Realisasi Keu. */
export const KOLOM_BAWAAN_KINERJA = ['label', 'pagu', 'realKeu', 'pctKeu'];

/** Kolom saat `kelompok: 'indikator'` — baris per indikator Renaksi bertanda. */
export const KOLOM_KINERJA_INDIKATOR: KolomSumber[] = [
  { kunci: 'label', label: 'Indikator Renaksi', jenis: 'teks' },
  { kunci: 'pagu', label: 'Pagu (Rp)', jenis: 'rp' },
  { kunci: 'realKeu', label: 'Realisasi Keuangan (Rp)', jenis: 'rp' },
  { kunci: 'pctKeu', label: '% Realisasi Keuangan', jenis: 'persen' },
];

export function setelanKinerjaRekap(raw: unknown, tahunDokumen: number): SetelanKinerjaRekap {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const daftar = (v: unknown): string[] =>
    (Array.isArray(v) ? v : [v]).filter((x): x is string => typeof x === 'string' && !!x.trim())
      .slice(0, 200).map(x => x.slice(0, 255));
  return {
    tahun:     angkaDalam(o.tahun, 2000, 2100, tahunDokumen),
    // LKJIP itu laporan SETAHUN — bawaannya s/d Desember, bukan bulan berjalan seperti layar Cetak.
    sdBulan:   angkaDalam(o.sdBulan, 1, 12, 12),
    versi:     o.versi === 'murni' ? 'murni' : 'berlaku',
    kedalaman: KEDALAMAN.includes(o.kedalaman as KedalamanRekap) ? o.kedalaman as KedalamanRekap : 'program',
    kelompok:  o.kelompok === 'indikator' ? 'indikator' : 'hierarki',
    fProgram:  daftar(o.fProgram),
    fKegiatan: daftar(o.fKegiatan),
    fSubKegiatan: daftar(o.fSubKegiatan),
  };
}

export async function tarikKinerjaRekap(s: SetelanKinerjaRekap, ambil: AmbilJson): Promise<HasilTarik> {
  const tahun = String(s.tahun);
  const bahan = await muatBahanRekap(tahun, s.versi, ambil);
  const gagalSumber = new Set(bahan.gagal.map(g => g.sumber));
  // Semua sumber ditolak = penarikannya yang gagal, bukan "datanya kosong". Sebagian saja =
  // sumber lain tetap dipakai (perilaku layar Cetak) dan disebut di catatan.
  if (gagalSumber.size >= SUMBER_LIST.length) {
    const g = bahan.gagal.find(x => x.status === 403) ?? bahan.gagal.find(x => x.status === 503) ?? bahan.gagal[0];
    throw new GagalTarik(pesanDitolak('E-Anggaran', g?.status, g?.message ?? ''));
  }
  const namaBulan = CRR_BULAN_LABELS[s.sdBulan - 1];
  const adaSaring = [s.fProgram, s.fKegiatan, s.fSubKegiatan].some(v => (v ?? []).some(Boolean));
  const items = saringItemRekap(bahan.items, { program: s.fProgram, kegiatan: s.fKegiatan, subkegiatan: s.fSubKegiatan });
  const cidPilih = new Set(items.map(i => i.canonical_id));
  const rows = adaSaring ? bahan.rows.filter(r => cidPilih.has(r.ssk_canonical_id || '')) : bahan.rows;
  const namaUnik = (ambil: (i: (typeof bahan.items)[number]) => string) =>
    [...new Set(bahan.items.map(ambil).filter(v => v && v !== '-'))].sort((a, b) => a.localeCompare(b));
  if (s.kelompok === 'indikator') {
    const [dMaster, dIndikator] = await Promise.all([
      ambil(`/api/kinerja/master?tahun=${tahun}&tipe=uraian_ssk`),
      ambil(`/api/kinerja/master/indikator-renaksi?tahun=${tahun}`),
    ]);
    if (!dMaster.ok) throw new GagalTarik(pesanDitolak('E-Anggaran', dMaster.status, dMaster.message));
    if (!dIndikator.ok) throw new GagalTarik(pesanDitolak('E-Anggaran', dIndikator.status, dIndikator.message));
    const masterSsk = ((dMaster as { rows?: MasterSskRingkas[] }).rows ?? []);
    const daftarIndikator = ((dIndikator as { rows?: IndikatorRenaksi[] }).rows ?? []);
    const hasil = kumpulkanItem(rows, items, s.sdBulan);
    const peta = new Map<number, { pagu: number; realKeu: number }>();
    for (const it of hasil.items) {
      const penanda = penandaUntukUraianSsk(masterSsk, daftarIndikator, {
        program: it.program, kegiatan: it.kegiatan, subkegiatan: it.subkegiatan, uraian_ssk: it.uraianSsk,
      });
      if (penanda.id == null) continue;
      const a = peta.get(penanda.id) ?? { pagu: 0, realKeu: 0 };
      a.pagu += it.pagu; a.realKeu += it.realKeu;
      peta.set(penanda.id, a);
    }
    const barisIndikator = daftarIndikator
      .filter(ind => peta.has(ind.id))
      .map(ind => {
        const a = peta.get(ind.id)!;
        return {
          kunci: kunciIndikatorRenaksi(ind.id),
          label: ind.indikator,
          sel: {
            label: ind.indikator,
            pagu: a.pagu,
            realKeu: a.realKeu,
            pctKeu: a.pagu > 0 ? Math.round((a.realKeu / a.pagu) * 10000) / 100 : 0,
          },
        };
      });
    const fokusInd = [...(s.fSubKegiatan ?? []), ...(s.fKegiatan ?? []), ...(s.fProgram ?? [])].join(', ');
    const catatanInd = [
      catatanDinolkan(bahan.dinolkan),
      catatanTanpaRealisasi(hasil.items.every(i => i.realKeu === 0), namaBulan, tahun),
      catatanYatim(hasil.yatim),
      gagalSumber.size > 0 ? `Sumber ${[...gagalSumber].join(', ')} gagal dimuat, jadi tidak ikut dihitung.` : null,
      'Baris per indikator Renaksi hanya memuat anggaran yang bertanda indikator (tab Master/Rekening E-Anggaran); indikator tanpa anggaran bertanda tidak punya angka.',
    ].filter((c): c is string => c !== null);
    return {
      kolom: KOLOM_KINERJA_INDIKATOR,
      baris: barisIndikator,
      catatan: catatanInd,
      ringkas: `E-Anggaran · Rekap s/d ${namaBulan} ${tahun} · per Indikator Renaksi · ${ringkasVersiRekap(bahan.versiRekap, s.versi)}${fokusInd ? ` · fokus \"${fokusInd}\"` : ''}`,
      info: [kalimatVersiLebihBaru(bahan.versiLebihBaru, 'versi Murni')].filter((c): c is string => c !== null),
      pilihan: {
        program: namaUnik(i => i.program), kegiatan: namaUnik(i => i.kegiatan), subKegiatan: namaUnik(i => i.subkegiatan),
      },
    };
  }
  const rekap = hitungRekap(rows, items, s.sdBulan, s.kedalaman, LABEL_TOTAL_REKAP);
  const keBaris = (b: BarisRekap) => ({
    kunci: b.kunci, label: b.label, indent: b.indent, tebal: b.tebal,
    sel: Object.fromEntries(KOLOM.map(k => [k.kunci, b[k.kunci] as string | number | null])),
  });
  const fokus = [...(s.fSubKegiatan ?? []), ...(s.fKegiatan ?? []), ...(s.fProgram ?? [])].join(', ');
  const catatan = [
    catatanDinolkan(bahan.dinolkan),
    catatanTanpaRealisasi(rekap.tanpaRealisasi, namaBulan, tahun),
    catatanYatim(rekap.yatim),
    rekap.dobel.jumlahItem > 0
      ? `Catatan: ${rekap.dobel.jumlahItem} rekening punya baris kembar di bulan yang sama — realisasinya terhitung dobel. Bereskan di tab Realisasi E-Anggaran.`
      : null,
    gagalSumber.size > 0 ? `Sumber ${[...gagalSumber].join(', ')} gagal dimuat, jadi tidak ikut dihitung.` : null,
  ].filter((c): c is string => c !== null);
  return {
    kolom: KOLOM_KINERJA_REKAP,
    baris: rekap.baris.map(keBaris),
    catatan,
    ringkas: `E-Anggaran · Rekap s/d ${namaBulan} ${tahun} · ${LABEL_KEDALAMAN[s.kedalaman]} · ${ringkasVersiRekap(bahan.versiRekap, s.versi)}${fokus ? ` · fokus "${fokus}"` : ''}`,
    info: [kalimatVersiLebihBaru(bahan.versiLebihBaru, 'versi Murni')].filter((c): c is string => c !== null),
    pilihan: {
      program: namaUnik(i => i.program), kegiatan: namaUnik(i => i.kegiatan), subKegiatan: namaUnik(i => i.subkegiatan),
    },
  };
}

/** Resep "Salin ke LKJIP" dari layar Cetak → Rekap: semua kolom, setelan persis layarnya. */
export function salinanKinerjaRekap(s: SetelanKinerjaRekap): SalinanModul {
  const indikator = s.kelompok === 'indikator';
  return {
    v: 1, sumber: 'kinerja-rekap', setelan: { ...s },
    kolom: (indikator ? KOLOM_KINERJA_INDIKATOR : KOLOM_KINERJA_REKAP).map(k => k.kunci),
    judul: indikator
      ? `Realisasi Anggaran per Indikator Renaksi s/d ${CRR_BULAN_LABELS[s.sdBulan - 1]} Tahun ${s.tahun}`
      : `Rekap Realisasi Anggaran s/d ${CRR_BULAN_LABELS[s.sdBulan - 1]} Tahun ${s.tahun}`,
  };
}
