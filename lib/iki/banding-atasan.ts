// lib/iki/banding-atasan.ts — kartu RHK dokumen IKI bawahan dibandingkan dengan dokumen atasan.
// MURNI, aman-klien. Konsep: docs/konsep/iki/CONCEPT-iki-banding-atasan.md (butir 20).
//
// Pasangan utama TEKS (RHK + indikator) — id RHK atasan berganti tiap atasan menyimpan replace-all.
// `atasan_rhk_id` hanya petunjuk bila masih menunjuk baris atasan yang ada. Hanya pasangan tunggal:
// baris kembar/ambigu tidak dinilai (disebut "tidak bisa dipasangkan"). Kolom Uraian & Target Aksi
// milik bawahan tidak pernah disentuh.

import { rapikanIndikator } from '@/lib/shared/nama-resmi'
import { kunciNamaRenaksi } from '@/lib/kinerja/asal-renaksi'

export interface KartuAtasan {
  atasan_rhk_id?: number | null
  rhk: string
  indikator: string
  aspek_b?: string | null
  target_tahunan?: string | null
  target_tw?: readonly (string | null | undefined)[] | null
}

export interface KartuBawahan extends KartuAtasan {
  rhk_intervensi?: string | null
}

export interface KartuBawahanLengkap extends KartuBawahan {
  triwulan: { target_tw: string }[]
}

export interface PerubahanKartuAtasan {
  index: number
  ke: KartuAtasan
  /** [label, isi kartu bawahan, isi kartu atasan] */
  kolom: [string, string, string][]
}

export interface KartuBaruDariAtasan {
  kunci: string
  ke: KartuAtasan
  /** RHK atasan yang cocok dengan grup (rhk_intervensi) bawahan yang sudah ada. */
  grup: string
}

export interface HasilBandingAtasan {
  berubah: PerubahanKartuAtasan[]
  /** Kartu bawahan yang RHK-nya tidak ada lagi di atasan. Hanya diberitahukan. */
  hilang: number[]
  /** RHK atasan yang belum ada di bawahan, hanya yang cocok dengan grup bawahan yang ada. */
  baruDiAtasan: KartuBaruDariAtasan[]
  /** Kartu kembar/ambigu yang tidak bisa dipasangkan. */
  takBerpasangan: number
}

const TW = ['I', 'II', 'III', 'IV']
const rapat = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ').trim()
const kunciRhk = (s: string | null | undefined) => kunciNamaRenaksi(rapat(s))
const kunciInd = (s: string | null | undefined) => rapikanIndikator(rapat(s)).toLowerCase()
const kunciTeks = (k: Pick<KartuAtasan, 'rhk' | 'indikator'>) =>
  `${kunciRhk(k.rhk)}\u0001${kunciInd(k.indikator)}`

function twKartu(k: KartuAtasan | KartuBawahanLengkap): readonly (string | null | undefined)[] {
  const tri = (k as KartuBawahanLengkap).triwulan
  if (Array.isArray(tri) && tri.length) return tri.map(t => t.target_tw)
  return k.target_tw ?? []
}

function kolomBeda(lama: KartuAtasan, baru: KartuAtasan): [string, string, string][] {
  const twLama = twKartu(lama as KartuBawahanLengkap)
  const twBaru = twKartu(baru as KartuBawahanLengkap)
  const out: [string, string, string][] = []
  if (kunciRhk(lama.rhk) !== kunciRhk(baru.rhk)) out.push(['RHK', lama.rhk, baru.rhk])
  if (kunciInd(lama.indikator) !== kunciInd(baru.indikator)) {
    out.push(['Indikator', lama.indikator, baru.indikator])
  }
  if (rapat(lama.aspek_b) !== rapat(baru.aspek_b)) out.push(['Cara hitung', lama.aspek_b ?? '', baru.aspek_b ?? ''])
  if (rapat(lama.target_tahunan) !== rapat(baru.target_tahunan)) {
    out.push(['Target tahunan', lama.target_tahunan ?? '', baru.target_tahunan ?? ''])
  }
  for (let i = 0; i < 4; i++) {
    const a = twLama[i] ?? ''
    const b = twBaru[i] ?? ''
    if (rapat(a) !== rapat(b)) out.push([`Target TW ${TW[i]}`, a, b])
  }
  return out
}

