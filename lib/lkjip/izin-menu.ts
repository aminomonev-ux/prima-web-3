// lib/lkjip/izin-menu.ts — izin per menu modul LKJIP (Pusat Kendali W3, §13.2 Tahap 5d).
// Konsep: docs/konsep/sistem/CONCEPT-pusat-kendali.md §13.2.
//
// MODUL DAUN — hanya mengimpor penyelesai generik.
//
// BAWAAN = PERILAKU HARI INI (§13.1 no. 1): siapa pun yang lolos pintu modul (SA/ADMIN atau grant `lkjip`) boleh
// menulis semua jalur — termasuk menghapus dokumen FINAL (keputusan pemilik 6 Nov: hak modul, tanpa batas peran).
// Hapus Dokumen jadi menu sendiri supaya bisa DIPERSEMPIT per orang tanpa mengubah keputusan itu.

import { buatAturanMenu, type Izin } from '@/lib/akses/aturan-menu'

export type { Izin }

export const MENU_LKJIP = ['dokumen', 'finalisasi', 'hapus', 'unduh'] as const
export type MenuLkjip = typeof MENU_LKJIP[number]

export const LABEL_MENU_LKJIP: Record<MenuLkjip, string> = {
  dokumen:    'Dokumen',
  finalisasi: 'Finalisasi',
  hapus:      'Hapus Dokumen',
  unduh:      'Unduh & Pratinjau',
}

/** Tugas (W8, keputusan #14: draf disetujui pemilik 3 Des). Menu di `edit` = Ubah, sisanya Lihat. */
export const TUGAS_LKJIP: readonly { nama: string; keterangan: string; edit: readonly MenuLkjip[] }[] = [
  { nama: 'Penyusun LKJIP', keterangan: 'Menyusun isi laporan; tidak memfinalkan, tidak menghapus dokumen.', edit: ['dokumen'] },
  { nama: 'Penyusun & Pengesah', keterangan: 'Menyusun isi laporan lalu memfinalkannya; tidak menghapus dokumen.', edit: ['dokumen', 'finalisasi'] },
  { nama: 'Pemantau', keterangan: 'Semua menu hanya dilihat.', edit: [] },
]

export const ATURAN_LKJIP = buatAturanMenu<MenuLkjip>({
  menus: MENU_LKJIP,
  label: LABEL_MENU_LKJIP,
  tabel: {},
  bawaanTakTerdaftar: 'EDIT',
  bacaSaja: ['unduh'],
  // Daftar dokumen = halaman depan modul; ditutup = dilempar keluar dari pintunya sendiri.
  selaluTerbuka: ['dokumen'],
  tugas: TUGAS_LKJIP,
})

export const izinMenu = ATURAN_LKJIP.izinMenu
export const bolehEdit = ATURAN_LKJIP.bolehEdit
export const bolehBuka = ATURAN_LKJIP.bolehBuka
export type PetaIzinLkjip = Record<MenuLkjip, Izin>

/** Kalimat sebab tombol mati di layar — sama bunyinya dengan penolakan route (`app/api/lkjip/_guard.ts`). */
export function sebabLihatLkjip(m: MenuLkjip): string {
  return `Izin Anda di menu ${LABEL_MENU_LKJIP[m]} hanya melihat.`
}
