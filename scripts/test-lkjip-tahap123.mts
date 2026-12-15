#!/usr/bin/env npx tsx
// scripts/test-lkjip-tahap123.mts — konsep peningkatan tabel LKJIP Tahap 1–3:
// aturan satu pemilik semua level, Tabel 20, timpaan/gaya baris, nomor bertingkat, multi-tahun.
// Jalankan: npx tsx scripts/test-lkjip-tahap123.mts
import { readFileSync } from 'node:fs'
import type { RaRow } from '../app/(dashboard)/rencana-aksi/_lib/types'
import {
  bangunBadan, nilaiPerbarui, timpaSel, gayaBarisSatu, petakanTimpaan, KOSONG,
  type HasilTarik, type KolomTaut, type Tautan, type PayloadTabel,
} from '../lib/lkjip/tautan'
import { TabelPayloadSchema } from '../lib/lkjip/schemas'
import { DAFTAR_TEMPLAT } from '../lib/lkjip/sumber/templat'
import { setelanRenaksiCetak, tarikRenaksiCetak, kolomRenaksi } from '../lib/lkjip/sumber/renaksi-cetak'

let lulus = 0
const gagal: string[] = []
function ok(nama: string, syarat: unknown, ket = '') {
  if (syarat) { lulus++; console.log(`  ok  ${nama}`) }
  else { gagal.push(nama); console.log(`FAIL  ${nama}${ket ? ' — ' + ket : ''}`) }
}
const kode = (p: string) => readFileSync(p, 'utf8')
  .replace(/\{\/\*[\s\S]*?\*\/\}/g, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^[ \t]*\/\/.*$/gm, '')

const resep = (kolom: KolomTaut[], lain: Record<string, unknown> = {}) =>
  ({ kolom, sembunyi: [], tebalInduk: false, ...lain })

console.log('\nA. Tahap 1 — aturan satu pemilik di semua level')
{
  const sumber: HasilTarik = {
    kolom: [
      { kunci: 'program', label: 'Program', jenis: 'teks' },
      { kunci: 'kegiatan', label: 'Kegiatan', jenis: 'teks' },
      { kunci: 'sub_kegiatan', label: 'Sub Kegiatan', jenis: 'teks' },
      { kunci: 'indikator', label: 'Indikator', jenis: 'teks' },
      { kunci: 'anggaran', label: 'Anggaran', jenis: 'rp' },
    ],
    baris: [
      { kunci: 'k1', label: 'ik k1', sel: { program: 'PROGRAM A', kegiatan: 'KEG 1', sub_kegiatan: 'SUB 1', indikator: 'ik k1', anggaran: 100 } },
      { kunci: 'k2', label: 'ik k2', sel: { program: 'PROGRAM A', kegiatan: 'KEG 1', sub_kegiatan: 'SUB 1', indikator: 'ik k2', anggaran: null } },
      { kunci: 'k3', label: 'ik k3', sel: { program: 'PROGRAM A', kegiatan: 'KEG 2', sub_kegiatan: 'SUB 2', indikator: 'ik k3', anggaran: null } },
    ],
    catatan: [], ringkas: 'renaksi uji',
  }
  const kedua: HasilTarik = {
    kolom: [{ kunci: 'program', label: 'Program', jenis: 'teks' }, { kunci: 'pagu', label: 'Pagu', jenis: 'rp' }],
    baris: [{ kunci: 'p1', label: 'PROGRAM A', sel: { label: 'PROGRAM A', program: 'PROGRAM A', pagu: 999 } }],
    catatan: [], ringkas: 'rekap uji',
  }
  const kolomPagu: KolomTaut = { isi: { jenis: 'sumber2', kunci: 'pagu' } }
  const b = bangunBadan(sumber, resep([{ isi: { jenis: 'sumber', kunci: 'indikator' } }, kolomPagu]),
    { hasil: kedua, cocok: { jenis: 'program' } })
  ok('A1 indikator saudara se-sub-kegiatan: pemilik anggaran dapat pagu', b.rows[0][1].v === '999', b.rows[0][1].v)
  ok('A2 indikator saudara se-sub-kegiatan yang tanpa anggaran ditulis "—"', b.rows[1][1].v === KOSONG, b.rows[1][1].v)
  ok('A3 entitas tanpa anggaran (satu indikator) ditulis "—"', b.rows[2][1].v === KOSONG, b.rows[2][1].v)
}

