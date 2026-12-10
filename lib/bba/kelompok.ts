// lib/bba/kelompok.ts — Golongan KIB & sub kelompok (docs/konsep/bba/CONCEPT-bba-master-pohon.md §3), MURNI.
// Kelompok KIB dua tingkat: golongan resmi (TANAH … KDP) dan sub kelompok bebas di bawahnya (ALKES & ALDOK,
// KENDARAAN, …). Yang tersimpan di rekening, barang, rencana, dan surat penawaran tetap SATU teks `kelompok_kib`
// = nama yang paling rinci; golongan dan sub-nya diturunkan dari Master lewat berkas ini.
import { GOLONGAN, type Golongan } from './kib'
import type { KelompokKibItem } from './kategori'

const normKode = (kode: string | null | undefined) => (kode ?? '').trim().replace(/\s+/g, '')

/**
 * Ruas kode rekening belanja modal: `g` = kelompok (1 Tanah · 2 Peralatan & Mesin · 3 Gedung · 4 Jalan/Irigasi/Jaringan ·
 * 5 Aset Tetap Lainnya · 6 Aset Lainnya), `rr` = rincian di bawahnya ("07" = alat kedokteran & kesehatan).
 * Master Akun BLUD memakai empat bentuk: `5.2.02.07.…`, `5.2.02.99.99.07.…`, `5.2.02.99.99.9999.07.…`, dan `5.2.0.2.9.9.07.…`
 * — ruas berisi angka 9 sebelum rincian adalah pengisi, bukan rincian.
 */
export function ruasKodeModal(kodeRekening?: string | null): { g: number; rr: string | null } | null {
  const s = normKode(kodeRekening).split('.')
  if (s[0] !== '5' || !/^0?2$/.test(s[1] ?? '')) return null
  let i = 3
  let g = s[2] ?? ''
  if (s[2] === '0' && /^[1-9]$/.test(s[3] ?? '')) { g = s[3]; i = 4 }
  if (!/^0?[1-6]$/.test(g)) return null
  if (/^9+$/.test(s[i] ?? '') && /^9+$/.test(s[i + 1] ?? '') && s[i + 2] !== undefined) {
    i += 2
    // Bentuk keempat Master Akun kantor: `5.2.02.99.99.9999.07…` — sub rincian pengisi juga dilompati.
    if (/^9{3,}$/.test(s[i] ?? '') && s[i + 1] !== undefined) i += 1
  }
  const rr = /^\d{1,2}$/.test(s[i] ?? '') ? s[i].padStart(2, '0') : null
  return { g: Number(g), rr }
}

/** Ruas kode barang provinsi (`1.3.2.07.01…`) — bersusun sama dengan kode belanja modalnya. */
export function ruasKodeAset(kodeObjek?: string | null): { g: number; rr: string | null } | null {
  const s = normKode(kodeObjek).split('.')
  if (s[0] !== '1' || s[1] !== '3' || !/^[1-6]$/.test(s[2] ?? '')) return null
  return { g: Number(s[2]), rr: /^\d{1,2}$/.test(s[3] ?? '') ? s[3].padStart(2, '0') : null }
}

/** Aturan ruas sebuah kelompok: "2" = seluruh kelompok 2, "2.07" = rincian 07 di kelompok 2; boleh beberapa, dipisah koma. */
export function polaRuas(ruas: string | null | undefined): string[] {
  return (ruas ?? '').split(',').map(x => x.trim()).filter(Boolean)
}

/** Bentuk ruas yang sah untuk disimpan (dipakai Zod & layar). */
export const POLA_RUAS = /^[1-6](\.\d{2})?(\s*,\s*[1-6](\.\d{2})?)*$/

const ALKES = /\balkes\b|alat\s+kesehatan|kedokteran|\bmedis\b|laboratorium\s+kesehatan/i

/** Kelompok paling rinci untuk sepasang ruas: aturan "g.rr" menang atas aturan "g". */
export function kelompokDariRuas(daftar: readonly KelompokKibItem[], r: { g: number; rr: string | null } | null): KelompokKibItem | null {
  if (!r) return null
  const tepat = r.rr ? daftar.find(k => polaRuas(k.ruas).includes(`${r.g}.${r.rr}`)) : undefined
  return tepat ?? daftar.find(k => polaRuas(k.ruas).includes(String(r.g))) ?? null
}

/**
 * Tebak kelompok KIB sebuah rekening. KODE menentukan golongannya; kata kunci hanya dipakai untuk memilih
 * sub di dalam Peralatan & Mesin, atau bila kodenya bukan kode belanja modal. Dulu kata kunci didahulukan,
 * jadi rekening gedung bernama "… Rumah Sakit" ditebak alkes dan barangnya masuk golongan B saat ditempatkan.
 */
export function tebakKelompok(daftar: readonly KelompokKibItem[], kodeRekening?: string | null, uraian?: string | null): string | null {
  const r = ruasKodeModal(kodeRekening)
  const teks = uraian ?? ''
  const alkes = () => daftar.find(k => /ALKES|ALDOK/i.test(k.nama))?.nama ?? null
  if (r) {
    const k = kelompokDariRuas(daftar, r)
    const tepat = !!k && !!r.rr && polaRuas(k.ruas).includes(`${r.g}.${r.rr}`)
    if (r.g === 2 && !tepat && ALKES.test(teks)) return alkes() ?? k?.nama ?? null
    return k?.nama ?? null
  }
  if (ALKES.test(teks)) return alkes()
  if (/konstruksi|\bkdp\b/i.test(teks)) return daftar.find(k => k.golongan === 'F')?.nama ?? null
  return null
}

