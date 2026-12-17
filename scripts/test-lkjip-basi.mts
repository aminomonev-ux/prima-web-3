// Uji perilaku halaman Data Modul Basi: cache lencana, tahun dari URL/WIB, tanpa batas 15 dokumen.
// npx tsx scripts/test-lkjip-basi.mts
import { readFileSync } from 'node:fs'
import { bacaCacheBasi, simpanCacheBasi, bersihkanCacheBasi } from '../lib/lkjip/basi-cache'
import { SELANG_PERIKSA_ULANG_MS } from '../lib/lkjip/kesegaran'
import { ambilInternal } from '../lib/lkjip/basi-server'
import { hasilAmbil, type AmbilJson } from '../lib/lkjip/sumber/umum'
import { tarikKinerjaRekap, setelanKinerjaRekap } from '../lib/lkjip/sumber/kinerja-rekap'
import { bangunBadan, nilaiPerbarui, type KolomTaut, type PayloadTabel, type Tautan } from '../lib/lkjip/tautan'
import type { ItemSskAktif } from '../lib/kinerja/rekap'
import type { ApiResult } from '../lib/shared/api'

let lulus = 0
const gagal: string[] = []
function ok(nama: string, syarat: boolean, rincian = '') {
  if (syarat) { lulus++; console.log(`  ok   ${nama}`) }
  else { gagal.push(nama); console.log(`  GAGAL ${nama}${rincian ? ' — ' + rincian : ''}`) }
}
const baca = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

bersihkanCacheBasi()
simpanCacheBasi(7, 2026, 3, 1000)
ok('Cache menyimpan angka per pengguna dan tahun', bacaCacheBasi(7, 2026, 1000 + SELANG_PERIKSA_ULANG_MS - 1) === 3)
ok('Cache kedaluwarsa sesudah 15 menit', bacaCacheBasi(7, 2026, 1000 + SELANG_PERIKSA_ULANG_MS) === null)
ok('Cache tidak bocor ke pengguna/tahun lain', bacaCacheBasi(8, 2026, 1001) === null && bacaCacheBasi(7, 2025, 1001) === null)
bersihkanCacheBasi()
ok('Pembersihan cache membuat angka lama hilang', bacaCacheBasi(7, 2026, 1001) === null)

