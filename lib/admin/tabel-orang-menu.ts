// lib/admin/tabel-orang-menu.ts — aturan sel tabel orang × menu & berkas orang (Pusat Kendali W6/W7).
// MURNI & aman-klien: registry `menu-apps` hanya menyeret `peran.ts` modul (berkas daun).
//
// Pilihan yang ditawarkan sebuah sel DIHITUNG dari penyelesai izin modulnya sendiri
// (`izinMenuRegistry`), bukan ditebak: pilihan yang akan diturunkan paksa (Ubah di menu baca
// saja, Tutup di halaman depan, Ubah di menu berlantai peran) tidak ditawarkan sama sekali —
// sel yang berbunyi "Tutup" padahal orangnya tetap bisa membuka adalah kebohongan ke admin.
import { infoMenu, izinMenuRegistry, type Izin } from '@/lib/registry/menu-apps'
import { izinDariTugas, selisihBawaan, type Tugas } from '@/lib/admin/tugas-menu'

const URUTAN: readonly Izin[] = ['EDIT', 'LIHAT', 'TIDAK']

export function pilihanSah(appKey: string, menuKey: string, role: string): Izin[] {
  const info = infoMenu(appKey, menuKey)
  return URUTAN.filter((v) => {
    if (izinMenuRegistry(appKey, menuKey, role, v) !== v) return false
    if (v === 'EDIT' && info?.editHanyaPeran && !info.editHanyaPeran.includes(role)) return false
    return true
  })
}

/** Klik sel = pilihan sah berikutnya (Ubah → Lihat → Tutup → Ubah). */
export function izinBerikutnya(sekarang: Izin, sah: readonly Izin[]): Izin {
  if (sah.length === 0) return sekarang
  const i = sah.indexOf(sekarang)
  return sah[(i + 1) % sah.length]
}

/**
 * Isi sel sesudah tugas dipasang. Nilai yang tidak sah untuk peran itu jatuh ke bawaan —
 * tugas "Penyusun PK" pada KABAG tidak boleh menjanjikan Ubah yang ditolak route.
 */
export function pasangTugas(
  appKey: string, role: string, tugas: Tugas, menus: readonly { key: string }[], bawaan: Record<string, Izin>,
): Record<string, Izin> {
  const maksud = izinDariTugas(tugas, menus, bawaan)
  const hasil: Record<string, Izin> = {}
  for (const { key } of menus) {
    const v = maksud[key]
    hasil[key] = pilihanSah(appKey, key, role).includes(v) ? v : bawaan[key] ?? 'LIHAT'
  }
  return hasil
}

/** Peta yang DIKIRIM ke server: perkecualian utuh orang itu = selisih terhadap bawaan perannya. */
export function khususUntukDisimpan(efektif: Record<string, Izin>, bawaan: Record<string, Izin>): Record<string, Izin> {
  return selisihBawaan(efektif, bawaan)
}

/** Sidik pendek untuk membandingkan draf dengan tersimpan (urut kunci). */
export function sidikPeta(peta: Record<string, Izin>): string {
  const k = Object.keys(peta).sort()
  return k.length ? k.map((x) => `${x}=${peta[x]}`).join(',') : '-'
}

/**
 * Ringkasan sebaris berkas orang (W7): "Ubah: Pengadaan, Penawaran · 3 khusus".
 * Tanpa menu berizin Ubah bunyinya "Lihat saja: 5 menu" — kalimat lamanya ("Tidak ada yang bisa
 * diubah") terbaca seperti "layar ini terkunci", padahal yang dimaksud izin orangnya.
 */
export function ringkasIzin(
  menus: readonly { key: string; label: string }[], efektif: Record<string, Izin>, khusus: Record<string, Izin>,
): string {
  const ubah = menus.filter((m) => efektif[m.key] === 'EDIT').map((m) => m.label)
  const tutup = menus.filter((m) => efektif[m.key] === 'TIDAK').map((m) => m.label)
  const lihat = menus.length - ubah.length - tutup.length
  const bagian = [
    ubah.length ? `Ubah: ${ubah.join(', ')}` : lihat ? `Lihat saja: ${lihat} menu` : '',
    tutup.length ? `Tutup: ${tutup.join(', ')}` : '',
  ].filter(Boolean)
  const n = Object.keys(khusus).length
  return bagian.join(' · ') + (n ? ` · ${n} khusus` : ' · semuanya ikut peran')
}

/**
 * Baris menu yang DIJABARKAN di berkas orang. Terlipat = hanya yang diatur khusus, di layar ATAU
 * tersimpan: baris yang baru dikembalikan ke "Ikut peran" tidak boleh lenyap sebelum disimpan.
 */
export function menuDijabarkan<T extends { key: string }>(
  menus: readonly T[], draf: Record<string, Izin>, tersimpan: Record<string, Izin>, lengkap: boolean,
): T[] {
  return lengkap ? [...menus] : menus.filter((m) => m.key in draf || m.key in tersimpan)
}

/**
 * Modul tempat orangnya BERBEDA dari perannya: pintunya diberikan per orang (di layar atau tersimpan),
 * atau ada menu yang diatur khusus. Pintu yang terbuka karena peran (`bisaDicentang` false) tidak dihitung
 * walau centangnya tertinggal — itu "pemberian yang tidak menambah apa-apa", bukan perbedaan.
 */
export function modulBerbeda(
  b: { kunci: string; bisaDicentang: boolean }, grant: readonly string[], grantTersimpan: readonly string[],
  draf: Record<string, Izin> | undefined, tersimpan: Record<string, Izin> | undefined,
): boolean {
  if (b.bisaDicentang && (grant.includes(b.kunci) || grantTersimpan.includes(b.kunci))) return true
  return Object.keys(draf ?? {}).length > 0 || Object.keys(tersimpan ?? {}).length > 0
}
