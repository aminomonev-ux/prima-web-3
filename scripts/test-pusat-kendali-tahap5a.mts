// scripts/test-pusat-kendali-tahap5a.mts — regresi Pusat Kendali Tahap 5a (izin per menu Rencana Aksi)
//
//   npx tsx --env-file=.env.local scripts/test-pusat-kendali-tahap5a.mts
//
// Konsep: docs/konsep/sistem/CONCEPT-pusat-kendali.md §13.2, §9 Tahap 5.
// Bagian F memakai MySQL sungguhan: akun uji `uji.tk5a.*`, dibersihkan di awal & akhir. Tanpa DB: GAGAL.

import { readFileSync } from 'node:fs'
import { createElement, type ComponentType, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import {
  ATURAN_RENAKSI, MENU_RENAKSI, PERAN_ADMIN_RENAKSI, TUGAS_RENAKSI, izinMenu, bolehEdit, bolehBuka, type MenuRenaksi,
} from '../lib/renaksi/peran'
import { aplikasiMenu, izinMenuRegistry, keyMenuRenaksi, type Izin } from '../lib/registry/menu-apps'
import { pilihanSah } from '../lib/admin/tabel-orang-menu'
import { PERAN_PEMBATAL_FINAL, ROLE_LABELS } from '../lib/constants'
import { MODUL_APPS_DATA } from '../lib/registry/apps-data.mjs'
import { periksaPagarMenu } from './_pagar-menu.mjs'
import { KunciTulisProvider, KunciMenu, useKunciTulis } from '../components/ui/KunciTulis'
import type { InfoBeku } from '../lib/security/beku'

let lulus = 0
const gagal: string[] = []
function cek(nama: string, syarat: boolean, rincian = '') { if (syarat) lulus++; else gagal.push(rincian ? `${nama} — ${rincian}` : nama) }
const baca = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
const kode = (p: string) => baca(p).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^[ \t]*\/\/.*$/gm, '')
const ALL_ROLES = Object.keys(ROLE_LABELS)
const samaHimpunan = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x) => b.includes(x))
const TULIS: MenuRenaksi[] = ['data-entry', 'realisasi', 'impor', 'pagu-perubahan', 'rab', 'rab-final']

