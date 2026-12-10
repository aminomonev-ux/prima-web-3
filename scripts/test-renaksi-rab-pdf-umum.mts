// scripts/test-renaksi-rab-pdf-umum.mts — impor PDF RAB bentuk umum (konsep RAB §23).
// Jalankan: npx tsx scripts/test-renaksi-rab-pdf-umum.mts
//
// A aturan murni `kisiPdfUmum` dengan butir buatan. B PDF sungguhan: unduhan RAB PRIMA dimasukkan lagi lewat pembaca
// impor — wajib terbaca IDENTIK — dan PDF buatan tangan yang meniru tabel Word. C sambungan pembaca.

import { readFileSync } from 'node:fs'
import { jsPDF } from 'jspdf'
import { bakukanIsi, jumlahRincian, sidikRab, totalRab, type BarisRab } from '../lib/renaksi/rab'
import { OPSI_CETAK_BAWAAN, type DokCetakRab, type OpsiCetakRab } from '../lib/renaksi/rab-cetak'
import { buatPdfRab } from '../lib/renaksi/rab-ekspor'
import { BerkasRabError, peranJudul, susunRabDariKisi, type PeranKolom } from '../lib/renaksi/rab-impor'
import { JUDUL_KOLOM_PDF, kisiPdfUmum, type ButirPdf } from '../lib/renaksi/rab-pdf-umum'
import { bacaBerkasRab } from '../lib/renaksi/rab-baca-berkas'

let lulus = 0
const gagal: string[] = []
const ok = (n: string, s: unknown, k = '') => {
  if (s) { lulus++; console.log(`  ok  ${n}`) } else { gagal.push(n); console.log(`FAIL  ${n}${k ? ' — ' + k : ''}`) }
}
const tangkap = async (fn: () => unknown) => { try { return await fn() } catch (e) { return e } }
const baca = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
const kode = (p: string) => baca(p).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^[ \t]*\/\/.*$/gm, '')
const KOP0 = { judul: '', sumber: '', pagu: null, catatan: null }

const k = (uraian: string, tingkat = 1, keterangan: string | null = null): BarisRab =>
  ({ uid: '', tipe: 'KELOMPOK', tingkat, uraian, rekening_kode: null, rekening_nama: null, koefisien: null, volume: null, satuan: null, harga_satuan: null, keterangan })
const r = (uraian: string, volume: number | null, harga: number | null, x: Partial<BarisRab> = {}): BarisRab =>
  ({ uid: '', tipe: 'RINCIAN', tingkat: 1, uraian, rekening_kode: null, rekening_nama: null, koefisien: null, volume, satuan: 'buah', harga_satuan: harga, keterangan: null, ...x })

// ── Butir buatan: halaman A4 tegak (842 pt), huruf 8 pt, lebar huruf ±4,2 pt. `kanan` = angka rata kanan di x itu.
const TINGGI = 842
const LEBAR_HURUF = 4.2
const butir = (hal: number, x: number, atas: number, s: string, kanan = false, h = 8): ButirPdf => {
  const lebar = s.length * LEBAR_HURUF
  return { hal, x: kanan ? x - lebar : x, x2: kanan ? x : x + lebar, y: (hal - 1) * 100000 + atas, h, s, atas, bawah: TINGGI - atas }
}
// Kolom tabel buatan: No 40 · Uraian 60 · Volume (kanan 300) · Satuan 310 · Harga (kanan 420) · Jumlah (kanan 520).
const kepala = (hal: number, atas: number, bernomor = true): ButirPdf[] => [
  ...(bernomor ? [butir(hal, 36, atas, 'No')] : []), butir(hal, 120, atas, 'Uraian'), butir(hal, 270, atas, 'Volume'), butir(hal, 310, atas, 'Satuan'),
  butir(hal, 372, atas, 'Harga Satuan'), butir(hal, 480, atas, 'Jumlah'),
]
const baris = (hal: number, atas: number, no: string, uraian: string, vol: string, sat: string, harga: string, jml: string): ButirPdf[] => [
  ...(no ? [butir(hal, 38, atas, no)] : []), ...(uraian ? [butir(hal, 60, atas, uraian)] : []), ...(vol ? [butir(hal, 300, atas, vol, true)] : []),
  ...(sat ? [butir(hal, 310, atas, sat)] : []), ...(harga ? [butir(hal, 420, atas, harga, true)] : []), ...(jml ? [butir(hal, 520, atas, jml, true)] : []),
]
const isiKisi = (b: ButirPdf[]) => { const h = kisiPdfUmum(b); return h ? { ...h, data: h.kisi.slice(h.kisi.findIndex(x => x.includes('Uraian')) + 2) } : null }

