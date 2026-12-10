// ═══ PRIMA — Buku Besar Aset (BBA) — Data Layer ════════════════════
// CRUD tabel `buku_besar_aset`. Optimistic lock per-row via kolom `version` (L48 CAS).
// canonical_id stabil lintas-tahun, di-derive dari AUTO_INCREMENT id (anti-race, bukan MAX+1).
// Kolom turunan (sisa/pct) TIDAK disimpan (Checkpoint D) — dihitung di mapper.
import { alasanTolakKelompok } from '@/lib/bba/kelompok';
import type mysql from 'mysql2/promise';
import { sql, queryMany, queryOne, withTransaction, bulkInsert, escapeLike, sqlInt, type Penanya } from '@/lib/data/db';
import { toDateStr, tanggalHariIniWIB, waktuSekarangWIB } from '@/lib/shared/waktu-wib';
import { fmtTanggal, batasCek, ringkasDimiliki, ringkasDimilikiPerBarang, type Dimiliki } from '@/lib/bba/kondisi';
import { KUNCI_PENGATURAN, bacaPengaturan, type PengaturanBba } from '@/lib/bba/pengaturan';
import type { Golongan, Kondisi } from '@/lib/bba/kib';
import {
  KATEGORI_LAMA_KIB, POLA_KODE_OPERASI, adalahModal, cocokSaringKategori, deteksiKelompokKib, gabungRekeningBlud, kataCariRekening, BATAS_CARI_REKENING, normalisasiKategoriItem,
  namaKelompokSaring,
  type InfoKategoriItem, type JenisKategoriItem,
  type KelompokKibItem, type MasterKategoriData, type RekeningBludItem, type SaringKategori,
} from '@/lib/bba/kategori';
import { alasanTakBisaUbahAnggaran, bolehDitandai, ANGGARAN, type JenisRencana, type Anggaran } from '@/lib/bba/rencana';
import { semuaKurang, KALIMAT_KURANG } from '@/lib/bba/tahap';
import type { DibeliLalu } from '@/lib/bba/penerimaan';
import { isSafeFileUrl } from '@/lib/shared/url';
import {
  kelengkapanRef, kelengkapanBukti, referensiSah, rapikanReferensi, referensiSama, slotDariUsulan, tautanAman, MAKS_BUKTI,
  type KelengkapanRef, type KelengkapanBukti, type ReferensiIsian, type JenisBukti,
} from '@/lib/bba/referensi';
import {
  referensiBeku, sasaranBeku, alasanTakBisaHapus, alasanTolakProses, STATUS_BELUM_TEREALISASI, LABEL_STATUS,
} from '@/lib/bba/status';
import {
  rapikanNamaBarang, kunciNamaBarang, barangBernamaSama, ringkasPerBarang, ringkasKosong, riwayatPerTahun,
  type BahanBarang, type BahanRefBarang, type RingkasBarang, type BarisRiwayat,
} from '@/lib/bba/barang';
import type {
  BbaStatus, BbaCreateInput, BbaUpdateInput, BbaProsesInput, BbaQuery, ReferensiInput, BuktiCreateInput,
  BarangCreateInput, BarangUpdateInput, BarangTautkanInput, LokasiUpdateInput, AnggaranInput, SalinTahunLaluInput,
  JenisKategoriCreateInput, JenisKategoriUpdateInput,
} from './buku-besar-aset-schemas';

export class BbaVersionConflictError extends Error {
  constructor() { super('Data sudah diubah pengguna lain. Memuat versi terbaru.'); this.name = 'BbaVersionConflictError'; }
}
export class BbaNotFoundError extends Error {
  constructor() { super('Data aset tidak ditemukan.'); this.name = 'BbaNotFoundError'; }
}
export class BbaUsulanLockedError extends Error {
  constructor(msg: string) { super(msg); this.name = 'BbaUsulanLockedError'; }
}
export class BbaRealisasiRangeError extends Error {
  constructor(volReal: number, vol: number) { super(`Unit realisasi (${volReal}) melebihi volume rencana (${vol}).`); this.name = 'BbaRealisasiRangeError'; }
}
export class BbaStatusMismatchError extends Error {
  constructor(msg: string) { super(msg); this.name = 'BbaStatusMismatchError'; }
}
export class BbaBerkasTidakDikenalError extends Error {
  constructor() { super('Berkas tidak dikenal sebagai unggahan Buku Besar Aset. Unggah ulang berkasnya dari modal item.'); this.name = 'BbaBerkasTidakDikenalError'; }
}
export class BbaBuktiPenuhError extends Error {
  constructor() { super(`Bukti dukung paling banyak ${MAKS_BUKTI} per item.`); this.name = 'BbaBuktiPenuhError'; }
}
export class BbaBarangTidakDikenalError extends Error {
  constructor() { super('Barang tidak ditemukan — mungkin baru saja digabung atau dihapus. Pilih ulang barangnya.'); this.name = 'BbaBarangTidakDikenalError'; }
}
export class BbaBarangKembarError extends Error {
  constructor(nama: string) { super(`Barang "${nama}" sudah ada di Master Barang.`); this.name = 'BbaBarangKembarError'; }
}
/** Pemakai barang yang disebut di pesan hapus (≤ 5 per jenis) — layar menjadikannya tautan (CONCEPT-bba-revamp-alur §5.3). */
export type PemakaiBarang = { jenis: 'RENCANA'; kode: string; tahun: number } | { jenis: 'ASET'; kode: string; barang_id: number };
export class BbaBarangDipakaiError extends Error {
  constructor(item: number, pendataan = 0, aset = 0, penawaran = 0, public pemakai: PemakaiBarang[] = []) {
    const dipakai = [item > 0 ? `${item} item` : '', pendataan > 0 ? `${pendataan} pendataan eksisting lama` : '', aset > 0 ? `${aset} aset di Buku Aset` : '',
      penawaran > 0 ? `${penawaran} item penawaran rekanan` : ''].filter(Boolean).join(', ');
    super(`Barang ini dipakai ${dipakai}. Gabungkan ke barang lain dulu (tombol Gabungkan), baru barangnya hilang dari daftar.`);
    this.name = 'BbaBarangDipakaiError';
  }
}
export class BbaGabungBentrokError extends Error {
  constructor(daftar: string[]) {
    // Pendataan eksisting dipensiunkan di Tahap C (tak ada lagi layar untuk menghapusnya); bentrok hanya
    // mungkin pada data lama di tabel bba_eksisting.
    super(`Kedua barang punya pendataan eksisting lama (sebelum Buku Aset) di ${daftar.join('; ')} pada tanggal yang sama. Data lama itu tidak tampil lagi di PRIMA — minta admin basis data membereskan tabel bba_eksisting, lalu gabungkan.`);
    this.name = 'BbaGabungBentrokError';
  }
}
export class BbaLokasiTidakDikenalError extends Error {
  constructor() { super('Ruangan tidak ditemukan — mungkin baru saja dihapus. Pilih ulang ruangannya.'); this.name = 'BbaLokasiTidakDikenalError'; }
}
export class BbaLokasiKembarError extends Error {
  constructor(nama: string) { super(`Ruangan "${nama}" sudah ada.`); this.name = 'BbaLokasiKembarError'; }
}
export class BbaSasaranTidakDikenalError extends Error {
  constructor() { super('Ada aset sasaran yang tidak ada lagi atau sudah dihapus dari Buku Aset. Pilih ulang aset sasarannya.'); this.name = 'BbaSasaranTidakDikenalError'; }
}
export class BbaAnggaranError extends Error {
  constructor(public alasan: string[]) { super(alasan.length === 1 ? alasan[0] : `${alasan.length} rencana tidak bisa ditandai: ${alasan.slice(0, 3).join(' ')}`); this.name = 'BbaAnggaranError'; }
}
export class BbaGedungTidakDikenalError extends Error {
  constructor() { super('Gedung harus aset KIB C yang masih aktif di Buku Aset. Pilih ulang gedungnya.'); this.name = 'BbaGedungTidakDikenalError'; }
}
export class BbaLokasiDipakaiError extends Error {
  constructor(n: number, aset = 0) {
    const dipakai = [n > 0 ? `${n} pendataan eksisting lama` : '', aset > 0 ? `${aset} aset di Buku Aset` : ''].filter(Boolean).join(' dan ');
    super(`Ruangan ini punya ${dipakai}, jadi tidak bisa dihapus. Pindahkan asetnya dulu, atau ganti namanya kalau yang salah hanya namanya.`);
    this.name = 'BbaLokasiDipakaiError';
  }
}
export class BbaRiwayatTerkunciError extends Error {
  constructor(alasan: string) { super(alasan); this.name = 'BbaRiwayatTerkunciError'; }
}
export class BbaReferensiBekuError extends Error {
  constructor(status: BbaStatus) {
    super(`Referensi harga item berstatus ${LABEL_STATUS[status]} tidak bisa diubah — itu catatan harga saat membeli. Muat ulang item untuk membuang perubahan referensinya.`);
    this.name = 'BbaReferensiBekuError';
  }
}
export class BbaSasaranBekuError extends Error {
  constructor(status: BbaStatus) {
    super(`Item berstatus ${LABEL_STATUS[status]} — jenis rencana dan aset sasarannya tidak bisa diubah lagi, karena tanda "siap dihapus" dan antrean Buku Aset dihitung dari keduanya. Muat ulang item untuk membuang perubahannya.`);
    this.name = 'BbaSasaranBekuError';
  }
}
export class BbaKategoriTidakDikenalError extends Error {
  constructor(msg = 'Kategori atau kelompok KIB tidak ditemukan di Master Kategori.') { super(msg); this.name = 'BbaKategoriTidakDikenalError'; }
}
export class BbaKategoriDipakaiError extends Error {
  constructor(msg: string) { super(msg); this.name = 'BbaKategoriDipakaiError'; }
}
export class BbaKategoriBekuError extends Error {
  constructor(status: BbaStatus, modal: boolean) {
    super(`Item berstatus ${LABEL_STATUS[status]} — kategorinya tidak bisa dipindah ${modal ? 'dari Modal ke kategori lain' : 'ke Modal'}, karena kategori Modal yang menentukan barang masuk antrean Buku Aset. Jenis kategori lain di bawah kategori yang sama tetap boleh dipilih.`);
    this.name = 'BbaKategoriBekuError';
  }
}
export class BbaKategoriKembarError extends Error {
  constructor(msg = 'Kategori tersebut sudah ada di Master Kategori.') { super(msg); this.name = 'BbaKategoriKembarError'; }
}

// A3: status & angka realisasi tidak boleh saling bertentangan
function assertStatusConsistent(status: BbaStatus, vol: number, volReal: number, nilaiReal: number): void {
  if (status === 'REALISASI_PENUH' && volReal !== vol)
    throw new BbaStatusMismatchError(`Status REALISASI PENUH mengharuskan unit realisasi (${volReal}) sama dengan volume rencana (${vol}).`);
  if (status === 'REALISASI_SEBAGIAN' && volReal >= vol)
    throw new BbaStatusMismatchError(`Sudah diterima ${volReal} unit — volume rencana tidak bisa dibuat sama atau lebih kecil dari itu selama penerimaannya sebagian.`);
  if (status === 'TIDAK_TEREALISASI' && (volReal !== 0 || nilaiReal !== 0))
    throw new BbaStatusMismatchError('Status TIDAK TEREALISASI mengharuskan unit & nilai realisasi 0.');
}

export interface BbaRow {
  id: number;
  canonical_id: string;
  tahun_anggaran: number;
  origin: 'MANUAL' | 'USULAN';
  usulan_item_id: number | null;
  usulan_no: string | null;
  usulan_keputusan: 'DISETUJUI' | 'DITOLAK' | null;
  ditolak_oleh: 'ADMIN' | 'KASUBAG' | 'KABAG' | null;
  sub_bidang: string | null;
  kode_rekening: string | null;
  uraian: string;
  kategori_aset: string | null;
  kategori_id: number | null;
  jenis_kategori_id: number | null;
  kategori: string | null;
  jenis_kategori: string | null;
  kelompok_kib: string | null;
  barang_id: number | null;
  barang_nama: string | null;
  sumber_anggaran: 'BLUD' | 'APBD' | 'DAK' | 'LAINNYA';
  vol: number;
  satuan: string | null;
  harga: number;
  nilai_rencana: number;
  status: BbaStatus;
  tgl_proses: string | null;
  nilai_realisasi: number;
  vol_realisasi: number;
  tgl_realisasi: string | null;
  penanggung_jawab: string | null;
  keterangan: string | null;
  version: number;
  // Tahap D buku aset (§7.3/§7.4):
  jenis_rencana: JenisRencana | null;
  alasan: string | null;
  anggaran: Anggaran;
  anggaran_vol: number | null;
  anggaran_nilai: number | null;
  anggaran_pada: string | null;
  asal_rencana_id: number | null;
  jumlah_sasaran: number;
  /** Ada register yang bisa dipilih sebagai sasaran (`SQL_SASARAN_TERSEDIA`) — syarat Didanai jenis yang butuh sasaran. */
  sasaran_tersedia: boolean;
  /** Unit diterima yang belum jadi register; rehab = gedung sasaran yang kondisinya belum diperbarui (lib/bba/tahap.ts). */
  belum_dicatat: number;
  // Derived (runtime, tidak di DB):
  sisa: number;
  pct_realisasi: number;
  // Provenance (LEFT JOIN usulan_items — null bila MANUAL / item usulan terhapus):
  pengusul: string | null;
  catatan_penolakan: string | null;
  // url_merk1–3 usulan yang aman (http/https) — isi awal referensi selama belum ada yang tersimpan (§4.1).
  tautan_usulan: string[];
  lampiran_usulan: string | null;
  // Ringkasan referensi & bukti — diisi `isiRingkasan`; `mapRow` saja = belum dihitung (nol).
  ref: KelengkapanRef;
  bukti: KelengkapanBukti | null;
  jumlah_bukti: number;
}

/** Cermin SQL `adalahModal` (lib/bba/kategori.ts) untuk alias `b` — dipakai saringan, `belum_dicatat`, dan antrean Buku Aset. */
export const SYARAT_MODAL = sql`(CASE
  WHEN COALESCE(TRIM(b.kategori), '') <> '' THEN LOWER(TRIM(b.kategori)) = 'modal'
  WHEN COALESCE(TRIM(b.kategori_aset), '') <> '' THEN UPPER(TRIM(b.kategori_aset)) IN (${[...KATEGORI_LAMA_KIB, 'ALKES']})
  ELSE COALESCE(TRIM(b.kode_rekening), '') NOT REGEXP ${POLA_KODE_OPERASI}
END)`;

/**
 * Cermin SQL `sasaran_tersedia` (lib/bba/tahap.ts) untuk alias `b`: ada register Buku Aset yang BISA dipilih sebagai sasaran —
 * rehab = gedung (KIB C) aktif mana pun, selain itu register aktif barang rencana. Dipakai daftar DAN `tandaiAnggaran` (satu aturan).
 */
export const SQL_SASARAN_TERSEDIA = sql`(CASE
  WHEN b.jenis_rencana = 'REHAB' THEN EXISTS (SELECT 1 FROM bba_aset st WHERE st.golongan = 'C' AND st.status = 'AKTIF')
  ELSE b.barang_id IS NOT NULL AND EXISTS (SELECT 1 FROM bba_aset st WHERE st.barang_id = b.barang_id AND st.status = 'AKTIF')
END)`;

export const SELECT_COLS = sql`
  b.id, b.canonical_id, b.tahun_anggaran, b.origin, b.usulan_item_id, b.usulan_no,
  b.usulan_keputusan, b.ditolak_oleh, b.sub_bidang, b.kode_rekening, b.uraian, b.kategori_aset,
  b.kategori_id, b.jenis_kategori_id, b.kategori, b.jenis_kategori, b.kelompok_kib,
  b.barang_id, g.nama AS barang_nama,
  b.sumber_anggaran, b.vol, b.satuan, b.harga, b.nilai_rencana, b.status,
  DATE_FORMAT(b.tgl_proses, '%Y-%m-%d') AS tgl_proses,
  b.nilai_realisasi, b.vol_realisasi, DATE_FORMAT(b.tgl_realisasi, '%Y-%m-%d') AS tgl_realisasi,
  b.penanggung_jawab, b.keterangan, b.version,
  b.jenis_rencana, b.alasan, b.anggaran, b.anggaran_vol, b.anggaran_nilai,
  DATE_FORMAT(b.anggaran_pada, '%Y-%m-%d %H:%i') AS anggaran_pada, b.asal_rencana_id,
  (SELECT COUNT(*) FROM bba_rencana_aset ra WHERE ra.rencana_id = b.id) AS jumlah_sasaran,
  ${SQL_SASARAN_TERSEDIA} AS sasaran_tersedia,
  CASE
    WHEN b.status NOT IN ('REALISASI_PENUH', 'REALISASI_SEBAGIAN') THEN 0
    WHEN b.jenis_rencana = 'REHAB' THEN (
      SELECT COUNT(*) FROM bba_rencana_aset rr JOIN bba_aset ga ON ga.id = rr.aset_id AND ga.status = 'AKTIF'
      WHERE rr.rencana_id = b.id AND NOT EXISTS (SELECT 1 FROM bba_aset_riwayat rw WHERE rw.aset_id = ga.id AND rw.jenis = 'REHAB'
        AND JSON_UNQUOTE(JSON_EXTRACT(rw.sesudah, '$.rencana')) = b.canonical_id))
    WHEN NOT ${SYARAT_MODAL} THEN 0
    ELSE (
      SELECT COALESCE(SUM(GREATEST(0, FLOOR(pn.vol + 0.005) - (SELECT COUNT(*) FROM bba_aset ta WHERE ta.penerimaan_id = pn.id))), 0)
      FROM bba_penerimaan pn WHERE pn.rencana_id = b.id AND pn.pindahan = 0)
  END AS belum_dicatat,
  ui.pengusul AS pengusul,
  CASE b.ditolak_oleh
    WHEN 'ADMIN'   THEN ui.admin_catatan
    WHEN 'KASUBAG' THEN ui.kasubag_catatan
    WHEN 'KABAG'   THEN ui.kabag_catatan
    ELSE NULL
  END AS catatan_penolakan,
  ui.url_merk1, ui.url_merk2, ui.url_merk3, ui.file_url AS lampiran_usulan
`;

export const FROM_JOIN = sql`FROM buku_besar_aset b LEFT JOIN usulan_items ui ON ui.id = b.usulan_item_id LEFT JOIN bba_barang g ON g.id = b.barang_id`;

