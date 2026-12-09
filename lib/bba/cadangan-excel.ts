// lib/bba/cadangan-excel.ts — berkas cadangan Buku Aset (docs/konsep/bba/CONCEPT-bba-buku-aset.md §24.2).
// Lembar KIBA…KIBF = bentuk ekspor provinsi (penulis yang sama dengan unduhan KIB), jadi bisa dimasukkan lagi
// lewat Impor KIB. Lembar "Isian PRIMA" memuat yang TIDAK kembali lewat impor — nama sehari-hari, ruangan,
// barang, hasil cek, SK penghapusan — untuk diisi ulang dengan tangan. Pembaca impor melewati lembar itu
// karena namanya bukan KIBx dan kopnya tidak berbunyi "KARTU INVENTARIS BARANG (KIB) x.".
import type ExcelJS from 'exceljs'
import { tulisTabelExcel, type JenisKolom } from '@/lib/shared/tabel-dokumen'
import { namaTampil, lahirDiPrima } from './aset'
import { GOLONGAN, TEKS_KONDISI_KIB } from './kib'
import { fmtTanggal } from './kondisi'
import { masukBukuResmi } from './lembar'
import { tulisLembarKib, urutCetak, FMT_UANG } from './kib-excel'
import type { AsetKerja } from './lembar-excel'
import type { PengaturanBba } from './pengaturan'

export const NAMA_LEMBAR_ISIAN = 'Isian PRIMA'

const KOLOM: [judul: string, lebar: number, jenis: JenisKolom, nilai: (a: AsetKerja) => string | number | null][] = [
  ['Golongan', 9, 'teks', a => a.golongan],
  ['Kode Barang', 30, 'kode', a => a.kode_barang ?? ''],
  ['Register', 9, 'teks', a => a.register ?? ''],
  ['Nama Resmi', 32, 'uraian', a => a.nama_resmi],
  ['Nama Sehari-hari', 28, 'teks', a => (namaTampil(a) === a.nama_resmi ? '' : namaTampil(a))],
  ['Barang (Master)', 24, 'teks', a => a.barang_nama ?? ''],
  ['Ruangan', 22, 'teks', a => a.lokasi_nama ?? ''],
  ['Kondisi', 14, 'teks', a => (a.kondisi ? TEKS_KONDISI_KIB[a.kondisi] : '')],
  ['Sumber Kondisi', 14, 'teks', a => (a.kondisi_sumber === 'CEK' ? 'Dicek di PRIMA' : a.kondisi_sumber === 'IMPOR' ? 'Impor KIB' : '')],
  ['Dicek Tanggal', 13, 'teks', a => (a.kondisi_sumber === 'CEK' ? fmtTanggal(a.kondisi_tgl) : '')],
  ['Tahun', 7, 'teks', a => a.tahun_perolehan ?? ''],
  ['Harga', 17, 'rupiah', a => a.harga],
  ['Asal Catatan', 16, 'teks', a => (lahirDiPrima(a) ? 'Barang diterima' : 'Berkas KIB')],
  ['Status', 10, 'teks', a => a.status],
  ['SK Hapus Nomor', 20, 'teks', a => a.hapus_sk_nomor ?? ''],
  ['SK Hapus Tanggal', 14, 'teks', a => (a.hapus_sk_tgl ? fmtTanggal(a.hapus_sk_tgl) : '')],
  ['Rencana Terkait', 32, 'teks', a => a.rencana_terkait ?? ''],
]

export function tulisLembarIsianPrima(wb: ExcelJS.Workbook, rows: readonly AsetKerja[], dicetak: string): ExcelJS.Worksheet {
  const ws = wb.addWorksheet(NAMA_LEMBAR_ISIAN)
  const urut = urutCetak(rows)
  const letak = tulisTabelExcel(ws, {
    kop: {
      judul: 'CADANGAN BUKU ASET — ISIAN PRIMA', subjudul: 'BUKU BESAR ASET PRIMA', modul: 'BUKU BESAR ASET',
      keterangan: `Diunduh ${dicetak}. Lembar ini tidak dibaca Impor KIB — isinya diisi ulang dengan tangan.`,
    },
    kolom: KOLOM.map(([judul, lebar, jenis]) => ({ judul, lebar, jenis, ...(jenis === 'rupiah' ? { numFmt: FMT_UANG } : {}) })),
    baris: urut.map(a => ({ sel: KOLOM.map(([, , , nilai]) => nilai(a)) })),
    tanpaNomorKolom: true,
    mendatar: true,
  })
  for (let r = letak.dataAwal; r < letak.dataAwal + urut.length; r++) ws.getCell(r, 3).numFmt = '@'
  ws.autoFilter = { from: { row: letak.kepalaAkhir, column: 1 }, to: { row: letak.kepalaAkhir, column: KOLOM.length } }
  return ws
}

/** `rows` = SELURUH buku (aktif dan dihapus). Lembar KIB hanya memuat buku resmi, sama dengan unduhan KIB A–F. */
export function tulisBukuCadangan(wb: ExcelJS.Workbook, rows: readonly AsetKerja[], p: PengaturanBba, tanggal: string, dicetak: string): { resmi: number; semua: number } {
  let resmi = 0
  for (const g of GOLONGAN) {
    const isi = rows.filter(a => a.golongan === g && masukBukuResmi(a))
    if (!isi.length) continue
    tulisLembarKib(wb, g, isi, p, tanggal)
    resmi += isi.length
  }
  tulisLembarIsianPrima(wb, rows, dicetak)
  return { resmi, semua: rows.length }
}
