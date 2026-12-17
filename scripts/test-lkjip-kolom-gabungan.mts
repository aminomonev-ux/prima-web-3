#!/usr/bin/env npx tsx
// scripts/test-lkjip-kolom-gabungan.mts — satu kolom LKJIP diisi dari BEBERAPA kolom sumber
// ("Program/Kegiatan": tiap baris sumber hanya mengisi kolom tingkatnya sendiri, dilaporkan 2026-12-14).
// Konsep: docs/konsep/lkjip/CONCEPT-lkjip-tabel-tertaut.md
// Jalankan: npx tsx scripts/test-lkjip-kolom-gabungan.mts
import { readFileSync } from 'node:fs'
import { bangunBadan, kunciSumberIsi, type HasilTarik, type KolomTaut } from '../lib/lkjip/tautan'
import { TabelPayloadSchema } from '../lib/lkjip/schemas'

let lulus = 0
const gagal: string[] = []
function ok(nama: string, syarat: unknown, ket = '') {
  if (syarat) { lulus++; console.log(`  ok  ${nama}`) }
  else { gagal.push(nama); console.log(`FAIL  ${nama}${ket ? ' — ' + ket : ''}`) }
}
const kode = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1')

// Baris Renaksi: kolom `program` hanya terisi di baris program, `kegiatan` di baris kegiatan.
const hasil: HasilTarik = {
  kolom: [
    { kunci: 'program', label: 'Program', jenis: 'teks' },
    { kunci: 'kegiatan', label: 'Kegiatan', jenis: 'teks' },
    { kunci: 'indikator', label: 'Indikator', jenis: 'teks' },
    { kunci: 'tahunan', label: 'Tahunan', jenis: 'angka' },
  ],
  baris: [
    { kunci: 'ra:1', label: 'PROGRAM A', sel: { program: 'PROGRAM A', kegiatan: '', indikator: 'IK program 1', tahunan: 100 } },
    { kunci: 'ra:2', label: 'KEGIATAN A1', sel: { program: '', kegiatan: 'KEGIATAN A1', indikator: 'IK kegiatan 1', tahunan: 60 } },
    { kunci: 'ra:3', label: 'KEGIATAN A2', sel: { program: '', kegiatan: 'KEGIATAN A2', indikator: 'IK kegiatan 2', tahunan: 40 } },
  ],
  catatan: [], ringkas: 'uji',
}

const kolom = (isi: KolomTaut['isi'], lain: Partial<KolomTaut> = {}): KolomTaut => ({ isi, ...lain })
const resep = (k: KolomTaut[]) => ({ kolom: k, sembunyi: [] as string[], tebalInduk: false })

console.log('A. Kolom gabungan memakai nilai pertama yang terisi')
const a = bangunBadan(hasil, resep([
  kolom({ jenis: 'sumber', kunci: 'program', kunciLain: ['kegiatan'] }, { gabungSama: true }),
  kolom({ jenis: 'sumber', kunci: 'indikator' }),
]))
const teksA = a.rows.map(r => r[0].v)
ok('A1 tiap baris dapat nama tingkatnya sendiri (Program A · Kegiatan A1 · Kegiatan A2)',
  teksA.join('|') === 'PROGRAM A|KEGIATAN A1|KEGIATAN A2', teksA.join('|'))
ok('A2 kolom tanpa gabungan tetap satu kolom sumber', a.rows.map(r => r[1].v).join('|') === 'IK program 1|IK kegiatan 1|IK kegiatan 2')
ok('A3 tanpa kunciLain isinya bolong seperti dulu (sebabnya fitur ini ada)',
  bangunBadan(hasil, resep([kolom({ jenis: 'sumber', kunci: 'program' })])).rows.map(r => r[0].v).join('|') === 'PROGRAM A||')