console.log('\nB. Tahap 1 — templat Tabel 20 efisiensi sumber daya')
{
  const t20 = DAFTAR_TEMPLAT.find(t => t.id === 'tabel-20-efisiensi-sumber-daya')!
  ok('B1 templat Tabel 20 ada, ekor kolom = Tingkat Efisiensi rumus', !!t20 && t20.kolom.length === 10
    && t20.kolom[9].taut.isi.jenis === 'rumus' && t20.kolom[9].judul === 'Tingkat Efisiensi')
  const utama: HasilTarik = {
    kolom: [
      { kunci: 'tujuan', label: 'Tujuan', jenis: 'teks' }, { kunci: 'sasaran', label: 'Sasaran', jenis: 'teks' },
      { kunci: 'indikator', label: 'Indikator', jenis: 'teks' }, { kunci: 'tahunan', label: 'Target', jenis: 'angka' },
      { kunci: 'akhir', label: 'Realisasi', jenis: 'angka' }, { kunci: 'capaian', label: 'Capaian', jenis: 'persen' },
    ],
    baris: [{ kunci: 'ra:1', label: 'IK', sel: { tujuan: 'TUJUAN A', sasaran: 'SASARAN A', indikator: 'IK', tahunan: 100, akhir: 90, capaian: 0.9, program: 'PROGRAM A' } }],
    catatan: [], ringkas: 'renaksi',
  }
  const rekap: HasilTarik = {
    kolom: [{ kunci: 'label', label: 'Program', jenis: 'teks' }, { kunci: 'pagu', label: 'Anggaran', jenis: 'rp' },
      { kunci: 'realKeu', label: 'Realisasi', jenis: 'rp' }, { kunci: 'pctKeu', label: 'Capaian Keu', jenis: 'persen' }],
    baris: [{ kunci: 'e1', label: 'PROGRAM A', sel: { label: 'PROGRAM A', program: 'PROGRAM A', pagu: 1000, realKeu: 750, pctKeu: 75 } }],
    catatan: [], ringkas: 'rekap',
  }
  const b = bangunBadan(utama, resep(t20.kolom.map(k => k.taut), { tebalInduk: true }),
    { hasil: rekap, cocok: t20.sumberKedua!.cocok })
  ok('B2 kolom anggaran & realisasi dari sumber kedua terisi', b.rows[0][6].v === '1000' && b.rows[0][7].v === '750', b.rows[0][6].v + '/' + b.rows[0][7].v)
  ok('B3 tingkat efisiensi = 100 − % capaian keuangan (75% → 25)', b.rows[0][8].v === '0.75' && b.rows[0][9].v === '25', b.rows[0][8].v + ' → ' + b.rows[0][9].v)
  ok('B4 rumus efisiensi tidak galat', b.galatRumus.length === 0 && b.kolomHilang.length === 0)
}

