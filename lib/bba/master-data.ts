// lib/bba/master-data.ts — Unduh, Impor, dan Kosongkan Master BBA (docs/konsep/bba/CONCEPT-bba-master-pohon.md §5–§6), MURNI.
// Satu bentuk berkas untuk unduhan DAN impor: satu baris = satu barang beserta rekeningnya; baris tanpa barang =
// rekening saja. Aturannya dipakai server (yang menulis) dan pratinjau di layar.
import { cariBarisKepala, adalahBarisHiasan } from '@/lib/shared/impor-tabel'
import { rapikanNamaBarang, kunciNamaBarang, PANJANG_NAMA_BARANG } from './barang'
import { deteksiKelompokKib, type KelompokKibItem } from './kategori'

export const KOLOM_MASTER = ['Jenis Belanja', 'Kode Rekening', 'Nama Rekening', 'Kelompok KIB', 'Barang', 'Satuan'] as const
export const MAKS_BARIS_MASTER = 5000

export interface BarisMaster {
  /** Nomor baris di berkas (1 = baris pertama lembar) — untuk menyebut letak masalah. */
  baris: number
  jenis_belanja: string
  kode_rekening: string
  nama_rekening: string
  /** Nama kelompok paling rinci (sub atau golongan); kosong = ditebak dari kode rekening. */
  kelompok_kib: string
  barang: string
  satuan: string
}

const rapat = (v: unknown) => String(v ?? '').replace(/\s+/g, ' ').trim()
const kunci = (v: unknown) => rapat(v).toLowerCase()

type Peran = 'jenis_belanja' | 'kode_rekening' | 'nama_rekening' | 'kelompok_kib' | 'barang' | 'satuan'
const JUDUL: [RegExp, Peran][] = [
  [/^(jenis belanja|kategori)$/, 'jenis_belanja'],
  [/^(kode rekening|kode)$/, 'kode_rekening'],
  [/^(nama rekening|rekening belanja|rekening|jenis kategori|uraian rekening)$/, 'nama_rekening'],
  [/^(kelompok kib|sub kelompok|golongan kib|kib)$/, 'kelompok_kib'],
  [/^(barang|nama barang)$/, 'barang'],
  [/^satuan$/, 'satuan'],
]
const peranJudul = (teks: string): Peran | null => JUDUL.find(([pola]) => pola.test(kunci(teks)))?.[1] ?? null

export interface HasilBacaMaster { baris: BarisMaster[]; masalah: string[] }

/** Membaca kisi teks satu lembar. Kolom dikenali dari judulnya, bukan letaknya; kop dan baris hiasan dilewati. */
export function bacaMasterGrid(grid: readonly (readonly unknown[])[]): HasilBacaMaster {
  const iKepala = cariBarisKepala(grid, b => b.map(peranJudul).filter(Boolean).length >= 2 && b.some(x => peranJudul(x) === 'barang' || peranJudul(x) === 'nama_rekening'))
  if (iKepala < 0) return { baris: [], masalah: ['Judul kolom tidak ditemukan. Berkas harus punya kolom Nama Rekening atau Barang — pakai berkas Unduh Master sebagai contoh.'] }
  const peta = new Map<Peran, number>()
  ;(grid[iKepala] as unknown[]).forEach((sel, c) => { const p = peranJudul(String(sel ?? '')); if (p && !peta.has(p)) peta.set(p, c) })
  const baris: BarisMaster[] = []
  const masalah: string[] = []
  for (let r = iKepala + 1; r < grid.length; r++) {
    const sel = grid[r]
    if (!sel || sel.every(v => rapat(v) === '') || adalahBarisHiasan(sel)) continue
    const ambil = (p: Peran) => (peta.has(p) ? rapat(sel[peta.get(p)!]) : '')
    const b: BarisMaster = {
      baris: r + 1, jenis_belanja: ambil('jenis_belanja'), kode_rekening: ambil('kode_rekening'), nama_rekening: ambil('nama_rekening'),
      kelompok_kib: ambil('kelompok_kib'), barang: rapikanNamaBarang(ambil('barang')), satuan: ambil('satuan'),
    }
    if (!b.nama_rekening && !b.barang && !b.kode_rekening) continue
    baris.push(b)
    if (baris.length > MAKS_BARIS_MASTER) { masalah.push(`Berkas memuat lebih dari ${MAKS_BARIS_MASTER.toLocaleString('id-ID')} baris.`); break }
  }
  if (!baris.length && !masalah.length) masalah.push('Tidak ada baris berisi di bawah judul kolom.')
  return { baris, masalah }
}

