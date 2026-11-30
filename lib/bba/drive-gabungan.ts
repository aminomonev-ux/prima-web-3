// lib/bba/drive-gabungan.ts — berkas GABUNGAN selama laporan Drive ditahan (CONCEPT-bba-penawaran-master §4 #2, U1). MURNI.
//
// Tanpa ini, berkas yang disunting di Drive membeku sampai ditinjau, dan orang yang terus bekerja di Drive menyunting angka basi.
// Dengan ini cron tetap menulis isi PRIMA terbaru; hanya sel yang diubah di Drive dan masih menunggu yang dipertahankan, berlatar
// kuning (usulan) atau merah (benturan: PRIMA juga mengubahnya). Syarat mutlaknya ada di `potretGabungan`: potret kiriman
// menyimpan ASAL LAMA sel menunggu — kalau ia menyimpan nilai PRIMA, kiriman berikutnya menganggap sel Drive itu suntingan
// baru terhadap PRIMA, lalu kiriman sesudahnya menimpanya tanpa jejak.
import type ExcelJS from 'exceljs';
import { createHash } from 'node:crypto';
import { SPEK, teksSel, type MetaPrima, type NilaiBaku, type Potret, type BacaanBerkas } from './drive-balik';
import { bedaDrive, nilaiMenunggu, tampilBaku, type RingkasMenunggu, type SelMenunggu } from './drive-menunggu';
import { KOLOM_LAPORAN, JUDUL_JANGKAR, AWALAN_JANGKAR, LEMBAR_BERKAS, NAMA_LEMBAR, type JenisBerkas, type LembarBalik } from './laporan-excel';
import { argb } from '@/lib/shared/gaya-dokumen';

/**
 * Boleh dikirim gabungan? Hanya bila SEMUA isi suntingan Drive bisa dipertahankan oleh berkas gabungan: tidak ada baris baru,
 * catatan (baris dihapus, kolom lembar lain, galat), peringatan berkas (kolom asing, lembar hilang, revisi terpangkas), ringkasan
 * tidak terpotong, dan setiap sel menunggu berada di lembar yang MASIH ditulis (buku tahunan versi lama berlembar Penawaran
 * tidak bisa). Selebihnya berkas tetap dibekukan seperti dulu — yang tidak bisa dipertahankan hilang saat ditimpa.
 */
export function bolehGabungan(r: RingkasMenunggu | null | undefined, revisi: string, jenis: JenisBerkas): boolean {
  return !!r && r.revisi === revisi && !r.terpotong && r.baru === 0 && r.catatan === 0 && r.peringatan === 0
    && r.sel.every(s => LEMBAR_BERKAS[jenis].tulis.includes(s.l));
}

/** Sel Drive yang masih menunggu, isi PENUH, dinilai terhadap PRIMA yang akan ditulis — aturan "masih menunggu" = `nilaiMenunggu`. */
export function selGabungan(berkas: BacaanBerkas, asal: Potret | null, prima: Potret, meta: MetaPrima, tetap: Record<string, NilaiBaku>): SelMenunggu[] {
  const { sel } = bedaDrive(berkas, asal, prima, meta);
  return nilaiMenunggu({ revisi: '', sel, terpotong: false, baru: 0, catatan: 0, peringatan: 0, tetap }, prima);
}

/**
 * Sidik kiriman gabungan = isi PRIMA + sel yang masih menunggu (lembar · id · kolom · isi Drive · jenis). Revisi TIDAK ikut:
 * sesudah kiriman gabungan revisi tahanan berganti, dan sidik yang memuatnya akan mengirim ulang tanpa henti.
 */
export function sidikGabungan(sidikPrima: string, sel: ReadonlyArray<Pick<SelMenunggu, 'l' | 'id' | 'k' | 'drive' | 'jenis'>>): string {
  const isi = sel.map(s => [s.l, s.id, s.k, s.drive, s.jenis]).sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
  return 'g:' + createHash('sha256').update(JSON.stringify([sidikPrima, isi])).digest('hex');
}

