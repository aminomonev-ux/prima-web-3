// lib/bba/daftar-tampil.ts — daftar panjang di Master BBA (Kategori, Barang, Ruangan): saring + digambar bertahap.
// MURNI (aman-klien). Grup Modal & Master Barang bisa ratusan baris sesudah isi Master Akun — dulu digambar semua sekaligus.

/** Baris yang digambar per tahap; tombol "Tampilkan lagi" menambah sebanyak ini. */
export const PER_HALAMAN_DAFTAR = 100;

/** Kata kunci saring: tiap kata dicocokkan sendiri (urutan bebas), ≤ 6 kata — sama dengan cari rekening BLUD. */
export function kataSaring(q: string): string[] {
  return q.trim().toLocaleLowerCase('id-ID').split(/\s+/).filter(Boolean).slice(0, 6);
}

/** Semua kata ada di salah satu teks baris (kode, nama, keterangan…). Tanpa kata = cocok. */
export function cocokSemuaKata(teks: ReadonlyArray<string | null | undefined>, kata: readonly string[]): boolean {
  if (!kata.length) return true;
  const isi = teks.filter(Boolean).join(' ').toLocaleLowerCase('id-ID');
  return kata.every(w => isi.includes(w));
}

/**
 * Potong daftar yang sudah disaring ke `n` baris pertama. Baris yang sedang diubah (`idUbah`) tetap ikut walau tersaring
 * atau di luar potongan — kalau hilang, tombol Simpan-nya ikut hilang dan isian yang diketik tidak bisa disimpan.
 */
export function potongDaftar<T extends { id: number }>(cocok: readonly T[], n: number, idUbah: number | null | undefined, semua: readonly T[]): T[] {
  const awal = cocok.slice(0, n);
  if (idUbah == null || awal.some(x => x.id === idUbah)) return awal;
  const diubah = semua.find(x => x.id === idUbah);
  return diubah ? [...awal, diubah] : awal;
}
