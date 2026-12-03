// scripts/test-pusat-kendali-tahap6a.mts — regresi Pusat Kendali Tahap 6 bagian Dashboard per kartu
//
//   npx tsx --env-file=.env.local scripts/test-pusat-kendali-tahap6a.mts
//
// Konsep: docs/konsep/sistem/CONCEPT-pusat-kendali.md §13.2 "Dashboard" (keputusan #7), §9 Tahap 6.
// Bagian F memakai MySQL sungguhan: akun uji `uji.tk6a.*`, dibersihkan di awal & akhir. Tanpa DB: GAGAL.

import { readFileSync } from 'node:fs'
import {
  ATURAN_DASHBOARD, KARTU_DASHBOARD, MENU_MODUL_KARTU, kartuDashboardTerbuka, type Izin, type KartuDashboard,
} from '../lib/dashboard/kartu'
import { aplikasiMenu, izinMenuRegistry, infoMenu, keyKartuDashboard } from '../lib/registry/menu-apps'
import { pilihanSah } from '../lib/admin/tabel-orang-menu'
import { ROLE_LABELS } from '../lib/constants'
import { MODUL_APPS_DATA } from '../lib/registry/apps-data.mjs'
import { DASH_MODULES } from '../lib/data/dashboard'

let lulus = 0
const gagal: string[] = []
function cek(nama: string, syarat: boolean, rincian = '') { if (syarat) lulus++; else gagal.push(rincian ? `${nama} — ${rincian}` : nama) }
const baca = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
const kode = (p: string) => baca(p).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^[ \t]*\/\/.*$/gm, '')
const ALL_ROLES = Object.keys(ROLE_LABELS)

