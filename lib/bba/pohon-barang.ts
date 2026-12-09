// lib/bba/pohon-barang.ts — susunan pohon tab Master Barang (docs/konsep/bba/CONCEPT-bba-master-pohon.md §4), MURNI.
// Jenis belanja › Golongan KIB › Sub kelompok › Rekening › Barang. Tidak ada yang disimpan untuk pohon ini: ia
// diturunkan dari teks yang dipegang tiap barang (jenis belanja, rekening, kelompok KIB) dan Master kelompok.
import type { KelompokKibItem } from './kategori'
import { jalurKelompok } from './kelompok'

export interface BahanPohon {
  id: number
  nama: string
  kategori: string | null
  jenis_kategori: string | null
  kode_rekening: string | null
  kelompok_kib: string | null
  jumlah_item: number
  jumlah_pendataan: number
  jumlah_aset: number
  jumlah_penawaran?: number
}

/** Dipakai rencana, register Buku Aset, pendataan lama, atau surat penawaran. */
export const barangTerpakai = (b: BahanPohon) => b.jumlah_item + b.jumlah_pendataan + b.jumlah_aset + (b.jumlah_penawaran ?? 0) > 0

export const TANPA_REKENING = 'Belum berekening'

export type BarisPohon<T extends BahanPohon> =
  | { jenis: 'kepala'; kunci: string; tingkat: 0 | 1 | 2; teks: string; huruf: string | null; jumlah: number }
  | { jenis: 'rekening'; kunci: string; kode: string | null; nama: string; jumlah: number }
  | { jenis: 'barang'; kunci: string; barang: T }

interface Letak { jenisBelanja: string; golongan: string | null; huruf: string | null; sub: string | null; rekening: string | null; kode: string | null; urut: (string | number)[] }

function letakBarang(b: BahanPohon, urutInduk: ReadonlyMap<string, number>, daftar: readonly KelompokKibItem[]): Letak {
  const rekening = b.jenis_kategori?.trim() || null
  const kode = b.kode_rekening?.trim() || null
  const jenisBelanja = b.kategori?.trim() || (rekening || kode ? 'Jenis belanja belum diisi' : TANPA_REKENING)
  const j = jalurKelompok(daftar, b.kelompok_kib)
  const golongan = j ? j.kelompok.nama : b.kelompok_kib?.trim() || null
  const sub = j?.sub?.nama ?? null
  return {
    jenisBelanja, golongan, huruf: j?.golongan ?? null, sub, rekening, kode,
    urut: [
      jenisBelanja === TANPA_REKENING ? 9999 : urutInduk.get(jenisBelanja.toLowerCase()) ?? 9000, jenisBelanja.toLowerCase(),
      golongan ? j?.kelompok.urutan ?? 9000 : 9999, (golongan ?? '').toLowerCase(),
      sub ? j?.sub?.urutan ?? 9000 : -1, (sub ?? '').toLowerCase(),
      kode ?? '￿', (rekening ?? '').toLowerCase(), b.nama.toLowerCase(),
    ],
  }
}

const banding = (a: (string | number)[], b: (string | number)[]) => {
  for (let i = 0; i < a.length; i++) {
    const x = a[i], y = b[i]
    if (x === y) continue
    if (typeof x === 'number' && typeof y === 'number') return x - y
    return String(x).localeCompare(String(y), 'id', { numeric: true })
  }
  return 0
}

/**
 * Baris tampil berurutan: kepala jenis belanja, kepala golongan, kepala sub, baris rekening, lalu barangnya.
 * `induk` = jenis belanja di Master (menentukan urutan); kepala hanya muncul bila ada barang di bawahnya.
 */
export function susunPohon<T extends BahanPohon>(rows: readonly T[], induk: readonly { nama: string; urutan: number }[], daftar: readonly KelompokKibItem[]): BarisPohon<T>[] {
  const urutInduk = new Map(induk.map(i => [i.nama.toLowerCase(), i.urutan]))
  const berletak = rows.map(b => ({ b, l: letakBarang(b, urutInduk, daftar) })).sort((p, q) => banding(p.l.urut, q.l.urut))
  const hasil: BarisPohon<T>[] = []
  const hitung = (awal: number, sama: (l: Letak) => boolean) => { let n = 0; for (let i = awal; i < berletak.length && sama(berletak[i].l); i++) n++; return n }
  let lalu: Letak | null = null
  berletak.forEach(({ b, l }, i) => {
    const gantiJenis = !lalu || lalu.jenisBelanja !== l.jenisBelanja
    const gantiGol = gantiJenis || lalu!.golongan !== l.golongan
    const gantiSub = gantiGol || lalu!.sub !== l.sub
    const gantiRek = gantiSub || lalu!.rekening !== l.rekening || lalu!.kode !== l.kode
    if (gantiJenis) hasil.push({ jenis: 'kepala', kunci: `j|${l.jenisBelanja}`, tingkat: 0, teks: l.jenisBelanja, huruf: null, jumlah: hitung(i, x => x.jenisBelanja === l.jenisBelanja) })
    if (gantiGol && l.golongan) hasil.push({ jenis: 'kepala', kunci: `g|${l.jenisBelanja}|${l.golongan}`, tingkat: 1, teks: l.golongan, huruf: l.huruf, jumlah: hitung(i, x => x.jenisBelanja === l.jenisBelanja && x.golongan === l.golongan) })
    if (gantiSub && l.sub) hasil.push({ jenis: 'kepala', kunci: `s|${l.jenisBelanja}|${l.golongan}|${l.sub}`, tingkat: 2, teks: l.sub, huruf: null, jumlah: hitung(i, x => x.jenisBelanja === l.jenisBelanja && x.golongan === l.golongan && x.sub === l.sub) })
    if (gantiRek && (l.rekening || l.kode)) {
      hasil.push({ jenis: 'rekening', kunci: `r|${l.jenisBelanja}|${l.golongan}|${l.sub}|${l.kode}|${l.rekening}`, kode: l.kode, nama: l.rekening ?? '', jumlah: hitung(i, x => x.jenisBelanja === l.jenisBelanja && x.golongan === l.golongan && x.sub === l.sub && x.rekening === l.rekening && x.kode === l.kode) })
    }
    hasil.push({ jenis: 'barang', kunci: `b|${b.id}`, barang: b })
    lalu = l
  })
  return hasil
}
