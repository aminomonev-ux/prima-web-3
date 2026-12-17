// lib/lkjip/sumber/renaksi-cetak.ts — sumber "Renaksi · Cetak" (tabel menu Cetak Rencana Aksi).
//
// Baris & kolom memakai `buildCetakRows` + `cetakHeader` yang sama dengan layar, PDF, dan Excel
// Cetak Renaksi. Sakelar Target / Realisasi / Keduanya di menu Cetak berubah wujud jadi
// pengelompokan pilihan "Isi dari…" — semua kolom ditawarkan, orangnya yang memilih.

import type { HierarchyRow, RaLevel, RaRow } from '@/app/(dashboard)/rencana-aksi/_lib/types';
import {
  ALL_LEVELS, DEFAULT_CETAK_FILTER, buildCetakRows, cetakHeader, cetakRollupBase, type CetakFilter,
} from '@/app/(dashboard)/rencana-aksi/_lib/cetak-filter';
import { KOSONG, type BarisSumber, type HasilTarik, type JenisKolomSumber, type KolomSumber } from '../tautan';
import { BATAS_FILTER_BARIS, GagalTarik, pesanDitolak, angkaDalam, type AmbilJson } from './umum';
import type { KelompokSalinan, SalinanModul } from '../salinan-modul';

export type ModeRenaksi = 'hirarki' | 'flat' | 'gabung' | 'dua-lajur';

/** Pilihan Tampilan di modal. `gabung` = pohon dengan baris indikator satu program dirapatkan. */
export const LABEL_MODE_RENAKSI: Record<ModeRenaksi, string> = {
  hirarki: 'Pohon (bertingkat)',
  flat:    'Daftar per level',
  gabung:  'Pohon, indikator program digabung',
  'dua-lajur': 'Dua lajur induk–anak (Tabel 21)',
};

export type LevelKiriDuaLajur = 'tujuan' | 'sasaran';
export type LevelKananDuaLajur = 'program' | 'kegiatan' | 'sub-kegiatan';

/** Mode dua lajur: baris kiri (induk) diulang sel-sel kirinya sampai Sub Kegiatan di kanan. */
export interface DuaLajurRenaksi {
  kiri: LevelKiriDuaLajur[];
  kanan: LevelKananDuaLajur[];
  /** Jumlah kolom kiri; sisanya kolom kanan (anak). */
  batasKolom: number;
  /** Induk tanpa anak tetap tampil dengan sel kanan "—". */
  tampilKosong: boolean;
}

