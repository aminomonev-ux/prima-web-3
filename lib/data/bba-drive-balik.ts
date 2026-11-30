// ═══ PRIMA — BBA: perubahan laporan di Google Drive dibawa balik ke PRIMA (docs/konsep/bba/CONCEPT-bba-drive-balik.md) ═══
// Pratinjau tidak menulis apa pun. Terapkan menulis HANYA lewat jalur simpan menu masing-masing (updateAset, createAset,
// tandaiAnggaran, ubahStatusProses, catatPenerimaan, simpanPenawaran) — semua pagarnya berlaku, tiap catatan transaksinya
// sendiri. Aturan baca/gabung: lib/bba/drive-balik.ts (murni), dipakai pratinjau DAN terapkan.
import type ExcelJS from 'exceljs';
import { createHash } from 'node:crypto';
import { sql, queryMany, withTransaction } from '@/lib/data/db';
import { polosSelExcel } from '@/lib/shared/excel-sel';
import {
  LEMBAR_BALIK, NAMA_LEMBAR, NAMA_LEMBAR_LAMA, LEMBAR_BERKAS, KUNCI_KIB, jenisBerkas, judulBerkas, type LembarBalik,
} from '@/lib/bba/laporan-excel';
import {
  bacaLembar, potretDariBahan, potretPenawaran, pilihAsal, gabungTigaArah, barangBelumAda, tampilNilai,
  type BacaanBerkas, type MetaPrima, type PetaLembar, type Potret, type Tinjauan, type NilaiBaku, type UsulUbah, type UsulBaru,
} from '@/lib/bba/drive-balik';
import { JUDUL as JUDUL_KOLOM } from '@/lib/bba/drive-balik';
import { lepasTahanan, type PerubahanLuar, type StatusBerkasDrive } from '@/lib/bba/drive-kirim';
import { selGabungan } from '@/lib/bba/drive-gabungan';
import { bacaPenanda, pilihAsalUnggahan, kunciPotretUnduh } from '@/lib/bba/unggah-laporan';
import { selisihDrive, nilaiMenunggu, bolehLepasOtomatis, saringTetap, kunciSel, type SelMenunggu } from '@/lib/bba/drive-menunggu';
import { bacaMenunggu, kunciMenunggu, tulisMenunggu } from '@/lib/data/bba-drive-menunggu';
import { kunciNamaBarang } from '@/lib/bba/barang';
import { pisahPicKontak } from '@/lib/bba/penawaran';
import type { Anggaran, JenisRencana } from '@/lib/bba/rencana';
import { muatBahanBukuRencana, bahanBukuPenawaran, bacaStatusDrive, tulisStatusDrive, kunciPengirim } from '@/lib/data/bba-laporan';
import { listBarang, createAset, updateAset, tandaiAnggaran, ubahStatusProses, getAsetById, BbaVersionConflictError, type BbaRow } from '@/lib/data/buku-besar-aset';
import { BbaCreateSchema, BbaUpdateSchema, AnggaranSchema, BbaProsesSchema } from '@/lib/data/buku-besar-aset-schemas';
import { catatPenerimaan } from '@/lib/data/bba-penerimaan';
import { PenerimaanSchema } from '@/lib/data/bba-penerimaan-schemas';
import { listPenawaran, simpanPenawaran, type SuratPenawaran } from '@/lib/data/bba-penawaran';
import { PenawaranSimpanSchema } from '@/lib/data/bba-penawaran-schemas';
import { metadataBerkasDrive, unduhRevisiDrive, kodeGalatDrive } from '@/lib/services/drive';
import type { MenuBba } from '@/lib/bba/peran';

export class TinjauanDriveError extends Error {
  constructor(public code: 'TIDAK_ADA' | 'PRATINJAU_BASI' | 'SIBUK' | 'BENTURAN_BELUM_DIPILIH' | 'BERKAS_RUSAK', message: string) { super(message); this.name = 'TinjauanDriveError'; }
}

/** Bagian izin pemegang tiap lembar (§7): Penawaran cukup salah satu. */
export const IZIN_LEMBAR: Record<LembarBalik, MenuBba[]> = { rencana: ['rencana'], pengadaan: ['pengadaan'], penerimaan: ['pengadaan'], penawaran: ['rencana', 'pengadaan'] };

const MAKS_LEMBAR = 20, MAKS_BARIS = 5000, MAKS_KOLOM = 40;

/**
 * Grid sel mentah per lembar laporan (L67: batas lembar/baris/kolom; sel lewat penolong bersama). `lembar` = lembar yang
 * DIKENALI untuk jenis berkas itu — berkas Penawaran yang ditambahi lembar "Rencana" tidak melahirkan rencana.
 */
export async function bacaBerkasLaporan(buf: Buffer, koreksi?: Partial<Record<LembarBalik, PetaLembar>> | null, lembar: readonly LembarBalik[] = LEMBAR_BALIK): Promise<BacaanBerkas> {
  return bacaWorkbookLaporan(await muatWorkbook(buf, 'Berkas di Drive'), koreksi, lembar);
}

async function muatWorkbook(buf: Buffer, nama: string): Promise<ExcelJS.Workbook> {
  const Excel = (await import('exceljs')).default;
  const wb = new Excel.Workbook();
  try { await wb.xlsx.load(buf as unknown as ArrayBuffer); } catch { throw new TinjauanDriveError('BERKAS_RUSAK', `${nama} tidak bisa dibaca sebagai Excel — mungkin disimpan dalam format lain (simpan sebagai .xlsx).`); }
  if (wb.worksheets.length > MAKS_LEMBAR) throw new TinjauanDriveError('BERKAS_RUSAK', `Berkas berisi ${wb.worksheets.length} lembar — paling banyak ${MAKS_LEMBAR}.`);
  return wb;
}

function bacaWorkbookLaporan(wb: ExcelJS.Workbook, koreksi: Partial<Record<LembarBalik, PetaLembar>> | null | undefined, lembar: readonly LembarBalik[]): BacaanBerkas {
  const hasil = {} as BacaanBerkas;
  for (const l of LEMBAR_BALIK) {
    const nama = [NAMA_LEMBAR[l], ...(NAMA_LEMBAR_LAMA[l] ?? [])].map(x => x.toLowerCase());
    const ws = lembar.includes(l) ? wb.worksheets.find(w => nama.includes(w.name.trim().toLowerCase())) : undefined;
    if (!ws) { hasil[l] = { ada: false, peta: null, baris: [] }; continue; }
    const grid: unknown[][] = [];
    ws.eachRow({ includeEmpty: true }, (row, r) => {
      if (r > MAKS_BARIS) return;
      const b: unknown[] = [];
      for (let c = 1; c <= Math.min(row.cellCount, MAKS_KOLOM); c++) b.push(polosSelExcel(row.getCell(c)) ?? '');
      grid[r - 1] = b;
    });
    hasil[l] = bacaLembar(l, Array.from(grid, b => b ?? []), koreksi?.[l]);
  }
  return hasil;
}

