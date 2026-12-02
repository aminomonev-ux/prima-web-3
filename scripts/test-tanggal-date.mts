// scripts/test-tanggal-date.mts — regresi "kolom DATE jatuh ke hari sebelumnya"
//
//   npx tsx scripts/test-tanggal-date.mts
//
// Audit 2026-09-29, temuan B1/B2/B8/B9 + I2. Mekanismenya satu: pool mysql2 ber-
// `timezone: '+07:00'` memulangkan kolom DATE sebagai 00:00 WIB = 17:00 UTC KEMARIN.
//   B1  PK: form memotong string ISO → tanggal dokumen mundur sehari tiap simpan;
//       Riwayat menampilkan H-1.
//   B2  BBA: `String(Date)` → teks panjang yang ditolak Zod saat realisasi disimpan ulang.
//   B8  Usulan: tanggal di unduhan Excel/PDF H-1.
//   B9  RIMA: rekap versi DPA H-1.
//   I2  `keIso` & pencabutan akses berjangka bergantung zona waktu proses.
//
// Bagian D menyentuh MySQL (hanya SELECT literal, tanpa tabel) dan DILEWATI kalau basis
// datanya tidak menyala — sisanya jalan di mesin mana pun.

import { readFileSync } from 'node:fs'
import { toDateStr, toDatetimeStr, tanggalHariIniWIB } from '../lib/shared/waktu-wib'
import * as tanggalBlud from '../lib/blud/tanggal'
import { kolomDate, kolomWaktu, periksaIsi } from './cek-tanggal-date.mjs'

