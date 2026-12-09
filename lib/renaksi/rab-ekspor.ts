// lib/renaksi/rab-ekspor.ts — penulis unduhan RAB: Excel & PDF per dokumen, Rekap RAB setahun (konsep §8, §20).
// TANPA 'use client': dipakai tombol Unduh di peramban DAN salinan Drive di server (L78) — pola lib/renaksi/ekspor.ts.
// Susunannya di lib/renaksi/rab-cetak.ts; gayanya di penulis bersama. Berkas ini hanya memasang RUMUS di atas
// angka yang sudah ditulis, supaya Excel bisa dihitung ulang tanpa mengubah satu angka pun.
import type ExcelJS from 'exceljs';
import { loadExcelJs } from '@/lib/shared/excel-export';
import { kakiDokPdf, type DokPdf } from '@/lib/shared/gaya-dokumen';
import { tulisTabelExcel, gambarTabelPdf, lebarPdfPas, type LetakTabelExcel } from '@/lib/shared/tabel-dokumen';
import type { BarisRab } from '@/lib/renaksi/rab';
import {
  KERTAS_RAB, MODUL_RAB, OPSI_CETAK_BAWAAN, kolomBerisi, namaLembar, susunRab, susunRekapRekening, susunRekapTahun,
  type DokCetakRab, type HasilSusunRab, type OpsiCetakRab, type SubRekapRab,
} from '@/lib/renaksi/rab-cetak';

let _pdf: Promise<{ jsPDF: typeof import('jspdf').jsPDF; autoTable: typeof import('jspdf-autotable').default }> | null = null;
function loadPdf() {
  if (!_pdf) _pdf = Promise.all([import('jspdf'), import('jspdf-autotable')]).then(([pdf, table]) => ({ jsPDF: pdf.jsPDF, autoTable: table.default }));
  return _pdf;
}

export function hurufKolom(i: number): string {
  let n = i, s = '';
  do { s = String.fromCharCode(65 + (n % 26)) + s; n = Math.floor(n / 26) - 1; } while (n >= 0);
  return s;
}

/**
 * Rumus hidup di atas angka yang sudah ditulis: jumlah rincian = ROUND(volume × harga), jumlah kelompok dan baris
 * penutup = SUM kolom JUMLAH pada rentang isinya. Rincian yang belum punya volume/harga TIDAK diberi rumus —
 * `""*""` di Excel = #VALUE! (pelajaran Dokumen DPA).
 */
export function pasangRumus(ws: ExcelJS.Worksheet, letak: LetakTabelExcel, h: HasilSusunRab): void {
  const V = hurufKolom(h.kol.volume), H = hurufKolom(h.kol.harga), J = hurufKolom(h.kol.jumlah);
  h.rumus.forEach((r, i) => {
    const n = letak.dataAwal + i;
    const row = ws.getRow(n);
    if (r.jenis === 'rincian') {
      if (!r.berumus) return;
      const sel = row.getCell(h.kol.jumlah + 1);
      sel.value = { formula: `ROUND(${V}${n}*${H}${n},0)`, result: Number(sel.value ?? 0) };
      return;
    }
    if (r.sampai < r.dari) return;
    const sel = row.getCell(h.kol.total + 1);
    sel.value = { formula: `SUM(${J}${letak.dataAwal + r.dari}:${J}${letak.dataAwal + r.sampai})`, result: Number(sel.value ?? 0) };
  });
}

function tulisLembarRab(ws: ExcelJS.Worksheet, d: DokCetakRab, baris: readonly BarisRab[], opsi: OpsiCetakRab, kodeSub?: string | null): void {
  const h = susunRab(d, baris, opsi, kodeSub);
  pasangRumus(ws, tulisTabelExcel(ws, h.dok), h);
  ws.pageSetup.paperSize = KERTAS_RAB[opsi.kertas].excel as ExcelJS.PaperSize;
}

/** Excel satu dokumen: lembar RAB (+ "Rekap per rekening" bila ada rincian berekening). */
export async function buatWorkbookRab(d: DokCetakRab, baris: readonly BarisRab[], opsi: OpsiCetakRab = OPSI_CETAK_BAWAAN, kodeSub?: string | null) {
  const ExcelJS_ = await loadExcelJs();
  const wb = new ExcelJS_.Workbook();
  tulisLembarRab(wb.addWorksheet('RAB'), d, baris, opsi, kodeSub);
  if (kolomBerisi(baris).rekening) tulisTabelExcel(wb.addWorksheet('Rekap per rekening'), susunRekapRekening(d, baris));
  return wb;
}

/** PDF satu dokumen — tabel yang sama dengan Excel-nya. Tegak; mendatar bila kolomnya lebih dari delapan. */
export async function buatPdfRab(d: DokCetakRab, baris: readonly BarisRab[], opsi: OpsiCetakRab = OPSI_CETAK_BAWAAN, kodeSub?: string | null) {
  const { jsPDF, autoTable } = await loadPdf();
  const h = susunRab(d, baris, opsi, kodeSub);
  const doc = new jsPDF({ orientation: h.dok.mendatar ? 'landscape' : 'portrait', unit: 'mm', format: opsi.kertas === 'A4' ? 'a4' : KERTAS_RAB[opsi.kertas].mm });
  const huruf = h.dok.kolom.length > 8 ? 7 : 7.5;
  gambarTabelPdf(doc, autoTable, h.dok, { huruf, lebarKolom: lebarPdfPas(doc, h.dok, huruf) });
  if (kolomBerisi(baris).rekening) gambarTabelPdf(doc, autoTable, susunRekapRekening(d, baris), { halamanBaru: true });
  kakiDokPdf(doc as unknown as DokPdf, MODUL_RAB);
  return doc;
}

export interface DokumenRekapRab { dokumen: DokCetakRab; baris: BarisRab[]; kodeSub?: string | null }

/** Rekap RAB setahun: lembar Rekap, lalu satu lembar per dokumen (isi lengkap, tanpa tanda tangan). */
export async function buatWorkbookRekapRab(tahun: number, sub: readonly SubRekapRab[], dokumen: readonly DokumenRekapRab[]) {
  const ExcelJS_ = await loadExcelJs();
  const wb = new ExcelJS_.Workbook();
  tulisTabelExcel(wb.addWorksheet('Rekap'), susunRekapTahun(tahun, sub));
  const dipakai = new Set(['rekap']);
  dokumen.forEach((x, i) => {
    const nama = namaLembar(`${i + 1} ${x.dokumen.judul || x.dokumen.sub_kegiatan}`, dipakai);
    tulisLembarRab(wb.addWorksheet(nama), x.dokumen, x.baris, OPSI_CETAK_BAWAAN, x.kodeSub);
  });
  return wb;
}
