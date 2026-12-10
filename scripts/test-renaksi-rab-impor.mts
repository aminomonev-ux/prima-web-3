// scripts/test-renaksi-rab-impor.mts — impor berkas ke dokumen RAB + tampilan ringkas (konsep RAB §16, §18).
// Jalankan: npx tsx scripts/test-renaksi-rab-impor.mts [folder-contoh]
//
// A angka & koefisien. B tabel HTML → kisi. C penyusun (bentuk e-budgeting dan bentuk umum). D pembaca berkas
// sungguhan (Excel, HTML, dan PDF buatan uji; jenis dari isi). E tampilan ringkas. F sambungan route & layar.
// K kalibrasi berkas pemilik — hanya bila foldernya ada (bawaan docs/referensi/rab, TIDAK ikut repo: memuat rincian
// anggaran dan NIP). Tiap dokumen di sana tersedia dalam tiga bentuk; ketiganya wajib terbaca IDENTIK.

import { existsSync, readFileSync, readdirSync } from 'node:fs'
import ExcelJS from 'exceljs'
import { jsPDF } from 'jspdf'
import { barisBaru, kelompokkanRab, lipatRab, sidikRab, totalRab, type BarisRab } from '../lib/renaksi/rab'
import {
  BerkasRabError, angkaBerkas, cocokSubKegiatan, kisiDariHtml, koefisienDariTeks, kunciNamaSub, pisahKodeNama, susunRabDariKisi,
} from '../lib/renaksi/rab-impor'
import { bacaBerkasRab, jenisBerkasRab } from '../lib/renaksi/rab-baca-berkas'

let lulus = 0
const gagal: string[] = []
const ok = (n: string, s: unknown, k = '') => {
  if (s) { lulus++; console.log(`  ok  ${n}`) } else { gagal.push(n); console.log(`FAIL  ${n}${k ? ' — ' + k : ''}`) }
}
const tangkap = async (fn: () => unknown) => { try { return await fn() } catch (e) { return e } }
const KOP0 = { judul: '', sumber: '', pagu: null, catatan: null }

// ── A. Angka ──────────────────────────────────────────────────────────────────
console.log('\nA. Angka dan koefisien')
{
  ok('A1 gaya id: titik ribuan, koma desimal', angkaBerkas('3.000.000.000', 'id') === 3e9 && angkaBerkas('2,5', 'id') === 2.5 && angkaBerkas('1.250,75', 'id') === 1250.75 && angkaBerkas('2.500', 'id') === 2500)
  ok('A2 gaya en (PDF e-budgeting): koma ribuan, titik desimal', angkaBerkas('3,000,000,000', 'en') === 3e9 && angkaBerkas('2.5', 'en') === 2.5 && angkaBerkas('1,250.75', 'en') === 1250.75 && angkaBerkas('2,500', 'en') === 2500)
  ok('A3 gaya mesin (Excel): angka JS apa adanya — "2.500" adalah dua setengah', angkaBerkas('2.500', 'mesin') === 2.5 && angkaBerkas('3245627000', 'mesin') === 3245627000 && angkaBerkas('1.250.000', 'mesin') === 1250000)
  ok('A4 pemisah yang berulang selalu ribuan, apa pun gayanya', angkaBerkas('1,250,000', 'id') === 1250000 && angkaBerkas('1.250.000', 'en') === 1250000)
  ok('A5 satu pemisah yang BUKAN ribuan gayanya = desimal walau diikuti tiga digit', angkaBerkas('2,500', 'id') === 2.5 && angkaBerkas('2.500', 'en') === 2.5)
  ok('A6 kosong, teks, dan tanda baca saja → null; "Rp" dan spasi dibuang', angkaBerkas('', 'id') === null && angkaBerkas('Tahun', 'id') === null && angkaBerkas('-', 'id') === null && angkaBerkas('Rp 15.000', 'id') === 15000 && angkaBerkas('0', 'id') === 0)
  ok('A7 koefisien "240 orang x 3 kali" → dua faktor', JSON.stringify(koefisienDariTeks('240 orang x 3 kali', 'id')) === '[{"n":240,"s":"orang"},{"n":3,"s":"kali"}]' && koefisienDariTeks('2,5 rim × 4', 'id')?.[0].n === 2.5)
  ok('A8 yang bukan koefisien → null (teks biasa, faktor nol, lebih dari empat faktor)', koefisienDariTeks('sesuai kebutuhan', 'id') === null && koefisienDariTeks('0 x 3', 'id') === null && koefisienDariTeks('1x2x3x4x5', 'id') === null && koefisienDariTeks('', 'id') === null)
  ok('A9 "01.1.10 - Nama" dipisah kode dan nama; nama ber-tanda-hubung tanpa kode tetap utuh',
    JSON.stringify(pisahKodeNama('.1.10.0001 - Pelayanan dan Penunjang Pelayanan BLUD')) === '{"kode":".1.10.0001","nama":"Pelayanan dan Penunjang Pelayanan BLUD"}'
    && pisahKodeNama('Belanja Obat-Obatan-Obat').kode === '' && pisahKodeNama('Rawat Inap - Jiwa').nama === 'Rawat Inap - Jiwa')
  ok('A10 nama sub kegiatan dibandingkan tanpa bintang penanda dan tanda baca', kunciNamaSub('Pengadaan Obat,, Vaksin *****') === kunciNamaSub('pengadaan obat, vaksin')
    && cocokSubKegiatan({ program: '', kegiatan: '', sub_kegiatan: 'Pelayanan BLUD', kodeSub: '', indikator: '' }, 'Pelayanan BLUD *****') === 'sama'
    && cocokSubKegiatan({ program: '', kegiatan: '', sub_kegiatan: 'Gaji ASN', kodeSub: '', indikator: '' }, 'Pelayanan BLUD') === 'beda' && cocokSubKegiatan(null, 'x') === 'tak-terbaca')
}

