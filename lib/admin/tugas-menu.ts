// lib/admin/tugas-menu.ts — "tugas": paket izin menu yang disusun modulnya sendiri (Pusat Kendali W8).
// Konsep: docs/konsep/sistem/CONCEPT-pusat-kendali.md §2.4 W6–W9.
//
// MURNI & aman-klien. Dipakai berkas orang di Pusat Akses (W7) DAN tabel orang × menu (W6) —
// satu aturan, supaya "Pasang tugas" di dua layar tidak pernah menghasilkan isian berbeda.

export type Izin = 'EDIT' | 'LIHAT' | 'TIDAK'

/** `edit` = kunci menu registry (`buku_besar_aset.aset`), bukan nama menu modul. */
export interface Tugas { nama: string; keterangan: string; edit: readonly string[] }

/**
 * Izin yang DIMAKSUD sebuah tugas: menu di `edit` → EDIT, menu lain → LIHAT.
 * Menu yang bawaan perannya TIDAK tetap TIDAK: memasang tugas tidak boleh membuka menu
 * yang sengaja tertutup (Master Pejabat PK berisi data pribadi).
 */
export function izinDariTugas(
  tugas: Tugas, menus: readonly { key: string }[], bawaan: Record<string, Izin>,
): Record<string, Izin> {
  const ubah = new Set(tugas.edit)
  const hasil: Record<string, Izin> = {}
  for (const { key } of menus) hasil[key] = ubah.has(key) ? 'EDIT' : bawaan[key] === 'TIDAK' ? 'TIDAK' : 'LIHAT'
  return hasil
}

/**
 * Yang DISIMPAN hanya selisih terhadap bawaan peran — sama dengan bawaan = tidak ada baris,
 * jadi ikut berubah kalau aturan perannya kelak diubah (pola `menu_user_access`).
 */
export function selisihBawaan(target: Record<string, Izin>, bawaan: Record<string, Izin>): Record<string, Izin> {
  const hasil: Record<string, Izin> = {}
  for (const [k, v] of Object.entries(target)) if (bawaan[k] !== v) hasil[k] = v
  return hasil
}

/**
 * Tugas yang PERSIS menggambarkan izin efektif seseorang — untuk menulis "sesuai tugas X"
 * di layar. `null` = campuran, tidak ada yang persis.
 */
export function tugasYangCocok(
  efektif: Record<string, Izin>, daftar: readonly Tugas[], menus: readonly { key: string }[], bawaan: Record<string, Izin>,
): string | null {
  for (const t of daftar) {
    const harap = izinDariTugas(t, menus, bawaan)
    if (menus.every(({ key }) => (efektif[key] ?? 'LIHAT') === harap[key])) return t.nama
  }
  return null
}

export const LABEL_IZIN: Record<Izin, string> = { EDIT: 'Ubah', LIHAT: 'Lihat', TIDAK: 'Tutup' }
