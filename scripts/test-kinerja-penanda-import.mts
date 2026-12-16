#!/usr/bin/env npx tsx
// scripts/test-kinerja-penanda-import.mts — regresi pembaca Excel penanda indikator:
// baris data berawalan "Uraian"/"Indikator" tidak boleh dianggap header.
import ExcelJS from 'exceljs';
import { bacaBarisPenanda } from '../lib/kinerja/penanda-import';

let lulus = 0;
const gagal: string[] = [];
function ok(nama: string, syarat: unknown, ket = '') {
  if (syarat) { lulus++; console.log(`  ok  ${nama}`); }
  else { gagal.push(nama); console.log(`FAIL  ${nama}${ket ? ' — ' + ket : ''}`); }
}

function lembar(baris: (string | number)[][]): ExcelJS.Worksheet {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Data');
  for (const b of baris) ws.addRow(b);
  return ws;
}

// A) Header memakai label "Uraian SSK"/"Indikator Renaksi"; data yang berawalan
//    "Uraian" dan "Indikator" harus tetap terbaca.
const hasilA = bacaBarisPenanda(lembar([
  ['Uraian SSK', 'Indikator Renaksi'],
  ['Uraian SSK Kegiatan A', 'Indikator Program A'],
  ['Uraian Biaya', 'Indikator Sub B1'],
  ['Uraian Lain', '12'],
]));
ok('A1 header Uraian SSK/Indikator Renaksi dikenali, 3 baris data terbaca', hasilA.length === 3, JSON.stringify(hasilA));
ok('A2 baris data "Uraian SSK Kegiatan A" tidak dilewati sebagai header',
  hasilA[0]?.nama === 'Uraian SSK Kegiatan A' && hasilA[0]?.indikator === 'Indikator Program A', JSON.stringify(hasilA[0]));
ok('A3 baris data "Uraian Biaya" dan "Indikator Sub B1" tidak dilewati',
  hasilA[1]?.nama === 'Uraian Biaya' && hasilA[1]?.indikator === 'Indikator Sub B1', JSON.stringify(hasilA[1]));
ok('A4 id indikator numerik tetap terbaca', hasilA[2]?.nama === 'Uraian Lain' && hasilA[2]?.indikator === '12', JSON.stringify(hasilA[2]));
ok('A5 nomor baris asli ikut terbaca', hasilA.map(b => b.baris).join(',') === '2,3,4', JSON.stringify(hasilA.map(b => b.baris)));

// B) Header berlabel "Nama Uraian SSK"/"Indikator Renaksi" + judul diulang di tengah:
//    hanya baris yang PERSIS sama dengan header yang dilewati.
const hasilB = bacaBarisPenanda(lembar([
  ['No', 'Nama Uraian SSK', 'Indikator Renaksi'],
  [1, 'Uraian SSK Nyata', 'Indikator Program Nyata'],
  ['No', 'Nama Uraian SSK', 'Indikator Renaksi'],
  [2, 'Uraian Kedua', 'Indikator Kegiatan Kedua'],
]));
ok('B1 kolom A/B tetap dipakai saat header menyebut nama kolom eksplisit', hasilB.length === 2, JSON.stringify(hasilB));
ok('B2 judul yang diulang persis di tengah dilewati', hasilB[1]?.nama === 'Uraian Kedua', JSON.stringify(hasilB[1]));
ok('B3 nomor baris melompati judul berulang', hasilB.map(b => b.baris).join(',') === '2,4', JSON.stringify(hasilB.map(b => b.baris)));

// C) Baris data yang hanya mirip header (prefix, bukan sama persis) tetap dibaca.
const hasilC = bacaBarisPenanda(lembar([
  ['Nama Uraian SSK', 'Indikator Renaksi'],
  ['Nama Uraian SSK Tambahan', 'Indikator Renaksi Tambahan'],
]));
ok('C1 data berawalan label header tetap dibaca', hasilC.length === 1
  && hasilC[0].nama === 'Nama Uraian SSK Tambahan' && hasilC[0].indikator === 'Indikator Renaksi Tambahan', JSON.stringify(hasilC));

// C2) Header tidak di baris pertama: nomor baris tetap mengikuti baris Excel.
const hasilC2 = bacaBarisPenanda(lembar([
  ['Laporan Penanda Indikator'],
  ['Tahun 2026'],
  ['Nama Uraian SSK', 'Indikator Renaksi'],
  ['Uraian SSK Nyata', 'Indikator Renaksi Nyata'],
]));
ok('C2 header di baris 3: data terbaca dengan nomor baris 4', hasilC2.length === 1
  && hasilC2[0].nama === 'Uraian SSK Nyata' && hasilC2[0].baris === 4, JSON.stringify(hasilC2));

