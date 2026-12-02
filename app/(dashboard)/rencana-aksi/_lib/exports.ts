'use client';

// Pembungkus PERAMBAN unduhan Rencana Aksi: menyimpan berkas & membaca berkas impor Matriks. Penyusunnya di
// lib/renaksi/ekspor.ts (dipakai juga salinan Drive) — ekspor ulang di bawah supaya pemanggil lama tetap jalan.
import type { RaRow } from './types';
import type { CetakFilter } from './cetak-filter';
import { DEFAULT_CETAK_FILTER } from './cetak-filter';
import { loadExcelJs } from '@/lib/shared/excel-export';
import { polosSelExcel } from '@/lib/shared/excel-sel';
import { cariBarisKepala } from '@/lib/shared/impor-tabel';
import {
  buatPdfList, buatWorkbookList, buildCombinedPdf, buatWorkbookGabungan, buatPdfIndikator, buatWorkbookIndikator, buatWorkbookMatriks,
} from '@/lib/renaksi/ekspor';

export {
  MODUL_RENAKSI, dokListPdf, buatPdfList, dokList, buatWorkbookList, dokGabungan, buildCombinedPdf, buatWorkbookGabungan, dokIndikator, buatPdfIndikator, buatWorkbookIndikator, buatWorkbookMatriks,
} from '@/lib/renaksi/ekspor';

const loadXlsx = loadExcelJs;

function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 200);
}

export async function exportListPdf(mentah: RaRow[], tahun: number, level: RaRow['level']) {
  (await buatPdfList(mentah, tahun, level)).save(`rencana-aksi-${level}-${tahun}.pdf`);
}

/**
 * `induk` = baris tingkat di atasnya (untuk kolom "Indikator Induk" — teks indikator yang
 * dijabarkan, dibaca balik oleh Import Renaksi). Tanpa `induk` / tingkat tujuan: kolomnya tidak ada.
 */
export async function exportListXlsx(mentah: RaRow[], tahun: number, level: RaRow['level'], induk: RaRow[] = []) {
  const wb = await buatWorkbookList(mentah, level, induk);
  const buf = await wb.xlsx.writeBuffer();
  saveBlob(new Blob([buf]), `rencana-aksi-${level}-${tahun}.xlsx`);
}

export async function exportCombinedPdf(allRows: RaRow[], tahun: number, filter: CetakFilter = DEFAULT_CETAK_FILTER) {
  const doc = await buildCombinedPdf(allRows, tahun, filter);
  doc.save(`rencana-aksi-${tahun}-gabungan.pdf`);
}

export async function exportCombinedXlsx(allRows: RaRow[], tahun: number, filter: CetakFilter = DEFAULT_CETAK_FILTER) {
  const wb = await buatWorkbookGabungan(allRows, filter, tahun);
  const buf = await wb.xlsx.writeBuffer();
  saveBlob(new Blob([buf]), `rencana-aksi-${tahun}-gabungan.xlsx`);
}

export async function exportIndikatorPdf(mentah: RaRow) {
  (await buatPdfIndikator(mentah)).save(`rencana-aksi-${mentah.level}-${mentah.tahun}-detail.pdf`);
}

export async function exportIndikatorXlsx(mentah: RaRow) {
  const buf = await (await buatWorkbookIndikator(mentah)).xlsx.writeBuffer();
  saveBlob(new Blob([buf]), `rencana-aksi-${mentah.level}-${mentah.tahun}-detail.xlsx`);
}

export async function exportMatrixBulananXlsx(mentah: RaRow[], tahun: number) {
  const buf = await (await buatWorkbookMatriks(mentah, tahun)).xlsx.writeBuffer();
  saveBlob(new Blob([buf]), `rencana-aksi-${tahun}-realisasi-bulanan.xlsx`);
}

/**
 * Parse file import Matriks Bulanan → Map id → 12 nilai (null = kosong).
 * Guard: ≤5MB, sheet pertama saja + cap jumlah sheet (L67 anti zip-bomb),
 * header wajib sama dengan template.
 */
export async function parseMatrixBulananXlsx(file: File): Promise<Map<number, (number | null)[]>> {
  if (file.size > 5 * 1024 * 1024) throw new Error('File terlalu besar (maks 5 MB)');
  const ExcelJS = await loadXlsx();
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await file.arrayBuffer());
  if (wb.worksheets.length > 10) throw new Error('File tidak valid (terlalu banyak sheet)');
  const ws = wb.worksheets[0];
  if (!ws) throw new Error('Sheet pertama tidak ditemukan');
  // Kepala ID … Jan: baris 1 (unduhan lama, polos) atau di bawah kop (unduhan bergaya resmi).
  const kepala = cariBarisKepala(
    Array.from({ length: Math.min(ws.rowCount, 25) }, (_, i) => Array.from({ length: 7 }, (_, c) => polosSelExcel(ws.getRow(i + 1).getCell(c + 1)))),
    b => b[0]?.toUpperCase() === 'ID' && b[6] === 'Jan',
  );
  if (kepala < 0) {
    throw new Error('Format tidak dikenali — pakai file hasil "Unduh Excel" dari matriks ini');
  }
  const out = new Map<number, (number | null)[]>();
  const maxRow = Math.min(ws.rowCount, kepala + 1001);
  for (let i = kepala + 2; i <= maxRow; i++) {
    const row = ws.getRow(i);
    const id = Number(polosSelExcel(row.getCell(1)));
    if (!Number.isInteger(id) || id <= 0) continue;
    const months: (number | null)[] = [];
    for (let c = 7; c <= 18; c++) {
      // Nilai polos: sel berumus (=A+B, atau rumus ber-hasil 0) dulu terbaca kosong lewat
      // `parseFloat(String(objek))` — padahal orang lumrah menjumlah di Excel sebelum impor.
      const v = polosSelExcel(row.getCell(c));
      if (v == null || v === '') { months.push(null); continue; }
      const n = typeof v === 'number' ? v : parseFloat(String(v).replace(',', '.'));
      months.push(Number.isFinite(n) && n >= 0 ? n : null);
    }
    out.set(id, months);
  }
  if (out.size === 0) throw new Error('Tidak ada baris data yang bisa dibaca dari file');
  return out;
}
