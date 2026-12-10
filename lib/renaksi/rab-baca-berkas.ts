// lib/renaksi/rab-baca-berkas.ts — pembaca berkas impor RAB (server): Excel, HTML ber-akhiran .xls, PDF digital.
// Konsep: docs/konsep/renaksi/CONCEPT-renaksi-rab.md §16. Jenis berkas ditentukan dari ISI (byte awalnya), bukan
// akhiran nama: ekspor e-budgeting berakhiran .xls padahal isinya tabel HTML. Tidak menyentuh basis data.
import ExcelJS from 'exceljs';
import { MAX_SHEETS, sanitize, sheetToGrid } from '@/lib/renaksi/grid';
import { BATAS_BARIS_KISI, BerkasRabError, kisiDariHtml, susunRabDariKisi, type HasilBacaRab } from '@/lib/renaksi/rab-impor';
import { kisiPdfUmum, type ButirPdf } from '@/lib/renaksi/rab-pdf-umum';

export const BATAS_UKURAN_BERKAS_RAB = 5 * 1024 * 1024;
const BATAS_HALAMAN_PDF = 60;

export type JenisBerkasRab = 'xlsx' | 'html' | 'pdf';

export function jenisBerkasRab(buf: Buffer): JenisBerkasRab | 'xls-lama' | null {
  if (buf.subarray(0, 5).toString('latin1') === '%PDF-') return 'pdf';
  if (buf[0] === 0x50 && buf[1] === 0x4b) return 'xlsx';
  if (buf[0] === 0xd0 && buf[1] === 0xcf && buf[2] === 0x11 && buf[3] === 0xe0) return 'xls-lama';
  const awal = buf.subarray(0, 4096).toString('utf8').replace(/^﻿/, '').trimStart().toLowerCase();
  if (awal.startsWith('<') && /<(table|html|!doctype|tr|meta)\b/.test(awal)) return 'html';
  return null;
}

async function kisiDariExcel(buf: Buffer): Promise<string[][]> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf as unknown as ArrayBuffer);
  const lembar = wb.worksheets ?? [];
  if (!lembar.length) throw new BerkasRabError('Berkas Excel ini tidak punya lembar.');
  if (lembar.length > MAX_SHEETS) throw new BerkasRabError(`Berkas punya terlalu banyak lembar (paling banyak ${MAX_SHEETS}).`);
  // Lembar yang paling menyerupai tabel rincian: memuat judul Uraian + Volume/Harga + Jumlah di 60 baris pertama.
  let terbaik: { kisi: string[][]; skor: number } | null = null;
  for (const ws of lembar) {
    const kisi = sheetToGrid(ws).raw;
    const kepala = kisi.slice(0, 60).flat().join(' | ').toLowerCase();
    const skor = ['uraian', 'volume', 'harga satuan', 'jumlah', 'kode rekening', 'satuan'].filter(k => kepala.includes(k)).length;
    if (!terbaik || skor > terbaik.skor) terbaik = { kisi, skor };
  }
  return terbaik!.kisi;
}

type Butir = ButirPdf;
const ANGKA = /^[\d.,]+$/;
const KODE = /^\d+(\.\d+){2,}$/;

async function butirDariPdf(buf: Buffer): Promise<Butir[]> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const doc = await pdfjs.getDocument({ data: new Uint8Array(buf), useSystemFonts: false, verbosity: 0 }).promise;
  if (doc.numPages > BATAS_HALAMAN_PDF) throw new BerkasRabError(`PDF ini ${doc.numPages} halaman; paling banyak ${BATAS_HALAMAN_PDF}.`);
  const butir: Butir[] = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const tinggi = page.getViewport({ scale: 1 }).height;
    for (const it of (await page.getTextContent()).items as { str?: string; transform?: number[]; width?: number; height?: number }[]) {
      const s = sanitize(it.str ?? '', 600);
      if (!s || !it.transform) continue;
      const atas = tinggi - it.transform[5];
      // Halaman disusun bertumpuk di satu sumbu y supaya rekaman yang menyeberang halaman tetap satu rentang.
      butir.push({
        hal: p, x: it.transform[4], x2: it.transform[4] + (it.width ?? 0), y: (p - 1) * 100000 + atas, s,
        h: it.height || Math.abs(it.transform[3]) || 9, atas, bawah: it.transform[5],
      });
    }
  }
  if (butir.length < 12) throw new BerkasRabError('PDF ini tidak memuat teks yang bisa dibaca. Kemungkinan hasil pindai (scan); unggah PDF asli dari sistemnya atau berkas Excel-nya.');
  butir.sort((a, b) => a.y - b.y || a.x - b.x);
  return butir;
}

