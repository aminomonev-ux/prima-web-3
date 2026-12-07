// scripts/test-pusat-kendali-tahap6b.mts — regresi Pusat Kendali Tahap 6: W1 wewenang khusus & W5 folder Drive
//
//   npx tsx --env-file=.env.local scripts/test-pusat-kendali-tahap6b.mts
//
// Konsep: docs/konsep/sistem/CONCEPT-pusat-kendali.md §2.4 (W1, W5), §9 Tahap 6.
// Bagian E memakai MySQL sungguhan: akun uji `uji.tk6b.*` + baris `drive_uji_terakhir` dipulihkan. Tanpa DB: GAGAL.

import { fileURLToPath } from 'node:url'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { WEWENANG_KHUSUS, wewenangModul, wewenangPeran } from '../lib/akses/wewenang-khusus'
import { tinjauFolderDrive, type AkunEmail } from '../lib/admin/folder-drive-tinjauan'
import * as konstanta from '../lib/constants'
import * as bludSchemas from '../lib/blud/schemas'
import * as bludRealisasi from '../lib/blud/realisasi-schemas'
import * as kinerjaSchemas from '../lib/data/kinerja-schemas'
import * as kinerjaPeran from '../lib/kinerja/peran'
import * as renaksiPeran from '../lib/renaksi/peran'
import * as pkPeran from '../lib/pk/peran'
import * as guard from '../lib/security/guard'

let lulus = 0
const gagal: string[] = []
function cek(nama: string, syarat: boolean, rincian = '') { if (syarat) lulus++; else gagal.push(rincian ? `${nama} — ${rincian}` : nama) }
const akar = fileURLToPath(new URL('..', import.meta.url))
const baca = (p: string) => readFileSync(join(akar, p), 'utf8')
const kode = (p: string) => baca(p).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^[ \t]*\/\/.*$/gm, '')

function berkasTs(dir: string, hasil: string[] = []): string[] {
  for (const n of readdirSync(join(akar, dir))) {
    const p = join(dir, n)
    if (n === 'node_modules' || n.startsWith('.')) continue
    if (statSync(join(akar, p)).isDirectory()) berkasTs(p, hasil)
    else if (/\.(ts|tsx)$/.test(n)) hasil.push(p)
  }
  return hasil
}

/**
 * Konstanta peran yang SENGAJA bukan wewenang khusus. Tiap baris wajib beralasan; nama yang tidak ada lagi di kode
 * membuat uji merah (daftar pengecualian yang basi menyembunyikan konstanta baru bernama sama).
 */
const SENGAJA_BUKAN: Record<string, string> = {
  ADMIN_ROLES: 'struktur peran (pengelompokan), bukan pemberian wewenang',
  ALL_ROLES: 'daftar semua peran untuk pemilih di Admin Panel',
  BIDANG_ROLES: 'struktur peran',
  SUBBIDANG_ROLES: 'struktur peran',
  PROMOTION_SOURCE_ROLES: 'tangga promosi peran, tampil di tab Promosi Peran',
  PROMOTION_TARGET_ROLES: 'tangga promosi peran',
  PERAN_PENGUBAH_PAGU: 'sejak Tahap 5b bawaan menu Pagu BLUD Usulan — tampil & diatur di matriks menu',
  PERAN_MENU_USULAN: 'langkah alur Usulan = menu `hanyaUntukPeran`, sudah tampil di matriks + baris terkunci',
  PERAN_EDIT_KINERJA: 'bawaan menu E-Anggaran, diatur di matriks',
  PK_EDIT_ROLES: 'bawaan menu PK (dasar tabel peran), diatur di matriks',
}
const POLA_PINTU = /_ALLOWED_ROLES$/ // pintu modul (`peranBawaanModul`) — tampil sebagai Akses modul