export interface MasterAda {
  induk: readonly { id: number; nama: string }[]
  jenis: readonly { id: number; kategori_id: number; nama: string; kode_rekening: string | null }[]
  barang: readonly { id: number; nama: string }[]
  kelompok: readonly KelompokKibItem[]
}

export interface RekeningBaru { kunci: string; kategori_id: number; kategori: string; nama: string; kode_rekening: string | null; kelompok_kib: string | null }
export interface BarangBaru { nama: string; satuan: string | null; /** Kunci rekening baru, ATAU id rekening yang sudah ada; keduanya kosong = tanpa rekening. */ rekening_kunci: string | null; rekening_id: number | null }

export interface RencanaImporMaster {
  rekening: RekeningBaru[]
  barang: BarangBaru[]
  /** Sudah ada di Master — tidak ditulis ulang, tidak diubah. */
  rekeningAda: number
  barangAda: number
  masalah: string[]
  peringatan: string[]
}

/** Identitas rekening: jenis belanja + kode, atau + nama bila tanpa kode. */
export const kunciRekening = (kategoriId: number, kode: string, nama: string) => `${kategoriId}|${kode ? `k:${kode.replace(/\s+/g, '')}` : `n:${kunci(nama)}`}`
const modal = (nama: string) => kunci(nama) === 'modal'

/**
 * Apa yang ditambahkan impor. Hanya MENAMBAH: rekening (jenis belanja + kode, atau + nama bila tanpa kode) dan barang
 * (nama, sesudah dirapikan) yang sudah ada dilewati apa adanya. Satu masalah saja = tidak ada yang ditulis.
 */
export function rencanaImporMaster(ada: MasterAda, baris: readonly BarisMaster[]): RencanaImporMaster {
  const r: RencanaImporMaster = { rekening: [], barang: [], rekeningAda: 0, barangAda: 0, masalah: [], peringatan: [] }
  const indukPer = new Map(ada.induk.map(i => [kunci(i.nama), i]))
  const kelompokPer = new Map(ada.kelompok.map(k => [kunci(k.nama), k.nama]))
  const rekAda = new Map(ada.jenis.map(j => [kunciRekening(j.kategori_id, rapat(j.kode_rekening), j.nama), j.id]))
  const barangAda = new Set(ada.barang.map(b => kunciNamaBarang(b.nama)))
  const rekBaru = new Map<string, RekeningBaru>()
  const barangBaru = new Map<string, BarangBaru>()
  const rekTerlihat = new Set<string>(), barangTerlihat = new Set<string>()
  const salah = (b: BarisMaster, pesan: string) => { if (r.masalah.length < 50) r.masalah.push(`Baris ${b.baris}: ${pesan}`) }

  for (const b of baris) {
    let rekKunci: string | null = null, rekId: number | null = null
    const adaRekening = !!(b.nama_rekening || b.kode_rekening)
    if (adaRekening) {
      const induk = indukPer.get(kunci(b.jenis_belanja))
      if (!b.jenis_belanja) { salah(b, 'Jenis Belanja kosong (Modal, Barang dan Jasa, atau Pegawai).'); continue }
      if (!induk) { salah(b, `Jenis Belanja "${b.jenis_belanja}" tidak ada di Master.`); continue }
      if (!b.nama_rekening) { salah(b, 'Nama Rekening kosong.'); continue }
      if (b.nama_rekening.length > 255 || b.kode_rekening.length > 64) { salah(b, 'Nama atau kode rekening terlalu panjang.'); continue }
      let kib: string | null = null
      if (modal(induk.nama)) {
        if (b.kelompok_kib) {
          kib = kelompokPer.get(kunci(b.kelompok_kib)) ?? null
          if (!kib) { salah(b, `Kelompok KIB "${b.kelompok_kib}" tidak ada di Master. Kosongkan supaya ditebak dari kode rekening, atau tambahkan dulu.`); continue }
        } else kib = deteksiKelompokKib(b.kode_rekening, b.nama_rekening, ada.kelompok)
      }
      const k = kunciRekening(induk.id, b.kode_rekening, b.nama_rekening)
      rekId = rekAda.get(k) ?? null
      if (rekId != null) { if (!rekTerlihat.has(k)) { rekTerlihat.add(k); r.rekeningAda++ } }
      else {
        rekKunci = k
        if (!rekBaru.has(k)) rekBaru.set(k, { kunci: k, kategori_id: induk.id, kategori: induk.nama, nama: b.nama_rekening, kode_rekening: b.kode_rekening || null, kelompok_kib: kib })
      }
    }
    if (!b.barang) continue
    if (b.barang.length > PANJANG_NAMA_BARANG || b.satuan.length > 32) { salah(b, 'Nama barang atau satuan terlalu panjang.'); continue }
    const kb = kunciNamaBarang(b.barang)
    if (barangAda.has(kb)) { if (!barangTerlihat.has(kb)) { barangTerlihat.add(kb); r.barangAda++ } continue }
    const lama = barangBaru.get(kb)
    if (lama) {
      if ((lama.rekening_kunci ?? lama.rekening_id) !== (rekKunci ?? rekId) && r.peringatan.length < 30) r.peringatan.push(`Baris ${b.baris}: barang "${b.barang}" muncul lagi dengan rekening lain — yang dipakai rekening pada kemunculan pertama.`)
      continue
    }
    barangBaru.set(kb, { nama: b.barang, satuan: b.satuan || null, rekening_kunci: rekKunci, rekening_id: rekId })
  }
  r.rekening = [...rekBaru.values()]
  r.barang = [...barangBaru.values()]
  return r
}