console.log('\nC. Tahap 2 — timpaan & gaya baris bertahan saat Perbarui')
{
  const sumber: HasilTarik = {
    kolom: [{ kunci: 'label', label: 'Uraian', jenis: 'teks' }, { kunci: 'nilai', label: 'Nilai', jenis: 'angka' }],
    baris: [
      { kunci: 'a', label: 'A', sel: { label: 'A', nilai: 10 } },
      { kunci: 'b', label: 'B', sel: { label: 'B', nilai: 20 } },
    ],
    catatan: [], ringkas: 'uji',
  }
  const kolom: KolomTaut[] = [{ isi: { jenis: 'sumber', kunci: 'label' } }, { isi: { jenis: 'sumber', kunci: 'nilai' } }]
  const b = bangunBadan(sumber, resep(kolom, { timpaan: { a: { 1: { v: '99' } } }, gayaBaris: { a: { b: true, bg: 'ffeedd' } } }))
  ok('C1 timpaan menimpa sel badan', b.rows[0][1].v === '99' && b.rows[1][1].v === '20', b.rows[0][1].v + '/' + b.rows[1][1].v)
  ok('C2 gaya baris menebalkan & mewarnai seluruh baris', b.rows[0].every(s => s.b === true && s.bg === 'ffeedd') && !b.rows[1][0].b)
  const t0: Tautan = {
    sumber: 'renaksi-cetak', setelan: {}, kolom, kunciBaris: ['a', 'b'], sembunyi: [], tebalInduk: false,
    ditarikPada: '', ringkas: 'uji', catatan: [],
    timpaan: { a: { 1: { v: '99' } }, hilang: { 0: { v: 'x' } } }, gayaBaris: { a: { b: true, bg: 'ffeedd' }, hilang: { bg: 'aabbcc' } },
  }
  const payload: PayloadTabel & { tautan: Tautan } = {
    judul: 'T', kolom: ['Uraian', 'Nilai'], align: ['left', 'right'], colWidths: [], headerRows: 1,
    rows: [[{ v: 'Uraian' }, { v: 'Nilai' }], ...b.rows], tautan: t0,
  }
  const n = nilaiPerbarui(payload, sumber)
  ok('C3 Perbarui mempertahankan timpaan & gaya baris baris yang masih ada', n.tautanBaru.timpaan?.a?.[1]?.v === '99' && n.tautanBaru.gayaBaris?.a?.b === true)
  ok('C4 timpaan/gaya baris yatim dibuang dan memicu Perbarui', !n.tautanBaru.timpaan?.hilang && !n.tautanBaru.gayaBaris?.hilang && !n.sama)
  const peta = petakanTimpaan({ a: { 1: { v: '99' } } }, [1, 0])
  ok('C5 timpaan ikut peta geser/hapus kolom', peta?.a?.[0]?.v === '99' && petakanTimpaan({ a: { 1: { v: '99' } } }, [0, null]) === undefined)
  const t1 = timpaSel(t0, 'a', 1, { v: '77' })
  const t2 = gayaBarisSatu(t1, 'b', { bg: '00ff00' })
  ok('C6 helper timpaSel/gayaBarisSatu menyimpan & menghapus dengan bersih', t2.timpaan?.a?.[1]?.v === '77' && t2.gayaBaris?.b?.bg === '00ff00'
    && timpaSel(t0, 'hilang', 0, null).timpaan?.hilang === undefined)
  const tautanSah = TabelPayloadSchema.safeParse(payload)
  ok('C7 skema menyimpan timpaan & gayaBaris (tidak dibuang Zod)', tautanSah.success
    && tautanSah.data.tautan?.timpaan?.a?.[1]?.v === '99' && tautanSah.data.tautan?.gayaBaris?.a?.bg === 'ffeedd',
    tautanSah.success ? JSON.stringify(tautanSah.data.tautan?.timpaan) : tautanSah.error.issues[0]?.message)
  const ed = kode('components/tabel/TabelEditor.tsx')
  ok('C8 editor: sunting sel sumber disimpan ke timpaan; toolbar tebal/latar memakai gayaBaris; menu kembalikan',
    ed.includes('const catatTimpaanSel =') && ed.includes('timpaSel(t, kunci, c,') && ed.includes('ubahGayaBarisTertaut')
    && ed.includes("case 'kembalikan-sumber': kembalikanKeSumber(); break;") && ed.includes("label: 'Kembalikan ke angka sumber'"))
}

