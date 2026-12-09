// lib/bba/master-excel.ts — berkas Master BBA (docs/konsep/bba/CONCEPT-bba-master-pohon.md §5): SATU bentuk untuk
// Unduh dan Impor. Penulisnya gaya dokumen bersama; pembacanya mengembalikan kisi teks untuk `bacaMasterGrid`.
import type ExcelJS from 'exceljs'
import { tulisTabelExcel } from '@/lib/shared/tabel-dokumen'
import { polosSelExcel } from '@/lib/shared/excel-sel'
import { KOLOM_MASTER } from './master-data'

export const NAMA_LEMBAR_MASTER = 'Master BBA'
const MAKS_BARIS_BACA = 20_000
const MAKS_KOLOM_BACA = 30

export interface BarisUnduhMaster { jenis_belanja: string; kode_rekening: string; nama_rekening: string; kelompok_kib: string; barang: string; satuan: string }

export function tulisBukuMaster(wb: ExcelJS.Workbook, rows: readonly BarisUnduhMaster[], dicetak: string): ExcelJS.Worksheet {
  const ws = wb.addWorksheet(NAMA_LEMBAR_MASTER)
  const letak = tulisTabelExcel(ws, {
    kop: {
      judul: 'MASTER BARANG DAN REKENING BELANJA', subjudul: 'BUKU BESAR ASET PRIMA', modul: 'BUKU BESAR ASET',
      keterangan: `Diunduh ${dicetak}. Bisa dimasukkan lagi lewat Impor Master. Kelompok KIB kosong = ditebak dari kode rekening; baris tanpa Barang = rekening saja.`,
    },
    kolom: [
      { judul: KOLOM_MASTER[0], lebar: 18 }, { judul: KOLOM_MASTER[1], lebar: 28, jenis: 'kode' }, { judul: KOLOM_MASTER[2], lebar: 46, jenis: 'uraian' },
      { judul: KOLOM_MASTER[3], lebar: 30 }, { judul: KOLOM_MASTER[4], lebar: 36 }, { judul: KOLOM_MASTER[5], lebar: 10 },
    ],
    baris: rows.map(r => ({ sel: [r.jenis_belanja, r.kode_rekening, r.nama_rekening, r.kelompok_kib, r.barang, r.satuan] })),
    tanpaNomorKolom: true,
    mendatar: true,
  })
  // Kode rekening berbentuk "5.2.02.07" harus tetap teks — Excel membacanya sebagai tanggal atau angka.
  for (let r = letak.dataAwal; r < letak.dataAwal + rows.length; r++) ws.getCell(r, 2).numFmt = '@'
  ws.autoFilter = { from: { row: letak.kepalaAkhir, column: 1 }, to: { row: letak.kepalaAkhir, column: KOLOM_MASTER.length } }
  return ws
}

/** Lembar bernama "Master BBA", kalau tidak lembar pertama. */
export function kisiMaster(wb: ExcelJS.Workbook): unknown[][] {
  const ws = wb.getWorksheet(NAMA_LEMBAR_MASTER) ?? wb.worksheets[0]
  if (!ws) return []
  const kisi: unknown[][] = []
  const nBaris = Math.min(ws.rowCount, MAKS_BARIS_BACA), nKolom = Math.min(ws.actualColumnCount || ws.columnCount, MAKS_KOLOM_BACA)
  for (let r = 1; r <= nBaris; r++) kisi.push(Array.from({ length: nKolom }, (_, c) => polosSelExcel(ws.getCell(r, c + 1))))
  return kisi
}
