// lib/bba/unggah-laporan.ts — laporan BBA yang diunduh, disunting di luar Drive, lalu diunggah balik
// (CONCEPT-bba-penawaran-master §4 #5, U5). MURNI.
//
// Gabung tiga arah butuh ASAL: isi PRIMA saat salinan itu dibuat. Berkas Drive menemukannya lewat potret kiriman yang paling
// cocok; berkas yang berkeliling lewat WA/flashdisk bisa berumur berminggu-minggu, dan "paling cocok" pada salinan setua itu
// bisa menunjuk potret yang salah — perubahan PRIMA sesudahnya lalu terbaca sebagai "dikembalikan di berkas". Karena itu tiap
// unduhan & kiriman menulis PENANDA di sel tersembunyi: kunci berkas + sidik potretnya. Tanpa penanda (berkas lama, atau
// penandanya terhapus) = potret paling cocok, dan pratinjau mengatakannya.
import type ExcelJS from 'exceljs';
import { createHash } from 'node:crypto';
import { pilihAsal, teksSel, type BacaanBerkas, type Potret } from './drive-balik';
import { KOLOM_LAPORAN, NAMA_LEMBAR, jenisBerkas, type LembarBalik } from './laporan-excel';

export const AWALAN_PENANDA = 'PRIMA-BBA';
const POLA_PENANDA = /^PRIMA-BBA (rencana:\d{4}|penawaran) ([0-9a-f]{32})$/;

/** Kunci potret unduhan — terpisah dari potret kiriman Drive supaya unduhan tidak memangkas asal tinjauan Drive (retensi per kunci). */
export const kunciPotretUnduh = (kunci: string) => `unduh:${kunci}`;

const stabil = (v: unknown): unknown => (v && typeof v === 'object' && !Array.isArray(v)
  ? Object.fromEntries(Object.keys(v as object).sort().map(k => [k, stabil((v as Record<string, unknown>)[k])]))
  : Array.isArray(v) ? v.map(stabil) : v);

/** Sidik isi potret — urutan kunci dibakukan (kolom JSON MySQL tidak mempertahankan urutan kunci). 32 hex = muat di `md5`. */
export function sidikPotret(p: Potret): string {
  return createHash('sha256').update(JSON.stringify(stabil(p))).digest('hex').slice(0, 32);
}

export const teksPenanda = (kunci: string, sidik: string) => `${AWALAN_PENANDA} ${kunci} ${sidik}`;

export function bacaTeksPenanda(t: string): { kunci: string; sidik: string } | null {
  const m = POLA_PENANDA.exec(t.trim());
  return m ? { kunci: m[1], sidik: m[2] } : null;
}

/** Lembar tempat penanda: lembar utama tiap jenis berkas, baris 1 kolom Jangkar (tersembunyi, di luar sel gabung kop, terkunci). */
const lembarUtama = (kunci: string): LembarBalik | null => {
  const j = jenisBerkas(kunci);
  return !j ? null : j.jenis === 'penawaran' ? 'penawaran' : 'rencana';
};

export function pasangPenanda(wb: ExcelJS.Workbook, kunci: string, sidik: string): boolean {
  const l = lembarUtama(kunci);
  const ws = l ? wb.worksheets.find(w => w.name.trim().toLowerCase() === NAMA_LEMBAR[l].toLowerCase()) : undefined;
  if (!l || !ws) return false;
  ws.getCell(1, KOLOM_LAPORAN[l].length + 1).value = teksPenanda(kunci, sidik);
  return true;
}

/** Cari penanda di 6 baris teratas tiap lembar (kolom bisa bergeser bila orang menyisipkan kolom di depan). */
export function bacaPenanda(wb: ExcelJS.Workbook): { kunci: string; sidik: string } | null {
  for (const ws of wb.worksheets) {
    for (let r = 1; r <= Math.min(6, ws.rowCount); r++) {
      for (let c = 1; c <= Math.min(60, ws.columnCount); c++) {
        const p = bacaTeksPenanda(teksSel(ws.getCell(r, c).value));
        if (p) return p;
      }
    }
  }
  return null;
}

/**
 * Asal berkas unggahan: potret yang sidiknya = penanda (`tepat`), kalau tidak ada (dipangkas retensi / tanpa penanda) potret
 * paling cocok — aturan yang sama dengan tinjauan Drive.
 */
export function pilihAsalUnggahan(berkas: BacaanBerkas, kandidat: readonly Potret[], sidik: string | null): { i: number; tepat: boolean } {
  if (sidik) {
    const i = kandidat.findIndex(p => sidikPotret(p) === sidik);
    if (i >= 0) return { i, tepat: true };
  }
  return { i: pilihAsal(berkas, kandidat), tepat: false };
}
