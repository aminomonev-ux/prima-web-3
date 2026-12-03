// ═══ PRIMA — Dashboard data layer (agregasi lintas-modul, READ-ONLY) ════════
// getDashboardSummary() meng-agregasi ringkasan 5 modul dalam satu round-trip.
// Reuse data-layer existing tiap modul (jangan re-query mentah yang sudah ada
// fungsinya). Audiens = role verif/admin → angka agregat penuh (lihat CONCEPT).

import { KARTU_DASHBOARD, isKartuDashboard, type KartuDashboard, type PetaKartu } from '@/lib/dashboard/kartu';
import { sql } from '@/lib/data/db';
import { getKinerjaKpi, getLaporanSemua, versiAktifKinerja } from './kinerja';
import { labelVersi } from '@/lib/kinerja/versi';
import { listRencanaAksi } from './rencana-aksi';
import type { RaRow } from './rencana-aksi';
import type { RaLevel } from './rencana-aksi-schemas';
import { getDpaLatestDate, getDpaByDate } from '@/lib/blud/data';
import { totalDpaBlud } from '@/lib/blud/audit-pj';
import { ringkasSerapan } from '@/lib/blud/serapan-ringkas';
import { itemUsulanTahun } from './usulan';
// Rumus capaian Renaksi dipinjam dari modulnya, BUKAN disalin: `capaianTahunan`
// membalik Progres Negatif dan membaca realisasi bulanan — dua hal yang dulu
// diabaikan /dashboard sehingga angkanya berbeda dari layar modul (L88).
import { AMBANG_CAPAIAN, capaianTahunan } from '@/app/(dashboard)/rencana-aksi/_lib/types';

export interface UsulanSummary {
  total: number;
  disetujui: number;
  ditolak: number;
  proses: number;
  menunggu_admin: number;
  nilai_disetujui: number;
  nilai_aktif: number;
  chartBidang: { sub_bidang: string; cnt: number; nominal: number }[];
}

export interface EanggaranVersi {
  tipe: 'MURNI' | 'PERUBAHAN';
  seq: number;
}

export interface EanggaranSummary {
  total_pagu: number;
  total_real_keuangan: number;
  pct_serapan: number;
  total_ssk_rows: number;
  total_rekening: number;
  pagu_per_sumber: { sumber: string; pagu: number; versi: EanggaranVersi | null; dinolkan: boolean }[];
  /** Versi SSK yang jadi acuan pagu — sumber boleh berbeda versi, jadi disebut apa adanya. */
  versi_label: string;
  /** Sumber yang versi acuannya habis dinol-kan: pagu 0 itu disengaja, bukan data hilang. */
  sumber_dinolkan: string[];
}

export interface BludSummary {
  versi_tanggal: string | null;
  total_pagu: number;
  total_baris: number;
  leaf_baris: number;
  /**
   * Sisi realisasi. `null` = orang ini tidak berhak membuka menu Realisasi, atau
   * sakelar `app_status_blud_realisasi` sedang mati — bukan "kebetulan nol".
   * Konsep: docs/konsep/blud/CONCEPT-blud-beranda-serapan.md §10
   */
  serapan: {
    /** Versi pagu ACUAN realisasi — bisa berbeda dari `versi_tanggal` (itu DPA). */
    pagu_versi: string | null;
    pagu_sumber: 'PERGESERAN' | 'DPA' | 'KOSONG';
    pagu: number;
    terserap: number;
    pct_serapan: number;
    menembus: number;
    mepet: number;
  } | null;
}

export interface RenaksiLevelStat { level: RaLevel; count: number; target_terisi: number }
export interface RenaksiSummary {
  total_indikator: number;
  per_level: RenaksiLevelStat[];
}

export interface RealisasiLevelStat { level: RaLevel; pct: number }
export interface RealisasiKinerjaSummary {
  /** null = belum ada indikator yang bisa dinilai (bukan 0%). */
  pct_capaian_total: number | null;
  on_track: number;
  lagging: number;
  /** Bertarget tapi realisasinya belum diisi — tidak dinilai, tapi disebut. */
  belum_diisi: number;
  per_level: RealisasiLevelStat[];
}