// D) Urutan kolom terbalik & baris kosong.
const hasilD = bacaBarisPenanda(lembar([
  ['Indikator', 'Uraian'],
  ['Indikator Program D', 'Uraian Program D'],
  ['', ''],
  ['', 'Uraian Tanpa Indikator'],
]));
ok('D1 kolom terbalik mengikuti header', hasilD[0]?.nama === 'Uraian Program D' && hasilD[0]?.indikator === 'Indikator Program D', JSON.stringify(hasilD[0]));
ok('D2 baris kosong dilewati, baris berisi satu kolom tetap terbaca', hasilD.length === 2 && hasilD[1]?.nama === 'Uraian Tanpa Indikator' && hasilD[1]?.indikator === '', JSON.stringify(hasilD));

// E) Tanpa baris header tetap membaca mulai baris pertama; batas baris dihormati.
const hasilE = bacaBarisPenanda(lembar([
  ['Kegiatan Pertama', 'Program Pertama'],
  ['Kegiatan Kedua', 'Program Kedua'],
  ['Kegiatan Ketiga', 'Program Ketiga'],
]), 2);
ok('E1 tanpa header dibaca mulai baris 1', hasilE[0]?.nama === 'Kegiatan Pertama' && hasilE[0]?.baris === 1, JSON.stringify(hasilE));
ok('E2 batas baris data dihormati', hasilE.length === 2, JSON.stringify(hasilE));

// F) Sel rumus bernilai 0 tidak berubah jadi objek (lewat polosSelExcel).
const wbF = new ExcelJS.Workbook();
const wsF = wbF.addWorksheet('Data');
wsF.addRow(['Uraian SSK', 'Indikator Renaksi']);
wsF.addRow(['Uraian Rumus', { formula: '0+0', result: 0 }]);
const hasilF = bacaBarisPenanda(wsF);
ok('F1 sel rumus bernilai 0 terbaca "0", bukan "[object Object]"', hasilF.length === 1 && hasilF[0].indikator === '0', JSON.stringify(hasilF));

// G) Berkas tanpa header: baris data yang memuat kata "Uraian" dan "Indikator"
//    tidak boleh dianggap header.
const hasilG = bacaBarisPenanda(lembar([
  ['Uraian Pertama', 'Indikator Pertama'],
  ['Uraian Kedua', 'Indikator Kedua'],
]));
ok('G1 tanpa header: baris data berisi Uraian/Indikator tetap terbaca mulai baris 1',
  hasilG.length === 2 && hasilG[0].nama === 'Uraian Pertama' && hasilG[0].indikator === 'Indikator Pertama'
  && hasilG[0].baris === 1, JSON.stringify(hasilG));
const hasilG2 = bacaBarisPenanda(lembar([
  ['Uraian SSK Kegiatan A', 'Indikator Renaksi Program A'],
  ['Uraian SSK Kegiatan B', 'Indikator Renaksi Program B'],
]));
ok('G2 tanpa header: frasa panjang berawalan Uraian/Indikator bukan header',
  hasilG2.length === 2 && hasilG2[1].nama === 'Uraian SSK Kegiatan B' && hasilG2[1].baris === 2, JSON.stringify(hasilG2));

// H) Label header tetap dikenali walau berakhiran titik dua/bintang atau catatan kurung.
const hasilH = bacaBarisPenanda(lembar([
  ['Nama Uraian SSK:', 'Indikator Renaksi *'],
  ['Uraian SSK Nyata', 'Indikator Renaksi Nyata'],
]));
ok('H1 header berakhiran titik dua/bintang dikenali', hasilH.length === 1
  && hasilH[0].nama === 'Uraian SSK Nyata' && hasilH[0].baris === 2, JSON.stringify(hasilH));
const hasilH2 = bacaBarisPenanda(lembar([
  ['Nama Uraian SSK (wajib)', 'Indikator Renaksi (id atau teks)'],
  ['Uraian SSK Nyata', 'Indikator Renaksi Nyata'],
]));
ok('H2 header dengan catatan kurung dikenali', hasilH2.length === 1
  && hasilH2[0].nama === 'Uraian SSK Nyata' && hasilH2[0].baris === 2, JSON.stringify(hasilH2));

console.log(`\n${lulus} lulus, ${gagal.length} gagal`);
if (gagal.length) { console.error(gagal.join('\n')); process.exit(1); }
process.exit(0);
