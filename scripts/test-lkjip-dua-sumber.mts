#!/usr/bin/env npx tsx
// scripts/test-lkjip-dua-sumber.mts — tabel LKJIP yang memuat kolom dari modul LAIN (sumber kedua).
// Baris tetap milik sumber utama; kolom sumber kedua diambil dari baris yang cocok — lewat nama
// program atau lewat kolom yang dipilih orangnya (dilaporkan 2026-12-15).
// Jalankan: npx tsx scripts/test-lkjip-dua-sumber.mts
import {
  bangunBadan, nilaiPerbarui, KOSONG, pasanganCocokBawaan, kunciCocokHilang, cocokSetelahGantiSumber, nilaiKedua,
  type HasilTarik, type KolomTaut, type KolomSumber, type TarikanKedua,
} from '../lib/lkjip/tautan'
import { TabelPayloadSchema } from '../lib/lkjip/schemas'
import { DAFTAR_TEMPLAT } from '../lib/lkjip/sumber/templat'

let lulus = 0
const gagal: string[] = []
function ok(nama: string, syarat: unknown, ket = '') {
  if (syarat) { lulus++; console.log(`  ok  ${nama}`) }
  else { gagal.push(nama); console.log(`FAIL  ${nama}${ket ? ' — ' + ket : ''}`) }
}

const utama: HasilTarik = {
  kolom: [
    { kunci: 'program', label: 'Program', jenis: 'teks' },
    { kunci: 'kegiatan', label: 'Kegiatan', jenis: 'teks' },
    { kunci: 'indikator', label: 'Indikator', jenis: 'teks' },
  ],
  baris: [
    { kunci: 'a1', label: 'ik a1', sel: { program: 'PROGRAM A', kegiatan: '', indikator: 'ik a1' } },
    { kunci: 'a2', label: 'ik a2', sel: { program: '', kegiatan: 'Kegiatan A1', indikator: 'ik a2' } },
    { kunci: 'b1', label: 'ik b1', sel: { program: 'PROGRAM B', kegiatan: '', indikator: 'ik b1' } },
  ],
  catatan: [], ringkas: 'utama',
}
const kedua: HasilTarik = {
  kolom: [
    { kunci: 'program', label: 'Program', jenis: 'teks' },
    { kunci: 'kode', label: 'Kode', jenis: 'teks' },
    { kunci: 'pagu', label: 'Pagu', jenis: 'rp' },
  ],
  baris: [
    // Nama program sengaja ditulis dengan spasi ganda & huruf kecil: pencocokan harus tetap ketemu.
    { kunci: 'e1', label: 'PROGRAM  a', sel: { program: 'program  a', kode: '1.01', pagu: 1000 } },
    { kunci: 'e2', label: 'PROGRAM B', sel: { program: 'PROGRAM B', kode: '2.02', pagu: 2500 } },
  ],
  catatan: [], ringkas: 'kedua',
}
const kolomPagu: KolomTaut = { isi: { jenis: 'sumber2', kunci: 'pagu' } }
const kolomProgram: KolomTaut = { isi: { jenis: 'sumber', kunci: 'program' } }
const resep = (k: KolomTaut[]) => ({ kolom: k, sembunyi: [], tebalInduk: false })
const tampil = (rows: ReturnType<typeof bangunBadan>['rows'], c: number) => rows.map(r => r[c].v).join('|')

console.log('A. Cocok lewat nama program')
const kProgram: TarikanKedua = { hasil: kedua, cocok: { jenis: 'program' } }
const bProgram = bangunBadan(utama, resep([kolomProgram, kolomPagu]), kProgram)
ok('A1 pagu program A terisi sebagai angka', bProgram.rows[0][1].v === '1000' && bProgram.rows[0][1].nf === 'num',
  JSON.stringify(bProgram.rows[0][1]))
ok('A2 baris kegiatan tanpa nama program sendiri ikut program induknya? (tidak: cocok per baris)', bProgram.rows[1][1].v === KOSONG,
  bProgram.rows[1][1].v)
ok('A3 program yang tidak ada di sumber kedua ditulis "—", bukan 0', bProgram.rows[2][1].v === '2500'
  && bangunBadan({ ...utama, baris: [{ kunci: 'x', label: 'x', sel: { program: 'PROGRAM Z' } }] }, resep([kolomPagu]), kProgram).rows[0][0].v === KOSONG)