export function mapRow(r: Record<string, unknown>): BbaRow {
  const nilai_rencana   = Number(r.nilai_rencana ?? 0);
  const nilai_realisasi = Number(r.nilai_realisasi ?? 0);
  const kat = normalisasiKategoriItem({
    kategori_id: r.kategori_id == null ? null : Number(r.kategori_id),
    jenis_kategori_id: r.jenis_kategori_id == null ? null : Number(r.jenis_kategori_id),
    kategori: (r.kategori as string | null) ?? null,
    jenis_kategori: (r.jenis_kategori as string | null) ?? null,
    kode_rekening: (r.kode_rekening as string | null) ?? null,
    kelompok_kib: (r.kelompok_kib as string | null) ?? null,
    kategori_aset: (r.kategori_aset as string | null) ?? null,
  });
  return {
    id: Number(r.id), canonical_id: String(r.canonical_id ?? ''),
    tahun_anggaran: Number(r.tahun_anggaran),
    origin: (r.origin ?? 'MANUAL') as BbaRow['origin'],
    usulan_item_id: r.usulan_item_id == null ? null : Number(r.usulan_item_id),
    usulan_no: r.usulan_no as string | null,
    usulan_keputusan: r.usulan_keputusan as BbaRow['usulan_keputusan'],
    ditolak_oleh: r.ditolak_oleh as BbaRow['ditolak_oleh'],
    sub_bidang: r.sub_bidang as string | null,
    kode_rekening: kat.kode_rekening, uraian: String(r.uraian ?? ''),
    kategori_aset: r.kategori_aset as string | null,
    kategori_id: r.kategori_id == null ? null : Number(r.kategori_id),
    jenis_kategori_id: r.jenis_kategori_id == null ? null : Number(r.jenis_kategori_id),
    kategori: kat.kategori,
    jenis_kategori: kat.jenis_kategori,
    kelompok_kib: kat.kelompok_kib,
    barang_id: r.barang_id == null ? null : Number(r.barang_id), barang_nama: r.barang_nama as string | null,
    sumber_anggaran: (r.sumber_anggaran ?? 'BLUD') as BbaRow['sumber_anggaran'],
    vol: Number(r.vol ?? 0), satuan: r.satuan as string | null, harga: Number(r.harga ?? 0),
    nilai_rencana, status: r.status as BbaStatus, nilai_realisasi,
    tgl_proses: r.tgl_proses ? toDateStr(r.tgl_proses) : null,
    vol_realisasi: Number(r.vol_realisasi ?? 0),
    // B2: `toDateStr`, bukan `String()` — objek Date yang di-String() berbunyi
    // "Fri Jul 31 2026 00:00:00 GMT+0700 …", ditolak regex Zod saat realisasi disimpan ulang.
    tgl_realisasi: r.tgl_realisasi ? toDateStr(r.tgl_realisasi) : null,
    penanggung_jawab: r.penanggung_jawab as string | null, keterangan: r.keterangan as string | null,
    version: Number(r.version ?? 0),
    jenis_rencana: (r.jenis_rencana as JenisRencana | null) ?? null, alasan: (r.alasan as string | null) ?? null,
    anggaran: (r.anggaran ?? 'BELUM') as Anggaran,
    anggaran_vol: r.anggaran_vol == null ? null : Number(r.anggaran_vol), anggaran_nilai: r.anggaran_nilai == null ? null : Number(r.anggaran_nilai),
    anggaran_pada: (r.anggaran_pada as string | null) ?? null, // sudah teks: DATE_FORMAT di SQL
    asal_rencana_id: r.asal_rencana_id == null ? null : Number(r.asal_rencana_id),
    jumlah_sasaran: Number(r.jumlah_sasaran ?? 0),
    sasaran_tersedia: Number(r.sasaran_tersedia ?? 0) === 1,
    belum_dicatat: Number(r.belum_dicatat ?? 0),
    // A3: over-realisasi tampil sisa minus apa adanya (konsisten dgn pct >100%), tidak disembunyikan jadi 0
    sisa: nilai_rencana - nilai_realisasi,
    pct_realisasi: nilai_rencana > 0 ? Math.round((nilai_realisasi / nilai_rencana) * 10000) / 100 : 0,
    pengusul: r.pengusul as string | null,
    catatan_penolakan: r.catatan_penolakan as string | null,
    ...ringkasan(r.status as string, tautanAman([r.url_merk1, r.url_merk2, r.url_merk3] as (string | null)[]), [], []),
    lampiran_usulan: isSafeFileUrl(r.lampiran_usulan as string | null) ? String(r.lampiran_usulan).trim() : null,
  };
}

type BahanRef = Pick<ReferensiIsian, 'harga' | 'url' | 'file_id'>;

function ringkasan(status: string, tautan: string[], refs: BahanRef[], jenisBukti: string[]) {
  return {
    tautan_usulan: tautan,
    ref: kelengkapanRef(refs.filter(referensiSah).length, refs.length, tautan.length, refs.filter(r => (r.harga ?? 0) > 0).length),
    bukti: kelengkapanBukti(jenisBukti, status),
    jumlah_bukti: jenisBukti.length,
  };
}

/**
 * Kolom Ref & Bukti dihitung di TS lewat `lib/bba/referensi.ts`, bukan `COUNT(CASE …)` di
 * SQL: aturan "referensi sah" cukup satu, dan modal memakai fungsi yang sama.
 */
async function isiRingkasan(rows: BbaRow[]): Promise<BbaRow[]> {
  if (rows.length === 0) return rows;
  const ids = rows.map(r => r.id);
  const [refRows, buktiRows] = await Promise.all([
    queryMany<Record<string, unknown>>(sql`SELECT aset_id, harga, url, file_id FROM bba_referensi_harga WHERE aset_id IN (${ids})`),
    queryMany<Record<string, unknown>>(sql`SELECT aset_id, jenis FROM bba_lampiran WHERE aset_id IN (${ids})`),
  ]);
  const refPer = new Map<number, BahanRef[]>();
  for (const r of refRows) {
    const k = Number(r.aset_id);
    refPer.set(k, [...(refPer.get(k) ?? []), { harga: r.harga == null ? null : Number(r.harga), url: r.url as string | null, file_id: r.file_id as string | null }]);
  }
  const buktiPer = new Map<number, string[]>();
  for (const b of buktiRows) {
    const k = Number(b.aset_id);
    buktiPer.set(k, [...(buktiPer.get(k) ?? []), String(b.jenis)]);
  }
  return rows.map(r => ({ ...r, ...ringkasan(r.status, r.tautan_usulan, refPer.get(r.id) ?? [], buktiPer.get(r.id) ?? []) }));
}

export interface BbaListResult { rows: BbaRow[]; total: number; page: number; limit: number }

function buildWhere(f: BbaQuery, kelompokNama?: string[] | null) {
  let where = sql`WHERE 1=1`;
  if (f.tahun)     where = sql`${where} AND b.tahun_anggaran = ${f.tahun}`;
  if (f.status)    where = sql`${where} AND b.status = ${f.status}`;
  if (f.sumber)    where = sql`${where} AND b.sumber_anggaran = ${f.sumber}`;
  if (f.kategori) {
    if (f.kategori.trim().toLowerCase() === 'modal') {
      where = sql`${where} AND ${SYARAT_MODAL}`;
    } else {
      where = sql`${where} AND b.kategori = ${f.kategori}`;
    }
  }
  if (f.jenis_kategori) {
    where = sql`${where} AND (b.jenis_kategori = ${f.jenis_kategori} OR (b.jenis_kategori IS NULL AND b.kategori_aset = ${f.jenis_kategori}))`;
  }
  if (kelompokNama?.length) where = sql`${where} AND b.kelompok_kib IN (${kelompokNama})`;
  if (f.pj)        where = sql`${where} AND b.penanggung_jawab = ${f.pj}`;
  if (f.origin)    where = sql`${where} AND b.origin = ${f.origin}`;
  if (f.keputusan) where = sql`${where} AND b.usulan_keputusan = ${f.keputusan}`;
  if (f.jenis === 'KOSONG') where = sql`${where} AND b.jenis_rencana IS NULL`;
  else if (f.jenis) where = sql`${where} AND b.jenis_rencana = ${f.jenis}`;
  if (f.anggaran)  where = sql`${where} AND b.anggaran = ${f.anggaran}`;
  if (f.q) {
    const term = `%${escapeLike(f.q)}%`;
    where = sql`${where} AND (b.uraian LIKE ${term} OR b.kode_rekening LIKE ${term} OR b.canonical_id LIKE ${term} OR b.usulan_no LIKE ${term} OR b.kategori LIKE ${term} OR b.jenis_kategori LIKE ${term})`;
  }
  return where;
}

export interface BbaKpi { rencana: number; realisasi: number; pct: number; backlog: number; volRencana: number; volReal: number }

// A1: KPI dihitung SQL atas SELURUH data ter-filter — bukan dari page yang
// ter-cap 200 baris. Baris usulan DITOLAK = catatan sejarah, dikecualikan
// (mirror aturan KPI client). NULL keputusan (MANUAL) tetap ikut.
/** Nama kelompok yang lolos saringan — satu aturan dengan layar & Excel (`namaKelompokSaring`), bukan cermin SQL-nya. */
async function kelompokNamaSaring(kelompok?: string): Promise<string[] | null> {
  return namaKelompokSaring(kelompok ? await daftarKelompokKib() : [], kelompok);
}

export async function getAsetKpi(f: BbaQuery): Promise<BbaKpi> {
  const where = buildWhere(f, await kelompokNamaSaring(f.kelompok));
  const r = await queryOne<Record<string, unknown>>(sql`
    SELECT
      COALESCE(SUM(CASE WHEN b.usulan_keputusan = 'DITOLAK' THEN 0 ELSE b.nilai_rencana END), 0)   AS rencana,
      COALESCE(SUM(CASE WHEN b.usulan_keputusan = 'DITOLAK' THEN 0 ELSE b.nilai_realisasi END), 0) AS realisasi,
      COALESCE(SUM(CASE WHEN b.usulan_keputusan = 'DITOLAK' THEN 0 ELSE b.vol END), 0)             AS vol_rencana,
      COALESCE(SUM(CASE WHEN b.usulan_keputusan = 'DITOLAK' THEN 0 ELSE b.vol_realisasi END), 0)   AS vol_real,
      COALESCE(SUM(CASE WHEN (b.usulan_keputusan IS NULL OR b.usulan_keputusan <> 'DITOLAK')
                         AND b.status IN (${[...STATUS_BELUM_TEREALISASI]}) THEN 1 ELSE 0 END), 0) AS backlog
    FROM buku_besar_aset b ${where}
  `);
  const rencana   = Number(r?.rencana ?? 0);
  const realisasi = Number(r?.realisasi ?? 0);
  return {
    rencana, realisasi,
    pct: rencana > 0 ? Math.round((realisasi / rencana) * 1000) / 10 : 0,
    backlog: Number(r?.backlog ?? 0),
    volRencana: Number(r?.vol_rencana ?? 0),
    volReal: Number(r?.vol_real ?? 0),
  };
}

export async function listAset(f: BbaQuery): Promise<BbaListResult> {
  const where = buildWhere(f, await kelompokNamaSaring(f.kelompok));
  const offset = (f.page - 1) * f.limit;
  const rows = await queryMany<Record<string, unknown>>(sql`
    SELECT ${SELECT_COLS} ${FROM_JOIN} ${where}
    ORDER BY b.tahun_anggaran DESC, b.canonical_id ASC
    LIMIT ${sqlInt(f.limit)} OFFSET ${sqlInt(offset)}
  `);
  const totalRow = await queryOne<{ total: number }>(sql`SELECT COUNT(*) AS total FROM buku_besar_aset b ${where}`);
  return { rows: await isiRingkasan(rows.map(mapRow)), total: Number(totalRow?.total ?? 0), page: f.page, limit: f.limit };
}

/**
 * Baris yang lolos saringan LAIN tapi tidak ikut saringan kelompok karena `kelompok_kib`-nya kosong —
 * angka yang wajib disebut di layar; tanpa itu saringan §9.7 tampak seperti data yang hilang.
 */
export async function hitungTanpaKelompok(f: BbaQuery): Promise<number> {
  const where = buildWhere({ ...f, kelompok: undefined });
  const r = await queryOne<{ n: number }>(sql`SELECT COUNT(*) AS n FROM buku_besar_aset b ${where} AND b.kelompok_kib IS NULL`);
  return Number(r?.n ?? 0);
}

/** Semua rencana setahun dengan ringkasan referensi — bahan `tahapRencana` untuk pita alur (§3.1). */
export async function rencanaSetahun(tahun: number): Promise<BbaRow[]> {
  const rows = await queryMany<Record<string, unknown>>(sql`SELECT ${SELECT_COLS} ${FROM_JOIN} WHERE b.tahun_anggaran = ${tahun} ORDER BY b.canonical_id`);
  return isiRingkasan(rows.map(mapRow));
}

export async function getAsetById(id: number): Promise<BbaRow | null> {
  const r = await queryOne<Record<string, unknown>>(sql`SELECT ${SELECT_COLS} ${FROM_JOIN} WHERE b.id = ${id} LIMIT 1`);
  return r ? mapRow(r) : null;
}

// ─── Referensi harga & bukti dukung (CONCEPT-bba-perencanaan §4) ────────────
export interface BbaBukti {
  id: number; aset_id: number; jenis: JenisBukti; nama: string;
  url: string | null; file_id: string | null; keterangan: string | null;
  created_at: string; oleh: string | null;
}
/** Aset sasaran rencana (Tahap D) — cukup untuk daftar di modal; kartu asetnya dibuka dari Buku Aset. */
export interface SasaranRencana {
  id: number; golongan: Golongan; nama: string; register: string | null; tahun: number | null;
  lokasi: string | null; kondisi: Kondisi | null; status: 'AKTIF' | 'DIHAPUS';
}
export interface BbaDetail { item: BbaRow; referensi: ReferensiIsian[]; bukti: BbaBukti[]; sasaran: SasaranRencana[] }

export async function listReferensi(asetId: number, q: Penanya = sql): Promise<ReferensiIsian[]> {
  const rows = await q`
    SELECT sumber, nama_penyedia, merk_tipe, url, harga, DATE_FORMAT(tgl_cek, '%Y-%m-%d') AS tgl_cek, file_id, penawaran_item_id
    FROM bba_referensi_harga WHERE aset_id = ${asetId} ORDER BY urutan ASC, id ASC
  ` as Record<string, unknown>[];
  return rows.map(r => ({
    sumber: r.sumber as ReferensiIsian['sumber'],
    nama_penyedia: r.nama_penyedia as string | null,
    merk_tipe: (r.merk_tipe as string | null) ?? null,
    url: r.url as string | null,
    harga: r.harga == null ? null : Number(r.harga),
    tgl_cek: r.tgl_cek as string | null,
    file_id: r.file_id as string | null,
    ...(r.penawaran_item_id != null ? { penawaran_item_id: Number(r.penawaran_item_id) } : {}),
  }));
}

export async function listBukti(asetId: number): Promise<BbaBukti[]> {
  const rows = await queryMany<Record<string, unknown>>(sql`
    SELECT l.id, l.aset_id, l.jenis, l.nama, l.url, l.file_id, l.keterangan,
           DATE_FORMAT(l.created_at, '%Y-%m-%d %H:%i') AS created_at, u.username AS oleh
    FROM bba_lampiran l LEFT JOIN users u ON u.id = l.created_by
    WHERE l.aset_id = ${asetId} ORDER BY l.created_at DESC, l.id DESC
  `);
  return rows.map(r => ({
    id: Number(r.id), aset_id: Number(r.aset_id), jenis: r.jenis as JenisBukti, nama: String(r.nama ?? ''),
    url: r.url as string | null, file_id: r.file_id as string | null, keterangan: r.keterangan as string | null,
    created_at: (r.created_at as string | null) ?? '', oleh: r.oleh as string | null, // sudah teks: DATE_FORMAT di SQL
  }));
}

/**
 * `SQL_SASARAN_TERSEDIA` untuk barang & jenis yang BELUM tersimpan (form rencana) — aturan yang sama, dinilai pada baris
 * semu beralias `b`, supaya kalimat "isi Alasan sebagai gantinya" tidak menunggu Simpan.
 */
export async function sasaranTersedia(jenis: JenisRencana, barangId: number | null, q: Penanya = sql): Promise<boolean> {
  const [r] = await q`
    SELECT ${SQL_SASARAN_TERSEDIA} AS t FROM (SELECT ${jenis} AS jenis_rencana, ${barangId} AS barang_id) b
  ` as Array<{ t: number | string | null }>;
  return Number(r?.t ?? 0) === 1;
}

export async function listSasaran(rencanaId: number): Promise<SasaranRencana[]> {
  const rows = await queryMany<Record<string, unknown>>(sql`
    SELECT a.id, a.golongan, a.nama, a.nama_resmi, a.register, a.tahun_perolehan, a.kondisi, a.status, l.nama AS lokasi
    FROM bba_rencana_aset ra JOIN bba_aset a ON a.id = ra.aset_id LEFT JOIN bba_lokasi l ON l.id = a.lokasi_id
    WHERE ra.rencana_id = ${rencanaId} ORDER BY a.golongan, a.kode_barang, a.register, a.id
  `);
  return rows.map(r => ({
    id: Number(r.id), golongan: r.golongan as Golongan, nama: (r.nama as string | null)?.trim() || String(r.nama_resmi ?? ''),
    register: (r.register as string | null) ?? null, tahun: r.tahun_perolehan == null ? null : Number(r.tahun_perolehan),
    lokasi: (r.lokasi as string | null) ?? null, kondisi: (r.kondisi as Kondisi | null) ?? null, status: r.status as 'AKTIF' | 'DIHAPUS',
  }));
}

export async function getAsetDetail(id: number): Promise<BbaDetail | null> {
  const row = await getAsetById(id);
  if (!row) return null;
  const [[item], referensi, bukti, sasaran] = await Promise.all([isiRingkasan([row]), listReferensi(id), listBukti(id), listSasaran(id)]);
  return { item, referensi, bukti, sasaran };
}

/**
 * Ganti aset sasaran, di transaksi pemanggil (sesudah CAS item). L68: semua aset harus ada & AKTIF —
 * dikunci FOR SHARE supaya penghapusan aset (Tahap E) menunggu, bukan menyalip.
 */