const server = baca('lib/lkjip/basi-server.ts')
ok('Server memeriksa semua dokumen (tidak ada batas 15 / lainBelumDiperiksa)', !/batas\s*=\s*opts\.batas|lainBelumDiperiksa|LIMIT \$\{sqlInt/.test(server))
const page = baca('app/(dashboard)/lkjip/basi/page.tsx')
ok('Halaman membaca ?tahun= dan memakai tahun WIB bila tidak valid', page.includes('searchParams') && page.includes('tanggalHariIniWIB()') && page.includes('tahunSah('))
const klien = baca('app/(dashboard)/lkjip/basi/basi-client.tsx')
ok('Klien memakai tahun awal dari server (bukan jam browser)', klien.includes('useState(initialTahun)') && !klien.includes('new Date().getFullYear()'))
const menu = baca('app/(dashboard)/menu/menu-client.tsx')
ok('Lencana menu meminta tahun WIB', menu.includes('basi/ringkas?tahun=${tanggalHariIniWIB().slice(0, 4)}') && !menu.includes('basi/ringkas?tahun=${new Date().getFullYear()}'))
const data = baca('lib/lkjip/data.ts')
ok('Semua mutasi blok/dokumen membersihkan cache lencana', (data.match(/bersihkanCacheBasi\(\)/g) ?? []).length >= 13, String((data.match(/bersihkanCacheBasi\(\)/g) ?? []).length))
ok('Pulihkan versi ikut membersihkan cache', baca('lib/lkjip/versi.ts').includes('bersihkanCacheBasi()'))

// Reproduksi: tabel dengan pilihan "Baris tampil" (program/kegiatan). Pratinjau di layar memakai
// fetchJson (body di akar), pemeriksa server memakai ambilInternal — keduanya wajib melihat hasil sama.
const ITEMS_REPRO: ItemSskAktif[] = [
  { canonical_id: 'A', program: 'Program 1', kegiatan: 'Kegiatan 1', subkegiatan: 'Sub 1', uraian_ssk: 'SSK A', uraian: 'Item A', pagu: 1_200_000, months: null },
  { canonical_id: 'C', program: 'Program 1', kegiatan: 'Kegiatan 1B', subkegiatan: 'Sub 1B', uraian_ssk: 'SSK C', uraian: 'Item C', pagu: 600_000, months: null },
  { canonical_id: 'B', program: 'Program 2', kegiatan: 'Kegiatan 2', subkegiatan: 'Sub 2', uraian_ssk: 'SSK B', uraian: 'Item B', pagu: 2_400_000, months: null },
]
const jawabRepro = (url: string): ApiResult<unknown> => {
  const u = new URL(url, 'http://prima.lokal')
  if (u.pathname === '/api/kinerja/realisasi') {
    return { ok: true, rows: [], itemSsk: u.searchParams.get('sumber') === 'GAJI' ? ITEMS_REPRO : [],
      versi: { tipe: 'MURNI', seq: 0, dinolkan: false } }
  }
  return { ok: false, status: 404, message: 'Alamat tidak dikenal' }
}
const setelanFilter = setelanKinerjaRekap({ tahun: 2099, sdBulan: 11, kedalaman: 'kegiatan', fKegiatan: ['Kegiatan 1'] }, 2099)
const ambilLayar: AmbilJson = async url => structuredClone(jawabRepro(url))
const pratinjau = await tarikKinerjaRekap(setelanFilter, ambilLayar)
const kolomRepro: KolomTaut[] = [
  { isi: { jenis: 'sumber', kunci: 'label' }, bertingkat: true },
  { isi: { jenis: 'sumber', kunci: 'pagu' } },
  { isi: { jenis: 'sumber', kunci: 'realKeu' } },
  { isi: { jenis: 'sumber', kunci: 'pctKeu' } },
]
const badanRepro = bangunBadan(pratinjau, { kolom: kolomRepro, sembunyi: [], tebalInduk: true })
const tautanRepro: Tautan = {
  sumber: 'kinerja-rekap', setelan: setelanFilter as unknown as Record<string, unknown>, kolom: kolomRepro,
  kunciBaris: badanRepro.kunciBaris, sembunyi: [], tebalInduk: true, ditarikPada: '2099-01-01 00:00',
  ringkas: pratinjau.ringkas, catatan: pratinjau.catatan,
}
const payloadRepro: PayloadTabel & { tautan: Tautan } = {
  judul: '', kolom: ['Program/Kegiatan', 'Anggaran (Rp)', 'Realisasi (Rp)', 'Realisasi (%)'],
  align: ['left', 'right', 'right', 'right'], headerRows: 1,
  rows: [[{ v: 'Program/Kegiatan' }, { v: 'Anggaran (Rp)' }, { v: 'Realisasi (Rp)' }, { v: 'Realisasi (%)' }], ...badanRepro.rows],
  tautan: tautanRepro,
}
const fetchAsli = globalThis.fetch
globalThis.fetch = (async (input: string | URL | Request) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
  const body = jawabRepro(url)
  return new Response(JSON.stringify(body), {
    status: body.ok === false ? (typeof body.status === 'number' ? body.status : 500) : 200,
    headers: { 'content-type': 'application/json' },
  })
}) as typeof fetch
try {
  const ambilServer = ambilInternal('http://prima.lokal', 'prima_session=uji')
  const dariServer = await tarikKinerjaRekap(setelanFilter, ambilServer)
  const nilai = nilaiPerbarui(payloadRepro, dariServer)
  ok('Repro: pratinjau berfilter 3 baris, pemeriksa server melihat hasil yang sama (tak ada baris hilang)',
    pratinjau.baris.length === 3 && dariServer.baris.length === 3 && nilai.sama && nilai.ringkas.barisHilang.length === 0,
    `pratinjau=${pratinjau.baris.length} server=${dariServer.baris.length} sama=${nilai.sama} hilang=${nilai.ringkas.barisHilang.join('; ')}`)
} finally {
  globalThis.fetch = fetchAsli
}
const balasData = hasilAmbil(200, true, { ok: true, data: [1, 2] })
const balasGalat = hasilAmbil(400, false, { ok: false, error: 'Tahun salah' })
ok('hasilAmbil: body di akar diteruskan, endpoint ber-.data tetap .data, pesan galat dari laci error',
  balasData.ok && Array.isArray((balasData as { data?: unknown }).data) && !balasGalat.ok && balasGalat.message === 'Tahun salah',
  JSON.stringify([balasData, balasGalat]))

console.log(`\n${lulus} lulus, ${gagal.length} gagal`)
process.exit(gagal.length ? 1 : 0)