/** Label & angka kunci tiap catatan PRIMA sekarang. Penawaran: angka kunci SURAT (yang disimpan `simpanPenawaran`). */
function metaDari(rows: BbaRow[], surat: SuratPenawaran[], penerimaan: Array<{ id: number; rencana_id: number; tgl: string; vol: number }>): MetaPrima {
  const per = new Map(rows.map(r => [r.id, r]));
  const meta: MetaPrima = { rencana: {}, pengadaan: {}, penerimaan: {}, penawaran: {} };
  for (const r of rows) {
    const m = { label: `${r.canonical_id} · ${r.uraian}`, versi: r.version, terkunciUsulan: r.origin === 'USULAN', ditolakUsulan: r.usulan_keputusan === 'DITOLAK' };
    meta.rencana[r.id] = m; meta.pengadaan[r.id] = m;
  }
  for (const p of penerimaan) meta.penerimaan[p.id] = { label: `${per.get(p.rencana_id)?.canonical_id ?? '?'} · diterima ${p.tgl} · ${p.vol} unit` };
  for (const s of surat) for (const i of s.item) meta.penawaran[i.id] = { label: `${s.rekanan} · ${i.nama_barang}`, versi: s.version };
  return meta;
}

export interface Pratinjau {
  /** `tahun` null = berkas Penawaran (tidak terikat tahun). `judul` = nama tampilan berkas. */
  kunci: string; tahun: number | null; judul: string; luar: PerubahanLuar;
  /** Revisi yang dibaca (bisa kepala berkas bila revisi yang dicatat sudah dipangkas Drive). */
  revisiDibaca: string | null; revisiHilang: boolean;
  peta: Partial<Record<LembarBalik, NonNullable<BacaanBerkas[LembarBalik]['peta']>>>;
  lembarHilang: LembarBalik[];
  tinjauan: Tinjauan;
  barangBaru: Array<{ nama: string; mirip: string | null }>;
  asal: { ada: boolean; dikirimPada: string | null; terbaru: boolean };
  /** Sel yang di web sudah dipilih "tetap nilai PRIMA" — tidak ditanyakan lagi (CONCEPT-bba-drive-dua-arah U2). */
  diputuskanWeb: number;
  /**
   * `drive` = berkas yang ditahan di Drive; `unggah` = berkas yang diunggah balik (U5). Unggahan: `luar.revisi` = sidik isi
   * berkas (penjaga "berkas yang diterapkan = yang dipratinjau"), `asalTepat` = asal ditemukan lewat penanda, bukan tebakan.
   */
  sumber: 'drive' | 'unggah';
  asalTepat: boolean | null;
  penanda: boolean;
}

type Bahan = { pratinjau: Pratinjau; rows: BbaRow[]; surat: SuratPenawaran[]; master: Array<{ id: number; nama: string }> };

/**
 * Isi PRIMA SEKARANG untuk satu berkas. Buku tahunan memuat semua lembar termasuk Penawaran: versi lama berkas itu masih
 * berlembar Penawaran, dan suntingannya yang menunggu tetap harus bisa dinilai (konsep §4 #6).
 */
async function primaSekarang(kunci: string): Promise<{ prima: Potret; rows: BbaRow[]; penerimaan: Array<{ id: number; rencana_id: number; tgl: string; vol: number }> }> {
  const jb = jenisBerkas(kunci);
  if (!jb) throw new TinjauanDriveError('TIDAK_ADA', 'Berkas tidak dikenal.');
  if (jb.jenis === 'penawaran') { const b = await bahanBukuPenawaran(); return { prima: potretPenawaran(b.penawaran, b.hariIni), rows: [], penerimaan: [] }; }
  const { bahan, rows } = await muatBahanBukuRencana(jb.tahun!);
  return { prima: potretDariBahan(bahan), rows, penerimaan: bahan.penerimaan };
}

/** Peringatan berkas: kolom asing/ragu di lembar yang ada, dan lembar WAJIB yang hilang (lembar yang hanya dikenali tidak dihitung). */
function hitungPeringatan(kunci: string, berkas: BacaanBerkas): number {
  const jb = jenisBerkas(kunci)!;
  return LEMBAR_BERKAS[jb.jenis].kenal.reduce((n, l) => n + (berkas[l].ada
    ? (berkas[l].peta?.asing.filter(x => x.contoh.length).length ?? 0) + (berkas[l].peta?.ragu.length ?? 0)
    : LEMBAR_BERKAS[jb.jenis].tulis.includes(l) ? 1 : 0), 0);
}

/** Bahan gabung tiga arah satu berkas — dipakai pratinjau/terapkan DAN ringkasan cron (satu jalur baca, L78). */
async function bahanTigaArah(kunci: string, koreksi?: Partial<Record<LembarBalik, PetaLembar>> | null, status?: StatusBerkasDrive) {
  const jb = jenisBerkas(kunci);
  const tahun = jb?.tahun ?? null;
  // Pengirim Drive mengoper status yang sedang dipegangnya (di bawah kunci pengirim, belum ditulis ke DB).
  const s = status ?? (await bacaStatusDrive()).berkas[kunci];
  if (!jb || !s?.luar || !s.file_id) throw new TinjauanDriveError('TIDAK_ADA', 'Tidak ada perubahan Drive yang menunggu ditinjau untuk berkas ini — mungkin sudah ditinjau orang lain.');
  let revisiDibaca: string | null = s.luar.revisi, revisiHilang = false, buf: Buffer;
  try { buf = await unduhRevisiDrive(s.file_id, s.luar.revisi); } catch (e) {
    if (kodeGalatDrive(e) !== 404) throw e;
    // Revisi biner dipangkas Drive (± 30 hari) — yang terbaru dipakai dan disebut.
    buf = await unduhRevisiDrive(s.file_id, null); revisiDibaca = null; revisiHilang = true;
  }
  const berkas = await bacaBerkasLaporan(buf, koreksi, LEMBAR_BERKAS[jb.jenis].kenal);
  const [{ prima, rows, penerimaan }, surat, masterBarang, kandidat] = await Promise.all([
    primaSekarang(kunci), listPenawaran(), listBarang(),
    queryMany<{ isi: unknown; dikirim_pada: string }>(sql`SELECT isi, DATE_FORMAT(dikirim_pada, '%Y-%m-%d %H:%i') AS dikirim_pada FROM bba_drive_potret WHERE kunci = ${kunci} ORDER BY id`),
  ]);
  const potret = kandidat.map(k => (typeof k.isi === 'string' ? JSON.parse(k.isi) : k.isi) as Potret);
  const i = pilihAsal(berkas, potret);
  return { jenis: jb.jenis, tahun, luar: s.luar, revisiDibaca, revisiHilang, berkas, asal: i >= 0 ? potret[i] : null, i, kandidat, prima,
    meta: metaDari(rows, surat, penerimaan), rows, surat, masterBarang };
}

