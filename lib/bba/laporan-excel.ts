// lib/bba/laporan-excel.ts — "BBA {tahun} — Rencana s.d. Pengadaan.xlsx" (docs/konsep/bba/CONCEPT-bba-revamp-alur.md §5B).
// SATU penyusun untuk tombol Unduh Excel DAN salinan otomatis ke Drive — isinya tidak bisa berbeda (L78). Lembar urut alur:
// Ringkasan · Rencana · Pengadaan · Penerimaan, semuanya templat seragam (`tulisTabelExcel`). Server saja (node:crypto).
// "BBA — Penawaran Rekanan.xlsx" (master lintas tahun) disusun `tulisBukuPenawaran` di berkas yang sama.
// Daftar kolom per lembar (`KOLOM_LAPORAN`) juga dibaca balik oleh lib/bba/drive-balik.ts — tambah kolom di SINI saja.
import type ExcelJS from 'exceljs';
import { createHash } from 'node:crypto';
import { tulisTabelExcel, type BarisDok, type KolomDok, type LetakTabelExcel } from '@/lib/shared/tabel-dokumen';
import { periodeTahun } from '@/lib/shared/gaya-dokumen';
import { LABEL_JENIS, LABEL_ANGGARAN, type Anggaran, type JenisRencana } from './rencana';
import { tahapRencana, ringkasAlur, LABEL_TAHAP, type BahanTahap } from './tahap';
import { masihBerlaku, LABEL_PAJAK, LABEL_TINDAK_LANJUT, type ItemPenawaran } from './penawaran';

export type RencanaLaporan = BahanTahap & {
  id: number; canonical_id: string; uraian: string; barang_nama: string | null; sumber_anggaran: string; vol: number; satuan: string | null;
  harga: number; nilai_rencana: number; anggaran: Anggaran; anggaran_nilai: number | null; jenis_rencana: JenisRencana | null;
  tgl_proses: string | null; vol_realisasi: number; nilai_realisasi: number; usulan_no: string | null; alasan: string | null;
  kategori?: string | null; jenis_kategori?: string | null; kode_rekening?: string | null; kelompok_kib?: string | null;
};
export type PenerimaanLaporan = {
  id: number; rencana_id: number; tgl: string; vol: number; harga_satuan: number; nilai: number; merk_tipe: string | null; penyedia: string | null;
  catatan: string | null; pindahan: boolean; ditempatkan: number;
};
export type BahanBukuRencana = {
  tahun: number; rencana: RencanaLaporan[]; penerimaan: PenerimaanLaporan[]; penawaran: ItemPenawaran[]; hariIni: string;
  /** Surat tanpa barang (permohonan presentasi, company profile) — tetap satu baris Matriks; `penawaran_id` = id surat. */
  suratTanpaBarang?: ItemPenawaran[];
};

// Penawaran = master lintas tahun → berkasnya sendiri (CONCEPT-bba-penawaran-master §1), tidak lagi lembar di buku tahunan.
export const LEMBAR_BUKU = ['Ringkasan', 'Rencana', 'Pengadaan', 'Penerimaan'] as const;
export type LembarBuku = typeof LEMBAR_BUKU[number];
export const namaBerkasBukuRencana = (tahun: number) => `BBA ${tahun} — Rencana s.d. Pengadaan.xlsx`;
export const NAMA_BERKAS_KIB_DRIVE = 'BBA — Buku Aset (KIB).xlsx';
export const NAMA_BERKAS_PENAWARAN = 'BBA — Penawaran Rekanan.xlsx';

/** Lembar yang bisa dibawa balik dari Drive (CONCEPT-bba-drive-balik §6). Ringkasan = hitungan semua. */
export type LembarBalik = 'rencana' | 'pengadaan' | 'penerimaan' | 'penawaran';
export const LEMBAR_BALIK: readonly LembarBalik[] = ['rencana', 'pengadaan', 'penerimaan', 'penawaran'];
export const NAMA_LEMBAR: Record<LembarBalik, string> = { rencana: 'Rencana', pengadaan: 'Pengadaan', penerimaan: 'Penerimaan', penawaran: 'Matriks Inventarisasi' };
/** Nama lembar lama yang tetap dikenali pembaca: buku tahunan sebelum Penawaran dipisah memuat lembar "Penawaran". */
export const NAMA_LEMBAR_LAMA: Partial<Record<LembarBalik, string[]>> = { penawaran: ['Penawaran'] };