// ── B. HTML ───────────────────────────────────────────────────────────────────
console.log('\nB. Tabel HTML → kisi')
const HTML = `<table><tr><td rowspan="3"><img src="https://contoh.invalid/logo.png" onerror="alert(1)"></td><td colspan="6"><b>PROVINSI</b></td></tr>
<tr><td colspan="6">RSJD</td></tr><tr><td colspan="6">RINCIAN ANGGARAN BELANJA</td></tr></table>
<table><tr><td><b>Program</b></td><td colspan="6">01 - PROGRAM UJI</td></tr><tr><td>Kegiatan</td><td colspan="6">01.1.10 - Kegiatan Uji</td></tr>
<tr><td>Indikator Kegiatan</td><td colspan="6">1. Jumlah Layanan</td></tr><tr><td>Sub Kegiatan</td><td>.1.10.0001 - Sub Uji &amp; Penunjang</td></tr></table>
<table><tr><th rowspan="2">Kode Rekening</th><th rowspan="2">Uraian</th><th rowspan="2">Alamat (Khusus Hibah/Bansos)</th><th colspan="3">Rincian Perhitungan</th><th rowspan="2">Jumlah (Rp)</th></tr>
<tr><th>Volume</th><th>Satuan</th><th>Harga Satuan (Rp)</th></tr>
<tr><td>5.1.2</td><td><b>Belanja Barang dan Jasa</b></td><td></td><td></td><td></td><td></td><td>3.250.000</td></tr>
<tr><td>5.1.2.1</td><td>Belanja Barang</td><td></td><td></td><td></td><td></td><td>3.250.000</td></tr>
<tr><td>5.1.2.1.1</td><td>Belanja Barang Pakai Habis</td><td></td><td></td><td></td><td></td><td>3.250.000</td></tr>
<tr><td>5.1.2.1.1.37</td><td>Belanja Obat</td><td></td><td></td><td></td><td></td><td>3.250.000</td></tr>
<tr><td>5.1.2.1.1.37.01</td><td>Jumlah Layanan - Pengadaan obat</td><td></td><td></td><td></td><td></td><td>3.250.000</td></tr>
<tr><td>5.1.2.1.1.37.01.01</td><td>Obat Keras</td><td></td><td>2,5</td><td>Paket</td><td>1000000</td><td>2.500.000</td></tr>
<tr><td>5.1.2.1.1.37.01.02</td><td>Obat&nbsp;Lain<br>nya</td><td>Jl. Uji</td><td>3</td><td></td><td>250000</td><td>750.000</td></tr>
<tr><td colspan="6"></td><td>3.250.000</td></tr></table>
<table><tr><td colspan="5"></td><td>DIREKTUR<br>(NAMA)</td></tr></table>`
const kisiHtml = kisiDariHtml(HTML)
{
  const kepala = kisiHtml.findIndex(b => b[0] === 'Kode Rekening')
  ok('B1 rowspan & colspan diurai: judul dua baris sejajar dengan kolom datanya',
    kepala > 0 && kisiHtml[kepala].join('|') === 'Kode Rekening|Uraian|Alamat (Khusus Hibah/Bansos)|Rincian Perhitungan|||Jumlah (Rp)' && kisiHtml[kepala + 1].join('|') === '|||Volume|Satuan|Harga Satuan (Rp)|',
    JSON.stringify(kisiHtml.slice(kepala, kepala + 2)))
  ok('B2 baris data tepat tujuh sel, tidak bergeser oleh rowspan judul', kisiHtml.filter(b => /^5\./.test(b[0])).every(b => b.length === 7) && kisiHtml[kepala + 2][6] === '3.250.000')
  ok('B3 entitas & <br> jadi teks biasa; tag (termasuk atribut skrip) tidak pernah sampai ke isi sel',
    kisiHtml.some(b => b.includes('Obat Lain nya')) && kisiHtml.some(b => b.includes('.1.10.0001 - Sub Uji & Penunjang')) && !JSON.stringify(kisiHtml).includes('onerror') && !JSON.stringify(kisiHtml).includes('<'))
  ok('B4 tiap <table> punya peta rowspan sendiri: rowspan logo di tabel pertama tidak menggeser tabel kedua', kisiHtml.find(b => b[0] === 'Program')?.[1] === '01 - PROGRAM UJI')
  ok('B5 rentang raksasa dibatasi, tidak menghabiskan memori', kisiDariHtml('<table><tr><td colspan="999999" rowspan="999999">x</td></tr><tr><td>y</td></tr></table>').every(b => b.length <= 60))
}