async function susunPratinjau(kunci: string, koreksi?: Partial<Record<LembarBalik, PetaLembar>> | null): Promise<Bahan> {
  const b = await bahanTigaArah(kunci, koreksi);
  const ringkas = await bacaMenunggu(kunci);
  return susunDari(kunci, b, ringkas?.revisi === b.luar.revisi ? ringkas.tetap : undefined, { sumber: 'drive', asalTepat: null, penanda: false });
}

type BahanTiga = Awaited<ReturnType<typeof bahanTigaArah>>;
function susunDari(kunci: string, b: BahanTiga, tetap: Record<string, NilaiBaku> | undefined, asalUnggah: Pick<Pratinjau, 'sumber' | 'asalTepat' | 'penanda'>): Bahan {
  const { berkas, i, kandidat } = b;
  const { tinjauan, diputuskan } = saringTetap(gabungTigaArah(berkas, b.asal, b.prima, b.meta), tetap);
  const master = b.masterBarang.map(x => ({ id: x.id, nama: x.nama }));
  return {
    rows: b.rows, surat: b.surat, master,
    pratinjau: {
      kunci, tahun: b.tahun, judul: judulBerkas(kunci), luar: b.luar, revisiDibaca: b.revisiDibaca, revisiHilang: b.revisiHilang,
      peta: Object.fromEntries(LEMBAR_BALIK.filter(l => berkas[l].peta).map(l => [l, berkas[l].peta!])),
      lembarHilang: LEMBAR_BERKAS[b.jenis].tulis.filter(l => !berkas[l].ada),
      tinjauan, barangBaru: barangBelumAda(tinjauan, master.map(x => x.nama)),
      asal: { ada: i >= 0, dikirimPada: i >= 0 ? kandidat[i].dikirim_pada : null, terbaru: i === kandidat.length - 1 },
      diputuskanWeb: diputuskan, ...asalUnggah,
    },
  };
}

// ─── Berkas gabungan selama ditahan (CONCEPT-bba-penawaran-master §4 #2, U1) ─

/**
 * Sel Drive yang masih menunggu, isi PENUH, untuk kiriman gabungan. Membaca revisi tahanan & potret asal lewat jalur baca yang
 * SAMA dengan tinjauan; `prima` = isi yang akan ditulis (bukan bacaan kedua — simpanan di selanya tidak boleh membuat berkas &
 * selnya berbeda pendapat). `null` = tidak bisa digabung (tanpa asal, revisi terpangkas): berkas tetap dibekukan.
 */
export async function selGabunganBerkas(kunci: string, status: StatusBerkasDrive, prima: Potret, tetap: Record<string, NilaiBaku>): Promise<ReturnType<typeof selGabungan> | null> {
  const b = await bahanTigaArah(kunci, null, status);
  if (!b.asal || b.revisiHilang) return null;
  return selGabungan(b.berkas, b.asal, prima, b.meta, tetap);
}

// ─── Perubahan menunggu per baris (CONCEPT-bba-drive-dua-arah U2) ───────────

/**
 * Cron, sesudah memeriksa Drive: untuk berkas yang ditahan, susun ringkasan sel yang diubah di Drive (sekali per revisi — isinya
 * tidak bergantung PRIMA), lalu lepas tahanan sendiri bila semuanya sudah diputuskan di web. Gagal Drive di sini tidak
 * menggagalkan cron; putaran berikutnya mencoba lagi.
 */
export async function segarkanMenunggu(): Promise<Array<{ kunci: string; dilepas: boolean; galat?: string }>> {
  const hasil: Array<{ kunci: string; dilepas: boolean; galat?: string }> = [];
  for (const [kunci, s] of Object.entries((await bacaStatusDrive()).berkas)) {
    if (!jenisBerkas(kunci) || !s.luar || !s.file_id) continue;
    try {
      let ringkas = await bacaMenunggu(kunci);
      if (ringkas?.revisi !== s.luar.revisi) {
        const b = await bahanTigaArah(kunci);
        const sel = selisihDrive(b.berkas, b.asal, b.prima, b.meta);
        const peringatan = hitungPeringatan(kunci, b.berkas) + (b.revisiHilang ? 1 : 0);
        const revisi = b.luar.revisi;
        ringkas = await withTransaction(async ({ tx }) => {
          await kunciMenunggu(tx, kunci);
          // Tahanan bisa berganti/dilepas selama berkas diunduh — ringkasan revisi lama tidak ditulis.
          if ((await bacaStatusDrive()).berkas[kunci]?.luar?.revisi !== revisi) return null;
          const r = { revisi, ...sel, peringatan, tetap: {} };
          await tulisMenunggu(tx, kunci, r);
          return r;
        });
        if (!ringkas) continue;
      }
      const menunggu = nilaiMenunggu(ringkas, (await primaSekarang(kunci)).prima);
      if (!bolehLepasOtomatis(ringkas, menunggu)) { hasil.push({ kunci, dilepas: false }); continue; }
      const kepala = await metadataBerkasDrive(s.file_id);
      // Disunting lagi sesudah ringkasan disusun = ada yang belum terlihat; putaran berikutnya mendeteksi revisi barunya.
      if (!s.luar.tertimpa && kepala.md5 !== s.luar.md5) { hasil.push({ kunci, dilepas: false }); continue; }
      const dilepas = await withTransaction(async ({ tx }) => {
        if (!(await kunciPengirim(tx))) return false;
        const st = await bacaStatusDrive();
        const s0 = st.berkas[kunci];
        if (!s0?.luar || s0.luar.revisi !== ringkas!.revisi) return false;
        st.berkas[kunci] = lepasTahanan(s0, kepala.md5);
        await tulisStatusDrive(tx, st);
        await kunciMenunggu(tx, kunci);
        await tulisMenunggu(tx, kunci, null);
        return true;
      });
      hasil.push({ kunci, dilepas });
    } catch (e) {
      console.error('[drive-menunggu]', kunci, e);
      hasil.push({ kunci, dilepas: false, galat: e instanceof Error ? e.message : String(e) });
    }
  }
  return hasil;
}

export type MenungguBerkas = { kunci: string; tahun: number | null; revisi: string; oleh: string | null; pada: string | null; terpotong: boolean; baru: number; sel: SelMenunggu[] };

/**
 * Untuk layar: sel yang masih menunggu, dinilai terhadap PRIMA SEKARANG. Hanya membaca DB — tidak pernah menunggu Google.
 * `tahun` menyaring buku tahunan; berkas Penawaran (tanpa tahun) selalu ikut.
 */
