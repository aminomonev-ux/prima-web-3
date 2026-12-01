#!/usr/bin/env npx tsx
// scripts/buat-sql-kategori-modal.mts — Excel "Rekap Master Akun" BLUD → SQL pengisi Master Kategori BBA induk "Modal"
// (jenis kategori + kode rekening + kelompok KIB), supaya tidak diketik satu per satu di Master → Kategori.
//
// Pakai: npx tsx scripts/buat-sql-kategori-modal.mts <rekap_master_akun.xlsx> [--tingkat=daun|sub-rincian] [--keluar=berkas.sql]
//   --tingkat=daun         (bawaan) akun paling rinci — yang dipakai baris DPA
//   --tingkat=sub-rincian  satu tingkat di atasnya (mis. "Belanja Modal Alat Kantor"), jauh lebih sedikit
// SQL yang dihasilkan aman diulang: kode yang sudah ada di Modal dilewati, baris yang sudah ada tidak diubah.
import ExcelJS from 'exceljs'
import { readFileSync, writeFileSync } from 'node:fs'
import { basename } from 'node:path'
import { polosSelExcel } from '../lib/shared/excel-sel'
import { kelompokKodeModal, KELOMPOK_KIB_BAWAAN } from '../lib/bba/kategori'

const argv = process.argv.slice(2)
const berkas = argv.find(a => !a.startsWith('--'))
const opsi = (n: string) => argv.find(a => a.startsWith(`--${n}=`))?.slice(n.length + 3)
const tingkat = opsi('tingkat') ?? 'daun'
if (!berkas || !['daun', 'sub-rincian'].includes(tingkat)) {
  console.error('Pakai: npx tsx scripts/buat-sql-kategori-modal.mts <rekap_master_akun.xlsx> [--tingkat=daun|sub-rincian] [--keluar=berkas.sql]')
  process.exit(1)
}

export const KIB_ASET_TETAP_LAINNYA = 'ASET TETAP LAINNYA'
export const KIB_TAK_BERWUJUD = 'ASET TAK BERWUJUD'

/**
 * Kelompok KIB dari KODE, bukan kata kunci nama: segmen ke-7 (indeks 6) = rincian objek di kedua bentuk kode
 * (`5.2.0.2.9.9.07…` dan `5.2.02.99.99.9999.07…`). 07 di Peralatan & Mesin = Alat Kedokteran dan Kesehatan;
 * 08 di Aset Tetap Lainnya = Aset Tidak Berwujud. Kata kunci ("rumah sakit") akan menjadikan ambulans ALKES.
 */
export function kelompokKibAkun(kode: string): string | null {
  const g = kelompokKodeModal(kode)
  const rincian = kode.split('.')[6]
  switch (g) {
    case 1: return 'TANAH'
    case 2: return rincian === '07' ? 'ALKES & ALDOK' : 'PERALATAN DAN MESIN'
    case 3: return 'GEDUNG DAN BANGUNAN'
    case 4: return 'JALAN, IRIGASI, DAN JARINGAN'
    case 5: return rincian === '08' ? KIB_TAK_BERWUJUD : KIB_ASET_TETAP_LAINNYA
    case 6: return KIB_TAK_BERWUJUD
    default: return null
  }
}

type Akun = { kode: string; kode_asal: string; nama: string; baris: number }

