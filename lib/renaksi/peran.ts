// lib/renaksi/peran.ts — izin per menu modul Rencana Aksi (Pusat Kendali W3, §13.2).
// Konsep: docs/konsep/sistem/CONCEPT-pusat-kendali.md §13.2.
//
// MODUL DAUN — hanya mengimpor penyelesai generik.
//
// BAWAAN = PERILAKU HARI INI (§13.1 no. 1): siapa pun yang lolos pintu modul (SA/ADMIN atau grant `rencana_aksi`)
// boleh menulis semua jalur, layar DAN API sepakat — kecuali alat admin (Kunci Periode, Duplikasi Tahun, Reset
// Realisasi) yang memang SA/ADMIN. Karena itu peran tak terdaftar = EDIT (beda dengan E-Anggaran).

import { buatAturanMenu, type Izin } from '@/lib/akses/aturan-menu'

export type { Izin }

export const MENU_RENAKSI = ['data-entry', 'realisasi', 'impor', 'pagu-perubahan', 'rab', 'rab-final', 'pengaturan', 'cetak'] as const
export type MenuRenaksi = typeof MENU_RENAKSI[number]

export const LABEL_MENU_RENAKSI: Record<MenuRenaksi, string> = {
  'data-entry':     'Data Entry',
  realisasi:        'Realisasi',
  impor:            'Impor',
  'pagu-perubahan': 'Pagu Perubahan',
  rab:              'RAB',
  'rab-final':      'Finalisasi RAB',
  pengaturan:       'Pengaturan',
  cetak:            'Cetak',
}

/** = `PERAN_PEMBATAL_FINAL` (lib/constants) — Kunci Periode, Duplikasi Tahun, Reset Realisasi. Dijaga uji. */
export const PERAN_ADMIN_RENAKSI = ['SUPER_ADMIN', 'ADMIN'] as const

/**
 * Tugas (W8, keputusan #14: draf disetujui pemilik 3 Des). Menu di `edit` = Ubah, sisanya Lihat.
 * Pengaturan tidak masuk tugas: lantai SA/ADMIN.
 */
export const TUGAS_RENAKSI: readonly { nama: string; keterangan: string; edit: readonly MenuRenaksi[] }[] = [
  { nama: 'Penyusun Renaksi', keterangan: 'Menyusun indikator, mengimpor matriks, pagu perubahan.', edit: ['data-entry', 'impor', 'pagu-perubahan'] },
  { nama: 'Penyusun RAB', keterangan: 'Menyusun rencana anggaran biaya sub kegiatan.', edit: ['rab'] },
  { nama: 'Penyusun & Pengesah RAB', keterangan: 'Menyusun RAB dan memfinalkannya.', edit: ['rab', 'rab-final'] },
  { nama: 'Pengisi Realisasi', keterangan: 'Mengisi realisasi triwulan & bulanan.', edit: ['realisasi'] },
  { nama: 'Pemantau', keterangan: 'Semua menu hanya dilihat.', edit: [] },
]

export const ATURAN_RENAKSI = buatAturanMenu<MenuRenaksi>({
  menus: MENU_RENAKSI,
  label: LABEL_MENU_RENAKSI,
  tabel: {},
  bawaanTakTerdaftar: 'EDIT',
  bacaSaja: ['cetak'],
  // Layar Indikator Kinerja (realisasi) = halaman depan modul; ditutup = dilempar keluar dari pintunya sendiri.
  selaluTerbuka: ['realisasi'],
  tertutupKecuali: { pengaturan: PERAN_ADMIN_RENAKSI },
  editHanyaPeran: { pengaturan: PERAN_ADMIN_RENAKSI },
  tugas: TUGAS_RENAKSI,
})

export const izinMenu = ATURAN_RENAKSI.izinMenu
export const bolehEdit = ATURAN_RENAKSI.bolehEdit
export const bolehBuka = ATURAN_RENAKSI.bolehBuka
export type PetaIzinRenaksi = Record<MenuRenaksi, Izin>