ok('A4 spasi ganda & huruf kecil tetap cocok', bProgram.rows[0][1].v === '1000', bProgram.rows[0][1].v)
// E-Anggaran Rekap menyebut program di kolom `label`, bukan `program` — pencocokan nama harus ikut.
const bLabel = bangunBadan({ ...utama, baris: [{ kunci: 'x', label: 'PROGRAM B', sel: { program: 'PROGRAM B' } }] }, resep([kolomPagu]),
  { hasil: { ...kedua, baris: [{ kunci: 'e9', label: 'program  b', sel: { label: 'PROGRAM  B', pagu: 700 } }] }, cocok: { jenis: 'program' } })
ok('A5 nama program boleh datang dari kolom label (Rekap E-Anggaran)', bLabel.rows[0][0].v === '700', bLabel.rows[0][0].v)
// Renaksi menyimpan penanda matriks "***", E-Anggaran tidak — tanpa dibuang, tidak ada yang cocok.
const bBintang = bangunBadan(
  { ...utama, baris: [{ kunci: 'x', label: 'PROGRAM B ***', sel: { program: 'PROGRAM B ***' } }] },
  resep([kolomPagu]), { hasil: kedua, cocok: { jenis: 'program' } },
)
ok('A6 bintang penanda matriks (***) tidak menghalangi pencocokan', bBintang.rows[0][0].v === '2500', bBintang.rows[0][0].v)

console.log('\nB. Cocok lewat kolom pilihan')
const utamaKode: HasilTarik = { ...utama, baris: utama.baris.map((b, i) => ({ ...b, sel: { ...b.sel, kode: ['1.01', '1.02', '2.02'][i] } })) }
const kKode: TarikanKedua = { hasil: kedua, cocok: { jenis: 'kolom', kunci1: 'kode', kunci2: 'kode' } }
const bKode = bangunBadan(utamaKode, resep([kolomPagu]), kKode)
ok('B1 nilai diambil dari baris yang kodenya sama', tampil(bKode.rows, 0) === '1000|—|2500', tampil(bKode.rows, 0))
ok('B2 kolom kode yang tidak ada di sumber kedua → "—"', bKode.rows[1][0].v === KOSONG, bKode.rows[1][0].v)

console.log('\nC. Tanpa sumber kedua / kunci hilang')
const bTanpa = bangunBadan(utama, resep([kolomProgram, kolomPagu]))
ok('C1 kolom sumber kedua tanpa tarikannya dilaporkan kolom hilang (Masukkan ditahan)', bTanpa.kolomHilang.join(',') === '1', bTanpa.kolomHilang.join(','))
const bSalah = bangunBadan(utama, resep([{ isi: { jenis: 'sumber2', kunci: 'tidak-ada' } }]), kProgram)
ok('C2 kunci yang tidak ada di katalog sumber kedua juga dianggap hilang', bSalah.kolomHilang.join(',') === '0')

console.log('\nD. Perbarui ikut membaca sumber kedua')
const badanLama = bangunBadan(utama, resep([kolomProgram, kolomPagu]), kProgram)
const p = {
  judul: 'U', kolom: ['Program', 'Pagu'], align: ['left', 'right'], headerRows: 0 as const, rows: badanLama.rows,
  tautan: {
    sumber: 'renaksi-cetak' as const, setelan: { tahun: 2026 }, sumberKedua: { sumber: 'kinerja-rekap' as const, setelan: {}, cocok: { jenis: 'program' as const } },
    kolom: [kolomProgram, kolomPagu], kunciBaris: badanLama.kunciBaris, sembunyi: [], tebalInduk: false,
    ditarikPada: '2026-12-15 09:00', ringkas: 'utama', catatan: [],
  },
}
ok('D1 angka sumber kedua yang berubah dihitung sebagai perubahan', (() => {
  const keduaBaru: HasilTarik = { ...kedua, baris: kedua.baris.map(b => (b.kunci === 'e1' ? { ...b, sel: { ...b.sel, pagu: 1100 } } : b)) }
  return nilaiPerbarui(p, utama, { hasil: keduaBaru, cocok: { jenis: 'program' } }).ringkas.angkaBerubah === 1
})())
ok('D2 angka yang sama → Perbarui tidak perlu menulis apa pun', nilaiPerbarui(p, utama, kProgram).sama === true,
  JSON.stringify(nilaiPerbarui(p, utama, kProgram).ringkas))

