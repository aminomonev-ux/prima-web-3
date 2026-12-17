// scripts/test-lkjip-grafik.mts — peningkatan grafik LKJIP (multi-seri, format, tempel, templat, impor Word).
// Jalankan: npx tsx scripts/test-lkjip-grafik.mts

import { readFileSync } from 'node:fs'
import PizZip from 'pizzip'
import { bacaDocxLkjip } from '../lib/lkjip/impor-word'
import { GrafikPayloadSchema, parseBlockPayload } from '../lib/lkjip/schemas'
import {
  TEMPLAT_GRAFIK, bacaNilaiGrafik, bangunDataTabel, formatAngkaGrafik, idSeriBaru, nilaiSeri,
  normalisasiSeries, parseTempelGrafik, tulisNilaiGrafik, warnaSeri,
} from '../lib/lkjip/grafik'
import { sidikGrafik } from '../lib/lkjip/tautan'

let lulus = 0
const gagal: string[] = []
function ok(nama: string, syarat: boolean, ket = '') {
  if (syarat) { lulus++; console.log(`  ok  ${nama}`) }
  else { gagal.push(nama); console.log(`FAIL  ${nama}${ket ? ' — ' + ket : ''}`) }
}
const kode = (p: string) => readFileSync(p, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^[ \t]*\/\/.*$/gm, '')

console.log('A. Skema & kompatibilitas')
const lama = GrafikPayloadSchema.parse({ judul: 'Lama', chartType: 'bar', data: [{ label: 'A', value: 1 }] })
ok('A1 payload lama tetap sah dan mendapat bawaan baru',
  lama.chartType === 'bar' && lama.orientation === 'vertikal' && lama.stacked === false
  && lama.series.length === 0 && lama.valueCols.length === 0   && lama.showDataLabels === false
  && lama.formatAngka === 'angka' && lama.tampilkanJudul === false && lama.posisiLegenda === 'sembunyi'
  && lama.tampilkanGrid === true && lama.tampilkanLabelSumbu === true)
const lamaPie = GrafikPayloadSchema.parse({ judul: 'Lama', chartType: 'pie', data: [{ label: 'A', value: 1 }] })
ok('A1b payload pie lama tetap berlabel dan berlegenda',
  lamaPie.showDataLabels === true && lamaPie.posisiLegenda === 'atas')
const baru = GrafikPayloadSchema.parse({
  chartType: 'combo', orientation: 'horizontal', stacked: true,
  series: [{ id: 'a', nama: 'A', warna: '#7C5CFC' }, { id: 'b', nama: 'B', warna: '' }],
  data: [{ label: '2024', value: 10, values: { a: 10, b: 20 } }],
  valueCols: [1, 2], showDataLabels: true, formatAngka: 'rupiah', tampilkanJudul: true,
  posisiLegenda: 'bawah', tampilkanGrid: false, tampilkanLabelSumbu: false,
  judulSumbuX: 'Tahun', judulSumbuY: 'Nilai',
})
ok('A2 payload baru menyimpan semua opsi',
  baru.chartType === 'combo' && baru.orientation === 'horizontal' && baru.stacked
  && baru.series.length === 2 && baru.data[0].values?.b === 20 && baru.valueCols.join(',') === '1,2'
  && baru.showDataLabels && baru.formatAngka === 'rupiah' && baru.tampilkanJudul
  && baru.posisiLegenda === 'bawah' && !baru.tampilkanGrid && !baru.tampilkanLabelSumbu
  && baru.judulSumbuX === 'Tahun' && baru.judulSumbuY === 'Nilai')
ok('A3 jenis/format/legenda asing ditolak',
  !GrafikPayloadSchema.safeParse({ chartType: 'scatter' }).success
  && !GrafikPayloadSchema.safeParse({ formatAngka: 'dolar' }).success
  && !GrafikPayloadSchema.safeParse({ posisiLegenda: 'kanan' }).success)
ok('A4 seri lebih dari 8 ditolak',
  !GrafikPayloadSchema.safeParse({ series: Array.from({ length: 9 }, (_, i) => ({ id: `s${i}`, nama: 'S', warna: '' })) }).success)
