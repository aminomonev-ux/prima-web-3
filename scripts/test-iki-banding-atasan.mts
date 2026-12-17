#!/usr/bin/env npx tsx
// scripts/test-iki-banding-atasan.mts — banding rinci RHK atasan untuk IKI bawahan (butir 20).
// Konsep: docs/konsep/iki/CONCEPT-iki-banding-atasan.md
// Jalankan: npx tsx scripts/test-iki-banding-atasan.mts
import { readFileSync } from 'node:fs'
import {
  bandingAtasan, terapkanBandingAtasan, kunciAtasan, kalimatSpandukAtasan, jumlahPerubahanAtasan,
  type KartuBawahanLengkap, type KartuAtasan,
} from '../lib/iki/banding-atasan'

let lulus = 0
const gagal: string[] = []
function ok(nama: string, syarat: unknown, ket = '') {
  if (syarat) { lulus++; console.log(`  ok  ${nama}`) }
  else { gagal.push(nama); console.log(`FAIL  ${nama}${ket ? ' — ' + ket : ''}`) }
}
const baca = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

const atasan: KartuAtasan[] = [
  { atasan_rhk_id: 11, rhk: 'RHK A', indikator: 'Ind A', aspek_b: 'Akumulatif', target_tahunan: '100', target_tw: ['25', '25', '25', '25'] },
  { atasan_rhk_id: 12, rhk: 'RHK B', indikator: 'Ind B', aspek_b: 'Progres Positif', target_tahunan: '20', target_tw: ['5', '5', '5', '5'] },
  { atasan_rhk_id: 13, rhk: 'RHK Baru', indikator: 'Ind Baru', aspek_b: 'Akumulatif', target_tahunan: '10', target_tw: ['2', '3', '2', '3'] },
  { atasan_rhk_id: 14, rhk: 'RHK Lain', indikator: 'Ind Lain', aspek_b: 'Akumulatif', target_tahunan: '1', target_tw: ['0', '0', '0', '1'] },
]
const kartu = (isi: Partial<KartuBawahanLengkap>): KartuBawahanLengkap => ({
  rhk_intervensi: 'RHK A',
  rhk: 'RHK A', indikator: 'Ind A', aspek_b: 'Akumulatif', target_tahunan: '100',
  atasan_rhk_id: 11,
  triwulan: ['25', '25', '25', '25'].map(target_tw => ({ target_tw })),
  ...isi,
})

console.log('A. Pembanding teks')
const sama = bandingAtasan([kartu({})], atasan)
ok('A1 kartu sama persis → tidak ada perubahan', jumlahPerubahanAtasan(sama) === 0 && kalimatSpandukAtasan(sama) === null)
const beda = bandingAtasan([kartu({ rhk: 'RHK A lama', indikator: 'Ind A lama', aspek_b: 'Pengulangan', target_tahunan: '90', triwulan: [{ target_tw: '20' }, { target_tw: '25' }, { target_tw: '25' }, { target_tw: '25' }] })], atasan)
ok('A2 kolom RHK, Indikator, Cara hitung, Target tahunan, TW I ikut dilaporkan lama → baru',
  beda.berubah.length === 1 && beda.berubah[0].kolom.map(k => k[0]).join(',') === 'RHK,Indikator,Cara hitung,Target tahunan,Target TW I'
  && beda.berubah[0].kolom[0][1] === 'RHK A lama' && beda.berubah[0].kolom[0][2] === 'RHK A', JSON.stringify(beda.berubah[0]?.kolom))
ok('A3 beda huruf besar/spasi saja tidak dianggap beda', bandingAtasan([kartu({ rhk: '  rhk   a ', indikator: 'IND A', target_tahunan: ' 100 ' })], atasan).berubah.length === 0)
const idBasi = bandingAtasan([kartu({ rhk: 'RHK A', atasan_rhk_id: 999 })], atasan)
ok('A4 atasan_rhk_id basi tetap dipasangkan lewat teks', idBasi.berubah.length === 0 && idBasi.hilang.length === 0)
const hint = bandingAtasan([
  kartu({ rhk: 'Ejaan Lama', indikator: 'Ejaan Lama', atasan_rhk_id: 12 }),
], atasan)
ok('A5 pasangan lewat petunjuk atasan_rhk_id bila teks tidak cocok (masih menunjuk baris atasan yang ada)',
  hint.berubah.length === 1 && hint.berubah[0].ke.rhk === 'RHK B')