// ── C. Penyusun ───────────────────────────────────────────────────────────────
console.log('\nC. Penyusun isi dokumen')
{
  const h = susunRabDariKisi(kisiHtml, 'id')
  ok('C1 bentuk e-budgeting dikenali; kop terbaca dengan kode sub kegiatannya dipisah',
    h.bentuk === 'ebudgeting' && h.kop?.sub_kegiatan === 'Sub Uji & Penunjang' && h.kop.kodeSub === '.1.10.0001' && h.kop.kegiatan === 'Kegiatan Uji' && h.kop.program === 'PROGRAM UJI' && h.kop.indikator === '1. Jumlah Layanan', JSON.stringify(h.kop))
  ok('C2 kedalaman kode → tingkat kelompok 1–5; yang bervolume = rincian', h.baris.map(b => `${b.tipe[0]}${b.tingkat}`).join(' ') === 'K1 K2 K3 K4 K5 R1 R1', h.baris.map(b => `${b.tipe[0]}${b.tingkat}`).join(' '))
  ok('C3 rincian membawa rekening akun 6 ruas di atasnya, sebagai teks', h.baris[5].rekening_kode === '5.1.2.1.1.37' && h.baris[5].rekening_nama === 'Belanja Obat')
  ok('C4 "indikator - komponen": komponen jadi nama kelompok, indikatornya di keterangan kelompok — tidak ada yang dibuang',
    h.baris[4].uraian === 'Pengadaan obat' && h.baris[4].keterangan === 'Indikator: Jumlah Layanan' && h.baris[3].uraian === 'Belanja Obat' && h.baris[3].keterangan === null)
  ok('C5 volume berkoma, satuan kosong, dan kolom Alamat terbawa', h.baris[5].volume === 2.5 && h.baris[5].harga_satuan === 1000000 && h.baris[6].satuan === null && h.baris[6].keterangan === 'Alamat: Jl. Uji')
  ok('C6 total hasil baca = total berkas; tanpa peringatan; tiap kelompok = jumlah isinya', h.totalBaca === 3250000 && h.totalBerkas === 3250000 && h.rincian === 2 && h.peringatan.length === 0
    && kelompokkanRab(h.baris).every(k => k.total === 3250000))
  ok('C7 baris tanda tangan di bawah total tidak ikut terbaca', !h.baris.some(b => /DIREKTUR|NAMA/.test(b.uraian)))

  const salah = kisiHtml.map(b => (b[0] === '5.1.2.1.1.37.01.01' ? [...b.slice(0, 6), '9.999.999'] : b[0] === '5.1.2.1' ? [...b.slice(0, 6), '1'] : b))
  const hs = susunRabDariKisi(salah, 'id')
  ok('C8 angka berkas yang tidak cocok DISEBUT (volume × harga, jumlah kelompok), bukan diam-diam dibetulkan',
    hs.peringatan.some(p => /Obat Keras.*volume × harga = 2\.500\.000.*9\.999\.999/.test(p)) && hs.peringatan.some(p => /Kelompok "Belanja Barang".*3\.250\.000.*tertulis 1\b/.test(p)) && hs.totalBaca === 3250000, JSON.stringify(hs.peringatan))
  const bedaTotal = susunRabDariKisi(kisiHtml.map(b => (b[0] === '' && b[6] === '3.250.000' && b.slice(0, 6).every(s => !s) ? [...b.slice(0, 6), '4.000.000'] : b)), 'id')
  ok('C9 total berkas ≠ hasil baca disebut dengan selisihnya', bedaTotal.totalBerkas === 4000000 && bedaTotal.peringatan.some(p => /selisih 750\.000/.test(p)), JSON.stringify(bedaTotal.peringatan))

  const umum = susunRabDariKisi([
    ['RENCANA ANGGARAN BIAYA'], ['Sub Kegiatan', ': Operasional Pelayanan'],
    ['No', 'Uraian', 'Koefisien', 'Volume', 'Satuan', 'Harga Satuan', 'Jumlah', 'Keterangan'],
    ['(1)', '(2)', '(3)', '(4)', '(5)', '(6)', '(7)', '(8)'],
    ['A', 'Media Promosi', '', '', '', '', '1150000', ''],
    ['', 'Leaflet', '240 orang x 3 kali', '720', 'lembar', '1500', '1080000', 'cetak warna'],
    ['', 'Banner', '', '1', 'buah', '45000', '45000', ''],
    ['A.1', 'Sub kelompok', '', '', '', '', '', ''],
    ['', 'Pulpen', '', '10', 'buah', '2500', '25000', ''],
    ['B', 'Konsumsi', '', '', '', '', '', ''],
    ['', 'Snack', '', '40', 'OK', '15000', '600000', ''],
    ['', 'JUMLAH', '', '', '', '', '1750000', ''],
    ['', 'Semarang, 1 Januari', '', '', '', '', '', ''],
  ], 'mesin')
  ok('C10 bentuk umum (RAB kantor): kelompok = baris tanpa volume/harga, tingkat dari nomornya (A = 1, A.1 = 2)',
    umum.bentuk === 'umum' && umum.baris.map(b => `${b.tipe[0]}${b.tingkat}`).join(' ') === 'K1 R1 R1 K2 R1 K1 R1', umum.baris.map(b => `${b.tipe[0]}${b.tingkat}`).join(' '))
  ok('C11 bentuk umum: koefisien terbaca dan menghitung volume, keterangan terbawa, baris nomor kolom & tanda tangan dilewati',
    umum.baris[1].koefisien?.length === 2 && umum.baris[1].volume === 720 && umum.baris[1].keterangan === 'cetak warna' && umum.rincian === 4 && umum.totalBaca === 1750000 && umum.totalBerkas === 1750000 && umum.peringatan.length === 0
    && umum.kop?.sub_kegiatan === 'Operasional Pelayanan', JSON.stringify([umum.peringatan, umum.kop]))
  const e1 = await tangkap(() => susunRabDariKisi([['Nama', 'Alamat'], ['a', 'b']], 'id'))
  const e2 = await tangkap(() => susunRabDariKisi([['Uraian', 'Volume', 'Harga Satuan', 'Jumlah'], ['Hanya judul', '', '', '']], 'id'))
  ok('C12 berkas tanpa tabel rincian, dan tabel tanpa satu pun rincian, ditolak dengan kalimat untuk pemakai',
    e1 instanceof BerkasRabError && /Tabel rincian tidak ditemukan/.test(e1.message) && e2 instanceof BerkasRabError && /tidak ada satu pun rincian/.test(e2.message))
  ok('C13 semua baris hasil masih tanpa uid (layar yang memberi) dan berbentuk baku', h.baris.every(b => b.uid === '') && sidikRab(KOP0, h.baris) === sidikRab(KOP0, h.baris.map(b => ({ ...b }))))
}

