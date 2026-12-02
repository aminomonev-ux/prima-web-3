// Regresi tinggi baris tabel (LKJIP & IKI CUSTOM): disimpan `th` di sel, dibaca = terbesar di baris.
// Jalankan: npx tsx scripts/test-lkjip-tinggi-baris.mts
import { readFileSync } from 'node:fs';
import {
  normalizeCell, tinggiBaris, aturTinggiBaris, tinggiBarisWord, jepitTinggiBaris, cmKePx, pxKeCm, sisipBaris, hapusBaris,
  sisipKolom, hapusKolom, urutkanBlok, pasteRange, extractRange, tempelFormat, blokKeHtml, kotakDari, ubahJumlahKepala,
  TINGGI_BARIS_MIN, TINGGI_BARIS_MAKS, type TabelCell, type BentukTabel,
} from '../lib/lkjip/tabel';
import { TabelPayloadSchema } from '../lib/lkjip/schemas';
import { buildTabelXml } from '../lib/lkjip/docgen';
import { susunKisiCetak, bacaTabelCustom } from '../lib/iki/custom';

let lulus = 0, gagal = 0;
const cek = (nama: string, ok: boolean, info?: unknown) => {
  if (ok) lulus++; else { gagal++; console.error(`✗ ${nama}`, info ?? ''); }
};
const sel = (v: string, x: Partial<TabelCell> = {}): TabelCell => ({ v, ...x });
const baris = (...v: string[]) => v.map(s => sel(s));
const bentuk = (rows: TabelCell[][], headerRows = 1): BentukTabel => ({
  kolom: rows[0].map((_, i) => `K${i + 1}`), align: rows[0].map(() => 'left' as const), colWidths: rows[0].map(() => 120), headerRows, rows,
});
const dasar = () => [baris('No', 'Uraian', 'Nilai'), baris('1', 'B', '10'), baris('2', 'A', '20'), baris('3', 'C', '30')];

// A. Aturan dasar.
cek('A1 normalizeCell menyimpan th', normalizeCell({ v: 'x', th: 40 }).th === 40);
cek('A2 normalizeCell menjepit th', normalizeCell({ v: 'x', th: 5 }).th === TINGGI_BARIS_MIN && normalizeCell({ v: 'x', th: 9999 }).th === TINGGI_BARIS_MAKS);
cek('A3 normalizeCell membuang th rusak', normalizeCell({ v: 'x', th: 'tinggi' }).th === undefined && normalizeCell({ v: 'x', th: -3 }).th === undefined);
let r = aturTinggiBaris(dasar(), [1, 3], 50);
cek('A4 semua sel baris kena', r[1].every(c => c.th === 50) && r[3].every(c => c.th === 50));
cek('A5 baris lain utuh (identitas sama)', r[0] === dasar()[0] || (r[0].every(c => c.th === undefined)));
cek('A6 tinggiBaris = terbesar', tinggiBaris([sel('a', { th: 70 }), sel('b', { th: 30 }), sel('c')]) === 70 && tinggiBaris(baris('a', 'b')) === undefined);
r = aturTinggiBaris(r, [1], null);
cek('A7 null = kembali otomatis', r[1].every(c => !('th' in c)) && tinggiBaris(r[3]) === 50);
cek('A8 setter menjepit', tinggiBaris(aturTinggiBaris(dasar(), [1], 2)[1]) === TINGGI_BARIS_MIN);
cek('A9 cm ↔ px bolak-balik', Math.abs(pxKeCm(cmKePx(1.2)) - 1.2) < 1e-9 && jepitTinggiBaris(cmKePx(1)) === Math.round(cmKePx(1)));

// B. Ikut bersama barisnya di semua operasi bentuk (alasan disimpan di sel, bukan larik kedua).
const t = bentuk(aturTinggiBaris(dasar(), [2], 60));
cek('B1 sisip baris di atas → tinggi pindah ke baris 3', tinggiBaris(sisipBaris(t, 1, 1).rows[3]) === 60 && tinggiBaris(sisipBaris(t, 1, 1).rows[1]) === undefined);
cek('B2 hapus baris di atas → tinggi pindah ke baris 1', tinggiBaris(hapusBaris(t, 1, 1).rows[1]) === 60);
cek('B3 sisip kolom → tinggi tetap terbaca', tinggiBaris(sisipKolom(t, 0, 2).rows[2]) === 60);
cek('B4 hapus kolom pertama → tinggi tetap terbaca', tinggiBaris(hapusKolom(t, 0, 0).rows[2]) === 60);
cek('B5 tambah baris kepala → tinggi tetap di barisnya', tinggiBaris(ubahJumlahKepala(t, 2).rows.find(row => row.some(c => c.v === 'A'))) === 60);
const urut = urutkanBlok(t.rows, kotakDari(1, 1, 3, 1), 1, false, 1);
cek('B6 urutkan sebagian kolom: tinggi tetap di posisi baris', 'rows' in urut && !!urut.rows && tinggiBaris(urut.rows[2]) === 60 && urut.rows[2].filter(c => c.th === 60).length === 3, 'rows' in urut ? urut.rows?.map(x => x.map(c => c.th)) : urut);
const klip = extractRange(t.rows, 2, 0, 2, 2);
cek('B7 salin tidak membawa tinggi', klip[0].every(c => c.th === undefined));
const tempel = pasteRange(t.rows, 1, 0, extractRange(t.rows, 3, 0, 3, 2), 3);
cek('B8 tempel ke baris bertinggi mempertahankan tingginya', tinggiBaris(tempel[2]) === 60 && tinggiBaris(tempel[1]) === undefined);
const tempelKe = pasteRange(t.rows, 2, 0, extractRange(t.rows, 1, 0, 1, 2), 3);
cek('B9 tempel ke baris bertinggi: tinggi tujuan tetap', tempelKe[2].every(c => c.th === 60));
const kuas = tempelFormat(t.rows, kotakDari(1, 0, 1, 2), extractRange(t.rows, 2, 0, 2, 2));
cek('B10 kuas format tidak membawa tinggi', tinggiBaris(kuas[1]) === undefined && tinggiBaris(kuas[2]) === 60);

