#!/usr/bin/env npx tsx
// scripts/test-lkjip-nomor-urut.mts — nomor urut tabel tertaut mengikuti baris yang TAMPIL (dilaporkan
// 2026-12-14: kolom "No" dari sumber melompati nomor baris yang disembunyikan, 6 lalu 8), dan templat
// "Program/Kegiatan · Indikator Kinerja · Target" yang langsung memakai kolom gabungan.
// Jalankan: npx tsx scripts/test-lkjip-nomor-urut.mts
import { bangunBadan, bandingPerbarui, nilaiPerbarui, kolomNomorUrutSumber, type HasilTarik, type KolomTaut } from '../lib/lkjip/tautan'
import { DAFTAR_TEMPLAT } from '../lib/lkjip/sumber/templat'
import { TabelPayloadSchema } from '../lib/lkjip/schemas'

let lulus = 0
const gagal: string[] = []
function ok(nama: string, syarat: unknown, ket = '') {
  if (syarat) { lulus++; console.log(`  ok  ${nama}`) }
  else { gagal.push(nama); console.log(`FAIL  ${nama}${ket ? ' — ' + ket : ''}`) }
}

const baris = (i: number, program = '', kegiatan = '', no: number | null = i) => ({
  kunci: `ra:${i}`, label: `ik ${i}`,
  sel: { no, program, kegiatan, indikator: `ik ${i}`, tahunan: 100 - i },
})
const hasil: HasilTarik = {
  kolom: [
    { kunci: 'no', label: 'No', jenis: 'angka' },
    { kunci: 'program', label: 'Program', jenis: 'teks' },
    { kunci: 'kegiatan', label: 'Kegiatan', jenis: 'teks' },
    { kunci: 'indikator', label: 'Indikator', jenis: 'teks' },
    { kunci: 'tahunan', label: 'Tahunan', jenis: 'angka' },
  ],
  baris: [
    baris(1, 'PROGRAM A'), baris(2, '', 'KEGIATAN A1'), baris(3, '', 'KEGIATAN A1'),
    baris(4, 'PROGRAM B'), baris(5, '', 'KEGIATAN B1'), baris(6, '', 'KEGIATAN B1'),
    baris(7, 'PROGRAM C'), baris(8, '', 'KEGIATAN C1'),
    baris(9, 'JUMLAH', '', null),
  ],
  catatan: [], ringkas: 'uji',
}
const kolomT = (isi: KolomTaut['isi'], lain: Partial<KolomTaut> = {}): KolomTaut => ({ isi, ...lain })
const resep = (k: KolomTaut[], sembunyi: string[] = []) => ({ kolom: k, sembunyi, tebalInduk: false })
const gabungan = kolomT({ jenis: 'sumber', kunci: 'program', kunciLain: ['kegiatan'] }, { gabungSama: true })

console.log('A. Nomor urut mengikuti baris yang tampil')
ok('A1 penanda kolom nomor sumber', kolomNomorUrutSumber('no') && !kolomNomorUrutSumber('program'))
const semua = bangunBadan(hasil, resep([kolomT({ jenis: 'sumber', kunci: 'no' }), gabungan]))
ok('A2 tanpa baris disembunyikan nomornya 1..8 (baris JUMLAH tetap kosong)', semua.rows.map(r => r[0].v).join(',') === '1,2,3,4,5,6,7,8,', semua.rows.map(r => r[0].v).join(','))
const sembunyi7 = bangunBadan(hasil, resep([kolomT({ jenis: 'sumber', kunci: 'no' }), gabungan], ['ra:7']))
ok('A3 satu baris disembunyikan → 1..7 tanpa lompat (dulu 6 lalu 8)', sembunyi7.rows.map(r => r[0].v).join(',') === '1,2,3,4,5,6,7,', sembunyi7.rows.map(r => r[0].v).join(','))
ok('A4 baris yang nomornya memang kosong (JUMLAH) tetap kosong', sembunyi7.rows.at(-1)![0].v === '', sembunyi7.rows.at(-1)![0].v)
const nomorJenis = bangunBadan(hasil, resep([kolomT({ jenis: 'nomor' }), gabungan], ['ra:7']))
ok('A5 kolom "Nomor urut" biasa tidak berubah perilakunya', nomorJenis.rows.map(r => r[0].v).join(',') === '1,2,3,4,5,6,7,8')
ok('A6 baris tangan ikut bernomor lanjut', (() => {
  const b = bangunBadan(hasil, { kolom: [kolomT({ jenis: 'sumber', kunci: 'no' }), gabungan], sembunyi: [], tebalInduk: false,
    barisTangan: [{ id: 'x', setelah: 'ra:1', sel: ['', ''] }] })
  return b.rows.map(r => r[0].v).join(',') === '1,2,3,4,5,6,7,8,9,'
})())