// ── A. Aturan murni ───────────────────────────────────────────────────────────
console.log('A. Butir → kisi')
{
  ok('A1 judul kolom yang ditulis ke kisi dikenali balik penyusun impor sebagai peran yang sama',
    (Object.keys(JUDUL_KOLOM_PDF) as PeranKolom[]).every(p => peranJudul(JUDUL_KOLOM_PDF[p]) === p))

  const dasar = [
    butir(1, 200, 60, 'RENCANA ANGGARAN BIAYA'), butir(1, 31, 100, 'Program'), butir(1, 109, 100, ': 01 - UJI PROGRAM YANG NAMANYA'),
    butir(1, 109, 110, 'PANJANG'), butir(1, 31, 122, 'Sub Kegiatan'), butir(1, 109, 122, ': 1.02.01 - UJI Sub'),
    ...kepala(1, 160),
    ...baris(1, 180, 'A', 'Media Promosi', '', '', '', '1.980.000'),
    ...baris(1, 197, '1', 'Leaflet kesehatan jiwa untuk', '720', 'lembar', '1.500', '1.080.000'),
    butir(1, 60, 206, 'pengunjung poliklinik'),
    ...baris(1, 223, '2', 'Banner', '2', 'buah', '450.000', '900.000'),
    ...baris(1, 240, '', 'JUMLAH', '', '', '', '1.980.000'),
    butir(1, 400, 290, 'Semarang, 8 Desember 2044'), butir(1, 420, 340, 'dr. Uji'),
  ]
  const h = isiKisi(dasar)!
  ok('A2 baris bernomor atau berangka membuka baris; garis tanpa keduanya disambung ke uraian di atasnya',
    h.data.length === 4 && h.data[1].join('|') === '1|Leaflet kesehatan jiwa untuk pengunjung poliklinik|720|lembar|1.500|1.080.000' && h.ragu === 0, JSON.stringify(h.data))
  ok('A3 baris penutup JUMLAH mengakhiri tabel: tanda tangan di bawahnya tidak ikut', h.data.at(-1)!.join('|') === '|JUMLAH||||1.980.000' && !JSON.stringify(h.kisi).includes('Uji"]'))
  ok('A4 kop di atas tabel terbaca, nilai yang turun baris disambung ke labelnya',
    h.kisi.some(x => x[0] === 'Program' && x[1] === ': 01 - UJI PROGRAM YANG NAMANYA PANJANG') && h.kisi.some(x => x[0] === 'Sub Kegiatan' && x[1] === ': 1.02.01 - UJI Sub'), JSON.stringify(h.kisi.slice(0, 4)))
  const susun = susunRabDariKisi(h.kisi, h.gaya)
  ok('A5 kisinya disusun penyusun impor yang sama: kelompok A + 2 rincian, total = total berkas, kop sub kegiatan terbaca',
    susun.bentuk === 'umum' && susun.baris.map(b => b.tipe[0]).join('') === 'KRR' && susun.totalBaca === 1_980_000 && susun.totalBerkas === 1_980_000
    && susun.kop?.sub_kegiatan === 'UJI Sub' && susun.kop.kodeSub === '1.02.01' && susun.peringatan.length === 0, JSON.stringify([susun.kop, susun.peringatan]))

  // Judul bertumpuk dan judul gabungan.
  const tumpuk = [
    butir(1, 36, 160, 'NO'), butir(1, 110, 160, 'URAIAN KEGIATAN'), butir(1, 330, 152, 'RINCIAN'), butir(1, 270, 166, 'VOLUME'), butir(1, 310, 166, 'SATUAN'),
    butir(1, 385, 162, 'HARGA'), butir(1, 383, 171, 'SATUAN'), butir(1, 392, 180, '(Rp)'), butir(1, 472, 160, 'JUMLAH (Rp)'),
    butir(1, 38, 192, '(1)'), butir(1, 130, 192, '(2)'), butir(1, 280, 192, '(3)'), butir(1, 320, 192, '(4)'), butir(1, 392, 192, '(5)'), butir(1, 490, 192, '(6)'),
    ...baris(1, 210, '1', 'Snack', '40', 'OK', '15.000', '600.000'),
  ]
  const ht = isiKisi(tumpuk)!
  ok('A6 "HARGA" di atas "SATUAN" = satu kolom Harga Satuan, bukan kolom Satuan kedua; judul gabungan "RINCIAN" bukan kolom',
    ht.kisi.find(x => x.includes('Uraian'))!.join('|') === 'No|Uraian|Volume|Satuan|Harga Satuan|Jumlah' && ht.data.length === 1 && ht.data[0].join('|') === '1|Snack|40|OK|15.000|600.000', JSON.stringify(ht.kisi))

  // Tanpa kolom No: judul kelompok hanya bisa dikenali dari jaraknya.
  const tanpaNo = (celahJudul: number) => [
    ...kepala(1, 160, false),
    ...baris(1, 180, '', 'Belanja Bahan', '', '', '', ''),
    ...baris(1, 197, '', 'Kertas', '10', 'rim', '50.000', '500.000'),
    ...baris(1, 197 + celahJudul, '', 'Belanja Jasa', '', '', '', ''),
    ...baris(1, 197 + celahJudul + 17, '', 'Honor', '2', 'OJ', '300.000', '600.000'),
  ]
  const jelas = isiKisi(tanpaNo(17))!, rapat = isiKisi(tanpaNo(9.5))!, tanggung = isiKisi(tanpaNo(10.6))!
  ok('A7 garis tanpa nomor & tanpa angka yang berjarak jelas dari atasnya = baris sendiri (judul kelompok)',
    jelas.data.map(x => x[0]).join('|') === 'Belanja Bahan|Kertas|Belanja Jasa|Honor' && jelas.ragu === 0, JSON.stringify(jelas.data))
  ok('A8 yang rapat ke atasnya = lanjutan uraian; yang jaraknya tanggung tetap lanjutan tetapi DIHITUNG ragu',
    rapat.data.map(x => x[0]).join('|') === 'Belanja Bahan|Kertas Belanja Jasa|Honor' && rapat.ragu === 0 && tanggung.data.length === 3 && tanggung.ragu === 1, JSON.stringify([rapat.data, rapat.ragu, tanggung.ragu]))

  // Sel rata tengah: uraian baris pertama dicetak di atas garis berangka.
  const tengah = [
    ...kepala(1, 160),
    ...baris(1, 185, '1', '', '2', 'buah', '450.000', '900.000'), butir(1, 60, 180.5, 'Banner promosi'), butir(1, 60, 189.5, 'ukuran besar'),
    butir(1, 60, 207, 'Leaflet kesehatan'), ...baris(1, 211.5, '2', '', '720', 'lembar', '1.500', '1.080.000'), butir(1, 60, 216, 'jiwa'),
  ]
  const hm = isiKisi(tengah)!
  ok('A9 garis berangka tanpa uraian mengambil garis lepas di atasnya — dipisah di celah terlebar, bukan diberikan ke baris sebelumnya',
    hm.data.length === 2 && hm.data[0][1] === 'Banner promosi ukuran besar' && hm.data[1][1] === 'Leaflet kesehatan jiwa' && hm.data[1][2] === '720', JSON.stringify(hm.data))

  // Tabel rapat (tanpa jarak antarbaris) bersel rata tengah: garis lepas di antara dua garis berangka dibagi di celah terlebar.
  const tengahRapat = isiKisi([
    ...kepala(1, 160),
    butir(1, 60, 180.5, 'Banner promosi'), ...baris(1, 185, '1', '', '2', 'buah', '450.000', '900.000'), butir(1, 60, 189.5, 'ukuran besar'),
    butir(1, 60, 198.5, 'Leaflet kesehatan'), ...baris(1, 203, '2', '', '720', 'lembar', '1.500', '1.080.000'), butir(1, 60, 207.5, 'jiwa'),
  ])!
  ok('A9b tabel rapat bersel rata tengah: garis lepas sesudah baris 1 yang lebih dekat ke garis berangka berikutnya menjadi awal uraian baris 2',
    tengahRapat.data.length === 2 && tengahRapat.data[0][1] === 'Banner promosi ukuran besar' && tengahRapat.data[1][1] === 'Leaflet kesehatan jiwa', JSON.stringify(tengahRapat.data))

  // Dua halaman: judul diulang, kaki halaman, baris yang menyeberang halaman, dan baris kembar di dua halaman.
  const duaHal = [
    ...kepala(1, 160), ...baris(1, 180, '1', 'Snack', '40', 'OK', '15.000', '600.000'), ...baris(1, 197, '2', 'Makan siang rapat koordinasi', '40', 'OK', '35.000', '1.400.000'),
    butir(1, 28, 826, 'PRIMA - RENCANA AKSI - RAB'), butir(1, 510, 826, 'Halaman 1 dari 2'),
    ...kepala(2, 40), butir(2, 60, 57, 'lintas bidang'), ...baris(2, 180, '1', 'Snack', '40', 'OK', '15.000', '600.000'),
    butir(2, 28, 826, 'PRIMA - RENCANA AKSI - RAB'), butir(2, 510, 826, 'Halaman 2 dari 2'),
  ]
  const h2 = isiKisi(duaHal)!
  ok('A10 judul kolom yang diulang di halaman berikutnya dan kaki halaman dibuang; uraian yang menyeberang halaman disambung — di tabel bernomor tanpa ragu',
    h2.data.length === 3 && h2.data[1][1] === 'Makan siang rapat koordinasi lintas bidang' && h2.ragu === 0 && !JSON.stringify(h2.data).includes('Halaman') && !JSON.stringify(h2.data).includes('Uraian'), JSON.stringify(h2.data))
  const duaHalTanpaNo = isiKisi([
    ...kepala(1, 160, false), ...baris(1, 180, '', 'Makan siang rapat koordinasi', '40', 'OK', '35.000', '1.400.000'),
    ...kepala(2, 40, false), butir(2, 60, 57, 'lintas bidang'), ...baris(2, 197, '', 'Snack', '40', 'OK', '15.000', '600.000'),
  ])!
  ok('A10b tabel TANPA kolom nomor: garis lepas di awal halaman berikutnya tetap disambung, tetapi dihitung ragu (bisa saja judul kelompok)',
    duaHalTanpaNo.data.length === 2 && duaHalTanpaNo.data[0][0] === 'Makan siang rapat koordinasi lintas bidang' && duaHalTanpaNo.ragu === 1, JSON.stringify([duaHalTanpaNo.data, duaHalTanpaNo.ragu]))
  const patahRp = isiKisi([
    butir(1, 36, 160, 'NO'), butir(1, 110, 160, 'URAIAN KEGIATAN'), butir(1, 270, 166, 'VOLUME'), butir(1, 310, 166, 'SATUAN'),
    butir(1, 392, 158, 'HARGA'), butir(1, 380, 167, 'SATUAN (Rp)'), butir(1, 472, 160, 'JUMLAH (Rp)'),
    ...baris(1, 190, '1', 'Snack', '40', 'OK', '15.000', '600.000'),
    butir(2, 36, 40, 'NO'), butir(2, 110, 40, 'URAIAN KEGIATAN'), butir(2, 270, 46, 'VOLUME'), butir(2, 310, 46, 'SATUAN'),
    butir(2, 392, 38, 'HARGA'), butir(2, 380, 47, 'SATUAN (Rp)'), butir(2, 472, 40, 'JUMLAH (Rp)'),
    ...baris(2, 70, '2', 'Makan', '40', 'OK', '35.000', '1.400.000'),
  ])!
  ok('A10c judul yang patah jadi "HARGA" / "SATUAN (Rp)" tetap satu judul Harga Satuan, dan ulangannya di halaman 2 tidak menempel ke isi',
    patahRp.kisi.find(x => x.includes('Uraian'))!.join('|') === 'No|Uraian|Volume|Satuan|Harga Satuan|Jumlah' && patahRp.data.map(x => x.join('|')).join(' ; ') === '1|Snack|40|OK|15.000|600.000 ; 2|Makan|40|OK|35.000|1.400.000', JSON.stringify(patahRp.kisi))
  ok('A11 baris yang isinya sama persis di letak yang sama pada dua halaman (di tengah halaman) TIDAK dianggap kepala/kaki halaman', h2.data[0].join('|') === '1|Snack|40|OK|15.000|600.000' && h2.data[2].join('|') === '1|Snack|40|OK|15.000|600.000')

  // Batas kolom dari celah badan tabel, bukan dari lebar judul.
  const lebar = [
    ...kepala(1, 160),
    ...baris(1, 180, 'A', 'Judul kelompok yang panjang sekali sampai melewati kolom volume dan satuan', '', '', '', '12.345.678.900'),
    ...baris(1, 197, '1', 'Sewa', '1.250,75', 'm2', '9.876.543', '12.345.678.900'),
  ]
  const hl = isiKisi(lebar)!
  ok('A12 angka lebar tetap di kolomnya sendiri; judul kelompok yang melebar ke kanan tetap satu sel uraian',
    hl.data[0].join('|') === 'A|Judul kelompok yang panjang sekali sampai melewati kolom volume dan satuan||||12.345.678.900' && hl.data[1].join('|') === '1|Sewa|1.250,75|m2|9.876.543|12.345.678.900', JSON.stringify(hl.data))

  const inggris = isiKisi([...kepala(1, 160), ...baris(1, 180, '1', 'Snack', '40', 'OK', '15,000', '600,000'), ...baris(1, 197, '2', 'Sewa', '1.5', 'hari', '1,250,000', '1,875,000')])!
  ok('A13 gaya angka dikenali dari berkasnya: 1,250,000 = Inggris, 1.250.000 = Indonesia (bawaan)', inggris.gaya === 'en' && h.gaya === 'id'
    && susunRabDariKisi(inggris.kisi, inggris.gaya).totalBaca === 2_475_000)

  ok('A14 tanpa judul kolom yang dikenal, atau judul tanpa badan tabel: null (bukan kisi kosong)',
    kisiPdfUmum([butir(1, 60, 100, 'Surat pengantar'), butir(1, 60, 120, 'Jumlah peserta 40 orang')]) === null && kisiPdfUmum(kepala(1, 160)) === null)
  const uraianMiripJudul = isiKisi([...kepala(1, 160), ...baris(1, 180, '1', 'Harga sewa gedung', '1', 'hari', '500.000', '500.000'), ...baris(1, 197, '2', 'Jumlah peserta', '40', 'orang', '10.000', '400.000')])!
  ok('A15 baris pertama yang uraiannya mirip judul kolom ("Harga sewa …") tetap baris isi, bukan lanjutan kepala',
    uraianMiripJudul.data.length === 2 && uraianMiripJudul.data[0][1] === 'Harga sewa gedung' && susunRabDariKisi(uraianMiripJudul.kisi, 'id').baris[0].uraian === 'Harga sewa gedung', JSON.stringify(uraianMiripJudul.data))
}