ok('A5 parseBlockPayload GRAFIK menerima payload baru',
  (parseBlockPayload('GRAFIK', { chartType: 'combo', series: [{ id: 'a', nama: 'A', warna: '' }], data: [{ label: 'A', value: 1, values: { a: 1 } }] }) as { chartType?: string }).chartType === 'combo')

console.log('\nB. Penolong murni')
ok('B1 seri kosong jatuh ke seri bawaan', normalisasiSeries(undefined)[0].id === 'nilai' && normalisasiSeries([])[0].nama === 'Nilai')
ok('B2 nama seri kosong diberi nama', normalisasiSeries([{ id: 'a', nama: '', warna: '' }])[0].nama === 'Seri 1')
ok('B2b id seri kembar dirapikan', normalisasiSeries([{ id: 'a', nama: 'A', warna: '' }, { id: 'a', nama: 'B', warna: '' }]).map(s => s.id).join(',') === 'a,a-2')
ok('B3 id seri baru unik', idSeriBaru([{ id: 'seri-2', nama: 'A', warna: '' }]) === 'seri-3')
ok('B4 nilai seri memakai values lalu value', nilaiSeri({ label: 'A', value: 5, values: { a: 7 } }, 'a', 0) === 7
  && nilaiSeri({ label: 'A', value: 5 }, 'a', 0) === 5 && nilaiSeri({ label: 'A', value: 5 }, 'b', 1) === 0)
ok('B5 warna seri memakai warna sendiri atau palet', warnaSeri({ id: 'a', nama: 'A', warna: '#123456' }, 0) === '#123456'
  && warnaSeri({ id: 'a', nama: 'A', warna: '' }, 1) === '#EF9F27')
ok('B6 format angka Indonesia',
  formatAngkaGrafik(1234567, 'angka') === '1.234.567'
  && formatAngkaGrafik(1234567, 'rupiah') === 'Rp 1.234.567'
  && formatAngkaGrafik(12.5, 'persen') === '12,5%'
  && formatAngkaGrafik(1234.5, 'desimal') === '1.234,50'
  && /jt|rb/.test(formatAngkaGrafik(1500000, 'ringkas')))

const rowsTabel = [
  [{ v: 'Uraian' }, { v: '2024' }, { v: '2025' }],
  [{ v: 'Belanja' }, { v: '100' }, { v: '120' }],
  [{ v: 'Pendapatan' }, { v: '200' }, { v: '240' }],
]
const tabel = bangunDataTabel(rowsTabel, 1, 0, [1, 2], ['Uraian', '2024', '2025'])
ok('B7 tabel multi-kolom menjadi multi-seri',
  tabel.series.length === 2 && tabel.series[0].nama === '2024' && tabel.series[1].nama === '2025'
  && tabel.data.length === 2 && tabel.data[0].label === 'Belanja'
  && tabel.data[0].value === 100 && tabel.data[0].values?.['kolom-2'] === 120)
ok('B8 tabel tanpa pilihan kolom memakai kolom 1',
  bangunDataTabel(rowsTabel, 1, 0, [], ['Uraian', '2024', '2025']).series[0].id === 'kolom-1')

const tempelKepala = parseTempelGrafik('Kategori\tAnggaran\tRealisasi\n2024\t100\t80\n2025\t120\t90', [])
ok('B9 tempel Excel dengan baris kepala',
  !!tempelKepala && tempelKepala.series.length === 2 && tempelKepala.series[0].nama === 'Anggaran'
  && tempelKepala.data.length === 2 && tempelKepala.data[1].values?.[tempelKepala.series[1].id] === 90)
const tempelPolos = parseTempelGrafik('A\t1.234\t2,5\nB\t3\t4', [
  { id: 'x', nama: 'X', warna: '' }, { id: 'y', nama: 'Y', warna: '' },
])
ok('B10 tempel Excel tanpa kepala memakai seri lama & angka id-ID',
  !!tempelPolos && tempelPolos.series[0].id === 'x' && tempelPolos.data[0].values?.x === 1234
  && tempelPolos.data[0].values?.y === 2.5)