console.log('\nB. Urutan kunci menentukan pemenang')
const urut = bangunBadan(hasil, resep([kolom({ jenis: 'sumber', kunci: 'kegiatan', kunciLain: ['program'] })]))
ok('B1 kegiatan lebih dulu → baris kegiatan menang, baris program jatuh ke cadangan',
  urut.rows.map(r => r[0].v).join('|') === 'PROGRAM A|KEGIATAN A1|KEGIATAN A2', urut.rows.map(r => r[0].v).join('|'))

console.log('\nC. Angka, sel kosong, dan kunci yang hilang')
ok('C1 semua kosong → sel kosong, bukan "—" atau 0',
  bangunBadan(hasil, resep([kolom({ jenis: 'sumber', kunci: 'program', kunciLain: ['kegiatan'] })])).rows[0][0].v === 'PROGRAM A'
  && bangunBadan({ ...hasil, baris: [{ kunci: 'ra:x', label: 'x', sel: {} }] },
    resep([kolom({ jenis: 'sumber', kunci: 'program', kunciLain: ['kegiatan'] })])).rows[0][0].v === '')
ok('C2 kolom angka: cadangan dipakai hanya saat kolom utama kosong',
  bangunBadan({ ...hasil, baris: [{ kunci: 'ra:y', label: 'y', sel: { tahunan: null, indikator: 7 } }] },
    resep([kolom({ jenis: 'sumber', kunci: 'tahunan', kunciLain: ['indikator'] }, { format: 'angka' })])).rows[0][0].v === '7')
ok('C3 kunci tambahan yang tak ada di sumber dilaporkan sebagai kolom hilang',
  bangunBadan(hasil, resep([kolom({ jenis: 'sumber', kunci: 'program', kunciLain: ['tidak-ada'] })])).kolomHilang.join(',') === '0')
ok('C4 kunciSumberIsi mengembalikan kunci utama lalu tambahannya',
  kunciSumberIsi({ jenis: 'sumber', kunci: 'program', kunciLain: ['kegiatan', 'sub_kegiatan'] }).join(',') === 'program,kegiatan,sub_kegiatan'
  && kunciSumberIsi({ jenis: 'nomor' }).length === 0)

console.log('\nD. Payload tersimpan masih membawa kunciLain (Zod tidak membuangnya)')
const payload = {
  judul: 'Uji', kolom: ['Program/Kegiatan', 'Indikator'], align: ['left', 'left'], headerRows: 1,
  rows: [[{ v: 'Program/Kegiatan' }, { v: 'Indikator' }], [{ v: 'PROGRAM A' }, { v: 'IK' }]],
  tautan: {
    sumber: 'renaksi-cetak', setelan: { tahun: 2026 }, ditarikPada: '2026-12-14 10:00', ringkas: 'uji', catatan: [],
    kolom: [{ isi: { jenis: 'sumber', kunci: 'program', kunciLain: ['kegiatan'] } }, { isi: { jenis: 'sumber', kunci: 'indikator' } }],
    kunciBaris: ['ra:1'], sembunyi: [], tebalInduk: false,
  },
}
const parsed = TabelPayloadSchema.safeParse(payload)
const isiTersimpan = parsed.success ? (parsed.data.tautan as { kolom: { isi: { kunciLain?: string[] } }[] } | undefined)?.kolom[0].isi : null
ok('D1 skema menyimpan kunciLain apa adanya', !!isiTersimpan && isiTersimpan.kunciLain?.join(',') === 'kegiatan', JSON.stringify(isiTersimpan))
ok('D2 kunciLain lebih dari 3 ditolak skema',
  !TabelPayloadSchema.safeParse({ ...payload, tautan: { ...payload.tautan, kolom: [
    { isi: { jenis: 'sumber', kunci: 'program', kunciLain: ['a', 'b', 'c', 'd'] } }, { isi: { jenis: 'sumber', kunci: 'indikator' } }] } }).success)

console.log('\nE. Jalur layar ikut menyesuaikan (L69)')
const te = kode('app/(dashboard)/lkjip/[id]/TautanModal.tsx')
ok('E1 tiap kunci tambahan punya pemilih sendiri + tombol Gabung kolom',
  te.includes('aria-label={`Kolom sumber lain ${j + 1} untuk kolom ${colLabel(i)}`}') && te.includes('<Plus size={12} /> Gabung kolom')
  && te.includes('{1 + (isi.kunciLain ?? []).length < BATAS_GABUNG_KOLOM &&'))
