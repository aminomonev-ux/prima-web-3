// lib/lkjip/sumber/renaksi-cetak.ts — sumber "Renaksi · Cetak" (tabel menu Cetak Rencana Aksi).
//
// Baris & kolom memakai `buildCetakRows` + `cetakHeader` yang sama dengan layar, PDF, dan Excel
// Cetak Renaksi. Sakelar Target / Realisasi / Keduanya di menu Cetak berubah wujud jadi
// pengelompokan pilihan "Isi dari…" — semua kolom ditawarkan, orangnya yang memilih.

import type { HierarchyRow, RaLevel, RaRow } from '@/app/(dashboard)/rencana-aksi/_lib/types';
import {
  ALL_LEVELS, DEFAULT_CETAK_FILTER, buildCetakRows, cetakHeader, cetakRollupBase, type CetakFilter,
} from '@/app/(dashboard)/rencana-aksi/_lib/cetak-filter';
import { KOSONG, type HasilTarik, type JenisKolomSumber, type KolomSumber } from '../tautan';
import { GagalTarik, pesanDitolak, angkaDalam, type AmbilJson } from './umum';
import type { KelompokSalinan, SalinanModul } from '../salinan-modul';

export type ModeRenaksi = 'hirarki' | 'flat' | 'gabung';

/** Pilihan Tampilan di modal. `gabung` = pohon dengan baris indikator satu program dirapatkan. */
export const LABEL_MODE_RENAKSI: Record<ModeRenaksi, string> = {
  hirarki: 'Pohon (bertingkat)',
  flat:    'Daftar per level',
  gabung:  'Pohon, indikator program digabung',
};

export interface SetelanRenaksiCetak {
  tahun:    number;
  mode:     ModeRenaksi;
  levels:   Record<RaLevel, boolean>;
  showRpjmd: boolean;
  fTujuan:  string[];
  fSasaran: string[];
  fProgram: string[];
  fKegiatan: string[];
  fSubKegiatan: string[];
}

export const LABEL_LEVEL: Record<RaLevel, string> = {
  tujuan: 'Tujuan', sasaran: 'Sasaran', program: 'Program', kegiatan: 'Kegiatan', 'sub-kegiatan': 'Sub Kegiatan',
};

/** Judul kolom yang lebih jelas di luar tabel Cetak (di sana "T"/"R" bernaung di bawah "TW1"). */
const LABEL: Record<string, string> = {
  rpjmd: 'Target RPJMD', tahunan: 'Target Tahunan', akhir: 'Realisasi Akhir Tahun', capaian: 'Capaian (%)',
  tw1t: 'Target TW I', tw2t: 'Target TW II', tw3t: 'Target TW III', tw4t: 'Target TW IV',
  tw1r: 'Realisasi TW I', tw2r: 'Realisasi TW II', tw3r: 'Realisasi TW III', tw4r: 'Realisasi TW IV',
};
const GRUP_TARGET = new Set(['rpjmd', 'tahunan', 'tw1t', 'tw2t', 'tw3t', 'tw4t']);
const GRUP_REALISASI = new Set(['tw1r', 'tw2r', 'tw3r', 'tw4r', 'akhir', 'capaian']);
const ANGKA = new Set(['no', ...GRUP_TARGET, 'tw1r', 'tw2r', 'tw3r', 'tw4r', 'akhir']);
const KEDALAMAN: Record<RaLevel, number> = { tujuan: 0, sasaran: 1, program: 2, kegiatan: 3, 'sub-kegiatan': 4 };

/** Semua kolom ditawarkan — sakelar Cetak dibuka penuh. */
const FILTER_KOLOM: Pick<CetakFilter, 'colMode' | 'showTw' | 'showOutcome' | 'showAnggaran'> =
  { colMode: 'both', showTw: true, showOutcome: true, showAnggaran: true };

export const KOLOM_BAWAAN_RENAKSI = ['indikator', 'tahunan', 'akhir', 'capaian'];