/**
 * Jenis berkas di Drive → lembar yang ditulisnya (= yang wajib ada) + lembar yang hanya DIKENALI (bentuk lama).
 * Buku tahunan versi lama masih bisa memuat lembar Penawaran berisi suntingan yang menunggu (konsep §4 #6), jadi lembar itu
 * tetap dibaca; tidak ada = bukan "semua surat dihapus" dan bukan peringatan.
 */
export type JenisBerkas = 'rencana' | 'penawaran';
export const LEMBAR_BERKAS: Record<JenisBerkas, { tulis: readonly LembarBalik[]; kenal: readonly LembarBalik[] }> = {
  rencana: { tulis: ['rencana', 'pengadaan', 'penerimaan'], kenal: ['rencana', 'pengadaan', 'penerimaan', 'penawaran'] },
  penawaran: { tulis: ['penawaran'], kenal: ['penawaran'] },
};
/** Kunci status Drive → jenis berkas & tahun. `null` = bukan berkas yang dibawa balik (mis. `kib`). */
export function jenisBerkas(kunci: string): { jenis: JenisBerkas; tahun: number | null } | null {
  if (kunci === 'penawaran') return { jenis: 'penawaran', tahun: null };
  const m = /^rencana:(\d{4})$/.exec(kunci);
  return m ? { jenis: 'rencana', tahun: Number(m[1]) } : null;
}
export const KUNCI_KIB = 'kib';
/**
 * Berkas yang suntingan luarnya (md5 ≠ kiriman PRIMA) DITAHAN, tidak ditimpa: berkas yang dibawa balik (rencana/penawaran)
 * dan berkas KIB. KIB tidak dibawa balik — sumbernya impor sistem aset provinsi — tapi menimpanya diam-diam menghapus
 * suntingan orang (CONCEPT-bba-penawaran-master §4 #1); pilihannya diunduh atau ditimpa dengan sadar.
 */
export const dijagaDariLuar = (kunci: string) => kunci === KUNCI_KIB || !!jenisBerkas(kunci);
/** Nama tampilan berkas untuk spanduk & tinjauan. */
export const judulBerkas = (kunci: string) => { if (kunci === KUNCI_KIB) return 'Buku Aset (KIB)'; const j = jenisBerkas(kunci); return !j ? kunci : j.tahun ? `Laporan BBA ${j.tahun}` : 'Laporan Penawaran Rekanan'; };

export type KolomLaporan = KolomDok & { kunci: string };
const k = (kunci: string, judul: string, jenis: KolomDok['jenis'], lebar: number): KolomLaporan => ({ kunci, judul, jenis, lebar });