export async function menungguPerBaris(tahun?: number): Promise<MenungguBerkas[]> {
  const st = await bacaStatusDrive();
  const hasil: MenungguBerkas[] = [];
  for (const [kunci, s] of Object.entries(st.berkas)) {
    const jb = jenisBerkas(kunci);
    if (!jb || !s.luar || (tahun && jb.tahun !== null && jb.tahun !== tahun)) continue;
    const r = await bacaMenunggu(kunci);
    if (!r || r.revisi !== s.luar.revisi) continue;
    hasil.push({ kunci, tahun: jb.tahun, revisi: r.revisi, oleh: s.luar.oleh, pada: s.luar.pada, terpotong: r.terpotong, baru: r.baru,
      sel: nilaiMenunggu(r, (await primaSekarang(kunci)).prima) });
  }
  return hasil;
}

/**
 * "Tetap nilai PRIMA" dari web: isi Drive sel itu ditolak — tinjauan tidak menanyakannya lagi, dan ia tidak menahan lepas
 * otomatis. Hanya untuk revisi yang sedang ditahan (revisi lama = 409, layar memuat ulang).
 */
export async function tetapkanNilaiPrima(kunci: string, revisi: string, l: LembarBalik, id: number, k: string): Promise<{ judul: string; drive: NilaiBaku }> {
  return withTransaction(async ({ tx }) => {
    await kunciMenunggu(tx, kunci);
    const r = await bacaMenunggu(kunci, tx);
    const s = (await bacaStatusDrive()).berkas[kunci];
    if (!r || !s?.luar || r.revisi !== revisi || s.luar.revisi !== revisi) throw new TinjauanDriveError('PRATINJAU_BASI', 'Berkas di Drive sudah berubah lagi atau sudah ditinjau — daftar dimuat ulang.');
    const sel = r.sel.find(x => x.l === l && x.id === id && x.k === k);
    if (!sel) throw new TinjauanDriveError('TIDAK_ADA', 'Perubahan Drive ini tidak ada lagi di daftar.');
    await tulisMenunggu(tx, kunci, { ...r, tetap: { ...r.tetap, [kunciSel(l, id, k)]: sel.d } });
    return { judul: JUDUL_KOLOM[l][k] ?? k, drive: sel.d };
  });
}

export async function pratinjauDriveBalik(kunci: string, koreksi?: Partial<Record<LembarBalik, PetaLembar>> | null): Promise<Pratinjau> {
  return (await susunPratinjau(kunci, koreksi)).pratinjau;
}

/** Status untuk spanduk: berkas yang menunggu ditinjau. Hanya membaca DB. */
export type MenungguTinjau = { kunci: string; tahun: number | null; judul: string; jenis: 'tinjau' | 'kib'; luar: PerubahanLuar; gabunganPada: string | null };
export async function menungguTinjauan(): Promise<MenungguTinjau[]> {
  const st = await bacaStatusDrive();
  return Object.entries(st.berkas).flatMap(([kunci, s]): MenungguTinjau[] => {
    if (!s.luar) return [];
    if (kunci === KUNCI_KIB) return [{ kunci, tahun: null, judul: judulBerkas(kunci), jenis: 'kib' as const, luar: s.luar, gabunganPada: null }];
    const jb = jenisBerkas(kunci);
    return jb ? [{ kunci, tahun: jb.tahun, judul: judulBerkas(kunci), jenis: 'tinjau' as const, luar: s.luar, gabunganPada: s.gabungan_pada ?? null }] : [];
  });
}

// ─── Berkas KIB yang disunting di Drive (CONCEPT-bba-penawaran-master §4 #1) ──

/**
 * Isi berkas KIB versi Drive yang menahan kiriman (revisi yang tercatat; kalau dipangkas Drive, kepala berkas). Isinya TIDAK
 * dibawa balik — sumber KIB = impor sistem aset provinsi; orangnya mengunduh lalu membetulkan di sana bila perlu.
 */
export async function unduhKibDrive(): Promise<{ buf: Buffer; luar: PerubahanLuar; revisiHilang: boolean }> {
  const s = (await bacaStatusDrive()).berkas[KUNCI_KIB];
  if (!s?.luar || !s.file_id) throw new TinjauanDriveError('TIDAK_ADA', 'Berkas KIB di Drive tidak sedang ditahan — mungkin sudah ditimpa orang lain.');
  try { return { buf: await unduhRevisiDrive(s.file_id, s.luar.revisi), luar: s.luar, revisiHilang: false }; } catch (e) {
    if (kodeGalatDrive(e) !== 404) throw e;
    return { buf: await unduhRevisiDrive(s.file_id, null), luar: s.luar, revisiHilang: true };
  }
}

/** "Timpa dengan versi PRIMA": tahanan dilepas tanpa menulis apa pun ke data — kiriman berikutnya PASTI jalan dan menimpa berkas. */
export async function timpaKibDrive(revisi: string): Promise<PerubahanLuar> {
  return abaikanDriveBalik(KUNCI_KIB, revisi);
}

// ─── Terapkan ────────────────────────────────────────────────────────────────

export type PilihUbah = { lembar: LembarBalik; id: number; versi: number | null; sel: Record<string, 'drive' | 'prima'> };
export type PilihBaru = { lembar: LembarBalik; baris: number };
export interface PilihanTerapkan {
  kunci: string; revisi: string;
  peta?: Partial<Record<LembarBalik, PetaLembar>> | null;
  ubah: PilihUbah[]; baru: PilihBaru[];
  /** Nama barang baru yang disetujui dibuat di Master. */
  barangBaru: string[];
  /** "Maksudnya …?" — kunci nama berkas → nama Master yang dipilih (tidak ada = tidak dipetakan). */
  barangPeta: Record<string, string>;
}
export interface HasilTerapkan { diterapkan: string[]; ditolak: string[] }

/** Kalimat galat jalur simpan untuk laporan (semua galat BBA berkalimat manusia). */
const sebab = (e: unknown) => (e instanceof BbaVersionConflictError ? 'diubah orang lain di PRIMA sesudah pratinjau dibuka' : e instanceof Error ? e.message : String(e));
const s = (v: NilaiBaku | undefined) => (v === null || v === undefined ? null : String(v));
const n = (v: NilaiBaku | undefined) => (v === null || v === undefined ? null : Number(v));

/**
 * Terapkan pilihan (§7). Memegang kunci pengirim Drive selama berjalan (status berkas satu JSON dengan cron; cron yang datang
 * di tengah menjawab "sibuk"). Pratinjau dihitung ULANG dari revisi yang sama; yang dikirim layar hanya pilihan.
 */
