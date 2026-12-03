// lib/registry/menu-apps.ts — daftar modul yang punya pengaturan akses PER MENU.
// Konsep: docs/konsep/sistem/CONCEPT-menu-access-control.md §4.1
//
// DATA MURNI: tidak mengimpor React, ikon, maupun data layer — supaya bisa dipakai
// server, klien, dan Zod tanpa efek samping. Yang diimpornya cuma `peran.ts` tiap
// modul, yang sendirinya modul daun.
//
// Ini bentuk kecil dari registry Fase 1. Yang ia selesaikan cuma satu hal, tapi hal
// yang tepat: sebelum ada berkas ini, nama modul `'blud'` tertulis di tiga tempat
// terpisah (daftar key menu, allowlist Zod, dan panel Admin). Terbukti saat PK masuk
// sebagai modul kedua (2026-08-03): ketiganya tidak perlu disentuh sama sekali —
// yang bertambah cuma satu entri di bawah.
//
// Yang BELUM ia lakukan, dan sengaja: menggantikan enam daftar modul hardcoded di §1.2
// (kartu /menu, checkbox akses aplikasi, label App Control, dst.). Itu Fase 1 penuh.
import {
  LABEL_MENU, MENU_BACA_SAJA, MENU_BLUD, TUGAS_BLUD, izinMenu as izinMenuBlud, type Izin, type MenuBlud,
} from '@/lib/blud/peran'
import {
  LABEL_MENU_PK, LANTAI_EDIT, MENU_BACA_SAJA_PK, MENU_PK, TUGAS_PK,
  izinMenu as izinMenuPk, type MenuPk,
} from '@/lib/pk/peran'
import {
  LABEL_MENU_BBA, MENU_BACA_SAJA_BBA, MENU_BBA, TUGAS_BBA, izinMenu as izinMenuBba, type MenuBba,
} from '@/lib/bba/peran'
import {
  ATURAN_KINERJA, MENU_KINERJA, TUGAS_KINERJA, type MenuKinerja,
} from '@/lib/kinerja/peran'
import {
  ATURAN_RENAKSI, MENU_RENAKSI, TUGAS_RENAKSI, type MenuRenaksi,
} from '@/lib/renaksi/peran'
import {
  ATURAN_USULAN, MENU_USULAN, TUGAS_USULAN, type MenuUsulan,
} from '@/lib/usulan/peran'
import {
  ATURAN_IKI, MENU_IKI, TUGAS_IKI, type MenuIki,
} from '@/lib/iki/izin-menu'
import {
  ATURAN_LKJIP, MENU_LKJIP, TUGAS_LKJIP, type MenuLkjip,
} from '@/lib/lkjip/izin-menu'
import {
  ATURAN_DASHBOARD, KARTU_DASHBOARD, type KartuDashboard,
} from '@/lib/dashboard/kartu'
import type { Tugas } from '@/lib/admin/tugas-menu'

export type { Izin }

export type InfoMenu = {
  key: string
  label: string
  /** Tidak punya jalur tulis sama sekali — posisi "boleh ubah" tidak berarti apa-apa. */
  bacaSaja: boolean
  /**
   * Kalau diisi: "boleh ubah" hanya berarti bagi peran-peran ini; untuk peran lain
   * selnya dimatikan di matriks. Dipakai Master Pejabat (PII) — route-nya menolak
   * siapa pun di luar daftar ini walau matriksnya diatur EDIT, jadi menawarkan
   * saklarnya sama saja dengan berbohong ke admin.
   */
  editHanyaPeran?: readonly string[]
}

export type AplikasiMenu = {
  key: string
  label: string
  menus: readonly InfoMenu[]
  /**
   * Peran yang naik ke grup atas pemilih di tab matriks Admin Panel. **Bukan** daftar
   * siapa yang boleh diatur — semua peran bisa, dan semuanya muncul; ini cuma urutan
   * baca, supaya yang biasa dipakai tidak tenggelam di antara 22 peran.
   *
   * Bukan pula daftar siapa yang berhak — itu urusan `TABEL` tiap modul dan grant
   * `app_access`. SUPER_ADMIN sengaja tidak pernah bisa diatur (§4.5.4 nomor 5).
   */
  peranUtama: readonly string[]
  /** Pusat Kendali W8 — paket izin per orang dari `peran.ts` modulnya, berkunci registry. */
  tugas: readonly Tugas[]
}