export function setelanRenaksiCetak(raw: unknown, tahunDokumen: number): SetelanRenaksiCetak {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const lv = (o.levels && typeof o.levels === 'object' ? o.levels : {}) as Record<string, unknown>;
  const levels = Object.fromEntries(ALL_LEVELS.map(l => [l, typeof lv[l] === 'boolean' ? lv[l] : DEFAULT_CETAK_FILTER.levels[l]])) as Record<RaLevel, boolean>;
  // Blok LKJIP lama menyimpan fokus sebagai SATU teks — dibaca sebagai daftar berisi satu.
  const daftar = (v: unknown): string[] =>
    (Array.isArray(v) ? v : [v]).filter((x): x is string => typeof x === 'string' && !!x.trim())
      .slice(0, 100).map(x => x.slice(0, 255));
  return {
    tahun:    angkaDalam(o.tahun, 2000, 2100, tahunDokumen),
    mode:     o.mode === 'flat' ? 'flat' : o.mode === 'gabung' ? 'gabung' : 'hirarki',
    levels,
    showRpjmd: o.showRpjmd !== false,
    fTujuan:  daftar(o.fTujuan),
    fSasaran: daftar(o.fSasaran),
    fProgram: daftar(o.fProgram),
    fKegiatan: daftar(o.fKegiatan),
    fSubKegiatan: daftar(o.fSubKegiatan),
  };
}

export function kolomRenaksi(): KolomSumber[] {
  return cetakHeader({ ...DEFAULT_CETAK_FILTER, ...FILTER_KOLOM }).flat.map(c => ({
    kunci: c.key,
    label: LABEL[c.key] ?? c.header,
    jenis: (c.money ? 'rp' : c.persen ? 'persen' : ANGKA.has(c.key) ? 'angka' : 'teks') as JenisKolomSumber,
    grup: c.money ? 'Anggaran' : GRUP_TARGET.has(c.key) ? 'Target (Data Entry)' : GRUP_REALISASI.has(c.key) ? 'Realisasi' : 'Identitas',
  }));
}

export interface PilihanFokus { tujuan: string[]; sasaran: string[]; program: string[]; kegiatan: string[]; subKegiatan: string[] }

/** Rentang tahun yang diterima API Renaksi (`TahunSchema` di `rencana-aksi-schemas.ts`). */
export const TAHUN_RENAKSI_MIN = 2026;
export const TAHUN_RENAKSI_MAKS = 2045;
export const tahunRenaksiSah = (t: number) => Number.isInteger(t) && t >= TAHUN_RENAKSI_MIN && t <= TAHUN_RENAKSI_MAKS;
/** Satu kalimat untuk layar: sebab + rentang + jalan keluarnya. */
export const PESAN_TAHUN_RENAKSI = (tahun: number) =>
  `Renaksi belum punya data untuk tahun ${tahun} — tahun yang didukung ${TAHUN_RENAKSI_MIN} sampai ${TAHUN_RENAKSI_MAKS}.`
  + ` Ubah isian Tahun di sini, atau buka dokumen LKJIP bertahun ${TAHUN_RENAKSI_MIN}–${TAHUN_RENAKSI_MAKS}.`;

/**
 * Tampilan "program digabung": pohon Renaksi menaruh kegiatan tepat di bawah indikator program yang
 * dijabarkannya, jadi baris indikator SATU program terselang-seling dengan kegiatannya dan namanya
 * tampil berulang (dilaporkan 2026-12-14: dua baris program sama, hanya kegiatannya beda). Di sini
 * baris indikator program dikumpulkan di atas kegiatannya, sehingga kolom gabungan Program/Kegiatan
 * bisa menutup semua indikator program itu dalam satu sel seperti bentuk LKJIP biasa.
 */