/** `null` = kartu tertutup untuk orang ini (Pusat Kendali §13.2 keputusan #7) — angkanya tidak dihitung sama sekali. */
export interface DashboardSummary {
  usulan: UsulanSummary | null;
  eanggaran: EanggaranSummary | null;
  blud: BludSummary | null;
  renaksi: RenaksiSummary | null;
  realisasiKinerja: RealisasiKinerjaSummary | null;
}

const RA_LEVELS: RaLevel[] = ['tujuan', 'sasaran', 'program', 'kegiatan', 'sub-kegiatan'];

/** Baris DPA tanpa anak — definisi "rincian" yang dipakai pohonnya, bukan heuristik vol/harga. */
function daunDpa<T extends { row_id: string; parent_id: string | null }>(rows: readonly T[]): T[] {
  const induk = new Set(rows.map(r => r.parent_id).filter((p): p is string => Boolean(p)));
  return rows.filter(r => !induk.has(r.row_id));
}

/**
 * Capaian per indikator. Tanpa target tidak ada pembagi, jadi TIDAK dihitung —
 * dulu baris begini masuk sebagai 0% dan menenggelamkan capaian sebenarnya.
 */
function capaianIndikator(r: RaRow): number | null {
  if (r.target_tahunan <= 0) return null;
  return capaianTahunan(r);
}

/**
 * Rata-rata persen indikator, BUKAN Σrealisasi/Σtarget: target antar-level dan
 * antar-satuan tidak sebangun (satu indikator rupiah, sebelahnya persen), jadi
 * menjumlahkannya menghasilkan persen yang tidak mengukur apa pun. Ambang
 * "tercapai" ikut modul Renaksi (100), bukan 90 yang cuma hidup di sini.
 */
export function ringkasCapaian(rows: readonly RaRow[]): { dinilai: number; pct: number | null; tercapai: number; belum: number; belumDiisi: number } {
  let jumlah = 0, dinilai = 0, tercapai = 0, belumDiisi = 0;
  for (const r of rows) {
    const c = capaianIndikator(r);
    // Sejak 2026-11-17 realisasi kosong = capaian null (dulu 0% → ikut "belum tercapai"); tetap disebut jumlahnya.
    if (c == null) { if (r.target_tahunan > 0) belumDiisi++; continue; }
    jumlah += c;
    dinilai++;
    if (c >= AMBANG_CAPAIAN.tercapai) tercapai++;
  }
  return {
    dinilai,
    pct: dinilai > 0 ? Math.round((jumlah / dinilai) * 100) / 100 : null,
    tercapai,
    belum: dinilai - tercapai,
    belumDiisi,
  };
}