async function gantiSasaran(q: Penanya, conn: mysql.PoolConnection, rencanaId: number, ids: number[]): Promise<void> {
  // Yang sudah jadi sasaran boleh tetap tinggal walau asetnya sudah dihapus dengan SK — kalau tidak, rencana
  // itu tak bisa disimpan lagi sampai sasaran lamanya dibuang. Hanya yang BARU ditambahkan harus aktif.
  const lama = new Set((await q`SELECT aset_id FROM bba_rencana_aset WHERE rencana_id = ${rencanaId}` as Array<{ aset_id: number }>).map(x => Number(x.aset_id)));
  const baru = ids.filter(id => !lama.has(id));
  if (baru.length) {
    const ada = await q`SELECT id FROM bba_aset WHERE id IN (${baru}) AND status = 'AKTIF' FOR SHARE`;
    if (ada.length !== baru.length) throw new BbaSasaranTidakDikenalError();
  }
  await q`DELETE FROM bba_rencana_aset WHERE rencana_id = ${rencanaId}`;
  await bulkInsert('bba_rencana_aset', ['rencana_id', 'aset_id'], ids.map(a => [rencanaId, a]), conn);
}

/** L68: `file_id` yang ditempel harus unggahan BBA sendiri — berkas modul lain tidak bisa "dipinjam" lewat sini. */
export async function pastikanBerkasBba(q: Penanya, fileIds: (string | null | undefined)[]): Promise<void> {
  const unik = [...new Set(fileIds.filter((f): f is string => !!f))];
  if (unik.length === 0) return;
  const rows = await q`SELECT file_id FROM uploaded_files WHERE file_id IN (${unik}) AND context = 'buku_besar_aset'`;
  if (rows.length !== unik.length) throw new BbaBerkasTidakDikenalError();
}

const KOLOM_REFERENSI = ['aset_id', 'urutan', 'sumber', 'nama_penyedia', 'merk_tipe', 'url', 'harga', 'tgl_cek', 'file_id', 'penawaran_item_id'] as const;

const isianReferensi = (input: ReferensiInput[]): ReferensiIsian[] => rapikanReferensi(input.map(r => ({
  sumber: r.sumber, nama_penyedia: r.nama_penyedia ?? null, merk_tipe: r.merk_tipe ?? null, url: r.url ?? null,
  harga: r.harga ?? null, tgl_cek: r.tgl_cek ?? null, file_id: r.file_id ?? null, penawaran_item_id: r.penawaran_item_id ?? null,
})));

/** Hapus-lalu-tulis-ulang, di transaksi pemanggil (sesudah CAS item). Larik kosong = mengosongkan dengan sengaja. */
async function gantiReferensi(q: Penanya, conn: mysql.PoolConnection, asetId: number, input: ReferensiInput[]): Promise<void> {
  await tulisReferensi(q, conn, asetId, isianReferensi(input));
}

export async function tulisReferensi(q: Penanya, conn: mysql.PoolConnection, asetId: number, daftar: ReferensiIsian[]): Promise<void> {
  await pastikanBerkasBba(q, daftar.map(r => r.file_id));
  // L68 soft-FK: jejak penawaran yang suratnya sudah dihapus dilepas (referensinya salinan, tetap sah) — bukan ditolak.
  const jejak = [...new Set(daftar.map(r => r.penawaran_item_id).filter((x): x is number => !!x))];
  const ada = jejak.length ? new Set((await q`SELECT id FROM bba_penawaran_item WHERE id IN (${jejak})` as Array<{ id: number }>).map(x => Number(x.id))) : new Set<number>();
  await q`DELETE FROM bba_referensi_harga WHERE aset_id = ${asetId}`;
  await bulkInsert('bba_referensi_harga', KOLOM_REFERENSI, daftar.map((r, i) => [
    asetId, i + 1, r.sumber, r.nama_penyedia, r.merk_tipe ?? null, r.url, r.harga, r.tgl_cek, r.file_id,
    r.penawaran_item_id && ada.has(r.penawaran_item_id) ? r.penawaran_item_id : null,
  ]), conn);
}

export async function tambahBukti(input: BuktiCreateInput, userId: number): Promise<{ canonical_id: string; bukti: BbaBukti[] }> {
  const canonical_id = await withTransaction(async ({ tx }) => {
    // Kunci baris item: batas MAKS_BUKTI dihitung di bawah kunci, dua tab yang menambah
    // berbarengan tidak sama-sama lolos di hitungan 29. Versi item TIDAK dinaikkan (§4.2).
    const aset = await tx`SELECT canonical_id FROM buku_besar_aset WHERE id = ${input.aset_id} FOR UPDATE` as Array<{ canonical_id: string }>;
    if (aset.length === 0) throw new BbaNotFoundError();
    const hitung = await tx`SELECT COUNT(*) AS n FROM bba_lampiran WHERE aset_id = ${input.aset_id}` as Array<{ n: number }>;
    if (Number(hitung[0]?.n ?? 0) >= MAKS_BUKTI) throw new BbaBuktiPenuhError();
    await pastikanBerkasBba(tx, [input.file_id]);
    await tx`
      INSERT INTO bba_lampiran (aset_id, jenis, nama, url, file_id, keterangan, created_by)
      VALUES (${input.aset_id}, ${input.jenis}, ${input.nama}, ${input.url || null}, ${input.file_id || null}, ${input.keterangan || null}, ${userId})
    `;
    return aset[0].canonical_id;
  });
  return { canonical_id, bukti: await listBukti(input.aset_id) };
}

/** Melepas catatan bukti saja — berkas di Drive TIDAK dihapus (bukti audit tidak boleh lenyap, §4.2). */
export async function hapusBukti(id: number): Promise<{ aset_id: number; canonical_id: string; nama: string; bukti: BbaBukti[] } | null> {
  const lama = await queryOne<Record<string, unknown>>(sql`
    SELECT l.aset_id, l.nama, b.canonical_id FROM bba_lampiran l JOIN buku_besar_aset b ON b.id = l.aset_id WHERE l.id = ${id} LIMIT 1
  `);
  if (!lama) return null;
  const res = await sql`DELETE FROM bba_lampiran WHERE id = ${id}` as unknown as Array<{ affectedRows?: number }>;
  if ((res[0]?.affectedRows ?? 0) === 0) return null;
  const aset_id = Number(lama.aset_id);
  return { aset_id, canonical_id: String(lama.canonical_id ?? ''), nama: String(lama.nama ?? ''), bukti: await listBukti(aset_id) };
}

// ─── Tautan barang (§5.1) ───────────────────────────────────────────────────

/** L68: barang yang ditunjuk harus ada. FOR SHARE — `gabungBarang` (FOR UPDATE) menunggu, bukan menyalip. */
async function pastikanBarang(q: Penanya, ids: number[]): Promise<void> {
  const unik = [...new Set(ids)];
  if (unik.length === 0) return;
  const rows = await q`SELECT id FROM bba_barang WHERE id IN (${unik}) FOR SHARE`;
  if (rows.length !== unik.length) throw new BbaBarangTidakDikenalError();
}

/** L68 soft-FK: validasi & selesaikan struktur kategori 2 tingkat + kelompok_kib di dalam transaksi. */
export async function selesaikanKategori(
  q: Penanya,
  input: InfoKategoriItem,
): Promise<{
  terisi: boolean;
  kategori_id: number | null;
  jenis_kategori_id: number | null;
  kategori: string | null;
  jenis_kategori: string | null;
  kode_rekening: string | null;
  kelompok_kib: string | null;
  kategori_aset: string | null;
}> {
  const adaField =
    input.kategori_id !== undefined ||
    input.jenis_kategori_id !== undefined ||
    input.kategori !== undefined ||
    input.jenis_kategori !== undefined ||
    input.kelompok_kib !== undefined ||
    input.kategori_aset !== undefined;
  if (!adaField) {
    return {
      terisi: false,
      kategori_id: null,
      jenis_kategori_id: null,
      kategori: null,
      jenis_kategori: null,
      kode_rekening: null,
      kelompok_kib: null,
      kategori_aset: null,
    };
  }

  let kategori_id: number | null = null;
  let jenis_kategori_id: number | null = null;
  let kategori: string | null = null;
  let jenis_kategori: string | null = input.jenis_kategori?.trim() || null;
  let kode_rekening: string | null = input.kode_rekening?.trim() || null;
  let kelompok_kib: string | null = input.kelompok_kib?.trim() || null;
  const lama = input.kategori_aset?.trim() || null;

  if (input.jenis_kategori_id) {
    const rows = await q`
      SELECT k.id, k.kategori_id, i.nama AS kategori_nama, k.nama AS jenis_nama, k.kode_rekening, k.kelompok_kib
        FROM bba_kategori_aset k
        JOIN bba_kategori_induk i ON i.id = k.kategori_id
       WHERE k.id = ${input.jenis_kategori_id}
       LIMIT 1 FOR SHARE
    ` as Array<Record<string, unknown>>;
    if (rows.length === 0) {
      throw new BbaKategoriTidakDikenalError('Jenis kategori tidak ditemukan — mungkin baru saja dihapus. Pilih ulang jenis kategorinya.');
    }
    const r = rows[0];
    if (input.kategori_id && Number(r.kategori_id) !== input.kategori_id) {
      throw new BbaKategoriTidakDikenalError('Jenis kategori tidak sesuai dengan kategori induk yang dipilih.');
    }
    kategori_id = Number(r.kategori_id);
    kategori = String(r.kategori_nama);
    jenis_kategori_id = Number(r.id);
    jenis_kategori = String(r.jenis_nama);
    if (input.kode_rekening === undefined) kode_rekening = r.kode_rekening ? String(r.kode_rekening) : null;
    if (input.kelompok_kib === undefined) kelompok_kib = r.kelompok_kib ? String(r.kelompok_kib) : null;
  } else if (input.kategori_id) {
    const rows = await q`SELECT id, nama FROM bba_kategori_induk WHERE id = ${input.kategori_id} LIMIT 1 FOR SHARE` as Array<Record<string, unknown>>;
    if (rows.length === 0) throw new BbaKategoriTidakDikenalError('Kategori induk tidak ditemukan di Master Kategori.');
    kategori_id = Number(rows[0].id);
    kategori = String(rows[0].nama);
  } else if (input.kategori?.trim()) {
    const rows = await q`SELECT id, nama FROM bba_kategori_induk WHERE LOWER(TRIM(nama)) = LOWER(TRIM(${input.kategori.trim()})) LIMIT 1 FOR SHARE` as Array<Record<string, unknown>>;
    if (rows.length === 0) throw new BbaKategoriTidakDikenalError(`Kategori "${input.kategori.trim()}" tidak ditemukan di Master Kategori.`);
    kategori_id = Number(rows[0].id);
    kategori = String(rows[0].nama);
  } else if (lama) {
    const cocokJenis = await q`
      SELECT k.id, k.kategori_id, i.nama AS kategori_nama, k.nama AS jenis_nama, k.kode_rekening, k.kelompok_kib
        FROM bba_kategori_aset k
        JOIN bba_kategori_induk i ON i.id = k.kategori_id
       WHERE LOWER(TRIM(k.nama)) = LOWER(TRIM(${lama}))
       ORDER BY (LOWER(TRIM(i.nama)) = 'modal') DESC, k.id ASC
       LIMIT 1 FOR SHARE
    ` as Array<Record<string, unknown>>;
    if (cocokJenis.length > 0) {
      const r = cocokJenis[0];
      kategori_id = Number(r.kategori_id);
      kategori = String(r.kategori_nama);
      jenis_kategori_id = Number(r.id);
      jenis_kategori = String(r.jenis_nama);
      if (input.kode_rekening === undefined) kode_rekening = r.kode_rekening ? String(r.kode_rekening) : null;
      if (input.kelompok_kib === undefined) kelompok_kib = r.kelompok_kib ? String(r.kelompok_kib) : null;
    } else if (KATEGORI_LAMA_KIB.has(lama.toUpperCase())) {
      const modalRow = await q`SELECT id, nama FROM bba_kategori_induk WHERE LOWER(TRIM(nama)) = 'modal' LIMIT 1 FOR SHARE` as Array<Record<string, unknown>>;
      kategori_id = modalRow.length ? Number(modalRow[0].id) : null;
      kategori = modalRow.length ? String(modalRow[0].nama) : 'Modal';
      jenis_kategori = lama;
      kelompok_kib = kelompok_kib || lama.toUpperCase();
    } else {
      // Nilai bebas lama (mis. 'ALKES' di data/uji kompatibilitas) dipertahankan apa adanya.
      return {
        terisi: true,
        kategori_id: null,
        jenis_kategori_id: null,
        kategori: null,
        jenis_kategori: null,
        kode_rekening,
        kelompok_kib: null,
        kategori_aset: lama.slice(0, 64),
      };
    }
  }

  // Jika induk terisi + jenis_kategori dikirim sebagai teks tanpa jenis_kategori_id, tautkan bila ada yang cocok namanya.
  if (kategori_id && !jenis_kategori_id && jenis_kategori) {
    const m = await q`
      SELECT id, nama, kode_rekening, kelompok_kib
        FROM bba_kategori_aset
       WHERE kategori_id = ${kategori_id} AND LOWER(TRIM(nama)) = LOWER(TRIM(${jenis_kategori}))
       ORDER BY id ASC LIMIT 1 FOR SHARE
    ` as Array<Record<string, unknown>>;
    if (m.length > 0) {
      jenis_kategori_id = Number(m[0].id);
      jenis_kategori = String(m[0].nama);
      if (input.kode_rekening === undefined && !kode_rekening) kode_rekening = m[0].kode_rekening ? String(m[0].kode_rekening) : null;
      if (input.kelompok_kib === undefined && !kelompok_kib) kelompok_kib = m[0].kelompok_kib ? String(m[0].kelompok_kib) : null;
    }
  }

  const adalahKatModal = kategori?.toLowerCase() === 'modal';
  if (!adalahKatModal) {
    kelompok_kib = null;
  } else {
    if (!kelompok_kib) {
      kelompok_kib = deteksiKelompokKib(kode_rekening, jenis_kategori, await daftarKelompokKib(q));
    }
    if (kelompok_kib) {
      const kibRow = await q`SELECT nama FROM bba_kelompok_kib WHERE LOWER(TRIM(nama)) = LOWER(TRIM(${kelompok_kib})) LIMIT 1 FOR SHARE` as Array<Record<string, unknown>>;
      if (kibRow.length === 0) {
        throw new BbaKategoriTidakDikenalError(`Kelompok KIB "${kelompok_kib}" tidak ditemukan di Master Kategori.`);
      }
      kelompok_kib = String(kibRow[0].nama);
    }
  }

  const kategori_aset = (kelompok_kib || jenis_kategori || kategori || lama || null)?.slice(0, 64) || null;
  return { terisi: true, kategori_id, jenis_kategori_id, kategori, jenis_kategori, kode_rekening, kelompok_kib, kategori_aset };
}

/** Pakai barang yang bernama sama (kolasi ci) atau buat baru — dalam transaksi pemanggil. */
async function barangDariNama(
  q: Penanya,
  namaMentah: string,
  userId: number,
  bawaan: InfoKategoriItem & { satuan?: string | null } = {},
): Promise<number> {
  const nama = rapikanNamaBarang(namaMentah);
  const kat = await selesaikanKategori(q, bawaan);
  const res = await q`
    INSERT INTO bba_barang (nama, kategori_aset, kategori_id, jenis_kategori_id, kategori, jenis_kategori, kode_rekening, kelompok_kib, satuan, created_by)
    VALUES (${nama}, ${kat.kategori_aset || bawaan.kategori_aset || null}, ${kat.kategori_id}, ${kat.jenis_kategori_id},
            ${kat.kategori}, ${kat.jenis_kategori}, ${bawaan.kode_rekening?.trim() || kat.kode_rekening}, ${kat.kelompok_kib},
            ${bawaan.satuan || null}, ${userId})
    ON DUPLICATE KEY UPDATE id = LAST_INSERT_ID(id)
  ` as unknown as Array<{ insertId: number }>;
  return Number(res[0]?.insertId ?? 0);
}

/** `undefined` = jangan sentuh, `null` = lepas, angka = barang terpilih/baru. Dipakai juga kartu aset (bba-aset.ts). */
export async function tentukanBarang(
  q: Penanya,
  input: { barang_id?: number | null; barang_baru?: string | null; satuan?: string | null } & InfoKategoriItem,
  userId: number,
): Promise<number | null | undefined> {
  if (input.barang_baru) return barangDariNama(q, input.barang_baru, userId, input);
  if (input.barang_id) { await pastikanBarang(q, [input.barang_id]); return input.barang_id; }
  return input.barang_id === null ? null : undefined;
}

export async function createAset(input: BbaCreateInput, userId: number): Promise<{ id: number; canonical_id: string }> {
  return withTransaction(async ({ tx, conn }) => {
    const kat = await selesaikanKategori(tx, {
      kategori_id: input.kategori_id,
      jenis_kategori_id: input.jenis_kategori_id,
      kategori: input.kategori,
      jenis_kategori: input.jenis_kategori,
      kode_rekening: input.kode_rekening,
      kelompok_kib: input.kelompok_kib,
      kategori_aset: input.kategori_aset,
    });
    const kodeRek = input.kode_rekening !== undefined ? (input.kode_rekening?.trim() || null) : kat.kode_rekening;
    const barangId = (await tentukanBarang(tx, {
      barang_id: input.barang_id,
      barang_baru: input.barang_baru,
      satuan: input.satuan,
      ...(kat.terisi ? {
        kategori_id: kat.kategori_id,
        jenis_kategori_id: kat.jenis_kategori_id,
        kategori: kat.kategori,
        jenis_kategori: kat.jenis_kategori,
        kode_rekening: kodeRek,
        kelompok_kib: kat.kelompok_kib,
        kategori_aset: kat.kategori_aset,
      } : { kategori_aset: input.kategori_aset, kode_rekening: kodeRek }),
    }, userId)) ?? null;
    const res = await tx`
      INSERT INTO buku_besar_aset
        (canonical_id, tahun_anggaran, kode_rekening, uraian, kategori_aset, kategori_id, jenis_kategori_id, kategori, jenis_kategori, kelompok_kib,
         barang_id, jenis_rencana, alasan, sumber_anggaran, vol, satuan, harga, nilai_rencana, status, penanggung_jawab, keterangan, created_by, updated_by)
      VALUES
        ('', ${input.tahun_anggaran}, ${kodeRek}, ${input.uraian}, ${kat.terisi ? kat.kategori_aset : (input.kategori_aset ?? null)},
         ${kat.kategori_id}, ${kat.jenis_kategori_id}, ${kat.kategori}, ${kat.jenis_kategori}, ${kat.kelompok_kib},
         ${barangId}, ${input.jenis_rencana ?? null}, ${input.alasan || null}, ${input.sumber_anggaran},
         ${input.vol}, ${input.satuan ?? null}, ${input.harga}, ${input.vol * input.harga}, 'DIRENCANAKAN', ${input.penanggung_jawab ?? null}, ${input.keterangan ?? null}, ${userId}, ${userId})
    ` as unknown as Array<{ insertId: number }>;
    const id = Number(res[0]?.insertId ?? 0);
    // canonical_id atomik dari AUTO_INCREMENT id (tanpa race MAX+1):
    const canonical_id = `BBA-${String(id).padStart(6, '0')}`;
    await tx`UPDATE buku_besar_aset SET canonical_id = ${canonical_id} WHERE id = ${id}`;
    if (input.referensi?.length) await gantiReferensi(tx, conn, id, input.referensi);
    if (input.aset_sasaran?.length) await gantiSasaran(tx, conn, id, input.aset_sasaran);
    return { id, canonical_id };
  });
}