// ── B. PDF sungguhan ──────────────────────────────────────────────────────────
console.log('\nB. PDF sungguhan')
const DOK: DokCetakRab = { id: 1, tahun: 2044, program: 'UJI PROGRAM PENUNJANG URUSAN PEMERINTAHAN DAERAH PROVINSI YANG NAMANYA PANJANG SEKALI SAMPAI TURUN BARIS', kegiatan: 'UJI Kegiatan', sub_kegiatan: 'UJI Sub Kegiatan', judul: 'Saksi Ahli', jenis: 'MURNI', sumber: 'BLUD', pagu: 2_000_000, status: 'DRAFT', catatan: null }
const ISI = bakukanIsi([
  r('Lepas di atas', 2, 1000),
  k('Media Promosi'), r('Leaflet kesehatan jiwa untuk pengunjung poliklinik dan keluarga pasien rawat inap serta rawat jalan', null, 1500, { koefisien: [{ n: 240, s: 'orang' }, { n: 3, s: 'kali' }], satuan: 'lembar', keterangan: 'cetak warna dua sisi kertas art paper', rekening_kode: '5.1.02.01.01.0026', rekening_nama: 'Belanja Cetak' }),
  r('Banner', 1, 45000, { rekening_kode: '5.1.02.01.01.0026', rekening_nama: 'Belanja Cetak' }),
  k('Sub kelompok', 2, 'Indikator: Uji'), r('Pulpen', 2.5, 2500), r('Belum lengkap', null, null, { satuan: null }),
  k('Konsumsi'), r('Snack', 40, 15000, { satuan: 'OK', rekening_nama: 'Makan minum rapat' }), r('Harga sewa gedung pertemuan', 1, 1_250_000, { satuan: 'hari' }),
])
const pdfBuf = async (isi: readonly BarisRab[], opsi: Partial<OpsiCetakRab> = {}) => {
  const pdf = await buatPdfRab(DOK, isi, { ...OPSI_CETAK_BAWAAN, ...opsi }, '1.02.01')
  return { buf: Buffer.from(pdf.output('arraybuffer')), halaman: pdf.getNumberOfPages() }
}
/** Dokumen acak berlapis: kelompok 1–4 tingkat, rincian lengkap/berkoefisien/belum lengkap, sebagian berekening & berketerangan. */
function acak(benih: number, banyak?: number): BarisRab[] {
  let s = benih
  const a = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff }
  const isi: BarisRab[] = []
  let tingkat = 0
  const n = banyak ?? 4 + Math.floor(a() * 22)
  for (let i = 0; i < n; i++) {
    if (a() < 0.3 || (i === 0 && a() < 0.8)) {
      tingkat = Math.max(1, Math.min(4, tingkat + (a() < 0.45 ? 1 : a() < 0.5 ? 0 : -1)))
      isi.push(k(`Kelompok ${benih}-${i}${a() < 0.3 ? ' dengan nama yang cukup panjang supaya turun ke baris kedua di kolom uraian' : ''}`, tingkat, a() < 0.2 ? `Indikator: uji ${i}` : null))
    } else {
      const jenis = a()
      const lain: Partial<BarisRab> = a() < 0.35 ? { rekening_kode: `5.1.02.0${1 + Math.floor(a() * 3)}`, rekening_nama: a() < 0.7 ? 'Belanja Uji' : null } : {}
      const ekor = a() < 0.25 ? ' untuk kegiatan sosialisasi kesehatan jiwa masyarakat tingkat provinsi tahun 2044' : ''
      if (jenis < 0.12) isi.push(r(`Belum lengkap ${i}`, null, null, { satuan: null }))
      else if (jenis < 0.3) isi.push(r(`Berkoefisien ${i}${ekor}`, null, 1000 + Math.floor(a() * 90000), { koefisien: [{ n: 1 + Math.floor(a() * 1500), s: 'orang' }, { n: Math.round((0.5 + a() * 9) * 100) / 100, s: 'kali' }], ...lain }))
      else isi.push(r(`Rincian ${i}${ekor}`, Math.round(a() * 50000) / 100, Math.floor(a() * 2_000_000), { satuan: a() < 0.2 ? null : 'OK', keterangan: a() < 0.15 ? 'catatan uji yang agak panjang supaya turun baris' : null, ...lain }))
    }
  }
  return bakukanIsi(isi)
}
{
  const { buf } = await pdfBuf(ISI)
  const h = await bacaBerkasRab(buf)
  ok('B1 PDF unduhan RAB PRIMA terbaca lagi IDENTIK: tingkat, koefisien, rekening, keterangan, uraian yang turun baris, rincian belum lengkap',
    h.jenis === 'pdf' && h.bentuk === 'umum' && sidikRab(KOP0, h.baris) === sidikRab(KOP0, ISI) && h.peringatan.length === 0,
    JSON.stringify([h.peringatan, h.baris.map(b => [b.tipe[0], b.tingkat, b.uraian, b.volume, b.harga_satuan, b.rekening_kode, b.rekening_nama, b.keterangan])]))
  ok('B2 kop PDF terbaca (nama program yang turun baris ikut utuh); total berkas = hasil baca',
    h.kop?.sub_kegiatan === 'UJI Sub Kegiatan' && h.kop.kodeSub === '1.02.01' && h.kop.program === DOK.program && h.totalBerkas === totalRab(ISI) && h.totalBaca === totalRab(ISI), JSON.stringify(h.kop))

  const ttd = await bacaBerkasRab((await pdfBuf(ISI, { kertas: 'F4', direktur: { nama: 'dr. Uji Direktur', jabatan: 'DIREKTUR', pangkat: 'Pembina', nip: '19' } })).buf)
  ok('B3 kertas F4 + tanda tangan Direktur: isi tetap identik, blok tanda tangan tidak terbaca sebagai baris', sidikRab(KOP0, ttd.baris) === sidikRab(KOP0, ISI) && ttd.peringatan.length === 0)
  const polos = await bacaBerkasRab((await pdfBuf(ISI, { koefisien: false, rekening: false, keterangan: false })).buf)
  ok('B4 unduhan tanpa kolom tambahan: susunan & total sama, hanya isi kolom yang dimatikan yang tidak ada',
    polos.totalBaca === totalRab(ISI) && polos.baris.map(b => `${b.tipe[0]}${b.tingkat}`).join('') === ISI.map(b => `${b.tipe[0]}${b.tingkat}`).join('') && polos.baris[2].volume === 720 && polos.baris[2].koefisien === null && polos.baris[2].rekening_kode === null,
    JSON.stringify(polos.baris[2]))

  // Semua ragam kolom × kertas: judul kolom tidak boleh patah di tengah kata, dan susunan + total harus sama.
  let ragamSalah = ''
  const bentuk = ISI.map(b => `${b.tipe[0]}${b.tingkat}`).join('')
  for (const kertas of ['A4', 'F4'] as const) for (const koefisien of [true, false]) for (const rekening of [true, false]) for (const keterangan of [true, false]) {
    const { buf: b } = await pdfBuf(ISI, { kertas, koefisien, rekening, keterangan })
    const hr = await tangkap(() => bacaBerkasRab(b)) as Awaited<ReturnType<typeof bacaBerkasRab>> | Error
    const nama = `${kertas}${koefisien ? ' +koefisien' : ''}${rekening ? ' +rekening' : ''}${keterangan ? ' +keterangan' : ''}`
    if (hr instanceof Error) ragamSalah ||= `${nama}: ${hr.message}`
    else if (hr.totalBaca !== totalRab(ISI) || hr.baris.map(x => `${x.tipe[0]}${x.tingkat}`).join('') !== bentuk || hr.baris[2].harga_satuan !== 1500 || hr.baris[8].satuan !== 'OK' || hr.peringatan.length) {
      ragamSalah ||= `${nama}: total ${hr.totalBaca}, ${JSON.stringify(hr.peringatan)}, ${JSON.stringify(hr.baris[2])}`
    }
  }
  ok('B4b 16 ragam unduhan (A4/F4 × koefisien × rekening × keterangan): judul kolom tidak patah di tengah kata, susunan & total terbaca sama', !ragamSalah, ragamSalah)

  let beda = '', dicoba = 0
  for (let benih = 301; benih <= 340 && !beda; benih++) {
    const isi = acak(benih)
    if (!isi.some(b => b.tipe === 'RINCIAN' && jumlahRincian(b) != null)) continue
    dicoba++
    const hb = await bacaBerkasRab((await pdfBuf(isi, { kertas: benih % 2 ? 'A4' : 'F4' })).buf)
    if (sidikRab(KOP0, hb.baris) !== sidikRab(KOP0, isi)) {
      const i = isi.findIndex((b, n) => JSON.stringify({ ...b, uid: '' }) !== JSON.stringify({ ...hb.baris[n], uid: '' }))
      beda = `benih ${benih} baris ${i}: ${JSON.stringify(hb.baris[i])} ≠ ${JSON.stringify(isi[i])}`
    } else if (hb.totalBaca !== totalRab(isi) || hb.peringatan.length) beda = `benih ${benih}: ${JSON.stringify(hb.peringatan)}`
  }
  ok(`B5 ${dicoba} dokumen acak: unduh PDF → impor → isi identik, tanpa peringatan`, !beda && dicoba >= 30, beda)

  let bedaPanjang = '', halamanTerbanyak = 0
  for (const benih of [401, 402, 403]) {
    const isi = acak(benih, 140)
    const { buf: b2, halaman } = await pdfBuf(isi)
    halamanTerbanyak = Math.max(halamanTerbanyak, halaman)
    const hb = await bacaBerkasRab(b2)
    if (sidikRab(KOP0, hb.baris) !== sidikRab(KOP0, isi) && !bedaPanjang) {
      const i = isi.findIndex((b, n) => JSON.stringify({ ...b, uid: '' }) !== JSON.stringify({ ...hb.baris[n], uid: '' }))
      bedaPanjang = `benih ${benih} (${halaman} hal) baris ${i}/${isi.length} vs ${hb.baris.length}: ${JSON.stringify(hb.baris[i])} ≠ ${JSON.stringify(isi[i])}`
    } else if (hb.totalBaca !== totalRab(isi) && !bedaPanjang) bedaPanjang = `benih ${benih}: total`
  }
  ok(`B6 dokumen 140 baris (sampai ${halamanTerbanyak} halaman): judul kolom berulang & kaki halaman tidak terbaca sebagai baris, isinya identik`, !bedaPanjang && halamanTerbanyak >= 3, bedaPanjang)

  // PDF buatan tangan yang meniru tabel Word: tanpa kolom No, angka gaya Inggris, judul kelompok tanpa nomor.
  const tulis = (celahKelompok: number) => {
    const pdf = new jsPDF({ unit: 'pt', format: 'a4' })
    pdf.setFontSize(10)
    pdf.text('Sub Kegiatan : 1.02.09 - UJI Sub Kegiatan Tiruan', 40, 60)
    let y = 100
    pdf.text('Uraian', 40, y); pdf.text('Volume', 300, y, { align: 'right' }); pdf.text('Satuan', 310, y); pdf.text('Harga Satuan', 440, y, { align: 'right' }); pdf.text('Jumlah', 540, y, { align: 'right' })
    const baris = (u: string, v = '', s = '', hrg = '', j = '') => {
      pdf.text(u, 40, y); if (v) pdf.text(v, 300, y, { align: 'right' }); if (s) pdf.text(s, 310, y)
      if (hrg) pdf.text(hrg, 440, y, { align: 'right' }); if (j) pdf.text(j, 540, y, { align: 'right' })
    }
    y += celahKelompok; baris('Belanja Bahan')
    y += 18; baris('Kertas HVS untuk administrasi', '10', 'rim', '50,000', '500,000')
    y += 11.5; pdf.text('kegiatan', 40, y)
    y += celahKelompok; baris('Belanja Jasa')
    y += 18; baris('Honor narasumber', '2', 'OJ', '1,250,000', '2,500,000')
    y += 18; baris('TOTAL', '', '', '', '3,000,000')
    return Buffer.from(pdf.output('arraybuffer'))
  }
  const tiruan = await bacaBerkasRab(tulis(20))
  ok('B7 PDF tiruan tabel Word (tanpa No, angka Inggris): judul kelompok berjarak jelas terbaca sebagai kelompok, uraian dua baris disambung',
    tiruan.bentuk === 'umum' && tiruan.baris.map(b => `${b.tipe[0]}:${b.uraian}`).join('|') === 'K:Belanja Bahan|R:Kertas HVS untuk administrasi kegiatan|K:Belanja Jasa|R:Honor narasumber'
    && tiruan.totalBaca === 3_000_000 && tiruan.totalBerkas === 3_000_000 && tiruan.kop?.sub_kegiatan === 'UJI Sub Kegiatan Tiruan' && tiruan.peringatan.length === 0,
    JSON.stringify([tiruan.baris.map(b => `${b.tipe[0]}:${b.uraian}`), tiruan.peringatan, tiruan.kop]))
  const rapat = await bacaBerkasRab(tulis(13.2))
  ok('B8 tabel rapat (judul kelompok tidak bisa dibedakan dari lanjutan uraian): tetap terbaca, angkanya utuh, dan pratinjau MENYEBUT baris yang disambung',
    rapat.totalBaca === 3_000_000 && rapat.peringatan.some(p => /baris tanpa nomor dan tanpa angka disambung ke uraian di atasnya/.test(p)), JSON.stringify([rapat.baris.map(b => `${b.tipe[0]}:${b.uraian}`), rapat.peringatan]))

  const surat = new jsPDF({ unit: 'pt', format: 'a4' })
  for (let i = 0; i < 14; i++) surat.text(`Kalimat surat pengantar nomor ${i + 1} tanpa tabel apa pun.`, 40, 60 + i * 18)
  const eSurat = await tangkap(() => bacaBerkasRab(Buffer.from(surat.output('arraybuffer'))))
  ok('B9 PDF berteks tanpa tabel rincian ditolak dengan kalimat yang menyebut judul kolom yang dicari',
    eSurat instanceof BerkasRabError && /Tabel rincian tidak ditemukan di PDF ini/.test(eSurat.message) && /Uraian, Volume atau Harga Satuan, dan Jumlah/.test(eSurat.message), String(eSurat))
}