// ── D. Pembaca berkas ─────────────────────────────────────────────────────────
console.log('\nD. Pembaca berkas (jenis dari isi)')
{
  ok('D1 jenis dari byte awal, bukan akhiran: PDF, zip (xlsx), HTML, .xls biner lama',
    jenisBerkasRab(Buffer.from('%PDF-1.7\n')) === 'pdf' && jenisBerkasRab(Buffer.from([0x50, 0x4b, 3, 4])) === 'xlsx' && jenisBerkasRab(Buffer.from('﻿  <table width="100%">')) === 'html'
    && jenisBerkasRab(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1])) === 'xls-lama' && jenisBerkasRab(Buffer.from('halo saja')) === null)
  const html = await bacaBerkasRab(Buffer.from(HTML))
  ok('D2 berkas HTML (ekspor e-budgeting ber-akhiran .xls) terbaca', html.jenis === 'html' && html.rincian === 2 && html.totalBaca === 3250000)

  const wb = new ExcelJS.Workbook()
  wb.addWorksheet('Kosong').addRow(['catatan saja'])
  const ws = wb.addWorksheet('RAB')
  for (const b of kisiHtml) ws.addRow(b.map(s => (/^\d{1,3}(\.\d{3})+$/.test(s) ? Number(s.replace(/\./g, '')) : s === '2,5' ? 2.5 : /^\d+$/.test(s) ? Number(s) : s)))
  const xlsx = await bacaBerkasRab(Buffer.from(await wb.xlsx.writeBuffer()))
  ok('D3 Excel: lembar yang memuat tabel rincian yang dipilih (bukan lembar pertama), angka dibaca sebagai angka', xlsx.jenis === 'xlsx' && xlsx.rincian === 2 && xlsx.totalBaca === 3250000 && xlsx.baris[5].volume === 2.5)
  ok('D4 isi dari Excel = isi dari HTML untuk dokumen yang sama', sidikRab(KOP0, xlsx.baris) === sidikRab(KOP0, html.baris) && xlsx.kop?.sub_kegiatan === html.kop?.sub_kegiatan)
  const eLama = await tangkap(() => bacaBerkasRab(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])))
  const eAsing = await tangkap(() => bacaBerkasRab(Buffer.from('bukan berkas apa pun')))
  const eBesar = await tangkap(() => bacaBerkasRab(Buffer.alloc(5 * 1024 * 1024 + 1, 60)))
  ok('D5 .xls biner lama, berkas asing, dan berkas > 5 MB ditolak dengan sebab dan jalan keluarnya',
    eLama instanceof BerkasRabError && /simpan sebagai \.xlsx/.test(eLama.message) && eAsing instanceof BerkasRabError && /tidak dikenali/.test(eAsing.message) && eBesar instanceof BerkasRabError && /5 MB/.test(eBesar.message))

  // PDF buatan uji, meniru tata letak e-budgeting: kode sebaris sendiri di atas uraiannya, angka rata kanan gaya
  // Inggris, judul "Rincian Perhitungan" di atas Volume, rekaman terakhir di halaman kedua, lalu total & tanda tangan.
  const pdf = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' })
  pdf.setFontSize(9)
  const kiri = (s: string, x: number, y: number) => pdf.text(s, x, y)
  const kanan = (s: string, x: number, y: number) => pdf.text(s, x, y, { align: 'right' })
  kiri('RINCIAN ANGGARAN BELANJA', 300, 40)
  ;[['Program', '01 - PROGRAM UJI', 80], ['Kegiatan', '01.1.10 - Kegiatan Uji', 95], ['Indikator Kegiatan', '1. Persentase layanan dan', 110], ['', 'Jumlah Layanan Terpenuhi', 122],
    ['Sub Kegiatan', '.1.10.0001 - Sub Uji & Penunjang', 137]].forEach(([l, v, y]) => { if (l) kiri(l as string, 30, y as number); kiri(v as string, 150, y as number) })
  kiri('Rincian Perhitungan', 520, 196)
  kiri('Kode Rekening', 30, 204); kiri('Uraian', 150, 204); kiri('Alamat (Khusus Hibah/Bansos)', 330, 204); kiri('Jumlah (Rp)', 740, 204)
  kiri('Volume', 480, 212); kiri('Satuan', 540, 212); kiri('Harga Satuan (Rp)', 600, 212)
  ;[['5.1.2', 'Belanja Barang dan Jasa'], ['5.1.2.1', 'Belanja Barang'], ['5.1.2.1.1', 'Belanja Barang Pakai Habis'], ['5.1.2.1.1.37', 'Belanja Obat'], ['5.1.2.1.1.37.01', 'Jumlah Layanan - Pengadaan obat']]
    .forEach(([kode, uraian], i) => { const y = 230 + i * 26; kiri(kode, 30, y); kiri(uraian, 150, y); kanan('3,250,000', 810, y) })
  kiri('5.1.2.1.1.37.01.01', 30, 360); kiri('Obat Keras', 150, 371); kanan('2.5', 515, 371); kiri('Paket', 540, 371); kanan('1,000,000', 690, 371); kanan('2,500,000', 810, 371)
  pdf.addPage()
  kiri('5.1.2.1.1.37.01.02', 30, 60); kiri('Obat Lain', 150, 71); kiri('nya', 150, 82); kiri('Jl. Uji', 330, 71); kanan('3', 515, 71); kanan('250,000', 690, 71); kanan('750,000', 810, 71)
  kanan('3,250,000', 810, 120)
  kiri('DIREKTUR', 150, 160); kiri('(NAMA)', 150, 175)
  const dariPdf = await bacaBerkasRab(Buffer.from(pdf.output('arraybuffer')))
  ok('D6 PDF digital terbaca: isi barisnya = isi dari HTML untuk dokumen yang sama (angka gaya Inggris, kode di atas uraiannya)',
    dariPdf.jenis === 'pdf' && sidikRab(KOP0, dariPdf.baris) === sidikRab(KOP0, html.baris) && dariPdf.totalBaca === 3250000 && dariPdf.totalBerkas === 3250000 && dariPdf.peringatan.length === 0,
    JSON.stringify([dariPdf.baris.map(b => [b.uraian, b.volume, b.satuan, b.harga_satuan, b.keterangan]), dariPdf.peringatan]))
  ok('D7 PDF: kop tidak menelan judul "Rincian Perhitungan", dan kata "Jumlah" di kop tidak dikira judul kolom',
    dariPdf.kop?.sub_kegiatan === 'Sub Uji & Penunjang' && dariPdf.kop.kodeSub === '.1.10.0001' && dariPdf.kop.indikator === '1. Persentase layanan dan Jumlah Layanan Terpenuhi', JSON.stringify(dariPdf.kop))
  ok('D8 PDF: rekaman yang pindah halaman tetap satu, dan teks di bawah baris total (tanda tangan) tidak ikut ke rincian terakhir',
    dariPdf.baris[6].uraian === 'Obat Lain nya' && dariPdf.baris[6].keterangan === 'Alamat: Jl. Uji' && !dariPdf.baris.some(b => /DIREKTUR|NAMA/.test(`${b.uraian}${b.keterangan ?? ''}${b.satuan ?? ''}`)))
  const pindai = new jsPDF(); pindai.rect(20, 20, 100, 100)
  const ePindai = await tangkap(() => bacaBerkasRab(Buffer.from(pindai.output('arraybuffer'))))
  ok('D9 PDF tanpa teks (hasil pindai) ditolak dengan jalan keluarnya', ePindai instanceof BerkasRabError && /hasil pindai/.test(ePindai.message), String(ePindai))
}

