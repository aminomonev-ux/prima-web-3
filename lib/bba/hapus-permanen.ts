// lib/bba/hapus-permanen.ts — hapus permanen register Buku Aset (docs/konsep/bba/CONCEPT-bba-buku-aset.md §24.3), MURNI:
// dipakai server (pagar) DAN halaman Pengaturan — tombol mati di layar hanya cerminnya (L82).
// Pengecualian ketiga §10 butir 4: barisnya dibuang beserta riwayatnya. Khusus Admin.
import { namaTampil, lahirDiPrima, type AsetRingan } from './aset'
import { GOLONGAN, type Golongan } from './kib'
import type { RujukanAset } from './koreksi'

export const ALASAN_HAPUS_MIN = 10
/** Centang per baris; di atas ini pakai "semua yang cocok saringan" (saringannya yang dikirim, bukan id). */
export const MAKS_ID_HAPUS = 5000

export interface SaringanHapus {
  golongan?: Golongan
  tahun?: number
  status?: 'AKTIF' | 'DIHAPUS'
  /** BERKAS = lahir dari Impor KIB · PENERIMAAN = lahir dari barang diterima (Tempatkan). */
  asal?: 'BERKAS' | 'PENERIMAAN'
  /** Catatan riwayat impor yang melahirkannya ("Impor KIB — nama berkas"). */
  berkas?: string
  q?: string
}

export const adaSaringan = (f: SaringanHapus) => Object.values(f).some(v => v !== undefined && v !== '')

export type AsetHapus = Pick<AsetRingan, 'id' | 'golongan' | 'nama' | 'nama_resmi' | 'register' | 'status' | 'penerimaan_id' | 'harga'>

export interface RingkasHapus {
  jumlah: number
  nilai: number
  perGolongan: { golongan: Golongan; jumlah: number; nilai: number }[]
  /** Lahir dari barang diterima — unitnya kembali ke antrean "diterima, belum dicatat". */
  dariPenerimaan: number
  /** Sudah dihapus dengan SK — nomor dan tanggal SK-nya ikut hilang. */
  dihapusSk: number
  /** Masih jadi aset sasaran rencana atau gedung sebuah ruangan. */
  dirujuk: { id: number; label: string; sasaran: string[]; gedung: string[] }[]
}

export function ringkasHapus(rows: readonly AsetHapus[], rujukan: ReadonlyMap<number, RujukanAset> = new Map()): RingkasHapus {
  const per = new Map<Golongan, { jumlah: number; nilai: number }>()
  const r: RingkasHapus = { jumlah: rows.length, nilai: 0, perGolongan: [], dariPenerimaan: 0, dihapusSk: 0, dirujuk: [] }
  for (const a of rows) {
    const g = per.get(a.golongan) ?? { jumlah: 0, nilai: 0 }
    g.jumlah++; g.nilai += a.harga
    per.set(a.golongan, g)
    r.nilai += a.harga
    if (lahirDiPrima(a)) r.dariPenerimaan++
    if (a.status === 'DIHAPUS') r.dihapusSk++
    const ruj = rujukan.get(a.id)
    if (ruj && (ruj.sasaran.length || ruj.gedung.length)) {
      r.dirujuk.push({ id: a.id, label: `${namaTampil(a)}${a.register ? ` reg. ${a.register}` : ''}`, sasaran: ruj.sasaran, gedung: ruj.gedung })
    }
  }
  r.perGolongan = GOLONGAN.filter(g => per.has(g)).map(g => ({ golongan: g, ...per.get(g)! }))
  return r
}

export interface PermintaanHapus { alasan: string; jumlah_diketik: number; lepas_tautan: boolean }

/** Urutannya urutan yang dibetulkan orang: ada sasarannya → alasannya → jumlah yang diketik → tautan yang tersisa. */
export function alasanTolakHapus(r: RingkasHapus, p: PermintaanHapus): { kode: string; pesan: string } | null {
  if (r.jumlah === 0) return { kode: 'KOSONG', pesan: 'Tidak ada register yang cocok untuk dihapus.' }
  if (p.alasan.trim().length < ALASAN_HAPUS_MIN) return { kode: 'ALASAN', pesan: `Tulis alasannya, paling sedikit ${ALASAN_HAPUS_MIN} huruf.` }
  if (p.jumlah_diketik !== r.jumlah) {
    return { kode: 'JUMLAH_BEDA', pesan: `Yang akan dihapus ${r.jumlah.toLocaleString('id-ID')} register, yang diketik ${p.jumlah_diketik.toLocaleString('id-ID')}. Periksa lagi pratinjaunya.` }
  }
  if (r.dirujuk.length && !p.lepas_tautan) {
    return { kode: 'MASIH_DIRUJUK', pesan: `${r.dirujuk.length} register masih dipakai rencana atau ruangan. Centang "Lepas tautan lalu hapus", atau keluarkan dari pilihan.` }
  }
  return null
}

/** Akibat yang disebut di pratinjau, sebelum tombol Hapus bisa ditekan. */
export function akibatHapus(r: RingkasHapus): string[] {
  const n = (x: number) => x.toLocaleString('id-ID')
  const baris = [`${n(r.jumlah)} register dibuang dari basis data beserta riwayatnya. Tidak bisa dibatalkan dari PRIMA.`]
  if (r.dariPenerimaan) baris.push(`${n(r.dariPenerimaan)} lahir dari barang diterima. Unitnya kembali ke antrean "diterima, belum dicatat".`)
  if (r.dihapusSk) baris.push(`${n(r.dihapusSk)} sudah dihapus dengan SK. Nomor dan tanggal SK-nya ikut hilang.`)
  const sasaran = r.dirujuk.filter(d => d.sasaran.length).length, gedung = r.dirujuk.filter(d => d.gedung.length).length
  if (sasaran) baris.push(`${n(sasaran)} jadi aset sasaran rencana. Kalau dilepas, rencana itu kehilangan aset sasarannya.`)
  if (gedung) baris.push(`${n(gedung)} dipakai sebagai gedung ruangan. Kalau dilepas, ruangan itu tidak bergedung.`)
  baris.push('Register yang masih ada di berkas provinsi akan masuk lagi pada Impor KIB berikutnya.')
  return baris
}