// Env dimuat SEBELUM modul yang menyentuh `db.ts` diimpor — pool dibuat saat modul itu
// dievaluasi, jadi impor statis di atas akan membuatnya dengan kredensial kosong.
try {
  for (const b of readFileSync(new URL('../.env.local', import.meta.url), 'utf8').split(/\r?\n/)) {
    const t = b.trim()
    const i = t.indexOf('=')
    if (!t || t.startsWith('#') || i < 0) continue
    const k = t.slice(0, i).trim()
    if (process.env[k] === undefined) process.env[k] = t.slice(i + 1).trim().replace(/^["']|["']$/g, '')
  }
} catch { /* tanpa .env.local: bagian F dilewati di bawah */ }
const { fmtTanggalID } = await import('../lib/pk/docgen')
const { mapRow } = await import('../lib/data/buku-besar-aset')
const { PenerimaanSchema } = await import('../lib/data/bba-penerimaan-schemas')

let lulus = 0
const gagal: string[] = []
function cek(nama: string, syarat: boolean) {
  if (syarat) lulus++
  else gagal.push(nama)
}
function sama(nama: string, dapat: unknown, harap: unknown) {
  cek(`${nama} — dapat ${JSON.stringify(dapat)}, harap ${JSON.stringify(harap)}`, dapat === harap)
}
const baca = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
/** Komentar dibuang dulu — prosa yang menjelaskan bug lama tidak boleh ikut dicocokkan. */
const kode = (p: string) => baca(p).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^[ \t]*\/\/.*$/gm, '')

// Bentuk persis nilai yang dipulangkan mysql2 untuk DATE '2026-07-31' di pool ber-+07:00.
const DATE_DARI_MYSQL = new Date('2026-07-31T00:00:00+07:00')

// ── A. Helper bersama ────────────────────────────────────────────────────────
sama('A1 toDateStr(Date mysql2) = tanggal DB, bukan kemarin', toDateStr(DATE_DARI_MYSQL), '2026-07-31')
sama('A2 toDateStr string YYYY-MM-DD apa adanya', toDateStr('2026-07-31'), '2026-07-31')
sama('A3 toDateStr null → kosong', toDateStr(null), '')
sama('A4 hari ini WIB: 17:00 UTC = 00:00 WIB hari berikutnya',
  tanggalHariIniWIB(Date.parse('2026-09-28T17:00:00Z')), '2026-09-29')
sama('A5 hari ini WIB: 16:59 UTC masih hari yang sama',
  tanggalHariIniWIB(Date.parse('2026-09-28T16:59:59Z')), '2026-09-28')
// Pemanggil BLUD lama tetap mendapat fungsi yang SAMA, bukan salinan.
cek('A6 lib/blud/tanggal me-re-export toDateStr yang sama', tanggalBlud.toDateStr === toDateStr)
cek('A7 lib/blud/tanggal me-re-export tanggalHariIniWIB yang sama', tanggalBlud.tanggalHariIniWIB === tanggalHariIniWIB)
cek('A8 mekanisme bug lama memang ada (JSON memotong jadi kemarin)',
  JSON.parse(JSON.stringify(DATE_DARI_MYSQL)).slice(0, 10) === '2026-07-30')

// ── B. PK (B1) ───────────────────────────────────────────────────────────────
const RUTE_DETAIL = 'app/api/perjanjian-kinerja/dokumen/[id]/route.ts'
const RUTE_DAFTAR = 'app/api/perjanjian-kinerja/dokumen/route.ts'
const FORM_PK = 'app/(dashboard)/perjanjian-kinerja/form/form-client.tsx'
const POLA_FORMAT = "DATE_FORMAT(tanggal_dokumen, '%Y-%m-%d') AS tanggal_dokumen"
cek('B1 GET detail memformat tanggal_dokumen di SQL', kode(RUTE_DETAIL).includes(POLA_FORMAT))
cek('B2 GET daftar (Riwayat) memformat tanggal_dokumen di SQL', kode(RUTE_DAFTAR).includes(POLA_FORMAT))
cek('B3 docgen Word memformat tanggal_dokumen di SQL', kode('lib/pk/docgen.ts').includes(POLA_FORMAT))
cek('B4 form memuat tanggal lewat toDateStr', kode(FORM_PK).includes('tanggal_dokumen: toDateStr(h.tanggal_dokumen)'))
// Bawaan form pindah ke pembuat form kosong (`_types.ts`) — pemeriksaannya ikut, bukan dibuang.
cek('B5 tanggal bawaan form = hari ini WIB', /tanggal_dokumen: tanggalHariIniWIB\(\)/.test(kode('app/(dashboard)/perjanjian-kinerja/form/_types.ts')))
sama('B6 Word: "2026-05-23" → 23 Mei 2026', fmtTanggalID('2026-05-23'), '23 Mei 2026')
sama('B7 Word: tanggal 1 tanpa nol di depan', fmtTanggalID('2026-01-01'), '1 Januari 2026')

// ── C. BBA (B2) ──────────────────────────────────────────────────────────────
const baris = mapRow({ id: 1, tgl_realisasi: DATE_DARI_MYSQL, nilai_rencana: 0, nilai_realisasi: 0 })
sama('C1 mapRow: Date mysql2 → YYYY-MM-DD', baris.tgl_realisasi, '2026-07-31')
cek('C2 nilai itu LOLOS skema tanggal BBA (penerimaan, Tahap E — dulu skema realisasi menolak regex)',
  PenerimaanSchema.safeParse({ rencana_id: 1, expected_version: 0, tgl: baris.tgl_realisasi, vol: 1, harga_satuan: 0 }).success)
sama('C3 mapRow: string DATE_FORMAT dari SQL apa adanya', mapRow({ id: 1, tgl_realisasi: '2026-07-31' }).tgl_realisasi, '2026-07-31')
sama('C4 mapRow: kosong tetap null', mapRow({ id: 1, tgl_realisasi: null }).tgl_realisasi, null)
cek('C5 SELECT_COLS memformat tgl_realisasi',
  kode('lib/data/buku-besar-aset.ts').includes("DATE_FORMAT(b.tgl_realisasi, '%Y-%m-%d') AS tgl_realisasi"))

// ── D. Usulan (B8), RIMA (B9), akses berjangka (I2) ──────────────────────────
const EKSPOR = kode('app/(dashboard)/usulan-kebutuhan/_exports.ts')
sama('D1 ekspor Usulan: tidak ada lagi tanggal yang dipotong', (EKSPOR.match(/tanggal\?\.slice\(0, 10\)/g) ?? []).length, 0)
// Sejak unduhan seragam, Excel & PDF memakai SATU penyusun (`dokSubBidangUsulan`) — tanggalnya cukup lewat fmtTgl di situ.
sama('D2 ekspor Usulan: tanggal lewat fmtTgl di penyusun bersama Excel & PDF', (EKSPOR.match(/fmtTgl\(r\.tanggal\)/g) ?? []).length === 1
  && (EKSPOR.match(/dokSubBidangUsulan\(/g) ?? []).length >= 3, true)
cek('D3 RIMA BLUD memakai toDateStr', kode('lib/rima/blud-provider.ts').includes('const v = toDateStr(r.s)'))
cek('D4 keIso akses berjangka lewat toDateStr', kode('lib/admin/akses-berjangka.ts').includes('toDateStr(v)'))
cek('D5 pencabutan otomatis lewat toDateStr', kode('lib/admin/cabut-kedaluwarsa.ts').includes('berakhir: toDateStr(r.berakhir_pada)'))
cek('D6 pencabutan otomatis tidak lagi memakai getter lokal',
  !/berakhir_pada\.getDate\(\)|berakhir_pada\.getMonth\(\)/.test(kode('lib/admin/cabut-kedaluwarsa.ts')))

// ── E. Gate I (cek-tanggal-date.mjs) — dicoba dengan bentuk-bentuk lama ────────
const kolom = kolomDate(baca('docs/schema-mysql.sql'))
cek('E1 daftar kolom DATE dibaca dari skema: tanggal_dokumen', kolom.includes('tanggal_dokumen'))
cek('E2 …tgl_realisasi', kolom.includes('tgl_realisasi'))
cek('E3 …versi_tanggal', kolom.includes('versi_tanggal'))
cek('E4 DATETIME tidak ikut (created_at)', !kolom.includes('created_at'))
const kena = (teks: string) => periksaIsi(teks, kolom).map((s: { kode: string }) => s.kode)
cek('E5 menangkap "hari ini" UTC (bentuk lama form PK)', kena("const today = new Date().toISOString().slice(0, 10)").includes('ISO-POTONG'))
cek('E6 menangkap split(\'T\')[0]', kena("const t = d.toISOString().split('T')[0]").includes('ISO-POTONG'))
cek('E7 menangkap String(r.tgl_realisasi) (bentuk lama BBA)', kena('tgl_realisasi: r.tgl_realisasi ? String(r.tgl_realisasi) : null,').includes('STRING-DATE'))
cek('E8 menangkap tanggal_dokumen dipotong (bentuk lama form PK)', kena('tanggal_dokumen: String(h.tanggal_dokumen).slice(0, 10),').includes('POTONG-DATE'))
cek('E9 menangkap r.tanggal?.slice(0, 10) (bentuk lama ekspor Usulan)', kena("`${r.tanggal?.slice(0, 10) ?? ''}`").includes('POTONG-DATE'))
sama('E10 penanda tanggal-utc-ok membebaskan baris itu',
  kena("if (v instanceof Date) return v.toISOString().slice(0, 10) // tanggal-utc-ok: exceljs").length, 0)
sama('E11 kalimat di dalam komentar tidak dituduh', kena('/** dulu `new Date().toISOString().slice(0, 10)` */\nconst x = 1').length, 0)
sama('E12 kolom bukan DATE tidak dituduh', kena('const s = r.no_usulan.slice(0, 10)').length, 0)

// ── G. Kolom DATETIME/TIMESTAMP (susulan 2026-10-14) ─────────────────────────
// `String(Date)` = "Wed Oct 14 2026 13:41:35 GMT+0700 (…)": panel Riwayat LKJIP menampilkannya
// mentah, `tutup-data.ts` memotongnya 19 huruf jadi "Wed Oct 14 2026 13:".
const skemaTeks = baca('docs/schema-mysql.sql')
const kolomJam = kolomWaktu(skemaTeks).filter((k: string) => !kolom.includes(k))
cek('G1 daftar DATETIME dibaca dari skema: created_at, ditutup_pada, locked_at, finalized_at',
  ['created_at', 'ditutup_pada', 'locked_at', 'finalized_at'].every(k => kolomJam.includes(k)))
cek('G2 kolom DATE tidak masuk daftar DATETIME', !kolomJam.includes('tanggal_dokumen') && !kolomJam.includes('versi_tanggal'))
const kenaJam = (teks: string) => periksaIsi(teks, kolom, kolomJam).map((s: { kode: string }) => s.kode)
cek('G3 menangkap String(r.created_at) (bentuk lama Riwayat LKJIP)', kenaJam("    created_at: String(r.created_at ?? ''),").includes('STRING-WAKTU'))
cek('G4 menangkap String(...).slice(0, 19) (bentuk lama tutup-data BLUD)',
  kenaJam("    ditutup_pada:  String(r.ditutup_pada ?? '').slice(0, 19).replace('T', ' '),").includes('STRING-WAKTU'))
cek('G5 menangkap row?.ditutup_at (bentuk lama tutup-kas)', kenaJam('    ditutup_at: row?.ditutup_at != null ? String(row.ditutup_at) : null,').includes('STRING-WAKTU'))
sama('G6 toDatetimeStr tidak dituduh', kenaJam('    created_at: toDatetimeStr(r.created_at),').length, 0)
sama('G7 penanda tanggal-utc-ok membebaskan (token CAS Usulan berupa teks ISO)',
  kenaJam("setEditingUpdatedAt(String(header.updated_at ?? '')); // tanggal-utc-ok: teks ISO untuk CAS").length, 0)
sama('G8 tanpa daftar DATETIME aturan lama tetap seperti dulu', kena("    created_at: String(r.created_at ?? ''),").length, 0)

// toDatetimeStr — kembaran toDateStr untuk DATETIME.
sama('G9 Date → jam dinding WIB', toDatetimeStr(new Date('2026-10-14T06:41:35Z')), '2026-10-14 13:41:35')
sama('G10 lewat tengah malam WIB tidak mundur sehari', toDatetimeStr(new Date('2026-10-13T17:30:00Z')), '2026-10-14 00:30:00')
sama('G11 teks DATE_FORMAT apa adanya', toDatetimeStr('2026-10-14 13:41:35'), '2026-10-14 13:41:35')
sama('G12 teks ISO ber-Z digeser ke WIB (JSON dari Date)', toDatetimeStr('2026-10-14T06:41:35.000Z'), '2026-10-14 13:41:35')
sama('G13 kosong/null → ""', toDatetimeStr(null) + toDatetimeStr('') + toDatetimeStr(undefined), '')
sama('G14 Date tak sah → "" (bukan "Invalid Date")', toDatetimeStr(new Date('bukan tanggal')), '')
cek('G16 gerbang CI benar-benar mengoper daftar DATETIME ke pemeriksa',
  kode('scripts/cek-tanggal-date.mjs').includes("periksaIsi(fs.readFileSync(f, 'utf8'), kolom, kolomJam)")
  && kode('scripts/cek-tanggal-date.mjs').includes('const kolomJam = kolomWaktu(skema).filter('))
// Repo nyata: sepuluh tempat lama sudah lewat penolong (gerbang juga memindai seluruh repo).
for (const f of ['lib/lkjip/data.ts', 'lib/lkjip/versi.ts', 'lib/blud/pejabat-data.ts', 'lib/blud/tutup-data.ts', 'lib/blud/tutup-kas.ts', 'lib/data/kinerja.ts', 'app/api/kinerja/ssk/versi-list/route.ts', 'lib/data/kinerja-baca.ts']) {
  sama(`G15 ${f} bebas String(kolom DATETIME)`, periksaIsi(baca(f), kolom, kolomJam).filter((s: { kode: string }) => s.kode === 'STRING-WAKTU').length, 0)
}

// ── F. Basis data sungguhan (dilewati kalau MySQL mati) ──────────────────────
try {
  const { sql } = await import('../lib/data/db')
  const [r] = await sql`SELECT CAST('2026-07-31' AS DATE) AS d, DATE_FORMAT(CAST('2026-07-31' AS DATE), '%Y-%m-%d') AS f` as { d: unknown; f: string }[]
  cek('F1 mysql2 memang memulangkan objek Date untuk DATE', r.d instanceof Date)
  sama('F2 toDateStr atas nilai sungguhan', toDateStr(r.d), '2026-07-31')
  sama('F3 DATE_FORMAT memulangkan teks yang benar', r.f, '2026-07-31')
  const [w] = await sql`SELECT CAST('2026-10-14 13:41:35' AS DATETIME) AS d` as { d: unknown }[]
  cek('F4 mysql2 memulangkan objek Date untuk DATETIME juga', w.d instanceof Date)
  sama('F5 toDatetimeStr atas DATETIME sungguhan = jam yang tersimpan', toDatetimeStr(w.d), '2026-10-14 13:41:35')
  // Baris tabel sungguhan: hasil penolong = DATE_FORMAT MySQL atas kolom yang sama.
  const [u] = await sql`SELECT created_at AS d, DATE_FORMAT(created_at, '%Y-%m-%d %H:%i:%s') AS f FROM users ORDER BY id LIMIT 1` as { d: unknown; f: string }[]
  if (u) sama('F6 users.created_at: toDatetimeStr = DATE_FORMAT', toDatetimeStr(u.d), u.f)
} catch (e) {
  const kodeGalat = (e as { code?: string }).code ?? ''
  if (/ECONNREFUSED|ER_ACCESS_DENIED|ETIMEDOUT|ENOTFOUND/.test(kodeGalat)) console.log(`  --  F dilewati: MySQL tidak terjangkau (${kodeGalat})`)
  else gagal.push(`F galat tak terduga: ${String(e)}`)
}

console.log(`\n${lulus} pemeriksaan lulus · ${gagal.length} gagal`)
for (const g of gagal) console.log(`  GAGAL ${g}`)
process.exit(gagal.length ? 1 : 0)