function assertCas(res: unknown): void {
  const affected = (res as Array<{ affectedRows?: number }>)[0]?.affectedRows ?? 0;
  if (affected !== 1) throw new BbaVersionConflictError();
}

// Baris asal-usulan: sumber kebenaran = usulan_items → field inti terkunci (CONCEPT-import-usulan §7c).
function assertUsulanEditable(cur: BbaRow, input: BbaUpdateInput): void {
  if (cur.origin !== 'USULAN') return;
  if (input.uraian !== undefined && input.uraian !== cur.uraian)
    throw new BbaUsulanLockedError('Uraian baris asal usulan terkunci (sumber: Usulan Kebutuhan).');
  if (input.vol !== undefined && input.vol !== cur.vol)
    throw new BbaUsulanLockedError('Volume baris asal usulan terkunci (sumber: Usulan Kebutuhan).');
  if (input.harga !== undefined && input.harga !== cur.harga)
    throw new BbaUsulanLockedError('Harga baris asal usulan terkunci (sumber: Usulan Kebutuhan).');
}

/** Data item + referensi + tautan barang. Status tidak lewat sini — `ubahStatusProses` & penerimaan (§5.2, Tahap E). */
export async function updateAset(input: BbaUpdateInput, userId: number): Promise<void> {
  const cur = await getAsetById(input.id);
  if (!cur) throw new BbaNotFoundError();
  assertUsulanEditable(cur, input);
  // §10 butir 7. Status & referensi tersimpan dibaca di luar kunci, tapi keduanya hanya berubah
  // lewat jalur yang menaikkan `version` — bacaan basi berakhir 409 di CAS di bawah.
  if (input.referensi !== undefined && referensiBeku(cur.status)
      && !referensiSama(isianReferensi(input.referensi), await listReferensi(input.id))) {
    throw new BbaReferensiBekuError(cur.status);
  }
  // Isian yang sama tetap diterima: modal mengirim jenis tiap Simpan.
  if (sasaranBeku(cur.status)) {
    const jenisBerubah = input.jenis_rencana !== undefined && (input.jenis_rencana ?? null) !== (cur.jenis_rencana ?? null);
    const sasaranLama = input.aset_sasaran === undefined ? [] : (await listSasaran(input.id)).map(s => s.id).sort((a, b) => a - b);
    const sasaranBerubah = input.aset_sasaran !== undefined && [...input.aset_sasaran].sort((a, b) => a - b).join() !== sasaranLama.join();
    if (jenisBerubah || sasaranBerubah) throw new BbaSasaranBekuError(cur.status);
  }
  // A2: vol rencana tidak boleh turun di bawah realisasi tersimpan ("5/2 unit")
  const volBaru = input.vol ?? cur.vol;
  if (volBaru < cur.vol_realisasi) throw new BbaRealisasiRangeError(cur.vol_realisasi, volBaru);
  // A3: status tersimpan harus tetap konsisten dgn vol baru (REALISASI_PENUH ⇒ unit realisasi = vol)
  assertStatusConsistent(cur.status, volBaru, cur.vol_realisasi, cur.nilai_realisasi);
  // nilai_rencana USULAN = nominal putusan (bisa ≠ vol×harga) → jangan dihitung ulang.
  const nilaiRencana = cur.origin === 'USULAN' ? cur.nilai_rencana : volBaru * (input.harga ?? cur.harga);
  // A5: undefined = pertahankan, null = kosongkan — jangan dilipat ke COALESCE. version CAS (L48).
  let set = sql`nilai_rencana = ${nilaiRencana}, version = version + 1, updated_by = ${userId}`;
  if (input.kode_rekening !== undefined)    set = sql`${set}, kode_rekening = ${input.kode_rekening?.trim() || null}`;
  if (input.uraian !== undefined)           set = sql`${set}, uraian = ${input.uraian}`;
  if (input.sumber_anggaran !== undefined)  set = sql`${set}, sumber_anggaran = ${input.sumber_anggaran}`;
  if (input.vol !== undefined)              set = sql`${set}, vol = ${input.vol}`;
  if (input.satuan !== undefined)           set = sql`${set}, satuan = ${input.satuan}`;
  if (input.harga !== undefined)            set = sql`${set}, harga = ${input.harga}`;
  if (input.penanggung_jawab !== undefined) set = sql`${set}, penanggung_jawab = ${input.penanggung_jawab}`;
  if (input.keterangan !== undefined)       set = sql`${set}, keterangan = ${input.keterangan}`;
  if (input.jenis_rencana !== undefined)    set = sql`${set}, jenis_rencana = ${input.jenis_rencana}`;
  if (input.alasan !== undefined)           set = sql`${set}, alasan = ${input.alasan || null}`;
  // Referensi & tautan barang ikut Simpan item yang SAMA (satu tombol, satu transaksi, satu CAS — §4.1/§5.1/L78).
  // CAS gagal → barang baru yang barusan dibuat ikut batal (rollback).
  await withTransaction(async ({ tx, conn }) => {
    // Kategori dikunci (FOR SHARE) SEBELUM baris item: urutan master → pemakai sama dengan hapus/ubah jenis kategori.
    const kat = await selesaikanKategori(tx, {
      kategori_id: input.kategori_id,
      jenis_kategori_id: input.jenis_kategori_id,
      kategori: input.kategori,
      jenis_kategori: input.jenis_kategori,
      kode_rekening: input.kode_rekening,
      kelompok_kib: input.kelompok_kib,
      kategori_aset: input.kategori_aset,
    });
    // Versi diperiksa di bawah kunci: modal basi (mis. barangnya baru digabung orang lain)
    // harus dapat 409 lalu memuat ulang, bukan "barang tidak ditemukan" — dan tanpa sempat membuat barang.
    const kini = await tx`SELECT version FROM buku_besar_aset WHERE id = ${input.id} FOR UPDATE` as Array<{ version: number }>;
    if (Number(kini[0]?.version) !== input.expected_version) throw new BbaVersionConflictError();
    // Modal/bukan menentukan antrean Buku Aset: sesudah barang diterima, berpindah sisi membuat unit yang
    // menunggu register lenyap dari antrean (atau muncul untuk belanja habis pakai).
    if (kat.terisi && sasaranBeku(cur.status) && adalahModal(kat) !== adalahModal(cur)) {
      throw new BbaKategoriBekuError(cur.status, adalahModal(cur));
    }
    let setKat = set;
    if (kat.terisi) {
      setKat = sql`${setKat}, kategori_id = ${kat.kategori_id}, jenis_kategori_id = ${kat.jenis_kategori_id},
        kategori = ${kat.kategori}, jenis_kategori = ${kat.jenis_kategori}, kelompok_kib = ${kat.kelompok_kib},
        kategori_aset = ${kat.kategori_aset}`;
      if (input.kode_rekening === undefined && kat.kode_rekening !== null) {
        setKat = sql`${setKat}, kode_rekening = ${kat.kode_rekening}`;
      }
    }
    const barangId = await tentukanBarang(tx, {
      barang_id: input.barang_id,
      barang_baru: input.barang_baru,
      satuan: input.satuan ?? cur.satuan,
      ...(kat.terisi ? {
        kategori_id: kat.kategori_id,
        jenis_kategori_id: kat.jenis_kategori_id,
        kategori: kat.kategori,
        jenis_kategori: kat.jenis_kategori,
        kode_rekening: input.kode_rekening !== undefined ? (input.kode_rekening?.trim() || null) : (kat.kode_rekening ?? cur.kode_rekening),
        kelompok_kib: kat.kelompok_kib,
        kategori_aset: kat.kategori_aset,
      } : {
        kategori_id: cur.kategori_id,
        jenis_kategori_id: cur.jenis_kategori_id,
        kategori: cur.kategori,
        jenis_kategori: cur.jenis_kategori,
        kode_rekening: input.kode_rekening ?? cur.kode_rekening,
        kelompok_kib: cur.kelompok_kib,
        kategori_aset: cur.kategori_aset,
      }),
    }, userId);
    const setAkhir = barangId === undefined ? setKat : sql`${setKat}, barang_id = ${barangId}`;
    const res = await tx`
      UPDATE buku_besar_aset SET ${setAkhir}
      WHERE id = ${input.id} AND version = ${input.expected_version}
    `;
    assertCas(res);
    if (input.referensi !== undefined) await gantiReferensi(tx, conn, input.id, input.referensi);
    if (input.aset_sasaran !== undefined) await gantiSasaran(tx, conn, input.id, input.aset_sasaran);
  });
}

/**
 * Modal Proses (§7.4): Direncanakan ⇄ Dalam Proses ⇄ Tidak Terealisasi. Angka realisasi TIDAK lewat sini —
 * turunan Σ penerimaan (lib/data/bba-penerimaan.ts). Penerimaan dihitung di bawah kunci baris yang sama
 * dengan `catatPenerimaan`, jadi "belum ada yang diterima" tidak bisa basi di sela pemeriksaan & UPDATE.
 */
export async function ubahStatusProses(input: BbaProsesInput, userId: number): Promise<void> {
  // L82: batas "tidak sesudah hari ini" di layar hanya atribut `max` isian tanggal.
  if (input.status === 'DIPROSES' && input.tgl_proses && input.tgl_proses > tanggalHariIniWIB())
    throw new BbaStatusMismatchError('Tanggal pesan/kontrak tidak boleh sesudah hari ini.');
  await withTransaction(async ({ tx, conn }) => {
    const ada = await tx`SELECT id FROM buku_besar_aset WHERE id = ${input.id} FOR UPDATE`;
    if (ada.length === 0) throw new BbaNotFoundError();
    const cur = mapRow((await tx`SELECT ${SELECT_COLS} ${FROM_JOIN} WHERE b.id = ${input.id}` as Record<string, unknown>[])[0]);
    if (cur.version !== input.expected_version) throw new BbaVersionConflictError();
    const n = await tx`SELECT COUNT(*) AS n FROM bba_penerimaan WHERE rencana_id = ${input.id}` as Array<{ n: number }>;
    const alasan = alasanTolakProses(cur, input.status, Number(n[0]?.n ?? 0));
    if (alasan) throw new BbaStatusMismatchError(alasan);
    // tgl_proses = tanggal pesan/kontrak: diisi saat DIPROSES, dikosongkan bila pesanan batal (kembali
    // Direncanakan), dibiarkan apa adanya saat tidak terealisasi — jejak "dipesan kapan" tidak hilang.
    const tglProses = input.status === 'DIPROSES' ? (input.tgl_proses ?? cur.tgl_proses ?? null)
      : input.status === 'DIRENCANAKAN' ? null : cur.tgl_proses;
    await tx`
      UPDATE buku_besar_aset SET vol_realisasi = 0, nilai_realisasi = 0, tgl_realisasi = NULL, tgl_proses = ${tglProses},
        status = ${input.status}, version = version + 1, updated_by = ${userId}
      WHERE id = ${input.id}
    `;
    // Tautan usulan selama ini hanya dibaca lewat JOIN (isi awal slot referensi). Begitu
    // referensinya beku, tautan itu ditulis jadi referensi tersimpan — kalau tidak, ia ikut
    // berubah/hilang bersama usulannya, padahal itulah yang dibandingkan saat membeli (§15).
    if (referensiBeku(input.status) && !referensiBeku(cur.status)) await bekukanTautanUsulan(tx, conn, cur);
  });
}

/** Dipanggil di transaksi yang memegang kunci rencana, saat ia keluar dari Direncanakan. */
export async function bekukanTautanUsulan(q: Penanya, conn: mysql.PoolConnection, r: Pick<BbaRow, 'id' | 'tautan_usulan'>): Promise<void> {
  if (r.tautan_usulan.length === 0) return;
  const ada = await q`SELECT COUNT(*) AS n FROM bba_referensi_harga WHERE aset_id = ${r.id}` as Array<{ n: number }>;
  if (Number(ada[0]?.n ?? 0) === 0) await tulisReferensi(q, conn, r.id, slotDariUsulan(r.tautan_usulan));
}

/** §10 butir 7: hanya rencana yang belum diproses & tanpa bukti. Ditolak = BbaRiwayatTerkunciError. */
export async function deleteAset(id: number): Promise<boolean> {
  return withTransaction(async ({ tx }) => {
    // Kunci baris yang sama dengan `tambahBukti` (FOR UPDATE) dan CAS `ubahStatusProses`/penerimaan — bukti
    // atau status proses yang masuk di sela pemeriksaan & DELETE menunggu, tidak menyalip.
    const r = await tx`SELECT status FROM buku_besar_aset WHERE id = ${id} FOR UPDATE` as Array<{ status: BbaStatus }>;
    if (r.length === 0) return false;
    const bukti = await tx`SELECT COUNT(*) AS n FROM bba_lampiran WHERE aset_id = ${id}` as Array<{ n: number }>;
    const alasan = alasanTakBisaHapus(r[0].status, Number(bukti[0]?.n ?? 0));
    if (alasan) throw new BbaRiwayatTerkunciError(alasan);
    const res = await tx`DELETE FROM buku_besar_aset WHERE id = ${id}` as unknown as Array<{ affectedRows?: number }>;
    return (res[0]?.affectedRows ?? 0) > 0;
  });
}

// ─── Tanda anggaran & saran tahun lalu (Tahap D buku aset, §7.4/§14) ────────

type BarisAnggaran = {
  id: number; canonical_id: string; status: BbaStatus; anggaran: Anggaran; usulan_keputusan: string | null; version: number;
  barang_id: number | null; jenis_rencana: JenisRencana | null; alasan: string | null; jumlah_sasaran: number; sasaran_tersedia: boolean;
};

/**
 * Semua-atau-tidak. Keputusan per item (lembar keputusan) atau satu untuk semua (bentuk lama). Versi tiap
 * rencana diperiksa di bawah kunci (L77) dan dinaikkan — modal item yang sedang terbuka atas rencana itu dapat
 * 409, tidak menimpa tanda yang baru dipasang. Volume & nilai yang didanai = volume & nilai rencana saat ditandai.
 */
export async function tandaiAnggaran(input: AnggaranInput, userId: number): Promise<{ ditandai: number; tetap: number; per: Record<Anggaran, number> }> {
  return withTransaction(async ({ tx }) => {
    const ids = input.item.map(x => x.id);
    // Aset sasaran dihitung di bawah kunci baris rencana — Simpan item menulis bba_rencana_aset di bawah kunci yang sama.
    const rows = (await tx`
      SELECT b.id, b.canonical_id, b.status, b.anggaran, b.usulan_keputusan, b.version, b.barang_id, b.jenis_rencana, b.alasan,
        (SELECT COUNT(*) FROM bba_rencana_aset ra WHERE ra.rencana_id = b.id) AS jumlah_sasaran, ${SQL_SASARAN_TERSEDIA} AS sasaran_tersedia
      FROM buku_besar_aset b WHERE b.id IN (${ids}) FOR UPDATE OF b
    ` as Array<Record<string, unknown>>).map(r => ({ ...r, id: Number(r.id), version: Number(r.version), barang_id: r.barang_id == null ? null : Number(r.barang_id),
      jumlah_sasaran: Number(r.jumlah_sasaran ?? 0), sasaran_tersedia: Number(r.sasaran_tersedia ?? 0) === 1, alasan: (r.alasan as string | null) ?? null }) as BarisAnggaran);
    if (rows.length !== ids.length) throw new BbaNotFoundError();
    const per = new Map(rows.map(r => [r.id, r]));
    if (input.item.some(x => per.get(x.id)!.version !== x.expected_version)) throw new BbaVersionConflictError();
    const tujuan = new Map(input.item.map(x => [x.id, (x.anggaran ?? input.anggaran)!]));
    // L82: syarat "boleh didanai" juga di sini, bukan hanya di lembar keputusan. Hanya perpindahan KE Didanai yang
    // diperiksa; referensi dibaca sesudah baris rencananya dikunci (Simpan item menulis referensi di bawah kunci yang sama).
    const keDanai = rows.filter(r => tujuan.get(r.id) === 'DIDANAI' && r.anggaran !== 'DIDANAI').map(r => r.id);
    const berharga = new Map(keDanai.length ? (await tx`
      SELECT aset_id, COUNT(*) AS n FROM bba_referensi_harga WHERE aset_id IN (${keDanai}) AND harga > 0 GROUP BY aset_id
    ` as Array<{ aset_id: number; n: number }>).map(x => [Number(x.aset_id), Number(x.n)]) : []);
    const alasan = rows.flatMap(r => {
      if (!bolehDitandai(r)) return [`${r.canonical_id}: usulan ditolak — catatan sejarah, tidak ditandai.`];
      const a = alasanTakBisaUbahAnggaran(r.status, r.anggaran, tujuan.get(r.id)!);
      if (a) return [`${r.canonical_id}: ${a}`];
      if (!keDanai.includes(r.id)) return [];
      const kurang = semuaKurang({ barang_id: r.barang_id, jenis_rencana: r.jenis_rencana, jumlah_sasaran: r.jumlah_sasaran, sasaran_tersedia: r.sasaran_tersedia, alasan: r.alasan, ref: { berharga: berharga.get(r.id) ?? 0 } });
      return kurang.length ? [`${r.canonical_id}: belum bisa didanai — ${kurang.map(k => KALIMAT_KURANG[k]).join(', ')}.`] : [];
    });
    if (alasan.length) throw new BbaAnggaranError(alasan);
    const jumlah: Record<Anggaran, number> = { BELUM: 0, DIDANAI: 0, TIDAK_DIDANAI: 0 };
    const pada = waktuSekarangWIB();
    for (const anggaran of ANGGARAN) {
      const ubah = rows.filter(r => tujuan.get(r.id) === anggaran && r.anggaran !== anggaran).map(r => r.id);
      if (ubah.length === 0) continue;
      jumlah[anggaran] = ubah.length;
      const didanai = anggaran === 'DIDANAI';
      await tx`
        UPDATE buku_besar_aset SET anggaran = ${anggaran},
          anggaran_vol = ${didanai ? sql`vol` : null}, anggaran_nilai = ${didanai ? sql`nilai_rencana` : null},
          anggaran_pada = ${pada}, anggaran_oleh = ${userId}, version = version + 1, updated_by = ${userId}
        WHERE id IN (${ubah})
      `;
    }
    const ditandai = jumlah.BELUM + jumlah.DIDANAI + jumlah.TIDAK_DIDANAI;
    return { ditandai, tetap: rows.length - ditandai, per: jumlah };
  });
}

