// lib/bba/kategori.ts — aturan murni Master Kategori 2 Tingkat (CONCEPT-bba-master-kategori.md).
// MURNI (tanpa impor server/React): dipakai data layer, route API, dan layar.
import type { Golongan } from './kib';
import { ruasKodeModal, tebakKelompok, jalurKelompok, subMilik } from './kelompok';

export const KATEGORI_INDUK_BAWAAN = ['Barang dan Jasa', 'Modal', 'Pegawai'] as const;

export const KELOMPOK_KIB_BAWAAN = [
  'TANAH',
  'PERALATAN DAN MESIN',
  'GEDUNG DAN BANGUNAN',
  'JALAN, IRIGASI, DAN JARINGAN',
  'KONSTRUKSI DALAM PENGERJAAN (KDP)',
  'ALKES & ALDOK',
] as const;

export const KATEGORI_LAMA_KIB = new Set<string>(KELOMPOK_KIB_BAWAAN);

/**
 * Susunan bawaan Golongan KIB & sub kelompok (CONCEPT-bba-master-pohon §3) — CERMIN isi awal
 * `migration-bba-sub-kelompok.sql` (dijaga uji). `ruas` = ruas kode rekening belanja modal yang jatuh ke kelompok itu.
 * Sub di bawah Peralatan & Mesin mengikuti rincian kode: 02 alat angkutan, 07 alat kedokteran & kesehatan, dst.
 */
export const SUSUNAN_KELOMPOK_KIB: readonly { nama: string; golongan: Golongan | null; ruas: string | null; induk: string | null; bawaan: boolean }[] = [
  { nama: 'TANAH', golongan: 'A', ruas: '1', induk: null, bawaan: true },
  { nama: 'PERALATAN DAN MESIN', golongan: 'B', ruas: '2', induk: null, bawaan: true },
  { nama: 'GEDUNG DAN BANGUNAN', golongan: 'C', ruas: '3', induk: null, bawaan: true },
  { nama: 'JALAN, IRIGASI, DAN JARINGAN', golongan: 'D', ruas: '4', induk: null, bawaan: true },
  { nama: 'ASET TETAP LAINNYA', golongan: 'E', ruas: '5', induk: null, bawaan: true },
  { nama: 'KONSTRUKSI DALAM PENGERJAAN (KDP)', golongan: 'F', ruas: null, induk: null, bawaan: true },
  { nama: 'ASET TAK BERWUJUD', golongan: null, ruas: '6,5.08', induk: null, bawaan: false },
  { nama: 'ALAT BESAR', golongan: null, ruas: '2.01', induk: 'PERALATAN DAN MESIN', bawaan: false },
  { nama: 'KENDARAAN', golongan: null, ruas: '2.02', induk: 'PERALATAN DAN MESIN', bawaan: false },
  { nama: 'ALAT BENGKEL & UKUR', golongan: null, ruas: '2.03', induk: 'PERALATAN DAN MESIN', bawaan: false },
  { nama: 'ALAT KANTOR & RUMAH TANGGA', golongan: null, ruas: '2.05', induk: 'PERALATAN DAN MESIN', bawaan: false },
  { nama: 'STUDIO & KOMUNIKASI', golongan: null, ruas: '2.06', induk: 'PERALATAN DAN MESIN', bawaan: false },
  { nama: 'ALKES & ALDOK', golongan: null, ruas: '2.07', induk: 'PERALATAN DAN MESIN', bawaan: true },
  { nama: 'KOMPUTER', golongan: null, ruas: '2.10', induk: 'PERALATAN DAN MESIN', bawaan: false },
];

/** Susunan bawaan dalam bentuk baris Master — dipakai bila Master tidak dioper (uji, data lama). */
export const KELOMPOK_KIB_SUSUNAN_BAWAAN: readonly KelompokKibItem[] = SUSUNAN_KELOMPOK_KIB.map((k, i, semua) => ({
  id: i + 1, nama: k.nama, bawaan: k.bawaan, urutan: i + 1, golongan: k.golongan, ruas: k.ruas,
  induk_id: k.induk ? semua.findIndex(x => x.nama === k.induk) + 1 : null,
}));

export interface KategoriIndukItem {
  id: number;
  nama: string;
  bawaan: boolean;
  urutan: number;
}