// C. Word: "At least" = terbesar dari teks tegak dan tinggi pemakai.
const payload = { judul: 'Uji', kolom: ['No', 'Uraian', 'Nilai'], align: ['center', 'left', 'right'], colWidths: [60, 300, 140], headerRows: 1, rows: aturTinggiBaris(dasar(), [2], 60) };
const xml = buildTabelXml(payload, 'Arial', 24, 'EDEDED');
const trs = [...(xml.match(/<w:tr>[\s\S]*?<\/w:tr>/g) ?? [])];
cek('C1 baris bertinggi → trHeight 900 atLeast', trs.length === 4 && trs[2].includes('<w:trHeight w:val="900" w:hRule="atLeast"/>'), trs[2]?.slice(0, 160));
cek('C2 baris lain tanpa trHeight', [0, 1, 3].every(i => !trs[i].includes('trHeight')));
const tegak = [[sel('No', { rot: true, th: 20 }), sel('Uraian'), sel('Nilai')]];
cek('C3 teks tegak lebih tinggi menang', tinggiBarisWord(tegak, 1, 11)[0] > 20 * 15);
cek('C4 tinggi pemakai lebih tinggi menang', tinggiBarisWord([[sel('No', { rot: true, th: 400 }), sel('a')]], 1, 11)[0] === 6000);
cek('C5 skema Zod menyimpan th (kunci tak terdaftar dibuang)', TabelPayloadSchema.parse(payload).rows[2][0].th === 60);
cek('C6 skema Zod menolak th di luar batas', !TabelPayloadSchema.safeParse({ ...payload, rows: [[sel('x', { th: 9000 }), sel('y'), sel('z')]] }).success);

// D. Salinan papan klip membawa tinggi untuk Word.
const html = blokKeHtml(payload.rows, kotakDari(1, 0, 2, 2), (rr, cc) => payload.rows[rr][cc].v);
cek('D1 <tr> bertinggi pt', /<tr style="height:45pt">/.test(html) && (html.match(/<tr>/g) ?? []).length === 1, html.slice(0, 300));

// E. IKI CUSTOM: penyusun cetak membawa tinggi per baris (PDF & Excel memakainya).
const custom = bacaTabelCustom({ kolom: ['A', 'B'], align: [], colWidths: [100, 100], headerRows: 1, rows: [baris('A', 'B'), [sel('1', { th: 48 }), sel('2', { th: 48 })], baris('3', '4')] });
const kisi = susunKisiCetak(custom);
cek('E1 kisi IKI membawa tinggiPx', kisi.tinggiPx.length === 3 && kisi.tinggiPx[1] === 48 && kisi.tinggiPx[0] === undefined, kisi.tinggiPx);

// F. Layar: satu pintu tulis, badan tertaut dikecualikan, menu & pegangan terpasang.
const editor = readFileSync('components/tabel/TabelEditor.tsx', 'utf8');
const pdf = readFileSync('lib/iki/export-pdf.ts', 'utf8');
const excel = readFileSync('lib/iki/export-excel.ts', 'utf8');
cek('F1 pegangan & dobel-klik otomatis', editor.includes('className="lk-rowresize" onMouseDown={e => onTinggiDown(ri, e)}') && editor.includes('tinggiOtomatis(barisSasaran(ri))'));
cek('F2 menu Tinggi baris…', editor.includes("kunci: 'tinggi-baris'") && editor.includes("case 'tinggi-baris': void mintaTinggiBaris()"));
// promptDialog bawaannya minimal 4 huruf — "1,5" & kosong (= otomatis) jadi tak bisa diterapkan (ketahuan di peramban).
cek('F2b dialog tinggi menerima isian pendek & kosong', /label: 'Tinggi baris \(cm\)'[^\n]*minLength: 0/.test(editor));
cek('F3 badan tertaut tidak boleh', editor.includes('const bolehTinggi = (ri: number) => !readOnly && !(terkait && ri >= headerRows);'));
cek('F4 tinggi digambar di <tr>', editor.includes('height: tinggiTip?.daftar.includes(ri) ? tinggiTip.px : tinggiBaris(rows[ri])'));
cek('F5 PDF IKI memakai tinggiPx', /kisi\.tinggiPx\[/.test(pdf) && pdf.includes('Math.max(s.rot ? tinggiTegak / s.rs : 0, tinggiAtur)'));
cek('F6 Excel IKI memakai tinggiPx', excel.includes('kisi.tinggiPx.forEach') && excel.includes('px * 0.75'));

console.log(`\n${lulus} lulus, ${gagal} gagal`);
process.exit(gagal ? 1 : 0);