// ── A. Pembanding perilaku hari ini (§13.1 no. 1) ────────────────────────────
{
  cek('A1 delapan menu: enam dari §13.2 + RAB + Finalisasi RAB (CONCEPT-renaksi-rab §7)', samaHimpunan(MENU_RENAKSI, [...TULIS, 'pengaturan', 'cetak']))
  cek('A2 lantai = PERAN_PEMBATAL_FINAL', samaHimpunan(PERAN_ADMIN_RENAKSI, PERAN_PEMBATAL_FINAL))
  const kunci = ALL_ROLES.filter((r) => TULIS.some((m) => !bolehEdit(r, m)))
  cek(`A3 semua ${ALL_ROLES.length} peran tetap Ubah di Data Entry, Realisasi, Impor, Pagu Perubahan, RAB, Finalisasi RAB (tiap pemegang akses)`, kunci.length === 0, kunci.join(','))
  const pg = ALL_ROLES.filter((r) => ((PERAN_PEMBATAL_FINAL as readonly string[]).includes(r)
    ? !bolehEdit(r, 'pengaturan') : izinMenu(r, 'pengaturan') !== 'TIDAK'))
  cek('A4 Pengaturan: SA/ADMIN Ubah, lainnya tertutup (Kunci Periode & Duplikasi hari ini khusus Admin)', pg.length === 0, pg.join(','))
  cek('A5 Cetak baca saja', ALL_ROLES.every((r) => izinMenu(r, 'cetak') === 'LIHAT') && izinMenu('ADMIN', 'cetak', 'EDIT') === 'LIHAT')
  cek('A6 Realisasi (layar Indikator) pintu modul, tak bisa ditutup', bolehBuka('PROGRAM', 'realisasi', 'TIDAK') && !bolehBuka('PROGRAM', 'data-entry', 'TIDAK'))
  cek('A7 penimpa EDIT Pengaturan untuk PROGRAM tidak menembus lantai', izinMenu('PROGRAM', 'pengaturan', 'EDIT') === 'EDIT' && !bolehEdit('PROGRAM', 'pengaturan', 'EDIT'))
  cek('A8 tugas sesuai draf yang disetujui (keputusan #14)', JSON.stringify(TUGAS_RENAKSI.map((t) => [t.nama, [...t.edit]])) === JSON.stringify([
    ['Penyusun Renaksi', ['data-entry', 'impor', 'pagu-perubahan']], ['Penyusun RAB', ['rab']], ['Penyusun & Pengesah RAB', ['rab', 'rab-final']], ['Pengisi Realisasi', ['realisasi']], ['Pemantau', []],
  ]))
  cek('A9 peran.ts daun', [...baca('lib/renaksi/peran.ts').matchAll(/^import .* from '([^']+)'/gm)].every((m) => m[1] === '@/lib/akses/aturan-menu'))
}

// ── B. Registry & Admin Panel ────────────────────────────────────────────────
{
  const app = aplikasiMenu('rencana_aksi')
  cek('B1 terdaftar di MENU_APPS: 8 menu berkunci rencana_aksi.*', !!app && app.menus.length === 8 && keyMenuRenaksi('rab-final') === 'rencana_aksi.rab_final'
    && app.menus.every((m) => m.key.startsWith('rencana_aksi.')) && keyMenuRenaksi('pagu-perubahan') === 'rencana_aksi.pagu_perubahan')
  const beda: string[] = []
  for (const r of ALL_ROLES) for (const m of MENU_RENAKSI) for (const p of [null, 'EDIT', 'LIHAT', 'TIDAK'] as (Izin | null)[]) {
    if (izinMenuRegistry('rencana_aksi', keyMenuRenaksi(m), r, p) !== ATURAN_RENAKSI.izinMenu(r, m, p)) beda.push(`${r}/${m}/${p}`)
  }
  cek('B2 registry = aturan modul untuk semua peran × menu × penimpa', beda.length === 0, beda.slice(0, 5).join(','))
  cek('B3 Admin Panel: Realisasi tanpa Tutup; Pengaturan PROGRAM tanpa Ubah',
    !pilihanSah('rencana_aksi', keyMenuRenaksi('realisasi'), 'PROGRAM').includes('TIDAK')
    && JSON.stringify(pilihanSah('rencana_aksi', keyMenuRenaksi('pengaturan'), 'PROGRAM')) === JSON.stringify(['LIHAT', 'TIDAK']))
  cek('B4 punyaMenu Renaksi true', (MODUL_APPS_DATA as readonly { kunci: string; punyaMenu: boolean }[]).find((m) => m.kunci === 'rencana_aksi')?.punyaMenu === true)
  const ma = kode('app/api/admin/menu-access/route.ts')
  // Sejak Tahap 6 baris terkunci diturunkan dari WEWENANG_KHUSUS (W1).
  cek('B5 baris terkunci menyebut Pengaturan & Reset Realisasi', ma.includes('wewenangModul(appKey)') && kode('lib/akses/wewenang-khusus.ts').includes("app: APP_RENAKSI, aksi: 'Reset Realisasi indikator', peran: PERAN_ADMIN_RENAKSI,"))
}

// ── C. Route ─────────────────────────────────────────────────────────────────
{
  const r = periksaPagarMenu('rencana_aksi')
  cek(`C1 semua handler tulis (${r.handler.length}) berpagar menu`, r.handler.length === 13 && r.salah.length === 0, r.salah.join('; '))
  const HARAP: Record<string, string> = {
    '. POST': "'data-entry'", '. DELETE': "'data-entry'", '. PATCH': 'MENU_AKSI_PATCH[action]',
    'duplikasi POST': "'pengaturan'", 'lock POST': "'pengaturan'", 'pagu-perubahan POST': "'pagu-perubahan'", 'import POST': "'impor'",
    'rab POST': "'rab'", 'rab PUT': "'rab'", 'rab DELETE': "'rab'", 'rab/final POST': "'rab-final'", 'rab/final DELETE': "'rab-final'", 'rab/impor POST': "'rab'",
  }
  const salah = r.handler.filter((h) => !h.badan.includes(`tolakKecualiEdit(g.session, ${HARAP[h.id]})`)).map((h) => h.id)
  cek('C2 tiap handler memakai menu yang benar', salah.length === 0, salah.join(','))
  const rt = kode('app/api/rencana-aksi/route.ts')
  // Membuka kembali dokumen final = lantai Admin DAN izin Ubah Finalisasi; lantainya diperiksa lebih dulu.
  const rf = kode('app/api/rencana-aksi/rab/final/route.ts')
  cek('C2b buka kembali RAB final: lantai PERAN_PEMBATAL_FINAL sebelum izin menu, terdaftar di wewenang khusus',
    rf.indexOf('if (!bolehBatalkanFinal(g.session.role)) {') > 0 && rf.indexOf('if (!bolehBatalkanFinal(g.session.role)) {') < rf.lastIndexOf("tolakKecualiEdit(g.session, 'rab-final')")
    && kode('lib/akses/wewenang-khusus.ts').includes("kunci: 'renaksi-rab-buka', app: APP_RENAKSI, aksi: 'Buka kembali dokumen RAB yang sudah final', peran: PERAN_PEMBATAL_FINAL,"))
  cek('C3 PATCH: TW/bulanan/Matriks/Reset = Realisasi, target/jenis = Data Entry',
    rt.includes("quarter: 'realisasi', 'bulan-realisasi': 'realisasi', 'bulan-bulk': 'realisasi', 'reset-realisasi': 'realisasi',")
    && rt.includes("targets: 'data-entry', jenis: 'data-entry',"))
  const urut: string[] = []
  for (const h of r.handler) {
    const iMenu = h.badan.indexOf('tolakKecualiEdit(')
    const iLantai = Math.max(h.badan.indexOf("role !== 'ADMIN'"), -1)
    const iLaju = h.badan.indexOf('rencanaAksiRateLimit(')
    const iJson = h.id === '. PATCH' ? Infinity : h.badan.search(/req\.(json|formData)\(/)
    if (!(h.badan.indexOf('await guard()') < iMenu && iLantai < iMenu && (iLaju < 0 || iLaju > iMenu) && (iJson < 0 || iJson > iMenu))) urut.push(h.id)
  }
  cek('C4 urutan: guard → lantai admin → izin menu → batas laju & isian (PATCH: sesudah action diketahui)', urut.length === 0, urut.join(','))
}

// ── D. Layar ─────────────────────────────────────────────────────────────────
{
  const Penyedia = KunciTulisProvider as ComponentType<{ beku: InfoBeku | null; children?: ReactNode }>
  const Menu = KunciMenu as ComponentType<{ boleh: boolean; sebab: string; children?: ReactNode }>
  const Probe = () => { const k = useKunciTulis(); return createElement('i', null, `${k.dikunci}|${k.sebab}`) }
  const pakai = (beku: InfoBeku | null, boleh: boolean) => renderToStaticMarkup(createElement(Penyedia, { beku },
    createElement(Menu, { boleh, sebab: 'MENU' }, createElement(Probe))))
  const beku = { beku: true, tembus: false, global: false, bagian: 'Renaksi' } as unknown as InfoBeku
  cek('D1 KunciMenu: menu Lihat mengunci tombol menulis dengan sebab menu', pakai(null, false) === '<i>true|MENU</i>' && pakai(null, true) === '<i>false|</i>')
  cek('D2 KunciMenu: pembekuan modul tetap menang', pakai(beku, false).startsWith('<i>true|') && !pakai(beku, false).includes('MENU') && pakai(beku, true).startsWith('<i>true|'))
  const kl = kode('app/(dashboard)/rencana-aksi/ra-client.tsx')
  const kunciMenu = (komp: string, m: string) => { const i = kl.indexOf(komp); const j = kl.lastIndexOf('<KunciMenu', i); return j > 0 && kl.slice(j, i).includes(`ubahMenu('${m}')`) && !kl.slice(j, i).includes('</KunciMenu>') }
  for (const [k, m] of [['<DataEntryForm', 'data-entry'], ['<MatrixBulananModal', 'realisasi'], ['<MainDashboard', 'realisasi'], ['<QuarterModal', 'realisasi'], ['<RabPanel', 'rab']]) {
    cek(`D3 ${k.slice(1)} dibungkus izin ${m}`, kunciMenu(k, m))
  }
  cek('D4 Reset Realisasi: lantai admin + izin Realisasi', kl.includes("isAdminTools && ubahMenu('realisasi')"))
  cek('D5 menu tertutup tidak bisa dibuka lewat sidebar, ?mode=, atau tautan "Ubah di Data Entry"',
    kl.includes("if (!bukaMenu('data-entry') || ") && kl.includes("if (!bukaMenu('cetak') || ")
    && kl.includes("if (!bukaMenu('rab')) return;")
    && kl.includes("const MENU_MODE: Partial<Record<Mode, MenuRenaksi>> = { 'data-entry': 'data-entry', cetak: 'cetak', rab: 'rab' };")
    && kl.includes("return menu && izin[menu] === 'TIDAK' ? 'dashboard' : initialMode;") && kl.includes("onUbahDiDataEntry={bukaMenu('data-entry') ? handleUbahDiDataEntry : null}"))
  const sb = kode('app/(dashboard)/rencana-aksi/_components/Sidebar.tsx')
  cek('D6 sidebar menyembunyikan Data Entry, Cetak & RAB yang ditutup', sb.includes('{bukaDataEntry && <div>') && sb.includes("{bukaCetak && <div className=") && sb.includes("{bukaRab && <div className="))
  const hd = kode('app/(dashboard)/rencana-aksi/_components/Header.tsx')
  cek('D7 header: Import ikut menu Impor, Duplikasi & Kunci Periode ikut Pengaturan', hd.includes("{izin.ubah('impor') && <button") && hd.includes("{izin.ubah('pengaturan') && (") && !hd.includes('isAdminTools'))
  const de = kode('app/(dashboard)/rencana-aksi/_components/DataEntryForm.tsx')
  cek('D8 Data Entry: Tambah & Hapus ikut Data Entry, Import ikut Impor, babak pagu ikut Pagu Perubahan',
    de.includes("onHapus={izin.ubah('data-entry') ? (row => setConfirmDelete(row)) : null}") && de.includes("{izin.ubah('data-entry') && <PrimaButton variant=\"purple\"")
    && de.includes("{izin.ubah('impor') && <Tip") && de.includes("bolehUbahBabak={izin.ubah('pagu-perubahan')}")
    && kode('app/(dashboard)/rencana-aksi/_components/PaguSumberEditor.tsx').includes('{!bolehUbahBabak ? null : perubahanAktif ? ('))
  cek('D9 halaman menyelesaikan izin di server', kode('app/(dashboard)/rencana-aksi/page.tsx').includes('petaIzinRenaksi(Number(userId), role)'))
}

// ── E. Pintu lain ────────────────────────────────────────────────────────────
{
  const dt = kode('app/api/laporan-drive/tautan/route.ts')
  cek('E1 "Buka di Drive" Cetak gabungan ikut menu Cetak, dokumen & Rekap RAB ikut menu RAB, Matriks tetap',
    dt.includes("return jenis === 'cetak' ? 'cetak' : jenis === 'rab' || jenis === 'rab-rekap' ? 'rab' : null;")
    && dt.includes("return menu === null || (await petaIzinRenaksi(s.userId, s.role))[menu] !== 'TIDAK';")
    && dt.includes("modul === 'renaksi' ? `renaksi:${menuRenaksi(jenis) ?? 'lain'}`"))
}

// ── F. DB sungguhan ──────────────────────────────────────────────────────────
{
  const { sql } = await import('../lib/data/db')
  const { bersihkanCacheIzin } = await import('../lib/data/menu-access')
  const { petaIzinRenaksi } = await import('../lib/renaksi/izin-server')
  const { tolakKecualiEdit } = await import('../app/api/rencana-aksi/_guard')
  const bersih = async () => {
    await sql`DELETE FROM menu_user_access WHERE user_id IN (SELECT id FROM users WHERE username LIKE 'uji.tk5a.%')`
    await sql`DELETE FROM users WHERE username LIKE 'uji.tk5a.%'`
  }
  const jawab = async (r: Promise<Response | null>) => { const x = await r; return x ? `${x.status}:${(await x.json() as { code?: string }).code}` : 'boleh' }
  try {
    await bersih()
    await sql`INSERT INTO users (username, email, password_hash, role, status, nama_lengkap) VALUES
      ('uji.tk5a.prog', 'uji.tk5a.prog@lokal', 'x', 'PROGRAM', 'AKTIF', 'Uji Program'),
      ('uji.tk5a.admin', 'uji.tk5a.admin@lokal', 'x', 'ADMIN', 'AKTIF', 'Uji Admin')`
    const ids = Object.fromEntries((await sql`SELECT id, username FROM users WHERE username LIKE 'uji.tk5a.%'` as { id: number; username: string }[]).map((r) => [r.username, Number(r.id)]))
    const pr = { userId: ids['uji.tk5a.prog'], username: 'uji.tk5a.prog', role: 'PROGRAM' }
    const ad = { userId: ids['uji.tk5a.admin'], username: 'uji.tk5a.admin', role: 'ADMIN' }
    bersihkanCacheIzin()
    cek('F1 tanpa pengaturan: PROGRAM boleh Data Entry; ADMIN boleh Pengaturan; PROGRAM tidak',
      await jawab(tolakKecualiEdit(pr, 'data-entry')) === 'boleh' && await jawab(tolakKecualiEdit(ad, 'pengaturan')) === 'boleh'
      && await jawab(tolakKecualiEdit(pr, 'pengaturan')) === '403:MENU_BACA_SAJA')
    await sql`INSERT INTO menu_user_access (user_id, app_key, menu_key, izin) VALUES
      (${pr.userId}, 'rencana_aksi', 'rencana_aksi.data_entry', 'LIHAT'),
      (${pr.userId}, 'rencana_aksi', 'rencana_aksi.realisasi', 'TIDAK'),
      (${pr.userId}, 'rencana_aksi', 'rencana_aksi.pengaturan', 'EDIT'),
      (${ad.userId}, 'rencana_aksi', 'rencana_aksi.impor', 'LIHAT')`
    bersihkanCacheIzin()
    cek('F2 Data Entry diatur Lihat → simpan baris 403; Impor tetap boleh',
      await jawab(tolakKecualiEdit(pr, 'data-entry')) === '403:MENU_BACA_SAJA' && await jawab(tolakKecualiEdit(pr, 'impor')) === 'boleh')
    const p = await petaIzinRenaksi(pr.userId, pr.role)
    cek('F3 Realisasi yang diatur Tutup tetap terbuka (Lihat) — pintu modul', p.realisasi === 'LIHAT' && await jawab(tolakKecualiEdit(pr, 'realisasi')) === '403:MENU_BACA_SAJA')
    cek('F4 Pengaturan Ubah untuk PROGRAM tetap ditolak lantai', await jawab(tolakKecualiEdit(pr, 'pengaturan')) === '403:MENU_BACA_SAJA')
    cek('F5 ADMIN dipersempit Lihat di Impor → impor 403', await jawab(tolakKecualiEdit(ad, 'impor')) === '403:MENU_BACA_SAJA')
    const res = await tolakKecualiEdit(pr, 'data-entry')
    const isi = res ? await res.json() as { error?: string } : {}
    cek('F6 pesan memakai kunci `error` (bentuk balasan modul) dan menyebut menunya', !!isi.error?.includes('menu Data Entry hanya melihat'))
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