export class BbaSalinError extends Error {
  constructor(public alasan: string[]) { super(alasan.length === 1 ? alasan[0] : `${alasan.length} rencana tidak bisa disalin: ${alasan.slice(0, 3).join(' ')}`); this.name = 'BbaSalinError'; }
}

const sumberSalin = (tahun: number) => sql`b.tahun_anggaran = ${tahun - 1} AND b.anggaran = 'TIDAK_DIDANAI' AND (b.usulan_keputusan IS NULL OR b.usulan_keputusan <> 'DITOLAK')`;

/** Saran di daftar Rencana tahun T: rencana T-1 yang tidak didanai dan belum disalin ke T. */
export async function saranTahunLaluList(tahun: number, q: Penanya = sql): Promise<BbaRow[]> {
  const rows = await q`
    SELECT ${SELECT_COLS} ${FROM_JOIN} WHERE ${sumberSalin(tahun)}
      AND NOT EXISTS (SELECT 1 FROM buku_besar_aset x WHERE x.tahun_anggaran = ${tahun} AND (x.asal_rencana_id = b.id OR x.canonical_id = b.canonical_id))
    ORDER BY b.canonical_id LIMIT 500
  ` as Record<string, unknown>[];
  return rows.map(mapRow);
}

/**
 * Salin rencana tahun lalu yang tidak didanai ke tahun `tahun`: canonical_id SAMA (identitas lintas-
 * tahun), jenis/alasan/barang/angka/referensi (tanggal cek lama — kelihatan perlu dicek ulang) dan aset
 * sasaran yang masih aktif ikut; tanda anggaran mulai dari BELUM. Yang sudah pernah disalin dilewati.
 * Rencana asal-usulan disalin sebagai rencana biasa (usulan_item_id unik milik baris asalnya).
 */
export async function salinTahunLalu(input: SalinTahunLaluInput, userId: number): Promise<{ disalin: number; dilewati: number }> {
  return withTransaction(async ({ tx, conn }) => {
    // Kunci baris asal DULU (L84): salinan berbarengan menunggu, lalu membaca salinan yang sudah ada sesudahnya.
    const asal = await tx`SELECT id FROM buku_besar_aset WHERE id IN (${input.ids}) FOR UPDATE` as Array<{ id: number }>;
    if (asal.length !== input.ids.length) throw new BbaNotFoundError();
    const sah = new Map((await saranTahunLaluList(input.tahun, tx)).map(r => [r.id, r]));
    const semua = (await tx`SELECT ${SELECT_COLS} ${FROM_JOIN} WHERE b.id IN (${input.ids})` as Record<string, unknown>[]).map(mapRow);
    const tolak = semua.filter(r => !sah.has(r.id) && !(r.tahun_anggaran === input.tahun - 1 && r.anggaran === 'TIDAK_DIDANAI'))
      .map(r => `${r.canonical_id}: bukan rencana ${input.tahun - 1} yang tidak didanai.`);
    if (tolak.length) throw new BbaSalinError(tolak);
    const salin = semua.filter(r => sah.has(r.id));
    if (salin.length === 0) return { disalin: 0, dilewati: semua.length };
    await bulkInsert('buku_besar_aset', [
      'canonical_id', 'tahun_anggaran', 'origin', 'sub_bidang', 'kode_rekening', 'uraian', 'kategori_aset',
      'kategori_id', 'jenis_kategori_id', 'kategori', 'jenis_kategori', 'kelompok_kib', 'barang_id',
      'jenis_rencana', 'alasan', 'sumber_anggaran', 'vol', 'satuan', 'harga', 'nilai_rencana', 'status', 'anggaran',
      'penanggung_jawab', 'keterangan', 'asal_rencana_id', 'created_by', 'updated_by',
    ], salin.map(r => [
      r.canonical_id, input.tahun, 'MANUAL', r.sub_bidang, r.kode_rekening, r.uraian, r.kategori_aset,
      r.kategori_id, r.jenis_kategori_id, r.kategori, r.jenis_kategori, r.kelompok_kib, r.barang_id,
      r.jenis_rencana, r.alasan, r.sumber_anggaran, r.vol, r.satuan, r.harga, r.vol * r.harga, 'DIRENCANAKAN', 'BELUM',
      r.penanggung_jawab, r.keterangan, r.id, userId, userId,
    ]), conn);
    const ids = salin.map(r => r.id);
    await tx`
      INSERT INTO bba_referensi_harga (aset_id, urutan, sumber, nama_penyedia, merk_tipe, url, harga, tgl_cek, file_id, penawaran_item_id)
      SELECT n.id, r.urutan, r.sumber, r.nama_penyedia, r.merk_tipe, r.url, r.harga, r.tgl_cek, r.file_id, r.penawaran_item_id
      FROM bba_referensi_harga r JOIN buku_besar_aset n ON n.asal_rencana_id = r.aset_id AND n.tahun_anggaran = ${input.tahun}
      WHERE r.aset_id IN (${ids})
    `;
    // Rencana asal-usulan yang belum pernah menyimpan referensi: tautan usulannya (selama ini dibaca
    // lewat JOIN) ditulis jadi referensi salinan — salinan tidak lagi tertaut ke usulannya.
    const punyaRef = new Set((await tx`SELECT DISTINCT aset_id FROM bba_referensi_harga WHERE aset_id IN (${ids})` as Array<{ aset_id: number }>).map(x => Number(x.aset_id)));
    const baru = new Map((await tx`SELECT id, asal_rencana_id FROM buku_besar_aset WHERE tahun_anggaran = ${input.tahun} AND asal_rencana_id IN (${ids})` as Array<{ id: number; asal_rencana_id: number }>)
      .map(x => [Number(x.asal_rencana_id), Number(x.id)]));
    const dariUsulan = salin.filter(r => !punyaRef.has(r.id) && r.tautan_usulan.length > 0)
      .flatMap(r => slotDariUsulan(r.tautan_usulan).map((s, i) => [baru.get(r.id), i + 1, s.sumber, null, null, s.url, null, null, null]));
    await bulkInsert('bba_referensi_harga', KOLOM_REFERENSI, dariUsulan, conn);
    await tx`
      INSERT INTO bba_rencana_aset (rencana_id, aset_id)
      SELECT n.id, ra.aset_id FROM bba_rencana_aset ra
      JOIN buku_besar_aset n ON n.asal_rencana_id = ra.rencana_id AND n.tahun_anggaran = ${input.tahun}
      JOIN bba_aset a ON a.id = ra.aset_id AND a.status = 'AKTIF'
      WHERE ra.rencana_id IN (${ids})
    `;
    return { disalin: salin.length, dilewati: semua.length - salin.length };
  });
}

// ─── Pembelian sebelumnya (§7.7) ─────────────────────────────────────────────

export interface PembelianLalu {
  id: number; canonical_id: string; tahun: number; uraian: string; satuan: string | null;
  vol_realisasi: number; nilai_realisasi: number; harga_satuan: number | null; tgl_realisasi: string | null;
  referensi: ReferensiIsian[]; bukti: BbaBukti[];
  /** Tahap E: yang benar-benar dibeli (salinan saat penerimaan). Kosong untuk realisasi sebelum pencatatan penerimaan. */
  dibeli: DibeliLalu[];
}
/** Register Buku Aset barang yang sama per tahun perolehan — termasuk yang dibeli sebelum PRIMA. */
export interface KibLalu { tahun: number | null; jumlah: number; merk: string[]; baik: number; rusak_ringan: number; rusak_berat: number }

export async function pembelianSebelumnya(barangId: number, kecualiId?: number): Promise<{ prima: PembelianLalu[]; kib: KibLalu[] }> {
  const [items, kib] = await Promise.all([
    queryMany<Record<string, unknown>>(sql`
      SELECT id, canonical_id, tahun_anggaran, uraian, satuan, vol_realisasi, nilai_realisasi, DATE_FORMAT(tgl_realisasi, '%Y-%m-%d') AS tgl_realisasi
      FROM buku_besar_aset
      WHERE barang_id = ${barangId} AND id <> ${kecualiId ?? 0} AND status IN ('REALISASI_PENUH', 'REALISASI_SEBAGIAN') AND vol_realisasi > 0
      ORDER BY tahun_anggaran DESC, tgl_realisasi DESC, id DESC LIMIT ${sqlInt(20)}
    `),
    queryMany<Record<string, unknown>>(sql`
      SELECT tahun_perolehan, COUNT(*) AS n,
             GROUP_CONCAT(DISTINCT NULLIF(TRIM(JSON_UNQUOTE(JSON_EXTRACT(kib, '$.merk_type'))), '') SEPARATOR '|') AS merk,
             SUM(kondisi = 'B') AS b, SUM(kondisi = 'RR') AS rr, SUM(kondisi = 'RB') AS rb
      FROM bba_aset WHERE barang_id = ${barangId} AND status = 'AKTIF'
      GROUP BY tahun_perolehan ORDER BY tahun_perolehan DESC LIMIT ${sqlInt(30)}
    `),
  ]);
  const ids = items.map(r => Number(r.id));
  const [refRows, buktiPer, dibeliRows] = ids.length ? await Promise.all([
    queryMany<Record<string, unknown>>(sql`
      SELECT aset_id, sumber, nama_penyedia, merk_tipe, url, harga, DATE_FORMAT(tgl_cek, '%Y-%m-%d') AS tgl_cek, file_id
      FROM bba_referensi_harga WHERE aset_id IN (${ids}) ORDER BY aset_id, urutan, id
    `),
    Promise.all(ids.map(listBukti)),
    queryMany<Record<string, unknown>>(sql`
      SELECT rencana_id, DATE_FORMAT(tgl, '%Y-%m-%d') AS tgl, vol, harga_satuan, merk_tipe, penyedia, url
      FROM bba_penerimaan WHERE rencana_id IN (${ids}) AND pindahan = 0 ORDER BY tgl, id
    `),
  ]) : [[], [], []];
  return {
    prima: items.map((r, i) => {
      const vol = Number(r.vol_realisasi ?? 0), nilai = Number(r.nilai_realisasi ?? 0);
      return {
        id: Number(r.id), canonical_id: String(r.canonical_id ?? ''), tahun: Number(r.tahun_anggaran), uraian: String(r.uraian ?? ''),
        satuan: (r.satuan as string | null) ?? null, vol_realisasi: vol, nilai_realisasi: nilai,
        harga_satuan: vol > 0 ? Math.round(nilai / vol) : null, tgl_realisasi: (r.tgl_realisasi as string | null) ?? null, // sudah teks: DATE_FORMAT
        referensi: refRows.filter(x => Number(x.aset_id) === Number(r.id)).map(x => ({
          sumber: x.sumber as ReferensiIsian['sumber'], nama_penyedia: (x.nama_penyedia as string | null) ?? null, merk_tipe: (x.merk_tipe as string | null) ?? null,
          url: (x.url as string | null) ?? null, harga: x.harga == null ? null : Number(x.harga), tgl_cek: (x.tgl_cek as string | null) ?? null, file_id: (x.file_id as string | null) ?? null,
        })),
        bukti: buktiPer[i] ?? [],
        dibeli: dibeliRows.filter(x => Number(x.rencana_id) === Number(r.id)).map(x => ({
          tgl: (x.tgl as string | null) ?? '', vol: Number(x.vol ?? 0), harga_satuan: Number(x.harga_satuan ?? 0), // tgl sudah teks: DATE_FORMAT
          merk_tipe: (x.merk_tipe as string | null) ?? null, penyedia: (x.penyedia as string | null) ?? null, url: (x.url as string | null) ?? null,
        })),
      };
    }),
    kib: kib.map(r => ({
      tahun: r.tahun_perolehan == null ? null : Number(r.tahun_perolehan), jumlah: Number(r.n ?? 0),
      merk: r.merk ? String(r.merk).split('|').filter(Boolean) : [],
      baik: Number(r.b ?? 0), rusak_ringan: Number(r.rr ?? 0), rusak_berat: Number(r.rb ?? 0),
    })),
  };
}

// ─── Daftar rencana per tahun (Excel, §9) ────────────────────────────────────

export interface RencanaExcel { rows: BbaRow[]; dimiliki: Map<number, Dimiliki>; sasaran: Map<number, string[]> }

export async function rencanaUntukExcel(tahun: number, filter?: SaringKategori): Promise<RencanaExcel> {
  const [rowsRaw, milik, batas, sas] = await Promise.all([
    queryMany<Record<string, unknown>>(sql`SELECT ${SELECT_COLS} ${FROM_JOIN} WHERE b.tahun_anggaran = ${tahun} ORDER BY b.canonical_id`),
    ambilDimiliki(),
    batasCekSekarang(),
    queryMany<Record<string, unknown>>(sql`
      SELECT ra.rencana_id, COALESCE(NULLIF(a.nama, ''), a.nama_resmi) AS nama, a.register
      FROM bba_rencana_aset ra JOIN buku_besar_aset b ON b.id = ra.rencana_id JOIN bba_aset a ON a.id = ra.aset_id
      WHERE b.tahun_anggaran = ${tahun} ORDER BY a.kode_barang, a.register
    `),
  ]);
  const sasaran = new Map<number, string[]>();
  for (const s of sas) {
    const k = Number(s.rencana_id);
    sasaran.set(k, [...(sasaran.get(k) ?? []), `${String(s.nama ?? '')}${s.register ? ` reg. ${s.register}` : ''}`]);
  }
  let rows = rowsRaw.map(mapRow);
  if (filter?.kategori || filter?.jenis_kategori || filter?.kelompok) {
    const daftar = filter.kelompok ? await daftarKelompokKib() : [];
    rows = rows.filter(r => cocokSaringKategori(r, filter, daftar));
  }
  return { rows, dimiliki: ringkasDimilikiPerBarang(milik, batas), sasaran };
}

// ─── Import Belanja Modal dari Usulan Kebutuhan ─────────────────────────────
// Konsep: docs/session/buku-besar-aset/CONCEPT-import-usulan.md.
// Rantai nilai = COALESCE(kasubag → admin → asli): telaah SELALU mengisi admin_qty/harga
// (DITOLAK_ADMIN = nilai asli), kasubag hanya mengisi saat DIREVISI_KASUBAG —
// jadi rantai otomatis berhenti di titik putusan terakhir.
export interface BbaImportCandidate {
  usulan_item_id: number;
  usulan_no: string;
  sub_bidang: string;
  pengusul: string;
  jenis_belanja: string;
  nama_barang: string;
  uraian: string;
  vol: number;
  satuan: string;
  harga: number;
  nilai_rencana: number;
  keputusan: 'DISETUJUI' | 'DITOLAK';
  ditolak_oleh: 'ADMIN' | 'KASUBAG' | 'KABAG' | null;
}

function candidateQuery(tahun: number) {
  return sql`
    SELECT ui.id AS usulan_item_id, ui.no_usulan, ui.sub_bidang, ui.pengusul, ui.jenis_belanja,
           ui.nama_barang, ui.spesifikasi, ui.satuan, ui.status,
           ui.kasubag_putusan, ui.kabag_putusan, ui.kabag_by,
           COALESCE(ui.kasubag_qty,   ui.admin_qty,   ui.qty)       AS vol_final,
           COALESCE(ui.kasubag_harga, ui.admin_harga, ui.harga_est) AS harga_final,
           ui.nominal_disetujui
    FROM usulan_items ui
    JOIN usulan_headers uh ON uh.id = ui.usulan_id
    WHERE ui.jenis_belanja LIKE 'Belanja Modal%'
      AND ui.status IN ('DISETUJUI','DITOLAK','DITOLAK_ADMIN')
      AND uh.tahun_anggaran = ${String(tahun)}
      AND NOT EXISTS (SELECT 1 FROM buku_besar_aset b WHERE b.usulan_item_id = ui.id)
    ORDER BY ui.no_usulan ASC, ui.no_item ASC
  `;
}

function mapCandidate(r: Record<string, unknown>): BbaImportCandidate {
  const status    = String(r.status ?? '');
  const keputusan = status === 'DISETUJUI' ? 'DISETUJUI' as const : 'DITOLAK' as const;
  const ditolak_oleh = status === 'DITOLAK_ADMIN' ? 'ADMIN' as const
    : status !== 'DITOLAK' ? null
    : r.kabag_putusan === 'DITOLAK' ? 'KABAG' as const
    : 'KASUBAG' as const;
  const vol   = Number(r.vol_final ?? 0);
  const harga = Number(r.harga_final ?? 0);
  // Ditolak: nominal_disetujui = 0 → pakai nilai DIUSULKAN di titik tolak (vol×harga), bukan 0.
  const nilai_rencana = keputusan === 'DISETUJUI'
    ? Number(r.nominal_disetujui ?? 0) || vol * harga
    : vol * harga;
  const spesifikasi = r.spesifikasi ? String(r.spesifikasi).trim() : '';
  return {
    usulan_item_id: Number(r.usulan_item_id),
    usulan_no: String(r.no_usulan ?? ''),
    sub_bidang: String(r.sub_bidang ?? ''),
    pengusul: String(r.pengusul ?? ''),
    jenis_belanja: String(r.jenis_belanja ?? ''),
    nama_barang: String(r.nama_barang ?? ''),
    uraian: spesifikasi ? `${String(r.nama_barang ?? '')} — ${spesifikasi}` : String(r.nama_barang ?? ''),
    vol, satuan: String(r.satuan ?? 'unit'), harga, nilai_rencana, keputusan, ditolak_oleh,
  };
}

export async function listImportCandidates(tahun: number): Promise<BbaImportCandidate[]> {
  const rows = await queryMany<Record<string, unknown>>(candidateQuery(tahun));
  return rows.map(mapCandidate);
}