export const KOLOM_LAPORAN: Record<LembarBalik, KolomLaporan[]> = {
  rencana: [k('no', 'No', 'nomor', 5), k('kode', 'Kode', 'kode', 12), k('uraian', 'Uraian', 'uraian', 36), k('barang', 'Barang', 'teks', 18),
    k('jenis', 'Jenis', 'teks', 16), k('sumber', 'Sumber', 'teks', 9), k('vol', 'Vol', 'desimal', 7), k('satuan', 'Satuan', 'teks', 8),
    k('harga', 'Harga Satuan', 'rupiah', 15), k('nilai', 'Nilai Rencana', 'rupiah', 17), k('keputusan', 'Keputusan', 'teks', 14),
    k('tahap', 'Tahap', 'teks', 18), k('ref', 'Ref', 'angka', 5), k('alasan', 'Alasan', 'teks', 36),
    k('kategori', 'Kategori', 'teks', 16), k('jenis_kategori', 'Jenis Kategori', 'teks', 26), k('kode_rekening', 'Kode Rekening', 'kode', 20), k('kelompok_kib', 'Kelompok KIB', 'teks', 24)],
  pengadaan: [k('no', 'No', 'nomor', 5), k('kode', 'Kode', 'kode', 12), k('uraian', 'Uraian', 'uraian', 36), k('vol', 'Vol', 'desimal', 7),
    k('satuan', 'Satuan', 'teks', 8), k('nilai_didanai', 'Nilai Didanai', 'rupiah', 17), k('tgl_pesan', 'Tgl Pesan', 'teks', 11),
    k('vol_diterima', 'Vol Diterima', 'desimal', 9), k('nilai_diterima', 'Nilai Diterima', 'rupiah', 17), k('tahap', 'Tahap', 'teks', 18),
    k('kategori', 'Kategori', 'teks', 16), k('jenis_kategori', 'Jenis Kategori', 'teks', 26), k('kode_rekening', 'Kode Rekening', 'kode', 20)],
  penerimaan: [k('no', 'No', 'nomor', 5), k('kode', 'Kode', 'kode', 12), k('uraian', 'Uraian', 'uraian', 30), k('tgl', 'Tanggal', 'teks', 11),
    k('vol', 'Jumlah', 'desimal', 8), k('harga', 'Harga Riil', 'rupiah', 15), k('nilai', 'Nilai', 'rupiah', 17), k('merk', 'Merk / Tipe', 'teks', 20),
    k('penyedia', 'Penyedia', 'teks', 20), k('register', 'Register', 'angka', 9), k('catatan', 'Catatan', 'teks', 24)],
  // Urut kolom lembar "Matriks Inventarisasi" pemilik (CONCEPT-bba-penawaran-matriks §2): I. surat & rekanan, II. barang, III. harga & syarat.
  penawaran: [k('no', 'No', 'nomor', 5), k('tgl_surat', 'Tgl Surat', 'teks', 11), k('nomor', 'No. Surat Rekanan', 'teks', 22), k('jenis_surat', 'Jenis Surat', 'teks', 22),
    k('rekanan', 'Nama Rekanan / Vendor', 'teks', 26), k('pic', 'PIC', 'teks', 20), k('kontak', 'Kontak', 'teks', 22),
    k('kategori', 'Kategori', 'teks', 14), k('jenis_kategori', 'Kategori Belanja / Jasa', 'teks', 26), k('kode_rekening', 'Kode Rekening', 'kode', 18),
    k('nama', 'Nama Barang', 'uraian', 28), k('barang', 'Barang (Master)', 'teks', 20), k('merek', 'Merk', 'teks', 14), k('merk', 'Tipe', 'teks', 22),
    k('spesifikasi', 'Spesifikasi', 'teks', 30), k('satuan', 'Satuan', 'teks', 8), k('harga', 'Harga Penawaran (Rp)', 'rupiah', 18),
    k('pajak', 'Status Pajak', 'teks', 16), k('tautan', 'Link E-Katalog / Ref.', 'teks', 28), k('garansi', 'Garansi', 'teks', 14),
    k('masa', 'Masa Berlaku SPH', 'teks', 14), k('berlaku', 'Berlaku s.d.', 'teks', 11), k('status', 'Keberlakuan', 'teks', 12),
    k('syarat', 'Syarat & Pengecualian', 'teks', 30), k('status_tl', 'Status Tindak Lanjut', 'teks', 24),
    k('lampiran', 'Lampiran', 'teks', 28), k('dipakai', 'Dipakai di Rencana', 'teks', 18)],
};

/**
 * Kolom Jangkar tersembunyi di ujung kanan tiap lembar yang bisa dibawa balik: identitas PRIMA baris itu (pola Jangkar DPA
 * BLUD). Awalan berbeda per lembar supaya baris yang disalin ke lembar lain tidak dikira catatan lembar itu.
 */
export const JUDUL_JANGKAR = 'Jangkar';
export const AWALAN_JANGKAR: Record<LembarBalik, string> = { rencana: 'R', pengadaan: 'D', penerimaan: 'T', penawaran: 'W' };
export const tulisJangkar = (l: LembarBalik, id: number) => `${AWALAN_JANGKAR[l]}:${id}`;
/** Baris surat tanpa barang: penanda sendiri supaya pembaca Drive melewatinya (bukan item, tidak bisa diubah dari berkas). */
export const jangkarSuratKosong = (suratId: number) => `W:S${suratId}`;

const MODUL = 'BUKU BESAR ASET';

