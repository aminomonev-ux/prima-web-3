// lib/usulan/peran.ts — izin per menu modul Usulan Kebutuhan (Pusat Kendali W3, §13.2 Tahap 5b).
// Konsep: docs/konsep/sistem/CONCEPT-pusat-kendali.md §13.2.
//
// MODUL DAUN — hanya mengimpor penyelesai generik dan daftar peran (keduanya daun).
//
// Usulan berjalan berjenjang (sub-bidang mengusulkan → Bidang mereview → Admin menelaah → Kasubag/Kabag memutus),
// dan tiap langkah sudah dijaga PERAN di route-nya. Karena itu lima menu alur memakai `hanyaUntukPeran`: izin menu
// hanya bisa MEMPERSEMPIT, tidak bisa memberi langkah alur kepada peran lain. Tiga menu pengelolaan berbeda:
//   - Pagu BLUD & Batas Waktu boleh dibuka per orang (keputusan pemilik 3 Des) — route menilai izin menu, bukan
//     daftar peran lagi. Bawaan = panel hari ini (Batas Waktu SA/ADMIN; API dulu juga menerima Kasubag/Kabag,
//     pemilik memilih ikut layar).
//   - Hapus Usulan (menghapus usulan milik orang lain) tetap khusus SA/ADMIN. Kasubag/Kabag dulu bisa lewat API
//     tanpa panelnya; kini ditolak, sama dengan layar.
//   - Kelola User berdiri di atas `/api/admin/users` (ubah peran), yang memang hanya menerima SA/ADMIN.

import { buatAturanMenu, type Izin } from '@/lib/akses/aturan-menu'
import { BIDANG_ROLES, SUBBIDANG_ROLES } from '@/lib/constants'
import { PERAN_PENGUBAH_PAGU } from '@/lib/shared/pagu-blud'

export type { Izin }

export const MENU_USULAN = [
  'pengajuan', 'bidang', 'telaah', 'verifikasi', 'rekap', 'pagu', 'batas-waktu', 'hapus', 'kelola-user',
] as const
export type MenuUsulan = typeof MENU_USULAN[number]

export const LABEL_MENU_USULAN: Record<MenuUsulan, string> = {
  pengajuan:     'Pengajuan (Buat, Usulan Saya, Lacak)',
  bidang:        'Review Bidang',
  telaah:        'Telaah Admin (Semua Usulan, Data Admin)',
  verifikasi:    'Verifikasi (Antrian, Data Usulan)',
  rekap:         'Rekap & Laporan',
  pagu:          'Pagu BLUD',
  'batas-waktu': 'Batas Waktu',
  hapus:         'Hapus Usulan',
  'kelola-user': 'Kelola User',
}

const SA_ADMIN = ['SUPER_ADMIN', 'ADMIN'] as const
const PIMPINAN = ['ADMIN_KASUBAG', 'ADMIN_KABAG'] as const

/** Peran yang hari ini memegang tiap langkah — cermin pagar peran di route-nya (dijaga uji tahap 5b). */
export const PERAN_MENU_USULAN = {
  pengajuan:     [...SUBBIDANG_ROLES, 'SUPER_ADMIN'],
  bidang:        [...BIDANG_ROLES, 'SUPER_ADMIN'],
  telaah:        [...SA_ADMIN],
  verifikasi:    ['SUPER_ADMIN', ...PIMPINAN],
  rekap:         [...SA_ADMIN, ...PIMPINAN],
  pagu:          [...PERAN_PENGUBAH_PAGU],
  'batas-waktu': [...SA_ADMIN],
  hapus:         [...SA_ADMIN],
  'kelola-user': [...SA_ADMIN],
} as const satisfies Record<MenuUsulan, readonly string[]>

/** Menu yang bisa dibuka per orang ke peran lain (keputusan pemilik 3 Des). Sisanya hanya bisa dipersempit. */
export const MENU_BISA_DIBUKA_USULAN: readonly MenuUsulan[] = ['pagu', 'batas-waktu']