export async function commitImportUsulan(tahun: number, userId: number): Promise<{ inserted: number; tertaut: number }> {
  return withTransaction(async ({ tx, conn }) => {
    // Re-query di dalam transaksi (anti TOCTOU); UNIQUE uq_bba_usulan_item = jaring terakhir.
    const rows = await tx`${candidateQuery(tahun)}` as unknown as Record<string, unknown>[];
    const cands = (rows as Record<string, unknown>[]).map(mapCandidate);
    if (cands.length === 0) return { inserted: 0, tertaut: 0 };
    // §5.1: nama_barang yang (sesudah dirapikan) sama dengan nama barang di Master tertaut
    // otomatis; sisanya NULL — ditautkan lewat spanduk "belum ditautkan". Tidak membuat barang baru.
    const [daftarBarang, modalRows, jenisModalRows] = await Promise.all([
      tx`SELECT id, nama FROM bba_barang FOR SHARE` as Promise<Array<{ id: number; nama: string }>>,
      tx`SELECT id, nama FROM bba_kategori_induk WHERE LOWER(TRIM(nama)) = 'modal' LIMIT 1 FOR SHARE` as Promise<Array<{ id: number; nama: string }>>,
      tx`
        SELECT k.id, k.nama, k.kode_rekening, k.kelompok_kib
        FROM bba_kategori_aset k JOIN bba_kategori_induk i ON i.id = k.kategori_id
        WHERE LOWER(TRIM(i.nama)) = 'modal'
        ORDER BY k.urutan ASC, k.id ASC FOR SHARE
      ` as Promise<Array<{ id: number; nama: string; kode_rekening: string | null; kelompok_kib: string | null }>>,
    ]);
    const kelompokMaster = await daftarKelompokKib(tx);
    const barangList = daftarBarang.map(b => ({ id: Number(b.id), nama: String(b.nama) }));
    const barangPer = cands.map(c => barangBernamaSama(c.nama_barang, barangList)?.id ?? null);
    const modalId = modalRows[0]?.id ? Number(modalRows[0].id) : null;
    const modalNama = modalRows[0]?.nama ? String(modalRows[0].nama) : 'Modal';
    const petakanKategoriUsulan = (c: BbaImportCandidate) => {
      const kibTerdeteksi = deteksiKelompokKib(null, `${c.jenis_belanja} ${c.uraian}`, kelompokMaster);
      const jenisMatch = jenisModalRows.find(j =>
        (kibTerdeteksi && (j.kelompok_kib?.toUpperCase() === kibTerdeteksi || j.nama.toUpperCase() === kibTerdeteksi))
        || j.nama.toLowerCase() === c.jenis_belanja.toLowerCase(),
      );
      const jenisNama = jenisMatch?.nama ?? kibTerdeteksi ?? null;
      const kib = jenisMatch?.kelompok_kib ?? kibTerdeteksi ?? null;
      const kode = jenisMatch?.kode_rekening ?? null;
      const katAset = (kib || jenisNama || modalNama).slice(0, 64);
      return {
        kategori_id: modalId,
        jenis_kategori_id: jenisMatch ? Number(jenisMatch.id) : null,
        kategori: modalNama,
        jenis_kategori: jenisNama,
        kode_rekening: kode,
        kelompok_kib: kib,
        kategori_aset: katAset,
      };
    };
    const katPer = cands.map(petakanKategoriUsulan);
    const { affectedRows } = await bulkInsert('buku_besar_aset', [
      'canonical_id', 'tahun_anggaran', 'origin', 'usulan_item_id', 'usulan_no',
      'usulan_keputusan', 'ditolak_oleh', 'sub_bidang', 'kode_rekening', 'uraian', 'kategori_aset',
      'kategori_id', 'jenis_kategori_id', 'kategori', 'jenis_kategori', 'kelompok_kib',
      'barang_id', 'sumber_anggaran',
      'vol', 'satuan', 'harga', 'nilai_rencana', 'status', 'penanggung_jawab',
      'created_by', 'updated_by',
    ], cands.map((c, i) => [
      // uq_im_canonical_tahun: '' ganda di tahun sama = duplicate → placeholder unik per baris.
      `TMP-${c.usulan_item_id}`, tahun, 'USULAN', c.usulan_item_id, c.usulan_no,
      c.keputusan, c.ditolak_oleh, c.sub_bidang, katPer[i].kode_rekening, c.uraian, katPer[i].kategori_aset,
      katPer[i].kategori_id, katPer[i].jenis_kategori_id, katPer[i].kategori, katPer[i].jenis_kategori, katPer[i].kelompok_kib,
      barangPer[i], 'BLUD',
      c.vol, c.satuan, c.harga, c.nilai_rencana,
      c.keputusan === 'DISETUJUI' ? 'DIRENCANAKAN' : 'TIDAK_TEREALISASI', c.sub_bidang,
      userId, userId,
    ]), conn);
    // canonical_id atomik dari AUTO_INCREMENT id, pola createAset (anti-race MAX+1).
    await tx`UPDATE buku_besar_aset SET canonical_id = CONCAT('BBA-', LPAD(id, 6, '0')) WHERE origin = 'USULAN' AND canonical_id LIKE 'TMP-%'`;
    return { inserted: affectedRows, tertaut: barangPer.filter(b => b !== null).length };
  });
}

// ─── Master Kategori Aset ───────────────────────────────────────────────────
export type KategoriAset = JenisKategoriItem;

export async function listKategoriLengkap(): Promise<MasterKategoriData> {
  const [indukRows, kibRows, jenisRows] = await Promise.all([
    queryMany<Record<string, unknown>>(sql`SELECT id, nama, bawaan, urutan FROM bba_kategori_induk ORDER BY urutan ASC, nama ASC LIMIT 100`),
    daftarKelompokKib(),
    queryMany<Record<string, unknown>>(sql`
      SELECT k.id, k.kategori_id, i.nama AS kategori_nama, k.nama, k.kode_rekening, k.kelompok_kib, k.urutan
        FROM bba_kategori_aset k
        JOIN bba_kategori_induk i ON i.id = k.kategori_id
       ORDER BY i.urutan ASC, k.urutan ASC, k.nama ASC LIMIT 1000
    `),
  ]);
  return {
    induk: indukRows.map(r => ({
      id: Number(r.id), nama: String(r.nama ?? ''), bawaan: Number(r.bawaan ?? 0) === 1, urutan: Number(r.urutan ?? 0),
    })),
    kelompok_kib: kibRows,
    jenis: jenisRows.map(r => ({
      id: Number(r.id),
      kategori_id: Number(r.kategori_id),
      kategori: String(r.kategori_nama ?? ''),
      nama: String(r.nama ?? ''),
      jenis_kategori: String(r.nama ?? ''),
      kode_rekening: (r.kode_rekening as string | null) ?? null,
      kelompok_kib: (r.kelompok_kib as string | null) ?? null,
      urutan: Number(r.urutan ?? 0),
    })),
  };
}

export async function listKategori(): Promise<KategoriAset[]> {
  return (await listKategoriLengkap()).jenis;
}

export async function createKategoriInduk(namaMentah: string): Promise<{ id: number; nama: string }> {
  const nama = namaMentah.trim();
  return withTransaction(async ({ tx }) => {
    const dup = await tx`SELECT id FROM bba_kategori_induk WHERE LOWER(TRIM(nama)) = LOWER(TRIM(${nama})) LIMIT 1 FOR UPDATE` as Array<{ id: number }>;
    if (dup.length > 0) throw new BbaKategoriKembarError(`Kategori induk "${nama}" sudah ada.`);
    const mx = await tx`SELECT COALESCE(MAX(urutan), 0) AS m FROM bba_kategori_induk` as Array<{ m: number }>;
    const urutan = Number(mx[0]?.m ?? 0) + 1;
    const res = await tx`INSERT INTO bba_kategori_induk (nama, bawaan, urutan) VALUES (${nama}, 0, ${urutan})` as unknown as Array<{ insertId: number }>;
    return { id: Number(res[0]?.insertId ?? 0), nama };
  });
}

export async function deleteKategoriInduk(id: number): Promise<boolean> {
  return withTransaction(async ({ tx }) => {
    const rows = await tx`SELECT id, nama, bawaan FROM bba_kategori_induk WHERE id = ${id} LIMIT 1 FOR UPDATE` as Array<{ id: number; nama: string; bawaan: number }>;
    if (rows.length === 0) return false;
    if (Number(rows[0].bawaan) === 1) throw new BbaKategoriDipakaiError(`Kategori induk bawaan "${rows[0].nama}" tidak dapat dihapus.`);
    const anak = await tx`SELECT COUNT(*) AS n FROM bba_kategori_aset WHERE kategori_id = ${id}` as Array<{ n: number }>;
    if (Number(anak[0]?.n ?? 0) > 0) throw new BbaKategoriDipakaiError(`Kategori "${rows[0].nama}" masih memiliki ${anak[0].n} jenis kategori.`);
    // Tanpa ini item yang memegang id induk ini gagal disimpan ("Kategori induk tidak ditemukan") begitu layarnya mengirim id itu lagi.
    await lepasTautanKategori(tx, 'kategori_id', id);
    const res = await tx`DELETE FROM bba_kategori_induk WHERE id = ${id}` as unknown as Array<{ affectedRows?: number }>;
    return (res[0]?.affectedRows ?? 0) > 0;
  });
}

/** Golongan KIB & sub kelompok, urut Master. `kunci` = FOR UPDATE seluruh daftar (kelompok hanya belasan baris; susunannya diperiksa sebagai satu kesatuan). */
export async function daftarKelompokKib(q: Penanya = sql, kunci = false): Promise<KelompokKibItem[]> {
  const rows = await q`SELECT id, nama, induk_id, golongan, ruas, bawaan, urutan FROM bba_kelompok_kib ORDER BY urutan ASC, nama ASC LIMIT 300 ${kunci ? sql`FOR UPDATE` : sql``}` as Array<Record<string, unknown>>;
  return rows.map(r => ({
    id: Number(r.id), nama: String(r.nama ?? ''), bawaan: Number(r.bawaan ?? 0) === 1, urutan: Number(r.urutan ?? 0),
    induk_id: r.induk_id == null ? null : Number(r.induk_id), golongan: (r.golongan as Golongan | null) ?? null, ruas: (r.ruas as string | null) ?? null,
  }));
}

export interface KelompokKibInput { nama: string; induk_id?: number | null; ruas?: string | null }

export async function createKelompokKib(input: KelompokKibInput): Promise<{ id: number; nama: string }> {
  const nama = input.nama.trim(), induk_id = input.induk_id ?? null, ruas = input.ruas?.trim() || null;
  return withTransaction(async ({ tx }) => {
    const daftar = await daftarKelompokKib(tx, true);
    const tolak = alasanTolakKelompok(daftar, { nama, induk_id, ruas });
    if (tolak) throw new BbaKategoriKembarError(tolak);
    const urutan = Math.max(0, ...daftar.map(k => k.urutan)) + 1;
    const res = await tx`INSERT INTO bba_kelompok_kib (nama, induk_id, ruas, bawaan, urutan) VALUES (${nama}, ${induk_id}, ${ruas}, 0, ${urutan})` as unknown as Array<{ insertId: number }>;
    return { id: Number(res[0]?.insertId ?? 0), nama };
  });
}

/**
 * Ganti nama, pindah induk, atau ubah ruas sebuah kelompok. Nama kelompok tersimpan sebagai TEKS di rekening, barang,
 * rencana, dan surat penawaran — ganti nama menjalar ke keempatnya di transaksi yang sama (label saja: angka kunci
 * dan `updated_at` rencana tidak disentuh). Golongan resmi (bawaan tingkat atas) tidak bisa dijadikan sub.
 */
export async function ubahKelompokKib(input: KelompokKibInput & { id: number }): Promise<{ nama: string; namaLama: string; menjalar: number } | null> {
  return withTransaction(async ({ tx }) => {
    const daftar = await daftarKelompokKib(tx, true);
    const cur = daftar.find(k => k.id === input.id);
    if (!cur) return null;
    const nama = input.nama.trim();
    const induk_id = input.induk_id === undefined ? cur.induk_id ?? null : input.induk_id;
    const ruas = input.ruas === undefined ? cur.ruas ?? null : (input.ruas?.trim() || null);
    if (cur.golongan && induk_id) throw new BbaKategoriDipakaiError(`"${cur.nama}" golongan KIB resmi — tidak bisa dijadikan sub kelompok.`);
    const tolak = alasanTolakKelompok(daftar, { id: cur.id, nama, induk_id, ruas });
    if (tolak) throw new BbaKategoriKembarError(tolak);
    await tx`UPDATE bba_kelompok_kib SET nama = ${nama}, induk_id = ${induk_id}, ruas = ${ruas} WHERE id = ${cur.id}`;
    let menjalar = 0;
    if (nama !== cur.nama) {
      const hasil = [
        await tx`UPDATE bba_kategori_aset SET kelompok_kib = ${nama} WHERE kelompok_kib = ${cur.nama}`,
        await tx`UPDATE bba_barang SET kelompok_kib = ${nama} WHERE kelompok_kib = ${cur.nama}`,
        await tx`UPDATE buku_besar_aset SET kelompok_kib = ${nama}, updated_at = updated_at WHERE kelompok_kib = ${cur.nama}`,
        await tx`UPDATE bba_penawaran SET kelompok_kib = ${nama}, updated_at = updated_at WHERE kelompok_kib = ${cur.nama}`,
      ] as Array<Array<{ affectedRows?: number }>>;
      menjalar = hasil.reduce((s, h) => s + Number(h[0]?.affectedRows ?? 0), 0);
    }
    return { nama, namaLama: cur.nama, menjalar };
  });
}

export async function deleteKelompokKib(id: number): Promise<boolean> {
  return withTransaction(async ({ tx }) => {
    const rows = await tx`SELECT id, nama, bawaan FROM bba_kelompok_kib WHERE id = ${id} LIMIT 1 FOR UPDATE` as Array<{ id: number; nama: string; bawaan: number }>;
    if (rows.length === 0) return false;
    if (Number(rows[0].bawaan) === 1) throw new BbaKategoriDipakaiError(`Kelompok KIB bawaan "${rows[0].nama}" tidak dapat dihapus.`);
    const sub = await tx`SELECT COUNT(*) AS n FROM bba_kelompok_kib WHERE induk_id = ${id}` as Array<{ n: number }>;
    if (Number(sub[0]?.n ?? 0) > 0) throw new BbaKategoriDipakaiError(`"${rows[0].nama}" masih punya ${sub[0].n} sub kelompok — hapus atau pindahkan sub-nya dulu.`);
    // Item/barang/penawaran menyimpan teks kelompok KIB; menghapusnya membuat Simpan berikutnya ditolak "tidak ditemukan".
    const nama = String(rows[0].nama);
    const [pakai] = await tx`
      SELECT (SELECT COUNT(*) FROM bba_kategori_aset WHERE kelompok_kib = ${nama}) AS jenis,
             (SELECT COUNT(*) FROM bba_barang WHERE kelompok_kib = ${nama}) AS barang,
             (SELECT COUNT(*) FROM buku_besar_aset WHERE kelompok_kib = ${nama}) AS item,
             (SELECT COUNT(*) FROM bba_penawaran WHERE kelompok_kib = ${nama}) AS surat
    ` as Array<{ jenis: number; barang: number; item: number; surat: number }>;
    const sebut = [[pakai.jenis, 'jenis kategori'], [pakai.barang, 'barang'], [pakai.item, 'rencana'], [pakai.surat, 'surat penawaran']]
      .filter(([n]) => Number(n) > 0).map(([n, l]) => `${n} ${l}`);
    if (sebut.length) throw new BbaKategoriDipakaiError(`Kelompok KIB "${nama}" masih dipakai ${sebut.join(', ')}.`);
    const res = await tx`DELETE FROM bba_kelompok_kib WHERE id = ${id}` as unknown as Array<{ affectedRows?: number }>;
    return (res[0]?.affectedRows ?? 0) > 0;
  });
}

async function selesaikanIndukDanKibJenis(
  tx: Penanya,
  input: { kategori_id?: number; kategori?: string; jenis_kategori?: string; kode_rekening?: string | null; kelompok_kib?: string | null },
  defaultNama?: string,
): Promise<{ kategori_id: number; kategori: string; kode_rekening: string | null; kelompok_kib: string | null }> {
  const indukRows = input.kategori_id
    ? await tx`SELECT id, nama FROM bba_kategori_induk WHERE id = ${input.kategori_id} LIMIT 1 FOR SHARE`
    : await tx`SELECT id, nama FROM bba_kategori_induk WHERE LOWER(TRIM(nama)) = LOWER(TRIM(${input.kategori ?? ''})) LIMIT 1 FOR SHARE`;
  const induk = (indukRows as Array<{ id: number; nama: string }>)[0];
  if (!induk) throw new BbaKategoriTidakDikenalError('Kategori induk tidak ditemukan di Master Kategori.');

  const kategori = String(induk.nama);
  const kode = input.kode_rekening?.trim() || null;
  const namaJenis = input.jenis_kategori?.trim() || defaultNama || '';
  let kib: string | null = null;
  if (kategori.toLowerCase() === 'modal') {
    kib = input.kelompok_kib !== undefined
      ? (input.kelompok_kib?.trim() || null)
      : deteksiKelompokKib(kode, namaJenis, await daftarKelompokKib(tx));
    if (kib) {
      const kibRow = await tx`SELECT nama FROM bba_kelompok_kib WHERE LOWER(TRIM(nama)) = LOWER(TRIM(${kib})) LIMIT 1 FOR SHARE` as Array<{ nama: string }>;
      if (kibRow.length === 0) throw new BbaKategoriTidakDikenalError(`Kelompok KIB "${kib}" tidak ditemukan di Master Kategori.`);
      kib = String(kibRow[0].nama);
    }
  }
  return { kategori_id: Number(induk.id), kategori, kode_rekening: kode, kelompok_kib: kib };
}

export async function createJenisKategori(input: JenisKategoriCreateInput): Promise<JenisKategoriItem> {
  return withTransaction(async ({ tx }) => {
    const nama = input.jenis_kategori.trim();
    const { kategori_id, kategori, kode_rekening, kelompok_kib } = await selesaikanIndukDanKibJenis(tx, input, nama);
    const dup = await tx`
      SELECT id FROM bba_kategori_aset
       WHERE kategori_id = ${kategori_id} AND LOWER(TRIM(nama)) = LOWER(TRIM(${nama})) AND COALESCE(kode_rekening, '') = ${kode_rekening ?? ''}
       LIMIT 1 FOR UPDATE
    ` as Array<{ id: number }>;
    if (dup.length > 0) throw new BbaKategoriKembarError(`Jenis kategori "${nama}" sudah ada di kategori ${kategori}.`);
    const mx = await tx`SELECT COALESCE(MAX(urutan), 0) AS m FROM bba_kategori_aset WHERE kategori_id = ${kategori_id}` as Array<{ m: number }>;
    const urutan = Number(mx[0]?.m ?? 0) + 1;
    const res = await tx`
      INSERT INTO bba_kategori_aset (kategori_id, nama, kode_rekening, kelompok_kib, urutan)
      VALUES (${kategori_id}, ${nama}, ${kode_rekening}, ${kelompok_kib}, ${urutan})
    ` as unknown as Array<{ insertId: number }>;
    const id = Number(res[0]?.insertId ?? 0);
    return { id, kategori_id, kategori, nama, jenis_kategori: nama, kode_rekening, kelompok_kib, urutan };
  });
}