/**
 * Sidik isi — dasar "perlu dikirim ke Drive?" (§5B.3). Dihitung dari BAHAN, bukan dari berkas (exceljs menulis cap waktu),
 * jadi bahan yang sama selalu bersidik sama, dan penghapusan baris pun mengubahnya (beda dengan MAX(updated_at)).
 * Tanggal hari ini TIDAK ikut (berkas tidak dikirim ulang tiap hari), tapi status berlaku/kedaluwarsa penawaran yang
 * dihitung darinya ikut — kalau tidak, salinan Drive tetap menulis "berlaku" sesudah suratnya lewat masa berlaku.
 */
export function sidikBahan(b: BahanBukuRencana): string {
  // Penawaran tidak ikut: ia punya berkas sendiri — kalau ikut, satu surat baru mengirim ulang semua buku tahunan.
  return createHash('sha256').update(JSON.stringify([b.tahun, b.rencana, b.penerimaan])).digest('hex');
}

/** Satu baris lembar "Lampiran" berkas Penawaran. */
export type LampiranLaporan = { penawaran_id: number; rekanan: string; nomor_surat: string | null; tgl_surat: string; file_id: string; nama: string; jenis: 'DOKUMEN' | 'FOTO'; diunggah: string | null };
/** Bahan "BBA — Penawaran Rekanan.xlsx": semua surat yang tercatat, tidak terikat tahun anggaran. */
export type BahanPenawaran = { penawaran: ItemPenawaran[]; suratTanpaBarang: ItemPenawaran[]; hariIni: string; lampiran?: LampiranLaporan[] };

/** Sidik berkas Penawaran — keberlakuan ikut (lembar menulis "kedaluwarsa" begitu surat lewat masa berlaku). */
export function sidikPenawaran(b: BahanPenawaran): string {
  const berlaku = [...b.penawaran, ...b.suratTanpaBarang].map(i => masihBerlaku(i.berlaku_sampai, b.hariIni));
  return createHash('sha256').update(JSON.stringify([b.penawaran, b.suratTanpaBarang, berlaku, b.lampiran ?? []])).digest('hex');
}

const labelKeputusan = (r: RencanaLaporan) => (r.usulan_keputusan === 'DITOLAK' ? 'Usulan ditolak' : LABEL_ANGGARAN[r.anggaran]);
const yangDibeli = (p: PenerimaanLaporan) => (p.pindahan ? 'realisasi lama' : p.merk_tipe ?? '');

/** Nilai sel tiap baris lembar, urut `KOLOM_LAPORAN` — dipakai penulis DAN potret (drive-balik), satu sumber. */
export function selRencana(r: RencanaLaporan, no: number): Record<string, string | number> {
  return { no, kode: r.canonical_id, uraian: r.uraian, barang: r.barang_nama ?? '', jenis: r.jenis_rencana ? LABEL_JENIS[r.jenis_rencana] : '',
    sumber: r.sumber_anggaran, vol: r.vol, satuan: r.satuan ?? '', harga: r.harga, nilai: r.nilai_rencana, keputusan: labelKeputusan(r),
    tahap: LABEL_TAHAP[tahapRencana(r)], ref: r.ref.n, alasan: r.alasan ?? '',
    kategori: r.kategori ?? '', jenis_kategori: r.jenis_kategori ?? '', kode_rekening: r.kode_rekening ?? '', kelompok_kib: r.kelompok_kib ?? '' };
}
export function selPengadaan(r: RencanaLaporan, no: number): Record<string, string | number> {
  return { no, kode: r.canonical_id, uraian: r.uraian, vol: r.vol, satuan: r.satuan ?? '', nilai_didanai: r.anggaran_nilai ?? r.nilai_rencana,
    tgl_pesan: r.tgl_proses ?? '', vol_diterima: r.vol_realisasi, nilai_diterima: r.nilai_realisasi, tahap: LABEL_TAHAP[tahapRencana(r)],
    kategori: r.kategori ?? '', jenis_kategori: r.jenis_kategori ?? '', kode_rekening: r.kode_rekening ?? '' };
}
export function selPenerimaan(p: PenerimaanLaporan, r: RencanaLaporan | undefined, no: number): Record<string, string | number> {
  return { no, kode: r?.canonical_id ?? '', uraian: r?.uraian ?? '', tgl: p.tgl, vol: p.vol, harga: p.harga_satuan, nilai: p.nilai,
    merk: yangDibeli(p), penyedia: p.pindahan ? '' : p.penyedia ?? '', register: p.ditempatkan, catatan: p.catatan ?? '' };
}
export function selPenawaran(i: ItemPenawaran, hariIni: string, no: number): Record<string, string | number> {
  return { no, tgl_surat: i.tgl_surat, nomor: i.nomor_surat ?? '', jenis_surat: i.jenis_surat ?? '', rekanan: i.rekanan, pic: i.pic_nama ?? '', kontak: i.kontak ?? '',
    kategori: i.kategori ?? '', jenis_kategori: i.jenis_kategori ?? '', kode_rekening: i.kode_rekening ?? '',
    nama: i.nama_barang, barang: i.barang_nama ?? 'belum ditautkan', merek: i.merk ?? '', merk: i.merk_tipe ?? '', spesifikasi: i.spesifikasi ?? '',
    satuan: i.satuan ?? '', harga: i.harga_satuan ?? '', pajak: i.status_pajak ? LABEL_PAJAK[i.status_pajak] : '', tautan: i.tautan ?? '', garansi: i.garansi ?? '',
    masa: i.masa_berlaku_teks ?? '', berlaku: i.berlaku_sampai ?? '', status: masihBerlaku(i.berlaku_sampai, hariIni) ? 'berlaku' : 'kedaluwarsa',
    syarat: i.syarat ?? '', status_tl: i.status_tindak_lanjut ? LABEL_TINDAK_LANJUT[i.status_tindak_lanjut] : '',
    lampiran: i.lampiran ?? '', dipakai: i.dipakai_di ?? '' };
}

