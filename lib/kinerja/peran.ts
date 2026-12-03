// lib/kinerja/peran.ts — izin per menu modul E-Anggaran (Pusat Kendali W3, §13.2).
// Konsep: docs/konsep/sistem/CONCEPT-pusat-kendali.md §13.2.
//
// MODUL DAUN — hanya mengimpor penyelesai generik. Layar memakainya untuk tombol, route untuk pagar sungguhannya.
//
// BAWAAN = PERILAKU HARI INI (§13.1 no. 1), yang dibaca dari dua tempat dan ternyata berbeda:
//   - layar (`canEdit` di kinerja-client) menampilkan tombol simpan hanya untuk 7 peran bawaan modul;
//   - API menerima tulisan dari SIAPA PUN yang lolos `hasAppAccess`, termasuk akun ber-grant di luar 7 peran itu.
// Pemilik memilih layar (3 Des): peran tak terdaftar = LIHAT. Celah API untuk akun grant itu ikut tertutup;
// Admin membuka Ubah per orang lewat Pusat Akses kalau memang perlu.

import { buatAturanMenu, type AturanPeran, type Izin } from '@/lib/akses/aturan-menu'

export type { Izin }

export const MENU_KINERJA = [
  'master', 'rekening', 'rko', 'realisasi', 'tutup-bulan', 'pendapatan', 'laporan', 'cetak', 'pengaturan',
] as const
export type MenuKinerja = typeof MENU_KINERJA[number]

export const LABEL_MENU_KINERJA: Record<MenuKinerja, string> = {
  master:        'Master Rekening',
  rekening:      'Rekening',
  rko:           'RKO',
  realisasi:     'Realisasi',
  'tutup-bulan': 'Tutup Bulan',
  pendapatan:    'Pendapatan & CRR',
  laporan:       'Laporan & Beranda',
  cetak:         'Cetak Realisasi',
  pengaturan:    'Pengaturan',
}

/** = `peranBawaan` E-Anggaran di registry modul (dijaga uji tahap 4 — salinan yang tidak boleh berbeda). */
export const PERAN_EDIT_KINERJA = ['SUPER_ADMIN', 'ADMIN', 'ADMIN_KASUBAG', 'ADMIN_KABAG', 'RENBANG', 'PROGRAM', 'KEUANGAN'] as const

/** = `PERAN_PEMBATAL_FINAL` (lib/constants) — Reset & hapus versi. Disalin supaya berkas ini tetap daun; dijaga uji. */
export const PERAN_PENGATURAN_KINERJA = ['SUPER_ADMIN', 'ADMIN'] as const

const TABEL: Record<string, AturanPeran<MenuKinerja>> = Object.fromEntries(
  PERAN_EDIT_KINERJA.map((r) => [r, { bawaan: 'EDIT' as Izin }]),
)

/** Laporan & Beranda = pintu modul (tab pertama yang dibuka); Cetak hanya mengunduh. */
export const MENU_BACA_SAJA_KINERJA: readonly MenuKinerja[] = ['laporan', 'cetak']

/**
 * Tugas (W8, keputusan #14: draf disetujui pemilik 3 Des). Menu di `edit` = Ubah, sisanya Lihat.
 * Pengaturan sengaja tidak masuk tugas mana pun: lantai SA/ADMIN.
 */
export const TUGAS_KINERJA: readonly { nama: string; keterangan: string; edit: readonly MenuKinerja[] }[] = [
  { nama: 'Operator Realisasi', keterangan: 'Mengisi realisasi, menutup bulan, pendapatan & CRR.', edit: ['realisasi', 'tutup-bulan', 'pendapatan'] },
  { nama: 'Penyusun RKO', keterangan: 'Master rekening, rekening, dan RKO.', edit: ['master', 'rekening', 'rko'] },
  { nama: 'Pemantau', keterangan: 'Semua menu hanya dilihat.', edit: [] },
]

export const ATURAN_KINERJA = buatAturanMenu<MenuKinerja>({
  menus: MENU_KINERJA,
  label: LABEL_MENU_KINERJA,
  tabel: TABEL,
  bawaanTakTerdaftar: 'LIHAT',
  bacaSaja: MENU_BACA_SAJA_KINERJA,
  selaluTerbuka: ['laporan'],
  // Hari ini tab Pengaturan hanya tampil, dan route `reset` hanya menerima, SA/ADMIN.
  tertutupKecuali: { pengaturan: PERAN_PENGATURAN_KINERJA },
  editHanyaPeran: { pengaturan: PERAN_PENGATURAN_KINERJA },
  tugas: TUGAS_KINERJA,
})

export const izinMenu = ATURAN_KINERJA.izinMenu
export const bolehEdit = ATURAN_KINERJA.bolehEdit
export const bolehBuka = ATURAN_KINERJA.bolehBuka
export const isMenuKinerja = ATURAN_KINERJA.isMenu
export type PetaIzinKinerja = Record<MenuKinerja, Izin>

/** Tab layar E-Anggaran → menunya. Beranda ikut Laporan (pintu modul). */
const MENU_TAB: Readonly<Record<string, MenuKinerja>> = {
  dashboard: 'laporan', laporan: 'laporan', master: 'master', rekening: 'rekening', ssk: 'rko',
  realisasi: 'realisasi', cetak: 'cetak', 'pend-crr': 'pendapatan', pengaturan: 'pengaturan',
}
export function menuTab(tab: string): MenuKinerja | null {
  return MENU_TAB[tab] ?? null
}
