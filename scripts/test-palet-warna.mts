// Regresi pemilih warna isi dokumen (tabel LKJIP/IKI + narasi LKJIP) dan tombol mati tanpa opacity.
// Jalankan: npx tsx scripts/test-palet-warna.mts
import { readFileSync } from 'node:fs';
import { WARNA_STANDAR, kisiTema, latarGelap, normalHex, tambahTerakhir, turunanWarna, BATAS_WARNA_TERAKHIR } from '../lib/shared/palet-warna';
import { blokKeHtml, kotakDari, type TabelCell } from '../lib/lkjip/tabel';

let lulus = 0, gagal = 0;
const cek = (nama: string, ok: boolean, info?: unknown) => {
  if (ok) lulus++; else { gagal++; console.error(`✗ ${nama}`, info ?? ''); }
};
const dekat = (a: string, b: string, toleransi = 2) =>
  [0, 2, 4].every(i => Math.abs(parseInt(a.slice(i, i + 2), 16) - parseInt(b.slice(i, i + 2), 16)) <= toleransi);

// A. Kisi tema = tema Office Word/Excel.
const kisi = kisiTema();
cek('A1 kisi 6 baris × 10 kolom', kisi.length === 6 && kisi.every(b => b.length === 10));
cek('A2 baris atas = warna dasar', kisi[0].map(w => w.hex).join() === 'FFFFFF,000000,E7E6E6,44546A,4472C4,ED7D31,A5A5A5,FFC000,5B9BD5,70AD47');
cek('A3 putih → F2F2F2 D9D9D9 BFBFBF A6A6A6 808080', kisi.slice(1).map(b => b[0].hex).join() === 'F2F2F2,D9D9D9,BFBFBF,A6A6A6,808080', kisi.slice(1).map(b => b[0].hex));
cek('A4 hitam → 808080 595959 404040 262626 0D0D0D', kisi.slice(1).map(b => b[1].hex).join() === '808080,595959,404040,262626,0D0D0D', kisi.slice(1).map(b => b[1].hex));
const biruExcel = ['D9E1F2', 'B4C6E7', '8EA9DB', '305496', '203764'];
cek('A5 biru 4472C4 ≈ turunan Excel (±2 per kanal)', kisi.slice(1).every((b, i) => dekat(b[4].hex, biruExcel[i])), kisi.slice(1).map(b => b[4].hex));
cek('A6 tiap kotak berhex 6 & bernama', kisi.flat().every(w => /^[0-9A-F]{6}$/.test(w.hex) && w.nama.length > 0));
cek('A7 nama turunan menyebut induk', kisi[1][4].nama === 'Biru, lebih terang 80%');
cek('A8 warna standar 10, hex sah', WARNA_STANDAR.length === 10 && WARNA_STANDAR.every(w => /^[0-9A-F]{6}$/.test(w.hex)));
cek('A9 turunanWarna 100/0 = warna itu sendiri', turunanWarna('ED7D31', 100, 0) === 'ED7D31');
cek('A10 hasil palet lolos regex skema sel (fc/bg)', kisi.flat().concat(WARNA_STANDAR).every(w => /^[0-9a-fA-F]{6}$/.test(w.hex)));

// B. normalHex — semua bentuk yang bisa datang dari Tiptap, pemilih peramban, dan ketikan.
const kasus: [string | null | undefined, string | null][] = [
  ['#c00000', 'C00000'], ['C00000', 'C00000'], ['#abc', 'AABBCC'], ['  #0070c0 ', '0070C0'],
  ['rgb(255, 0, 16)', 'FF0010'], ['rgb(256,0,0)', null], ['#12345', null], ['merah', null], ['', null], [null, null], [undefined, null],
];
for (const [m, h] of kasus) cek(`B normalHex(${JSON.stringify(m)}) = ${h}`, normalHex(m) === h, normalHex(m));

// C. Kontras huruf otomatis di atas latar.
cek('C1 hitam gelap', latarGelap('000000'));
cek('C2 putih terang', !latarGelap('FFFFFF'));
cek('C3 kuning muda terang', !latarGelap('FFF2CC'));
cek('C4 biru tua gelap', latarGelap('002060'));

// D. Terakhir dipakai.
cek('D1 baru di depan, tanpa kembar', tambahTerakhir(['A', 'B', 'C'], 'B').join() === 'B,A,C');
cek('D2 dibatasi', tambahTerakhir(Array.from({ length: 20 }, (_, i) => String(i)), 'X').length === BATAS_WARNA_TERAKHIR);

// E. Salinan ke Excel: huruf otomatis di atas latar gelap ditulis putih (Excel tidak membaliknya sendiri).
const rows: TabelCell[][] = [[{ v: 'a', bg: '002060' }, { v: 'b', bg: 'FFF2CC' }, { v: 'c', bg: '002060', fc: 'FFC000' }]];
const html = blokKeHtml(rows, kotakDari(0, 0, 0, 2), (r, c) => rows[r][c].v);
const sel = html.split('<td').slice(1);
cek('E1 latar gelap tanpa warna huruf → putih', /color:#FFFFFF/.test(sel[0]), sel[0]);
cek('E2 latar terang → tanpa warna huruf', !/[^-]color:/.test(sel[1]), sel[1]);
cek('E3 warna huruf sendiri menang', /color:#FFC000/.test(sel[2]) && !/color:#FFFFFF/.test(sel[2]), sel[2]);

// F. Layar memakai SATU pemilih; tombol mati tanpa opacity (tooltip pudar & tertutup tombol baris berikut).
const editor = readFileSync('components/tabel/TabelEditor.tsx', 'utf8');
const narasi = readFileSync('app/(dashboard)/lkjip/[id]/TiptapNarasi.tsx', 'utf8');
const css = readFileSync('components/tabel/tabel-css.ts', 'utf8');
cek('F1 tabel: dua PilihWarna (huruf & latar)', (editor.match(/<PilihWarna jenis="(huruf|latar)"/g) ?? []).length === 2);
cek('F2 tabel: daftar pilihan warna lama hilang', !/aria-label="Warna (huruf|latar sel)" disabled=\{kunciBlok\} value=""/.test(editor) && !editor.includes('WARNA_HURUF'));
cek('F3 tabel: latar gelap → huruf putih di layar', /ef\.bg \? \(latarGelap\(ef\.bg\)/.test(editor));
cek('F4 narasi: PilihWarna menggantikan input type=color', narasi.includes('<PilihWarna jenis="huruf"') && !narasi.includes('type="color"'));
cek('F5 narasi: Otomatis melepas color', narasi.includes("lepasGayaTeks('color')"));
cek('F6 tabel-css: tombol mati tanpa opacity', !/(lk-tabel-tools |lk-cari |lk-tabel-ctl > |lk-taut-bar-aksi )button:disabled \{[^}]*opacity/.test(css));
cek('F7 narasi: tombol aria-disabled tanpa opacity', !/\.lk-tt-btn\[aria-disabled="true"\][^{]*\{[^}]*opacity/.test(narasi));

console.log(`\n${lulus} lulus, ${gagal} gagal`);
process.exit(gagal ? 1 : 0);