export async function terapkanDriveBalik(p: PilihanTerapkan, userId: number, izin: Record<MenuBba, string>): Promise<HasilTerapkan & { pratinjau: Pratinjau }> {
  return withTransaction(async ({ tx }) => {
    if (!(await kunciPengirim(tx))) throw new TinjauanDriveError('SIBUK', 'Salinan otomatis ke Drive sedang berjalan, atau perubahan ini sedang diterapkan orang lain. Coba lagi sebentar lagi.');
    const bahan = await susunPratinjau(p.kunci, p.peta);
    const { pratinjau } = bahan;
    const st = await bacaStatusDrive();
    const s0 = st.berkas[p.kunci]!;
    if (pratinjau.luar.revisi !== p.revisi) throw new TinjauanDriveError('PRATINJAU_BASI', 'Berkas di Drive diubah lagi sesudah pratinjau dibuka — pratinjau dimuat ulang.');
    const kepala = await metadataBerkasDrive(s0.file_id!);
    if (!pratinjau.luar.tertimpa && kepala.md5 !== pratinjau.luar.md5) throw new TinjauanDriveError('PRATINJAU_BASI', 'Berkas di Drive baru saja disimpan lagi — pratinjau dimuat ulang supaya suntingan terbarunya ikut ditinjau.');
    const hasil = await terapkanPilihan(p, bahan, userId, izin);

    // Tinjauan selesai: tahanan dilepas; kiriman berikutnya menimpa berkas dengan hasil gabungan.
    st.berkas[p.kunci] = lepasTahanan(s0, kepala.md5);
    await tulisStatusDrive(tx, st);
    await tx`DELETE FROM bba_drive_potret WHERE kunci = ${p.kunci} AND id < (SELECT m FROM (SELECT MAX(id) AS m FROM bba_drive_potret WHERE kunci = ${p.kunci}) AS x)`;
    await kunciMenunggu(tx, p.kunci);
    await tulisMenunggu(tx, p.kunci, null);
    return { ...hasil, pratinjau };
  });
}

/**
 * Badan Terapkan — SATU untuk berkas Drive yang ditahan DAN berkas unggahan (U5): izin per lembar, benturan wajib dipilih, jalur
 * simpan tiap menu dengan pagarnya. Yang berbeda antar keduanya hanya penjaga di sekelilingnya (tahanan Drive / sidik berkas).
 */