export function bandingAtasan(
  bawahan: readonly KartuBawahan[],
  atasan: readonly KartuAtasan[],
): HasilBandingAtasan {
  const bPerKunci = new Map<string, number[]>()
  const aPerKunci = new Map<string, number[]>()
  bawahan.forEach((b, i) => {
    const k = kunciTeks(b)
    bPerKunci.set(k, [...(bPerKunci.get(k) ?? []), i])
  })
  atasan.forEach((a, i) => {
    const k = kunciTeks(a)
    aPerKunci.set(k, [...(aPerKunci.get(k) ?? []), i])
  })

  const pasangan = new Map<number, number>() // idx bawahan → idx atasan
  const terpakaiAtasan = new Set<number>()

  // Tahap 1: kunci teks tunggal di kedua sisi.
  for (const [k, bIdx] of bPerKunci) {
    const aIdx = aPerKunci.get(k)
    if (bIdx.length === 1 && aIdx?.length === 1) {
      pasangan.set(bIdx[0], aIdx[0])
      terpakaiAtasan.add(aIdx[0])
    }
  }

  // Tahap 2: petunjuk `atasan_rhk_id` bila masih menunjuk baris atasan yang ada dan belum terpakai.
  bawahan.forEach((b, i) => {
    if (pasangan.has(i) || b.atasan_rhk_id == null) return
    const calon = atasan.findIndex((a, j) => !terpakaiAtasan.has(j) && a.atasan_rhk_id === b.atasan_rhk_id)
    if (calon < 0) return
    // Hanya bila tidak ada bawahan lain yang juga menunjuk id atasan yang sama.
    const peminat = bawahan.filter(x => x.atasan_rhk_id === b.atasan_rhk_id).length
    if (peminat !== 1) return
    pasangan.set(i, calon)
    terpakaiAtasan.add(calon)
  })

  const berubah: PerubahanKartuAtasan[] = []
  for (const [i, j] of [...pasangan.entries()].sort((a, b) => a[0] - b[0])) {
    const kolom = kolomBeda(bawahan[i], atasan[j])
    if (kolom.length) berubah.push({ index: i, ke: atasan[j], kolom })
  }

  const kunciAtasanAda = new Set(atasan.map(kunciTeks))
  const hilang: number[] = []
  let takBerpasangan = 0
  bawahan.forEach((b, i) => {
    if (pasangan.has(i)) return
    const k = kunciTeks(b)
    const bentrok = (bPerKunci.get(k)?.length ?? 0) > 1 || (aPerKunci.get(k)?.length ?? 0) > 1
    if (kunciAtasanAda.has(k) || bentrok) takBerpasangan += 1
    else hilang.push(i)
  })

  const grupAda = new Set<string>()
  for (const b of bawahan) {
    const g = kunciRhk(b.rhk_intervensi)
    if (g) grupAda.add(g)
  }
  const baruDiAtasan: KartuBaruDariAtasan[] = []
  const ambiguAtasan = new Set<string>()
  atasan.forEach((a, j) => {
    if (terpakaiAtasan.has(j)) return
    const k = kunciTeks(a)
    const bentrok = (aPerKunci.get(k)?.length ?? 0) > 1 || (bPerKunci.get(k)?.length ?? 0) > 0
    if (bentrok) {
      if (!ambiguAtasan.has(k)) { ambiguAtasan.add(k); takBerpasangan += 1 }
      return
    }
    // Baris atasan yang belum ada di bawahan tapi cocok dengan RHK atasan grup yang sudah ada.
    const g = kunciRhk(a.rhk)
    if (!grupAda.has(g)) return
    baruDiAtasan.push({ kunci: `a${j}`, ke: a, grup: bRhkGrup(bawahan, g) })
  })
  baruDiAtasan.sort((x, y) => x.kunci.localeCompare(y.kunci))

  return { berubah, hilang, baruDiAtasan, takBerpasangan }
}

function bRhkGrup(bawahan: readonly KartuBawahan[], kunciGrup: string): string {
  return bawahan.find(b => kunciRhk(b.rhk_intervensi) === kunciGrup)?.rhk_intervensi ?? ''
}

export const jumlahPerubahanAtasan = (h: HasilBandingAtasan) =>
  h.berubah.length + h.hilang.length + h.baruDiAtasan.length

export const kunciAtasan = {
  samakan: (index: number) => `u${index}`,
  tambah: (kunci: string) => `b${kunci}`,
}

export function kalimatSpandukAtasan(h: HasilBandingAtasan): string | null {
  const isi = [
    h.berubah.length ? `${h.berubah.length} kartu isinya berbeda` : '',
    h.hilang.length ? `${h.hilang.length} kartu tidak ada lagi di atasan` : '',
  ].filter(Boolean)
  return isi.length ? `Dokumen atasan berubah: ${isi.join(', ')}.` : null
}

/**
 * Berhenti di form (L78): kartu terpilih disamakan dengan atasan (kolom pembanding saja; Uraian &
 * Target Aksi tetap), lalu kartu baru dari atasan ditambahkan lewat `buatBaru`.
 */
export function terapkanBandingAtasan<T extends KartuBawahanLengkap>(
  rhk: readonly T[],
  h: HasilBandingAtasan,
  pilih: ReadonlySet<string>,
  buatBaru: (b: KartuBaruDariAtasan) => T,
): T[] {
  const out = [...rhk]
  for (const b of h.berubah) {
    if (!pilih.has(kunciAtasan.samakan(b.index))) continue
    const lama = out[b.index]
    const ke = b.ke
    const triwulan = Array.isArray(ke.target_tw) && ke.target_tw.length
      ? lama.triwulan.map((t, i) => (ke.target_tw?.[i] != null ? { ...t, target_tw: String(ke.target_tw[i]) } : t))
      : lama.triwulan
    out[b.index] = {
      ...lama,
      rhk: ke.rhk,
      indikator: ke.indikator,
      ...(ke.aspek_b != null ? { aspek_b: ke.aspek_b as T['aspek_b'] } : {}),
      ...(ke.target_tahunan != null ? { target_tahunan: ke.target_tahunan } : {}),
      ...(ke.atasan_rhk_id != null ? { atasan_rhk_id: ke.atasan_rhk_id } : {}),
      triwulan,
    } as T
  }
  for (const b of h.baruDiAtasan) {
    if (pilih.has(kunciAtasan.tambah(b.kunci))) out.push(buatBaru(b))
  }
  return out
}
