// lib/shared/laporan-drive.ts — aturan MURNI salinan otomatis laporan modul ke Google Drive
// (docs/konsep/sistem/CONCEPT-drive-laporan-modul.md). Aman-klien: dipakai mesin (lib/data/laporan-drive.ts),
// route Admin, dan kartu Admin Panel.
//
// Satu arah: PRIMA → Drive. Siapa boleh menyunting berkasnya = pengaturan berbagi folder di Drive (§6, keputusan
// pemilik butir 4). PRIMA tidak mengunci lembar; suntingan di Drive tertimpa kiriman berikutnya dan dicatat.
import type { Segmen } from '@/lib/shared/arsip-folder';

export const MODUL_LAPORAN = ['blud', 'kinerja', 'renaksi', 'pk', 'iki', 'lkjip', 'usulan'] as const;
export type ModulLaporan = (typeof MODUL_LAPORAN)[number];

/** Nama folder di Drive = label di kartu Admin. */
export const LABEL_MODUL_LAPORAN: Record<ModulLaporan, string> = {
  blud: 'BLUD', kinerja: 'E-Anggaran', renaksi: 'Rencana Aksi', pk: 'Perjanjian Kinerja', iki: 'IKI', lkjip: 'LKJIP', usulan: 'Usulan',
};

/** Modul yang penyedianya sudah ada. Sisanya tampil di Admin sebagai "menyusul" (konsep §10/§14). */
export const MODUL_TERSEDIA: ReadonlySet<ModulLaporan> = new Set<ModulLaporan>(['blud', 'kinerja', 'renaksi', 'pk', 'iki', 'usulan']);

/** Modul yang diunggah lewat TOMBOL (bukan cron): LKJIP di Simpan Versi & Finalisasi (konsep §13). Tanpa sakelar. */
export const MODUL_MANUAL: ReadonlySet<ModulLaporan> = new Set<ModulLaporan>(['lkjip']);

/** Isi berkas — ringkas di kartu Admin. */
export const ISI_MODUL_LAPORAN: Record<ModulLaporan, string> = {
  blud: 'DPA, DPA Perubahan, Pergeseran, Rekap PJ, Realisasi per PJ, SPJ per bulan',
  kinerja: 'Rekap (berlaku dan Murni), Realisasi per sumber dana, RKO per sumber (berlaku dan Murni)',
  renaksi: 'Cetak gabungan (setelan bawaan), Matriks Bulanan sub kegiatan, Rekap RAB dan tiap dokumen RAB (draf ikut)',
  pk: 'Dokumen FINAL (Word)',
  iki: 'Tiap dokumen, Murni dan Perubahan',
  lkjip: 'Word terkini (Simpan Versi), Word + PDF FINAL (Finalisasi)',
  usulan: 'Rekap usulan per tahun — SEMUA sub-bidang (bagikan hanya ke pimpinan/perencanaan)',
};

/**
 * Versi bentuk berkas per modul — NAIKKAN bila penyusun Excel/Word modul itu berubah (kop, kolom, catatan), supaya
 * salinan Drive ikut disusun ulang walau datanya tidak berubah (`jejakBerversi`).
 *   kinerja 2 = kop Rekap tanpa daftar versi + "— VERSI MURNI" + catatan sumber tanpa versi (2026-12-02).
 */
export const VERSI_PENYUSUN: Partial<Record<ModulLaporan, number>> = { kinerja: 2 };

export const JEDA_DIAM_LAPORAN_MS = 2 * 60_000;
/** Batas per putaran: tulisan Drive (unggah/ganti nama/pindah/folder) dan waktu. Sisanya putaran berikutnya. */
export const BATAS_LANGKAH_LAPORAN = 60;
export const BATAS_WAKTU_LAPORAN_MS = 90_000;
/** Tahun yang disalin: dari sini sampai tahun depan. Tahun di luar itu (mis. kotak pasir uji 2060–2099) tidak pernah dikirim. */
export const TAHUN_LAPORAN_AWAL = 2020;
export const MIME_XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
export const MIME_DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