console.log('\nE. Skema menyimpan sumber kedua')
const payload = {
  judul: 'x', kolom: ['Program', 'Pagu'], align: ['left', 'right'], headerRows: 0,
  rows: badanLama.rows,
  tautan: { ...p.tautan, ditarikPada: '2026-12-15 09:00' },
}
const parse = TabelPayloadSchema.safeParse(payload)
ok('E1 lolos skema dan sumber kedua tidak dibuang', parse.success && parse.data.tautan?.sumberKedua?.cocok.jenis === 'program',
  parse.success ? JSON.stringify(parse.data.tautan?.sumberKedua) : parse.error.issues[0]?.message)
const parseKolom = TabelPayloadSchema.safeParse({ ...payload, tautan: { ...payload.tautan, sumberKedua: { ...p.tautan.sumberKedua, cocok: { jenis: 'kolom', kunci1: 'kode', kunci2: 'kode' } } } })
ok('E2 aturan cocok "kolom pilihan" juga tersimpan', parseKolom.success && parseKolom.data.tautan?.sumberKedua?.cocok.jenis === 'kolom')

console.log('\nF. Mode "kolom pilihan": bawaan & kunci yang hilang sesudah katalog berganti')
const katRenaksi: KolomSumber[] = [
  { kunci: 'no', label: 'No', jenis: 'angka' }, { kunci: 'program', label: 'Program', jenis: 'teks' },
]
const katRekap: KolomSumber[] = [
  { kunci: 'no', label: 'No', jenis: 'angka' }, { kunci: 'label', label: 'Uraian', jenis: 'teks' },
]
// Mencocokkan "no" 1 dengan "no" 1 menaruh rupiah baris lain tanpa satu pun tanda di layar.
const bawaan = pasanganCocokBawaan(katRenaksi, katRekap)
ok('F1 bawaan kolom pilihan memakai kolom teks, bukan nomor baris',
  bawaan.kunci1 === 'program' && bawaan.kunci2 === 'label', JSON.stringify(bawaan))
ok('F2 kunci pencocok yang tidak ada di katalog dilaporkan',
  JSON.stringify(kunciCocokHilang({ jenis: 'kolom', kunci1: 'kode', kunci2: 'label' }, katRenaksi, katRekap)) === '["kunci1"]',
  JSON.stringify(kunciCocokHilang({ jenis: 'kolom', kunci1: 'kode', kunci2: 'label' }, katRenaksi, katRekap)))
ok('F3 kunci yang masih ada dibiarkan, yang hilang diganti bawaannya', (() => {
  const c = cocokSetelahGantiSumber({ jenis: 'kolom', kunci1: 'program', kunci2: 'kode' }, katRenaksi, katRekap)
  return c.jenis === 'kolom' && c.kunci1 === 'program' && c.kunci2 === 'label'
})())
ok('F4 mode nama program tidak tersentuh penggantian katalog',
  JSON.stringify(cocokSetelahGantiSumber({ jenis: 'program' }, katRenaksi, katRekap)) === '{"jenis":"program"}')

