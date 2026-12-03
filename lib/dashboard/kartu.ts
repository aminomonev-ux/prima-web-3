// lib/dashboard/kartu.ts — izin per kartu Dashboard (Pusat Kendali §13.2 keputusan #7, Tahap 6).
// Konsep: docs/konsep/sistem/CONCEPT-pusat-kendali.md §13.2 "Dashboard".
//
// MODUL DAUN — hanya mengimpor penyelesai generik.
//
// "Tidak punya akses modul" ≠ "sengaja ditutup". Kartu tetap tampil bagi pemegang Dashboard walau ia tidak memegang
// modulnya (ringkasan untuk pimpinan); kartu tertutup hanya bila (a) kartunya ditutup di menu Dashboard, atau
// (b) menu modul yang menampilkan angka yang sama SENGAJA diatur Tutup untuk orang/perannya (penimpa bernilai TIDAK,
// bukan bawaan peran — bawaan "tidak punya akses" justru yang tidak boleh menutup kartu).

import { buatAturanMenu, type Izin } from '@/lib/akses/aturan-menu'

export type { Izin }

export const KARTU_DASHBOARD = ['usulan', 'eanggaran', 'blud', 'renaksi', 'realisasi-kinerja'] as const
export type KartuDashboard = typeof KARTU_DASHBOARD[number]

export const LABEL_KARTU_DASHBOARD: Record<KartuDashboard, string> = {
  usulan:              'Kartu Usulan Kebutuhan',
  eanggaran:           'Kartu E-Anggaran',
  blud:                'Kartu BLUD',
  renaksi:             'Kartu Rencana Aksi',
  'realisasi-kinerja': 'Kartu Realisasi Kinerja',
}

/**
 * Menu modul yang layarnya memuat angka kartu itu. Diatur Tutup di sana = kartunya ikut tertutup.
 * E-Anggaran (Laporan) & Realisasi Kinerja (Renaksi Realisasi) adalah pintu modulnya, jadi Admin Panel tidak pernah
 * menawarkan Tutup — kartu itu hanya bisa ditutup lewat menu Dashboard. Serapan BLUD tetap ikut menu Realisasi BLUD
 * (pagar lama `bolehSerapanBlud`, izin terhitung) di samping aturan kartu ini.
 */
export const MENU_MODUL_KARTU: Record<KartuDashboard, { app: string; menu: string }> = {
  usulan:              { app: 'usulan_aset', menu: 'usulan_aset.rekap' },
  eanggaran:           { app: 'new_econtrolling', menu: 'new_econtrolling.laporan' },
  blud:                { app: 'blud', menu: 'blud.dpa' },
  renaksi:             { app: 'rencana_aksi', menu: 'rencana_aksi.cetak' },
  'realisasi-kinerja': { app: 'rencana_aksi', menu: 'rencana_aksi.realisasi' },
}

export const ATURAN_DASHBOARD = buatAturanMenu<KartuDashboard>({
  menus: KARTU_DASHBOARD,
  label: LABEL_KARTU_DASHBOARD,
  tabel: {},
  bawaanTakTerdaftar: 'LIHAT',
  bacaSaja: [...KARTU_DASHBOARD],
  tugas: [],
})

export type PetaKartu = Record<KartuDashboard, boolean>

/** SATU penentu, dipakai ringkasan DAN rincian (route & halaman). `penimpaModul` = nilai TERSIMPAN, bukan bawaan. */
export function kartuDashboardTerbuka(izinDashboard: Izin, penimpaModul: Izin | null): boolean {
  return izinDashboard !== 'TIDAK' && penimpaModul !== 'TIDAK'
}

export function isKartuDashboard(v: string | null | undefined): v is KartuDashboard {
  return v != null && (KARTU_DASHBOARD as readonly string[]).includes(v)
}