async function bacaAkun(path: string): Promise<{ akun: Akun[]; peringatan: string[] }> {
  const wb = new ExcelJS.Workbook()
  await wb.xlsx.load(readFileSync(path) as unknown as ArrayBuffer)
  const ws = wb.worksheets[0]
  if (!ws) throw new Error('Berkas tidak punya lembar.')
  const teks = (r: number, c: number) => String(polosSelExcel(ws.getRow(r).getCell(c)) ?? '').trim()

  let kepala = 0, kKode = 0, kUraian = 0
  for (let r = 1; r <= Math.min(ws.rowCount, 30) && !kepala; r++) {
    for (let c = 1; c <= Math.min(ws.columnCount, 10); c++) {
      const t = teks(r, c).toLowerCase()
      if (t === 'kode') kKode = c
      if (t === 'uraian') kUraian = c
    }
    if (kKode && kUraian) kepala = r
    else { kKode = 0; kUraian = 0 }
  }
  if (!kepala) throw new Error('Baris kepala "Kode" / "Uraian" tidak ditemukan di 30 baris pertama.')

  const akun: Akun[] = []
  const peringatan: string[] = []
  let penuh: string[] = []
  for (let r = kepala + 1; r <= ws.rowCount; r++) {
    const asal = teks(r, kKode), nama = teks(r, kUraian).replace(/\s+/g, ' ')
    if (!asal || !nama || /^\(\d+\)$/.test(asal)) continue
    let kode = asal.replace(/\s+/g, '')
    // ". . . . . .05.01.0004.0001" = enam segmen awal sama dengan kode lengkap sebelumnya (cara Master Akun menyingkat).
    const singkat = /^\.+/.exec(kode)
    if (singkat) {
      const n = singkat[0].length
      if (penuh.length < n) { peringatan.push(`baris ${r}: kode singkat "${asal}" tanpa kode lengkap sebelumnya — dilewati`); continue }
      kode = [...penuh.slice(0, n), kode.slice(n)].join('.')
    } else if (/^\d+(\.\d+)+$/.test(kode)) {
      penuh = kode.split('.')
    }
    if (!/^\d+(\.\d+)+$/.test(kode)) continue // judul kelompok berspasi "5.2.0.1. ." dan sejenisnya
    akun.push({ kode, kode_asal: asal, nama, baris: r })
  }
  return { akun, peringatan }
}

const q = (s: string) => `'${s.replace(/\\/g, '\\\\').replace(/'/g, "''")}'`

const { akun, peringatan } = await bacaAkun(berkas)
const perKode = new Map<string, Akun>()
for (const a of akun) {
  const ada = perKode.get(a.kode)
  if (!ada) perKode.set(a.kode, a)
  else if (ada.nama.toLowerCase() !== a.nama.toLowerCase()) peringatan.push(`kode ${a.kode} berulang dengan uraian lain (baris ${ada.baris} "${ada.nama}" dipakai, baris ${a.baris} "${a.nama}" diabaikan)`)
}
const semua = [...perKode.values()]
const modal = semua.filter(a => kelompokKodeModal(a.kode) !== null)
const kodeSet = new Set(semua.map(a => a.kode))
const punyaAnak = (k: string) => { for (const x of kodeSet) if (x.startsWith(k + '.')) return true; return false }
const terpilih = modal
  .filter(a => (tingkat === 'daun' ? !punyaAnak(a.kode) : a.kode.split('.').length === 8))
  .map(a => ({ ...a, kib: kelompokKibAkun(a.kode)!, nama: a.nama.slice(0, 255) }))
  .sort((a, b) => a.baris - b.baris)

const perKib = new Map<string, number>()
for (const t of terpilih) perKib.set(t.kib, (perKib.get(t.kib) ?? 0) + 1)
const kibBaru = [...perKib.keys()].filter(k => !(KELOMPOK_KIB_BAWAAN as readonly string[]).includes(k))
const namaKembar = terpilih.length - new Set(terpilih.map(t => t.nama.toLowerCase())).size