async function terapkanPilihan(p: PilihanTerapkan, { pratinjau, rows, surat, master }: Bahan, userId: number, izin: Record<MenuBba, string>): Promise<HasilTerapkan> {

  const boleh = (l: LembarBalik) => IZIN_LEMBAR[l].some(m => izin[m] === 'EDIT');
  const hasil: HasilTerapkan = { diterapkan: [], ditolak: [] };
  const t = pratinjau.tinjauan;
  const cariUbah = (l: LembarBalik, id: number) => t.ubah.find(u => u.lembar === l && u.id === id);
  const cariBaru = (l: LembarBalik, b: number) => t.baru.find(x => x.lembar === l && x.baris === b);

  // Benturan wajib dipilih — layar mematikan Terapkan, tapi pagarnya di sini (L82).
  for (const pu of p.ubah) {
    const u = cariUbah(pu.lembar, pu.id);
    const belum = u?.sel.filter(x => x.jenis === 'benturan' && !pu.sel[x.kunci]) ?? [];
    if (belum.length) throw new TinjauanDriveError('BENTURAN_BELUM_DIPILIH', `${u!.label}: pilih dulu "pakai Drive" atau "pakai PRIMA" untuk ${belum.map(x => x.judul).join(', ')}.`);
  }

  // Barang: Master (tanpa beda huruf) → "maksudnya …?" → baru yang disetujui → tidak ditautkan.
  const perNama = new Map(master.map(b => [kunciNamaBarang(b.nama), b]));
  const disetujui = new Set(p.barangBaru.map(kunciNamaBarang));
  const barang = (nama: NilaiBaku | undefined): { barang_id?: number | null; barang_baru?: string } | null => {
    if (nama === null || nama === undefined || nama === '') return { barang_id: null };
    const k = kunciNamaBarang(String(nama));
    const ada = perNama.get(k) ?? (p.barangPeta[k] ? perNama.get(kunciNamaBarang(p.barangPeta[k])) : undefined);
    if (ada) return { barang_id: ada.id };
    return disetujui.has(k) ? { barang_baru: String(nama) } : null;
  };

  const versiKini = new Map(rows.map(r => [r.id, r.version]));
  const segarkanVersi = async (id: number) => { const r = await getAsetById(id); if (r) versiKini.set(id, r.version); };
  const coba = async (label: string, f: () => Promise<string | void>) => {
    try { const x = await f(); hasil.diterapkan.push(x ? `${label}: ${x}` : label); } catch (e) {
      if (!(e instanceof Error) || e.name === 'Error') console.error('[drive-balik]', e);
      hasil.ditolak.push(`${label}: ${sebab(e)}`);
    }
  };
  const nilaiDipilih = (u: UsulUbah, pu: PilihUbah) => Object.fromEntries(u.sel.filter(x => pu.sel[x.kunci] === 'drive').map(x => [x.kunci, x.drive]));
  const keputusan = async (id: number, a: NilaiBaku | undefined) => {
    if (a !== 'DIDANAI' && a !== 'TIDAK_DIDANAI' && a !== 'BELUM') return;
    const z = AnggaranSchema.parse({ item: [{ id, expected_version: versiKini.get(id)!, anggaran: a as Anggaran }] });
    await tandaiAnggaran(z, userId); await segarkanVersi(id);
  };

  // 1. Rencana yang berubah.
  for (const pu of p.ubah.filter(x => x.lembar === 'rencana')) {
    const u = cariUbah('rencana', pu.id);
    if (!u) { hasil.ditolak.push(`Rencana #${pu.id}: tidak ada lagi di pratinjau terbaru`); continue; }
    if (!boleh('rencana')) { hasil.ditolak.push(`${u.label}: izin Anda di bagian Rencana hanya melihat`); continue; }
    if (pu.versi !== u.versi) { hasil.ditolak.push(`${u.label}: diubah orang lain di PRIMA sesudah pratinjau dibuka — buka pratinjau lagi`); continue; }
    const v = nilaiDipilih(u, pu);
    if (!Object.keys(v).length) continue;
    await coba(u.label, async () => {
      const isian: Record<string, unknown> = { id: pu.id, expected_version: versiKini.get(pu.id)! };
      for (const k of ['uraian', 'satuan', 'alasan', 'kode_rekening'] as const) if (k in v) isian[k] = s(v[k]);
      // Sel angka yang dikosongkan bukan "nol" — tidak diubah, disebut.
      let catatan = '';
      for (const [k, kol] of [['vol', 'vol'], ['harga', 'harga']] as const) {
        if (!(k in v)) continue;
        if (v[k] === null) catatan += ` (${k === 'vol' ? 'Vol' : 'Harga'} dikosongkan di berkas — tidak diubah)`;
        else isian[kol] = n(v[k]);
      }
      if ('sumber' in v && v.sumber) isian.sumber_anggaran = v.sumber;
      if ('jenis' in v) isian.jenis_rencana = (v.jenis as JenisRencana | null) ?? null;
      if ('barang' in v) { const b = barang(v.barang); if (b) Object.assign(isian, b); else catatan = ` (barang "${v.barang}" belum ada di Master — tidak ditautkan)`; }
      if (Object.keys(isian).length > 2) {
        const z = BbaUpdateSchema.safeParse(isian);
        if (!z.success) throw new Error(z.error.issues[0].message);
        await updateAset(z.data, userId); await segarkanVersi(pu.id);
      }
      if ('keputusan' in v) await keputusan(pu.id, v.keputusan);
      return `${u.sel.filter(x => x.kunci in v).map(x => `${x.judul} ${tampilNilai(x.prima)} → ${tampilNilai(x.drive)}`).join('; ')}${catatan}`;
    });
  }

  // 2. Rencana baru.
  for (const pb of p.baru.filter(x => x.lembar === 'rencana')) {
    const b = cariBaru('rencana', pb.baris);
    if (!b || b.tolak || pratinjau.tahun === null) { hasil.ditolak.push(`Rencana baris ${pb.baris}: ${b?.tolak ?? 'tidak ada lagi di pratinjau terbaru'}`); continue; }
    const tahunRencana = pratinjau.tahun;
    if (!boleh('rencana')) { hasil.ditolak.push(`Rencana baris ${pb.baris}: izin Anda di bagian Rencana hanya melihat`); continue; }
    await coba(`Rencana baru (baris ${pb.baris}) ${b.label}`, async () => {
      const v = b.nilai;
      const bar = barang(v.barang);
      const z = BbaCreateSchema.safeParse({
        tahun_anggaran: tahunRencana, uraian: s(v.uraian), sumber_anggaran: v.sumber ?? 'BLUD', vol: n(v.vol) ?? 0, harga: n(v.harga) ?? 0,
        satuan: s(v.satuan), alasan: s(v.alasan), kode_rekening: s(v.kode_rekening), jenis_rencana: v.jenis ?? null, ...(bar ?? {}),
      });
      if (!z.success) throw new Error(z.error.issues[0].message);
      const r = await createAset(z.data, userId);
      await segarkanVersi(r.id);
      let ket = r.canonical_id;
      if (v.keputusan && v.keputusan !== 'BELUM') {
        try { await keputusan(r.id, v.keputusan); } catch (e) { ket += ` — dibuat, tapi keputusan tidak diterapkan: ${sebab(e)}`; }
      }
      return ket + (bar ? '' : ` (barang "${v.barang}" belum ada di Master — tidak ditautkan)`);
    });
  }

  // 3. Pengadaan: tanggal pesan.
  for (const pu of p.ubah.filter(x => x.lembar === 'pengadaan')) {
    const u = cariUbah('pengadaan', pu.id);
    if (!u) { hasil.ditolak.push(`Pengadaan #${pu.id}: tidak ada lagi di pratinjau terbaru`); continue; }
    if (!boleh('pengadaan')) { hasil.ditolak.push(`${u.label}: izin Anda di bagian Pengadaan hanya melihat`); continue; }
    if (pu.versi !== u.versi) { hasil.ditolak.push(`${u.label}: diubah orang lain di PRIMA sesudah pratinjau dibuka — buka pratinjau lagi`); continue; }
    const v = nilaiDipilih(u, pu);
    if (!('tgl_pesan' in v)) continue;
    await coba(u.label, async () => {
      const tgl = s(v.tgl_pesan);
      const z = BbaProsesSchema.safeParse({ id: pu.id, expected_version: versiKini.get(pu.id)!, status: tgl ? 'DIPROSES' : 'DIRENCANAKAN', tgl_proses: tgl });
      if (!z.success) throw new Error(z.error.issues[0].message);
      await ubahStatusProses(z.data, userId); await segarkanVersi(pu.id);
      return tgl ? `dipesan ${tgl}` : 'pesanan dibatalkan';
    });
  }

  // 4. Penerimaan baru.
  const perKode = new Map(rows.map(r => [r.canonical_id.toUpperCase(), r]));
  for (const pb of p.baru.filter(x => x.lembar === 'penerimaan')) {
    const b = cariBaru('penerimaan', pb.baris);
    if (!b || b.tolak) { hasil.ditolak.push(`Penerimaan baris ${pb.baris}: ${b?.tolak ?? 'tidak ada lagi di pratinjau terbaru'}`); continue; }
    if (!boleh('penerimaan')) { hasil.ditolak.push(`Penerimaan baris ${pb.baris}: izin Anda di bagian Pengadaan hanya melihat`); continue; }
    await coba(`Penerimaan baru (baris ${pb.baris}) ${b.label}`, async () => {
      const r = perKode.get(String(b.nilai.kode ?? '').toUpperCase());
      if (!r) throw new Error(`kode ${b.nilai.kode} tidak ada di rencana ${pratinjau.tahun}`);
      const z = PenerimaanSchema.safeParse({
        rencana_id: r.id, expected_version: versiKini.get(r.id)!, tgl: s(b.nilai.tgl), vol: n(b.nilai.vol), harga_satuan: n(b.nilai.harga) ?? 0,
        merk_tipe: s(b.nilai.merk), penyedia: s(b.nilai.penyedia), catatan: s(b.nilai.catatan),
      });
      if (!z.success) throw new Error(z.error.issues[0].message);
      await catatPenerimaan(z.data, userId); await segarkanVersi(r.id);
    });
  }

  // 5. Penawaran: per surat, dari isi PRIMA SEKARANG + perubahan yang disetujui + item baru (§6A aturan 2).
  if (p.ubah.some(x => x.lembar === 'penawaran') || p.baru.some(x => x.lembar === 'penawaran')) {
    if (!boleh('penawaran')) hasil.ditolak.push('Penawaran: izin Anda di bagian Rencana dan Pengadaan hanya melihat');
    else await terapkanPenawaran(p, t, surat, barang, userId, hasil);
  }
  return hasil;
}

// ─── Laporan yang diunggah balik (CONCEPT-bba-penawaran-master §4 #5, U5) ───

/**
 * Bahan gabung tiga arah berkas UNGGAHAN. Kunci berkas dari penanda tersembunyi; tanpa penanda dari tempat tombol ditekan
 * (`petunjuk`). Asal = potret yang sidiknya = penanda (unduhan ATAU kiriman Drive), kalau tidak ada potret paling cocok.
 */