const urut = (l: LembarBalik, sel: Record<string, string | number>) => KOLOM_LAPORAN[l].map(c => sel[c.kunci] ?? '');

/** Kolom Jangkar di kanan tabel (tersembunyi) — kepala di baris kepala, isi sejajar baris data. */
function pasangJangkar(ws: ExcelJS.Worksheet, l: LembarBalik, letak: LetakTabelExcel, ids: Array<number | string>): void {
  const c = KOLOM_LAPORAN[l].length + 1;
  ws.getRow(letak.kepalaAwal).getCell(c).value = JUDUL_JANGKAR;
  ids.forEach((id, i) => { ws.getRow(letak.dataAwal + i).getCell(c).value = typeof id === 'string' ? id : tulisJangkar(l, id); });
  ws.getColumn(c).hidden = true;
}

export function tulisBukuRencana(wb: ExcelJS.Workbook, b: BahanBukuRencana, aktif: LembarBuku = 'Ringkasan'): void {
  const aktifRencana = b.rencana.filter(r => r.usulan_keputusan !== 'DITOLAK');
  const per = new Map(b.rencana.map(r => [r.id, r]));
  const alur = ringkasAlur(b.rencana);
  const jumlah = (f: (r: RencanaLaporan) => number, xs = aktifRencana) => xs.reduce((t, r) => t + f(r), 0);
  const didanai = aktifRencana.filter(r => r.anggaran === 'DIDANAI');

  // Ringkasan — angka pita alur + nilai per keputusan.
  tulisTabelExcel(wb.addWorksheet('Ringkasan'), {
    kop: { judul: 'RINGKASAN RENCANA S.D. PENGADAAN', periode: periodeTahun(b.tahun), modul: MODUL, keterangan: 'Rencanakan → putuskan → pesan → terima → catat.' },
    kolom: [k('u', 'Uraian', 'uraian', 44), k('j', 'Jumlah', 'angka', 12), k('n', 'Nilai (Rp)', 'rupiah', 20)],
    baris: [
      { sel: ['Rencana (tanpa usulan ditolak)', aktifRencana.length, jumlah(r => r.nilai_rencana)] },
      { sel: ['Perlu dilengkapi', alur.perluDilengkapi, ''] },
      { sel: ['Menunggu keputusan anggaran', alur.menungguKeputusan, ''] },
      { sel: ['Didanai', didanai.length, jumlah(r => r.anggaran_nilai ?? r.nilai_rencana, didanai)] },
      { sel: ['Tidak didanai', aktifRencana.filter(r => r.anggaran === 'TIDAK_DIDANAI').length, jumlah(r => r.nilai_rencana, aktifRencana.filter(r => r.anggaran === 'TIDAK_DIDANAI'))] },
      { sel: ['Siap dipesan', alur.siapDipesan, ''] },
      { sel: ['Menunggu barang (dipesan / diterima sebagian)', alur.menungguBarang, ''] },
      { sel: ['Sudah diterima', aktifRencana.filter(r => r.vol_realisasi > 0).length, jumlah(r => r.nilai_realisasi)] },
      { sel: ['Unit diterima belum dicatat di Buku Aset', alur.belumDicatat, ''] },
    ],
    tanpaNomorKolom: true,
  });

  const barisRencana: BarisDok[] = b.rencana.map((r, i) => ({ sel: urut('rencana', selRencana(r, i + 1)) }));
  barisRencana.push({ total: true, sel: urut('rencana', { uraian: 'JUMLAH (tanpa usulan ditolak)', nilai: jumlah(r => r.nilai_rencana) }) });
  const wsR = wb.addWorksheet('Rencana');
  pasangJangkar(wsR, 'rencana', tulisTabelExcel(wsR, { kop: { judul: 'DAFTAR RENCANA', periode: periodeTahun(b.tahun), modul: MODUL }, kolom: KOLOM_LAPORAN.rencana, baris: barisRencana, mendatar: true }),
    b.rencana.map(r => r.id));

  const barisPengadaan: BarisDok[] = didanai.map((r, i) => ({ sel: urut('pengadaan', selPengadaan(r, i + 1)) }));
  barisPengadaan.push({ total: true, sel: urut('pengadaan', { uraian: 'JUMLAH', nilai_didanai: jumlah(r => r.anggaran_nilai ?? r.nilai_rencana, didanai), nilai_diterima: jumlah(r => r.nilai_realisasi, didanai) }) });
  const wsP = wb.addWorksheet('Pengadaan');
  pasangJangkar(wsP, 'pengadaan', tulisTabelExcel(wsP, { kop: { judul: 'PENGADAAN — RENCANA YANG DIDANAI', periode: periodeTahun(b.tahun), modul: MODUL }, kolom: KOLOM_LAPORAN.pengadaan, baris: barisPengadaan, mendatar: true }),
    didanai.map(r => r.id));

  const barisTerima: BarisDok[] = b.penerimaan.map((p, i) => ({ sel: urut('penerimaan', selPenerimaan(p, per.get(p.rencana_id), i + 1)) }));
  barisTerima.push({ total: true, sel: urut('penerimaan', { uraian: 'JUMLAH', nilai: b.penerimaan.reduce((t, p) => t + p.nilai, 0) }) });
  const wsT = wb.addWorksheet('Penerimaan');
  pasangJangkar(wsT, 'penerimaan', tulisTabelExcel(wsT, { kop: { judul: 'PENERIMAAN BARANG', periode: periodeTahun(b.tahun), modul: MODUL }, kolom: KOLOM_LAPORAN.penerimaan, baris: barisTerima, mendatar: true }),
    b.penerimaan.map(p => p.id));

  const ix = LEMBAR_BUKU.indexOf(aktif);
  wb.views = [{ x: 0, y: 0, width: 20000, height: 12000, firstSheet: 0, activeTab: ix < 0 ? 0 : ix, visibility: 'visible' }];
}