export function rapatkanProgram(hier: HierarchyRow[]): HierarchyRow[] {
  const keluar: HierarchyRow[] = [];
  let i = 0;
  while (i < hier.length) {
    const program = hier[i].source.program;
    let j = i + 1;
    while (j < hier.length && hier[j].source.program === program) j++;
    const potong = hier.slice(i, j);
    keluar.push(...potong.filter(h => h.source.level === 'program'), ...potong.filter(h => h.source.level !== 'program'));
    i = j;
  }
  return keluar.map((h, n) => ({ ...h, no: n + 1 }));
}

export async function tarikRenaksiCetak(s: SetelanRenaksiCetak, ambil: AmbilJson): Promise<HasilTarik & { fokus: PilihanFokus }> {
  const jawaban = await Promise.all(ALL_LEVELS.map(l => ambil(`/api/rencana-aksi?tahun=${s.tahun}&level=${l}`)));
  const gagal = jawaban.find(d => !d.ok);
  // 400 di sini selalu berarti tahun di luar `TahunSchema` — Level selalu salah satu ALL_LEVELS.
  // "Query tidak valid" menyuruh orang mencari kesalahan di datanya, padahal yang salah tahunnya.
  if (gagal && !gagal.ok && gagal.status === 400) throw new GagalTarik(PESAN_TAHUN_RENAKSI(s.tahun));
  if (gagal && !gagal.ok) throw new GagalTarik(pesanDitolak('Rencana Aksi', gagal.status, gagal.message));
  const semua = jawaban.flatMap(d => ((d as { data?: RaRow[] }).data ?? []));

  const filter: CetakFilter = {
    ...DEFAULT_CETAK_FILTER, ...FILTER_KOLOM,
    // Cetak Renaksi hanya kenal pohon/daftar — "gabung" adalah pohon yang dirapikan sesudahnya.
    mode: s.mode === 'flat' ? 'flat' : 'hirarki', levels: s.levels, showRpjmd: s.showRpjmd,
    fTujuan: s.fTujuan, fSasaran: s.fSasaran, fProgram: s.fProgram,
    fKegiatan: s.fKegiatan, fSubKegiatan: s.fSubKegiatan,
  };
  const hierPohon = buildCetakRows(semua, filter);
  const hier = s.mode === 'gabung' ? rapatkanProgram(hierPohon) : hierPohon;
  const rollup = cetakRollupBase(semua, filter);
  // Katalog kolom LKJIP sengaja tetap memuat SEMUA tingkat: kunci kolom yang pernah dipilih orang
  // tidak boleh lenyap saat LEVEL dimatikan (sel tingkat tersembunyi memang sudah kosong).
  const spekKolom = cetakHeader({ ...DEFAULT_CETAK_FILTER, ...FILTER_KOLOM }).flat;

  const yatim = hier.filter(h => h.isOrphan).length;
  const capaianKosong = hier.filter(h => h.source.jenis === 'Progres Negatif'
    && spekKolom.find(c => c.key === 'capaian')?.value(h, rollup) == null).length;
  const catatan = [
    yatim > 0 ? `${yatim} baris tidak terhubung ke induknya (nama induknya diubah) — tidak ikut rollup anggaran. Perbaiki di Data Entry Renaksi.` : null,
    capaianKosong > 0 ? `${capaianKosong} indikator Progres Negatif belum diisi realisasinya — Capaian-nya ditulis "—".` : null,
  ].filter((c): c is string => c !== null);

  // Program yang dicakup tiap baris pohon — dipakai sumber kedua mode "nama program": baris
  // Tujuan/Sasaran tidak menyimpan nama program sendiri, jadi tanpa ini semua nilainya "—".
  const programDi = (r: RaRow): string[] => {
    const progs = rollup.filter(x => x.level === 'program');
    if (r.level === 'program') return [r.program];
    if (r.level === 'sasaran') return [...new Set(progs.filter(p => p.sasaran === r.program).map(p => p.program))];
    if (r.level === 'tujuan') {
      const sas = new Set(rollup.filter(x => x.level === 'sasaran' && x.tujuan === r.program).map(x => x.program));
      return [...new Set(progs.filter(p => sas.has(p.sasaran ?? '')).map(p => p.program))];
    }
    return [];
  };

  const dipilih = ALL_LEVELS.filter(l => s.levels[l]);
  const bentuk = s.mode === 'flat' ? 'daftar' : s.mode === 'gabung' ? 'pohon, program digabung' : 'pohon';
  const levelTampil = `${bentuk} ${dipilih.length === ALL_LEVELS.length
    ? 'semua level' : dipilih.map(l => LABEL_LEVEL[l]).join(', ')}`;
  const fokus = [...s.fSubKegiatan, ...s.fKegiatan, ...s.fProgram, ...s.fSasaran, ...s.fTujuan].join(', ');
  const nama = (lvl: RaLevel) => [...new Set(semua.filter(r => r.level === lvl).map(r => r.program))].sort((a, b) => a.localeCompare(b));
  const namaIsi = (lvl: RaLevel, ambil: (r: RaRow) => string | null | undefined) =>
    [...new Set(semua.filter(r => r.level === lvl).map(ambil).filter((v): v is string => !!v))].sort((a, b) => a.localeCompare(b));
  return {
    kolom: kolomRenaksi(),
    baris: hier.map(h => ({
      kunci: `ra:${h.source.id}`,
      label: h.source.indikator,
      indent: s.mode === 'flat' ? 0 : KEDALAMAN[h.source.level],
      programCocok: programDi(h.source),
      cocokPath: h.source.level === 'program' ? [h.source.program]
        : h.source.level === 'kegiatan' ? [h.source.program, h.source.kegiatan ?? '']
        : h.source.level === 'sub-kegiatan' ? [h.source.program, h.source.kegiatan ?? '', h.source.sub_kegiatan ?? '']
        : undefined,
      sel: Object.fromEntries(spekKolom.map(c => {
        const v = c.value(h, rollup);
        return [c.key, c.realisasi && v == null ? KOSONG : v];
      })),
    })),
    catatan,
    ringkas: `Renaksi · Cetak ${s.tahun} · ${levelTampil}${fokus ? ` · fokus "${fokus}"` : ''}`,
    fokus: {
      tujuan: nama('tujuan'), sasaran: nama('sasaran'), program: nama('program'),
      kegiatan: namaIsi('kegiatan', r => r.kegiatan), subKegiatan: namaIsi('sub-kegiatan', r => r.sub_kegiatan),
    },
  };
}