async function bahanUnggahan(buf: Buffer, petunjuk: string | null, koreksi?: Partial<Record<LembarBalik, PetaLembar>> | null) {
  const wb = await muatWorkbook(buf, 'Berkas yang diunggah');
  const penanda = bacaPenanda(wb);
  const kunci = penanda?.kunci ?? petunjuk;
  const jb = kunci ? jenisBerkas(kunci) : null;
  if (!kunci || !jb) throw new TinjauanDriveError('BERKAS_RUSAK', 'Berkas ini tidak dikenali sebagai laporan BBA (Rencana s.d. Pengadaan atau Penawaran Rekanan) — unggah berkas hasil Unduh Excel atau salinan Drive PRIMA.');
  const berkas = bacaWorkbookLaporan(wb, koreksi, LEMBAR_BERKAS[jb.jenis].kenal);
  if (!LEMBAR_BERKAS[jb.jenis].kenal.some(l => berkas[l].ada)) throw new TinjauanDriveError('BERKAS_RUSAK', `Berkas ini tidak berisi lembar ${judulBerkas(kunci)} — mungkin berkas lain.`);
  const [{ prima, rows, penerimaan }, surat, masterBarang, kandidat] = await Promise.all([
    primaSekarang(kunci), listPenawaran(), listBarang(),
    queryMany<{ isi: unknown; dikirim_pada: string }>(sql`SELECT isi, DATE_FORMAT(dikirim_pada, '%Y-%m-%d %H:%i') AS dikirim_pada FROM bba_drive_potret WHERE kunci IN (${kunci}, ${kunciPotretUnduh(kunci)}) ORDER BY dikirim_pada, id`),
  ]);
  const potret = kandidat.map(k => (typeof k.isi === 'string' ? JSON.parse(k.isi) : k.isi) as Potret);
  const { i, tepat } = pilihAsalUnggahan(berkas, potret, penanda?.sidik ?? null);
  // `revisi` = sidik isi berkas: Terapkan mengunggah berkas yang sama lagi, beda isi = pratinjau basi.
  const luar: PerubahanLuar = { revisi: createHash('sha256').update(buf).digest('hex').slice(0, 40), md5: createHash('md5').update(buf).digest('hex'), oleh: null, pada: null, tertimpa: false };
  return { kunci, penanda: !!penanda, tepat, bahan: { jenis: jb.jenis, tahun: jb.tahun, luar, revisiDibaca: null, revisiHilang: false, berkas, asal: i >= 0 ? potret[i] : null, i, kandidat, prima,
    meta: metaDari(rows, surat, penerimaan), rows, surat, masterBarang } satisfies BahanTiga };
}

export async function pratinjauUnggahan(buf: Buffer, petunjuk: string | null, koreksi?: Partial<Record<LembarBalik, PetaLembar>> | null): Promise<Pratinjau> {
  const u = await bahanUnggahan(buf, petunjuk, koreksi);
  return susunDari(u.kunci, u.bahan, undefined, { sumber: 'unggah', asalTepat: u.tepat, penanda: u.penanda }).pratinjau;
}

/**
 * Terapkan berkas unggahan. Tanpa kunci pengirim Drive & tanpa menyentuh status Drive: tiap jalur simpan memegang kunci & angka
 * kuncinya sendiri, dan kiriman Drive berikutnya mengikuti isi PRIMA seperti biasa.
 */
export async function terapkanUnggahan(buf: Buffer, petunjuk: string | null, p: PilihanTerapkan, userId: number, izin: Record<MenuBba, string>): Promise<HasilTerapkan & { pratinjau: Pratinjau }> {
  const u = await bahanUnggahan(buf, petunjuk, p.peta);
  if (u.kunci !== p.kunci || u.bahan.luar.revisi !== p.revisi) throw new TinjauanDriveError('PRATINJAU_BASI', 'Berkas yang diunggah berbeda dengan yang dipratinjau — pilih berkasnya lagi.');
  const bahan = susunDari(u.kunci, u.bahan, undefined, { sumber: 'unggah', asalTepat: u.tepat, penanda: u.penanda });
  return { ...(await terapkanPilihan(p, bahan, userId, izin)), pratinjau: bahan.pratinjau };
}

/** Kolom lembar Penawaran milik SURAT (bukan item): diubah di satu baris = diubah untuk suratnya. */
const KOLOM_KEPALA = ['rekanan', 'nomor', 'tgl_surat', 'berlaku', 'jenis_surat', 'pic', 'kontak', 'masa', 'syarat', 'status_tl'] as const;

type Barang = (nama: NilaiBaku | undefined) => { barang_id?: number | null; barang_baru?: string } | null;