/** `tutup-kas` → `blud.tutup_kas`. Titik memisahkan modul, garis bawah di dalam nama menu. */
export function keyMenuBlud(menu: MenuBlud): string {
  return `blud.${menu.replace(/-/g, '_')}`
}

/**
 * `unit-kerja` → `perjanjian_kinerja.unit_kerja`.
 * Awalannya WAJIB sama dengan key `app_access` PK (`PK_APP_KEY`), bukan singkatan
 * seperti `pk`. Pembersihan baris yatim saat grant modul dicabut mencocokkan
 * `app_key` dengan key grant; kalau berbeda, izin per-menu akan hidup terus untuk
 * orang yang aksesnya sudah dicabut.
 */
export function keyMenuPk(menu: MenuPk): string {
  return `perjanjian_kinerja.${menu.replace(/-/g, '_')}`
}

/** `aset` → `buku_besar_aset.aset` — awalan = key `app_access` BBA, alasannya sama dengan PK. */
export function keyMenuBba(menu: MenuBba): string {
  return `buku_besar_aset.${menu}`
}

/** `tutup-bulan` → `new_econtrolling.tutup_bulan` — awalan = key `app_access` E-Anggaran (bukan alamat `/kinerja`). */
export function keyMenuKinerja(menu: MenuKinerja): string {
  return `new_econtrolling.${menu.replace(/-/g, '_')}`
}

/** `data-entry` → `rencana_aksi.data_entry` — awalan = key `app_access` Renaksi. */
export function keyMenuRenaksi(menu: MenuRenaksi): string {
  return `rencana_aksi.${menu.replace(/-/g, '_')}`
}

/** `batas-waktu` → `usulan_aset.batas_waktu` — awalan = key `app_access` Usulan. */
export function keyMenuUsulan(menu: MenuUsulan): string {
  return `usulan_aset.${menu.replace(/-/g, '_')}`
}

/** `finalisasi` → `iki.finalisasi` — awalan = key `app_access` IKI. */
export function keyMenuIki(menu: MenuIki): string {
  return `iki.${menu.replace(/-/g, '_')}`
}

/** `unduh` → `lkjip.unduh` — awalan = key `app_access` LKJIP. */
export function keyMenuLkjip(menu: MenuLkjip): string {
  return `lkjip.${menu.replace(/-/g, '_')}`
}

/** `realisasi-kinerja` → `dashboard.realisasi_kinerja` — awalan = key `app_access` Dashboard. */
export function keyKartuDashboard(kartu: KartuDashboard): string {
  return `dashboard.${kartu.replace(/-/g, '_')}`
}