export interface KelompokKibItem {
  id: number;
  nama: string;
  bawaan: boolean;
  urutan: number;
  /** Terisi = sub kelompok di bawah golongan itu (satu tingkat). */
  induk_id?: number | null;
  /** Golongan KIB resmi A–F; hanya di tingkat atas, kosong untuk yang bukan KIB (aset tak berwujud). */
  golongan?: Golongan | null;
  /** Ruas kode rekening yang jatuh ke kelompok ini: "2.07", "5", atau beberapa dipisah koma. */
  ruas?: string | null;
}

export interface JenisKategoriItem {
  id: number;
  kategori_id: number;
  kategori: string;
  nama: string;
  jenis_kategori: string;
  kode_rekening: string | null;
  kelompok_kib: string | null;
  urutan: number;
}

export interface MasterKategoriData {
  induk: KategoriIndukItem[];
  jenis: JenisKategoriItem[];
  kelompok_kib: KelompokKibItem[];
}

export interface RekeningBludItem {
  kode: string;
  uraian: string;
  sumber: 'MASTER_AKUN' | 'KODE_BESAR';
}

/** Kategori yang tersimpan di Master Barang — isian awal kategori rencana (2026-12-01). */
export type KatBarang = { kategori_id: number | null; jenis_kategori_id: number | null; kode_rekening: string | null };
type IsianKat = { kat: { kategori_id: number | null; jenis_kategori_id: number | null }; kode_rekening: string };

export const katBarangBerisi = (m: KatBarang | null | undefined): m is KatBarang => !!m && !!(m.kategori_id || m.jenis_kategori_id || m.kode_rekening?.trim());

/** Isian kategori item persis = kategori barang di Master → ditandai "dari Master". Tanpa bendera: tidak ada yang lupa disetel ulang. */
export function samaDenganKatBarang(x: IsianKat, m: KatBarang | null | undefined): boolean {
  return katBarangBerisi(m) && x.kat.kategori_id === m.kategori_id && x.kat.jenis_kategori_id === m.jenis_kategori_id
    && x.kode_rekening.trim() === (m.kode_rekening ?? '').trim();
}

/**
 * Barang diganti: kategori diisi dari Master Barang yang baru bila isian kategori masih KOSONG atau masih persis kategori barang
 * yang lama (isian otomatis sebelumnya). Pilihan tangan tidak pernah ditimpa. `null` = jangan ubah kategori.
 */
export function kategoriSaatGantiBarang(x: IsianKat, lama: KatBarang | null | undefined, baru: KatBarang | null | undefined): IsianKat | null {
  if (!katBarangBerisi(baru)) return null;
  const kosong = !x.kat.kategori_id && !x.kat.jenis_kategori_id && !x.kode_rekening.trim();
  if (!kosong && !samaDenganKatBarang(x, lama)) return null;
  return { kat: { kategori_id: baru.kategori_id, jenis_kategori_id: baru.jenis_kategori_id }, kode_rekening: baru.kode_rekening ?? '' };
}

/** Hasil cari rekening per tabel sumber. Lebih dari ini → `terpotong`, layar menyuruh menambah kata kunci (bukan memotong diam-diam). */
export const BATAS_CARI_REKENING = 200;

/** Kata kunci cari rekening: tiap kata dicocokkan sendiri (kode ATAU uraian), jadi "modal alat" menemukan "Belanja Modal Peralatan". */
export function kataCariRekening(q: string): string[] {
  return q.trim().split(/\s+/).filter(Boolean).slice(0, 6);
}

export interface InfoKategoriItem {
  kategori_id?: number | null;
  jenis_kategori_id?: number | null;
  kategori?: string | null;
  jenis_kategori?: string | null;
  kode_rekening?: string | null;
  kelompok_kib?: string | null;
  kategori_aset?: string | null;
}

const normKode = (kode: string | null | undefined) => (kode ?? '').trim().replace(/\s+/g, '');

/** Kode belanja operasi (5.1.x) — dipakai `adalahModal` DAN cerminnya `SYARAT_MODAL` (REGEXP MySQL, dikirim sebagai parameter). */
export const POLA_KODE_OPERASI = '^5\\.0?1(\\.|$)';

/**
 * Tebak Kelompok KIB sebuah rekening Modal (CONCEPT-bba-master-pohon §3): KODE menentukan golongannya, sub-nya dari
 * ruas rincian; kata kunci hanya memilih sub di dalam Peralatan & Mesin atau bila kodenya bukan kode belanja modal.
 * `daftar` = Kelompok KIB di Master (aturan ruasnya bisa disunting); tanpa itu dipakai susunan bawaan.
 */