ok('B11 tempel kosong ditolak', parseTempelGrafik('  \n ', []) === null)
const tempelTahun = parseTempelGrafik('Kategori\t2024\t2025\nBelanja\t100\t120', [])
ok('B11b tempel dengan kepala tahun tetap dikenali', !!tempelTahun && tempelTahun.series[0].nama === '2024' && tempelTahun.data.length === 1)

const hashLama = (data: { label: string; value: number }[]) => {
  let h = 5381
  for (const ch of JSON.stringify(data.map(d => [d.label, d.value]))) h = ((h << 5) + h + ch.charCodeAt(0)) >>> 0
  return h.toString(16)
}
ok('B12 sidik satu seri tetap sama dengan sidik lama',
  sidikGrafik([{ label: 'A', value: 1, values: { a: 1 } }]) === hashLama([{ label: 'A', value: 1 }]))
ok('B13 sidik multi-seri berubah bila seri kedua berubah',
  sidikGrafik([{ label: 'A', value: 1, values: { a: 1, b: 2 } }]) !== sidikGrafik([{ label: 'A', value: 1, values: { a: 1, b: 3 } }]))
ok('B14 templat tersedia', Object.keys(TEMPLAT_GRAFIK).length >= 2 && TEMPLAT_GRAFIK['anggaran-realisasi'].series.length === 2)
ok('B15 ketikan nilai: titik ribuan tetap ribuan walau dilanjutkan tanpa titik baru',
  bacaNilaiGrafik('68.292') === 68292
  && bacaNilaiGrafik('68.292764') === 68292764
  && bacaNilaiGrafik('68.292.764') === 68292764
  && tulisNilaiGrafik(bacaNilaiGrafik('68.292764') ?? 0) === '68.292.764')
ok('B16 ketikan nilai: koma desimal & awalan Rp',
  bacaNilaiGrafik('68,5') === 68.5 && bacaNilaiGrafik('68.292,5') === 68292.5
  && bacaNilaiGrafik('Rp 1.250.000') === 1250000 && bacaNilaiGrafik('-7,5') === -7.5)
ok('B17 ketikan nilai: samaran huruf ditolak, kosong bukan angka',
  bacaNilaiGrafik('abc') === null && bacaNilaiGrafik('') === null && bacaNilaiGrafik('1,2,3') === 123
  && tulisNilaiGrafik(68292) === '68.292' && tulisNilaiGrafik(Number.NaN) === '')

console.log('\nC. Impor Word multi-seri')
const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="wp" xmlns:a="a" xmlns:c="c"'
const docxGrafik = (chartXml: string): Buffer => {
  const z = new PizZip()
  z.file('word/document.xml', `<?xml version="1.0"?><w:document ${NS}><w:body><w:p><w:pPr><w:pStyle w:val="H1"/></w:pPr><w:r><w:t>BAB I PENDAHULUAN</w:t></w:r></w:p><w:p><w:r><w:drawing><wp:inline><wp:extent cx="4000000" cy="2000000"/><a:graphic><a:graphicData><c:chart r:id="rC"/></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p><w:sectPr/></w:body></w:document>`)
  z.file('word/styles.xml', `<?xml version="1.0"?><w:styles ${NS}><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style><w:style w:type="paragraph" w:styleId="H1"><w:name w:val="heading 1"/></w:style></w:styles>`)
  z.file('word/_rels/document.xml.rels', `<?xml version="1.0"?><Relationships xmlns="r"><Relationship Id="rC" Type="chart" Target="charts/c.xml"/></Relationships>`)
  z.file('word/charts/c.xml', chartXml)
  return z.generate({ type: 'nodebuffer' }) as Buffer
}
const serXml = (nama: string, a: string, b: string) => `<c:ser><c:tx><c:strRef><c:strCache><c:pt idx="0"><c:v>${nama}</c:v></c:pt></c:strCache></c:strRef></c:tx><c:cat><c:strRef><c:strCache><c:pt idx="0"><c:v>2024</c:v></c:pt><c:pt idx="1"><c:v>2025</c:v></c:pt></c:strCache></c:strRef></c:cat><c:val><c:numRef><c:numCache><c:pt idx="0"><c:v>${a}</c:v></c:pt><c:pt idx="1"><c:v>${b}</c:v></c:pt></c:numCache></c:numRef></c:val></c:ser>`
const chartBar = `<?xml version="1.0"?><c:chartSpace ${NS}><c:chart><c:plotArea><c:barChart><c:barDir val="bar"/><c:grouping val="stacked"/>${serXml('Anggaran', '10', '20')}${serXml('Realisasi', '30', '40')}</c:barChart></c:plotArea></c:chart></c:chartSpace>`
const hasilBar = bacaDocxLkjip(docxGrafik(chartBar))
const blokBar = hasilBar.bagian[0].blok.find(b => b.tipe === 'GRAFIK') as unknown as { payload: Record<string, unknown> } | undefined
const pBar = blokBar?.payload as {
  chartType?: string; orientation?: string; stacked?: boolean;
  series?: { nama: string }[]; data?: { label: string; value: number; values?: Record<string, number> }[];
}
ok('C1 impor Word membaca semua seri, arah, dan tumpuk',
  pBar?.chartType === 'bar' && pBar.orientation === 'horizontal' && pBar.stacked === true
  && pBar.series?.length === 2 && pBar.series[0].nama === 'Anggaran' && pBar.series[1].nama === 'Realisasi'
  && pBar.data?.length === 2 && pBar.data[1].label === '2025' && pBar.data[1].value === 20
  && pBar.data[1].values?.['seri-2'] === 40)