ok('E2 ganti sumber membuang kunci tambahan yang tidak ada di katalog baru',
  te.includes('function tanpaKunciHilang(k: KolomForm, katalog: Set<string>): KolomForm')
  && te.includes('kolom: b.kolom.map(k => tanpaKunciHilang(k, katalogBaru))') && te.includes('if (!katalog.has(isi.kunci)) return { ...k, taut: null };'))
ok('E3 payload tidak membawa kunci hampa', te.includes('const bersih = kunciLain.filter((x, i, a) => !!x && a.indexOf(x) === i);'))
ok('E4 kunci tambahan terbawa saat kolom utama diganti',
  te.includes("const kunciLain = k.taut?.isi.jenis === 'sumber' ? k.taut.isi.kunciLain : undefined;"))
ok('E5 menambah kolom gabungan menyalakan Gabung sama',
  te.includes("kunci && pertama ? { gabungSama: true }")
  && te.includes("return { ...k, taut: { ...k.taut, gabungSama: true, isi: denganKunciLain"));

console.log('\nF. Kolom gabung di kiri yang kosong tidak memutus gabungan kolom kanan')
const dataTujuanKosong: HasilTarik = {
  ...hasil,
  kolom: [
    { kunci: 'sasaran', label: 'Sasaran', jenis: 'teks' },
    { kunci: 'program', label: 'Program', jenis: 'teks' },
    { kunci: 'kegiatan', label: 'Kegiatan', jenis: 'teks' },
    { kunci: 'indikator', label: 'Indikator', jenis: 'teks' },
  ],
  baris: [
    { kunci: 'ra:1', label: 'ik p1', sel: { sasaran: '', program: 'PROGRAM A', kegiatan: '', indikator: 'IK program 1' } },
    { kunci: 'ra:2', label: 'ik p2', sel: { sasaran: '', program: 'PROGRAM A', kegiatan: '', indikator: 'IK program 2' } },
    { kunci: 'ra:3', label: 'ik p3', sel: { sasaran: '', program: 'PROGRAM A', kegiatan: '', indikator: 'IK program 3' } },
    { kunci: 'ra:4', label: 'ik k1', sel: { sasaran: '', program: '', kegiatan: 'KEGIATAN A1', indikator: 'IK kegiatan 1' } },
  ],
}
const fGabung = bangunBadan(dataTujuanKosong, resep([
  kolom({ jenis: 'sumber', kunci: 'sasaran' }, { gabungSama: true }),
  kolom({ jenis: 'sumber', kunci: 'program', kunciLain: ['kegiatan'] }, { gabungSama: true }),
  kolom({ jenis: 'sumber', kunci: 'indikator' }),
]))
ok('F1 kolom Program/Kegiatan tetap menggabung 3 baris indikator program walau Sasaran kosong',
  fGabung.rows[0][1].v === 'PROGRAM A' && fGabung.rows[0][1].rs === 3
  && fGabung.rows[1][1].h === true && fGabung.rows[2][1].h === true
  && fGabung.rows[3][1].v === 'KEGIATAN A1',
  fGabung.rows.map(r => `${r[1].v}/${r[1].rs ?? 1}${r[1].h ? 'h' : ''}`).join('|'))
ok('F2 sel kosong di kolom Sasaran tidak ikut digabung (tetap kosong biasa)',
  fGabung.rows.every(r => r[0].v === '' && !r[0].rs && !r[0].h));