// B5: widget & detail Usulan ikut pemilih tahun, seperti keempat modul lainnya.
async function getUsulanSummary(tahun: string): Promise<UsulanSummary> {
  const [kpiRows, bidangRows] = await Promise.all([
    sql`
      SELECT
        COUNT(*)                                                                                       AS total,
        COUNT(CASE WHEN status = 'DISETUJUI' THEN 1 END)                                               AS disetujui,
        COUNT(CASE WHEN status IN ('DITOLAK','DITOLAK_ADMIN') THEN 1 END)                              AS ditolak,
        COUNT(CASE WHEN status IN ('DITELAAH','DIPROSES') THEN 1 END)                                  AS proses,
        COUNT(CASE WHEN status = 'DIAJUKAN' THEN 1 END)                                                AS menunggu_admin,
        COALESCE(SUM(CASE WHEN status = 'DISETUJUI' THEN nominal_disetujui ELSE 0 END), 0)             AS nilai_disetujui,
        COALESCE(SUM(CASE WHEN status NOT IN ('DITOLAK','DITOLAK_ADMIN','DITOLAK_BIDANG','DRAFT') THEN harga_est*qty ELSE 0 END), 0) AS nilai_aktif
      FROM usulan_items WHERE ${itemUsulanTahun(tahun)}`,
    sql`
      SELECT sub_bidang,
        COUNT(CASE WHEN status NOT IN ('DRAFT','DIAJUKAN_REVIEW','REVISI_BIDANG','DITOLAK_BIDANG') THEN 1 END) AS cnt,
        COALESCE(SUM(CASE WHEN status = 'DISETUJUI' THEN nominal_disetujui ELSE 0 END), 0)             AS nominal
      FROM usulan_items WHERE ${itemUsulanTahun(tahun)}
      GROUP BY sub_bidang ORDER BY cnt DESC LIMIT 8`,
  ]);
  const k = (kpiRows[0] ?? {}) as Record<string, unknown>;
  return {
    total:           Number(k.total ?? 0),
    disetujui:       Number(k.disetujui ?? 0),
    ditolak:         Number(k.ditolak ?? 0),
    proses:          Number(k.proses ?? 0),
    menunggu_admin:  Number(k.menunggu_admin ?? 0),
    nilai_disetujui: Number(k.nilai_disetujui ?? 0),
    nilai_aktif:     Number(k.nilai_aktif ?? 0),
    chartBidang: (bidangRows as Record<string, unknown>[]).map(r => ({
      sub_bidang: String(r.sub_bidang ?? ''),
      cnt:        Number(r.cnt ?? 0),
      nominal:    Number(r.nominal ?? 0),
    })),
  };
}

/**
 * Label versi satu set sumber. Aturan versinya tetap milik `versiAktifKinerja` (L88);
 * yang dikerjakan di sini cuma menerjemahkan hasilnya jadi kalimat, supaya kartu
 * dan tabel menyebut versi yang sedang diukur — bukan cuma angkanya.
 */
function ringkasVersiEanggaran(versi: readonly (EanggaranVersi | null)[]): string {
  const label = [...new Set(
    versi.filter((v): v is EanggaranVersi => v !== null).map(v => labelVersi(v.tipe, v.seq)),
  )].sort();
  if (label.length === 0) return 'Belum ada SSK';
  if (label.length === 1) return label[0];
  return `Campuran ${label.join(' / ')}`;
}

async function getEanggaranSummary(tahun: string): Promise<EanggaranSummary> {
  const [kpi, versi] = await Promise.all([getKinerjaKpi(tahun), versiAktifKinerja(tahun)]);
  const pagu_per_sumber = Object.entries(kpi.pagu_per_sumber).map(([sumber, pagu]) => {
    const v = versi.get(sumber);
    return {
      sumber,
      pagu: Number(pagu ?? 0),
      versi: v ? { tipe: v.tipe, seq: v.seq } : null,
      dinolkan: v?.dinolkan ?? false,
    };
  });
  return {
    total_pagu:          kpi.total_pagu,
    total_real_keuangan: kpi.total_real_keuangan,
    pct_serapan:         kpi.pct_serapan,
    total_ssk_rows:      kpi.total_ssk_rows,
    total_rekening:      kpi.total_rekening,
    pagu_per_sumber,
    versi_label:      ringkasVersiEanggaran(pagu_per_sumber.map(p => p.versi)),
    sumber_dinolkan:  kpi.sumber_dinolkan,
  };
}

/**
 * Ringkasan BLUD untuk `/dashboard`.
 *
 * `tahun` WAJIB. Sebelumnya fungsi ini satu-satunya ringkasan modul yang tidak
 * menerimanya — ia memakai `getDpaLatest()`, yaitu DPA dengan tanggal terbaru
 * TAHUN APA PUN, sehingga pemilih tahun di layar sama sekali tidak berpengaruh
 * pada widget BLUD. Serapan selalu milik satu tahun tertentu, jadi tahunnya harus
 * diputuskan, bukan disimpulkan dari versi DPA yang kebetulan paling baru.
 *
 * `total_pagu` di sini tetap pagu DPA — sekarang lewat `totalDpaBlud`, definisi yang
 * sama dengan Beranda BLUD. Kartu itu memang bicara soal dokumen DPA. Pagu ACUAN
 * realisasi ikut di `serapan.pagu`, lengkap
 * dengan versinya, karena keduanya menjawab pertanyaan yang berbeda dan
 * mencampurnya persis cara dua kartu bersebelahan saling membantah (§2).
 */
