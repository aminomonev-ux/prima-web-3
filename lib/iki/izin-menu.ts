// lib/iki/izin-menu.ts — izin per menu modul IKI (Pusat Kendali W3, §13.2 Tahap 5c).
// Konsep: docs/konsep/sistem/CONCEPT-pusat-kendali.md §13.2.
//
// MODUL DAUN — hanya mengimpor penyelesai generik. Nama berkas bukan `peran.ts` seperti modul lain: berkas itu di IKI
// sudah dipakai untuk peran KOLOM tabel Custom.
//
// BAWAAN = PERILAKU HARI INI (§13.1 no. 1): siapa pun yang lolos pintu modul (SA/ADMIN atau grant `iki`) boleh
// menulis semua jalur. Membuka FINAL & menghapus dokumen FINAL tetap `bolehBatalkanFinal` di route-nya (lantai
// peran, bukan izin menu) — tidak bisa dibuka lewat matriks.

import { buatAturanMenu, type Izin } from '@/lib/akses/aturan-menu'

export type { Izin }

export const MENU_IKI = ['dokumen', 'finalisasi', 'templat', 'unduh'] as const
export type MenuIki = typeof MENU_IKI[number]

export const LABEL_MENU_IKI: Record<MenuIki, string> = {
  dokumen:    'Dokumen',
  finalisasi: 'Finalisasi',
  templat:    'Templat',
  unduh:      'Unduh',
}

/** Tugas (W8, keputusan #14: draf disetujui pemilik 3 Des). Menu di `edit` = Ubah, sisanya Lihat. */
export const TUGAS_IKI: readonly { nama: string; keterangan: string; edit: readonly MenuIki[] }[] = [
  { nama: 'Penyusun IKI', keterangan: 'Menyusun dokumen & templat; tidak memfinalkan.', edit: ['dokumen', 'templat'] },
  { nama: 'Penyusun & Pengesah', keterangan: 'Menyusun dokumen & templat, lalu memfinalkannya.', edit: ['dokumen', 'templat', 'finalisasi'] },
  { nama: 'Pemantau', keterangan: 'Semua menu hanya dilihat.', edit: [] },
]

export const ATURAN_IKI = buatAturanMenu<MenuIki>({
  menus: MENU_IKI,
  label: LABEL_MENU_IKI,
  tabel: {},
  bawaanTakTerdaftar: 'EDIT',
  bacaSaja: ['unduh'],
  // Daftar dokumen = halaman depan modul; ditutup = dilempar keluar dari pintunya sendiri.
  selaluTerbuka: ['dokumen'],
  tugas: TUGAS_IKI,
})

export const izinMenu = ATURAN_IKI.izinMenu
export const bolehEdit = ATURAN_IKI.bolehEdit
export const bolehBuka = ATURAN_IKI.bolehBuka
export type PetaIzinIki = Record<MenuIki, Izin>

/** Kalimat sebab tombol mati di layar — sama bunyinya dengan penolakan route (`app/api/iki/_guard.ts`). */
export function sebabLihatIki(m: MenuIki): string {
  return `Izin Anda di menu ${LABEL_MENU_IKI[m]} hanya melihat.`
}