export function deteksiKelompokKib(kodeRekening?: string | null, uraian?: string | null, daftar?: readonly KelompokKibItem[]): string | null {
  // Master yang belum punya aturan ruas (sebelum migrasi sub kelompok) memakai susunan bawaan.
  return tebakKelompok(daftar?.some(k => k.ruas) ? daftar : KELOMPOK_KIB_SUSUNAN_BAWAAN, kodeRekening, uraian);
}

/** Nomor kelompok belanja modal (1 Tanah … 6 Aset Lainnya) dari kode rekening; null = bukan kode modal. */
export function kelompokKodeModal(kodeRekening?: string | null): number | null {
  return ruasKodeModal(kodeRekening)?.g ?? null;
}

/** Pemetaan awal Golongan KIB A–F saat barang diterima masuk ke Buku Aset (§6). */
export function golonganDariKelompokKib(kelompokKib?: string | null, kategoriLama?: string | null, daftar?: readonly KelompokKibItem[]): Golongan | null {
  // Sub kelompok buatan sendiri ("KENDARAAN") tidak dikenali kata kunci di bawah — golongannya dari induknya di Master.
  const dariMaster = jalurKelompok(daftar?.length ? daftar : KELOMPOK_KIB_SUSUNAN_BAWAAN, kelompokKib)?.golongan;
  if (dariMaster) return dariMaster;
  const u = (kelompokKib || kategoriLama || '').trim().toUpperCase();
  if (!u) return null;
  if (u === 'TANAH' || /\bTANAH\b/.test(u)) return 'A';
  if (u.includes('ALKES') || u.includes('ALDOK') || u.includes('PERALATAN') || u.includes('MESIN')) return 'B';
  if (u.includes('GEDUNG') || u.includes('BANGUNAN')) return 'C';
  if (u.includes('JALAN') || u.includes('IRIGASI') || u.includes('JARINGAN')) return 'D';
  if (u.includes('TETAP LAINNYA') || u.includes('KIB E')) return 'E';
  if (u.includes('KONSTRUKSI') || u.includes('KDP')) return 'F';
  return null;
}

/** Saran kategori induk bawaan dari kode rekening BLUD / teks jenis belanja (mis. 5.1.01 → Pegawai, 5.1.02 → Barang dan Jasa, 5.2 → Modal). */
export function deteksiKategoriInduk(kodeRekening?: string | null, uraian?: string | null): string | null {
  const kode = normKode(kodeRekening);
  if (/^5\.0?1\.0?1(\.|$)/.test(kode)) return 'Pegawai';
  if (/^5\.0?1\.0?2(\.|$)/.test(kode)) return 'Barang dan Jasa';
  if (/^5\.0?2(\.|$)/.test(kode)) return 'Modal';
  const teks = (uraian ?? '').toLowerCase();
  if (teks.includes('belanja modal')) return 'Modal';
  if (teks.includes('belanja pegawai')) return 'Pegawai';
  if (teks.includes('belanja barang dan jasa') || teks.includes('barang & jasa')) return 'Barang dan Jasa';
  return null;
}

/**
 * Normalisasi backward compatibility (§5.3):
 * item lama yang hanya punya `kategori_aset` berisi 6 KIB lama (sementara `kategori` & `jenis_kategori` kosong)
 * dibaca sebagai `{ kategori: 'Modal', jenis_kategori: <lama>, kelompok_kib: <lama> }`.
 */
export function normalisasiKategoriItem<T extends InfoKategoriItem>(row: T): {
  kategori: string | null;
  jenis_kategori: string | null;
  kode_rekening: string | null;
  kelompok_kib: string | null;
} {
  const kat = row.kategori?.trim() || null;
  const jns = row.jenis_kategori?.trim() || null;
  const kode = row.kode_rekening?.trim() || null;
  let kib = row.kelompok_kib?.trim() || null;
  const lama = row.kategori_aset?.trim() || null;

  if (!kat && !jns && lama && KATEGORI_LAMA_KIB.has(lama.toUpperCase())) {
    const kanonik = lama.toUpperCase();
    return { kategori: 'Modal', jenis_kategori: lama, kode_rekening: kode, kelompok_kib: kib || kanonik };
  }
  if (!kib && kat?.toLowerCase() === 'modal' && jns && KATEGORI_LAMA_KIB.has(jns.toUpperCase())) {
    kib = jns.toUpperCase();
  }
  return { kategori: kat, jenis_kategori: jns, kode_rekening: kode, kelompok_kib: kib };
}