async function getBludSummary(tahun: number, bolehSerapan: boolean): Promise<BludSummary> {
  const versi_tanggal = await getDpaLatestDate(tahun);
  const serapan = bolehSerapan ? await ringkasSerapan(tahun) : null;
  const sisiSerapan: BludSummary['serapan'] = serapan && {
    pagu_versi:  serapan.versi,
    pagu_sumber: serapan.sumber,
    pagu:        serapan.pagu,
    terserap:    serapan.terserap,
    pct_serapan: serapan.pct,
    menembus:    serapan.menembus,
    mepet:       serapan.mepet,
  };
  if (!versi_tanggal) {
    return { versi_tanggal: null, total_pagu: 0, total_baris: 0, leaf_baris: 0, serapan: sisiSerapan };
  }
  const rows = await getDpaByDate(tahun, versi_tanggal);
  // Total pagu lewat definisi bersama BLUD (`totalDpaBlud`): GRANDMASTER → root →
  // 'BELANJA DAERAH'. Dulu di sini hanya lookup 'BELANJA DAERAH', jadi DPA dengan
  // root bernama lain terbaca Rp 0 padahal Beranda BLUD menampilkan angkanya (L69).
  const total_pagu = totalDpaBlud(rows);
  const leaf_baris = daunDpa(rows).length;
  return {
    versi_tanggal,
    total_pagu: Number(total_pagu) || 0,
    total_baris: rows.length,
    leaf_baris,
    serapan: sisiSerapan,
  };
}

async function getRenaksiAndRealisasi(tahun: number): Promise<{ renaksi: RenaksiSummary; realisasiKinerja: RealisasiKinerjaSummary }> {
  const perLevelRows = await Promise.all(RA_LEVELS.map(lvl => listRencanaAksi(tahun, lvl)));

  const renaksiPerLevel: RenaksiLevelStat[] = [];
  const realisasiPerLevel: RealisasiLevelStat[] = [];
  let totalIndikator = 0;

  RA_LEVELS.forEach((level, i) => {
    const rows = perLevelRows[i];
    totalIndikator += rows.length;
    renaksiPerLevel.push({
      level,
      count: rows.length,
      target_terisi: rows.filter(r => r.target_tahunan > 0).length,
    });
    realisasiPerLevel.push({ level, pct: ringkasCapaian(rows).pct ?? 0 });
  });

  const semua = ringkasCapaian(perLevelRows.flat());
  return {
    renaksi: { total_indikator: totalIndikator, per_level: renaksiPerLevel },
    realisasiKinerja: {
      pct_capaian_total: semua.pct,
      on_track: semua.tercapai,
      lagging: semua.belum,
      belum_diisi: semua.belumDiisi,
      per_level: realisasiPerLevel,
    },
  };
}

/**
 * `kartu` WAJIB: tanpa peta kartu orangnya, ringkasan tidak boleh dihitung (menghitung lalu menyembunyikan tetap
 * mengirim angkanya ke peramban — pola `bolehSerapanBlud`). Bahannya dari `opsiRingkasanDashboard`.
 */
export async function getDashboardSummary(
  tahun: string,
  opsi: { kartu: PetaKartu; bolehSerapanBlud: boolean },
): Promise<DashboardSummary> {
  const { kartu } = opsi;
  const perluRa = kartu.renaksi || kartu['realisasi-kinerja'];
  const [usulan, eanggaran, blud, ra] = await Promise.all([
    kartu.usulan ? getUsulanSummary(tahun) : null,
    kartu.eanggaran ? getEanggaranSummary(tahun) : null,
    kartu.blud ? getBludSummary(Number(tahun), opsi.bolehSerapanBlud) : null,
    perluRa ? getRenaksiAndRealisasi(Number(tahun)) : null,
  ]);
  return {
    usulan, eanggaran, blud,
    renaksi: kartu.renaksi ? ra?.renaksi ?? null : null,
    realisasiKinerja: kartu['realisasi-kinerja'] ? ra?.realisasiKinerja ?? null : null,
  };
}