export async function updateJenisKategori(input: JenisKategoriUpdateInput): Promise<JenisKategoriItem | null> {
  return withTransaction(async ({ tx }) => {
    const curRows = await tx`
      SELECT k.id, k.kategori_id, i.nama AS kategori_nama, k.nama, k.kode_rekening, k.kelompok_kib, k.urutan
        FROM bba_kategori_aset k JOIN bba_kategori_induk i ON i.id = k.kategori_id
       WHERE k.id = ${input.id} LIMIT 1 FOR UPDATE
    ` as Array<Record<string, unknown>>;
    if (curRows.length === 0) return null;
    const cur = curRows[0];
    const nama = input.jenis_kategori !== undefined ? input.jenis_kategori.trim() : String(cur.nama);
    const { kategori_id, kategori, kode_rekening, kelompok_kib } = await selesaikanIndukDanKibJenis(tx, {
      kategori_id: input.kategori_id ?? (input.kategori ? undefined : Number(cur.kategori_id)),
      kategori: input.kategori,
      jenis_kategori: nama,
      kode_rekening: input.kode_rekening !== undefined ? input.kode_rekening : (cur.kode_rekening as string | null),
      kelompok_kib: input.kelompok_kib !== undefined ? input.kelompok_kib : (cur.kelompok_kib as string | null),
    }, nama);
    const dup = await tx`
      SELECT id FROM bba_kategori_aset
       WHERE kategori_id = ${kategori_id} AND LOWER(TRIM(nama)) = LOWER(TRIM(${nama})) AND COALESCE(kode_rekening, '') = ${kode_rekening ?? ''} AND id <> ${input.id}
       LIMIT 1 FOR UPDATE
    ` as Array<{ id: number }>;
    if (dup.length > 0) throw new BbaKategoriKembarError(`Jenis kategori "${nama}" sudah ada di kategori ${kategori}.`);
    await tx`
      UPDATE bba_kategori_aset
         SET kategori_id = ${kategori_id}, nama = ${nama}, kode_rekening = ${kode_rekening}, kelompok_kib = ${kelompok_kib}
       WHERE id = ${input.id}
    `;
    // Pindah induk menentukan Modal/bukan (antrean Buku Aset) — keputusan itu milik tiap item, jadi tautannya dilepas.
    // Ganti nama cuma label: ikut menjalar supaya saringan per jenis tidak terbelah dua ejaan.
    if (kategori_id !== Number(cur.kategori_id)) {
      await lepasTautanKategori(tx, 'jenis_kategori_id', input.id);
    } else if (nama !== String(cur.nama)) {
      await tx`UPDATE buku_besar_aset SET jenis_kategori = ${nama}, updated_at = updated_at WHERE jenis_kategori_id = ${input.id}`;
      await tx`UPDATE bba_barang SET jenis_kategori = ${nama} WHERE jenis_kategori_id = ${input.id}`;
      await tx`UPDATE bba_penawaran SET jenis_kategori = ${nama}, updated_at = updated_at WHERE jenis_kategori_id = ${input.id}`;
    }
    return {
      id: input.id, kategori_id, kategori, nama, jenis_kategori: nama, kode_rekening, kelompok_kib,
      urutan: Number(cur.urutan ?? 0),
    };
  });
}

/** Soft-FK dilepas, teks riwayat di baris item/barang/penawaran tetap. Label bukan suntingan isi → `updated_at` & `version` tetap. */
async function lepasTautanKategori(tx: Penanya, kolom: 'kategori_id' | 'jenis_kategori_id', id: number): Promise<void> {
  if (kolom === 'kategori_id') {
    await tx`UPDATE buku_besar_aset SET kategori_id = NULL, updated_at = updated_at WHERE kategori_id = ${id}`;
    await tx`UPDATE bba_barang SET kategori_id = NULL WHERE kategori_id = ${id}`;
    await tx`UPDATE bba_penawaran SET kategori_id = NULL, updated_at = updated_at WHERE kategori_id = ${id}`;
  } else {
    await tx`UPDATE buku_besar_aset SET jenis_kategori_id = NULL, updated_at = updated_at WHERE jenis_kategori_id = ${id}`;
    await tx`UPDATE bba_barang SET jenis_kategori_id = NULL WHERE jenis_kategori_id = ${id}`;
    await tx`UPDATE bba_penawaran SET jenis_kategori_id = NULL, updated_at = updated_at WHERE jenis_kategori_id = ${id}`;
  }
}

// Urutan kunci SELURUH jalur kategori: baris master DULU, baru baris pemakai (item/barang/penawaran) —
// penulis item/barang/penawaran memanggil `selesaikanKategori` (FOR SHARE master) sebelum menyentuh barisnya.
export async function deleteJenisKategori(id: number): Promise<boolean> {
  return withTransaction(async ({ tx }) => {
    const ada = await tx`SELECT id FROM bba_kategori_aset WHERE id = ${id} FOR UPDATE` as Array<{ id: number }>;
    if (ada.length === 0) return false;
    await lepasTautanKategori(tx, 'jenis_kategori_id', id);
    await tx`DELETE FROM bba_kategori_aset WHERE id = ${id}`;
    return true;
  });
}

/**
 * Pencarian gabungan Master Akun + Kode Besar BLUD tanpa duplikasi kode rekening. Tiap kata wajib cocok (kode ATAU uraian).
 * Diambil BATAS + 1 per tabel supaya `terpotong` jujur — dulu 250 per tabel lalu dipotong 50 di layar tanpa kabar, jadi
 * "belanja modal" berhenti di kode ke-50 dan sisanya tak bisa dijangkau.
 */
export async function cariRekeningBlud(q: string): Promise<{ data: RekeningBludItem[]; terpotong: boolean }> {
  const syarat = kataCariRekening(q).reduce((w, kata) => {
    const term = `%${escapeLike(kata)}%`;
    return sql`${w} AND (kode LIKE ${term} OR uraian LIKE ${term})`;
  }, sql`1=1`);
  const [akunRows, kbRows] = await Promise.all([
    queryMany<{ kode: string; uraian: string }>(sql`SELECT kode, uraian FROM master_akun WHERE ${syarat} ORDER BY kode ASC LIMIT ${sqlInt(BATAS_CARI_REKENING + 1)}`),
    queryMany<{ kode: string; uraian: string }>(sql`SELECT kode, uraian FROM kode_besar WHERE ${syarat} ORDER BY kode ASC LIMIT ${sqlInt(BATAS_CARI_REKENING + 1)}`),
  ]);
  const terpotong = akunRows.length > BATAS_CARI_REKENING || kbRows.length > BATAS_CARI_REKENING;
  const baris = (rs: { kode: string; uraian: string }[]) =>
    rs.slice(0, BATAS_CARI_REKENING).map(r => ({ kode: String(r.kode ?? ''), uraian: String(r.uraian ?? '') }));
  return { data: gabungRekeningBlud(baris(akunRows), baris(kbRows)), terpotong };
}

// ─── Master Barang (CONCEPT-bba-perencanaan §5) ─────────────────────────────
export interface BbaBarang {
  id: number;
  nama: string;
  kategori_aset: string | null;
  kategori_id: number | null;
  jenis_kategori_id: number | null;
  kategori: string | null;
  jenis_kategori: string | null;
  kode_rekening: string | null;
  kelompok_kib: string | null;
  satuan: string | null;
  jumlah_item: number;
  jumlah_pendataan: number;
  jumlah_aset: number;
  /** Baris surat penawaran yang menautkan barang ini. */
  jumlah_penawaran: number;
}

const kodeGalat = (e: unknown) => (e as { code?: string }).code;

export async function listBarang(): Promise<BbaBarang[]> {
  const rows = await queryMany<Record<string, unknown>>(sql`
    SELECT g.id, g.nama, g.kategori_aset, g.kategori_id, g.jenis_kategori_id, g.kategori, g.jenis_kategori, g.kode_rekening, g.kelompok_kib, g.satuan,
           (SELECT COUNT(*) FROM buku_besar_aset b WHERE b.barang_id = g.id) AS jumlah_item,
           (SELECT COUNT(*) FROM bba_eksisting e WHERE e.barang_id = g.id) AS jumlah_pendataan,
           (SELECT COUNT(*) FROM bba_aset a WHERE a.barang_id = g.id) AS jumlah_aset,
           (SELECT COUNT(*) FROM bba_penawaran_item p WHERE p.barang_id = g.id) AS jumlah_penawaran
    FROM bba_barang g ORDER BY g.nama ASC LIMIT 5000
  `);
  return rows.map(r => {
    const kat = normalisasiKategoriItem({
      kategori: r.kategori as string | null,
      jenis_kategori: r.jenis_kategori as string | null,
      kode_rekening: r.kode_rekening as string | null,
      kelompok_kib: r.kelompok_kib as string | null,
      kategori_aset: r.kategori_aset as string | null,
    });
    return {
      id: Number(r.id), nama: String(r.nama ?? ''), kategori_aset: r.kategori_aset as string | null,
      kategori_id: r.kategori_id == null ? null : Number(r.kategori_id),
      jenis_kategori_id: r.jenis_kategori_id == null ? null : Number(r.jenis_kategori_id),
      kategori: kat.kategori, jenis_kategori: kat.jenis_kategori, kode_rekening: kat.kode_rekening, kelompok_kib: kat.kelompok_kib,
      satuan: r.satuan as string | null, jumlah_item: Number(r.jumlah_item ?? 0), jumlah_pendataan: Number(r.jumlah_pendataan ?? 0),
      jumlah_aset: Number(r.jumlah_aset ?? 0), jumlah_penawaran: Number(r.jumlah_penawaran ?? 0),
    };
  });
}

export async function createBarang(input: BarangCreateInput, userId: number): Promise<{ id: number; nama: string }> {
  const nama = rapikanNamaBarang(input.nama);
  try {
    return await withTransaction(async ({ tx }) => {
      const kat = await selesaikanKategori(tx, {
        kategori_id: input.kategori_id,
        jenis_kategori_id: input.jenis_kategori_id,
        kategori: input.kategori,
        jenis_kategori: input.jenis_kategori,
        kode_rekening: input.kode_rekening,
        kelompok_kib: input.kelompok_kib,
        kategori_aset: input.kategori_aset,
      });
      const kodeRek = input.kode_rekening !== undefined ? (input.kode_rekening?.trim() || null) : kat.kode_rekening;
      const res = await tx`
        INSERT INTO bba_barang (nama, kategori_aset, kategori_id, jenis_kategori_id, kategori, jenis_kategori, kode_rekening, kelompok_kib, satuan, created_by)
        VALUES (${nama}, ${kat.terisi ? kat.kategori_aset : (input.kategori_aset || null)}, ${kat.kategori_id}, ${kat.jenis_kategori_id},
                ${kat.kategori}, ${kat.jenis_kategori}, ${kodeRek}, ${kat.kelompok_kib}, ${input.satuan || null}, ${userId})
      ` as unknown as Array<{ insertId: number }>;
      return { id: Number(res[0]?.insertId ?? 0), nama };
    });
  } catch (e) {
    if (kodeGalat(e) === 'ER_DUP_ENTRY') throw new BbaBarangKembarError(nama);
    throw e;
  }
}

export async function updateBarang(input: BarangUpdateInput): Promise<boolean> {
  try {
    return await withTransaction(async ({ tx }) => {
      const kat = await selesaikanKategori(tx, {
        kategori_id: input.kategori_id,
        jenis_kategori_id: input.jenis_kategori_id,
        kategori: input.kategori,
        jenis_kategori: input.jenis_kategori,
        kode_rekening: input.kode_rekening,
        kelompok_kib: input.kelompok_kib,
        kategori_aset: input.kategori_aset,
      });
      let set = sql`id = id`;
      if (input.nama !== undefined) set = sql`${set}, nama = ${rapikanNamaBarang(input.nama)}`;
      if (input.satuan !== undefined) set = sql`${set}, satuan = ${input.satuan || null}`;
      if (input.kode_rekening !== undefined) set = sql`${set}, kode_rekening = ${input.kode_rekening?.trim() || null}`;
      if (kat.terisi) {
        set = sql`${set}, kategori_aset = ${kat.kategori_aset}, kategori_id = ${kat.kategori_id}, jenis_kategori_id = ${kat.jenis_kategori_id},
          kategori = ${kat.kategori}, jenis_kategori = ${kat.jenis_kategori}, kelompok_kib = ${kat.kelompok_kib}`;
        if (input.kode_rekening === undefined && kat.kode_rekening !== null) {
          set = sql`${set}, kode_rekening = ${kat.kode_rekening}`;
        }
      }
      const res = await tx`UPDATE bba_barang SET ${set} WHERE id = ${input.id}` as unknown as Array<{ affectedRows?: number }>;
      return (res[0]?.affectedRows ?? 0) > 0;
    });
  } catch (e) {
    if (kodeGalat(e) === 'ER_DUP_ENTRY') throw new BbaBarangKembarError(rapikanNamaBarang(input.nama));
    throw e;
  }
}

/** Barang yang masih dipakai item/pendataan ditolak dengan jumlahnya (FK RESTRICT = jaring terakhir). */
export async function hapusBarang(id: number): Promise<{ nama: string } | null> {
  return withTransaction(async ({ tx }) => {
    const ada = await tx`SELECT nama FROM bba_barang WHERE id = ${id} FOR UPDATE` as Array<{ nama: string }>;
    if (ada.length === 0) return null;
    const dipakai = await tx`
      SELECT (SELECT COUNT(*) FROM buku_besar_aset WHERE barang_id = ${id}) AS item,
             (SELECT COUNT(*) FROM bba_eksisting WHERE barang_id = ${id}) AS pendataan,
             (SELECT COUNT(*) FROM bba_aset WHERE barang_id = ${id}) AS aset,
             (SELECT COUNT(*) FROM bba_penawaran_item WHERE barang_id = ${id}) AS penawaran
    ` as Array<{ item: number; pendataan: number; aset: number; penawaran: number }>;
    const item = Number(dipakai[0]?.item ?? 0), pendataan = Number(dipakai[0]?.pendataan ?? 0), aset = Number(dipakai[0]?.aset ?? 0), penawaran = Number(dipakai[0]?.penawaran ?? 0);
    if (item > 0 || pendataan > 0 || aset > 0 || penawaran > 0) {
      const [ri, ra] = await Promise.all([
        tx`SELECT canonical_id, tahun_anggaran FROM buku_besar_aset WHERE barang_id = ${id} ORDER BY tahun_anggaran DESC, canonical_id LIMIT 5`,
        tx`SELECT register, nama_resmi FROM bba_aset WHERE barang_id = ${id} ORDER BY id LIMIT 5`,
      ]) as [Array<{ canonical_id: string; tahun_anggaran: number }>, Array<{ register: string | null; nama_resmi: string }>];
      throw new BbaBarangDipakaiError(item, pendataan, aset, penawaran, [
        ...ri.map(x => ({ jenis: 'RENCANA' as const, kode: String(x.canonical_id), tahun: Number(x.tahun_anggaran) })),
        ...ra.map(x => ({ jenis: 'ASET' as const, kode: x.register ? `reg. ${x.register}` : String(x.nama_resmi), barang_id: id })),
      ]);
    }
    await tx`DELETE FROM bba_barang WHERE id = ${id}`;
    return { nama: String(ada[0].nama) };
  });
}

/**
 * Gabungkan A ke B: semua item A pindah ke B lalu A dihapus, satu transaksi. Versi item ikut
 * naik — modal yang sedang membuka item itu memegang barang A, simpanannya harus 409, bukan
 * menulis balik barang yang sudah tidak ada.
 */
export async function gabungBarang(dari: number, ke: number, userId: number): Promise<{ dipindah: number; pendataan: number; nama_dari: string; nama_ke: string }> {
  return withTransaction(async ({ tx }) => {
    const rows = await tx`SELECT id, nama FROM bba_barang WHERE id IN (${[dari, ke]}) FOR UPDATE` as Array<{ id: number; nama: string }>;
    const nama = new Map(rows.map(r => [Number(r.id), String(r.nama)]));
    if (!nama.has(dari) || !nama.has(ke)) throw new BbaBarangTidakDikenalError();
    // §6.3: pendataan ikut pindah apa adanya. Lokasi + tanggal yang sama di kedua barang tidak bisa
    // berdampingan (uq_be_cek) — dan menjumlahkannya diam-diam bisa menghitung barang fisik yang sama dua kali.
    const bentrok = await tx`
      SELECT l.nama, DATE_FORMAT(a.tgl_cek, '%Y-%m-%d') AS tgl FROM bba_eksisting a
      JOIN bba_eksisting b ON b.barang_id = ${ke} AND b.lokasi_id = a.lokasi_id AND b.tgl_cek = a.tgl_cek
      JOIN bba_lokasi l ON l.id = a.lokasi_id
      WHERE a.barang_id = ${dari} ORDER BY l.nama, a.tgl_cek
    ` as Array<{ nama: string; tgl: string }>;
    if (bentrok.length > 0) throw new BbaGabungBentrokError(bentrok.map(b => `${b.nama} (${fmtTanggal(b.tgl)})`));
    const res = await tx`UPDATE buku_besar_aset SET barang_id = ${ke}, version = version + 1, updated_by = ${userId} WHERE barang_id = ${dari}` as unknown as Array<{ affectedRows?: number }>;
    // Buku Aset ikut pindah (L69 — barang dirujuk dari tiga tabel), dengan jejak di riwayat tiap aset.
    await tx`
      INSERT INTO bba_aset_riwayat (aset_id, jenis, sebelum, sesudah, catatan, oleh)
      SELECT id, 'UBAH', JSON_OBJECT('barang', ${nama.get(dari)!}), JSON_OBJECT('barang', ${nama.get(ke)!}), 'Gabungkan barang', ${userId}
      FROM bba_aset WHERE barang_id = ${dari}
    `;
    await tx`UPDATE bba_aset SET barang_id = ${ke}, version = version + 1, updated_by = ${userId} WHERE barang_id = ${dari}`;
    // Penawaran rekanan ikut pindah — barangnya juga dirujuk dari sana (CONCEPT-bba-revamp-alur §5A.3, L69).
    await tx`UPDATE bba_penawaran_item SET barang_id = ${ke} WHERE barang_id = ${dari}`;
    // Asal yang sudah tercatat (gabungan sebelumnya) dipertahankan: menandai berlebih lebih aman daripada lolos.
    const resE = await tx`
      UPDATE bba_eksisting SET barang_id = ${ke}, digabung_dari = COALESCE(digabung_dari, ${nama.get(dari)!}), digabung_pada = NOW()
      WHERE barang_id = ${dari}
    ` as unknown as Array<{ affectedRows?: number }>;
    await tx`DELETE FROM bba_barang WHERE id = ${dari}`;
    return { dipindah: Number(res[0]?.affectedRows ?? 0), pendataan: Number(resE[0]?.affectedRows ?? 0), nama_dari: nama.get(dari)!, nama_ke: nama.get(ke)! };
  });
}