export const tahunDisalin = (tahun: number, tahunIni: number) => tahun >= TAHUN_LAPORAN_AWAL && tahun <= tahunIni + 1;

/**
 * Tahun lalu tetap diperbarui sampai akhir bulan ini (keputusan pemilik 2026-12-02): SPJ Desember, Pergeseran penutup,
 * IKI Perubahan yang difinalkan Januari baru masuk sesudah tahun berganti. Sesudahnya tahun lalu beku.
 */
export const BULAN_TUTUP_TAHUN_LALU = 3;

/** Tahun di BAWAH angka ini yang sudah pernah terkirim tidak diperbarui lagi. `tanggal` = YYYY-MM-DD (WIB). */
export function tahunBekuSebelum(tanggal: string): number {
  const tahun = Number(tanggal.slice(0, 4)), bulan = Number(tanggal.slice(5, 7));
  return bulan <= BULAN_TUTUP_TAHUN_LALU ? tahun - 1 : tahun;
}

/** Satu berkas yang ditawarkan penyedia modul. `kunci` = identitas (id/tahun), bukan nama — nama boleh berubah. */
export interface BerkasLaporan {
  kunci: string;
  modul: ModulLaporan;
  /** Folder di bawah folder modul, mis. tahun lalu jenis. Kunci segmen diturunkan dari `kunci` jalur, bukan nama. */
  jalur: Segmen[];
  nama: string;
  jenis: 'xlsx' | 'docx';
  /** MURAH: tanda dari DB bahwa isinya mungkin berubah. Sama dengan kiriman terakhir = tidak disusun sama sekali. */
  jejak: string;
  /** Tahun anggaran berkas — tahun lalu dikirim SEKALI (keputusan pemilik butir 2). `null` = tanpa tahun. */
  tahun: number | null;
  /** Bahan tambahan untuk penyusunnya, ditentukan saat daftar disusun (mis. "s.d. bulan" Realisasi per PJ). */
  param?: number;
}

/** Baris `drive_laporan` yang dibaca mesin. */
export interface StatusLaporan {
  kunci: string;
  modul: string;
  nama: string;
  file_id: string | null;
  jejak: string | null;
  jejak_menunggu: string | null;
  berubah_ms: number | null;
  sidik: string | null;
  dihapus_pada: string | null;
}

export type PutusanLaporan =
  | { aksi: 'lewati' }
  | { aksi: 'tunda'; catat: boolean }
  | { aksi: 'kirim' };

/**
 * Kirim, tunda, atau lewati — tanpa menyusun berkasnya. Urutan:
 *   1. tahun di bawah `bekuSebelum` (`tahunBekuSebelum`) yang sudah pernah terkirim → lewati;
 *   2. jejak & nama sama dengan kiriman terakhir (atau catatan "belum bisa disusun" terakhir) → lewati;
 *   3. berubah: tunggu isi DIAM `diamMs` sejak perubahan TERAKHIR terlihat (rentetan simpan = satu kiriman).
 *      `paksa` (tombol Kirim sekarang) melompati jeda, tidak melompati butir 1–2.
 * `catat` = jejak_menunggu/berubah_ms harus ditulis (perubahan baru terlihat).
 */
export function putuskanLaporan(r: StatusLaporan | undefined, b: BerkasLaporan, kini: number, bekuSebelum: number, paksa = false, diamMs = JEDA_DIAM_LAPORAN_MS): PutusanLaporan {
  const ada = !!r?.file_id && !r.dihapus_pada;
  if (ada && b.tahun !== null && b.tahun < bekuSebelum) return { aksi: 'lewati' };
  // Jejak hanya maju saat terkirim ATAU dicatat "belum bisa disusun" (`lewat`) — keduanya tidak perlu diulang sampai berubah.
  if (r && !r.dihapus_pada && r.jejak === b.jejak && r.nama === b.nama) return { aksi: 'lewati' };
  if (paksa) return { aksi: 'kirim' };
  if (r?.jejak_menunggu !== b.jejak) return { aksi: 'tunda', catat: true };
  if (kini - (r.berubah_ms ?? kini) < diamMs) return { aksi: 'tunda', catat: false };
  return { aksi: 'kirim' };
}