// ── A. Aturan kartu ──────────────────────────────────────────────────────────
{
  cek('A1 kartu = halaman rincian (satu daftar)', JSON.stringify(DASH_MODULES) === JSON.stringify(KARTU_DASHBOARD) && KARTU_DASHBOARD.length === 5)
  cek('A2 semua peran: semua kartu Lihat bawaan (perilaku hari ini)', ALL_ROLES.every((r) => KARTU_DASHBOARD.every((k) => ATURAN_DASHBOARD.izinMenu(r, k) === 'LIHAT')))
  cek('A3 kartu baca saja: penimpa EDIT tetap Lihat', ATURAN_DASHBOARD.izinMenu('ADMIN', 'blud', 'EDIT') === 'LIHAT' && ATURAN_DASHBOARD.izinMenu('ADMIN', 'blud', 'TIDAK') === 'TIDAK')
  const tabel: [Izin, Izin | null, boolean, string][] = [
    ['LIHAT', null, true, 'tanpa akses / tanpa penimpa modul → TETAP tampil'],
    ['LIHAT', 'LIHAT', true, 'modul Lihat'],
    ['LIHAT', 'EDIT', true, 'modul Ubah'],
    ['LIHAT', 'TIDAK', false, 'sengaja ditutup di modul'],
    ['TIDAK', null, false, 'ditutup di menu Dashboard'],
    ['TIDAK', 'EDIT', false, 'ditutup di Dashboard walau modul Ubah'],
  ]
  const salah = tabel.filter(([d, m, h]) => kartuDashboardTerbuka(d, m) !== h).map((t) => t[3])
  cek('A4 kartuDashboardTerbuka: "tidak punya akses" ≠ "sengaja ditutup" (6 keadaan)', salah.length === 0, salah.join('; '))
  const asing = KARTU_DASHBOARD.filter((k) => !infoMenu(MENU_MODUL_KARTU[k].app, MENU_MODUL_KARTU[k].menu))
  cek('A5 tiap kartu menunjuk menu modul yang terdaftar di registry', asing.length === 0, asing.join(','))
  cek('A6 kartu.ts daun', [...baca('lib/dashboard/kartu.ts').matchAll(/^import .* from '([^']+)'/gm)].every((m) => m[1] === '@/lib/akses/aturan-menu'))
}

// ── B. Registry & Admin Panel ────────────────────────────────────────────────
{
  const app = aplikasiMenu('dashboard')
  cek('B1 MENU_APPS: 5 kartu berkunci dashboard.*, semuanya baca saja, tanpa tugas', !!app && app.menus.length === 5
    && app.menus.every((m) => m.key.startsWith('dashboard.') && m.bacaSaja) && app.tugas.length === 0
    && keyKartuDashboard('realisasi-kinerja') === 'dashboard.realisasi_kinerja')
  const beda: string[] = []
  for (const r of ALL_ROLES) for (const k of KARTU_DASHBOARD) for (const p of [null, 'EDIT', 'LIHAT', 'TIDAK'] as (Izin | null)[]) {
    if (izinMenuRegistry('dashboard', keyKartuDashboard(k), r, p) !== ATURAN_DASHBOARD.izinMenu(r, k, p)) beda.push(`${r}/${k}/${p}`)
  }
  cek('B2 registry = aturan kartu', beda.length === 0, beda.slice(0, 5).join(','))
  cek('B3 Admin Panel menawarkan Lihat/Tutup saja', JSON.stringify(pilihanSah('dashboard', keyKartuDashboard('usulan'), 'ADMIN_KABAG')) === JSON.stringify(['LIHAT', 'TIDAK']))
  cek('B4 punyaMenu Dashboard true', (MODUL_APPS_DATA as readonly { kunci: string; punyaMenu: boolean }[]).find((m) => m.kunci === 'dashboard')?.punyaMenu === true)
  cek('B5 tabel orang × menu: modul tanpa tugas tidak menawarkan "Pasang tugas"', kode('app/(dashboard)/admin/_panels/TabelOrangModul.tsx').includes("{data.tugas.length === 0 ? <span style={{ color: 'var(--ap-dim)' }}>—</span> : ("))
}

// ── C. Server: kartu tertutup TIDAK dihitung ─────────────────────────────────
{
  const d = kode('lib/data/dashboard.ts')
  for (const [k, f] of [['usulan', 'getUsulanSummary(tahun)'], ['eanggaran', 'getEanggaranSummary(tahun)'], ['blud', 'getBludSummary(Number(tahun), opsi.bolehSerapanBlud)']] as const) {
    cek(`C1 ${k}: dihitung hanya bila kartunya terbuka`, d.includes(`kartu.${k} ? ${f} : null,`))
  }
  cek('C2 Renaksi/Realisasi Kinerja dihitung bila salah satu terbuka, dipulangkan per kartu',
    d.includes("const perluRa = kartu.renaksi || kartu['realisasi-kinerja'];") && d.includes('perluRa ? getRenaksiAndRealisasi(Number(tahun)) : null,')
    && d.includes('renaksi: kartu.renaksi ? ra?.renaksi ?? null : null,') && d.includes("realisasiKinerja: kartu['realisasi-kinerja'] ? ra?.realisasiKinerja ?? null : null,"))
  cek('C3 kartu WAJIB (tanpa opsi = tidak bisa dipanggil)', d.includes('opsi: { kartu: PetaKartu; bolehSerapanBlud: boolean },'))
  const ks = kode('lib/dashboard/kartu-server.ts')
  cek('C4 penimpa TERSIMPAN modul yang dinilai, bukan izin terhitung', ks.includes('hasil[k] = kartuDashboardTerbuka(izinDash, perApp.get(app)?.get(menu) ?? null)'))
  cek('C5 serapan BLUD: kartu BLUD terbuka DAN pagar BLUD lama', ks.includes("bolehSerapanBlud: kartu.blud && peta['realisasi'] !== 'TIDAK' && !realisasiMati"))
  cek('C6 route ringkasan & halaman memakai SATU penolong', kode('app/api/dashboard/route.ts').includes('await opsiRingkasanDashboard(g.session.userId, g.session.role)')
    && kode('app/(dashboard)/dashboard/page.tsx').includes('await opsiRingkasanDashboard(Number(userId), role)'))
  const rr = kode('app/api/dashboard/[modul]/route.ts')
  const iKartu = rr.indexOf('  if (!(await petaKartuDashboard(g.session.userId, g.session.role))[modul]) {')
  cek('C7 route rincian: kartu tertutup 403 SEBELUM getModuleDetail', iKartu > 0 && rr.includes("code: 'KARTU_TERTUTUP'") && iKartu < rr.indexOf('getModuleDetail(modul'))
  const rp = kode('app/(dashboard)/dashboard/[modul]/page.tsx')
  cek('C8 halaman rincian: kartu tertutup → kembali ke /dashboard SEBELUM getModuleDetail', rp.includes("if (!(await petaKartuDashboard(Number(userId), role))[modul]) redirect('/dashboard');") && rp.indexOf('petaKartuDashboard(') < rp.indexOf('getModuleDetail(modul'))
}

// ── D. Layar ─────────────────────────────────────────────────────────────────
{
  const c = kode('app/(dashboard)/dashboard/dashboard-client.tsx')
  for (const v of ['u', 'ea', 'bl', 'rn', 'rk']) cek(`D1 widget ${v} digambar hanya bila datanya ada`, c.includes(`            {${v} && (\n            <div className="widget`))
  cek('D2 dock hanya menautkan kartu yang terbuka', (c.match(/\.\.\.\(data\.(usulan|eanggaran|blud|renaksi|realisasiKinerja) \? \[/g) ?? []).length === 5)
  cek('D3 semua kartu tertutup → kalimat, bukan layar kosong', c.includes('{!adaKartu && ('))
}

// ── F. DB sungguhan ──────────────────────────────────────────────────────────
{
  const { sql } = await import('../lib/data/db')
  const { bersihkanCacheIzin } = await import('../lib/data/menu-access')
  const { petaKartuDashboard, opsiRingkasanDashboard } = await import('../lib/dashboard/kartu-server')
  const { getDashboardSummary } = await import('../lib/data/dashboard')
  const bersih = async () => {
    await sql`DELETE FROM menu_user_access WHERE user_id IN (SELECT id FROM users WHERE username LIKE 'uji.tk6a.%')`
    await sql`DELETE FROM users WHERE username LIKE 'uji.tk6a.%'`
  }
  try {
    await bersih()
    await sql`INSERT INTO users (username, email, password_hash, role, status, nama_lengkap) VALUES
      ('uji.tk6a.kabag', 'uji.tk6a.kabag@lokal', 'x', 'ADMIN_KABAG', 'AKTIF', 'Uji Kabag')`
    const [{ id }] = await sql`SELECT id FROM users WHERE username = 'uji.tk6a.kabag'` as { id: number }[]
    const uid = Number(id)
    bersihkanCacheIzin()
    const semua = await petaKartuDashboard(uid, 'ADMIN_KABAG')
    cek('F1 Kabag tanpa akses E-Anggaran/Renaksi: kelima kartu tetap tampil', KARTU_DASHBOARD.every((k) => semua[k]))
    await sql`INSERT INTO menu_user_access (user_id, app_key, menu_key, izin) VALUES
      (${uid}, 'dashboard', 'dashboard.eanggaran', 'TIDAK'),
      (${uid}, 'blud', 'blud.dpa', 'TIDAK'),
      (${uid}, 'rencana_aksi', 'rencana_aksi.cetak', 'TIDAK')`
    bersihkanCacheIzin()
    const p = await petaKartuDashboard(uid, 'ADMIN_KABAG')
    const harap: Record<KartuDashboard, boolean> = { usulan: true, eanggaran: false, blud: false, renaksi: false, 'realisasi-kinerja': true }
    cek('F2 ditutup di Dashboard (E-Anggaran) & sengaja ditutup di modul (BLUD DPA, Renaksi Cetak)', JSON.stringify(p) === JSON.stringify(harap), JSON.stringify(p))
    const opsi = await opsiRingkasanDashboard(uid, 'ADMIN_KABAG')
    cek('F3 kartu BLUD tertutup → serapan BLUD juga tidak dihitung', opsi.bolehSerapanBlud === false)
    const r = await getDashboardSummary('2099', opsi)
    cek('F4 ringkasan: kartu tertutup null, kartu terbuka berisi', r.eanggaran === null && r.blud === null && r.renaksi === null && r.usulan !== null && r.realisasiKinerja !== null)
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