/**
 * Penentu apakah item/rencana termasuk kategori Modal sehingga masuk antrean Buku Aset (KIB).
 * Item eksplisit Barang dan Jasa, Pegawai, atau induk kustom selain Modal selesai di Pengadaan.
 * Data lama tanpa kategori tetap diperlakukan Modal kecuali kode rekeningnya jelas operasional 5.1.x.
 */
export function adalahModal(row: Pick<InfoKategoriItem, 'kategori' | 'kategori_aset' | 'kode_rekening'>): boolean {
  const kat = row.kategori?.trim();
  if (kat) return kat.toLowerCase() === 'modal';
  const lama = row.kategori_aset?.trim().toUpperCase();
  if (lama) return KATEGORI_LAMA_KIB.has(lama) || lama === 'ALKES';
  return !new RegExp(POLA_KODE_OPERASI).test(normKode(row.kode_rekening));
}

export type SaringKategori = { kategori?: string; jenis_kategori?: string; kelompok?: string };

/**
 * Nama kelompok yang lolos untuk satu pilihan saringan (konsep §9.7): sub yang dipilih hanya dirinya, golongan memuat
 * seluruh sub-nya. `null` = saringan kelompok tidak dipakai. Pilihan di luar Master dicocokkan apa adanya — data lama
 * bisa menyimpan nama yang sudah diganti.
 */
export function namaKelompokSaring(daftar: readonly KelompokKibItem[] | undefined, kelompok?: string | null): string[] | null {
  const nama = kelompok?.trim();
  if (!nama) return null;
  const j = daftar ? jalurKelompok(daftar, nama) : null;
  if (!j) return [nama];
  return j.sub ? [j.sub.nama] : [j.kelompok.nama, ...subMilik(daftar ?? [], j.kelompok.id).map(k => k.nama)];
}

/** Pilihan saringan kelompok di layar: golongan dulu, sub menjorok di bawahnya (urut Master). */
export function pilihanKelompokSaring(daftar: readonly KelompokKibItem[]): { nilai: string; label: string }[] {
  return daftar.filter(k => !k.induk_id).flatMap(g => [
    { nilai: g.nama, label: `${g.golongan ? `${g.golongan} · ` : ''}${g.nama}` },
    ...daftar.filter(k => k.induk_id === g.id).map(s => ({ nilai: s.nama, label: `\u00A0\u00A0\u00A0${s.nama}` })),
  ]);
}

/**
 * Saringan Kategori/Jenis/Kelompok untuk baris RENCANA yang sudah dinormalkan (`mapRow`). "Modal" = `adalahModal` — sama dengan
 * saringan daftar Rencana di server (`SYARAT_MODAL`), kalau tidak item lama tanpa kategori tampil di layar tapi hilang dari Excel.
 * `daftar` = Kelompok KIB di Master; tanpa itu saringan kelompok hanya mencocokkan teks yang sama persis.
 */
export function cocokSaringKategori(
  row: Pick<InfoKategoriItem, 'kategori' | 'jenis_kategori' | 'kode_rekening' | 'kategori_aset' | 'kelompok_kib'>,
  s: SaringKategori,
  daftar?: readonly KelompokKibItem[],
): boolean {
  const kat = s.kategori?.trim().toLowerCase();
  if (kat && (kat === 'modal' ? !adalahModal(row) : (row.kategori ?? '').trim().toLowerCase() !== kat)) return false;
  const jns = s.jenis_kategori?.trim().toLowerCase();
  if (jns && (row.jenis_kategori ?? row.kategori_aset ?? '').trim().toLowerCase() !== jns) return false;
  const lolos = namaKelompokSaring(daftar, s.kelompok);
  if (lolos) {
    // Rencana tanpa kelompok (bukan Modal) tidak pernah lolos saringan kelompok.
    const tersimpan = (row.kelompok_kib ?? '').trim().toLowerCase();
    if (!tersimpan || !lolos.some(n => n.trim().toLowerCase() === tersimpan)) return false;
  }
  return true;
}

