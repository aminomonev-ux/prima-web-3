// scripts/test-renaksi-rab-cetak.mts — unduhan RAB: Excel, PDF, Rekap setahun, salinan Drive (konsep RAB §8, §9, §20).
// Jalankan: npx tsx --env-file=.env.local scripts/test-renaksi-rab-cetak.mts   (bagian F: MySQL kotak pasir 2067)
//
// A penyusun murni. B berkas Excel sungguhan: rumus dihitung ulang, dan berkasnya dimasukkan lagi lewat pembaca impor —
// wajib terbaca IDENTIK. C PDF sungguhan dibaca teksnya. D pembaca impor yang ikut diperluas. E sambungan route & layar.
// F lapis data: Direktur dari Master Pejabat PK, bahan Rekap, penyedia salinan Drive (hanya MENYUSUN — tidak ke Google).

import { readFileSync } from 'node:fs'
import type ExcelJS from 'exceljs'
import { sql, queryOne } from '../lib/data/db'
import { bakukanIsi, jumlahRincian, kelompokkanRab, lipatRab, sidikRab, totalRab, type BarisRab, type TampilanRab } from '../lib/renaksi/rab'
import {
  JUDUL_RAB, KERTAS_RAB, OPSI_CETAK_BAWAAN, identitasRab, koefisienBerkas, kolomBerisi, namaBerkasRab, namaLembar, rekeningBerkas,
  subRekapRab, susunRab, susunRekapRekening, susunRekapTahun, ttdRab, type DokCetakRab, type OpsiCetakRab,
} from '../lib/renaksi/rab-cetak'
import { buatPdfRab, buatWorkbookRab, buatWorkbookRekapRab, hurufKolom } from '../lib/renaksi/rab-ekspor'
import { susunRabDariKisi } from '../lib/renaksi/rab-impor'
import { bacaBerkasRab } from '../lib/renaksi/rab-baca-berkas'
import { bacaSemuaRab, buatRab, direkturPk, finalkanRab, simpanRab } from '../lib/data/renaksi-rab'
import { upsertRencanaAksi, getRencanaAksiById } from '../lib/data/rencana-aksi'
import { penyediaRenaksi } from '../lib/data/laporan-drive-renaksi'
import type { BarisPagu } from '../lib/renaksi/pagu'

const T = 2067
let lulus = 0
const gagal: string[] = []
const ok = (n: string, s: unknown, k = '') => {
  if (s) { lulus++; console.log(`  ok  ${n}`) } else { gagal.push(n); console.log(`FAIL  ${n}${k ? ' — ' + k : ''}`) }
}
const baca = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
const kode = (p: string) => baca(p).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^[ \t]*\/\/.*$/gm, '')
const urut = (teks: string, ...potongan: string[]) => {
  let posisi = -1
  for (const p of potongan) { posisi = teks.indexOf(p, posisi + 1); if (posisi < 0) return false }
  return true
}
const KOP0 = { judul: '', sumber: '', pagu: null, catatan: null }

const k = (uraian: string, tingkat = 1, keterangan: string | null = null): BarisRab =>
  ({ uid: '', tipe: 'KELOMPOK', tingkat, uraian, rekening_kode: null, rekening_nama: null, koefisien: null, volume: null, satuan: null, harga_satuan: null, keterangan })
const r = (uraian: string, volume: number | null, harga: number | null, lain: Partial<BarisRab> = {}): BarisRab =>
  ({ uid: '', tipe: 'RINCIAN', tingkat: 1, uraian, rekening_kode: null, rekening_nama: null, koefisien: null, volume, satuan: 'buah', harga_satuan: harga, keterangan: null, ...lain })

const CETAK = { rekening_kode: '5.1.02.01.01.0026', rekening_nama: 'Belanja Cetak' }
const ISI = bakukanIsi([
  r('Lepas di atas', 2, 1000),
  k('Media Promosi'),
  r('Leaflet', null, 1500, { koefisien: [{ n: 1250, s: 'orang' }, { n: 2.5, s: 'kali' }], satuan: 'lembar', keterangan: 'cetak warna', ...CETAK }),
  r('Banner', 1, 45000, CETAK),
  k('Sub kelompok', 2, 'Indikator: Uji'),
  r('Pulpen', 2.5, 2500),
  r('Belum lengkap', null, null, { satuan: null }),
  k('Konsumsi'),
  r('Snack', 40, 15000, { satuan: 'OK', rekening_nama: 'Makan minum rapat' }),
])
const DOK: DokCetakRab = { id: 1, tahun: T, program: 'UJI PROGRAM ***', kegiatan: 'UJI Kegiatan ****', sub_kegiatan: 'UJI Sub Kegiatan *****', judul: 'Saksi Ahli', jenis: 'MURNI', sumber: 'BLUD', pagu: 6_000_000, status: 'DRAFT', catatan: null }
const TOTAL = totalRab(ISI)
// Leaflet 1250 × 2,5 = 3125 lembar × 1.500; Banner 45.000; Pulpen 2,5 × 2.500.
const LEAFLET = 4_687_500, KELOMPOK_A = LEAFLET + 45_000 + 6250