export const LEMBAR_PENAWARAN = ['Matriks Inventarisasi', 'Ringkasan & Dashboard', 'Lampiran', 'Petunjuk Pengisian'] as const;

/**
 * "BBA — Penawaran Rekanan.xlsx" (CONCEPT-bba-penawaran-master §2) — bentuk berkas Matriks pemilik: lembar Matriks (dibawa balik
 * dari Drive, berjangkar), Ringkasan & Dashboard, Petunjuk Pengisian. Satu penyusun untuk Unduh Excel DAN salinan Drive.
 */
export function tulisBukuPenawaran(wb: ExcelJS.Workbook, b: BahanPenawaran): void {
  // Urut tanggal surat terbaru dulu (urutan daftar Penawaran); surat tanpa barang menyisip di tanggalnya.
  const barisW = [...b.penawaran.map(i => ({ i, kosong: false })), ...b.suratTanpaBarang.map(i => ({ i, kosong: true }))]
    .sort((x, y) => (x.i.tgl_surat === y.i.tgl_surat ? y.i.penawaran_id - x.i.penawaran_id : x.i.tgl_surat < y.i.tgl_surat ? 1 : -1));
  const berharga = b.penawaran.filter(i => i.harga_satuan !== null && i.harga_satuan !== undefined);
  const wsW = wb.addWorksheet(LEMBAR_PENAWARAN[0]);
  pasangJangkar(wsW, 'penawaran', tulisTabelExcel(wsW, {
    kop: { judul: 'MATRIKS INVENTARISASI PENAWARAN & PERMOHONAN REKANAN', modul: MODUL, keterangan: 'Satu baris per barang. Semua surat yang tercatat (tidak terikat tahun anggaran).' },
    kolom: KOLOM_LAPORAN.penawaran, mendatar: true,
    baris: [...barisW.map((x, n): BarisDok => ({ sel: urut('penawaran', selPenawaran(x.i, b.hariIni, n + 1)) })),
      { total: true, sel: urut('penawaran', { nama: 'JUMLAH NILAI PENAWARAN YANG MENCANTUMKAN HARGA', harga: berharga.reduce((t, i) => t + (i.harga_satuan ?? 0), 0) }) }],
  }), barisW.map(x => (x.kosong ? jangkarSuratKosong(x.i.penawaran_id) : x.i.id)));

  // Ringkasan & Dashboard — angka ditulis PRIMA (bukan rumus), tidak dibawa balik.
  const semua = [...b.penawaran, ...b.suratTanpaBarang];
  const surat = new Map<number, ItemPenawaran>();
  for (const i of semua) if (!surat.has(i.penawaran_id)) surat.set(i.penawaran_id, i);
  const suratBerharga = new Set(berharga.map(i => i.penawaran_id));
  const perKategori = new Map<string, { surat: Set<number>; nilai: number }>();
  for (const i of semua) {
    const k = [i.kategori, i.jenis_kategori].filter(Boolean).join(' · ') || 'Belum dikategorikan';
    const x = perKategori.get(k) ?? { surat: new Set<number>(), nilai: 0 };
    x.surat.add(i.penawaran_id); x.nilai += i.harga_satuan ?? 0;
    perKategori.set(k, x);
  }
  const perStatus = new Map<string, number>();
  for (const s of surat.values()) {
    const k = s.status_tindak_lanjut ? LABEL_TINDAK_LANJUT[s.status_tindak_lanjut] : 'Belum ditentukan';
    perStatus.set(k, (perStatus.get(k) ?? 0) + 1);
  }
  const kedaluwarsa = [...surat.values()].filter(s => !masihBerlaku(s.berlaku_sampai, b.hariIni)).length;
  tulisTabelExcel(wb.addWorksheet(LEMBAR_PENAWARAN[1]), {
    kop: { judul: 'RINGKASAN INVENTARISASI PENAWARAN REKANAN', modul: MODUL, keterangan: 'Dihitung dari lembar Matriks Inventarisasi saat berkas disusun PRIMA.' },
    kolom: [k('u', 'Uraian', 'uraian', 48), k('j', 'Jumlah Surat', 'angka', 14), k('n', 'Nilai Penawaran (Rp)', 'rupiah', 22)],
    baris: [
      { sel: ['Total surat masuk terdata', surat.size, ''] },
      { sel: ['Surat dengan penawaran harga', suratBerharga.size, berharga.reduce((t, i) => t + (i.harga_satuan ?? 0), 0)] },
      { sel: ['Surat lewat masa berlaku', kedaluwarsa, ''] },
      { sel: ['REKAPITULASI PER KATEGORI', '', ''] },
      ...[...perKategori].sort((x, y) => y[1].nilai - x[1].nilai).map(([nama, x]) => ({ sel: [`   ${nama}`, x.surat.size, x.nilai] })),
      { sel: ['REKAPITULASI STATUS TINDAK LANJUT', '', ''] },
      ...[...perStatus].map(([nama, n]) => ({ sel: [`   ${nama}`, n, ''] })),
    ],
    tanpaNomorKolom: true,
  });

  // Lampiran — satu baris per berkas; tautan Drive terbuka bagi yang punya akses folder induk (tetap Restricted).
  tulisTabelExcel(wb.addWorksheet(LEMBAR_PENAWARAN[2]), {
    kop: { judul: 'LAMPIRAN SURAT PENAWARAN', modul: MODUL, keterangan: 'Berkas surat & foto. Tambah/lepas lampiran lewat PRIMA (menu Penawaran → buka surat).' },
    kolom: [k('no', 'No', 'nomor', 5), k('tgl', 'Tgl Surat', 'teks', 11), k('rekanan', 'Nama Rekanan / Vendor', 'teks', 26), k('nomor', 'No. Surat Rekanan', 'teks', 22),
      k('nama', 'Nama Berkas', 'uraian', 36), k('jenis', 'Jenis', 'teks', 10), k('diunggah', 'Diunggah', 'teks', 16), k('tautan', 'Tautan Google Drive', 'teks', 46)],
    baris: (b.lampiran ?? []).map((l, n) => ({ sel: [n + 1, l.tgl_surat, l.rekanan, l.nomor_surat ?? '', l.nama, l.jenis === 'FOTO' ? 'Foto' : 'Dokumen', l.diunggah ?? '', tautanDrive(l.file_id)] })),
    mendatar: true,
  });

  tulisTabelExcel(wb.addWorksheet(LEMBAR_PENAWARAN[3]), {
    kop: { judul: 'PETUNJUK PENGISIAN MATRIKS INVENTARISASI', modul: MODUL, keterangan: 'Berlaku untuk salinan di Google Drive maupun unduhan.' },
    kolom: [k('a', 'Kolom / Hal', 'teks', 30), k('b', 'Cara Pengisian', 'uraian', 70)],
    baris: PETUNJUK_PENAWARAN.map(([a, c]) => ({ sel: [a, c] })),
    tanpaNomorKolom: true,
  });
  wb.views = [{ x: 0, y: 0, width: 20000, height: 12000, firstSheet: 0, activeTab: 0, visibility: 'visible' }];
}