console.log('\nG. Gabung sama mengikuti hierarki: nama sama berulang dengan celah baris anak tetap satu sel')
const dataHierarki: HasilTarik = {
  kolom: [
    { kunci: 'program', label: 'Program', jenis: 'teks' },
    { kunci: 'kegiatan', label: 'Kegiatan', jenis: 'teks' },
    { kunci: 'indikator', label: 'Indikator', jenis: 'teks' },
  ],
  baris: [
    { kunci: 'ra:1', label: 'ik p1', jejak: ['TUJUAN', 'SASARAN', 'PROGRAM A'], sel: { program: 'PROGRAM A', kegiatan: '', indikator: 'IK program 1' } },
    { kunci: 'ra:2', label: 'ik k1', jejak: ['TUJUAN', 'SASARAN', 'PROGRAM A', 'KEGIATAN A1'], sel: { program: '', kegiatan: 'KEGIATAN A1', indikator: 'IK kegiatan 1' } },
    { kunci: 'ra:3', label: 'ik p2', jejak: ['TUJUAN', 'SASARAN', 'PROGRAM A'], sel: { program: 'PROGRAM A', kegiatan: '', indikator: 'IK program 2' } },
    { kunci: 'ra:4', label: 'ik k2', jejak: ['TUJUAN', 'SASARAN', 'PROGRAM A', 'KEGIATAN A2'], sel: { program: '', kegiatan: 'KEGIATAN A2', indikator: 'IK kegiatan 2' } },
  ],
  catatan: [], ringkas: 'uji',
}
const gGabung = bangunBadan(dataHierarki, resep([
  kolom({ jenis: 'sumber', kunci: 'program', kunciLain: ['kegiatan'] }, { gabungSama: true }),
  kolom({ jenis: 'sumber', kunci: 'indikator' }),
]))
ok('G1 dua baris indikator program yang sama (terpisah baris kegiatan) jadi satu sel rowSpan 2',
  gGabung.rows[0][0].v === 'PROGRAM A' && gGabung.rows[0][0].rs === 2 && gGabung.rows[1][0].h === true,
  gGabung.rows.map(r => `${r[0].v}/${r[0].rs ?? 1}${r[0].h ? 'h' : ''}|${r[1].v}`).join(' ; '))
ok('G2 baris kegiatan tetap tampil sesudahnya dengan nama & indikatornya sendiri',
  gGabung.rows[2][0].v === 'KEGIATAN A1' && gGabung.rows[3][0].v === 'KEGIATAN A2'
  && gGabung.rows[2][1].v === 'IK kegiatan 1' && gGabung.rows[3][1].v === 'IK kegiatan 2')
ok('G3 nama program sama di sasaran berbeda tidak ditarik melewati kegiatan sasaran lain',
  (() => {
    const h = bangunBadan({ ...dataHierarki, baris: [
      { kunci: 'ra:1', label: 'a', jejak: ['T1', 'S1', 'PROGRAM A'], sel: { program: 'PROGRAM A', kegiatan: '', indikator: 'a' } },
      { kunci: 'ra:2', label: 'b', jejak: ['T1', 'S1', 'PROGRAM A', 'K1'], sel: { program: '', kegiatan: 'K1', indikator: 'b' } },
      { kunci: 'ra:3', label: 'c', jejak: ['T1', 'S2', 'PROGRAM A'], sel: { program: 'PROGRAM A', kegiatan: '', indikator: 'c' } },
    ] }, resep([kolom({ jenis: 'sumber', kunci: 'program', kunciLain: ['kegiatan'] }, { gabungSama: true })]))
    return !h.rows[0][0].rs && h.rows[1][0].v === 'K1' && h.rows[2][0].v === 'PROGRAM A'
  })())
ok('G4 baris tanpa jejak (sumber lain/lama) tidak diubah urutannya',
  bangunBadan(hasil, resep([kolom({ jenis: 'sumber', kunci: 'program', kunciLain: ['kegiatan'] }, { gabungSama: true })]))
    .rows.map(r => r[0].v).join('|') === 'PROGRAM A|KEGIATAN A1|KEGIATAN A2')

console.log(`\n${lulus} lulus, ${gagal.length} gagal${gagal.length ? ': ' + gagal.join(', ') : ''}`)
process.exit(gagal.length ? 1 : 0)