/**
 * PDF e-budgeting → kisi tujuh kolom; null = PDF ini bukan bentuk itu (dibaca pembaca PDF umum). Pembaca umum tidak
 * cukup untuk bentuk ini: kode rekening dicetak sebaris sendiri di atas uraiannya dan uraian panjang turun beberapa
 * baris. Di sini tiap KODE di tepi kiri membuka satu rekaman; semua teks sampai kode berikutnya miliknya, dan kolomnya
 * ditentukan dari letak judul kolom (angka rata kanan → tepi kanannya).
 */
function kisiEbudgeting(butir: readonly Butir[]): string[][] | null {
  // Judul kolom dicari DI SEKITAR baris "Volume": kata "Jumlah" juga membuka kalimat indikator di kop ("Jumlah Obat …"),
  // dan memakai yang itu menggeser seluruh kolom.
  const hVol = butir.find(b => /^Volume$/i.test(b.s));
  const judul = (re: RegExp) => (hVol ? butir.find(b => re.test(b.s) && Math.abs(b.y - hVol.y) < 40) : undefined);
  const hUraian = judul(/^Uraian$/i), hAlamat = judul(/^Alamat\b/i), hSat = judul(/^Satuan$/i), hHarga = judul(/^Harga Satuan/i), hJml = judul(/^Jumlah\b/i);
  if (!hUraian || !hVol || !hSat || !hHarga || !hJml) return null;
  const yTabel = Math.max(hVol.y, hJml.y, hUraian.y);
  const kodeBadan = butir.filter(b => b.y > yTabel && KODE.test(b.s));
  if (!kodeBadan.length) return null;
  const xKode = Math.min(...kodeBadan.map(b => b.x));
  const jangkar = kodeBadan.filter(b => Math.abs(b.x - xKode) < 4);
  const batasUraian = (hAlamat?.x ?? hVol.x) - 4;

  const diJumlah = (b: Butir) => ANGKA.test(b.s) && b.x >= hJml.x - 2;
  const kisi: string[][] = [];
  // ── Kop: teks di atas tabel, dikenali dari POLA awalnya (label "Kegiatan" dicetak di tengah nilainya yang
  // turun beberapa baris, jadi letaknya tidak bisa dipakai menentukan pemilik baris).
  const baris = new Map<number, Butir[]>();
  // Batas bawah kop = judul kolom PALING ATAS; "Rincian Perhitungan" (judul gabungan di atas Volume) termasuk.
  const yKepala = Math.min(...[hUraian, hVol, hJml, judul(/^Rincian Perhitungan$/i)].filter((b): b is Butir => !!b).map(b => b.y));
  for (const b of butir.filter(x => x.y < yKepala - 2 && x.x > xKode + 60)) {
    const y = Math.round(b.y / 3);
    baris.set(y, [...(baris.get(y) ?? []), b]);
  }
  const kop: Record<string, string[]> = { Program: [], Kegiatan: [], 'Indikator Kegiatan': [], 'Sub Kegiatan': [] };
  let kini: string | null = null;
  for (const y of [...baris.keys()].sort((a, b) => a - b)) {
    const teks = baris.get(y)!.sort((a, b) => a.x - b.x).map(b => b.s).join(' ');
    if (/^\.\d+\.\d+\.\d+\s+-\s/.test(teks)) kini = 'Sub Kegiatan';
    else if (/^\d{1,2}\.\d+\.\d+\s+-\s/.test(teks)) kini = 'Kegiatan';
    else if (/^\d{1,2}\s+-\s/.test(teks)) kini = 'Program';
    else if (/^\d+\.\s/.test(teks)) kini = 'Indikator Kegiatan';
    if (kini) kop[kini].push(teks);
  }
  for (const [label, isi] of Object.entries(kop)) if (isi.length) kisi.push([label, isi.join(' ')]);
  kisi.push(['Kode Rekening', 'Uraian', 'Alamat', 'Volume', 'Satuan', 'Harga Satuan (Rp)', 'Jumlah (Rp)']);

  let total = '';
  jangkar.forEach((k, n) => {
    let milik = butir.filter(b => b !== k && b.y >= k.y - 1 && b.y < (jangkar[n + 1]?.y ?? Infinity) - 1 && b.x > xKode + 40);
    if (n === jangkar.length - 1) {
      // Rekaman terakhir berbatas baris TOTAL: angka kedua di kolom Jumlah. Teks sesudahnya (tanda tangan) dibuang.
      const jml = milik.filter(diJumlah).sort((a, b) => a.y - b.y);
      if (jml[1]) { total = jml[1].s; milik = milik.filter(b => b.y < jml[1].y - 1); }
    }
    const teks = (f: (b: Butir) => boolean, sambung = ' ') => milik.filter(f).map(b => b.s).join(sambung);
    kisi.push([
      k.s,
      teks(b => b.x < batasUraian),
      hAlamat ? teks(b => b.x >= batasUraian && b.x2 < hVol.x - 4 && !ANGKA.test(b.s)) : '',
      teks(b => ANGKA.test(b.s) && b.x2 <= hSat.x + 4 && b.x >= batasUraian, ''),
      teks(b => !ANGKA.test(b.s) && b.x >= hSat.x - 8 && b.x2 < hHarga.x + 12 && b.x >= batasUraian),
      teks(b => ANGKA.test(b.s) && b.x >= hSat.x2 && b.x2 <= hJml.x + 2, ''),
      milik.filter(diJumlah)[0]?.s ?? '',
    ]);
    if (kisi.length > BATAS_BARIS_KISI) throw new BerkasRabError('PDF ini terlalu panjang untuk dibaca.');
  });
  if (total) kisi.push(['', '', '', '', '', '', total]);
  return kisi;
}