/** Berkas yang dicatat mesin tapi tidak lagi ditawarkan penyedianya (catatannya dihapus di PRIMA) → dipindah ke `_Dihapus`. */
export function kunciHilang(status: readonly StatusLaporan[], modul: ModulLaporan, ditawarkan: ReadonlySet<string>): StatusLaporan[] {
  return status.filter(s => s.modul === modul && !!s.file_id && !s.dihapus_pada && !ditawarkan.has(s.kunci));
}

/** Segmen folder modul (akar tiap modul di bawah "08 Laporan Modul"). */
export const segmenModul = (m: ModulLaporan): Segmen => ({ kunci: `laporan:${m}`, nama: LABEL_MODUL_LAPORAN[m] });
export const segmenTahun = (m: ModulLaporan, tahun: number): Segmen => ({ kunci: `laporan:${m}:${tahun}`, nama: String(tahun) });
export const segmenDihapus = (m: ModulLaporan): Segmen => ({ kunci: `laporan:${m}:_dihapus`, nama: '_Dihapus' });

/** Lembar "Tentang berkas ini" — TANPA jam (isi sama = sidik sama). Kata "KODE REKENING"/"FORM INDIKATOR" sengaja dihindari:
 *  pembaca impor DPA & IKI memilih lembar lewat teks itu, dan lembar ini selalu ditaruh paling belakang. */
export const NAMA_LEMBAR_TENTANG = 'Tentang berkas ini';
export function teksTentang(modul: ModulLaporan, catatan?: string): string[] {
  return [
    `Salinan otomatis dari PRIMA — ${LABEL_MODUL_LAPORAN[modul]}.`,
    'Berkas ini diperbarui sendiri setiap kali datanya berubah di PRIMA.',
    'Mengubah isi berkas ini TIDAK mengubah PRIMA, dan perubahannya akan tertimpa kiriman berikutnya. Ubah datanya di PRIMA.',
    'Kapan terakhir diperbarui: lihat "Terakhir diubah" atau riwayat versi di Google Drive.',
    ...(catatan ? [catatan] : []),
  ];
}

/** Kalimat audit & toast — satu rumusan untuk cron dan tombol Kirim sekarang. */
export function ringkasKirimLaporan(h: { dikirim: string[]; dipindah: string[]; galat: string[]; luar: string[]; sisa: boolean }, asal: 'cron' | 'tombol'): string {
  return [
    `Laporan modul ke Drive (${asal}): ${h.dikirim.length} terkirim`,
    h.dipindah.length ? `${h.dipindah.length} dipindah ke _Dihapus` : '',
    h.luar.length ? `${h.luar.length} sempat disunting di Drive lalu tertimpa (${h.luar.slice(0, 3).join(' · ')})` : '',
    h.galat.length ? `${h.galat.length} gagal — ${h.galat.slice(0, 3).join(' · ')}` : '',
    h.sisa ? 'berlanjut putaran berikutnya' : '',
  ].filter(Boolean).join('; ').slice(0, 1000);
}

/** Tautan "Buka di Drive" yang dipulangkan GET /api/laporan-drive/tautan. `terkirim` = jam kiriman terakhir (WIB). */
export interface TautanLaporan { url: string; nama: string; terkirim: string | null }

/** Halaman berkas di Google Drive (pratinjau, lalu "Buka dengan" Sheets/Docs atau unduh). */
export const urlBerkasDrive = (fileId: string) => `https://drive.google.com/file/d/${encodeURIComponent(fileId)}/view`;

/** Keterangan tautan — akses berkasnya milik Google Drive, bukan PRIMA (konsep §7). */
export function keteranganTautan(t: TautanLaporan): string {
  return `Salinan otomatis di Google Drive${t.terkirim ? `, terakhir diperbarui ${t.terkirim}` : ''}. `
    + 'Hanya terbuka bila folder Drive modul ini sudah dibagikan ke akun Google Anda.';
}