export const MENU_APPS: readonly AplikasiMenu[] = [
  {
    key: 'blud',
    label: 'BLUD',
    peranUtama: ['ADMIN', 'PROGRAM', 'KEUANGAN', 'PERBENDAHARAAN'],
    menus: MENU_BLUD.map((m) => ({
      key: keyMenuBlud(m),
      label: LABEL_MENU[m],
      bacaSaja: MENU_BACA_SAJA.includes(m),
    })),
    tugas: TUGAS_BLUD.map((t) => ({ ...t, edit: t.edit.map(keyMenuBlud) })),
  },
  {
    key: 'perjanjian_kinerja',
    label: 'Perjanjian Kinerja',
    peranUtama: ['ADMIN', 'ADMIN_KASUBAG', 'ADMIN_KABAG', 'RENBANG', 'PROGRAM'],
    menus: MENU_PK.map((m) => ({
      key: keyMenuPk(m),
      label: LABEL_MENU_PK[m],
      bacaSaja: MENU_BACA_SAJA_PK.includes(m),
      editHanyaPeran: LANTAI_EDIT[m],
    })),
    tugas: TUGAS_PK.map((t) => ({ ...t, edit: t.edit.map(keyMenuPk) })),
  },
  {
    key: 'buku_besar_aset',
    label: 'Buku Besar Aset',
    peranUtama: ['ADMIN', 'RUMAH TANGGA', 'PROGRAM'],
    menus: MENU_BBA.map((m) => ({
      key: keyMenuBba(m),
      label: LABEL_MENU_BBA[m],
      bacaSaja: MENU_BACA_SAJA_BBA.includes(m),
    })),
    tugas: TUGAS_BBA.map((t) => ({ ...t, edit: t.edit.map(keyMenuBba) })),
  },
  {
    key: 'new_econtrolling',
    label: 'E-Anggaran',
    peranUtama: ['ADMIN', 'PROGRAM', 'KEUANGAN', 'RENBANG'],
    menus: MENU_KINERJA.map((m) => ({
      key: keyMenuKinerja(m),
      label: ATURAN_KINERJA.aturan.label[m],
      bacaSaja: (ATURAN_KINERJA.aturan.bacaSaja ?? []).includes(m),
      editHanyaPeran: ATURAN_KINERJA.aturan.editHanyaPeran?.[m],
    })),
    tugas: TUGAS_KINERJA.map((t) => ({ ...t, edit: t.edit.map(keyMenuKinerja) })),
  },
  {
    key: 'rencana_aksi',
    label: 'Renaksi & Kinerja',
    peranUtama: ['ADMIN', 'PROGRAM', 'RENBANG'],
    menus: MENU_RENAKSI.map((m) => ({
      key: keyMenuRenaksi(m),
      label: ATURAN_RENAKSI.aturan.label[m],
      bacaSaja: (ATURAN_RENAKSI.aturan.bacaSaja ?? []).includes(m),
      editHanyaPeran: ATURAN_RENAKSI.aturan.editHanyaPeran?.[m],
    })),
    tugas: TUGAS_RENAKSI.map((t) => ({ ...t, edit: t.edit.map(keyMenuRenaksi) })),
  },
  {
    key: 'usulan_aset',
    label: 'Usulan Kebutuhan',
    peranUtama: ['ADMIN', 'ADMIN_KASUBAG', 'ADMIN_KABAG', 'PROGRAM'],
    menus: MENU_USULAN.map((m) => ({
      key: keyMenuUsulan(m),
      label: ATURAN_USULAN.aturan.label[m],
      bacaSaja: (ATURAN_USULAN.aturan.bacaSaja ?? []).includes(m),
      editHanyaPeran: ATURAN_USULAN.aturan.editHanyaPeran?.[m],
    })),
    tugas: TUGAS_USULAN.map((t) => ({ ...t, edit: t.edit.map(keyMenuUsulan) })),
  },
  {
    key: 'iki',
    label: 'IKI',
    peranUtama: ['ADMIN'],
    menus: MENU_IKI.map((m) => ({
      key: keyMenuIki(m),
      label: ATURAN_IKI.aturan.label[m],
      bacaSaja: (ATURAN_IKI.aturan.bacaSaja ?? []).includes(m),
      editHanyaPeran: ATURAN_IKI.aturan.editHanyaPeran?.[m],
    })),
    tugas: TUGAS_IKI.map((t) => ({ ...t, edit: t.edit.map(keyMenuIki) })),
  },
  {
    key: 'lkjip',
    label: 'E-LKJIP',
    peranUtama: ['ADMIN'],
    menus: MENU_LKJIP.map((m) => ({
      key: keyMenuLkjip(m),
      label: ATURAN_LKJIP.aturan.label[m],
      bacaSaja: (ATURAN_LKJIP.aturan.bacaSaja ?? []).includes(m),
      editHanyaPeran: ATURAN_LKJIP.aturan.editHanyaPeran?.[m],
    })),
    tugas: TUGAS_LKJIP.map((t) => ({ ...t, edit: t.edit.map(keyMenuLkjip) })),
  },
  {
    // Menu = kartu, baca saja (Lihat/Tutup). Tanpa tugas: tidak ada yang bisa "diubah" di sini.
    key: 'dashboard',
    label: 'Dashboard',
    peranUtama: ['ADMIN_KASUBAG', 'ADMIN_KABAG'],
    menus: KARTU_DASHBOARD.map((k) => ({
      key: keyKartuDashboard(k),
      label: ATURAN_DASHBOARD.aturan.label[k],
      bacaSaja: true,
    })),
    tugas: [],
  },
]