ok('C2 payload grafik impor lolos skema', !!blokBar && (() => { try { parseBlockPayload('GRAFIK', blokBar.payload); return true } catch { return false } })())
const chartCombo = `<?xml version="1.0"?><c:chartSpace ${NS}><c:chart><c:plotArea><c:lineChart>${serXml('Garis', '3', '4')}</c:lineChart><c:barChart><c:barDir val="col"/>${serXml('Batang', '1', '2')}</c:barChart></c:plotArea></c:chart></c:chartSpace>`
const hasilCombo = bacaDocxLkjip(docxGrafik(chartCombo))
const blokCombo = hasilCombo.bagian[0].blok.find(b => b.tipe === 'GRAFIK') as unknown as { payload: Record<string, unknown> } | undefined
const pCombo = blokCombo?.payload as { series?: { nama: string; id: string }[]; data?: { value: number; values?: Record<string, number> }[] } | undefined
ok('C3 impor Word mengenali kombinasi bar + garis dan menaruh seri batang pertama',
  blokCombo?.payload.chartType === 'combo' && pCombo?.series?.length === 2
  && pCombo.series[0].nama === 'Batang' && pCombo.series[1].nama === 'Garis'
  && pCombo.data?.[0].value === 1 && pCombo.data?.[0].values?.[pCombo.series[0].id] === 1
  && pCombo.data?.[0].values?.[pCombo.series[1].id] === 3)

console.log('\nD. Sambungan editor & kesiapan')
const ed = kode('app/(dashboard)/lkjip/[id]/editor-client.tsx')
ok('D1 render mendukung combo, horizontal, tumpuk, label, grid, sumbu',
  ed.includes('ComposedChart') && ed.includes('LabelList') && ed.includes("layout={horizontal ? 'vertical' : 'horizontal'}")
  && ed.includes("stackId={stacked ? 'a' : undefined}") && ed.includes('formatAngkaGrafik')
  && ed.includes('tampilkanGrid') && ed.includes('tampilkanLabelSumbu') && ed.includes('judulSumbuX'))
ok('D2 editor mendukung seri, warna, urut baris, tempel, templat',
  ed.includes('parseTempelGrafik') && ed.includes('TEMPLAT_GRAFIK') && ed.includes('pindahBaris')
  && ed.includes('valueCols') && ed.includes('warnaSeri') && ed.includes('tambahSeri'))
const kes = kode('lib/lkjip/kesiapan.ts')
ok('D3 kesiapan memakai data tabel multi-kolom', kes.includes('bangunDataTabel') && kes.includes('valueCols'))

console.log(`\n${gagal.length ? 'GAGAL — ' : 'LULUS — '}${lulus} lulus, ${gagal.length} gagal`)
if (gagal.length) process.exit(1)