/** Tugas (W8, keputusan #14: draf disetujui pemilik 3 Des). Menu di `edit` = Ubah, sisanya Lihat. */
export const TUGAS_USULAN: readonly { nama: string; keterangan: string; edit: readonly MenuUsulan[] }[] = [
  { nama: 'Pengusul', keterangan: 'Membuat dan mengirim usulan sub-bidang.', edit: ['pengajuan'] },
  { nama: 'Penelaah', keterangan: 'Menelaah usulan di Semua Usulan & Data Admin.', edit: ['telaah'] },
  { nama: 'Verifikator', keterangan: 'Memberi putusan di Antrian Verifikasi.', edit: ['verifikasi'] },
  { nama: 'Pengelola Pengaturan', keterangan: 'Pagu BLUD, batas waktu pengajuan, hapus usulan.', edit: ['pagu', 'batas-waktu', 'hapus'] },
  { nama: 'Pemantau', keterangan: 'Semua menu hanya dilihat.', edit: [] },
]

const hanyaUntukPeran: Partial<Record<MenuUsulan, readonly string[]>> = {}
const tertutupKecuali: Partial<Record<MenuUsulan, readonly string[]>> = {}
for (const m of MENU_USULAN) {
  if (MENU_BISA_DIBUKA_USULAN.includes(m)) tertutupKecuali[m] = PERAN_MENU_USULAN[m]
  else hanyaUntukPeran[m] = PERAN_MENU_USULAN[m]
}

export const ATURAN_USULAN = buatAturanMenu<MenuUsulan>({
  menus: MENU_USULAN,
  label: LABEL_MENU_USULAN,
  tabel: {},
  bawaanTakTerdaftar: 'EDIT',
  bacaSaja: ['rekap'],
  hanyaUntukPeran,
  tertutupKecuali,
  tugas: TUGAS_USULAN,
})

export const izinMenu = ATURAN_USULAN.izinMenu
export const bolehEdit = ATURAN_USULAN.bolehEdit
export const bolehBuka = ATURAN_USULAN.bolehBuka
export const isMenuUsulan = ATURAN_USULAN.isMenu
export type PetaIzinUsulan = Record<MenuUsulan, Izin>

/** Panel layar → menunya. `dashboard` = pintu modul, tidak pernah ditutup. */
export const MENU_PANEL_USULAN = {
  dashboard: null,
  buat: 'pengajuan', milik: 'pengajuan', tracking: 'pengajuan',
  'bidang-antrian': 'bidang', 'bidang-data': 'bidang',
  semua: 'telaah', 'data-admin': 'telaah',
  antrian: 'verifikasi', 'data-usulan': 'verifikasi',
  rekap: 'rekap', 'rekap-verif': 'rekap',
  'set-pagu': 'pagu', 'batas-waktu': 'batas-waktu', 'hapus-usulan': 'hapus', 'kelola-user': 'kelola-user',
} as const satisfies Record<string, MenuUsulan | null>
export type PanelUsulan = keyof typeof MENU_PANEL_USULAN

/**
 * Panel yang tampil — SATU fungsi untuk sidebar layar DAN jawaban RIMA. Rekap punya dua panel: Admin melihat
 * "Rekap & Laporan", Kasubag/Kabag "Rekap Verifikasi" (isinya beda), Super Admin keduanya.
 */
export function panelUsulan(role: string, peta: PetaIzinUsulan): PanelUsulan[] {
  const hasil: PanelUsulan[] = ['dashboard']
  for (const [panel, menu] of Object.entries(MENU_PANEL_USULAN) as [PanelUsulan, MenuUsulan | null][]) {
    if (!menu || peta[menu] === 'TIDAK') continue
    if (panel === 'rekap' && !(SA_ADMIN as readonly string[]).includes(role)) continue
    if (panel === 'rekap-verif' && !['SUPER_ADMIN', ...PIMPINAN].includes(role)) continue
    hasil.push(panel)
  }
  return hasil
}