console.log('\nG. Baris pohon (Tujuan/Sasaran) menjumlahkan program di bawahnya')
const rekapProgram: HasilTarik = {
  kolom: [
    { kunci: 'label', label: 'Uraian', jenis: 'teks' }, { kunci: 'pagu', label: 'Anggaran', jenis: 'rp' },
    { kunci: 'realKeu', label: 'Realisasi Keu', jenis: 'rp' }, { kunci: 'pctKeu', label: '% Keu', jenis: 'persen' },
    { kunci: 'targetRp', label: 'Target Rp', jenis: 'rp' }, { kunci: 'realFisik', label: 'Real Fisik', jenis: 'rp' },
  ],
  baris: [
    { kunci: 'p1', label: 'PROGRAM A', sel: { label: 'PROGRAM A', pagu: 1000, realKeu: 250, pctKeu: 25, targetRp: 800, realFisik: 600 } },
    { kunci: 'p2', label: 'PROGRAM B', sel: { label: 'PROGRAM B', pagu: 3000, realKeu: 1500, pctKeu: 50, targetRp: 2000, realFisik: 1000 } },
  ],
  catatan: [], ringkas: 'rekap',
}
const kolomReal: KolomTaut = { isi: { jenis: 'sumber2', kunci: 'realKeu' } }
const kolomPct: KolomTaut = { isi: { jenis: 'sumber2', kunci: 'pctKeu' } }
const utamaPohon: HasilTarik = {
  ...utama,
  baris: [
    { kunci: 's1', label: 'Sasaran S', sel: { sasaran: 'SASARAN S' }, programCocok: ['PROGRAM A ***', 'PROGRAM B'] },
    { kunci: 'g1', label: 'ik program', sel: { program: 'PROGRAM A' }, programCocok: ['PROGRAM A'] },
    { kunci: 'k1', label: 'ik kegiatan', sel: { kegiatan: 'Kegiatan A1' }, programCocok: [] },
  ],
}
const kRekap: TarikanKedua = { hasil: rekapProgram, cocok: { jenis: 'program' } }
const bPohon = bangunBadan(utamaPohon, resep([kolomPagu, kolomReal, kolomPct]), kRekap)
ok('G1 baris Sasaran = jumlah rupiah program di bawahnya', bPohon.rows[0][0].v === '4000' && bPohon.rows[0][1].v === '1750',
  tampil(bPohon.rows, 0) + ' / ' + tampil(bPohon.rows, 1))
ok('G2 persen dihitung ulang dari jumlah mentah (bukan dijumlah persennya)',
  nilaiKedua(rekapProgram.kolom[3], rekapProgram.baris) === 43.75, String(nilaiKedua(rekapProgram.kolom[3], rekapProgram.baris)))
ok('G3 baris Program tetap satu nilai apa adanya (bukan dijumlah)', bPohon.rows[1][0].v === '1000' && bPohon.rows[1][1].v === '250',
  tampil(bPohon.rows, 0) + ' / ' + tampil(bPohon.rows, 1))
ok('G4 baris Kegiatan/Sub Kegiatan tidak mewarisi angka program (Rekap S/D Program tak punya tingkat itu)',
  bPohon.rows[2][0].v === KOSONG && bPohon.rows[2][1].v === KOSONG, tampil(bPohon.rows, 0))
ok('G5 sumber tanpa pohon (programCocok undefined) tetap cocok satu baris seperti sebelumnya',
  bangunBadan(utama, resep([kolomPagu]), kProgram).rows[0][0].v === '1000')