console.log('\nD. Tahap 3 — nomor bertingkat & multi-tahun')
{
  const sumber: HasilTarik = {
    kolom: [{ kunci: 'uraian', label: 'Uraian', jenis: 'teks' }],
    baris: [
      { kunci: 'a', label: 'A', indent: 0, sel: { uraian: 'A' } },
      { kunci: 'b', label: 'B', indent: 1, sel: { uraian: 'B' } },
      { kunci: 'c', label: 'C', indent: 1, sel: { uraian: 'C' } },
      { kunci: 'd', label: 'D', indent: 0, sel: { uraian: 'D' } },
      { kunci: 'e', label: 'E', indent: 1, sel: { uraian: 'E' } },
    ],
    catatan: [], ringkas: 'uji',
  }
  const b = bangunBadan(sumber, resep([{ isi: { jenis: 'nomorTingkat' } }, { isi: { jenis: 'sumber', kunci: 'uraian' } }]))
  ok('D1 nomor bertingkat mengikuti indent (1, 1.1, 1.2, 2, 2.1)',
    b.rows.map(r => r[0].v).join(',') === '1,1.1,1.2,2,2.1', b.rows.map(r => r[0].v).join(','))
  const flatJejak: HasilTarik = {
    kolom: [{ kunci: 'uraian', label: 'Uraian', jenis: 'teks' }],
    baris: [
      { kunci: 't1', label: 'Tujuan A', jejak: ['Tujuan A'], sel: { uraian: 'Tujuan A' } },
      { kunci: 's1', label: 'Sasaran A1', jejak: ['Tujuan A', 'Sasaran A1'], sel: { uraian: 'Sasaran A1' } },
      { kunci: 's2', label: 'Sasaran A2', jejak: ['Tujuan A', 'Sasaran A2'], sel: { uraian: 'Sasaran A2' } },
      { kunci: 't2', label: 'Tujuan B', jejak: ['Tujuan B'], sel: { uraian: 'Tujuan B' } },
      { kunci: 's3', label: 'Sasaran B1', jejak: ['Tujuan B', 'Sasaran B1'], sel: { uraian: 'Sasaran B1' } },
    ],
    catatan: [], ringkas: 'flat uji',
  }
  const bFlat = bangunBadan(flatJejak, resep([{ isi: { jenis: 'nomorTingkat' } }, { isi: { jenis: 'sumber', kunci: 'uraian' } }]))
  ok('D1b nomor bertingkat flat memakai jalur entitas (1, 1.1, 1.2, 2, 2.1)',
    bFlat.rows.map(r => r[0].v).join(',') === '1,1.1,1.2,2,2.1', bFlat.rows.map(r => r[0].v).join(','))

  const s3 = setelanRenaksiCetak({ tahun: 2027, multiTahun: 3 }, 2027)
  ok('D2 setelan multi-tahun menghasilkan 3 tahun berurutan', JSON.stringify(s3.tahunList) === JSON.stringify([2026, 2027, 2028]), JSON.stringify(s3.tahunList))
  const k3 = kolomRenaksi(s3)
  ok('D3 katalog multi-tahun memuat kolom ber-prefix tahun', k3.some(k => k.kunci === 'y0:tahunan' && k.label.includes('2026'))
    && k3.some(k => k.kunci === 'y2:akhir' && k.label.includes('2028')) && k3.some(k => k.kunci === 'indikator'))
  ok('D4 multiTahun 0 kembali ke satu tahun', (() => {
    const s1 = setelanRenaksiCetak({ tahun: 2027, multiTahun: 0 }, 2027)
    return JSON.stringify(s1.tahunList) === JSON.stringify([2027]) && !kolomRenaksi(s1).some(k => k.kunci.startsWith('y0:'))
  })())

  const t16 = DAFTAR_TEMPLAT.find(t => t.id === 'tabel-16-realisasi-tiga-tahun')!
  ok('D5 templat Tabel 16 tiga tahun + kepala kelompok dinamis', t16.kolom.length === 11
    && t16.kolom.some(k => k.taut.isi.jenis === 'sumber' && k.taut.isi.kunci === 'y2:capaian')
    && t16.kelompokUntuk?.(s3 as unknown as Record<string, unknown>, 2027).map(g => g.judul).join('|') === 'Tahun 2026|Tahun 2027|Tahun 2028')
  const s2 = setelanRenaksiCetak({ tahun: 2027, multiTahun: 2 }, 2027)
  const kolom2 = t16.kolomUntuk?.(s2 as unknown as Record<string, unknown>, 2027) ?? []
  ok('D5b templat Tabel 16 mengikuti 2 tahun (8 kolom, tanpa y2)', kolom2.length === 8
    && !kolom2.some(k => k.taut.isi.jenis === 'sumber' && k.taut.isi.kunci.startsWith('y2:'))
    && t16.kelompokUntuk?.(s2 as unknown as Record<string, unknown>, 2027).map(g => g.judul).join('|') === 'Tahun 2026|Tahun 2027',
    kolom2.map(k => k.judul).join('|'))
  const setelanUi = kode('app/(dashboard)/lkjip/[id]/SetelanSumber.tsx')
  const modalUi = kode('app/(dashboard)/lkjip/[id]/TautanModal.tsx')
  ok('D5c Setelan Sumber Renaksi menyediakan pilihan 2 atau 3 tahun',
    setelanUi.includes("onUbah('multiTahun'") && setelanUi.includes('<option value="2">2 tahun</option>')
    && setelanUi.includes('<option value="3">3 tahun</option>') && setelanUi.includes('Jumlah tahun tabel'))
  ok('D5d modal membangun ulang kolom templat dinamis saat jumlah tahun berubah',
    modalUi.includes('templatAktif?.kolomUntuk') && modalUi.includes('setBentuk(bentukTemplat(templatAktif, sBaru))'))

  // Tarikan multi-tahun: nilai tiap tahun dicocokkan per identitas baris.
  const dasar: Omit<RaRow, 'id' | 'tahun' | 'level' | 'program' | 'indikator'> = {
    kode: null, sasaran: 'Sasaran Uji', tujuan: 'Tujuan Uji', outcome_program: null, outcome_kegiatan: null, outcome_sub_kegiatan: null,
    kegiatan: null, sub_kegiatan: null, jenis: 'Akumulatif', satuan: '%', target_rpjmd: 0, target_tahunan: 0,
    q1_target: 0, q1_realisasi: null, q2_target: 0, q2_realisasi: null, q3_target: 0, q3_realisasi: null, q4_target: 0, q4_realisasi: null,
    anggaran_nominal: null, bulan_target: null, bulan_realisasi: null, induk_indikator_id: null, version: 1,
  }
  const perTahun: Record<number, RaRow> = {
    2026: { ...dasar, id: 2, tahun: 2026, level: 'sasaran', program: 'Sasaran Uji', indikator: 'Persentase Layanan', target_tahunan: 100, q4_realisasi: 50 },
    2027: { ...dasar, id: 2, tahun: 2027, level: 'sasaran', program: 'Sasaran Uji', indikator: 'Persentase Layanan', target_tahunan: 200, q4_realisasi: 100 },
    2028: { ...dasar, id: 2, tahun: 2028, level: 'sasaran', program: 'Sasaran Uji', indikator: 'Persentase Layanan', target_tahunan: 300, q4_realisasi: 120 },
  }
  const ambil = async (url: string) => {
    const y = Number(/tahun=(\d+)/.exec(url)?.[1] ?? 0)
    const lv = /level=([a-z-]+)/.exec(url)?.[1]
    return { ok: true as const, data: lv === 'sasaran' && perTahun[y] ? [perTahun[y]] : [] }
  }
  const tm = await tarikRenaksiCetak(s3, ambil)
  const baris = tm.baris.find(x => x.kunci === 'ra:2')
  const sel = (baris?.sel ?? {}) as Record<string, unknown>
  ok('D6 tarikan 3 tahun mengisi target/realisasi tiap tahun', sel['y0:tahunan'] === 100 && sel['y1:tahunan'] === 200
    && sel['y2:tahunan'] === 300 && sel['y0:akhir'] === 50 && sel['y2:akhir'] === 120, JSON.stringify(sel))
  ok('D7 capaian tiap tahun ikut tahunnya masing-masing', sel['y0:capaian'] === 50 && sel['y1:capaian'] === 50 && sel['y2:capaian'] === 40,
    [sel['y0:capaian'], sel['y1:capaian'], sel['y2:capaian']].join('/'))

  // Templat flat Tabel 15/20: satu Tujuan, dua Sasaran → nomor 1, 1.1, 1.2 lewat jalur Renaksi.
  const tujuanRa: RaRow = { ...dasar, id: 1, tahun: 2027, level: 'tujuan', program: 'Tujuan Uji', sasaran: null, indikator: 'Indeks Tujuan', target_tahunan: 100, q4_realisasi: 100 }
  const sasaranA: RaRow = { ...dasar, id: 2, tahun: 2027, level: 'sasaran', program: 'Sasaran A', tujuan: 'Tujuan Uji', indikator: 'IK A', target_tahunan: 100, q4_realisasi: 80 }
  const sasaranB: RaRow = { ...dasar, id: 3, tahun: 2027, level: 'sasaran', program: 'Sasaran B', tujuan: 'Tujuan Uji', indikator: 'IK B', target_tahunan: 100, q4_realisasi: 70 }
  const flatRa = await tarikRenaksiCetak(setelanRenaksiCetak({ tahun: 2027, mode: 'flat', levels: { tujuan: true, sasaran: true, program: false, kegiatan: false, 'sub-kegiatan': false } }, 2027),
    async url => {
      const lv = /level=([a-z-]+)/.exec(url)?.[1]
      return { ok: true as const, data: lv === 'tujuan' ? [tujuanRa] : lv === 'sasaran' ? [sasaranA, sasaranB] : [] }
    })
  const t15 = DAFTAR_TEMPLAT.find(t => t.id === 'tabel-15-perbandingan-target')!
  const bFlatRa = bangunBadan(flatRa, resep(t15.kolom.map(k => k.taut)))
  ok('D8 tarik Renaksi flat memberi jejak & nomor bertingkat Tujuan/Sasaran (1, 1.1, 1.2)',
    flatRa.baris.every(b => (b.jejak?.length ?? 0) > 0) && bFlatRa.rows.map(r => r[0].v).join(',') === '1,1.1,1.2',
    bFlatRa.rows.map(r => r[0].v).join(','))
  const tujuanRa2: RaRow = { ...dasar, id: 4, tahun: 2027, level: 'tujuan', program: 'Tujuan Z', sasaran: null, indikator: 'Indeks Tujuan 2', target_tahunan: 100, q4_realisasi: 90 }
  const sasaranA2: RaRow = { ...dasar, id: 5, tahun: 2027, level: 'sasaran', program: 'Sasaran A2', tujuan: 'Tujuan Z', indikator: 'IK A2', target_tahunan: 100, q4_realisasi: 60 }
  const flatRa2 = await tarikRenaksiCetak(setelanRenaksiCetak({ tahun: 2027, mode: 'flat', levels: { tujuan: true, sasaran: true, program: false, kegiatan: false, 'sub-kegiatan': false } }, 2027),
    async url => {
      const lv = /level=([a-z-]+)/.exec(url)?.[1]
      return { ok: true as const, data: lv === 'tujuan' ? [tujuanRa2, tujuanRa] : lv === 'sasaran' ? [sasaranA2, sasaranB, sasaranA] : [] }
    })
  const bFlatRa2 = bangunBadan(flatRa2, resep(t15.kolom.map(k => k.taut)))
  ok('D8b flat mengelompokkan anak di bawah induknya (urutan 1, 1.1, 2, 2.1)',
    flatRa2.baris.map(b => b.jejak?.join('/')).join('|') === 'Tujuan Uji|Tujuan Uji/Sasaran A|Tujuan Uji/Sasaran B|Tujuan Z|Tujuan Z/Sasaran A2'
    && bFlatRa2.rows.map(r => r[0].v).join(',') === '1,1.1,1.2,2,2.1',
    bFlatRa2.rows.map(r => r[0].v).join(','))
  ok('D9 Tabel 17 memakai Tujuan+Sasaran agar nomor bertingkat punya induk',
    DAFTAR_TEMPLAT.find(t => t.id === 'tabel-17-tingkat-kemajuan')!.setelan.levels !== undefined
    && (DAFTAR_TEMPLAT.find(t => t.id === 'tabel-17-tingkat-kemajuan')!.setelan.levels as Record<string, boolean>).tujuan === true)
}

console.log(`\n${lulus} lulus, ${gagal.length} gagal${gagal.length ? ': ' + gagal.join(', ') : ''}`)
process.exit(gagal.length ? 1 : 0)