// ── A. Registry ──────────────────────────────────────────────────────────────
{
  const sumber: Record<string, unknown> = {
    ...konstanta, ...bludSchemas, ...bludRealisasi, ...kinerjaSchemas, ...kinerjaPeran, ...renaksiPeran, ...pkPeran, ...guard,
  }
  const beda = WEWENANG_KHUSUS.filter((w) => {
    const asal = sumber[w.asal]
    if (w.asal === 'LANTAI_EDIT') return !Object.values(asal as Record<string, unknown>).includes(w.peran)
    return asal !== w.peran
  }).map((w) => w.kunci)
  cek('A1 tiap entri MEMAKAI konstanta asalnya (identitas sama, bukan salinan)', beda.length === 0, beda.join(','))
  cek('A2 kunci unik', new Set(WEWENANG_KHUSUS.map((w) => w.kunci)).size === WEWENANG_KHUSUS.length)
  cek('A3 tak ada entri berperan kosong', WEWENANG_KHUSUS.every((w) => w.peran.length > 0))

  const ditemukan = new Set<string>()
  for (const f of [...berkasTs('lib'), ...berkasTs('app'), ...berkasTs('components')]) {
    for (const m of baca(f).matchAll(/export const ([A-Z0-9_]+)\b/g)) {
      const n = m[1]
      if (/_ROLES$/.test(n) || /^PERAN_/.test(n) || /^LANTAI_/.test(n)) ditemukan.add(n)
    }
  }
  const terdaftar = new Set(WEWENANG_KHUSUS.map((w) => w.asal))
  const lepas = [...ditemukan].filter((n) => !terdaftar.has(n) && !(n in SENGAJA_BUKAN) && !POLA_PINTU.test(n))
  cek('A4 pemindai: tiap `*_ROLES`/`PERAN_*`/`LANTAI_*` terdaftar di WEWENANG_KHUSUS atau beralasan', lepas.length === 0, lepas.join(','))
  const basi = Object.keys(SENGAJA_BUKAN).filter((n) => !ditemukan.has(n))
  cek('A5 pengecualian tidak basi', basi.length === 0, basi.join(','))
  const hantu = [...terdaftar].filter((n) => !ditemukan.has(n))
  cek('A6 asal yang disebut registry memang ada di kode', hantu.length === 0, hantu.join(','))

  const pemakaiKlien = [...berkasTs('app'), ...berkasTs('components'), ...berkasTs('lib')].filter((f) => {
    const s = baca(f)
    return /^['"]use client['"]/m.test(s) && /^import (?!type )[^;]*['"]@\/lib\/akses\/wewenang-khusus['"]/m.test(s)
  })
  cek('A7 berkas klien tidak mengimpor registry (menyeret mysql2)', pemakaiKlien.length === 0, pemakaiKlien.join(','))
}

// ── B. Siapa memegang apa ────────────────────────────────────────────────────
{
  const k = (r: string, t?: Set<string>) => wewenangPeran(r, t).map((w) => w.kunci)
  cek('B1 KEUANGAN: buka periode BLUD', k('KEUANGAN').includes('blud-buka-periode') && !k('KEUANGAN').includes('blud-hapus-versi'))
  cek('B2 SUPER_ADMIN: tembus sakelar; ADMIN tidak', k('SUPER_ADMIN').includes('tembus-sakelar') && !k('ADMIN').includes('tembus-sakelar'))
  cek('B3 sub-bidang biasa: tidak satu pun', k('PROGRAM').length === 0)
  const t = wewenangPeran('KEUANGAN', new Set())
  cek('B4 modul tertutup bagi orangnya → tidak berlaku (tetap disebut)', t.find((w) => w.kunci === 'blud-buka-periode')?.berlaku === false)
  const sa = wewenangPeran('SUPER_ADMIN', new Set())
  cek('B5 wewenang lintas modul selalu berlaku', sa.find((w) => w.kunci === 'tembus-sakelar')?.berlaku === true && sa.find((w) => w.kunci === 'tembus-sakelar')?.modul === 'Semua modul')
  cek('B6 tanpa daftar modul: semua berlaku (tab Peran)', wewenangPeran('ADMIN').every((w) => w.berlaku))
  cek('B7 wewenangModul: BBA kini punya baris terkunci', wewenangModul('buku_besar_aset').length === 1 && wewenangModul('lkjip').length === 0)
  cek('B8 label PK dari LABEL_MENU_PK', wewenangModul('perjanjian_kinerja').map((w) => w.aksi).join('|') === 'Ubah Master Pejabat|Ubah Master Unit')
}

// ── C. Pemakai ───────────────────────────────────────────────────────────────
{
  const r = kode('app/api/admin/menu-access/route.ts')
  cek('C1 baris terkunci Admin Panel dari registry', r.includes('const khusus = wewenangModul(appKey).map((w) => ({ label: w.aksi, peran: w.peran }))') && r.includes('return khusus'))
  cek('C2 route tidak lagi menyalin daftar peran sendiri', !/BLUD_HAPUS_VERSI_ROLES|MASTER_HAPUS_ROLES|PERAN_ADMIN_RENAKSI|LANTAI_EDIT|PERAN_PEMBATAL_FINAL/.test(r))
  cek('C3 tab Peran menerima wewenang peran', r.includes('wewenangPeran: wewenangPeran(role),'))
  cek('C4 berkas orang menghitung wewenang dari peran + modul terbuka', kode('lib/admin/pusat-akses.ts').includes('wewenang: wewenangPeran(u.role, terbuka),'))
  const pa = kode('app/(dashboard)/admin/_panels/TabPusatAkses.tsx')
  cek('C5 berkas orang menampilkan daftar', pa.includes('{berkas.wewenang.length > 0 && (') && pa.includes("className={w.berlaku ? '' : 'mati'}"))
  cek('C6 tab Peran menampilkan daftar', kode('app/(dashboard)/admin/_panels/MenuAccessPanel.tsx').includes("wewenang={data?.scope === 'role' ? data.wewenangPeran ?? [] : null}"))
}

// ── D. W5 folder Drive ───────────────────────────────────────────────────────
{
  const akun: AkunEmail[] = [
    { email: 'Aktif@Kantor.go.id', username: 'aktif', status: 'AKTIF', diarsipkan: false },
    { email: 'mati@kantor.go.id', username: 'mati', status: 'NONAKTIF', diarsipkan: false },
    { email: 'arsip@kantor.go.id', username: 'arsip', status: 'AKTIF', diarsipkan: true },
    { email: null, username: 'tanpa', status: 'AKTIF', diarsipkan: false },
  ]
  cek('D1 belum pernah diuji', tinjauFolderDrive(null, akun).adaData === false && tinjauFolderDrive(null, akun).waktu === null)
  const lama = tinjauFolderDrive({ waktu: '2026-11-01 08:00:00', berbagi: { takTerbaca: 2 } }, akun)
  cek('D2 uji lama tanpa email pemegang: waktu tetap, adaData false', lama.adaData === false && lama.waktu === '2026-11-01 08:00:00' && lama.takTerbaca === 2)
  const h = tinjauFolderDrive({
    waktu: '2026-12-03 09:00:00', akun: { email: 'prima@drive.id' },
    berbagi: { takTerbaca: 1, pemegang: [
      { nama: 'A', folderId: 'a', email: ['aktif@kantor.go.id', 'MATI@kantor.go.id', 'luar@gmail.com', 'prima@drive.id'] },
      { nama: 'B', folderId: 'b', email: ['luar@gmail.com', 'arsip@kantor.go.id', 'arsip@kantor.go.id'] },
    ] },
  }, akun)
  const tanda = Object.fromEntries(h.folder.flatMap((f) => f.pemegang.map((p) => [`${f.folderId}:${p.email}`, p.tanda])))
  cek('D3 email dicocokkan tanpa membedakan huruf besar', tanda['a:aktif@kantor.go.id'] === null && h.folder[0].pemegang.find((p) => p.email === 'aktif@kantor.go.id')?.akun?.username === 'aktif')
  cek('D4 akun NONAKTIF ditandai', tanda['a:mati@kantor.go.id'] === 'nonaktif')
  cek('D5 bukan akun PRIMA ditandai', tanda['a:luar@gmail.com'] === 'asing')
  cek('D6 akun Drive PRIMA sendiri tidak dituduh asing', tanda['a:prima@drive.id'] === 'akun-drive')
  cek('D7 akun diarsipkan ditandai (bukan asing)', tanda['b:arsip@kantor.go.id'] === 'diarsipkan')
  cek('D8 email kembar dalam satu folder disatukan', h.folder[1].pemegang.length === 2)
  cek('D9 hitungan per email, bukan per folder', h.jumlahAsing === 1 && h.jumlahNonaktif === 2 && h.adaData && h.takTerbaca === 1)
  // Satu-satunya impor yang boleh: aturan penyimpulan folder induk, dari berkas yang SENDIRINYA tanpa impor saat jalan.
  cek('D10 berkas murni: hanya mengimpor aturan drive-status, yang sendirinya tanpa impor saat jalan',
    (() => {
      const impor = baca('lib/admin/folder-drive-tinjauan.ts').split(/\r?\n/).filter((b) => /^import /.test(b))
      const status = baca('lib/services/drive-status.ts').split(/\r?\n/).filter((b) => /^import /.test(b))
      return impor.length === 1 && impor[0].includes("from '@/lib/services/drive-status'") && status.every((b) => /^import type /.test(b))
    })())
  const u = kode('lib/services/drive-uji.ts')
  cek('D11 Uji mencatat email pemegang tiap folder yang terbaca', u.includes('h.pemegang!.push({ nama, folderId, email: [...new Set(a.email)].sort() });') && u.includes('if (!a) { h.takTerbaca++; if (folderId === induk) indukTakTerbaca = true; continue; }'))
  cek('D11a folder induk yang disimpulkan dari subfoldernya tidak dihitung "tak terbaca" di Tinjauan',
    tinjauFolderDrive({ waktu: '2026-12-07 08:00:00', berbagi: { takTerbaca: 1, indukDisimpulkan: { anak: 8, publik: 0 } } }, akun).takTerbaca === 0
    && tinjauFolderDrive({ waktu: '2026-12-07 08:00:00', berbagi: { takTerbaca: 1, indukDisimpulkan: { anak: 0, publik: 0 } } }, akun).takTerbaca === 1)
  cek('D12 route Tinjauan memulangkan folderDrive', kode('app/api/admin/tinjauan/route.ts').includes('return NextResponse.json({ ok: true, data, bulan: BULAN_TINJAUAN, folderDrive })'))
  cek('D13 layar Tinjauan menampilkan bagiannya', kode('app/(dashboard)/admin/_panels/TabTinjauan.tsx').includes('{folderDrive && <BagianFolderDrive data={folderDrive} />}'))
}

// ── E. DB sungguhan ──────────────────────────────────────────────────────────
{
  const { sql } = await import('../lib/data/db')
  const { berkasOrang } = await import('../lib/admin/pusat-akses')
  const { folderDriveTinjauan } = await import('../lib/admin/tinjauan')
  const { KUNCI_UJI_TERAKHIR } = await import('../lib/services/drive-uji')
  const [asli] = await sql`SELECT value FROM app_config WHERE \`key\` = ${KUNCI_UJI_TERAKHIR}` as { value: string }[]
  const bersih = async () => { await sql`DELETE FROM users WHERE username LIKE 'uji.tk6b.%'` }
  try {
    await bersih()
    await sql`INSERT INTO users (username, email, password_hash, role, status, nama_lengkap, app_access) VALUES
      ('uji.tk6b.keu', 'uji.tk6b.keu@lokal', 'x', 'KEUANGAN', 'AKTIF', 'Uji Keuangan', JSON_ARRAY()),
      ('uji.tk6b.mati', 'uji.tk6b.mati@lokal', 'x', 'KEUANGAN', 'NONAKTIF', 'Uji Mati', JSON_ARRAY()),
      ('uji.tk6b.arsip', 'uji.tk6b.arsip@lokal', 'x', 'KEUANGAN', 'AKTIF', 'Uji Arsip', JSON_ARRAY())`
    await sql`UPDATE users SET deleted_at = NOW() WHERE username = 'uji.tk6b.arsip'`
    const [{ id }] = await sql`SELECT id FROM users WHERE username = 'uji.tk6b.keu'` as { id: number }[]
    const b = await berkasOrang(Number(id))
    const buka = b?.wewenang.find((w) => w.kunci === 'blud-buka-periode')
    const bludTerbuka = b?.pintu.find((p) => p.kunci === 'blud')?.terbuka ?? false
    cek('E1 berkas orang KEUANGAN menyebut buka periode BLUD, berlaku = pintu BLUD-nya', !!buka && buka.berlaku === bludTerbuka, JSON.stringify(buka))

    const uji = { waktu: '2099-01-01 07:00:00', akun: { email: 'akun@drive' }, berbagi: { diperiksa: 1, takTerbaca: 0, publik: [],
      pemegang: [{ nama: 'Folder Uji', folderId: 'x', email: ['uji.tk6b.keu@lokal', 'uji.tk6b.mati@lokal', 'uji.tk6b.arsip@lokal', 'orang.luar@uji'] }] } }
    await sql`INSERT INTO app_config (\`key\`, value) VALUES (${KUNCI_UJI_TERAKHIR}, ${JSON.stringify(uji)}) ON DUPLICATE KEY UPDATE value = VALUES(value)`
    const f = await folderDriveTinjauan()
    const t = Object.fromEntries(f.folder[0]?.pemegang.map((p) => [p.email, p.tanda]) ?? [])
    cek('E2 Tinjauan membaca Uji terakhir & mencocokkan akun sungguhan',
      f.waktu === '2099-01-01 07:00:00' && t['uji.tk6b.keu@lokal'] === null && t['uji.tk6b.mati@lokal'] === 'nonaktif' && t['uji.tk6b.arsip@lokal'] === 'diarsipkan' && t['orang.luar@uji'] === 'asing',
      JSON.stringify(t))
  } catch (e) {
    gagal.push(`E DB: ${(e as Error).message}`)
  } finally {
    await bersih().catch(() => {})
    try {
      if (asli) await sql`UPDATE app_config SET value = ${asli.value} WHERE \`key\` = ${KUNCI_UJI_TERAKHIR}`
      else await sql`DELETE FROM app_config WHERE \`key\` = ${KUNCI_UJI_TERAKHIR}`
    } catch { /* dilaporkan uji berikutnya */ }
  }
}

console.log(`${lulus} lulus, ${gagal.length} gagal`)
for (const g of gagal) console.log('  GAGAL', g)
process.exit(gagal.length ? 1 : 0)
