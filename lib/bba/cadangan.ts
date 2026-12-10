// lib/bba/cadangan.ts — bukti cadangan Buku Aset (docs/konsep/bba/CONCEPT-bba-buku-aset.md §24.2), MURNI.
// Menimpa lewat impor dan menghapus permanen hanya diterima server bila orangnya sudah mengunduh cadangan
// dari isi buku yang SEKARANG. Buktinya sidik isi buku saat diunduh, disimpan server per orang — bukan
// tanda dari layar, jadi tombol yang dimatikan hanya cerminnya (L82).

export type NilaiBukti = 'ADA' | 'TIDAK_ADA' | 'BASI'

/** `tersimpan` = sidik saat cadangan terakhir diunduh orang itu; `kini` = sidik isi buku di bawah kunci. */
export function nilaiBukti(tersimpan: string | null | undefined, kini: string): NilaiBukti {
  if (!tersimpan) return 'TIDAK_ADA'
  return tersimpan === kini ? 'ADA' : 'BASI'
}

export const PESAN_BUKTI: Record<Exclude<NilaiBukti, 'ADA'>, string> = {
  TIDAK_ADA: 'Unduh cadangan Excel dulu. Langkah ini mengubah atau menghapus catatan yang sudah ada.',
  BASI: 'Isi Buku Aset berubah sejak cadangan diunduh. Unduh cadangan lagi, lalu ulangi.',
}

export const KODE_BUKTI: Record<Exclude<NilaiBukti, 'ADA'>, string> = { TIDAK_ADA: 'CADANGAN_WAJIB', BASI: 'CADANGAN_BASI' }

export const kunciBukti = (userId: number) => `bba_cadangan_bukti:${userId}`

export const NAMA_BERKAS_CADANGAN = (tanggal: string, jam: string) => `Cadangan-Buku-Aset-${tanggal}-${jam}.xlsx`