/** Tautan berkas di Google Drive (bukan alamat PRIMA — berkas Excel dibuka di luar aplikasi). */
export const tautanDrive = (fileId: string) => `https://drive.google.com/file/d/${encodeURIComponent(fileId)}/view`;

export const PETUNJUK_PENAWARAN: ReadonlyArray<readonly [string, string]> = [
  ['Perubahan di Google Drive', 'Suntingan di berkas ini dibawa balik ke PRIMA lewat tinjauan (menu BBA → spanduk "diubah di luar PRIMA"). Sebelum ditinjau, berkas tidak ditimpa PRIMA.'],
  ['Baris baru', 'Tambahkan di bawah baris terakhir, isi minimal Nama Rekanan, Tgl Surat, dan Nama Barang. Kolom Jangkar (tersembunyi) jangan diisi.'],
  ['Kolom yang dihitung', 'No, Keberlakuan, Lampiran, dan Dipakai di Rencana diisi PRIMA — perubahan di kolom itu diabaikan.'],
  ['PIC & Kontak', 'Nama PIC di kolom PIC, telepon/email di kolom Kontak.'],
  ['Lembar terkunci', 'Hanya kolom isian yang bisa diketik; kolom hitungan, kepala, dan lembar ringkasan dikunci tanpa sandi supaya tidak salah ketik. Menghapus baris dilakukan di PRIMA.'],
  ['Kategori', 'Diubah di menu Penawaran PRIMA (Master Kategori), bukan di berkas ini.'],
  ['Harga Penawaran', 'Isi angka (boleh 12.500.000 atau 12500000). Kosong = surat belum mencantumkan harga.'],
  ['Status Pajak & Tindak Lanjut', 'Tulis seperti yang tampil di PRIMA, mis. "Termasuk PPN", "Menunggu jadwal presentasi".'],
  ['Lampiran surat', 'Berkas surat & foto ditambahkan lewat PRIMA (menu Penawaran → buka surat → Tambah lampiran), bukan lewat Excel.'],
];