console.log('\nB. Hilang, baru, ambigu')
const hilangBaru = bandingAtasan([
  kartu({ rhk_intervensi: 'RHK Baru', rhk: 'RHK Hilang', indikator: 'Ind Hilang', atasan_rhk_id: null }),
], atasan)
ok('B1 kartu bawahan tanpa padanan di atasan → hilang', hilangBaru.hilang.join() === '0')
ok('B2 RHK atasan yang cocok grup bawahan ditawarkan sebagai kartu baru',
  hilangBaru.baruDiAtasan.length === 1 && hilangBaru.baruDiAtasan[0].ke.rhk === 'RHK Baru' && hilangBaru.baruDiAtasan[0].grup === 'RHK Baru')
ok('B3 RHK atasan tanpa grup bawahan yang cocok tidak ditawarkan', !hilangBaru.baruDiAtasan.some(b => b.ke.rhk === 'RHK Lain'))
const kembar = bandingAtasan([kartu({}), kartu({})], atasan)
ok('B4 kartu kembar/ambigu tidak dipasangkan & dihitung takBerpasangan', kembar.takBerpasangan >= 2 && kembar.berubah.length === 0, JSON.stringify(kembar))
const atasanKembar = bandingAtasan([kartu({})], [...atasan, { ...atasan[0], atasan_rhk_id: 99 }])
ok('B5 atasan kembar → tidak dinilai, tidak ditebak', atasanKembar.berubah.length === 0 && atasanKembar.takBerpasangan >= 1)

console.log('\nC. Penerap (berhenti di form)')
const pilih = new Set([kunciAtasan.samakan(0), kunciAtasan.tambah(hilangBaru.baruDiAtasan[0].kunci)])
const siswa = [kartu({ rhk: 'RHK A lama', target_tahunan: '90', triwulan: [{ target_tw: '20' }, { target_tw: '25' }, { target_tw: '25' }, { target_tw: '25' }], uraian: 'Uraian milik pegawai', target_aksi: 'Taksi' } as Partial<KartuBawahanLengkap> & { uraian?: string; target_aksi?: string })]
const hasilC = { ...beda, hilang: [] as number[], baruDiAtasan: hilangBaru.baruDiAtasan }
const ter = terapkanBandingAtasan(siswa, hasilC, pilih, b => kartu({
  rhk_intervensi: b.grup, rhk: b.ke.rhk, indikator: b.ke.indikator, target_tahunan: b.ke.target_tahunan ?? '',
  triwulan: (b.ke.target_tw ?? []).map(target_tw => ({ target_tw: target_tw ?? '' })),
}))
ok('C1 kartu terpilih disamakan dengan atasan', ter[0].rhk === 'RHK A' && ter[0].target_tahunan === '100' && ter[0].triwulan[0].target_tw === '25')
ok('C2 Uraian & Target Aksi milik pegawai tidak tersentuh', (ter[0] as unknown as { uraian?: string }).uraian === 'Uraian milik pegawai' && (ter[0] as unknown as { target_aksi?: string }).target_aksi === 'Taksi')
ok('C3 kartu baru dari atasan ditambahkan', ter.length === 2 && ter[1].rhk === 'RHK Baru' && ter[1].triwulan.map(t => t.target_tw).join(',') === '2,3,2,3')
ok('C4 pilihan kosong tidak mengubah apa pun', terapkanBandingAtasan(siswa, hasilC, new Set(), () => kartu({})).length === 1)
ok('C5 kalimat spanduk menyebut jumlah kartu berbeda & hilang',
  kalimatSpandukAtasan(beda) === 'Dokumen atasan berubah: 1 kartu isinya berbeda.' && kalimatSpandukAtasan(hilangBaru) === 'Dokumen atasan berubah: 1 kartu tidak ada lagi di atasan.')

console.log('\nD. Sambungan')
const EDIT = baca('app/(dashboard)/iki/[id]/editor-client.tsx')
ok('D1 editor memuat rincian atasan hanya saat spanduk stale tampil (DRAFT, bukan CUSTOM)',
  EDIT.includes('/api/iki/import-atasan?dokumen_id=') && EDIT.includes('doc.atasan_stale') && EDIT.includes('!readOnly && !isCustom'))
ok('D2 editor memakai SpandukSelaras + DialogSelaras dan berhenti di form',
  EDIT.includes('bandingAtasan(doc.rhk, atasanKini.rows)') && EDIT.includes('<SpandukSelaras kalimat={kalimatAtasan}') && EDIT.includes('terapkanPerbaruiAtasan'))
ok('D3 getRhkAtasan membaca target TW (satu kueri)', /SELECT t\.rhk_id, t\.triwulan, t\.target_tw/.test(baca('lib/data/iki.ts')))
ok('D4 dokumen konsep diberi status pelaksanaan', baca('docs/konsep/iki/CONCEPT-iki-banding-atasan.md').includes('Status pelaksanaan'))

console.log(`\n${lulus} lulus, ${gagal.length} gagal${gagal.length ? ': ' + gagal.join(', ') : ''}`)
process.exit(gagal.length ? 1 : 0)