// ── C. Sambungan ──────────────────────────────────────────────────────────────
console.log('\nC. Sambungan')
{
  const bb = kode('lib/renaksi/rab-baca-berkas.ts')
  const iE = bb.indexOf('const ebudgeting = kisiEbudgeting(butir);'), iU = bb.indexOf('const umum = kisiPdfUmum(butir);')
  ok('C1 PDF: bentuk e-budgeting dicoba lebih dulu (pembaca lama, tidak berubah), baru pembaca umum; dua-duanya lewat susunRabDariKisi',
    iE > 0 && iU > iE && bb.includes("if (ebudgeting) return { jenis, ...susunRabDariKisi(ebudgeting, 'en') };") && bb.includes('susunRabDariKisi(umum.kisi, umum.gaya)'))
  ok('C2 batas halaman & penolakan PDF pindai tetap berlaku untuk kedua bentuk (diperiksa saat teks diambil)',
    bb.indexOf('if (doc.numPages > BATAS_HALAMAN_PDF)') < bb.indexOf('function kisiEbudgeting(') && bb.indexOf('Kemungkinan hasil pindai') < bb.indexOf('function kisiEbudgeting('))
  const pu = kode('lib/renaksi/rab-pdf-umum.ts')
  ok('C3 pembaca umum MURNI: tidak memuat pdfjs, basis data, atau exceljs', !/pdfjs|from '@\/lib\/data|exceljs|node:/.test(pu))
  const modal = kode('app/(dashboard)/rencana-aksi/_components/RabImporModal.tsx')
  ok('C4 kalimat modal impor tidak lagi membatasi PDF pada "asli dari sistemnya"', !modal.includes('PDF asli dari sistemnya') && /PDF/.test(modal))
}

console.log(`\n${lulus} lulus, ${gagal.length} gagal`)
if (gagal.length) { for (const g of gagal) console.log('  ✗ ' + g); process.exit(1) }
process.exit(0)