// ── E. Tampilan ringkas ───────────────────────────────────────────────────────
console.log('\nE. Tampilan ringkas (melipat tanpa mengubah isi)')
{
  const k = (uraian: string, tingkat: number): BarisRab => ({ ...barisBaru('KELOMPOK', tingkat), uraian })
  const r = (uraian: string, harga: number): BarisRab => ({ ...barisBaru('RINCIAN'), uraian, volume: 1, harga_satuan: harga })
  const D = [k('Pegawai', 1), k('Gaji', 2), k('PNS', 3), r('gaji pns', 100), k('PPPK', 3), r('gaji pppk', 50), r('langsung di Gaji', 7), k('Modal', 1), r('alat', 1000), r('lepas?', 3)]
  ok('E1 Lengkap = tidak dilipat', lipatRab(D, 'lengkap') === null)
  const dekat = lipatRab(D, 'terdekat')!
  ok('E2 "kelompok terdekat": hanya kelompok yang langsung memegang rincian jadi kepala, dinomori berurutan',
    [...dekat.kepala.keys()].map(i => D[i].uraian).join(',') === 'PNS,PPPK,Modal' && [...dekat.kepala.values()].map(v => v.nomor).join('') === 'ABC' && !dekat.tampil[0] && !dekat.tampil[1], JSON.stringify([...dekat.kepala]))
  ok('E3 jumlah kepala "terdekat" = rincian langsungnya saja', dekat.kepala.get(2)?.total === 100 && dekat.kepala.get(4)?.total === 57 && dekat.kepala.get(7)?.total === 1003)
  const campur = [k('Induk', 1), r('milik induk', 9), k('Anak', 2), r('milik anak', 4)]
  ok('E3b kelompok yang memegang rincian langsung DAN anak kelompok: di "terdekat" jumlahnya hanya rincian langsungnya',
    lipatRab(campur, 'terdekat')!.kepala.get(0)?.total === 9 && lipatRab(campur, 'terdekat')!.kepala.get(2)?.total === 4 && lipatRab(campur, 1)!.kepala.get(0)?.total === 13)
  const t1 = lipatRab(D, 1)!, t2 = lipatRab(D, 2)!
  ok('E4 tingkat 1: tiap kepala memuat SELURUH isinya', [...t1.kepala.keys()].map(i => D[i].uraian).join(',') === 'Pegawai,Modal' && t1.kepala.get(0)?.total === 157 && t1.kepala.get(7)?.total === 1003)
  ok('E5 tingkat 2: kelompok yang lebih dangkal tetapi memegang rincian langsung ikut jadi kepala (rinciannya tidak hilang)',
    [...t2.kepala.keys()].map(i => D[i].uraian).join(',') === 'Gaji,Modal' && t2.kepala.get(1)?.total === 157 && t2.kepala.get(7)?.total === 1003)
  ok('E6 semua rincian selalu tampil; isi dokumen tidak diubah', [dekat, t1, t2].every(l => D.every((b, i) => b.tipe !== 'RINCIAN' || l.tampil[i])) && D[2].tingkat === 3)
  let benih = 8122026, beda = 0
  const acak = () => { benih = (benih * 1103515245 + 12345) & 0x7fffffff; return benih / 0x7fffffff }
  for (let n = 0; n < 300; n++) {
    const baris: BarisRab[] = []
    for (let i = 0, banyak = 3 + Math.floor(acak() * 25); i < banyak; i++) baris.push(acak() < 0.35 ? k(`k${i}`, 1 + Math.floor(acak() * 4)) : r(`r${i}`, 1 + Math.floor(acak() * 900)))
    const lepas = kelompokkanRab(baris).find(x => x.indeks < 0)?.total ?? 0
    for (const t of ['terdekat', 1, 2, 3] as const) {
      const l = lipatRab(baris, t)!
      if ([...l.kepala.values()].reduce((a, v) => a + v.total, 0) + lepas !== totalRab(baris)) beda++
    }
  }
  ok('E7 300 dokumen acak × 4 tampilan: jumlah semua kepala (+ rincian tanpa kelompok) selalu = total dokumen', beda === 0, `beda ${beda}`)
}