export interface PilihanKategori { kategori_id: number | null; jenis_kategori_id: number | null }

const samaNama = (a: string | null | undefined, b: string | null | undefined) =>
  !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * Teks lama yang hanya menyimpan nama JENIS (satu tingkat: `kategori` diisi "Belanja Modal Alat Kedokteran …") dicocokkan ke
 * Master. Nama kembar → yang di bawah Modal, lalu id terkecil — cermin `selesaikanKategori` saat menautkan `kategori_aset`.
 */
function jenisDariTeks(master: MasterKategoriData, daftar: readonly string[]): JenisKategoriItem | null {
  for (const teks of daftar) {
    if (!teks?.trim()) continue;
    const cocok = master.jenis.filter(j => samaNama(j.nama, teks));
    if (!cocok.length) continue;
    const modal = (j: JenisKategoriItem) => Number((j.kategori ?? '').toLowerCase() === 'modal');
    return [...cocok].sort((a, b) => modal(b) - modal(a) || a.id - b.id)[0];
  }
  return null;
}

/**
 * Id pilihan untuk form dari baris tersimpan: id yang masih ada di Master dipakai, kalau tidak dicari lewat nama
 * (data lama hanya punya teks). Teks yang ternyata nama jenis — termasuk surat lama yang menaruh jenis di kolom
 * `kategori` — ikut ditautkan. Yang tidak ditemukan = null, teksnya tetap tampil sebagai "di luar Master".
 */
export function pilihanDariBaris(master: MasterKategoriData, row: InfoKategoriItem): PilihanKategori {
  const kat = normalisasiKategoriItem(row);
  const induk = master.induk.find(i => i.id === row.kategori_id) ?? master.induk.find(i => samaNama(i.nama, kat.kategori));
  if (!induk) {
    const j = jenisDariTeks(master, [kat.jenis_kategori ?? '', kat.kategori ?? '']);
    return j ? { kategori_id: j.kategori_id, jenis_kategori_id: j.id } : { kategori_id: null, jenis_kategori_id: null };
  }
  const milik = master.jenis.filter(j => j.kategori_id === induk.id);
  const jenis = milik.find(j => j.id === row.jenis_kategori_id)
    ?? milik.find(j => samaNama(j.nama, kat.jenis_kategori) && (j.kode_rekening ?? '') === (kat.kode_rekening ?? ''))
    ?? milik.find(j => samaNama(j.nama, kat.jenis_kategori));
  return { kategori_id: induk.id, jenis_kategori_id: jenis?.id ?? null };
}

/** Kelompok KIB yang akan disimpan server untuk pilihan ini (cermin `selesaikanKategori`) — hanya Modal. */
export function kelompokKibPilihan(master: MasterKategoriData, p: PilihanKategori, kode: string | null): string | null {
  const induk = master.induk.find(i => i.id === p.kategori_id);
  if (!induk || induk.nama.toLowerCase() !== 'modal') return null;
  const jenis = master.jenis.find(j => j.id === p.jenis_kategori_id);
  return jenis?.kelompok_kib ?? deteksiKelompokKib(kode, jenis?.nama, master.kelompok_kib);
}

/** Gabungkan hasil pencarian Master Akun dan Kode Besar BLUD tanpa duplikasi kode rekening. */
export function gabungRekeningBlud(
  masterAkun: ReadonlyArray<{ kode: string; uraian: string }>,
  kodeBesar: ReadonlyArray<{ kode: string; uraian: string }>,
): RekeningBludItem[] {
  const peta = new Map<string, RekeningBludItem>();
  for (const r of masterAkun) {
    const kode = r.kode.trim();
    const uraian = r.uraian.trim();
    if (!kode || !uraian) continue;
    const kunci = normKode(kode);
    if (!peta.has(kunci)) peta.set(kunci, { kode, uraian, sumber: 'MASTER_AKUN' });
  }
  for (const r of kodeBesar) {
    const kode = r.kode.trim();
    const uraian = r.uraian.trim();
    if (!kode || !uraian) continue;
    const kunci = normKode(kode);
    if (!peta.has(kunci)) peta.set(kunci, { kode, uraian, sumber: 'KODE_BESAR' });
  }
  return [...peta.values()].sort((a, b) => a.kode.localeCompare(b.kode, 'en', { numeric: true }));
}