// ─── Kosongkan Master ─────────────────────────────────────────────────────────

export interface PakaiBarang { id: number; nama: string; rencana: number; aset: number; pendataan: number; penawaran: number }

export interface RingkasKosongkan {
  barang: { semua: number; dihapus: number; ditahan: { nama: string; sebab: string }[]; ditahanLain: number; lepasPenawaran: number }
  rekening: { dihapus: number }
  /** Yang diketik orangnya sebelum tombol Kosongkan menyala. */
  jumlah: number
}

export const ALASAN_KOSONGKAN_MIN = 10
const MAKS_SEBUT = 20

/** Barang yang dipakai rencana atau register Buku Aset DITAHAN; yang hanya dipakai surat penawaran dilepas lalu dihapus. */
export const barangDitahan = (b: PakaiBarang) => b.rencana + b.aset + b.pendataan > 0

export function ringkasKosongkan(pilih: { barang: boolean; rekening: boolean }, barang: readonly PakaiBarang[], jumlahRekening: number): RingkasKosongkan {
  const tahan = pilih.barang ? barang.filter(barangDitahan) : []
  const hapus = pilih.barang ? barang.filter(b => !barangDitahan(b)) : []
  const sebab = (b: PakaiBarang) => [b.rencana ? `${b.rencana} rencana` : '', b.aset ? `${b.aset} register Buku Aset` : '', b.pendataan ? `${b.pendataan} pendataan lama` : ''].filter(Boolean).join(', ')
  const rekening = pilih.rekening ? jumlahRekening : 0
  return {
    barang: {
      semua: pilih.barang ? barang.length : 0, dihapus: hapus.length,
      ditahan: tahan.slice(0, MAKS_SEBUT).map(b => ({ nama: b.nama, sebab: sebab(b) })), ditahanLain: Math.max(0, tahan.length - MAKS_SEBUT),
      lepasPenawaran: hapus.reduce((s, b) => s + b.penawaran, 0),
    },
    rekening: { dihapus: rekening },
    jumlah: hapus.length + rekening,
  }
}

export function alasanTolakKosongkan(r: RingkasKosongkan, p: { alasan: string; jumlah_diketik: number }): { kode: string; pesan: string } | null {
  if (r.jumlah === 0) return { kode: 'KOSONG', pesan: 'Tidak ada yang bisa dihapus dengan pilihan ini.' }
  if (p.alasan.trim().length < ALASAN_KOSONGKAN_MIN) return { kode: 'ALASAN', pesan: `Tulis alasannya, paling sedikit ${ALASAN_KOSONGKAN_MIN} huruf.` }
  if (p.jumlah_diketik !== r.jumlah) return { kode: 'JUMLAH_BEDA', pesan: `Yang akan dihapus ${r.jumlah.toLocaleString('id-ID')}, yang diketik ${p.jumlah_diketik.toLocaleString('id-ID')}. Periksa lagi pratinjaunya.` }
  return null
}

export const kunciBuktiMaster = (userId: number) => `bba_master_bukti:${userId}`