export interface SetelanRenaksiCetak {
  tahun:    number;
  /** Tahun-tahun yang ditarik sekaligus (maks. 3); tahun utama selalu ikut. */
  tahunList: number[];
  multiTahun?: number;
  mode:     ModeRenaksi;
  levels:   Record<RaLevel, boolean>;
  duaLajur: DuaLajurRenaksi;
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

/** Tahun bawaan sumber Renaksi: tahun dokumen bila sah, kalau tidak dijepit ke rentang Renaksi. */
export function tahunRenaksiTerdekat(tahun: number): number {
  if (!Number.isFinite(tahun)) return TAHUN_RENAKSI_MIN;
  return Math.min(TAHUN_RENAKSI_MAKS, Math.max(TAHUN_RENAKSI_MIN, Math.floor(tahun)));
}

export function setelanRenaksiCetak(raw: unknown, tahunDokumen: number): SetelanRenaksiCetak {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const lv = (o.levels && typeof o.levels === 'object' ? o.levels : {}) as Record<string, unknown>;
  const levels = Object.fromEntries(ALL_LEVELS.map(l => [l, typeof lv[l] === 'boolean' ? lv[l] : DEFAULT_CETAK_FILTER.levels[l]])) as Record<RaLevel, boolean>;
  // Blok LKJIP lama menyimpan fokus sebagai SATU teks — dibaca sebagai daftar berisi satu.
  const daftar = (v: unknown): string[] =>
    (Array.isArray(v) ? v : [v]).filter((x): x is string => typeof x === 'string' && !!x.trim())
      .slice(0, BATAS_FILTER_BARIS).map(x => x.slice(0, 255));
  const tahun = angkaDalam(o.tahun, 2000, 2100, tahunRenaksiTerdekat(tahunDokumen));
  const mode: ModeRenaksi = o.mode === 'flat' ? 'flat' : o.mode === 'gabung' ? 'gabung' : o.mode === 'dua-lajur' ? 'dua-lajur' : 'hirarki';
  const multi = mode === 'dua-lajur' ? 0 : typeof o.multiTahun === 'number' && Number.isFinite(o.multiTahun)
    ? Math.min(3, Math.max(0, Math.floor(o.multiTahun))) : 0;
  const mentah = (Array.isArray(o.tahunList) ? o.tahunList : [])
    .map(Number).filter(y => Number.isInteger(y) && y >= 2000 && y <= 2100);
  let tahunList: number[];
  if (mode === 'dua-lajur' || o.multiTahun === 0) {
    tahunList = [tahun];
  } else if (multi >= 2) {
    tahunList = tahunListDari(tahun, multi);
    if (!tahunList.includes(tahun)) tahunList = [...new Set([tahun, ...tahunList])].slice(0, 3);
  } else if (mentah.includes(tahun)) {
    tahunList = [...new Set([tahun, ...mentah])].slice(0, 3);
  } else {
    tahunList = [tahun];
  }
  const dl = (o.duaLajur && typeof o.duaLajur === 'object' ? o.duaLajur : {}) as Record<string, unknown>;
  // Dokumen lama menyimpan `kiri` sebagai satu teks; dibaca sebagai daftar berisi satu.
  const kiriSah = new Set<LevelKiriDuaLajur>(['tujuan', 'sasaran']);
  const kiri = [...new Set((Array.isArray(dl.kiri) ? dl.kiri : [dl.kiri])
    .filter((x): x is LevelKiriDuaLajur => typeof x === 'string' && kiriSah.has(x as LevelKiriDuaLajur)))]
    .sort((a, b) => KEDALAMAN[a] - KEDALAMAN[b]);
  const kananSah = new Set<LevelKananDuaLajur>(['program', 'kegiatan', 'sub-kegiatan']);
  const kanan = [...new Set((Array.isArray(dl.kanan) ? dl.kanan : ['program', 'kegiatan', 'sub-kegiatan'])
    .filter((x): x is LevelKananDuaLajur => typeof x === 'string' && kananSah.has(x as LevelKananDuaLajur)))]
    .sort((a, b) => KEDALAMAN[a] - KEDALAMAN[b]);
  const batasKolom = typeof dl.batasKolom === 'number' && Number.isFinite(dl.batasKolom)
    ? Math.max(0, Math.min(12, Math.floor(dl.batasKolom))) : 4;
  return {
    tahun,
    tahunList,
    ...(multi >= 2 ? { multiTahun: multi } : {}),
    mode,
    levels,
    duaLajur: {
      kiri: kiri.length ? kiri : ['sasaran'],
      kanan: kanan.length ? kanan : ['program', 'kegiatan', 'sub-kegiatan'],
      batasKolom,
      tampilKosong: dl.tampilKosong !== false,
    },
    showRpjmd: o.showRpjmd !== false,
    fTujuan:  daftar(o.fTujuan),
    fSasaran: daftar(o.fSasaran),
    fProgram: daftar(o.fProgram),
    fKegiatan: daftar(o.fKegiatan),
    fSubKegiatan: daftar(o.fSubKegiatan),
  };
}

/** Jendela beberapa tahun untuk satu tabel (maks. 3) — selalu di dalam rentang Renaksi. */
function tahunListDari(tahun: number, jumlah: number): number[] {
  const n = Math.max(2, Math.min(3, Math.floor(jumlah)));
  const akhir = Math.min(TAHUN_RENAKSI_MAKS, Math.max(tahun, TAHUN_RENAKSI_MIN + n - 1));
  const awal = akhir - n + 1;
  return Array.from({ length: n }, (_, i) => awal + i);
}

const KOLOM_IDENTITAS = new Set(['no', 'outcome', 'tujuan', 'sasaran', 'program', 'kegiatan', 'sub_kegiatan', 'indikator', 'jenis', 'satuan']);

export function kolomRenaksi(setelan?: Record<string, unknown> | SetelanRenaksiCetak): KolomSumber[] {
  const dasar = cetakHeader({ ...DEFAULT_CETAK_FILTER, ...FILTER_KOLOM }).flat.map(c => ({
    kunci: c.key,
    label: LABEL[c.key] ?? c.header,
    jenis: (c.money ? 'rp' : c.persen ? 'persen' : ANGKA.has(c.key) ? 'angka' : 'teks') as JenisKolomSumber,
    grup: c.money ? 'Anggaran' : GRUP_TARGET.has(c.key) ? 'Target (Data Entry)' : GRUP_REALISASI.has(c.key) ? 'Realisasi' : 'Identitas',
  }));
  const s = (setelan ?? {}) as { tahunList?: unknown; multiTahun?: unknown; tahun?: unknown; mode?: unknown };
  if (s.mode === 'dua-lajur') return dasar;
  let daftar = Array.isArray(s.tahunList)
    ? s.tahunList.map(Number).filter(y => Number.isInteger(y) && y >= 2000 && y <= 2100).slice(0, 3) : [];
  if (s.multiTahun === 0) daftar = [];
  else if (typeof s.multiTahun === 'number' && s.multiTahun >= 2) {
    daftar = tahunListDari(typeof s.tahun === 'number' && Number.isFinite(s.tahun) ? s.tahun : TAHUN_RENAKSI_MIN, s.multiTahun);
  }
  if (daftar.length <= 1) return dasar;
  const hasil: KolomSumber[] = dasar.filter(k => KOLOM_IDENTITAS.has(k.kunci) && k.kunci !== 'no');
  daftar.forEach((tahun, idx) => {
    for (const k of dasar) {
      if (KOLOM_IDENTITAS.has(k.kunci)) continue;
      hasil.push({ kunci: `y${idx}:${k.kunci}`, label: `${k.label} (${tahun})`, jenis: k.jenis, grup: `Tahun ${tahun}` });
    }
  });
  return hasil;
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
  const dua = s.mode === 'dua-lajur';
  const tahunList = dua ? [s.tahun] : (s.tahunList?.length ? s.tahunList : [s.tahun]);
  const jawabanPerTahun = await Promise.all(tahunList.map(async tahun => {
    const jawaban = await Promise.all(ALL_LEVELS.map(l => ambil(`/api/rencana-aksi?tahun=${tahun}&level=${l}`)));
    const gagal = jawaban.find(d => !d.ok);
    // 400 di sini selalu berarti tahun di luar `TahunSchema` — Level selalu salah satu ALL_LEVELS.
    // "Query tidak valid" menyuruh orang mencari kesalahan di datanya, padahal yang salah tahunnya.
    if (gagal && !gagal.ok && gagal.status === 400) throw new GagalTarik(PESAN_TAHUN_RENAKSI(tahun));
    if (gagal && !gagal.ok) throw new GagalTarik(pesanDitolak('Rencana Aksi', gagal.status, gagal.message));
    return [tahun, jawaban.flatMap(d => ((d as { data?: RaRow[] }).data ?? []))] as const;
  }));
  const rowsTahun = new Map<number, RaRow[]>(jawabanPerTahun);
  const semua = rowsTahun.get(s.tahun) ?? rowsTahun.get(tahunList[0]) ?? [];
  const multiTahun = !dua && tahunList.length > 1;

  const semuaLevel = Object.fromEntries(ALL_LEVELS.map(l => [l, true])) as Record<RaLevel, boolean>;
  const filter: CetakFilter = {
    ...DEFAULT_CETAK_FILTER, ...FILTER_KOLOM,
    // Cetak Renaksi hanya kenal pohon/daftar — "gabung" adalah pohon yang dirapikan sesudahnya.
    mode: s.mode === 'flat' ? 'flat' : 'hirarki',
    // Dua lajur membaca seluruh pohon; baris kiri/kanan dipilih sesudah pohon disusun.
    levels: dua ? semuaLevel : s.levels, showRpjmd: s.showRpjmd,
    fTujuan: s.fTujuan, fSasaran: s.fSasaran, fProgram: s.fProgram,
    fKegiatan: s.fKegiatan, fSubKegiatan: s.fSubKegiatan,
  };
  const filterSemua: CetakFilter = { ...filter, fTujuan: [], fSasaran: [], fProgram: [], fKegiatan: [], fSubKegiatan: [] };
  const hierPohon = buildCetakRows(semua, filter);
  const hier = s.mode === 'gabung' ? rapatkanProgram(hierPohon) : hierPohon;
  const rollup = cetakRollupBase(semua, filter);
  // Katalog kolom LKJIP sengaja tetap memuat SEMUA tingkat: kunci kolom yang pernah dipilih orang
  // tidak boleh lenyap saat LEVEL dimatikan (sel tingkat tersembunyi memang sudah kosong).
  const spekKolom = cetakHeader({ ...DEFAULT_CETAK_FILTER, ...FILTER_KOLOM }).flat;
  const kunciLogis = (r: RaRow) => [r.level, r.program, r.sasaran ?? '', r.kegiatan ?? '', r.sub_kegiatan ?? '', r.indikator]
    .map(v => String(v ?? '').trim().replace(/\s+/g, ' ').toUpperCase()).join('|');
  // Tahun lain dicocokkan lewat identitas barisnya sendiri; angka dihitung dari seluruh baris tahun itu.
  const petaTahun = new Map<number, { peta: Map<string, ReturnType<typeof buildCetakRows>[number]>; rollup: RaRow[] }>();
  if (multiTahun) {
    for (const tahun of tahunList) {
      if (tahun === s.tahun) continue;
      const rowsY = rowsTahun.get(tahun) ?? [];
      const peta = new Map<string, ReturnType<typeof buildCetakRows>[number]>();
      for (const h of buildCetakRows(rowsY, filterSemua)) if (!peta.has(kunciLogis(h.source))) peta.set(kunciLogis(h.source), h);
      petaTahun.set(tahun, { peta, rollup: cetakRollupBase(rowsY, filterSemua) });
    }
  }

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

  const olehSasaran = new Map(rollup.filter(x => x.level === 'sasaran').map(x => [x.program, x]));
  const olehProgram = new Map(rollup.filter(x => x.level === 'program').map(x => [x.program, x]));
  const jejakDi = (r: RaRow): string[] => {
    if (r.level === 'tujuan') return [r.program];
    if (r.level === 'sasaran') return [r.tujuan ?? '', r.program].filter(Boolean);
    if (r.level === 'program') {
      const sas = r.sasaran ? olehSasaran.get(r.sasaran) : undefined;
      return [sas?.tujuan ?? '', r.sasaran ?? '', r.program].filter(Boolean);
    }
    const prog = olehProgram.get(r.program);
    const sasaran = prog?.sasaran ?? r.sasaran ?? '';
    const sas = sasaran ? olehSasaran.get(sasaran) : undefined;
    if (r.level === 'kegiatan') return [sas?.tujuan ?? '', sasaran, r.program, r.kegiatan ?? ''].filter(Boolean);
    if (r.level === 'sub-kegiatan') {
      return [sas?.tujuan ?? '', sasaran, r.program, r.kegiatan ?? '', r.sub_kegiatan ?? ''].filter(Boolean);
    }
    return [];
  };

  // Mode flat: baris dikelompokkan mengikuti pohon (Tujuan lalu sasarannya, baru Tujuan berikutnya)
  // supaya nomor bertingkat berurutan 1, 1.1, 2, 2.1 seperti §7.
  if (s.mode === 'flat') {
    const bandingJejak = (a: string[], b: string[]): number => {
      for (let i = 0; i < Math.min(a.length, b.length); i++) {
        if (a[i] !== b[i]) return a[i].localeCompare(b[i]);
      }
      return a.length - b.length;
    };
    const jalur = new Map(hier.map(h => [h, jejakDi(h.source)]));
    hier.sort((a, b) => bandingJejak(jalur.get(a) ?? [], jalur.get(b) ?? []));
  }

  const dipilih = ALL_LEVELS.filter(l => s.levels[l]);
  const bentuk = s.mode === 'flat' ? 'daftar' : s.mode === 'gabung' ? 'pohon, program digabung' : dua ? 'dua lajur' : 'pohon';
  const levelTampil = dua
    ? `${bentuk} ${s.duaLajur.kiri.map(l => LABEL_LEVEL[l]).join('/')}–${s.duaLajur.kanan.map(l => LABEL_LEVEL[l]).join('/')}`
    : `${bentuk} ${dipilih.length === ALL_LEVELS.length
      ? 'semua level' : dipilih.map(l => LABEL_LEVEL[l]).join(', ')}`;
  const fokus = [...s.fSubKegiatan, ...s.fKegiatan, ...s.fProgram, ...s.fSasaran, ...s.fTujuan].join(', ');
  const nama = (lvl: RaLevel) => [...new Set(semua.filter(r => r.level === lvl).map(r => r.program))].sort((a, b) => a.localeCompare(b));
  const namaIsi = (lvl: RaLevel, ambil: (r: RaRow) => string | null | undefined) =>
    [...new Set(semua.filter(r => r.level === lvl).map(ambil).filter((v): v is string => !!v))].sort((a, b) => a.localeCompare(b));
  const isiSel = (h: ReturnType<typeof buildCetakRows>[number], r: RaRow[], c: typeof spekKolom[number]) => {
    const v = c.value(h, r);
    return c.realisasi && v == null ? KOSONG : v;
  };
  const barisSatuTahun = (h: ReturnType<typeof buildCetakRows>[number], sel: Record<string, string | number | null>): BarisSumber => ({
    kunci: `ra:${h.source.id}`,
    label: h.source.indikator,
    indent: s.mode === 'flat' ? 0 : KEDALAMAN[h.source.level],
    jejak: jejakDi(h.source),
    programCocok: programDi(h.source),
    cocokPath: h.source.level === 'program' ? [h.source.program]
      : h.source.level === 'kegiatan' ? [h.source.program, h.source.kegiatan ?? '']
      : h.source.level === 'sub-kegiatan' ? [h.source.program, h.source.kegiatan ?? '', h.source.sub_kegiatan ?? '']
      : undefined,
    sel,
  });
  const selDasarDi = (h: ReturnType<typeof buildCetakRows>[number]) =>
    Object.fromEntries(spekKolom.map(c => [c.key, isiSel(h, rollup, c)]));
  const susunDuaLajur = (): BarisSumber[] => {
    const kiri = new Set<string>(s.duaLajur.kiri);
    const kanan = new Set<string>(s.duaLajur.kanan);
    const baris: BarisSumber[] = [];
    let induk: BarisSumber | null = null;
    let kedalamanInduk = -1;
    for (const h of hier) {
      const level = h.source.level;
      const dalam = KEDALAMAN[level];
      if (kiri.has(level)) {
        induk = { ...barisSatuTahun(h, selDasarDi(h)), anak: [] };
        kedalamanInduk = dalam;
        baris.push(induk);
      } else if (dalam <= kedalamanInduk) {
        induk = null;
      } else if (induk && kanan.has(level)) {
        induk.anak!.push(barisSatuTahun(h, selDasarDi(h)));
      }
    }
    return baris;
  };
  return {
    kolom: kolomRenaksi(s),
    baris: dua ? susunDuaLajur() : hier.map(h => {
      const selDasar = selDasarDi(h);
      if (!multiTahun) return barisSatuTahun(h, selDasar);
      const sel: Record<string, string | number | null> = {};
      for (const c of spekKolom) if (KOLOM_IDENTITAS.has(c.key)) sel[c.key] = selDasar[c.key];
      tahunList.forEach((tahun, idx) => {
        const lain = tahun === s.tahun ? { h, rollup } : (() => {
          const d = petaTahun.get(tahun);
          const hY = d?.peta.get(kunciLogis(h.source));
          return hY && d ? { h: hY, rollup: d.rollup } : null;
        })();
        for (const c of spekKolom) {
          if (KOLOM_IDENTITAS.has(c.key)) continue;
          const v = lain ? isiSel(lain.h, lain.rollup, c) : null;
          sel[`y${idx}:${c.key}`] = c.realisasi && v == null ? KOSONG : v;
        }
      });
      return barisSatuTahun(h, sel);
    }),
    catatan,
    ringkas: `Renaksi · Cetak ${s.tahun}${multiTahun ? ` (tahun ${tahunList.join(', ')})` : ''} · ${levelTampil}${fokus ? ` · fokus "${fokus}"` : ''}`,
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
