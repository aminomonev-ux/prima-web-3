// lib/akses/wewenang-khusus.ts — W1: wewenang yang melekat pada PERAN, di luar izin menu
// (docs/konsep/sistem/CONCEPT-pusat-kendali.md §2.4). Tampil di berkas orang & tab Peran,
// dan jadi bahan aturan pemantau A4.
//
// Daftar peran DIIMPOR dari konstanta asalnya, tidak disalin: mengubah konstanta = daftar ini
// ikut. Konstanta peran baru yang belum terdaftar membuat `test-pusat-kendali-tahap6b` merah.
// Server saja — `PERAN_TEMBUS_SAKELAR` tinggal di guard.ts yang menyeret mysql2.
import { PERAN_PEMBATAL_FINAL } from '@/lib/constants'
import { BLUD_HAPUS_VERSI_ROLES, BLUD_IMPOR_DPA_ROLES, BLUD_CADANGAN_ROLES } from '@/lib/blud/schemas'
import { BLUD_BUKA_PERIODE_ROLES } from '@/lib/blud/realisasi-schemas'
import { MASTER_HAPUS_ROLES } from '@/lib/data/kinerja-schemas'
import { PERAN_PENGATURAN_KINERJA } from '@/lib/kinerja/peran'
import { PERAN_ADMIN_RENAKSI } from '@/lib/renaksi/peran'
import { LANTAI_EDIT, LABEL_MENU_PK } from '@/lib/pk/peran'
import { PERAN_TEMBUS_SAKELAR } from '@/lib/security/guard'
import {
  APP_BBA, APP_BLUD, APP_IKI, APP_KINERJA, APP_PK, APP_RENAKSI,
} from '@/lib/data/menu-access'
import { labelModul } from '@/lib/admin/permintaan-baris'

export interface WewenangKhusus {
  kunci: string
  /** `null` = berlaku di semua modul. */
  app: string | null
  aksi: string
  peran: readonly string[]
  /** Nama konstanta asal, untuk uji pemindai & pembaca kode. */
  asal: string
}

export const WEWENANG_KHUSUS: readonly WewenangKhusus[] = [
  { kunci: 'tembus-sakelar', app: null, aksi: 'Masuk modul yang sedang ditutup atau dijadikan hanya baca lewat Sakelar', peran: PERAN_TEMBUS_SAKELAR, asal: 'PERAN_TEMBUS_SAKELAR' },
  { kunci: 'blud-hapus-versi', app: APP_BLUD, aksi: 'Hapus versi DPA / Pergeseran', peran: BLUD_HAPUS_VERSI_ROLES, asal: 'BLUD_HAPUS_VERSI_ROLES' },
  { kunci: 'blud-buka-periode', app: APP_BLUD, aksi: 'Buka kembali periode yang sudah ditutup', peran: BLUD_BUKA_PERIODE_ROLES, asal: 'BLUD_BUKA_PERIODE_ROLES' },
  { kunci: 'blud-impor-dpa', app: APP_BLUD, aksi: 'Impor DPA dari Excel', peran: BLUD_IMPOR_DPA_ROLES, asal: 'BLUD_IMPOR_DPA_ROLES' },
  { kunci: 'blud-cadangan', app: APP_BLUD, aksi: 'Jalankan cadangan JSON ke Drive', peran: BLUD_CADANGAN_ROLES, asal: 'BLUD_CADANGAN_ROLES' },
  { kunci: 'pk-pejabat', app: APP_PK, aksi: `Ubah ${LABEL_MENU_PK.pejabat}`, peran: LANTAI_EDIT.pejabat ?? [], asal: 'LANTAI_EDIT' },
  { kunci: 'pk-unit', app: APP_PK, aksi: `Ubah ${LABEL_MENU_PK['unit-kerja']}`, peran: LANTAI_EDIT['unit-kerja'] ?? [], asal: 'LANTAI_EDIT' },
  { kunci: 'kinerja-pengaturan', app: APP_KINERJA, aksi: 'Ubah Pengaturan (Reset dan hapus versi)', peran: PERAN_PENGATURAN_KINERJA, asal: 'PERAN_PENGATURAN_KINERJA' },
  { kunci: 'kinerja-hapus-master', app: APP_KINERJA, aksi: 'Hapus entri Master Rekening', peran: MASTER_HAPUS_ROLES, asal: 'MASTER_HAPUS_ROLES' },
  { kunci: 'renaksi-pengaturan', app: APP_RENAKSI, aksi: 'Ubah Pengaturan (Kunci Periode dan Duplikasi Tahun)', peran: PERAN_ADMIN_RENAKSI, asal: 'PERAN_ADMIN_RENAKSI' },
  { kunci: 'renaksi-reset', app: APP_RENAKSI, aksi: 'Reset Realisasi indikator', peran: PERAN_ADMIN_RENAKSI, asal: 'PERAN_ADMIN_RENAKSI' },
  { kunci: 'renaksi-rab-buka', app: APP_RENAKSI, aksi: 'Buka kembali dokumen RAB yang sudah final', peran: PERAN_PEMBATAL_FINAL, asal: 'PERAN_PEMBATAL_FINAL' },
  { kunci: 'iki-final', app: APP_IKI, aksi: 'Buka FINAL dan hapus dokumen FINAL', peran: PERAN_PEMBATAL_FINAL, asal: 'PERAN_PEMBATAL_FINAL' },
  { kunci: 'bba-batal', app: APP_BBA, aksi: 'Batalkan penghapusan aset, hapus penerimaan final, hapus berantai, hapus permanen data Buku Aset, kirim ke Drive sekarang', peran: PERAN_PEMBATAL_FINAL, asal: 'PERAN_PEMBATAL_FINAL' },
]

export interface WewenangTampil {
  kunci: string
  aksi: string
  /** Nama modul, atau "Semua modul". */
  modul: string
  peran: string[]
  /** Untuk berkas orang: modulnya terbuka bagi orang ini (atau berlaku di semua modul). */
  berlaku: boolean
}

function tampil(w: WewenangKhusus, berlaku: boolean): WewenangTampil {
  return {
    kunci: w.kunci, aksi: w.aksi, peran: [...w.peran], berlaku,
    modul: w.app ? labelModul(w.app) : 'Semua modul',
  }
}

export function wewenangModul(appKey: string): WewenangTampil[] {
  return WEWENANG_KHUSUS.filter((w) => w.app === appKey).map((w) => tampil(w, true))
}

/** `terbuka` = kunci modul yang pintunya terbuka bagi orang itu; tanpa itu semuanya dianggap berlaku. */
export function wewenangPeran(role: string, terbuka?: ReadonlySet<string>): WewenangTampil[] {
  return WEWENANG_KHUSUS
    .filter((w) => w.peran.includes(role))
    .map((w) => tampil(w, w.app === null || !terbuka || terbuka.has(w.app)))
}