export interface JalurKelompok {
  /** Golongan-nya (tingkat atas). */
  kelompok: KelompokKibItem
  /** Sub kelompok, kalau nama itu memang sub. */
  sub: KelompokKibItem | null
  golongan: Golongan | null
}

const sama = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

export function jalurKelompok(daftar: readonly KelompokKibItem[], nama?: string | null): JalurKelompok | null {
  if (!nama?.trim()) return null
  const k = daftar.find(x => sama(x.nama, nama))
  if (!k) return null
  const induk = k.induk_id ? daftar.find(x => x.id === k.induk_id) ?? null : null
  const atas = induk ?? k
  return { kelompok: atas, sub: induk ? k : null, golongan: atas.golongan ?? null }
}

/** "B · PERALATAN DAN MESIN › ALKES & ALDOK". Nama di luar Master ditulis apa adanya. */
export function labelKelompok(daftar: readonly KelompokKibItem[], nama?: string | null): string {
  const j = jalurKelompok(daftar, nama)
  if (!j) return nama?.trim() ?? ''
  return `${j.golongan ? `${j.golongan} · ` : ''}${j.kelompok.nama}${j.sub ? ` › ${j.sub.nama}` : ''}`
}

/** Sub kelompok milik satu golongan, urut seperti Master. */
export function subMilik(daftar: readonly KelompokKibItem[], indukId: number): KelompokKibItem[] {
  return daftar.filter(k => k.induk_id === indukId)
}

/** Dari mana sub sebuah register dibaca: kode barang provinsi, atau kelompok barang Master. */
export type SumberSub = 'KODE' | 'BARANG'
export interface SubAset { sub: KelompokKibItem | null; sumber: SumberSub | null }

/**
 * Sub kelompok sebuah register (konsep §9.3). Golongan dari register, BUKAN dari ruas — 1.3.6 = KDP, 5.2.06 = tak berwujud.
 * Kode barang provinsi menentukan lebih dulu: kalau kodenya bertingkat sampai rincian, hasilnya dipakai apa adanya — rincian
 * yang tidak punya sub masuk "Lainnya", barang Master tidak menimpanya. Barang hanya untuk register yang kodenya tidak sampai rincian.
 */
export function subAset(
  daftar: readonly KelompokKibItem[],
  a: { golongan: Golongan; kode_objek: string | null; barang_kelompok?: string | null },
): SubAset {
  const induk = daftar.find(k => !k.induk_id && k.golongan === a.golongan)
  if (!induk) return { sub: null, sumber: null }
  const anak = subMilik(daftar, induk.id)
  if (anak.length === 0) return { sub: null, sumber: null }
  const r = ruasKodeAset(a.kode_objek)
  if (r && r.rr && r.g === GOLONGAN.indexOf(a.golongan) + 1) {
    return { sub: anak.find(x => polaRuas(x.ruas).includes(`${r.g}.${r.rr}`)) ?? null, sumber: 'KODE' }
  }
  const nama = a.barang_kelompok?.trim()
  const dariBarang = nama ? anak.find(x => sama(x.nama, nama)) : undefined
  return dariBarang ? { sub: dariBarang, sumber: 'BARANG' } : { sub: null, sumber: null }
}

export const golonganAtas = (daftar: readonly KelompokKibItem[]) => daftar.filter(k => !k.induk_id)

/** Kenapa susunan kelompok ini ditolak — `null` = boleh. Dipakai server (pagar) dan form Master. */
export function alasanTolakKelompok(
  daftar: readonly KelompokKibItem[],
  k: { id?: number; nama: string; induk_id: number | null; ruas: string | null },
): string | null {
  if (!k.nama.trim()) return 'Nama kelompok wajib diisi.'
  if (daftar.some(x => x.id !== k.id && sama(x.nama, k.nama))) return `Kelompok "${k.nama.trim()}" sudah ada.`
  if (k.ruas?.trim() && !POLA_RUAS.test(k.ruas.trim())) return 'Ruas kode ditulis seperti 2.07 (kelompok.rincian) atau 2; beberapa dipisah koma.'
  if (k.induk_id) {
    const induk = daftar.find(x => x.id === k.induk_id)
    if (!induk) return 'Golongan induknya tidak ditemukan.'
    if (induk.induk_id) return 'Sub kelompok hanya satu tingkat di bawah golongan.'
    if (k.id && k.id === k.induk_id) return 'Kelompok tidak bisa jadi sub dirinya sendiri.'
    if (k.id && daftar.some(x => x.induk_id === k.id)) return 'Kelompok ini masih punya sub — pindahkan atau hapus sub-nya dulu.'
  }
  const dipakai = new Map(daftar.filter(x => x.id !== k.id).flatMap(x => polaRuas(x.ruas).map(p => [p, x.nama] as const)))
  const bentrok = polaRuas(k.ruas).find(p => dipakai.has(p))
  if (bentrok) return `Ruas ${bentrok} sudah dipakai "${dipakai.get(bentrok)}".`
  return null
}