// ═══ DETAIL per-modul (drill-down DI DALAM app Dashboard — bukan navigasi ke modul) ═══
// Tetap READ-ONLY & dijaga isDashboardRole yang sama. Tabel = rekap agregat per kategori.

/** = KARTU_DASHBOARD (`lib/dashboard/kartu.ts`) — satu daftar untuk halaman rincian DAN izin kartu. */
export const DASH_MODULES = KARTU_DASHBOARD;
export type DashModule = KartuDashboard;
export function isDashModule(v: string | null | undefined): v is DashModule {
  return isKartuDashboard(v);
}

export interface PieDatum { name: string; value: number }

export interface UsulanDetail {
  kpi: { total: number; disetujui: number; ditolak: number; proses: number; menunggu_admin: number; nilai_aktif: number; nilai_disetujui: number };
  statusPie: PieDatum[];
  table: { sub_bidang: string; total: number; disetujui: number; ditolak: number; proses: number; nominal: number }[];
}
export interface EanggaranDetail {
  kpi: { total_pagu: number; total_real_keuangan: number; pct_serapan: number; total_ssk_rows: number; total_rekening: number };
  sumberPie: PieDatum[];
  table: { sumber: string; pagu: number; realisasi: number; pct: number; versi: EanggaranVersi | null; dinolkan: boolean; yatim: number }[];
  versi_label: string;
  /** Realisasi yang tidak dijumlah karena item SSK-nya sudah lenyap dari versi acuan. */
  yatim_nominal: number;
}
export interface BludDetail {
  kpi: { versi_tanggal: string | null; total_pagu: number; leaf_baris: number; total_baris: number };
  kelompokPie: PieDatum[];
  table: { kode: string; uraian: string; jumlah: number; count: number }[];
}
export interface RenaksiDetail {
  kpi: { total_indikator: number; target_terisi: number };
  table: { level: RaLevel; count: number; target_terisi: number }[];
}
export interface RealisasiKinerjaDetail {
  kpi: { pct_capaian_total: number | null; on_track: number; lagging: number; belum_diisi: number };
  pie: PieDatum[];
  table: { level: RaLevel; total: number; dinilai: number; belum_diisi: number; pct: number | null }[];
}

export type ModuleDetailData =
  | { modul: 'usulan';            data: UsulanDetail }
  | { modul: 'eanggaran';         data: EanggaranDetail }
  | { modul: 'blud';              data: BludDetail }
  | { modul: 'renaksi';           data: RenaksiDetail }
  | { modul: 'realisasi-kinerja'; data: RealisasiKinerjaDetail };