// ── F. Sambungan ──────────────────────────────────────────────────────────────
console.log('\nF. Route dan layar')
{
  const kode = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^[ \t]*\/\/.*$/gm, '')
  const urut = (teks: string, ...potongan: string[]) => { let p = -1; for (const x of potongan) { p = teks.indexOf(x, p + 1); if (p < 0) return false } return true }
  const rt = kode('app/api/rencana-aksi/rab/impor/route.ts')
  ok('F1 route impor: penjaga modul → izin Ubah menu RAB → batas laju → baru membaca isian', urut(rt, 'await guard()', "tolakKecualiEdit(g.session, 'rab')", 'rencanaAksiRateLimit(', 'await req.formData()'))
  ok('F2 route impor PEMBACA SAJA: tidak mengimpor lapis data RAB dan tidak memanggil simpan/buat', !/renaksi-rab'|simpanRab|buatRab|withTransaction|from '@\/lib\/data\/db'/.test(rt) && rt.includes("eventType: 'RA_RAB_IMPOR'"))
  ok('F3 ukuran diperiksa sebelum berkas dibaca; galat baca dijawab 400 dengan kalimatnya', urut(rt, 'file.size > BATAS_UKURAN_BERKAS_RAB', 'await bacaBerkasRab(') && rt.includes('if (e instanceof BerkasRabError) return NextResponse.json({ ok: false, error: e.message'))
  const md = kode('app/(dashboard)/rencana-aksi/_components/RabImporModal.tsx')
  ok('F4 modal impor berhenti di form: memulangkan baris lewat onMasuk, tidak punya jalur tulis', md.includes('onMasuk(hasil.baris,') && !/apiRab(Simpan|Buat|Final|Hapus)|kirim\(/.test(md))
  ok('F5 sub kegiatan berbeda: tombol Masukkan mati sampai dinyatakan sengaja', md.includes("disabled={!hasil || sibuk || (cocok === 'beda' && !tetapBeda)}"))
  ok('F6 mengganti isi layar yang sudah berisi ditanya dulu', urut(md, 'if (barisDiLayar > 0 && !(await confirmDialog({', 'onMasuk(hasil.baris,'))
  const ed = kode('app/(dashboard)/rencana-aksi/_components/RabEditor.tsx')
  const masuk = ed.slice(ed.indexOf('onMasuk={(dariBerkas, paguBerkas, nama) => {'), ed.indexOf('{tanya && ('))
  ok('F7 editor: hasil impor hanya mengganti isi layar — sasaran, angka kunci, dan "asal" penggabungan tidak disentuh, tiap baris diberi uid',
    masuk.includes('setBaris(dariBerkas.map(b => ({ ...b, uid: uidBaris(), kid: kidBaru() })));') && !/setVersion|setAsal|setDasar|kirim\(|setDokumen/.test(masuk))
  ok('F8 tampilan ringkas: baris yang dilipat tidak digambar, susunan dikunci, tombol tambah & impor hilang',
    ed.includes('{baris.map((b, i) => (lipatan && !lipatan.tampil[i] ? null : (') && ed.includes('const tombolBaris = !mati && !ringkas && (') && urut(ed, 'if (mati || ringkas) return;', "if (e.key !== 'Enter') return;") && ed.includes('{!mati && !ringkas && ('))
  ok('F9 simpanan dari tab sendiri tidak disebut "orang lain"; sesi berakhir punya kalimat sendiri',
    ed.includes('terbaru.dokumen.diubah_oleh === namaSaya') && ed.includes('e.status === 401') && kode('app/(dashboard)/rencana-aksi/ra-client.tsx').includes('namaSaya={username}'))
  ok('F10 pagu Renaksi dimuat ulang saat dokumen dibuka, sesudah simpan, dan saat tab kembali dilihat',
    urut(ed, "document.addEventListener('visibilitychange', lihat);", '[tahun, subProgram, subKegiatan, subNama, jenisDokumen, version]') && ed.includes('if (Date.now() - terakhir < 30_000) return;'))
  // Terbukti di peramban: tiga tekanan Simpan beruntun mengirim tiga PUT — tombol mati lewat state baru berlaku
  // sesudah render berikutnya. Penjaganya ref, dipasang SEBELUM kirim dan dilepas di finally.
  const sp = ed.slice(ed.indexOf('async function simpan(force = false)'), ed.indexOf('async function finalkan()'))
  ok('F11 Simpan dijaga dari kirim ganda lewat ref, bukan hanya tombol yang dimatikan state',
    urut(sp, 'if (!dokumen || sedangKirim.current) return;', 'sedangKirim.current = true;', 'await kirim(id, version, bersih, force)') && /finally \{\s*sedangKirim\.current = false;/.test(sp)
    && sp.includes('if (lanjut) { sedangKirim.current = false; setMenyimpan(false); await simpan(true); return; }'))
}

// ── K. Kalibrasi berkas pemilik ───────────────────────────────────────────────
const folder = process.argv[2] ?? new URL('../docs/referensi/rab', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1').replace(/%20/g, ' ')
if (existsSync(folder)) {
  console.log(`\nK. Kalibrasi berkas pemilik (${folder})`)
  const HARAP: Record<string, { rincian: number; baris: number; total: number; sub: string }> = {
    '1': { rincian: 28, baris: 112, total: 77_145_537_000, sub: 'Pelayanan dan Penunjang Pelayanan BLUD' },
    '2': { rincian: 15, baris: 62, total: 59_126_735_000, sub: 'Penyediaan Gaji dan Tunjangan ASN' },
    '3': { rincian: 3, baris: 8, total: 3_000_000_000, sub: 'Pengadaan Obat, Bahan Habis Pakai, Bahan Medis Habis Pakai,, Vaksin, Makanan dan Minuman di Fasilitas Kesehatan' },
  }
  const dok = (nama: string) => (/^[123]\./.test(nama) ? nama[0] : /^Pelayanan/.test(nama) ? '1' : /^Penyediaan/.test(nama) ? '2' : /^Pengadaan/.test(nama) ? '3' : '')
  const sidik: Record<string, Map<string, string>> = { '1': new Map(), '2': new Map(), '3': new Map() }
  for (const f of readdirSync(folder).sort()) {
    const d = dok(f); if (!d) continue
    const h = await tangkap(() => bacaBerkasRab(readFileSync(`${folder}/${f}`)))
    if (h instanceof Error) { ok(`K ${f.slice(0, 30)} terbaca`, false, h.message); continue }
    const x = h as Awaited<ReturnType<typeof bacaBerkasRab>>
    const e = HARAP[d]
    ok(`K ${x.jenis.padEnd(4)} ${f.slice(0, 26)}: ${e.rincian} rincian, ${e.baris} baris, total pas, tanpa peringatan, sub kegiatan cocok`,
      x.rincian === e.rincian && x.baris.length === e.baris && x.totalBaca === e.total && x.totalBerkas === e.total && x.peringatan.length === 0
      && cocokSubKegiatan(x.kop, e.sub + ' *****') === 'sama' && x.bentuk === 'ebudgeting',
      `${x.rincian}/${x.baris.length}/${x.totalBaca}/${x.totalBerkas} ${x.peringatan[0] ?? ''} sub="${x.kop?.sub_kegiatan}"`)
    sidik[d].set(x.jenis, sidikRab(KOP0, x.baris))
  }
  for (const d of ['1', '2', '3']) {
    const s = sidik[d]
    ok(`K dokumen ${d}: Excel, HTML, dan PDF terbaca IDENTIK sampai isi barisnya (${[...s.keys()].join(', ')})`, s.size === 3 && new Set(s.values()).size === 1)
  }
} else {
  console.log(`\nK. Kalibrasi DILEWATI — folder contoh tidak ada (${folder}). Berkasnya sengaja tidak ikut repo.`)
}

console.log(`\n${lulus} lulus, ${gagal.length} gagal`)
if (gagal.length) { for (const g of gagal) console.log('  GAGAL ' + g); process.exit(1) }
process.exit(0)