async function terapkanPenawaran(p: PilihanTerapkan, t: Tinjauan, surat: SuratPenawaran[], barang: Barang, userId: number, hasil: HasilTerapkan): Promise<void> {
  const norm = (v: NilaiBaku | undefined) => String(v ?? '').toLowerCase().replace(/\s+/g, ' ').trim();
  const kunciSurat = (rekanan: NilaiBaku | undefined, nomor: NilaiBaku | undefined, tgl: NilaiBaku | undefined) => `${norm(rekanan)}|${norm(nomor)}|${tgl ?? ''}`;
  const suratItem = new Map(surat.flatMap(x => x.item.map(i => [i.id, x] as const)));
  type Rencana = { surat: SuratPenawaran | null; kepala: Record<string, NilaiBaku>; ubah: Map<number, Record<string, NilaiBaku>>; baru: UsulBaru[]; label: string[] };
  const perSurat = new Map<string, Rencana>();
  const ambil = (k: string, sr: SuratPenawaran | null, kepala: Record<string, NilaiBaku>) => {
    if (!perSurat.has(k)) perSurat.set(k, { surat: sr, kepala, ubah: new Map(), baru: [], label: [] });
    return perSurat.get(k)!;
  };
  for (const pu of p.ubah.filter(x => x.lembar === 'penawaran')) {
    const u = t.ubah.find(x => x.lembar === 'penawaran' && x.id === pu.id);
    const sr = suratItem.get(pu.id);
    if (!u || !sr) { hasil.ditolak.push(`Penawaran item #${pu.id}: tidak ada lagi`); continue; }
    if (pu.versi !== u.versi) { hasil.ditolak.push(`${u.label}: surat ini diubah orang lain di PRIMA sesudah pratinjau dibuka — buka pratinjau lagi`); continue; }
    const v = Object.fromEntries(u.sel.filter(x => pu.sel[x.kunci] === 'drive').map(x => [x.kunci, x.drive]));
    const r = ambil(`id:${sr.id}`, sr, {});
    for (const k of KOLOM_KEPALA) if (k in v && !(k in r.kepala)) r.kepala[k] = v[k];
    r.ubah.set(pu.id, v); r.label.push(u.label);
  }
  for (const pb of p.baru.filter(x => x.lembar === 'penawaran')) {
    const b = t.baru.find(x => x.lembar === 'penawaran' && x.baris === pb.baris);
    if (!b || b.tolak) { hasil.ditolak.push(`Penawaran baris ${pb.baris}: ${b?.tolak ?? 'tidak ada lagi di pratinjau terbaru'}`); continue; }
    const k = kunciSurat(b.nilai.rekanan, b.nilai.nomor, b.nilai.tgl_surat);
    // Surat yang sama (rekanan + no. + tgl) — termasuk yang baru dibuat orang lain di PRIMA — digabung, bukan kembar.
    const ada = surat.find(x => kunciSurat(x.rekanan, x.nomor_surat, x.tgl_surat) === k);
    const r = ada ? ambil(`id:${ada.id}`, ada, {}) : ambil(`baru:${k}`, null, Object.fromEntries(KOLOM_KEPALA.filter(x => x in b.nilai).map(x => [x, b.nilai[x]])));
    r.baru.push(b); r.label.push(`baris ${b.baris} ${b.label}`);
  }
  for (const r of perSurat.values()) {
    const judul = r.surat ? `Surat ${r.surat.rekanan}${r.surat.nomor_surat ? ` No. ${r.surat.nomor_surat}` : ''}` : `Surat baru ${r.kepala.rekanan ?? ''}`;
    try {
      const catatan: string[] = [];
      type DasarItem = { barang_id: number | null; nama_barang: string; merk_tipe: string | null; spesifikasi: string | null; satuan: string | null; harga_satuan: number | null };
      const kolomItem = (v: Record<string, NilaiBaku>, dasar: DasarItem) => {
        const item: Record<string, unknown> = { ...dasar };
        if ('nama' in v) item.nama_barang = s(v.nama);
        if ('merk' in v) item.merk_tipe = s(v.merk);
        // Kolom Matriks hanya dikirim bila ada di berkas — selebihnya jangan sentuh (L87, simpanPenawaran).
        if ('merek' in v) item.merk = s(v.merek);
        if ('pajak' in v) item.status_pajak = v.pajak ?? null;
        if ('tautan' in v) item.tautan = s(v.tautan);
        if ('garansi' in v) item.garansi = s(v.garansi);
        if ('spesifikasi' in v) item.spesifikasi = s(v.spesifikasi);
        if ('satuan' in v) item.satuan = s(v.satuan);
        if ('harga' in v) item.harga_satuan = v.harga === null ? null : n(v.harga);
        if ('barang' in v) {
          const b = barang(v.barang);
          if (b) { delete item.barang_id; Object.assign(item, b.barang_baru ? { barang_baru: b.barang_baru } : { barang_id: b.barang_id }); }
          else catatan.push(`barang "${v.barang}" belum ada di Master — tidak ditautkan`);
        }
        return item;
      };
      const item = [
        ...(r.surat?.item ?? []).map(i => ({ id: i.id, ...kolomItem(r.ubah.get(i.id) ?? {}, { barang_id: i.barang_id, nama_barang: i.nama_barang, merk_tipe: i.merk_tipe, spesifikasi: i.spesifikasi, satuan: i.satuan, harga_satuan: i.harga_satuan }) })),
        ...r.baru.map(b => kolomItem(b.nilai, { barang_id: null, nama_barang: '', merk_tipe: null, spesifikasi: null, satuan: null, harga_satuan: null })),
      ];
      const sr = r.surat;
      const kepala = {
        rekanan: s(r.kepala.rekanan ?? sr?.rekanan), nomor_surat: s('nomor' in r.kepala ? r.kepala.nomor : sr?.nomor_surat ?? null),
        tgl_surat: s(r.kepala.tgl_surat ?? sr?.tgl_surat), berlaku_sampai: s('berlaku' in r.kepala ? r.kepala.berlaku : sr?.berlaku_sampai ?? null),
        // Kategori sengaja tidak dikirim: tinjauan Drive tidak mengubahnya, dan undefined = jangan sentuh (L87). Kolom Matriks
        // kepala sama: dikirim hanya yang ada di berkas, jadi surat lama tidak dikosongkan oleh salinan berbentuk lama.
        // Lampiran tidak dikirim (berkas tidak bisa diunggah lewat Excel) = jangan sentuh (L87).
        ...('syarat' in r.kepala ? { catatan: s(r.kepala.syarat) } : {}),
        ...('jenis_surat' in r.kepala ? { jenis_surat: s(r.kepala.jenis_surat) } : {}),
        ...picKontakDrive(r.kepala),
        ...('masa' in r.kepala ? { masa_berlaku_teks: s(r.kepala.masa) } : {}),
        ...('status_tl' in r.kepala ? { status_tindak_lanjut: r.kepala.status_tl ?? null } : {}),
      };
      const z = PenawaranSimpanSchema.safeParse({ id: sr?.id ?? null, expected_version: sr?.version ?? null, kepala, item });
      if (!z.success) throw new Error(z.error.issues[0].message);
      await simpanPenawaran(z.data, userId);
      hasil.diterapkan.push(`${judul}: ${r.label.join('; ')}${catatan.length ? ` (${catatan.join('; ')})` : ''}`);
    } catch (e) { hasil.ditolak.push(`${judul}: ${sebab(e)}`); }
  }
}

/**
 * PIC/Kontak dari berkas. Kolom PIC yang disunting berisi kontak (salinan berbentuk lama "PIC & Kontak", atau orang mengetik
 * keduanya di kolom PIC) tanpa kolom Kontak ikut berubah → dipecah dengan aturan yang sama dengan migrasi.
 */
function picKontakDrive(kepala: Record<string, NilaiBaku>): { pic_nama?: string | null; kontak?: string | null } {
  const hasil: { pic_nama?: string | null; kontak?: string | null } = {};
  if ('pic' in kepala) {
    const p = pisahPicKontak(s(kepala.pic));
    if (p.kontak && !('kontak' in kepala)) return { pic_nama: p.pic, kontak: p.kontak };
    hasil.pic_nama = s(kepala.pic);
  }
  if ('kontak' in kepala) hasil.kontak = s(kepala.kontak);
  return hasil;
}

/** Abaikan perubahan Drive: tidak ada yang ditulis; tahanan dilepas, kiriman berikutnya menimpa berkas. */
export async function abaikanDriveBalik(kunci: string, revisi: string): Promise<PerubahanLuar> {
  return withTransaction(async ({ tx }) => {
    if (!(await kunciPengirim(tx))) throw new TinjauanDriveError('SIBUK', 'Salinan otomatis ke Drive sedang berjalan. Coba lagi sebentar lagi.');
    const st = await bacaStatusDrive();
    const s0 = st.berkas[kunci];
    if (!s0?.luar || !s0.file_id) throw new TinjauanDriveError('TIDAK_ADA', 'Tidak ada perubahan Drive yang menunggu ditinjau untuk berkas ini — mungkin sudah ditinjau orang lain.');
    if (s0.luar.revisi !== revisi) throw new TinjauanDriveError('PRATINJAU_BASI', 'Berkas di Drive diubah lagi — buka tinjauannya lagi sebelum mengabaikan.');
    const kepala = await metadataBerkasDrive(s0.file_id);
    if (!s0.luar.tertimpa && kepala.md5 !== s0.luar.md5) throw new TinjauanDriveError('PRATINJAU_BASI', 'Berkas di Drive baru saja disimpan lagi — buka tinjauannya lagi supaya suntingan terbarunya terlihat.');
    const luar = s0.luar;
    st.berkas[kunci] = lepasTahanan(s0, kepala.md5);
    await tulisStatusDrive(tx, st);
    await kunciMenunggu(tx, kunci);
    await tulisMenunggu(tx, kunci, null);
    return luar;
  });
}