console.log('\nB. Perbarui tidak menghitung ulang kolom nomor sebagai perubahan')
const lama = { rows: semua.rows, kunciBaris: semua.kunciBaris }
const ringkas = bandingPerbarui(lama, { rows: sembunyi7.rows, kunciBaris: sembunyi7.kunciBaris }, [kolomT({ jenis: 'sumber', kunci: 'no' }), gabungan])
ok('B1 menyembunyikan satu baris bukan "7 sel berubah"', ringkas.angkaBerubah === 0, String(ringkas.angkaBerubah))
// Tabel lama = tarikan sebelumnya yang hanya berbeda di Target baris ra:5.
const kolom3 = [kolomT({ jenis: 'sumber', kunci: 'no' }), gabungan, kolomT({ jenis: 'sumber', kunci: 'tahunan' })]
const hasilLama: HasilTarik = { ...hasil, baris: hasil.baris.map(b => (b.kunci === 'ra:5' ? { ...b, sel: { ...b.sel, tahunan: 96 } } : b)) }
const badanLama = bangunBadan(hasilLama, { kolom: kolom3, sembunyi: [], tebalInduk: false })
const p = nilaiPerbarui({
  judul: 'U', kolom: ['No', 'Program/Kegiatan', 'Target'], align: ['center', 'left', 'right'], headerRows: 0,
  rows: badanLama.rows,
  tautan: { sumber: 'renaksi-cetak', setelan: { tahun: 2026 }, kolom: kolom3,
    kunciBaris: badanLama.kunciBaris, sembunyi: ['ra:7'], tebalInduk: false, ditarikPada: '2026-12-14 10:00', ringkas: 'uji', catatan: [] },
}, hasil)
ok('B2 angka yang benar-benar berubah tetap dihitung, nomor urut tidak ikut dihitung',
  p.ringkas.angkaBerubah === 1 && p.ringkas.barisHilang.join(',') === 'PROGRAM C', JSON.stringify(p.ringkas))

console.log('\nC. Templat "Program/Kegiatan · Indikator Kinerja · Target"')
const t = DAFTAR_TEMPLAT.find(x => x.id === 'program-kegiatan-indikator')
ok('C1 templat ada', !!t)
ok('C2 empat kolom: No, Program/Kegiatan, Indikator Kinerja, Target',
  t?.kolom.map(k => k.judul).join(' | ') === 'No | Program/Kegiatan | Indikator Kinerja | Target', t?.kolom.map(k => k.judul).join(' | '))
const tautProgram = t?.kolom[1].taut
ok('C3 kolom kedua = gabungan Program + Kegiatan dengan Gabung sama',
  !!tautProgram && tautProgram.isi.jenis === 'sumber' && tautProgram.isi.kunci === 'program'
  && tautProgram.isi.kunciLain?.join(',') === 'kegiatan' && tautProgram.gabungSama === true, JSON.stringify(tautProgram))
ok('C4 sumber Renaksi, pohon, hanya level Program & Kegiatan',
  t?.sumber === 'renaksi-cetak' && t?.setelan.mode === 'hirarki'
  && JSON.stringify(t?.setelan.levels) === JSON.stringify({ tujuan: false, sasaran: false, program: true, kegiatan: true, 'sub-kegiatan': false }))
const badanT = t ? bangunBadan(hasil, { kolom: t.kolom.map(k => k.taut), sembunyi: [], tebalInduk: false }) : null
ok('C5 hasilnya: program & kegiatan satu kolom, nama sama digabung jadi satu sel',
  !!badanT && badanT.rows.map(r => r[1].v).join('|') === 'PROGRAM A|KEGIATAN A1||PROGRAM B|KEGIATAN B1||PROGRAM C|KEGIATAN C1|JUMLAH'
  && badanT.rows[1][1].rs === 2 && badanT.rows[1][1].h !== true && badanT.rows[2][1].h === true, badanT?.rows.map(r => r[1].v).join('|'))
ok('C6 payload templat lolos skema (kunciLain ikut tersimpan)',
  !t || TabelPayloadSchema.safeParse({
    judul: 'x', kolom: t.kolom.map(k => k.judul), align: t.kolom.map(k => k.align), headerRows: 0,
    rows: badanT?.rows ?? [],
    tautan: { sumber: t.sumber, setelan: t.setelan, kolom: t.kolom.map(k => k.taut), kunciBaris: badanT?.kunciBaris ?? [],
      sembunyi: [], tebalInduk: false, ditarikPada: '2026-12-14 10:00', ringkas: 'uji', catatan: [] },
  }).success)

console.log(`\n${lulus} lulus, ${gagal.length} gagal${gagal.length ? ': ' + gagal.join(', ') : ''}`)
process.exit(gagal.length ? 1 : 0)
