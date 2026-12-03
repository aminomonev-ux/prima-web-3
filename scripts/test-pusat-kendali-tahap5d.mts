// scripts/test-pusat-kendali-tahap5d.mts — regresi Pusat Kendali Tahap 5d (izin per menu LKJIP)
//
//   npx tsx --env-file=.env.local scripts/test-pusat-kendali-tahap5d.mts
//
// Konsep: docs/konsep/sistem/CONCEPT-pusat-kendali.md §13.2, §9 Tahap 5.
// Bagian F memakai MySQL sungguhan: akun uji `uji.tk5d.*`, dibersihkan di awal & akhir. Tanpa DB: GAGAL.

import { readFileSync } from 'node:fs'
import {
  ATURAN_LKJIP, MENU_LKJIP, TUGAS_LKJIP, izinMenu, bolehEdit, bolehBuka, type MenuLkjip,
} from '../lib/lkjip/izin-menu'
import { aplikasiMenu, izinMenuRegistry, keyMenuLkjip, type Izin } from '../lib/registry/menu-apps'
import { pilihanSah } from '../lib/admin/tabel-orang-menu'
import { ROLE_LABELS } from '../lib/constants'
import { MODUL_APPS_DATA } from '../lib/registry/apps-data.mjs'
import { periksaPagarMenu } from './_pagar-menu.mjs'

let lulus = 0
const gagal: string[] = []
function cek(nama: string, syarat: boolean, rincian = '') { if (syarat) lulus++; else gagal.push(rincian ? `${nama} — ${rincian}` : nama) }
const baca = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
const kode = (p: string) => baca(p).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^[ \t]*\/\/.*$/gm, '')
const ALL_ROLES = Object.keys(ROLE_LABELS)
const samaHimpunan = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x) => b.includes(x))
const TULIS: MenuLkjip[] = ['dokumen', 'finalisasi', 'hapus']