/**
 * Tautkan sekaligus (spanduk "belum ditautkan"). Hanya item yang MASIH tanpa barang yang diisi —
 * yang sudah ditautkan orang lain di sela-selanya dilewati & dihitung, tidak ditimpa.
 */
export async function tautkanBarang(input: BarangTautkanInput, userId: number): Promise<{ ditautkan: number; dilewati: number; barang_baru: number }> {
  return withTransaction(async ({ tx }) => {
    await pastikanBarang(tx, input.pasangan.flatMap(p => p.barang_id ? [p.barang_id] : []));
    const asetIds = input.pasangan.map(p => p.aset_id);
    const info = await tx`
      SELECT id, kategori_aset, kategori_id, jenis_kategori_id, kategori, jenis_kategori, kode_rekening, kelompok_kib, satuan
      FROM buku_besar_aset WHERE id IN (${asetIds})
    ` as Array<Record<string, unknown>>;
    const infoPer = new Map(info.map(r => [Number(r.id), {
      kategori_aset: (r.kategori_aset as string | null) ?? null,
      kategori_id: r.kategori_id == null ? null : Number(r.kategori_id),
      jenis_kategori_id: r.jenis_kategori_id == null ? null : Number(r.jenis_kategori_id),
      kategori: (r.kategori as string | null) ?? null,
      jenis_kategori: (r.jenis_kategori as string | null) ?? null,
      kode_rekening: (r.kode_rekening as string | null) ?? null,
      kelompok_kib: (r.kelompok_kib as string | null) ?? null,
      satuan: (r.satuan as string | null) ?? null,
    }]));
    const baru = new Map<string, number>();
    const perBarang = new Map<number, number[]>();
    for (const p of input.pasangan) {
      let id = p.barang_id ?? 0;
      if (!id) {
        const k = kunciNamaBarang(p.barang_baru);
        id = baru.get(k) ?? await barangDariNama(tx, p.barang_baru!, userId, infoPer.get(p.aset_id) ?? {});
        baru.set(k, id);
      }
      perBarang.set(id, [...(perBarang.get(id) ?? []), p.aset_id]);
    }
    let ditautkan = 0;
    for (const [barangId, ids] of perBarang) {
      const res = await tx`
        UPDATE buku_besar_aset SET barang_id = ${barangId}, version = version + 1, updated_by = ${userId}
        WHERE id IN (${ids}) AND barang_id IS NULL
      ` as unknown as Array<{ affectedRows?: number }>;
      ditautkan += Number(res[0]?.affectedRows ?? 0);
    }
    return { ditautkan, dilewati: input.pasangan.length - ditautkan, barang_baru: baru.size };
  });
}

function bahanDari(r: Record<string, unknown>): BahanBarang {
  return {
    barang_id: r.barang_id == null ? null : Number(r.barang_id),
    tahun_anggaran: Number(r.tahun_anggaran), status: r.status as BbaStatus,
    usulan_keputusan: r.usulan_keputusan as BahanBarang['usulan_keputusan'],
    vol: Number(r.vol ?? 0), vol_realisasi: Number(r.vol_realisasi ?? 0),
    nilai_rencana: Number(r.nilai_rencana ?? 0), nilai_realisasi: Number(r.nilai_realisasi ?? 0),
    tgl_realisasi: (r.tgl_realisasi as string | null) ?? null, // sudah teks: DATE_FORMAT di SQL
  };
}
const KOLOM_BAHAN = sql`barang_id, tahun_anggaran, status, usulan_keputusan, vol, vol_realisasi, nilai_rencana, nilai_realisasi, DATE_FORMAT(tgl_realisasi, '%Y-%m-%d') AS tgl_realisasi`;

// ─── Barang yang dimiliki: dari Buku Aset per register (Tahap C, §8) ────────
// Menggantikan pendataan eksisting Tahap 3 (bba_eksisting, dipensiunkan): jumlah & kondisi kini
// DIHITUNG dari register yang ditautkan ke barang, bukan diketik ulang per lokasi.

export async function bacaPengaturanBba(): Promise<PengaturanBba> {
  const r = await queryOne<{ value: string }>(sql`SELECT value FROM app_config WHERE \`key\` = ${KUNCI_PENGATURAN} LIMIT 1`);
  return bacaPengaturan(r?.value);
}

/** Batas "masih terkini" dari jarak opname di pengaturan (§13 keputusan 2). */
export async function batasCekSekarang(): Promise<string> {
  return batasCek(tanggalHariIniWIB(), (await bacaPengaturanBba()).opname_bulan);
}

type BahanDimiliki = {
  barang_id: number | null; lokasi_id: number | null; lokasi_nama: string | null; golongan: Golongan;
  kondisi: Kondisi | null; kondisi_sumber: 'IMPOR' | 'CEK' | null; kondisi_tgl: string | null;
};

async function ambilDimiliki(barangId?: number): Promise<BahanDimiliki[]> {
  const rows = await queryMany<Record<string, unknown>>(sql`
    SELECT a.barang_id, a.lokasi_id, l.nama AS lokasi_nama, a.golongan, a.kondisi, a.kondisi_sumber, DATE_FORMAT(a.kondisi_tgl, '%Y-%m-%d') AS kondisi_tgl
    FROM bba_aset a LEFT JOIN bba_lokasi l ON l.id = a.lokasi_id
    WHERE a.status = 'AKTIF' AND ${barangId ? sql`a.barang_id = ${barangId}` : sql`a.barang_id IS NOT NULL`}
  `);
  return rows.map(r => ({
    barang_id: r.barang_id == null ? null : Number(r.barang_id), lokasi_id: r.lokasi_id == null ? null : Number(r.lokasi_id),
    lokasi_nama: (r.lokasi_nama as string | null) ?? null, golongan: r.golongan as Golongan, kondisi: (r.kondisi as Kondisi | null) ?? null,
    kondisi_sumber: (r.kondisi_sumber as 'IMPOR' | 'CEK' | null) ?? null, kondisi_tgl: (r.kondisi_tgl as string | null) ?? null, // sudah teks: DATE_FORMAT di SQL
  }));
}

export type BarisPerBarang = RingkasBarang & {
  id: number; nama: string; kategori_aset: string | null; kategori: string | null; jenis_kategori: string | null; kode_rekening: string | null; kelompok_kib: string | null; satuan: string | null;
  /** null = belum ada register Buku Aset yang ditautkan ke barang ini. */
  dimiliki: Dimiliki | null;
};
export interface BelumDitautkan {
  id: number; canonical_id: string; uraian: string; kategori_aset: string | null;
  kategori: string | null; jenis_kategori: string | null; kode_rekening: string | null;
  satuan: string | null; nilai_rencana: number;
}
export interface PerBarangTahun {
  tahun: number;
  rows: BarisPerBarang[];
  belum: { item: number; direncanakan: number; rencana: number; daftar: BelumDitautkan[] };
}

/** Tampilan Per Barang tahun T (§5.3, §8). Kueri hanya mengambil bahan; hitungannya `ringkasPerBarang` + `ringkasDimiliki`. */
export async function perBarangTahun(tahun: number): Promise<PerBarangTahun> {
  const [bahanRows, barang, belumRows, dimiliki, batas] = await Promise.all([
    queryMany<Record<string, unknown>>(sql`SELECT ${KOLOM_BAHAN} FROM buku_besar_aset WHERE tahun_anggaran <= ${tahun} AND (barang_id IS NOT NULL OR tahun_anggaran = ${tahun})`),
    listBarang(),
    queryMany<Record<string, unknown>>(sql`
      SELECT id, canonical_id, uraian, kategori_aset, kategori, jenis_kategori, kode_rekening, satuan, nilai_rencana FROM buku_besar_aset
      WHERE tahun_anggaran = ${tahun} AND barang_id IS NULL AND (usulan_keputusan IS NULL OR usulan_keputusan <> 'DITOLAK')
      ORDER BY canonical_id ASC LIMIT 500
    `),
    ambilDimiliki(),
    batasCekSekarang(),
  ]);
  const { perBarang, belum } = ringkasPerBarang(bahanRows.map(bahanDari), tahun);
  const milikPer = ringkasDimilikiPerBarang(dimiliki, batas);
  // Barang yang hanya punya register di Buku Aset (dibeli sebelum PRIMA) ikut tampil.
  const rows = barang.filter(b => perBarang.has(b.id) || milikPer.has(b.id))
    .map(b => ({
      id: b.id, nama: b.nama, kategori_aset: b.kategori_aset, kategori: b.kategori, jenis_kategori: b.jenis_kategori,
      kode_rekening: b.kode_rekening, kelompok_kib: b.kelompok_kib, satuan: b.satuan,
      ...(perBarang.get(b.id) ?? ringkasKosong()), dimiliki: milikPer.get(b.id) ?? null,
    }))
    .sort((a, b) => b.rencana_tahun - a.rencana_tahun || a.nama.localeCompare(b.nama, 'id'));
  const daftar = belumRows.map(r => {
    const kat = normalisasiKategoriItem({
      kategori: r.kategori as string | null,
      jenis_kategori: r.jenis_kategori as string | null,
      kode_rekening: r.kode_rekening as string | null,
      kategori_aset: r.kategori_aset as string | null,
    });
    return {
      id: Number(r.id), canonical_id: String(r.canonical_id ?? ''), uraian: String(r.uraian ?? ''),
      kategori_aset: r.kategori_aset as string | null, kategori: kat.kategori, jenis_kategori: kat.jenis_kategori, kode_rekening: kat.kode_rekening,
      satuan: r.satuan as string | null, nilai_rencana: Number(r.nilai_rencana ?? 0),
    };
  });
  return { tahun, rows, belum: { ...belum, daftar } };
}

export interface DimilikiPerRuang { lokasi_id: number | null; lokasi: string | null; ringkas: Dimiliki }
export interface DetailBarang {
  barang: Omit<BbaBarang, 'jumlah_item' | 'jumlah_pendataan' | 'jumlah_aset' | 'jumlah_penawaran'>; ringkas: RingkasBarang; riwayat: BarisRiwayat[];
  /** Register Buku Aset yang ditautkan ke barang ini; per ruangan (tanpa ruangan = lokasi_id null). */
  dimiliki: Dimiliki; dimiliki_per_ruang: DimilikiPerRuang[];
}

/** Kartu barang: angka tahun T + riwayat per tahun + rata-rata referensi per tahun + yang dimiliki. */
export async function detailBarang(id: number, tahun: number): Promise<DetailBarang | null> {
  const barang = await queryOne<Record<string, unknown>>(sql`
    SELECT id, nama, kategori_aset, kategori_id, jenis_kategori_id, kategori, jenis_kategori, kode_rekening, kelompok_kib, satuan
    FROM bba_barang WHERE id = ${id} LIMIT 1
  `);
  if (!barang) return null;
  const kat = normalisasiKategoriItem({
    kategori: barang.kategori as string | null,
    jenis_kategori: barang.jenis_kategori as string | null,
    kode_rekening: barang.kode_rekening as string | null,
    kelompok_kib: barang.kelompok_kib as string | null,
    kategori_aset: barang.kategori_aset as string | null,
  });
  const [bahanRows, refRows, dimiliki, batas] = await Promise.all([
    queryMany<Record<string, unknown>>(sql`SELECT ${KOLOM_BAHAN} FROM buku_besar_aset WHERE barang_id = ${id}`),
    queryMany<Record<string, unknown>>(sql`
      SELECT r.harga, r.url, r.file_id, b.tahun_anggaran FROM bba_referensi_harga r
      JOIN buku_besar_aset b ON b.id = r.aset_id
      WHERE b.barang_id = ${id} AND (b.usulan_keputusan IS NULL OR b.usulan_keputusan <> 'DITOLAK')
    `),
    ambilDimiliki(id),
    batasCekSekarang(),
  ]);
  const bahan = bahanRows.map(bahanDari);
  const refs: BahanRefBarang[] = refRows.map(r => ({
    harga: r.harga == null ? null : Number(r.harga), url: r.url as string | null, file_id: r.file_id as string | null, tahun_anggaran: Number(r.tahun_anggaran),
  }));
  const ringkas = ringkasPerBarang(bahan, tahun).perBarang.get(id) ?? ringkasKosong();
  const perRuang = new Map<number | null, BahanDimiliki[]>();
  for (const a of dimiliki) perRuang.set(a.lokasi_id, [...(perRuang.get(a.lokasi_id) ?? []), a]);
  return {
    barang: {
      id: Number(barang.id), nama: String(barang.nama ?? ''), kategori_aset: barang.kategori_aset as string | null,
      kategori_id: barang.kategori_id == null ? null : Number(barang.kategori_id),
      jenis_kategori_id: barang.jenis_kategori_id == null ? null : Number(barang.jenis_kategori_id),
      kategori: kat.kategori, jenis_kategori: kat.jenis_kategori, kode_rekening: kat.kode_rekening, kelompok_kib: kat.kelompok_kib,
      satuan: barang.satuan as string | null,
    },
    ringkas, riwayat: riwayatPerTahun(bahan, refs),
    dimiliki: ringkasDimiliki(dimiliki, batas),
    dimiliki_per_ruang: [...perRuang].map(([lokasi_id, xs]) => ({ lokasi_id, lokasi: xs[0].lokasi_nama, ringkas: ringkasDimiliki(xs, batas) }))
      .sort((a, b) => (a.lokasi === null ? 1 : b.lokasi === null ? -1 : a.lokasi.localeCompare(b.lokasi, 'id'))),
  };
}

// ─── Master Ruangan (§15) ───────────────────────────────────────────────────
export interface BbaLokasi {
  id: number; nama: string; urutan: number;
  gedung_aset_id: number | null; gedung_nama: string | null; luas: number | null; pj_nama: string | null; pj_nip: string | null;
  jumlah_aset: number;
  /** Pendataan eksisting lama (Tahap 3, dipensiunkan) — hanya untuk menjelaskan kenapa ruangan tak bisa dihapus. */
  jumlah_pendataan: number;
}

export async function listLokasi(): Promise<BbaLokasi[]> {
  const rows = await queryMany<Record<string, unknown>>(sql`
    SELECT l.id, l.nama, l.urutan, l.gedung_aset_id, COALESCE(g.nama, g.nama_resmi) AS gedung_nama, l.luas, l.pj_nama, l.pj_nip,
           (SELECT COUNT(*) FROM bba_aset a WHERE a.lokasi_id = l.id AND a.status = 'AKTIF') AS jumlah_aset,
           (SELECT COUNT(*) FROM bba_eksisting e WHERE e.lokasi_id = l.id) AS jumlah_pendataan
    FROM bba_lokasi l LEFT JOIN bba_aset g ON g.id = l.gedung_aset_id
    ORDER BY l.urutan ASC, l.nama ASC LIMIT 1000
  `);
  return rows.map(r => ({
    id: Number(r.id), nama: String(r.nama ?? ''), urutan: Number(r.urutan ?? 0),
    gedung_aset_id: r.gedung_aset_id == null ? null : Number(r.gedung_aset_id), gedung_nama: (r.gedung_nama as string | null) ?? null,
    luas: r.luas == null ? null : Number(r.luas), pj_nama: (r.pj_nama as string | null) ?? null, pj_nip: (r.pj_nip as string | null) ?? null,
    jumlah_aset: Number(r.jumlah_aset ?? 0), jumlah_pendataan: Number(r.jumlah_pendataan ?? 0),
  }));
}

export async function createLokasi(namaMentah: string): Promise<{ id: number; nama: string }> {
  const nama = rapikanNamaBarang(namaMentah);
  try {
    return await withTransaction(async ({ tx }) => {
      const mx = await tx`SELECT COALESCE(MAX(urutan), 0) AS m FROM bba_lokasi FOR UPDATE` as Array<{ m: number }>;
      const res = await tx`INSERT INTO bba_lokasi (nama, urutan) VALUES (${nama}, ${Number(mx[0]?.m ?? 0) + 1})` as unknown as Array<{ insertId: number }>;
      return { id: Number(res[0]?.insertId ?? 0), nama };
    });
  } catch (e) {
    if (kodeGalat(e) === 'ER_DUP_ENTRY') throw new BbaLokasiKembarError(nama);
    throw e;
  }
}

/** Kolom yang tidak dikirim tidak disentuh. Gedung = soft-FK: diperiksa KIB C aktif di transaksi yang sama (L68). */
export async function updateLokasi(input: LokasiUpdateInput): Promise<boolean> {
  const nama = input.nama === undefined ? undefined : rapikanNamaBarang(input.nama);
  try {
    return await withTransaction(async ({ tx }) => {
      if (input.gedung_aset_id) {
        const g = await tx`SELECT golongan, status FROM bba_aset WHERE id = ${input.gedung_aset_id} FOR SHARE` as Array<{ golongan: string; status: string }>;
        if (g.length === 0 || g[0].golongan !== 'C' || g[0].status !== 'AKTIF') throw new BbaGedungTidakDikenalError();
      }
      let set = sql`id = id`;
      if (nama !== undefined) set = sql`${set}, nama = ${nama}`;
      if (input.gedung_aset_id !== undefined) set = sql`${set}, gedung_aset_id = ${input.gedung_aset_id}`;
      if (input.luas !== undefined) set = sql`${set}, luas = ${input.luas}`;
      if (input.pj_nama !== undefined) set = sql`${set}, pj_nama = ${input.pj_nama || null}`;
      if (input.pj_nip !== undefined) set = sql`${set}, pj_nip = ${input.pj_nip || null}`;
      const res = await tx`UPDATE bba_lokasi SET ${set} WHERE id = ${input.id}` as unknown as Array<{ affectedRows?: number }>;
      return (res[0]?.affectedRows ?? 0) > 0;
    });
  } catch (e) {
    if (kodeGalat(e) === 'ER_DUP_ENTRY') throw new BbaLokasiKembarError(nama ?? '');
    throw e;
  }
}

export async function hapusLokasi(id: number): Promise<{ nama: string } | null> {
  return withTransaction(async ({ tx }) => {
    const ada = await tx`SELECT nama FROM bba_lokasi WHERE id = ${id} FOR UPDATE` as Array<{ nama: string }>;
    if (ada.length === 0) return null;
    const n = await tx`
      SELECT (SELECT COUNT(*) FROM bba_eksisting WHERE lokasi_id = ${id}) AS n, (SELECT COUNT(*) FROM bba_aset WHERE lokasi_id = ${id}) AS aset
    ` as Array<{ n: number; aset: number }>;
    if (Number(n[0]?.n ?? 0) > 0 || Number(n[0]?.aset ?? 0) > 0) throw new BbaLokasiDipakaiError(Number(n[0].n), Number(n[0].aset));
    await tx`DELETE FROM bba_lokasi WHERE id = ${id}`;
    return { nama: String(ada[0].nama) };
  });
}