console.log('\nH. Rekap lebih dalam (S/D Kegiatan/Subkegiatan): cocok ikut tingkat baris')
const rekapDalam: HasilTarik = {
  kolom: [
    { kunci: 'label', label: 'Uraian', jenis: 'teks' }, { kunci: 'pagu', label: 'Anggaran', jenis: 'rp' },
  ],
  // Bentuk asli Rekap: baris JUMLAH di indent 0, program di 1, kegiatan di 2, sub kegiatan di 3
  // (berawalan "** "), jadi jalur dicocokkan sebagai AKHIRAN.
  baris: [
    { kunci: 'tot', label: 'JUMLAH', indent: 0, sel: { label: 'JUMLAH', pagu: 5000 } },
    { kunci: 'pA', label: 'PROGRAM A', indent: 1, sel: { label: 'PROGRAM A', pagu: 1000 } },
    { kunci: 'kA', label: 'KEGIATAN A1', indent: 2, sel: { label: 'KEGIATAN A1', pagu: 400 } },
    { kunci: 'sA', label: '** SUB A1', indent: 3, sel: { label: '** SUB A1', pagu: 100 } },
    { kunci: 'pB', label: 'PROGRAM B', indent: 1, sel: { label: 'PROGRAM B', pagu: 3000 } },
    // Nama kegiatan kembar di program lain — jalur (program, kegiatan) yang memisahkannya.
    { kunci: 'kB', label: 'KEGIATAN A1', indent: 2, sel: { label: 'KEGIATAN A1', pagu: 900 } },
  ],
  catatan: [], ringkas: 'rekap dalam',
}
const utamaDalam: HasilTarik = {
  ...utama,
  baris: [
    { kunci: 's1', label: 'Sasaran', sel: { sasaran: 'S' }, programCocok: ['PROGRAM A', 'PROGRAM B'] },
    { kunci: 'p1', label: 'ik prog', sel: { program: 'PROGRAM A' }, programCocok: ['PROGRAM A'], cocokPath: ['PROGRAM A'] },
    { kunci: 'k1', label: 'ik keg A', sel: { kegiatan: 'KEGIATAN A1' }, programCocok: [], cocokPath: ['PROGRAM A', 'KEGIATAN A1'] },
    { kunci: 'k2', label: 'ik keg B', sel: { kegiatan: 'KEGIATAN A1' }, programCocok: [], cocokPath: ['PROGRAM B', 'KEGIATAN A1'] },
    { kunci: 'b1', label: 'ik sub A', sel: { subkegiatan: 'SUB A1' }, programCocok: [], cocokPath: ['PROGRAM A', 'KEGIATAN A1', 'SUB A1'] },
  ],
}
const kDalam: TarikanKedua = { hasil: rekapDalam, cocok: { jenis: 'program' } }
const bDalam = bangunBadan(utamaDalam, resep([kolomPagu]), kDalam)
ok('H1 baris Program = total programnya di Rekap', bDalam.rows[1][0].v === '1000', tampil(bDalam.rows, 0))
ok('H2 baris Kegiatan = baris kegiatan bernama sama di program yang sama (bukan total program)',
  bDalam.rows[2][0].v === '400' && bDalam.rows[3][0].v === '900', tampil(bDalam.rows, 0))
ok('H3 baris Sub Kegiatan = baris sub kegiatannya', bDalam.rows[4][0].v === '100', tampil(bDalam.rows, 0))
ok('H4 baris Sasaran menjumlah baris PROGRAM saja (tidak dobel dengan kegiatan)',
  bDalam.rows[0][0].v === '4000', bDalam.rows[0][0].v)
ok('H5 baris keg/sub yang tingkatnya tidak ada di Rekap tetap "—"', (() => {
  const rekapProgramSaja: HasilTarik = { ...rekapDalam, baris: rekapDalam.baris.filter(b => (b.indent ?? 0) <= 1) }
  const r = bangunBadan(utamaDalam, resep([kolomPagu]), { hasil: rekapProgramSaja, cocok: { jenis: 'program' } })
  return r.rows[2][0].v === KOSONG && r.rows[0][0].v === '4000'
})())

console.log('\nI. Templat Program/Kegiatan · Indikator · Target · Anggaran & Realisasi')
const tAnggaran = DAFTAR_TEMPLAT.find(t => t.id === 'program-kegiatan-anggaran-kinerja')!
const isiT = tAnggaran.kolom.map(k => k.taut.isi)
ok('I1 kolom Anggaran (Rp), Realisasi (Rp), % Capaian semuanya dari sumber kedua E-Anggaran',
  tAnggaran.kolom.some(k => k.judul === 'Anggaran (Rp)' && k.taut.isi.jenis === 'sumber2' && k.taut.isi.kunci === 'pagu')
  && tAnggaran.kolom.some(k => k.judul === 'Realisasi (Rp)' && k.taut.isi.jenis === 'sumber2' && k.taut.isi.kunci === 'realKeu')
  && tAnggaran.kolom.some(k => k.judul === '% Capaian' && k.taut.isi.jenis === 'sumber2' && k.taut.isi.kunci === 'pctKeu')
  && !tAnggaran.kolom.some(k => k.taut.isi.jenis === 'sumber' && (k.taut.isi.kunci === 'anggaran' || k.taut.isi.kunci === 'capaian')),
  JSON.stringify(isiT))
ok('I2 templat mengisi sumber kedua: E-Anggaran Rekap s/d Desember, cocok nama program',
  tAnggaran.sumberKedua?.sumber === 'kinerja-rekap' && tAnggaran.sumberKedua.cocok.jenis === 'program'
  && tAnggaran.sumberKedua.setelan.sdBulan === 12 && tAnggaran.sumberKedua.setelan.versi === 'berlaku')