// ── A. Pembanding perilaku hari ini (§13.1 no. 1) ────────────────────────────
{
  cek('A1 empat menu sesuai §13.2', samaHimpunan(MENU_LKJIP, [...TULIS, 'unduh']))
  const kunci = ALL_ROLES.filter((r) => TULIS.some((m) => !bolehEdit(r, m)))
  cek(`A2 semua ${ALL_ROLES.length} peran tetap Ubah Dokumen, Finalisasi, Hapus Dokumen (keputusan 6 Nov: hapus = hak modul)`, kunci.length === 0, kunci.join(','))
  cek('A3 Unduh & Pratinjau baca saja', ALL_ROLES.every((r) => izinMenu(r, 'unduh') === 'LIHAT') && izinMenu('ADMIN', 'unduh', 'EDIT') === 'LIHAT')
  cek('A4 Dokumen pintu modul, tak bisa ditutup; Hapus bisa', bolehBuka('ADMIN', 'dokumen', 'TIDAK') && !bolehBuka('ADMIN', 'hapus', 'TIDAK'))
  cek('A5 tugas sesuai draf yang disetujui (keputusan #14) — penyusun tidak menghapus', JSON.stringify(TUGAS_LKJIP.map((t) => [t.nama, [...t.edit]])) === JSON.stringify([
    ['Penyusun LKJIP', ['dokumen']], ['Penyusun & Pengesah', ['dokumen', 'finalisasi']], ['Pemantau', []],
  ]))
  cek('A6 izin-menu.ts daun', [...baca('lib/lkjip/izin-menu.ts').matchAll(/^import .* from '([^']+)'/gm)].every((m) => m[1] === '@/lib/akses/aturan-menu'))
}

// ── B. Registry & Admin Panel ────────────────────────────────────────────────
{
  const app = aplikasiMenu('lkjip')
  cek('B1 terdaftar di MENU_APPS: 4 menu berkunci lkjip.*', !!app && app.menus.length === 4
    && app.menus.every((m) => m.key.startsWith('lkjip.')) && keyMenuLkjip('hapus') === 'lkjip.hapus')
  const beda: string[] = []
  for (const r of ALL_ROLES) for (const m of MENU_LKJIP) for (const p of [null, 'EDIT', 'LIHAT', 'TIDAK'] as (Izin | null)[]) {
    if (izinMenuRegistry('lkjip', keyMenuLkjip(m), r, p) !== ATURAN_LKJIP.izinMenu(r, m, p)) beda.push(`${r}/${m}/${p}`)
  }
  cek('B2 registry = aturan modul untuk semua peran × menu × penimpa', beda.length === 0, beda.slice(0, 5).join(','))
  cek('B3 Admin Panel: Dokumen tanpa Tutup; Unduh tanpa Ubah',
    !pilihanSah('lkjip', keyMenuLkjip('dokumen'), 'ADMIN').includes('TIDAK')
    && JSON.stringify(pilihanSah('lkjip', keyMenuLkjip('unduh'), 'ADMIN')) === JSON.stringify(['LIHAT', 'TIDAK']))
  cek('B4 punyaMenu LKJIP true', (MODUL_APPS_DATA as readonly { kunci: string; punyaMenu: boolean }[]).find((m) => m.kunci === 'lkjip')?.punyaMenu === true)
}

// ── C. Route ─────────────────────────────────────────────────────────────────
{
  const r = periksaPagarMenu('lkjip')
  cek(`C1 semua handler tulis (${r.handler.length}) berpagar menu`, r.handler.length === 14 && r.salah.length === 0, r.salah.join('; '))
  const harap = (id: string) => id === '. DELETE' ? "tolakKecualiEdit(g.session, 'hapus')"
    : id === '[id]/finalize POST' ? "tolakKecualiEdit(g.session, 'finalisasi')" : "tolakKecualiEdit(g.session, 'dokumen')"
  const salah = r.handler.filter((h) => !h.badan.includes(harap(h.id))).map((h) => h.id)
  cek('C2 tiap handler memakai menu yang benar (hapus dokumen = Hapus Dokumen, finalize = Finalisasi, sisanya Dokumen)', salah.length === 0, salah.join(','))
  const urut: string[] = []
  for (const h of r.handler) {
    const iMenu = h.badan.indexOf('tolakKecualiEdit(')
    const iLaju = h.badan.indexOf('lkjipRateLimit(')
    const iJson = h.badan.search(/req\.(json|formData)\(/)
    if (!(h.badan.indexOf('await guard()') < iMenu && (iLaju < 0 || iLaju > iMenu) && (iJson < 0 || iJson > iMenu))) urut.push(h.id)
  }
  cek('C3 urutan: guard → izin menu → batas laju & isian', urut.length === 0, urut.join(','))
  for (const p of ['app/api/lkjip/[id]/generate/route.ts', 'app/api/lkjip/[id]/versi/[versiId]/arsip/route.ts']) {
    const k = kode(p)
    const i = k.indexOf("tolakKecualiLihat(g.session, 'unduh')")
    cek(`C4 ${p}: unduhan & pratinjau ikut menu Unduh, sesudah guard dan sebelum batas laju`, i > k.indexOf('await guard()') && (k.indexOf('lkjipRateLimit(') < 0 || k.indexOf('lkjipRateLimit(') > i))
  }
  const g = kode('app/api/lkjip/_guard.ts')
  cek('C5 penolakan memakai `msg` (bentuk balasan modul) dan membedakan Tutup/Lihat', g.includes("code: tertutup ? 'MENU_TERTUTUP' : 'MENU_BACA_SAJA'") && g.includes('msg: tertutup'))
}

// ── D. Layar ─────────────────────────────────────────────────────────────────
{
  const ls = kode('app/(dashboard)/lkjip/lkjip-client.tsx')
  cek('D1 daftar: Impor Word & Buat di dalam KunciMenu Dokumen (kini `menulis`), aksi dock Buat/Impor ikut Dokumen',
    ls.includes("<KunciMenu boleh={ubah('dokumen')} sebab={sebabLihatLkjip('dokumen')}>")
    && ls.includes('variant="ghost" menulis iconLeft={<FileUp') && ls.includes('variant="purple" menulis iconLeft={<Plus')
    && ls.includes("...(ubah('dokumen') ? ["))
  cek('D2 daftar: tombol hapus ikut Hapus Dokumen', ls.includes("{ubah('hapus') && <button className=\"lk-act danger\""))
  cek('D3 daftar: Unduh Word & Drive ikut Unduh', ls.includes('{bolehUnduh && <>'))
  const ed = kode('app/(dashboard)/lkjip/[id]/editor-client.tsx')
  cek('D4 editor: Dokumen Lihat = mode baca yang sama dengan FINAL',
    ed.includes("const sebabBaca = final ? null : ubah('dokumen') ? null : sebabLihatLkjip('dokumen');") && ed.includes('const readOnly = final || sebabBaca !== null;'))
  cek('D5 editor: lencana status tetap dari status dokumen, bukan mode baca', ed.includes("<span className={`lk-badge ${final ? 'final' : 'draft'}`}>"))
  cek('D6 editor: spanduk mode baca menyebut sebabnya', ed.includes('{sebabBaca && (') && ed.includes('className="lk-izin-baca"'))
  cek('D7 editor: Finalisasi ditawarkan pada DRAFT walau Dokumen Lihat, mati dengan sebab bila Finalisasi Lihat',
    ed.includes("const aksiFinal = final ? [] : [") && ed.includes("mati: ubah('finalisasi') ? undefined : sebabLihatLkjip('finalisasi')")
    && (ed.match(/\.\.\.aksiFinal,/g) ?? []).length === 2)
  cek('D8 editor: Pratinjau/PDF/Word & arsip versi ikut Unduh',
    ed.includes('const aksiUnduh = bolehUnduh ? [') && ed.includes('{v.drive_file_id && bolehUnduh && (') && ed.includes('{v.pdf_file_id && bolehUnduh && ('))
  for (const p of ['app/(dashboard)/lkjip/page.tsx', 'app/(dashboard)/lkjip/[id]/page.tsx']) {
    const k = kode(p)
    cek(`D9 ${p}: izin diselesaikan di server lalu dioper`, k.includes('petaIzinLkjip(Number(userId), role)') && k.includes('izin={izin}'))
  }
}

// ── E. Pintu lain ────────────────────────────────────────────────────────────
{
  const dt = kode('app/api/laporan-drive/tautan/route.ts')
  cek('E1 "Buka di Drive" LKJIP ikut menu Unduh & Pratinjau', dt.includes("return g.ok && (await petaIzinLkjip(s.userId, s.role)).unduh !== 'TIDAK';"))
}

// ── F. DB sungguhan ──────────────────────────────────────────────────────────
{
  const { sql } = await import('../lib/data/db')
  const { bersihkanCacheIzin } = await import('../lib/data/menu-access')
  const { petaIzinLkjip } = await import('../lib/lkjip/izin-server')
  const { tolakKecualiEdit, tolakKecualiLihat } = await import('../app/api/lkjip/_guard')
  const bersih = async () => {
    await sql`DELETE FROM menu_user_access WHERE user_id IN (SELECT id FROM users WHERE username LIKE 'uji.tk5d.%')`
    await sql`DELETE FROM users WHERE username LIKE 'uji.tk5d.%'`
  }
  const jawab = async (r: Promise<Response | null>) => { const x = await r; return x ? `${x.status}:${(await x.json() as { code?: string }).code}` : 'boleh' }
  try {
    await bersih()
    await sql`INSERT INTO users (username, email, password_hash, role, status, nama_lengkap) VALUES
      ('uji.tk5d.renbang', 'uji.tk5d.renbang@lokal', 'x', 'RENBANG', 'AKTIF', 'Uji Renbang'),
      ('uji.tk5d.admin', 'uji.tk5d.admin@lokal', 'x', 'ADMIN', 'AKTIF', 'Uji Admin')`
    const ids = Object.fromEntries((await sql`SELECT id, username FROM users WHERE username LIKE 'uji.tk5d.%'` as { id: number; username: string }[]).map((r) => [r.username, Number(r.id)]))
    const rb = { userId: ids['uji.tk5d.renbang'], username: 'uji.tk5d.renbang', role: 'RENBANG' }
    const ad = { userId: ids['uji.tk5d.admin'], username: 'uji.tk5d.admin', role: 'ADMIN' }
    bersihkanCacheIzin()
    cek('F1 tanpa pengaturan: menyunting, memfinalkan, menghapus boleh; Unduh terbuka',
      await jawab(tolakKecualiEdit(rb, 'dokumen')) === 'boleh' && await jawab(tolakKecualiEdit(rb, 'finalisasi')) === 'boleh'
      && await jawab(tolakKecualiEdit(rb, 'hapus')) === 'boleh' && await jawab(tolakKecualiLihat(rb, 'unduh')) === 'boleh')
    await sql`INSERT INTO menu_user_access (user_id, app_key, menu_key, izin) VALUES
      (${rb.userId}, 'lkjip', 'lkjip.hapus', 'LIHAT'),
      (${rb.userId}, 'lkjip', 'lkjip.dokumen', 'TIDAK'),
      (${rb.userId}, 'lkjip', 'lkjip.unduh', 'TIDAK'),
      (${ad.userId}, 'lkjip', 'lkjip.finalisasi', 'TIDAK')`
    bersihkanCacheIzin()
    cek('F2 Hapus Dokumen diatur Lihat → hapus 403 MENU_BACA_SAJA; Finalisasi tetap boleh',
      await jawab(tolakKecualiEdit(rb, 'hapus')) === '403:MENU_BACA_SAJA' && await jawab(tolakKecualiEdit(rb, 'finalisasi')) === 'boleh')
    const p = await petaIzinLkjip(rb.userId, rb.role)
    cek('F3 Dokumen yang diatur Tutup tetap terbuka (Lihat) — pintu modul', p.dokumen === 'LIHAT' && await jawab(tolakKecualiEdit(rb, 'dokumen')) === '403:MENU_BACA_SAJA')
    cek('F4 Unduh ditutup → Word/PDF/arsip 403 MENU_TERTUTUP', await jawab(tolakKecualiLihat(rb, 'unduh')) === '403:MENU_TERTUTUP')
    cek('F5 ADMIN dipersempit Tutup di Finalisasi → finalkan 403 MENU_TERTUTUP', await jawab(tolakKecualiEdit(ad, 'finalisasi')) === '403:MENU_TERTUTUP')
    const res = await tolakKecualiEdit(rb, 'hapus')
    const isi = res ? await res.json() as { msg?: string } : {}
    cek('F6 pesan memakai kunci `msg` dan menyebut menunya', !!isi.msg?.includes('menu Hapus Dokumen hanya melihat'))
  } catch (e) {
    gagal.push(`F DB: ${(e as Error).message}`)
  } finally {
    await bersih().catch(() => {})
    bersihkanCacheIzin()
  }
}

console.log(`${lulus} lulus, ${gagal.length} gagal`)
for (const g of gagal) console.log('  GAGAL', g)
process.exit(gagal.length ? 1 : 0)
