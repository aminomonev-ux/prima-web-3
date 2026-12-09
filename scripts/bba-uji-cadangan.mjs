// scripts/bba-uji-cadangan.mjs — pembantu uji BBA yang MENIMPA lewat Impor KIB (CONCEPT-bba-buku-aset.md §24).
// Sejak §24 bawaan impor = Tambahkan saja, dan menimpa butuh bukti cadangan dari isi buku yang sekarang.
// `cadangkan` mencatat bukti itu seperti orang yang baru saja mengunduh cadangannya; dipanggil tepat sebelum
// tiap simpan ber-Perbarui, karena bukti gugur begitu isi buku berubah.
export const PERBARUI = { tambah: true, perbarui: true }

/** @param {number} userId */
export async function cadangkan(userId) {
  const B = await import('../lib/data/bba-bukti')
  await B.catatBukti(userId, await B.sidikBukuAset())
}

/**
 * Dipanggil di penutup uji: bukti yang dicatat `cadangkan` tidak ditinggal di basis data.
 * @param {import('mysql2/promise').Connection} k
 * @param {number} userId
 */
export async function buangBukti(k, userId) {
  await k.query('DELETE FROM app_config WHERE `key` = ?', [`bba_cadangan_bukti:${userId}`])
}
