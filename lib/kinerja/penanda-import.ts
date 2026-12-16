// Pembaca & penulis Excel penanda indikator: Nama Uraian SSK | Indikator Renaksi.
import ExcelJS from 'exceljs';
import { polosSelExcel } from '@/lib/shared/excel-sel';

export type BarisPenanda = { baris: number; nama: string; indikator: string };
export type HasilBacaPenanda = { baris: BarisPenanda[]; headerDikenali: boolean };

const teks = (v: unknown) => String(v ?? '').replace(/\s+/g, ' ').trim();
const RE_NAMA = /^(?:nama\s+)?uraian(?:\s+ssk)?(?:\s*\([^)]*\))?[\s:*]*$/;
const RE_INDIKATOR = /^indikator(?:\s+renaksi)?(?:\s*\([^)]*\))?[\s:*]*$/;

const KEPALA = ['Nama Uraian SSK', 'Indikator Renaksi (id atau teks)'] as const;

export function tulisLembarPenanda(wb: ExcelJS.Workbook, baris: readonly { nama: string; indikator: string }[]): ExcelJS.Worksheet {
  const ws = wb.addWorksheet('Penanda');
  ws.columns = [{ width: 64 }, { width: 52 }];
  ws.addRow([...KEPALA]);
  for (const b of baris) ws.addRow([b.nama, b.indikator]);
  return ws;
}

export function bacaBarisPenanda(ws: ExcelJS.Worksheet, batas = 5000): HasilBacaPenanda {
  const maxR = Math.min(ws.rowCount || 0, batas + 10);
  const barisData: BarisPenanda[] = [];
  let kolNama = 0, kolInd = 1, mulai = 1;
  let labelNama = '', labelInd = '';
  let headerDikenali = false;
  for (let r = 1; r <= Math.min(maxR, 8); r++) {
    const row = ws.getRow(r);
    const sel: string[] = [];
    for (let c = 1; c <= Math.max(3, ws.columnCount || 3); c++) sel.push(teks(polosSelExcel(row.getCell(c))).toLowerCase());
    const iNama = sel.findIndex(x => RE_NAMA.test(x));
    const iInd = sel.findIndex(x => RE_INDIKATOR.test(x));
    if (iNama >= 0 && iInd >= 0) { kolNama = iNama; kolInd = iInd; mulai = r + 1; labelNama = sel[iNama]; labelInd = sel[iInd]; headerDikenali = true; break; }
  }
  for (let r = mulai; r <= maxR && barisData.length < batas; r++) {
    const row = ws.getRow(r);
    const nama = teks(polosSelExcel(row.getCell(kolNama + 1)));
    const indikator = teks(polosSelExcel(row.getCell(kolInd + 1)));
    if (!nama && !indikator) continue;
    // Baris judul yang diulang di tengah berkas dilewati; data yang kebetulan berawalan
    // "Uraian"/"Indikator" tetap dibaca.
    if (nama.toLowerCase() === labelNama && indikator.toLowerCase() === labelInd) continue;
    barisData.push({ baris: r, nama, indikator });
  }
  return { baris: barisData, headerDikenali };
}