/** Potret kiriman gabungan: PRIMA terbaru, KECUALI sel menunggu yang tetap memegang asal lamanya (syarat mutlak, lihat kepala berkas). */
export function potretGabungan(prima: Potret, sel: readonly SelMenunggu[]): Potret {
  const p = Object.fromEntries(Object.entries(prima).map(([l, baris]) => [l, Object.fromEntries(Object.entries(baris).map(([id, v]) => [id, { ...v }]))])) as Potret;
  for (const s of sel) {
    const b = p[s.l]?.[String(s.id)];
    if (b) b[s.k] = s.asal;
  }
  return p;
}

/** Isi sel seperti penulis laporan menulisnya: angka sebagai angka, selebihnya label tampilan (jenis, keputusan, pajak, …). */
function isiSel(l: LembarBalik, k: string, v: NilaiBaku): string | number {
  if (v === null || v === '') return '';
  if (SPEK[l][k]?.nilai === 'angka') return typeof v === 'number' ? v : Number(v);
  return tampilBaku(l, k, v);
}

export const WARNA_USUL = argb('krem');
export const WARNA_BENTURAN = argb('turunTerang');

/** Catatan sel (komentar Excel) — penyunting Drive tahu kenapa selnya berwarna & apa nilai PRIMA sekarang. */
export function teksCatatan(s: SelMenunggu, oleh: string | null): string {
  const siapa = oleh ? ` oleh ${oleh}` : '';
  return s.jenis === 'benturan'
    ? `BENTURAN — diubah di Drive${siapa} jadi nilai ini, sementara di PRIMA sudah diubah jadi: ${s.teks.prima}. Pilih salah satu di PRIMA (spanduk "Tinjau perubahan Drive").`
    : `Diubah di Drive${siapa} — menunggu ditinjau di PRIMA. Nilai di PRIMA: ${s.teks.prima}.`;
}

/**
 * Tulis sel menunggu ke workbook yang baru disusun penulis laporan (SEBELUM lembar dikunci). Baris dicari lewat Jangkar, kolom
 * lewat `KOLOM_LAPORAN` — sel yang barisnya tidak ada lagi dilewati (dihitung). Gaya disalin, tidak diubah di tempat: penulis
 * sekarang memberi tiap sel objek gayanya sendiri (uji mutasinya setara), tapi penulis yang memasang SATU objek ke banyak sel
 * akan ikut mewarnai sel tetangga.
 */
export function tandaiSelGabungan(wb: ExcelJS.Workbook, sel: readonly SelMenunggu[], oleh: string | null): { ditulis: number; terlewat: number } {
  let ditulis = 0, terlewat = 0;
  const perLembar = new Map<LembarBalik, SelMenunggu[]>();
  for (const s of sel) perLembar.set(s.l, [...(perLembar.get(s.l) ?? []), s]);
  for (const [l, daftar] of perLembar) {
    const ws = wb.worksheets.find(w => w.name.trim().toLowerCase() === NAMA_LEMBAR[l].toLowerCase());
    const kol = KOLOM_LAPORAN[l], cJ = kol.length + 1;
    const baris = new Map<string, number>();
    if (ws) {
      let kepala = -1;
      for (let r = 1; r <= ws.rowCount; r++) {
        const t = teksSel(ws.getCell(r, cJ).value);
        if (kepala < 0) { if (t === JUDUL_JANGKAR) kepala = r; continue; }
        if (t.startsWith(`${AWALAN_JANGKAR[l]}:`)) baris.set(t, r);
      }
    }
    for (const s of daftar) {
      const r = baris.get(`${AWALAN_JANGKAR[l]}:${s.id}`);
      const c = kol.findIndex(x => x.kunci === s.k) + 1;
      if (!ws || !r || c < 1) { terlewat++; continue; }
      const cell = ws.getCell(r, c);
      cell.value = isiSel(l, s.k, s.drive);
      cell.style = { ...cell.style, fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: s.jenis === 'benturan' ? WARNA_BENTURAN : WARNA_USUL } } };
      cell.note = teksCatatan(s, oleh);
      ditulis++;
    }
  }
  return { ditulis, terlewat };
}

