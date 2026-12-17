// Uji perilaku halaman Data Modul Basi: cache lencana, tahun dari URL/WIB, tanpa batas 15 dokumen.
// npx tsx scripts/test-lkjip-basi.mts
import { readFileSync } from 'node:fs'
import { bacaCacheBasi, simpanCacheBasi, bersihkanCacheBasi } from '../lib/lkjip/basi-cache'
import { SELANG_PERIKSA_ULANG_MS } from '../lib/lkjip/kesegaran'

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

console.log(`\n${lulus} lulus, ${gagal.length} gagal`)
process.exit(gagal.length ? 1 : 0)