async function getUsulanDetail(tahun: string): Promise<UsulanDetail> {
  const [kpiRows, bidangRows] = await Promise.all([
    sql`
      SELECT
        COUNT(*)                                                                                       AS total,
        COUNT(CASE WHEN status = 'DISETUJUI' THEN 1 END)                                               AS disetujui,
        COUNT(CASE WHEN status IN ('DITOLAK','DITOLAK_ADMIN') THEN 1 END)                              AS ditolak,
        COUNT(CASE WHEN status IN ('DITELAAH','DIPROSES') THEN 1 END)                                  AS proses,
        COUNT(CASE WHEN status = 'DIAJUKAN' THEN 1 END)                                                AS menunggu_admin,
        COALESCE(SUM(CASE WHEN status = 'DISETUJUI' THEN nominal_disetujui ELSE 0 END), 0)             AS nilai_disetujui,
        COALESCE(SUM(CASE WHEN status NOT IN ('DITOLAK','DITOLAK_ADMIN','DITOLAK_BIDANG','DRAFT') THEN harga_est*qty ELSE 0 END), 0) AS nilai_aktif
      FROM usulan_items WHERE ${itemUsulanTahun(tahun)}`,
    sql`
      SELECT sub_bidang,
        COUNT(*)                                                                          AS total,
        COUNT(CASE WHEN status = 'DISETUJUI' THEN 1 END)                                  AS disetujui,
        COUNT(CASE WHEN status IN ('DITOLAK','DITOLAK_ADMIN') THEN 1 END)                 AS ditolak,
        COUNT(CASE WHEN status IN ('DITELAAH','DIPROSES') THEN 1 END)                     AS proses,
        COALESCE(SUM(CASE WHEN status = 'DISETUJUI' THEN nominal_disetujui ELSE 0 END),0) AS nominal
      FROM usulan_items WHERE ${itemUsulanTahun(tahun)} GROUP BY sub_bidang ORDER BY total DESC`,
  ]);
  const k = (kpiRows[0] ?? {}) as Record<string, unknown>;
  const kpi = {
    total: Number(k.total ?? 0), disetujui: Number(k.disetujui ?? 0), ditolak: Number(k.ditolak ?? 0),
    proses: Number(k.proses ?? 0), menunggu_admin: Number(k.menunggu_admin ?? 0),
    nilai_disetujui: Number(k.nilai_disetujui ?? 0), nilai_aktif: Number(k.nilai_aktif ?? 0),
  };
  const statusPie: PieDatum[] = [
    { name: 'Disetujui', value: kpi.disetujui },
    { name: 'Proses',    value: kpi.proses },
    { name: 'Menunggu',  value: kpi.menunggu_admin },
    { name: 'Ditolak',   value: kpi.ditolak },
  ].filter(d => d.value > 0);
  const table = (bidangRows as Record<string, unknown>[]).map(r => ({
    sub_bidang: String(r.sub_bidang ?? ''), total: Number(r.total ?? 0), disetujui: Number(r.disetujui ?? 0),
    ditolak: Number(r.ditolak ?? 0), proses: Number(r.proses ?? 0), nominal: Number(r.nominal ?? 0),
  }));
  return { kpi, statusPie, table };
}

async function getEanggaranDetail(tahun: string): Promise<EanggaranDetail> {
  // Realisasi WAJIB lewat `getLaporanSemua`, bukan SUM mentah: pagu di sini sudah
  // versi aktif, sedangkan `kinerja_realisasi` tidak berversi — baris yang itemnya
  // sudah lenyap dari versi acuan harus dilewati (yatim), sama seperti kartu KPI.
  // Dulu tabel ini menjumlah realisasi mentah, jadi angka per sumber bisa melebihi
  // kartu Total Realisasi dan `pct`-nya bisa menembus 100% (L69).
  const [kpi, laporan] = await Promise.all([getKinerjaKpi(tahun), getLaporanSemua(tahun)]);
  // Tampilkan SEMUA sumber SSK (8 sumber), termasuk pagu 0 — agar lengkap, bukan cuma
  // sumber yang sudah ada barisnya; `getLaporanSemua` sudah memulangkan kedelapannya.
  // Pie pakai hanya pagu>0 (slice 0 tak berarti).
  const table = laporan.map(l => ({
    sumber:    l.sumber,
    pagu:      l.total_pagu,
    realisasi: l.total_real_keuangan,
    pct:       l.pct_serapan,
    versi:     l.versi_aktif,
    dinolkan:  l.versi_dinolkan,
    yatim:     l.yatim.nominal,
  })).sort((a, b) => b.pagu - a.pagu);
  return {
    kpi: { total_pagu: kpi.total_pagu, total_real_keuangan: kpi.total_real_keuangan, pct_serapan: kpi.pct_serapan, total_ssk_rows: kpi.total_ssk_rows, total_rekening: kpi.total_rekening },
    sumberPie: table.filter(t => t.pagu > 0).map(t => ({ name: t.sumber, value: t.pagu })),
    table,
    versi_label:   ringkasVersiEanggaran(table.map(t => t.versi)),
    yatim_nominal: table.reduce((s, t) => s + t.yatim, 0),
  };
}