const tgl = new Date().toISOString().slice(0, 10)
const keluar = opsi('keluar') ?? `docs/migrations/data-bba-kategori-modal-${tgl.replace(/-/g, '')}.sql`
const L: string[] = []
L.push(
  '-- ═══════════════════════════════════════════════════════════════════════════════════════════════════',
  `-- DATA Master Kategori BBA — induk "Modal" diisi dari ${basename(berkas)} (${modal.length} akun belanja modal 5.2).`,
  `-- Dibuat ${tgl} oleh scripts/buat-sql-kategori-modal.mts, tingkat "${tingkat}": ${terpilih.length} jenis kategori.`,
  '-- Kelompok KIB dari KODE rekening (bukan kata kunci nama):',
  ...[...perKib].map(([k, n]) => `--   ${k.padEnd(36)} ${n} jenis`),
  ...(kibBaru.length ? [`-- Kelompok KIB yang BELUM ada sebagai bawaan dan ikut dibuat (kustom, bisa dihapus dari Master): ${kibBaru.join(', ')}.`] : []),
  '--',
  '-- CARA PAKAI (server kantor, SESUDAH migration-bba-master-kategori.sql):',
  '--   1. Cadangkan:  mysqldump -u prima -p prima_db bba_kategori_aset bba_kelompok_kib > cadangan-kategori.sql',
  '--   2. Jalankan berkas ini (HeidiSQL: buka → Execute, atau mysql -u prima -p prima_db < berkas.sql).',
  '--   3. Hasil terakhir menampilkan jumlah jenis Modal per kelompok KIB. Buka Master → Kategori untuk memeriksa.',
  '-- AMAN DIULANG: jenis yang kodenya sudah ada di Modal dilewati (juga yang tersimpan dengan kode singkat ". . . . . ."',
  '-- dan nama sama). Jenis/kelompok yang sudah ada TIDAK diubah. Tidak ada yang dihapus.',
  '-- Kode disimpan LENGKAP (5.2.0.2.9.9.05.01.0004.0001), bukan bentuk singkat ". . . . . .05.01.0004.0001" di Master Akun.',
  '-- ═══════════════════════════════════════════════════════════════════════════════════════════════════',
  'SET NAMES utf8mb4;',
  'START TRANSACTION;',
  '',
)
if (kibBaru.length) {
  L.push(
    '-- 1. Kelompok KIB kustom yang dipakai',
    'INSERT INTO bba_kelompok_kib (nama, bawaan, urutan)',
    `SELECT v.nama, 0, m.mx + v.n FROM (${kibBaru.map((k, i) => `SELECT ${q(k)} AS nama, ${i + 1} AS n`).join(' UNION ALL ')}) v`,
    '  CROSS JOIN (SELECT COALESCE(MAX(urutan), 0) AS mx FROM bba_kelompok_kib) m',
    ' WHERE NOT EXISTS (SELECT 1 FROM bba_kelompok_kib k WHERE LOWER(TRIM(k.nama)) = LOWER(v.nama));',
    '',
  )
}
L.push(
  '-- 2. Jenis kategori Modal',
  "SET @modal := (SELECT id FROM bba_kategori_induk WHERE LOWER(TRIM(nama)) = 'modal' LIMIT 1);",
  'SET @dasar := (SELECT COALESCE(MAX(urutan), 0) FROM bba_kategori_aset WHERE kategori_id = @modal);',
  '',
)
terpilih.forEach((t, i) => {
  const kodeAsal = t.kode_asal.replace(/\s+/g, '')
  L.push(
    `INSERT INTO bba_kategori_aset (kategori_id, nama, kode_rekening, kelompok_kib, urutan) SELECT @modal, ${q(t.nama)}, ${q(t.kode)}, ${q(t.kib)}, @dasar + ${i + 1} FROM DUAL`
    + ` WHERE @modal IS NOT NULL AND NOT EXISTS (SELECT 1 FROM bba_kategori_aset k WHERE k.kategori_id = @modal AND (REPLACE(COALESCE(k.kode_rekening, ''), ' ', '') = ${q(t.kode)}`
    + (kodeAsal !== t.kode ? ` OR (REPLACE(COALESCE(k.kode_rekening, ''), ' ', '') = ${q(kodeAsal)} AND LOWER(TRIM(k.nama)) = LOWER(${q(t.nama)}))` : '')
    + '));',
  )
})
L.push(
  '',
  'COMMIT;',
  '',
  "SELECT IF(@modal IS NULL, 'GAGAL: kategori induk Modal tidak ada — jalankan migration-bba-master-kategori.sql dulu', 'selesai') AS status;",
  "SELECT COALESCE(kelompok_kib, '(tanpa kelompok)') AS kelompok_kib, COUNT(*) AS jenis FROM bba_kategori_aset WHERE kategori_id = @modal GROUP BY kelompok_kib ORDER BY kelompok_kib;",
  '',
)
writeFileSync(keluar, L.join('\n'))

console.log(`Akun di berkas: ${semua.length} · belanja modal 5.2: ${modal.length} · terpilih (${tingkat}): ${terpilih.length}`)
for (const [k, n] of perKib) console.log(`  ${k.padEnd(36)} ${n}`)
if (namaKembar) console.log(`Nama jenis kembar (kode beda, nama sama): ${namaKembar}`)
for (const p of peringatan) console.log(`PERINGATAN ${p}`)
console.log(`Ditulis: ${keluar}`)