// ── A. Penyusun ───────────────────────────────────────────────────────────────
console.log('A. Penyusun (murni)')
{
  const h = susunRab(DOK, ISI, OPSI_CETAK_BAWAAN, '1.02.01')
  const judul = h.dok.kolom.map(c => c.judul)
  ok('A1 kolom: NO · URAIAN KEGIATAN · KOEFISIEN · VOLUME · SATUAN · HARGA SATUAN · JUMLAH · TOTAL · REKENING BELANJA · KETERANGAN',
    judul.join('|') === 'NO|URAIAN KEGIATAN|KOEFISIEN|VOLUME|SATUAN|HARGA SATUAN (Rp)|JUMLAH (Rp)|TOTAL (Rp)|REKENING BELANJA|KETERANGAN', judul.join('|'))
  ok('A2 kepala dua tingkat: RINCIAN membawahi Volume, Satuan, Harga Satuan', h.dok.kepala?.length === 2
    && h.dok.kepala[0].some(s => s.teks === 'RINCIAN' && s.colSpan === 3) && h.dok.kepala[1].map(s => s.teks).join('|') === 'VOLUME|SATUAN|HARGA SATUAN (Rp)'
    && h.dok.kepala[0].filter(s => s.teks !== 'RINCIAN').every(s => s.rowSpan === 2))
  ok('A3 letak kolom yang dirujuk rumus ikut ada-tidaknya kolom Koefisien', JSON.stringify(h.kol) === JSON.stringify({ volume: 3, harga: 5, jumlah: 6, total: 7 })
    && JSON.stringify(susunRab(DOK, ISI, { ...OPSI_CETAK_BAWAAN, koefisien: false }).kol) === JSON.stringify({ volume: 2, harga: 4, jumlah: 5, total: 6 }))
  const polos = susunRab(DOK, [k('A'), r('a', 1, 10)], OPSI_CETAK_BAWAAN)
  ok('A4 kolom pilihan yang kosong seluruhnya tidak dicetak walau dicentang; yang dimatikan tidak dicetak walau ada isinya',
    polos.dok.kolom.length === 7 && !polos.dok.mendatar
    && susunRab(DOK, ISI, { ...OPSI_CETAK_BAWAAN, koefisien: false, rekening: false, keterangan: false }).dok.kolom.length === 7
    && JSON.stringify(kolomBerisi(ISI)) === '{"koefisien":true,"rekening":true,"keterangan":true}' && h.dok.mendatar === true)

  const sel = h.dok.baris.map(b => b.sel)
  ok('A5 kelompok: nomor A / A.1 / B, jumlahnya di kolom TOTAL (termasuk anak kelompok), kolom JUMLAH kosong',
    sel[1][0] === 'A' && sel[4][0] === 'A.1' && sel[7][0] === 'B' && sel[1][7] === KELOMPOK_A && sel[4][7] === 6250 && sel[7][7] === 600_000 && sel[1][6] === null,
    JSON.stringify([sel[1], sel[4], sel[7]]))
  ok('A6 rincian: nomor urut dalam kelompoknya, volume hasil koefisien, jumlah di kolom JUMLAH, kolom TOTAL kosong',
    sel[2][0] === 1 && sel[3][0] === 2 && sel[5][0] === 1 && sel[2][3] === 3125 && sel[2][6] === LEAFLET && sel[2][7] === null && sel[0][0] === 1, JSON.stringify(sel[2]))
  ok('A7 baris penutup JUMLAH = total dokumen, bergaya baris total', sel[9][1] === 'JUMLAH' && sel[9][7] === TOTAL && h.dok.baris[9].total === true && TOTAL === 2000 + KELOMPOK_A + 600_000)
  ok('A8 gaya tingkat: kelompok tingkat 1 & 2 berlatar, rincian menjorok mengikuti kelompoknya',
    h.dok.baris[1].tingkat === 'induk1' && h.dok.baris[4].tingkat === 'induk2' && h.dok.baris[2].kedalaman === 1 && h.dok.baris[5].kedalaman === 2 && h.dok.baris[0].kedalaman === 0)
  ok('A9 rumus: rincian lengkap berumus, yang belum lengkap tidak; rentang kelompok = isinya sampai sebelum kelompok setingkat berikutnya',
    JSON.stringify(h.rumus) === JSON.stringify([
      { jenis: 'rincian', berumus: true }, { jenis: 'kelompok', dari: 2, sampai: 6 }, { jenis: 'rincian', berumus: true }, { jenis: 'rincian', berumus: true },
      { jenis: 'kelompok', dari: 5, sampai: 6 }, { jenis: 'rincian', berumus: true }, { jenis: 'rincian', berumus: false },
      { jenis: 'kelompok', dari: 8, sampai: 8 }, { jenis: 'rincian', berumus: true }, { jenis: 'total', dari: 0, sampai: 8 },
    ]), JSON.stringify(h.rumus))

  const id = identitasRab(DOK, '1.02.01')
  ok('A10 identitas: Program, Kegiatan, Sub Kegiatan (berkode), Sub Sub Kegiatan, Sumber Dana, Pagu — bintang penanda dibuang',
    id.map(t => `${t.label}=${t.nilai}`).join('|') === 'Program=UJI PROGRAM|Kegiatan=UJI Kegiatan|Sub Kegiatan=1.02.01 - UJI Sub Kegiatan|Sub Sub Kegiatan=Saksi Ahli|Sumber Dana=BLUD|Pagu Anggaran=Rp 6.000.000',
    id.map(t => `${t.label}=${t.nilai}`).join('|'))
  ok('A11 identitas tanpa judul/sumber/pagu/kode tidak menulis baris kosong',
    identitasRab({ ...DOK, judul: '', sumber: '', pagu: null, kegiatan: '' }).map(t => t.label).join('|') === 'Program|Sub Kegiatan')
  ok('A12 kop: judul RAB, draf ditandai, final tidak; Perubahan tertulis di periode; tampilan ringkas disebut',
    h.dok.kop.judul === JUDUL_RAB && /DRAF/.test(h.dok.kop.keterangan ?? '') && susunRab({ ...DOK, status: 'FINAL' }, ISI).dok.kop.keterangan === null
    && /PERUBAHAN$/.test(susunRab({ ...DOK, jenis: 'PERUBAHAN' }, ISI).dok.kop.periode ?? '') && !/PERUBAHAN/.test(h.dok.kop.periode ?? '')
    && /ringkas: kelompok terdekat/.test(susunRab(DOK, ISI, { ...OPSI_CETAK_BAWAAN, tampilan: 'terdekat' }).dok.kop.keterangan ?? ''))
  ok('A13 koefisien di berkas tanpa pemisah ribuan (1250, bukan 1.250), desimal berkoma', koefisienBerkas(ISI[2]) === '1250 orang × 2,5 kali' && koefisienBerkas(ISI[3]) === '')
  ok('A14 rekening: "kode - nama", kode saja, nama saja',
    rekeningBerkas(ISI[2]) === '5.1.02.01.01.0026 - Belanja Cetak' && rekeningBerkas({ rekening_kode: '5.1', rekening_nama: null }) === '5.1' && rekeningBerkas(ISI[8]) === 'Makan minum rapat')
  const dir = { nama: 'dr. Uji', jabatan: 'DIREKTUR', pangkat: 'Pembina', nip: '19' }
  ok('A15 tanda tangan: bawaan TANPA; bila dipilih hanya Direktur, jabatan "DIREKTUR" ditulis "Direktur" + nama instansi',
    h.dok.ttd === undefined && JSON.stringify(susunRab(DOK, ISI, { ...OPSI_CETAK_BAWAAN, direktur: dir }).dok.ttd) === JSON.stringify(ttdRab(dir))
    && ttdRab(dir).length === 1 && ttdRab(dir)[0].jabatan === 'Direktur' && ttdRab(dir)[0].instansi === true && ttdRab(dir)[0].nip === '19'
    && ttdRab({ ...dir, jabatan: 'Plt. Direktur' })[0].jabatan === 'Plt. Direktur' && ttdRab(null).length === 0)
  ok('A16 rincian yang belum lengkap disebut di catatan; catatan dokumen ikut tercetak',
    /^1 rincian belum punya volume/.test(h.dok.catatan?.[0] ?? '') && susunRab({ ...DOK, catatan: 'Menunggu SK' }, [k('A'), r('a', 1, 1)]).dok.catatan?.[0] === 'Catatan: Menunggu SK'
    && susunRab(DOK, [k('A'), r('a', 1, 1)]).dok.catatan === undefined)

  for (const t of ['terdekat', 1, 2] as TampilanRab[]) {
    const hr = susunRab(DOK, ISI, { ...OPSI_CETAK_BAWAAN, tampilan: t })
    const lip = lipatRab(ISI, t)!
    const kepala = hr.dok.baris.filter(b => typeof b.sel[0] === 'string' && /^[A-Z]+$/.test(b.sel[0] as string))
    ok(`A17 tampilan ${t}: kepala & jumlahnya = lipatRab (aturan layar), tiap rincian tetap tercetak, total tidak berubah`,
      kepala.map(b => `${b.sel[0]}:${b.sel[7]}`).join(',') === [...lip.kepala.values()].map(v => `${v.nomor}:${v.total}`).join(',')
      && hr.dok.baris.filter(b => typeof b.sel[0] === 'number').length === 6 && hr.dok.baris.at(-1)!.sel[7] === TOTAL, kepala.map(b => `${b.sel[0]}:${b.sel[7]}`).join(','))
  }

  const rek = susunRekapRekening(DOK, ISI)
  ok('A18 rekap per rekening: digabung per kode, nama-saja berdiri sendiri, sisanya "Belum berekening", jumlah = total dokumen',
    rek.baris.map(b => `${b.sel[1]}|${b.sel[2]}|${b.sel[3]}|${b.sel[4]}`).join(' ; ')
      === `5.1.02.01.01.0026|Belanja Cetak|2|${LEAFLET + 45_000} ; |Makan minum rapat|1|600000 ; |Belum berekening|3|8250 ; |JUMLAH|6|${TOTAL}`,
    rek.baris.map(b => b.sel.join('|')).join(' ; '))

  const rows: BarisPagu[] = [
    { id: 1, level: 'sub-kegiatan', program: 'P', kegiatan: 'K', sub_kegiatan: 'Sub Satu', tujuan: null, sasaran: null, induk_indikator_id: null, anggaran_nominal: 0, pagu_rincian: [{ sumber: 'BLUD', pagu: 10_000_000, pagu_perubahan: 12_000_000 }] },
    { id: 2, level: 'sub-kegiatan', program: 'P', kegiatan: 'K', sub_kegiatan: 'Sub Dua', tujuan: null, sasaran: null, induk_indikator_id: null, anggaran_nominal: null, pagu_rincian: null },
  ] as unknown as BarisPagu[]
  const d = (x: Partial<DokCetakRab & { total: number }>) => ({ ...DOK, program: 'P', kegiatan: 'K', sub_kegiatan: 'Sub Satu', judul: '', sumber: '', pagu: null, total: 0, ...x })
  const sub = subRekapRab(rows, [d({ id: 1, pagu: 4_000_000, total: 3_000_000 }), d({ id: 2, judul: 'Rangkaian', total: 9_000_000, status: 'FINAL' }), d({ id: 3, jenis: 'PERUBAHAN', total: 5_000_000 }), d({ id: 4, sub_kegiatan: 'Sudah Hilang', total: 700_000 })])
  ok('A19 pemasang rekap: tiap sub kegiatan Renaksi + dokumennya, pagu Murni & berlaku terpisah; dokumen yatim tetap ikut tanpa pagu',
    sub.map(s => `${s.sub_kegiatan}:${s.dokumen.length}:${s.paguMurni?.total ?? '-'}:${s.paguBerlaku?.total ?? '-'}`).join(' | ') === 'Sub Satu:3:10000000:12000000 | Sub Dua:0:-:- | Sudah Hilang:1:-:-',
    sub.map(s => `${s.sub_kegiatan}:${s.dokumen.length}:${s.paguMurni?.total ?? '-'}:${s.paguBerlaku?.total ?? '-'}`).join(' | '))
  const rt = susunRekapTahun(T, sub)
  const brs = rt.baris.map(b => b.sel)
  ok('A20 rekap setahun: Murni dibanding pagu Murni, Perubahan dibanding pagu berlaku; sisa = pagu − total RAB; yang melebihi berwarna',
    brs[0][1] === 'Sub Satu' && brs[0][3] === 10_000_000 && brs[0][5] === 12_000_000 && brs[0][6] === -2_000_000 && rt.baris[0].warnaTeks?.[6] === 'turun'
    && brs[3][1] === 'Sub Satu (Perubahan)' && brs[3][3] === 12_000_000 && brs[3][6] === 7_000_000 && rt.baris[3].warnaTeks?.[6] == null, JSON.stringify([brs[0], brs[3]]))
  ok('A21 rekap setahun: baris dokumen di bawah sub kegiatannya (judul, pagu dokumen, total, status), sub tanpa dokumen tetap tampil',
    brs[1][1] === 'RAB utama' && brs[1][4] === 4_000_000 && brs[1][6] === 1_000_000 && /Draf/.test(String(brs[1][7])) && brs[2][1] === 'Rangkaian' && /Final/.test(String(brs[2][7]))
    && brs[5][1] === 'Sub Dua' && brs[5][2] === 0 && brs[5][5] === null)
  ok('A22 rekap setahun: baris JUMLAH hanya menjumlah babak Murni (Perubahan menggantikan, bukan menambah)',
    brs.at(-1)![1] === 'JUMLAH (anggaran murni)' && brs.at(-1)![2] === 4 && brs.at(-1)![3] === 10_000_000 && brs.at(-1)![5] === 12_700_000 && rt.baris.at(-1)!.total === true, JSON.stringify(brs.at(-1)))

  ok('A23 nama berkas: kode + sub kegiatan + judul, tanda (perubahan) dan (draf); tanda terlarang dibuang',
    namaBerkasRab(DOK, '1.02.01') === '1.02.01 UJI Sub Kegiatan - Saksi Ahli (draf)' && namaBerkasRab({ ...DOK, status: 'FINAL', jenis: 'PERUBAHAN', judul: 'a/b:c?' }) === 'UJI Sub Kegiatan - a b c (perubahan)')
  const dipakai = new Set<string>()
  const lembar = [namaLembar('1 Operasional Pelayanan Rumah Sakit Jiwa Daerah', dipakai), namaLembar('1 Operasional Pelayanan Rumah Sakit Jiwa Daerah', dipakai), namaLembar("a[b]:c*d?e/f\\g'h", dipakai)]
  ok('A24 nama lembar Excel: paling panjang 31 huruf, tanpa tanda terlarang, tidak kembar',
    lembar.every(n => n.length <= 31 && !/[\\/:*?[\]']/.test(n)) && new Set(lembar.map(n => n.toLowerCase())).size === 3, JSON.stringify(lembar))
}

// ── B. Excel sungguhan ────────────────────────────────────────────────────────
console.log('\nB. Berkas Excel')
const teksSel = (v: ExcelJS.CellValue): string => (v == null ? '' : typeof v === 'object' && 'richText' in v ? v.richText.map(x => x.text).join('') : String(v))
const barisKepala = (ws: ExcelJS.Worksheet): number => { for (let n = 1; n <= 40; n++) if (teksSel(ws.getRow(n).getCell(1).value) === 'NO') return n; return -1 }
/** Hitung ulang satu sel dari rumusnya (cara Excel: 15 angka penting, lalu dibulatkan). Bukan rumus = nilainya. */
function hitung(ws: ExcelJS.Worksheet, alamat: string, dalam = 0): number {
  const v = ws.getCell(alamat).value
  if (v == null || v === '') return 0
  if (typeof v === 'number') return v
  if (typeof v !== 'object' || !('formula' in v) || typeof v.formula !== 'string' || dalam > 4) return NaN
  const kali = /^ROUND\(([A-Z]+)(\d+)\*([A-Z]+)(\d+),0\)$/.exec(v.formula)
  if (kali) return Math.round(Number((hitung(ws, kali[1] + kali[2], dalam + 1) * hitung(ws, kali[3] + kali[4], dalam + 1)).toPrecision(15)))
  const jml = /^SUM\(([A-Z]+)(\d+):([A-Z]+)(\d+)\)$/.exec(v.formula)
  if (!jml || jml[1] !== jml[3]) return NaN
  let s = 0
  for (let n = Number(jml[2]); n <= Number(jml[4]); n++) s += hitung(ws, jml[1] + n, dalam + 1)
  return s
}
/** Dokumen acak berlapis: kelompok 1–4 tingkat, rincian lengkap/berkoefisien/belum lengkap, sebagian berekening. */
function acak(benih: number): BarisRab[] {
  let s = benih
  const a = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff }
  const isi: BarisRab[] = []
  let tingkat = 0
  const n = 4 + Math.floor(a() * 22)
  for (let i = 0; i < n; i++) {
    if (a() < 0.3 || (i === 0 && a() < 0.8)) {
      tingkat = Math.max(1, Math.min(4, tingkat + (a() < 0.45 ? 1 : a() < 0.5 ? 0 : -1)))
      isi.push(k(`Kelompok ${benih}-${i}`, tingkat, a() < 0.2 ? `Indikator: uji ${i}` : null))
    } else {
      const jenis = a()
      const lain: Partial<BarisRab> = a() < 0.35 ? { rekening_kode: `5.1.02.0${1 + Math.floor(a() * 3)}`, rekening_nama: a() < 0.7 ? 'Belanja Uji' : null } : {}
      if (jenis < 0.12) isi.push(r(`Belum lengkap ${i}`, null, null, { satuan: null }))
      else if (jenis < 0.3) isi.push(r(`Berkoefisien ${i}`, null, 1000 + Math.floor(a() * 90000), { koefisien: [{ n: 1 + Math.floor(a() * 1500), s: 'orang' }, { n: Math.round((0.5 + a() * 9) * 100) / 100, s: 'kali' }], ...lain }))
      else isi.push(r(`Rincian ${i}`, Math.round(a() * 50000) / 100, Math.floor(a() * 2_000_000), { satuan: a() < 0.2 ? null : 'OK', keterangan: a() < 0.15 ? 'catatan uji' : null, ...lain }))
    }
  }
  return bakukanIsi(isi)
}
{
  const wb = await buatWorkbookRab(DOK, ISI, OPSI_CETAK_BAWAAN, '1.02.01')
  const ws = wb.getWorksheet('RAB')!
  const kepala = barisKepala(ws)
  ok('B1 baris identitas di antara kop dan kepala tabel: kepala bergeser ke bawah, kop tetap di baris 1–5',
    kepala === 7 + 6 + 1 && teksSel(ws.getCell('A1').value) === JUDUL_RAB && teksSel(ws.getCell('A7').value) === 'Program : UJI PROGRAM' && teksSel(ws.getCell('A9').value) === 'Sub Kegiatan : 1.02.01 - UJI Sub Kegiatan'
    && teksSel(ws.getCell('A12').value) === 'Pagu Anggaran : Rp 6.000.000' && teksSel(ws.getCell('A13').value) === '', `kepala=${kepala}`)
  const awal = kepala + 3
  ok('B2 kepala dua baris + baris nomor kolom; kepala berulang saat dicetak; dibekukan',
    teksSel(ws.getCell(`D${kepala}`).value) === 'RINCIAN' && teksSel(ws.getCell(`D${kepala + 1}`).value) === 'VOLUME' && teksSel(ws.getCell(`A${kepala + 2}`).value) === '(1)'
    && ws.pageSetup.printTitlesRow === `${kepala}:${kepala + 2}` && (ws.views[0] as { ySplit?: number }).ySplit === kepala + 2)
  const f = (a: string) => { const v = ws.getCell(a).value; return v && typeof v === 'object' && 'formula' in v ? v.formula : null }
  ok('B3 rumus hidup: jumlah rincian = ROUND(volume × harga), kelompok & penutup = SUM kolom JUMLAH pada rentang isinya',
    f(`G${awal}`) === `ROUND(D${awal}*F${awal},0)` && f(`H${awal + 1}`) === `SUM(G${awal + 2}:G${awal + 6})` && f(`H${awal + 4}`) === `SUM(G${awal + 5}:G${awal + 6})`
    && f(`H${awal + 9}`) === `SUM(G${awal}:G${awal + 8})`, [f(`G${awal}`), f(`H${awal + 1}`), f(`H${awal + 4}`), f(`H${awal + 9}`)].join(' · '))
  ok('B4 rincian yang belum punya volume/harga ditulis KOSONG, bukan rumus (""*"" di Excel = #VALUE!)', f(`G${awal + 6}`) === null && ws.getCell(`G${awal + 6}`).value == null)
  ok('B5 angka tersimpan di sel = hasil hitung ulang rumusnya', hitung(ws, `H${awal + 9}`) === TOTAL && (ws.getCell(`H${awal + 9}`).value as ExcelJS.CellFormulaValue).result === TOTAL
    && hitung(ws, `H${awal + 1}`) === KELOMPOK_A && hitung(ws, `G${awal + 2}`) === LEAFLET)
  ok('B6 lembar "Rekap per rekening" hanya ada bila dokumen punya rincian berekening', wb.worksheets.map(w => w.name).join('|') === 'RAB|Rekap per rekening'
    && (await buatWorkbookRab(DOK, [k('A'), r('a', 1, 10)])).worksheets.length === 1)
  const f4 = (await buatWorkbookRab(DOK, ISI, { ...OPSI_CETAK_BAWAAN, kertas: 'F4' })).getWorksheet('RAB')!
  ok('B7 kertas: A4 bawaan, F4 = folio; berkolom banyak dicetak mendatar', ws.pageSetup.paperSize === 9 && f4.pageSetup.paperSize === KERTAS_RAB.F4.excel && ws.pageSetup.orientation === 'landscape'
    && (await buatWorkbookRab(DOK, [k('A'), r('a', 1, 10)])).getWorksheet('RAB')!.pageSetup.orientation === 'portrait')
  const bertanda = (await buatWorkbookRab(DOK, ISI, { ...OPSI_CETAK_BAWAAN, direktur: { nama: 'dr. Uji Direktur', jabatan: 'DIREKTUR', pangkat: null, nip: '19' } })).getWorksheet('RAB')!
  const semuaTeks = (w: ExcelJS.Worksheet) => { const t: string[] = []; w.eachRow(row => row.eachCell(c => t.push(teksSel(c.value)))); return t.join('\n') }
  ok('B8 tanda tangan hanya tercetak bila dipilih', !/dr\. Uji Direktur/.test(semuaTeks(ws)) && /dr\. Uji Direktur/.test(semuaTeks(bertanda)) && /NIP\. 19/.test(semuaTeks(bertanda)))

  // Hitung ulang SEMUA rumus pada dokumen acak, di tiap tampilan.
  let salah = ''
  let nRumus = 0
  for (let benih = 1; benih <= 120 && !salah; benih++) {
    const isi = acak(benih)
    const dalam = kelompokkanRab(isi).reduce((m, x) => Math.max(m, x.tingkat), 0)
    for (const t of ['lengkap', 'terdekat', ...Array.from({ length: Math.max(0, dalam - 1) }, (_, i) => i + 1)] as TampilanRab[]) {
      const opsi: OpsiCetakRab = { ...OPSI_CETAK_BAWAAN, tampilan: t, koefisien: benih % 2 === 0 }
      const h = susunRab(DOK, isi, opsi)
      const w = (await buatWorkbookRab(DOK, isi, opsi)).getWorksheet('RAB')!
      const mulai = barisKepala(w) + 3
      h.dok.baris.forEach((b, i) => {
        for (const c of [h.kol.jumlah, h.kol.total]) {
          const alamat = `${hurufKolom(c)}${mulai + i}`
          const harap = b.sel[c] == null ? 0 : Number(b.sel[c])
          const v = w.getCell(alamat).value
          if (v && typeof v === 'object' && 'formula' in v) nRumus++
          if (hitung(w, alamat) !== harap && !salah) salah = `benih ${benih} tampilan ${t} ${alamat}: rumus ${hitung(w, alamat)} ≠ ${harap}`
        }
      })
      if (h.dok.baris.at(-1)!.sel[h.kol.total] !== totalRab(isi) && !salah) salah = `benih ${benih} tampilan ${t}: total`
    }
  }
  ok(`B9 120 dokumen acak × tiap tampilan: ${nRumus} rumus dihitung ulang — semuanya = angka yang tercetak, total = total dokumen`, !salah && nRumus > 3000, salah)

  // Bolak-balik: unduhan Excel dimasukkan lagi lewat pembaca impor.
  const balik = await bacaBerkasRab(Buffer.from(await wb.xlsx.writeBuffer()))
  ok('B10 unduhan sendiri terbaca lagi IDENTIK: tingkat, koefisien, rekening, keterangan, rincian yang belum lengkap',
    balik.jenis === 'xlsx' && balik.bentuk === 'umum' && sidikRab(KOP0, balik.baris) === sidikRab(KOP0, ISI) && balik.peringatan.length === 0,
    JSON.stringify([balik.peringatan, balik.baris.map(b => [b.tipe[0], b.tingkat, b.uraian, b.volume, b.harga_satuan, b.rekening_kode, b.rekening_nama, b.keterangan])]))
  ok('B11 kop unduhan terbaca: sub kegiatan + kodenya; total berkas = hasil baca',
    balik.kop?.sub_kegiatan === 'UJI Sub Kegiatan' && balik.kop.kodeSub === '1.02.01' && balik.kop.program === 'UJI PROGRAM' && balik.totalBerkas === TOTAL && balik.totalBaca === TOTAL, JSON.stringify(balik.kop))
  let beda = ''
  for (let benih = 201; benih <= 240 && !beda; benih++) {
    const isi = acak(benih)
    if (!isi.some(b => b.tipe === 'RINCIAN' && jumlahRincian(b) != null)) continue
    const h = await bacaBerkasRab(Buffer.from(await (await buatWorkbookRab(DOK, isi, { ...OPSI_CETAK_BAWAAN, koefisien: true })).xlsx.writeBuffer()))
    if (sidikRab(KOP0, h.baris) !== sidikRab(KOP0, isi)) beda = `benih ${benih}`
    else if (h.totalBaca !== totalRab(isi) || h.peringatan.length) beda = `benih ${benih}: ${JSON.stringify(h.peringatan)}`
  }
  ok('B12 40 dokumen acak: unduh → impor → isi identik, tanpa peringatan', !beda, beda)
  const tanpaKolom = await bacaBerkasRab(Buffer.from(await (await buatWorkbookRab(DOK, ISI, { ...OPSI_CETAK_BAWAAN, koefisien: false, rekening: false, keterangan: false })).xlsx.writeBuffer()))
  ok('B13 unduhan tanpa kolom tambahan tetap terbaca: jumlah & susunan sama, hanya isi kolom yang dimatikan yang tidak ada',
    tanpaKolom.totalBaca === TOTAL && tanpaKolom.baris.map(b => `${b.tipe[0]}${b.tingkat}`).join('') === ISI.map(b => `${b.tipe[0]}${b.tingkat}`).join('') && tanpaKolom.baris[2].volume === 3125 && tanpaKolom.baris[2].koefisien === null)
  const ringkas = await bacaBerkasRab(Buffer.from(await (await buatWorkbookRab(DOK, ISI, { ...OPSI_CETAK_BAWAAN, tampilan: 'terdekat' })).xlsx.writeBuffer()))
  ok('B14 unduhan ringkas yang diimpor = dokumen dua tingkat dengan total yang sama (tingkat yang dilipat memang tidak ada di berkasnya)',
    ringkas.totalBaca === TOTAL && ringkas.baris.every(b => b.tingkat === 1) && ringkas.baris.filter(b => b.tipe === 'KELOMPOK').length === 3)

  const sub = subRekapRab([], [{ ...DOK, total: TOTAL }, { ...DOK, id: 2, judul: 'Saksi Ahli', sub_kegiatan: 'Lain', total: 10 }])
  const rekap = await buatWorkbookRekapRab(T, sub, [{ dokumen: DOK, baris: ISI, kodeSub: '1.02.01' }, { dokumen: { ...DOK, id: 2, sub_kegiatan: 'Lain' }, baris: [k('A'), r('a', 1, 10)] }])
  ok('B15 Rekap RAB: lembar Rekap + satu lembar per dokumen (nama tidak kembar), tiap lembar dokumen berumus',
    rekap.worksheets[0].name === 'Rekap' && rekap.worksheets.length === 3 && new Set(rekap.worksheets.map(w => w.name.toLowerCase())).size === 3
    && rekap.worksheets.slice(1).every(w => { const n = barisKepala(w); let rumus = 0; w.eachRow(row => row.eachCell(c => { if (c.value && typeof c.value === 'object' && 'formula' in c.value) rumus++ })); return n > 7 && rumus >= 3 }),
    rekap.worksheets.map(w => w.name).join('|'))
  ok('B16 lembar Rekap: kepala di baris 7 (tanpa identitas), baris JUMLAH di akhir', teksSel(rekap.worksheets[0].getCell('A7').value) === 'No' && /REKAP RENCANA ANGGARAN BIAYA/.test(teksSel(rekap.worksheets[0].getCell('A1').value)))
}

// ── C. PDF sungguhan ──────────────────────────────────────────────────────────
console.log('\nC. Berkas PDF')
{
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
  const teksPdf = async (buf: Buffer) => {
    const doc = await pdfjs.getDocument({ data: new Uint8Array(buf), useSystemFonts: false, verbosity: 0 }).promise
    const hal: string[] = []
    for (let p = 1; p <= doc.numPages; p++) hal.push(((await (await doc.getPage(p)).getTextContent()).items as { str?: string }[]).map(i => i.str ?? '').join(' '))
    return hal
  }
  const dir = { nama: 'dr. Uji Direktur', jabatan: 'DIREKTUR', pangkat: 'Pembina Utama', nip: '19' }
  const pdf = await buatPdfRab(DOK, ISI, { ...OPSI_CETAK_BAWAAN, direktur: dir }, '1.02.01')
  const buf = Buffer.from(pdf.output('arraybuffer'))
  const hal = await teksPdf(buf)
  const semua = hal.join(' ')
  ok('C1 PDF memuat kop, identitas, kepala kolom, tiap baris, dan baris JUMLAH — tabel yang sama dengan Excel',
    semua.includes(JUDUL_RAB) && /Sub Kegiatan\s+:\s+1\.02\.01 - UJI Sub Kegiatan/.test(semua) && semua.includes('Pagu Anggaran') && semua.includes('URAIAN KEGIATAN') && semua.includes('REKENING BELANJA')
    && ISI.every(b => semua.includes(b.uraian)) && semua.includes(TOTAL.toLocaleString('id-ID')) && semua.includes('1250 orang × 2,5 kali'), semua.slice(0, 300))
  ok('C2 PDF: tanda tangan Direktur + halaman rekap per rekening + kaki halaman bernomor',
    semua.includes('dr. Uji Direktur') && semua.includes('NIP. 19') && hal.at(-1)!.includes('REKAP RAB PER REKENING BELANJA') && hal.at(-1)!.includes('Belum berekening') && /Halaman 1 dari \d/.test(hal[0]))
  const tegak = await buatPdfRab(DOK, [k('A'), r('a', 1, 10)], { ...OPSI_CETAK_BAWAAN, kertas: 'F4' })
  const ukuran = (d: { internal: { pageSize: { getWidth(): number; getHeight(): number } } }) => [Math.round(d.internal.pageSize.getWidth()), Math.round(d.internal.pageSize.getHeight())].join('x')
  ok('C3 kertas & arah: tujuh kolom = tegak (F4 215 × 330 mm); lebih dari delapan kolom = mendatar; tanpa tanda tangan bila tidak dipilih',
    ukuran(tegak) === '215x330' && ukuran(pdf) === '297x210' && !(await teksPdf(Buffer.from(tegak.output('arraybuffer')))).join(' ').includes('NIP.'), `${ukuran(tegak)} ${ukuran(pdf)}`)
  // Sejak pembaca PDF umum (konsep §23) PDF unduhan sendiri terbaca balik; ujinya di test-renaksi-rab-pdf-umum.mts.
  const balikPdf = await bacaBerkasRab(buf)
  ok('C4 PDF unduhan PRIMA terbaca balik oleh pembaca impor: isi identik dengan dokumennya',
    balikPdf.jenis === 'pdf' && balikPdf.bentuk === 'umum' && sidikRab(KOP0, balikPdf.baris) === sidikRab(KOP0, ISI) && balikPdf.peringatan.length === 0, JSON.stringify(balikPdf.peringatan))
}

// ── D. Pembaca impor yang ikut diperluas ──────────────────────────────────────
console.log('\nD. Pembaca impor')
{
  const KEPALA = ['No', 'Uraian', 'Volume', 'Satuan', 'Harga Satuan', 'Jumlah', 'Total', 'Rekening Belanja']
  const h = susunRabDariKisi([
    ['Program : 01 - PROGRAM UJI'], ['Sub Kegiatan : 1.02.0001 - Sub Uji ***'], ['Pagu Anggaran : Rp 9.000.000'], KEPALA,
    ['A', 'Kelompok', '', '', '', '', '1500', ''],
    ['1', 'Satu', '1', 'bh', '1000', '1000', '', '5.1.02 - Belanja Uji'],
    ['2', 'Dua', '1', 'bh', '500', '500', '', '5.1.03'],
    ['3', 'Tiga belum lengkap', '', '', '', '', '', 'Nama saja'],
    ['', 'JUMLAH', '', '', '', '', '1500', ''],
  ], 'mesin')
  ok('D1 kop satu sel "Label : nilai" terbaca (kode sub dipisah); label lain seperti Pagu Anggaran diabaikan',
    h.kop?.program === 'PROGRAM UJI' && h.kop.sub_kegiatan === 'Sub Uji ***' && h.kop.kodeSub === '1.02.0001', JSON.stringify(h.kop))
  ok('D2 kolom TOTAL terpisah dari JUMLAH: jumlah kelompok & baris penutup dibaca dari TOTAL, lalu diperiksa',
    h.totalBerkas === 1500 && h.totalBaca === 1500 && h.peringatan.length === 0, JSON.stringify(h.peringatan))
  const salah = susunRabDariKisi([KEPALA, ['A', 'Kelompok', '', '', '', '', '9999', ''], ['1', 'Satu', '1', 'bh', '1000', '1000', '', ''], ['', 'JUMLAH', '', '', '', '', '1000', '']], 'mesin')
  ok('D3 jumlah kelompok di kolom TOTAL yang tidak cocok tetap DISEBUT', salah.peringatan.some(p => /Kelompok "Kelompok".*1\.000.*9\.999/.test(p)), JSON.stringify(salah.peringatan))
  ok('D4 kolom Rekening Belanja: "kode - nama", kode saja, nama saja',
    h.baris[1].rekening_kode === '5.1.02' && h.baris[1].rekening_nama === 'Belanja Uji' && h.baris[2].rekening_kode === '5.1.03' && h.baris[2].rekening_nama === null
    && h.baris[3].rekening_kode === null && h.baris[3].rekening_nama === 'Nama saja')
  ok('D5 berkas bernomor huruf untuk kelompok & angka untuk SEMUA rincian: baris bernomor angka tanpa volume/harga = rincian belum lengkap',
    h.baris[3].tipe === 'RINCIAN' && h.baris[3].volume === null && h.rincian === 3)
  const kantor = susunRabDariKisi([
    ['No', 'Uraian', 'Volume', 'Satuan', 'Harga Satuan', 'Jumlah'],
    ['A', 'Belanja Barang', '', '', '', ''], ['1', 'Alat tulis', '', '', '', ''], ['', 'Kertas', '2', 'rim', '50000', '100000'], ['', 'Pulpen', '10', 'bh', '2500', '25000'],
  ], 'mesin')
  ok('D6 bentuk kantor "A → 1 → rincian tak bernomor" TIDAK berubah: baris "1" tetap kelompok',
    kantor.baris.map(b => b.tipe[0]).join('') === 'KKRR' && kantor.totalBaca === 125_000, kantor.baris.map(b => b.tipe[0]).join(''))
  const satuKolom = susunRabDariKisi([['No', 'Uraian', 'Volume', 'Harga', 'Total'], ['', 'Kertas', '2', '50000', '100000'], ['', 'Jumlah', '', '', '100000']], 'mesin')
  ok('D7 berkas yang kolom nilainya hanya "Total": itulah kolom jumlahnya (perilaku lama)', satuKolom.totalBaca === 100_000 && satuKolom.totalBerkas === 100_000 && satuKolom.peringatan.length === 0)
}

// ── E. Sambungan ──────────────────────────────────────────────────────────────
console.log('\nE. Sambungan')
{
  const rt = kode('app/api/rencana-aksi/rab/route.ts')
  const get = rt.slice(rt.indexOf('export async function GET('), rt.indexOf('export async function POST('))
  ok('E1 GET Direktur & bahan Rekap di balik izin Lihat menu RAB; bahan Rekap berbatas laju',
    urut(get, 'await guard()', "tolakKecualiLihat(g.session, 'rab')", "sp.get('direktur')", 'await direkturPk(tahun.data)') && urut(get, "sp.get('semua')", "rencanaAksiRateLimit(g.session.userId, 'rab-rekap'", 'await bacaSemuaRab(tahun.data)'))
  const dl = kode('lib/data/renaksi-rab.ts')
  const dp = dl.slice(dl.indexOf('export async function direkturPk('), dl.indexOf('async function assertJudulBelumAda('))
  ok('E2 Direktur: hanya unit AKAR Master Unit PK, tahun itu saja, yang aktif, satu baris — tanpa jatuh ke tahun lain',
    dp.includes("(u.atasan_default IS NULL OR u.atasan_default = '')") && dp.includes('p.tahun = ${String(tahun)}') && dp.includes('p.is_active = 1') && dp.includes('LIMIT 1') && !/tahun\s*[<>]|ORDER BY p\.tahun/.test(dp))
  const ed = kode('app/(dashboard)/rencana-aksi/_components/RabEditor.tsx')
  ok('E3 editor: yang diunduh isi TERSIMPAN — tombol Unduh mati selama ada perubahan belum tersimpan, dan menyebut sebabnya',
    ed.includes("const sebabUnduhMati = kotor ? 'Simpan dulu — unduhan memuat isi yang tersimpan'") && ed.includes('disabled={!!sebabUnduhMati} onClick={() => setUnduhBuka(true)} data-tooltip={sebabUnduhMati}')
    && ed.includes('<RabUnduhModal dokumen={{ ...dokumen, ...bakukanKop(kop) }} baris={isi.filter(adaIsi)} kodeSub={dokumen.kode_sub}'))
  const md = kode('app/(dashboard)/rencana-aksi/_components/RabUnduhModal.tsx')
  ok('E4 modal unduh: penyusun bersama (buatWorkbookRab/buatPdfRab), tanda tangan hanya bila Direktur ADA, tidak punya jalur tulis',
    md.includes('await buatWorkbookRab(dokumen, baris, opsi, kodeSub)') && md.includes('await buatPdfRab(dokumen, baris, opsi, kodeSub)')
    && md.includes("direktur: ttd.keadaan === 'ada' ? ttd.direktur : null") && !/apiRab(Simpan|Buat|Final|Hapus)|method: '(POST|PUT|DELETE)'/.test(md))
  ok('E5 Direktur belum diisi: layar menyebut sebabnya, tidak mengarang nama', md.includes('belum diisi di Master Pejabat Perjanjian Kinerja, jadi tanda tangan tidak dicetak.'))
  const pn = kode('app/(dashboard)/rencana-aksi/_components/RabPanel.tsx')
  ok('E6 Rekap RAB: dokumen & sub kegiatan dimuat segar bersama, disusun penyusun yang sama dengan salinan Drive',
    pn.includes("await Promise.all([apiRabSemua(tahun), apiList(tahun, 'sub-kegiatan')])") && pn.includes('buatWorkbookRekapRab(tahun, subRekapRab(sub, semua.dokumen),'))
  const pv = kode('lib/data/laporan-drive-renaksi.ts')
  ok('E7 salinan Drive memakai penyusun tombol Unduh dengan setelan bawaan (lengkap, tanpa tanda tangan)',
    pv.includes('wb: await buatWorkbookRab(isi.dokumen, isi.baris, OPSI_CETAK_BAWAAN, isi.dokumen.kode_sub)') && pv.includes('buatWorkbookRekapRab(tahun, subRekapRab(semua, dokumen),')
    && OPSI_CETAK_BAWAAN.direktur === null && OPSI_CETAK_BAWAAN.tampilan === 'lengkap')
  ok('E8 tautan "Buka di Drive" dokumen & Rekap RAB ikut izin menu RAB', kode('app/api/laporan-drive/tautan/route.ts').includes("return jenis === 'cetak' ? 'cetak' : jenis === 'rab' || jenis === 'rab-rekap' ? 'rab' : null;"))
  const eks = kode('lib/renaksi/rab-ekspor.ts')
  ok('E9 penulis unduhan tidak menulis gaya sendiri dan bukan berkas klien (dipakai server)', !/^'use client'/.test(baca('lib/renaksi/rab-ekspor.ts')) && !/argb|fgColor|\.fill\s*=|\.font\s*=/.test(eks)
    && eks.includes('pasangRumus(ws, tulisTabelExcel(ws, h.dok), h);'))
  const simpanDb = dl.slice(dl.indexOf('export async function simpanRab('), dl.indexOf('export async function finalkanRab('))
  ok('E10 jalur Simpan RAB tidak pernah menyentuh Drive', !/drive|laporan/i.test(simpanDb) && !/drive/i.test(rt))
}

// ── F. Lapis data (MySQL kotak pasir) ─────────────────────────────────────────
console.log(`\nF. Lapis data (kotak pasir ${T})`)
const bersih = async () => {
  await sql`DELETE FROM renaksi_rab WHERE tahun = ${T}`
  await sql`DELETE FROM rencana_aksi WHERE tahun = ${T}`
  await sql`DELETE FROM renaksi_pagu_perubahan WHERE tahun = ${T}`
  await sql`DELETE FROM renaksi_ganti_nama WHERE tahun = ${T}`
  await sql`DELETE FROM pk_pejabat WHERE tahun = ${String(T)} AND nama LIKE 'UJI RAB %'`
  await sql`DELETE FROM blud_locks WHERE entity = 'RA_TAHUN' AND key_id = ${String(T)}`
}
let adaDb = true
try { await bersih() } catch (e) { adaDb = false; ok('F0 MySQL kotak pasir tersambung (jalankan dengan --env-file=.env.local)', false, String(e)) }
if (adaDb) {
  const uid = Number((await queryOne<{ id: number }>(sql`SELECT id FROM users LIMIT 1`))!.id)
  const dasar = { tahun: T, jenis: 'Akumulatif' as const, satuan: '%', target_rpjmd: 100, target_tahunan: 100, q1_target: 25, q2_target: 25, q3_target: 25, q4_target: 25 }
  try {
    await upsertRencanaAksi({ ...dasar, level: 'program', program: 'PROG CETAK', indikator: 'IND P' }, uid)
    await upsertRencanaAksi({ ...dasar, level: 'kegiatan', program: 'PROG CETAK', kegiatan: 'KEG CETAK', indikator: 'IND K' }, uid)
    const idSub = await upsertRencanaAksi({ ...dasar, level: 'sub-kegiatan', program: 'PROG CETAK', kegiatan: 'KEG CETAK', sub_kegiatan: 'SUB CETAK', indikator: 'IND S', kode: '1.02.99.0001', pagu_rincian: [{ sumber: 'BLUD', pagu: 9_000_000, pagu_perubahan: null }] }, uid)
    await upsertRencanaAksi({ ...dasar, level: 'sub-kegiatan', program: 'PROG CETAK', kegiatan: 'KEG CETAK', sub_kegiatan: 'SUB KOSONG', indikator: 'IND S2' }, uid)
    const identitas = { tahun: T, program: 'PROG CETAK', kegiatan: 'KEG CETAK', sub_kegiatan: 'SUB CETAK', jenis: 'MURNI' as const, judul: '', sumber: '', pagu: null as number | null }
    const id1 = await buatRab(identitas, uid)
    const id2 = await buatRab({ ...identitas, judul: 'Rangkaian Dua', sumber: 'BLUD', pagu: 5_000_000 }, uid)
    await simpanRab({ id: id1, tahun: T, expected_version: 0, judul: '', sumber: '', pagu: 6_000_000, catatan: null, baris: ISI }, uid)
    await simpanRab({ id: id2, tahun: T, expected_version: 0, judul: 'Rangkaian Dua', sumber: 'BLUD', pagu: 5_000_000, catatan: null, baris: [k('A'), r('a', 2, 1000)] }, uid)

    const semua = await bacaSemuaRab(T)
    ok('F1 bahan Rekap: semua dokumen setahun + barisnya (urut), kode sub kegiatan dari Renaksi ikut terbaca',
      semua.dokumen.length === 2 && semua.dokumen.every(d => d.kode_sub === '1.02.99.0001') && sidikRab(KOP0, semua.baris.get(id1) ?? []) === sidikRab(KOP0, ISI) && semua.baris.get(id2)?.length === 2,
      JSON.stringify(semua.dokumen.map(d => [d.id, d.kode_sub, semua.baris.get(d.id)?.length])))

    const [akar] = await sql`SELECT nama_unit FROM pk_unit_kerja WHERE (atasan_default IS NULL OR atasan_default = '') AND active = 1 ORDER BY urutan LIMIT 1` as { nama_unit: string }[]
    const [bawah] = await sql`SELECT nama_unit FROM pk_unit_kerja WHERE atasan_default IS NOT NULL AND atasan_default <> '' AND active = 1 ORDER BY urutan LIMIT 1` as { nama_unit: string }[]
    ok('F2 Direktur tahun itu belum diisi di Master Pejabat PK → null (tidak mengambil tahun lain)', (await direkturPk(T)) === null)
    await sql`INSERT INTO pk_pejabat (unit_kerja, nama, jabatan, pangkat, nip, tahun, is_active) VALUES
      (${bawah.nama_unit}, 'UJI RAB BAWAHAN', 'WAKIL', NULL, '111', ${String(T)}, 1), (${akar.nama_unit}, 'UJI RAB DIREKTUR', 'DIREKTUR', 'Pembina', '222', ${String(T)}, 1)`
    const dir = await direkturPk(T)
    ok('F3 Direktur = pejabat unit AKAR tahun itu saja — pejabat lain tidak pernah ikut terbaca',
      dir?.nama === 'UJI RAB DIREKTUR' && dir.nip === '222' && dir.jabatan === 'DIREKTUR' && Object.keys(dir).sort().join() === 'jabatan,nama,nip,pangkat' && (await direkturPk(T - 1)) === null, JSON.stringify(dir))

    const milik = async () => (await penyediaRenaksi.daftar(T)).filter(b => b.kunci.startsWith(`renaksi:${T}:`))
    const d1 = await milik()
    const b1 = d1.find(b => b.kunci === `renaksi:${T}:rab:${id1}`), b2 = d1.find(b => b.kunci === `renaksi:${T}:rab:${id2}`), bRekap = d1.find(b => b.kunci === `renaksi:${T}:rab-rekap`)
    ok('F4 penyedia Drive menawarkan tiap dokumen (folder RAB, nama berkode, draf bertanda) + Rekap RAB setahun',
      b1?.nama === '1.02.99.0001 SUB CETAK (draf).xlsx' && b2?.nama === '1.02.99.0001 SUB CETAK - Rangkaian Dua (draf).xlsx' && b1.jalur.map(s => s.nama).join('/') === `${T}/RAB`
      && bRekap?.nama === `Rekap RAB ${T}.xlsx` && bRekap.jalur.map(s => s.nama).join('/') === String(T) && d1.some(b => b.kunci === `renaksi:${T}:cetak`), JSON.stringify(d1.map(b => [b.kunci, b.nama])))
    ok('F5 jejak tidak berubah selama tidak ada yang berubah', JSON.stringify((await milik()).map(b => b.jejak)) === JSON.stringify(d1.map(b => b.jejak)))

    const isi1 = await penyediaRenaksi.tulis(b1!)
    const wb1 = 'wb' in isi1 ? isi1.wb : null
    ok('F6 berkas dokumen dari penyedia = unduhan bawaan: lembar RAB berkop & beridentitas (kode sub), rumusnya utuh, tanpa tanda tangan',
      !!wb1 && wb1.worksheets.map(w => w.name).join('|') === 'RAB|Rekap per rekening' && teksSel(wb1.getWorksheet('RAB')!.getCell('A9').value) === 'Sub Kegiatan : 1.02.99.0001 - SUB CETAK'
      && hitung(wb1.getWorksheet('RAB')!, `H${barisKepala(wb1.getWorksheet('RAB')!) + 3 + 9}`) === TOTAL && !!('catatan' in isi1 && /Impor berkas/.test(isi1.catatan ?? '')))
    const isiRekap = await penyediaRenaksi.tulis(bRekap!)
    const wbR = 'wb' in isiRekap ? isiRekap.wb : null
    const rekapTeks: string[] = []
    wbR?.worksheets[0].eachRow(row => rekapTeks.push([1, 2, 3, 4, 5, 6, 7].map(c => teksSel(row.getCell(c).value)).join('|')))
    ok('F7 Rekap dari penyedia: sub kegiatan berpagu Renaksi + dokumennya, sub tanpa dokumen ikut, lalu satu lembar per dokumen',
      !!wbR && wbR.worksheets.length === 3 && rekapTeks.some(t => t.includes(`SUB CETAK|2|9000000|11000000|${TOTAL + 2000}|${9_000_000 - TOTAL - 2000}`)) && rekapTeks.some(t => /SUB KOSONG\|0\|/.test(t)), rekapTeks.slice(8, 14).join(' ;; '))
    const hilang = await penyediaRenaksi.tulis({ ...b1!, kunci: `renaksi:${T}:rab:999999999` })
    ok('F8 dokumen yang sudah tidak ada: dicatat "belum bisa disusun", bukan galat', 'lewat' in hilang && /tidak ada/.test(hilang.lewat))

    await finalkanRab(T, id2, 1, uid)
    const d2 = await milik()
    const b2f = d2.find(b => b.kunci === `renaksi:${T}:rab:${id2}`)
    ok('F9 difinalkan → nama berkas kehilangan "(draf)" dan jejaknya berganti; dokumen lain tidak ikut berubah',
      b2f?.nama === '1.02.99.0001 SUB CETAK - Rangkaian Dua.xlsx' && b2f.jejak !== b2!.jejak && d2.find(b => b.kunci === b1!.kunci)?.jejak === b1!.jejak
      && d2.find(b => b.kunci === bRekap!.kunci)?.jejak !== bRekap!.jejak)

    // Ganti nama sub kegiatan menjalar ke dokumen TANPA menaikkan angka kuncinya — jejak & nama berkas tetap harus ikut.
    const vSub = (await getRencanaAksiById(idSub))!.version
    await upsertRencanaAksi({ ...dasar, id: idSub, expected_version: vSub, level: 'sub-kegiatan', program: 'PROG CETAK', kegiatan: 'KEG CETAK', sub_kegiatan: 'SUB CETAK BARU', indikator: 'IND S', kode: '1.02.99.0001', pagu_rincian: [{ sumber: 'BLUD', pagu: 9_000_000, pagu_perubahan: null }] }, uid)
    const d3 = await milik()
    const b1n = d3.find(b => b.kunci === b1!.kunci)
    ok('F10 ganti nama sub kegiatan di Renaksi: nama berkas & jejak dokumen ikut berganti walau angka kunci dokumennya tetap',
      b1n?.nama === '1.02.99.0001 SUB CETAK BARU (draf).xlsx' && b1n.jejak !== b1!.jejak, JSON.stringify(b1n))
  } catch (e) {
    ok('F bagian basis data selesai tanpa galat tak terduga', false, e instanceof Error ? `${e.name}: ${e.message}\n${e.stack?.split('\n').slice(1, 4).join('\n')}` : String(e))
  } finally {
    await bersih()
    console.log(`  (kotak pasir ${T} dibersihkan)`)
  }
}

console.log(`\n${lulus} lulus, ${gagal.length} gagal`)
if (gagal.length) { for (const g of gagal) console.log('  ✗ ' + g) }
process.exit(gagal.length ? 1 : 0)