const ROMAWI_TW = ['I', 'II', 'III', 'IV'];

/** Resep "Salin ke LKJIP" dari Cetak Renaksi: kolom, judul, dan kepala TW persis seperti filter layarnya. */
export function salinanRenaksiCetak(tahun: number, f: CetakFilter): SalinanModul {
  const h = cetakHeader(f);
  const kelompok: KelompokSalinan[] = [];
  let i = h.lead.length;
  for (const q of h.twQuarters) {
    if (!q.sub.length) continue;
    kelompok.push({ judul: `TW ${ROMAWI_TW[q.q - 1]}`, dari: i, sampai: i + q.sub.length - 1 });
    i += q.sub.length;
  }
  return {
    v: 1, sumber: 'renaksi-cetak',
    setelan: { tahun, mode: f.mode, levels: f.levels, showRpjmd: f.showRpjmd !== false,
      fTujuan: f.fTujuan, fSasaran: f.fSasaran, fProgram: f.fProgram, fKegiatan: f.fKegiatan, fSubKegiatan: f.fSubKegiatan },
    kolom: h.flat.map(c => c.key), judulKolom: h.flat.map(c => c.header),
    ...(kelompok.length ? { kelompok } : {}),
    judul: `Rencana Aksi dan Capaian Kinerja Tahun ${tahun}`,
  };
}