// B5: DPA milik TAHUN yang dipilih, sama dengan ringkasannya (`getBludSummary`). Dulu
// `getDpaLatest()` — DPA terbaru tahun apa pun — jadi ringkasan dan "Lihat Detail" bisa
// bicara tentang tahun yang berbeda.
async function getBludDetail(tahun: number): Promise<BludDetail> {
  const versi_tanggal = await getDpaLatestDate(tahun);
  if (!versi_tanggal) return { kpi: { versi_tanggal: null, total_pagu: 0, leaf_baris: 0, total_baris: 0 }, kelompokPie: [], table: [] };
  const rows = await getDpaByDate(tahun, versi_tanggal);
  const total_pagu = totalDpaBlud(rows);
  const uraianByKode = new Map(rows.map(r => [r.kode_rekening, r.uraian]));
  const leaf = daunDpa(rows);
  const map = new Map<string, { jumlah: number; count: number }>();
  for (const r of leaf) {
    const key = (r.kode_rekening || '').split('.').slice(0, 2).join('.') || r.kode_rekening || '—';
    const e = map.get(key) ?? { jumlah: 0, count: 0 };
    e.jumlah += Number(r.jumlah) || 0; e.count++;
    map.set(key, e);
  }
  const table = [...map.entries()]
    .map(([kode, v]) => ({ kode, uraian: uraianByKode.get(kode) ?? kode, jumlah: v.jumlah, count: v.count }))
    .sort((a, b) => b.jumlah - a.jumlah);
  return {
    kpi: { versi_tanggal, total_pagu: Number(total_pagu) || 0, leaf_baris: leaf.length, total_baris: rows.length },
    kelompokPie: table.map(t => ({ name: t.uraian.length > 22 ? t.uraian.slice(0, 22) + '…' : t.uraian, value: t.jumlah })),
    table,
  };
}

async function getRenaksiDetail(tahun: number): Promise<RenaksiDetail> {
  const perLevelRows = await Promise.all(RA_LEVELS.map(l => listRencanaAksi(tahun, l)));
  const table = RA_LEVELS.map((level, i) => ({
    level, count: perLevelRows[i].length, target_terisi: perLevelRows[i].filter(r => r.target_tahunan > 0).length,
  }));
  return {
    kpi: { total_indikator: table.reduce((s, t) => s + t.count, 0), target_terisi: table.reduce((s, t) => s + t.target_terisi, 0) },
    table,
  };
}

async function getRealisasiKinerjaDetail(tahun: number): Promise<RealisasiKinerjaDetail> {
  const perLevelRows = await Promise.all(RA_LEVELS.map(l => listRencanaAksi(tahun, l)));
  const semua = ringkasCapaian(perLevelRows.flat());
  const table = RA_LEVELS.map((level, i) => {
    const rows = perLevelRows[i];
    const s = ringkasCapaian(rows);
    return { level, total: rows.length, dinilai: s.dinilai, belum_diisi: s.belumDiisi, pct: s.pct };
  });
  return {
    kpi: { pct_capaian_total: semua.pct, on_track: semua.tercapai, lagging: semua.belum, belum_diisi: semua.belumDiisi },
    pie: [{ name: 'Tercapai', value: semua.tercapai }, { name: 'Belum Tercapai', value: semua.belum }].filter(d => d.value > 0),
    table,
  };
}

export async function getModuleDetail(modul: DashModule, tahun: string): Promise<ModuleDetailData> {
  switch (modul) {
    case 'usulan':            return { modul, data: await getUsulanDetail(tahun) };
    case 'eanggaran':         return { modul, data: await getEanggaranDetail(tahun) };
    case 'blud':              return { modul, data: await getBludDetail(Number(tahun)) };
    case 'renaksi':           return { modul, data: await getRenaksiDetail(Number(tahun)) };
    case 'realisasi-kinerja': return { modul, data: await getRealisasiKinerjaDetail(Number(tahun)) };
  }
}