export interface HasilBerkasRab extends HasilBacaRab { jenis: JenisBerkasRab }

/** Melempar `BerkasRabError` (pesannya untuk pemakai) bila berkas tidak bisa dibaca sebagai RAB. */
export async function bacaBerkasRab(buf: Buffer): Promise<HasilBerkasRab> {
  if (buf.length > BATAS_UKURAN_BERKAS_RAB) throw new BerkasRabError('Berkas lebih dari 5 MB.');
  const jenis = jenisBerkasRab(buf);
  if (jenis === 'xls-lama') throw new BerkasRabError('Berkas .xls lama (biner) belum bisa dibaca. Buka di Excel, simpan sebagai .xlsx, lalu unggah lagi.');
  if (!jenis) throw new BerkasRabError('Jenis berkas tidak dikenali. Yang bisa dibaca: Excel (.xlsx), ekspor e-budgeting (.xls berisi tabel), dan PDF.');
  if (jenis === 'xlsx') return { jenis, ...susunRabDariKisi(await kisiDariExcel(buf), 'mesin') };
  if (jenis === 'html') return { jenis, ...susunRabDariKisi(kisiDariHtml(buf.toString('utf8').replace(/^﻿/, '')), 'id') };

  const butir = await butirDariPdf(buf);
  const ebudgeting = kisiEbudgeting(butir);
  if (ebudgeting) return { jenis, ...susunRabDariKisi(ebudgeting, 'en') };
  const umum = kisiPdfUmum(butir);
  if (!umum) throw new BerkasRabError('Tabel rincian tidak ditemukan di PDF ini. PDF harus punya judul kolom Uraian, Volume atau Harga Satuan, dan Jumlah.');
  if (umum.kisi.length > BATAS_BARIS_KISI) throw new BerkasRabError('PDF ini terlalu panjang untuk dibaca.');
  const hasil = susunRabDariKisi(umum.kisi, umum.gaya);
  if (umum.ragu) {
    hasil.peringatan.push(`${umum.ragu} baris tanpa nomor dan tanpa angka disambung ke uraian di atasnya. Periksa kalau ada yang sebenarnya judul kelompok.`);
  }
  return { jenis, ...hasil };
}