export const MENU_APP_KEYS = MENU_APPS.map((a) => a.key) as readonly string[]

const PETA_APP = new Map(MENU_APPS.map((a) => [a.key, a]))
const PETA_MENU = new Map(
  MENU_APPS.flatMap((a) => a.menus.map((m) => [`${a.key}\0${m.key}`, m] as const)),
)

export function aplikasiMenu(appKey: string): AplikasiMenu | null {
  return PETA_APP.get(appKey) ?? null
}

/**
 * Izin sebuah key menu menurut `TABEL` modul pemiliknya. Registry-lah satu-satunya
 * yang tahu key mana milik modul mana, jadi pemetaannya tinggal di sini — kalau
 * tidak, Admin Panel harus meng-`if` nama modul tiap kali ada modul baru, dan itu
 * persis daftar hardcoded yang mau dihapus berkas ini.
 *
 * Penyelesainya disimpan per-key, bukan diurai dari string key-nya. Menerjemahkan
 * `perjanjian_kinerja.unit_kerja` balik jadi `unit-kerja` dengan potong-dan-ganti
 * akan diam-diam salah pada hari ada nama menu yang memang bergaris bawah.
 *
 * `null` = key tidak dikenal (sisa menu yang sudah dihapus/berganti nama).
 */
type PenyelesaiIzin = (role: string, penimpa: Izin | null) => Izin
const PENYELESAI = new Map<string, PenyelesaiIzin>([
  ...MENU_BLUD.map((m) => [keyMenuBlud(m), (role: string, p: Izin | null) => izinMenuBlud(role, m, p)] as const),
  ...MENU_PK.map((m) => [keyMenuPk(m), (role: string, p: Izin | null) => izinMenuPk(role, m, p)] as const),
  ...MENU_BBA.map((m) => [keyMenuBba(m), (role: string, p: Izin | null) => izinMenuBba(role, m, p)] as const),
  ...MENU_KINERJA.map((m) => [keyMenuKinerja(m), (role: string, p: Izin | null) => ATURAN_KINERJA.izinMenu(role, m, p)] as const),
  ...MENU_RENAKSI.map((m) => [keyMenuRenaksi(m), (role: string, p: Izin | null) => ATURAN_RENAKSI.izinMenu(role, m, p)] as const),
  ...MENU_USULAN.map((m) => [keyMenuUsulan(m), (role: string, p: Izin | null) => ATURAN_USULAN.izinMenu(role, m, p)] as const),
  ...MENU_IKI.map((m) => [keyMenuIki(m), (role: string, p: Izin | null) => ATURAN_IKI.izinMenu(role, m, p)] as const),
  ...MENU_LKJIP.map((m) => [keyMenuLkjip(m), (role: string, p: Izin | null) => ATURAN_LKJIP.izinMenu(role, m, p)] as const),
  ...KARTU_DASHBOARD.map((k) => [keyKartuDashboard(k), (role: string, p: Izin | null) => ATURAN_DASHBOARD.izinMenu(role, k, p)] as const),
])

export function izinMenuRegistry(
  appKey: string, menuKey: string, role: string, penimpa: Izin | null = null,
): Izin | null {
  if (!PETA_MENU.has(`${appKey}\0${menuKey}`)) return null
  return PENYELESAI.get(menuKey)?.(role, penimpa) ?? null
}

/** `null` = key tidak dikenal registry — sisa menu yang sudah dihapus/berganti nama (§5). */
export function infoMenu(appKey: string, menuKey: string): InfoMenu | null {
  return PETA_MENU.get(`${appKey}\0${menuKey}`) ?? null
}

export function semuaKeyMenu(appKey: string): readonly string[] {
  return aplikasiMenu(appKey)?.menus.map((m) => m.key) ?? []
}