const rekapAnggaran: HasilTarik = {
  kolom: rekapProgram.kolom,
  baris: [
    { kunci: 'pA', label: 'PROGRAM A', sel: { label: 'PROGRAM A', pagu: 1000, realKeu: 250, pctKeu: 25, targetRp: 800, realFisik: 600 } },
    { kunci: 'pB', label: 'PROGRAM B', sel: { label: 'PROGRAM B', pagu: 2000, realKeu: 500, pctKeu: 25, targetRp: 2000, realFisik: 1000 } },
  ],
  catatan: [], ringkas: 'rekap anggaran',
}
const utamaIndikator: HasilTarik = {
  kolom: [
    { kunci: 'program', label: 'Program', jenis: 'teks' },
    { kunci: 'indikator', label: 'Indikator', jenis: 'teks' },
    { kunci: 'anggaran', label: 'Anggaran', jenis: 'rp' },
  ],
  baris: [
    { kunci: 'i1', label: 'ik 1', sel: { program: 'PROGRAM A', indikator: 'ik 1', anggaran: 500 } },
    { kunci: 'i2', label: 'ik 2', sel: { program: 'PROGRAM A', indikator: 'ik 2', anggaran: null } },
    { kunci: 'b1', label: 'ik B1', sel: { program: 'PROGRAM B', indikator: 'ik B1', anggaran: 0 } },
    { kunci: 'b2', label: 'ik B2', sel: { program: 'PROGRAM B', indikator: 'ik B2', anggaran: 300 } },
  ],
  catatan: [], ringkas: 'utama anggaran',
}
const kRekapAnggaran: TarikanKedua = { hasil: rekapAnggaran, cocok: { jenis: 'program' } }
const bIndikator = bangunBadan(utamaIndikator, resep([kolomPagu, kolomReal, kolomPct]), kRekapAnggaran)
ok('J1 indikator yang punya anggaran dapat pagu, realisasi, dan % programnya',
  bIndikator.rows[0][0].v === '1000' && bIndikator.rows[0][1].v === '250' && bIndikator.rows[0][2].v === '0.25',
  tampil(bIndikator.rows, 0) + ' / ' + tampil(bIndikator.rows, 1) + ' / ' + tampil(bIndikator.rows, 2))
ok('J2 indikator saudara yang tidak beranggaran ditulis "—" (tidak ikut dobel)',
  bIndikator.rows[1][0].v === KOSONG && bIndikator.rows[1][1].v === KOSONG && bIndikator.rows[1][2].v === KOSONG,
  tampil(bIndikator.rows, 0) + ' / ' + tampil(bIndikator.rows, 1) + ' / ' + tampil(bIndikator.rows, 2))
ok('J3 indikator beranggaran nol juga dianggap tidak punya anggaran (saudaranya yang dapat)',
  bIndikator.rows[2][0].v === KOSONG && bIndikator.rows[3][0].v === '2000',
  bIndikator.rows[2][0].v + ' / ' + bIndikator.rows[3][0].v)
ok('J4 dua indikator yang sama-sama beranggaran tidak disembunyikan (perilaku lama tetap)', (() => {
  const duaPemilik: HasilTarik = { ...utamaIndikator, baris: [
    { kunci: 'x1', label: 'x1', sel: { program: 'PROGRAM A', indikator: 'x1', anggaran: 100 } },
    { kunci: 'x2', label: 'x2', sel: { program: 'PROGRAM A', indikator: 'x2', anggaran: 200 } },
  ] }
  const r = bangunBadan(duaPemilik, resep([kolomPagu]), kRekapAnggaran)
  return r.rows[0][0].v === '1000' && r.rows[1][0].v === '1000'
})())
ok('J5 sumber utama tanpa kolom anggaran tidak kena aturan ini', (() => {
  const r = bangunBadan(utama, resep([kolomPagu]), kProgram)
  return r.rows[0][0].v === '1000' && r.rows[1][0].v === KOSONG
})())

console.log(`\n${lulus} lulus, ${gagal.length} gagal${gagal.length ? ': ' + gagal.join(', ') : ''}`)
process.exit(gagal.length ? 1 : 0)
