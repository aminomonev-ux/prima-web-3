// scripts/test-pusat-kendali-tahap5b.mts — regresi Pusat Kendali Tahap 5b (izin per menu Usulan Kebutuhan)
//
//   npx tsx --env-file=.env.local scripts/test-pusat-kendali-tahap5b.mts
//
// Konsep: docs/konsep/sistem/CONCEPT-pusat-kendali.md §13.2, §9 Tahap 5.
// Bagian F memakai MySQL sungguhan: akun uji `uji.tk5b.*`, dibersihkan di awal & akhir. Tanpa DB: GAGAL.

import { readFileSync } from 'node:fs'
import {
  ATURAN_USULAN, MENU_USULAN, PERAN_MENU_USULAN, TUGAS_USULAN, MENU_PANEL_USULAN,
  izinMenu, bolehEdit, panelUsulan, type MenuUsulan,
} from '../lib/usulan/peran'
import { aplikasiMenu, izinMenuRegistry, keyMenuUsulan, type Izin } from '../lib/registry/menu-apps'
import { pilihanSah } from '../lib/admin/tabel-orang-menu'
import { BIDANG_ROLES, ROLE_LABELS, SUBBIDANG_ROLES } from '../lib/constants'
import { PERAN_PENGUBAH_PAGU } from '../lib/shared/pagu-blud'
import { aturanConfig } from '../lib/data/admin-schemas'
import { MODUL_APPS_DATA } from '../lib/registry/apps-data.mjs'
import { moduleMenusFor } from '../lib/sentinel/module-menus'
import { periksaPagarMenu } from './_pagar-menu.mjs'
import type { Role } from '../types'

let lulus = 0
const gagal: string[] = []
function cek(nama: string, syarat: boolean, rincian = '') { if (syarat) lulus++; else gagal.push(rincian ? `${nama} — ${rincian}` : nama) }
const baca = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
const kode = (p: string) => baca(p).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^[ \t]*\/\/.*$/gm, '')
const ALL_ROLES = Object.keys(ROLE_LABELS)
const samaHimpunan = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x) => b.includes(x))

// Salinan `getPanels` SEBELUM Tahap 5b (perilaku hari ini, §13.1 no. 1) — pembanding, jangan disunting.
function panelLama(role: string): string[] {
  const isBidang = (BIDANG_ROLES as readonly string[]).includes(role)
  const isSubBidang = (SUBBIDANG_ROLES as readonly string[]).includes(role)
  if (role === 'SUPER_ADMIN') return ['dashboard','buat','milik','tracking','semua','data-admin','rekap','antrian','data-usulan','rekap-verif','bidang-antrian','bidang-data','kelola-user','batas-waktu','set-pagu','hapus-usulan']
  if (role === 'ADMIN') return ['dashboard','semua','data-admin','rekap','kelola-user','batas-waktu','set-pagu','hapus-usulan']
  if (role === 'ADMIN_KASUBAG' || role === 'ADMIN_KABAG') return ['dashboard','antrian','data-usulan','rekap-verif']
  if (isBidang) return ['dashboard','bidang-antrian','bidang-data']
  if (isSubBidang) return PERAN_PENGUBAH_PAGU.includes(role) ? ['dashboard','buat','milik','tracking','set-pagu'] : ['dashboard','buat','milik','tracking']
  return ['dashboard']
}

// ── A. Pembanding perilaku hari ini ──────────────────────────────────────────
{
  cek('A1 sembilan menu', samaHimpunan(MENU_USULAN, ['pengajuan', 'bidang', 'telaah', 'verifikasi', 'rekap', 'pagu', 'batas-waktu', 'hapus', 'kelola-user']))
  const beda = ALL_ROLES.filter((r) => !samaHimpunan(panelUsulan(r, ATURAN_USULAN.petaBawaan(r)), panelLama(r)))
  cek(`A2 panel bawaan semua ${ALL_ROLES.length} peran = getPanels lama`, beda.length === 0, beda.join(','))
  const tulisLama = ALL_ROLES.filter((r) => MENU_USULAN.some((m) => m !== 'rekap'
    && bolehEdit(r, m) !== (PERAN_MENU_USULAN[m] as readonly string[]).includes(r)))
  cek('A3 bawaan Ubah = peran yang hari ini memegang tiap menu', tulisLama.length === 0, tulisLama.join(','))
  const alur: MenuUsulan[] = ['pengajuan', 'bidang', 'telaah', 'verifikasi', 'hapus', 'kelola-user']
  const tembus = ALL_ROLES.flatMap((r) => alur.filter((m) => !(PERAN_MENU_USULAN[m] as readonly string[]).includes(r) && izinMenu(r, m, 'EDIT') !== 'TIDAK').map((m) => `${r}/${m}`))
  cek('A4 langkah alur, Hapus, Kelola User: penimpa tidak bisa membukanya untuk peran lain', tembus.length === 0, tembus.slice(0, 5).join(','))
  cek('A5 Pagu BLUD & Batas Waktu bisa dibuka per orang (keputusan pemilik 3 Des)',
    bolehEdit('KEUANGAN', 'pagu', 'EDIT') && bolehEdit('KEUANGAN', 'batas-waktu', 'EDIT') && izinMenu('KEUANGAN', 'pagu') === 'TIDAK')
  cek('A6 bawaan Pagu = PERAN_PENGUBAH_PAGU; Batas Waktu SA/ADMIN (Kasubag/Kabag tertutup, ikut layar)',
    samaHimpunan(PERAN_MENU_USULAN.pagu, PERAN_PENGUBAH_PAGU) && samaHimpunan(PERAN_MENU_USULAN['batas-waktu'], ['SUPER_ADMIN', 'ADMIN'])
    && izinMenu('ADMIN_KASUBAG', 'batas-waktu') === 'TIDAK')
  cek('A7 Rekap baca saja', izinMenu('ADMIN', 'rekap', 'EDIT') === 'LIHAT' && izinMenu('MDSI', 'rekap', 'LIHAT') === 'TIDAK')
  cek('A8 tugas sesuai draf yang disetujui (keputusan #14)', JSON.stringify(TUGAS_USULAN.map((t) => [t.nama, [...t.edit]])) === JSON.stringify([
    ['Pengusul', ['pengajuan']], ['Penelaah', ['telaah']], ['Verifikator', ['verifikasi']],
    ['Pengelola Pengaturan', ['pagu', 'batas-waktu', 'hapus']], ['Pemantau', []],
  ]))
  const imp = [...baca('lib/usulan/peran.ts').matchAll(/^import .* from '([^']+)'/gm)].map((m) => m[1])
  cek('A9 peran.ts daun', imp.every((p) => ['@/lib/akses/aturan-menu', '@/lib/constants', '@/lib/shared/pagu-blud'].includes(p)), imp.join(','))
  const panelMenu = Object.values(MENU_PANEL_USULAN).filter(Boolean) as MenuUsulan[]
  cek('A10 tiap menu punya panel layar', MENU_USULAN.every((m) => panelMenu.includes(m)))
  const ap = kode('lib/akses/aturan-menu.ts')
  cek('A11 penyelesai generik: hanyaUntukPeran dinilai SEBELUM penimpa', ap.indexOf("if (hanya && !hanya.includes(role)) return 'TIDAK'") > 0
    && ap.indexOf("if (hanya && !hanya.includes(role)) return 'TIDAK'") < ap.indexOf('const izin = penimpa ?? bawaan'))
}

// ── B. Registry & Admin Panel ────────────────────────────────────────────────
{
  const app = aplikasiMenu('usulan_aset')
  cek('B1 MENU_APPS: 9 menu berkunci usulan_aset.*', !!app && app.menus.length === 9
    && app.menus.every((m) => m.key.startsWith('usulan_aset.')) && keyMenuUsulan('batas-waktu') === 'usulan_aset.batas_waktu')
  const beda: string[] = []
  for (const r of ALL_ROLES) for (const m of MENU_USULAN) for (const p of [null, 'EDIT', 'LIHAT', 'TIDAK'] as (Izin | null)[]) {
    if (izinMenuRegistry('usulan_aset', keyMenuUsulan(m), r, p) !== ATURAN_USULAN.izinMenu(r, m, p)) beda.push(`${r}/${m}/${p}`)
  }
  cek('B2 registry = aturan modul', beda.length === 0, beda.slice(0, 5).join(','))
  cek('B3 Admin Panel: sub-bidang tidak ditawari Verifikasi; KEUANGAN ditawari Pagu',
    JSON.stringify(pilihanSah('usulan_aset', keyMenuUsulan('verifikasi'), 'MDSI')) === JSON.stringify(['TIDAK'])
    && samaHimpunan(pilihanSah('usulan_aset', keyMenuUsulan('pagu'), 'KEUANGAN'), ['EDIT', 'LIHAT', 'TIDAK']))
  cek('B4 punyaMenu Usulan true', (MODUL_APPS_DATA as readonly { kunci: string; punyaMenu: boolean }[]).find((m) => m.kunci === 'usulan_aset')?.punyaMenu === true)
  const ma = kode('app/api/admin/menu-access/route.ts')
  cek('B5 Admin Panel menjelaskan menu yang hanya untuk perannya', ma.includes('appKey === APP_USULAN') && ma.includes('PERAN_MENU_USULAN[m]'))
}

// ── C. Route ─────────────────────────────────────────────────────────────────
{
  const r = periksaPagarMenu('usulan_aset')
  cek(`C1 semua handler tulis (${r.handler.length}) berpagar menu`, r.handler.length === 9 && r.salah.length === 0 && r.kecualiBasi.length === 0, r.salah.join('; '))
  const HARAP: Record<string, string> = {
    '. POST': "'pengajuan'", '. PUT': "'pengajuan'", '[id] PATCH': "'pengajuan'", '[id] DELETE': "draftSendiri ? 'pengajuan' : 'hapus'",
    '[id]/telaah POST': "'telaah'", '[id]/bidang POST': "'bidang'", '[id]/putusan POST': "'verifikasi'", 'putusan-bulk PUT': "'verifikasi'",
  }
  const salah = r.handler.filter((h) => h.id in HARAP && !h.badan.includes(`tolakKecualiEdit(session, ${HARAP[h.id]})`)).map((h) => h.id)
  cek('C2 tiap handler memakai menu yang benar', salah.length === 0, salah.join(','))
  const urut: string[] = []
  for (const h of r.handler) {
    if (!(h.id in HARAP) || h.id === '[id] DELETE') continue
    const iMenu = h.badan.indexOf('tolakKecualiEdit(')
    const iLaju = h.badan.indexOf('checkRateLimit(')
    const iJson = h.badan.search(/req\.(json|formData)\(/)
    if (!(h.badan.indexOf('usulanMati(') < iMenu && iLaju > iMenu && (iJson < 0 || iJson > iMenu))) urut.push(h.id)
  }
  cek('C3 urutan: sakelar → izin menu → batas laju & isian', urut.length === 0, urut.join(','))
  const del = r.handler.find((h) => h.id === '[id] DELETE')?.badan ?? ''
  cek('C4 DELETE: draft sendiri = Pengajuan, lainnya = Hapus Usulan (bukan ADMIN_ROLES lagi)',
    del.includes("const draftSendiri = h.created_by === session.userId && h.status_ringkas === 'DRAFT';") && !del.includes('isAdmin'))
  const rp = kode('app/api/usulan/route.ts')
  cek('C5 pagar peran lama tetap ada (lantai alur)', rp.includes("const canCreate = (SUBBIDANG_ROLES as readonly string[]).includes(session.role) || session.role === 'SUPER_ADMIN';")
    && kode('app/api/usulan/[id]/telaah/route.ts').includes("session.role === 'ADMIN' || session.role === 'SUPER_ADMIN'")
    && kode('app/api/usulan/[id]/putusan/route.ts').includes("session.role === 'ADMIN_KASUBAG'")
    && kode('app/api/usulan/[id]/bidang/route.ts').includes('(BIDANG_ROLES as readonly string[]).includes(session.role)'))
  const cfg = kode('app/api/config/route.ts')
  cek('C6 /api/config: Pagu & Batas Waktu dinilai izin menu, kunci lain tetap per peran',
    aturanConfig('pagu_blud_2026')?.menuUsulan === 'pagu' && aturanConfig('batas_aktif')?.menuUsulan === 'batas-waktu'
    && aturanConfig('email_notif_enabled')?.menuUsulan === undefined
    && cfg.includes('const tolakMenu = await tolakKecualiEdit(session, aturan.menuUsulan);')
    && cfg.includes('} else if (!aturan.peran.includes(session.role)) {') && !cfg.includes('bolehTulisConfig'))
  const iMati = cfg.indexOf('const mati = await usulanMati(session.role);')
  cek('C6b /api/config: sakelar Usulan menutup Pagu & Batas Waktu (L72), sebelum izin menu',
    iMati > cfg.indexOf('if (aturan.menuUsulan) {') && iMati < cfg.indexOf('const tolakMenu = await tolakKecualiEdit(session, aturan.menuUsulan);')
    && cfg.includes('if (mati) return mati;'))
  const au = kode('app/api/admin/users/route.ts')
  cek('C7 ubah peran oleh ADMIN ikut menu Kelola User; Super Admin tidak', au.includes("if (session.role !== 'SUPER_ADMIN') {\n      const tolakMenu = await tolakKecualiEdit(session, 'kelola-user');"))
}

// ── D. Layar ─────────────────────────────────────────────────────────────────
{
  const D = 'app/(dashboard)/usulan-kebutuhan/'
  cek('D1 halaman menyelesaikan izin di server', kode(`${D}page.tsx`).includes('petaIzinUsulan(Number(userId), role)'))
  cek('D2 sidebar dari panelUsulan', kode(`${D}_utils.tsx`).includes('return panelUsulan(role, izin);') && kode(`${D}usulan-client.tsx`).includes('getPanels(role, izin)'))
  const kl = kode(`${D}usulan-client.tsx`)
  cek('D3 isi panel dibungkus izin menu panel aktif', kl.includes("<KunciMenu boleh={menuPanel ? ubahMenu(menuPanel) : true}"))
  const bungkus = (komp: string, m: string) => { const i = kl.indexOf(komp); const j = kl.lastIndexOf('<KunciMenu', i); return j > 0 && kl.slice(j, i).includes(`ubahMenu('${m}')`) && !kl.slice(j, i).includes('</KunciMenu>') }
  for (const [k, m] of [['<DetailModal', 'pengajuan'], ['<TelaahModal', 'telaah'], ['<PutusanModal', 'verifikasi'], ['<BidangReviewModal', 'bidang']]) {
    cek(`D4 ${k.slice(1)} dibungkus izin ${m}`, bungkus(k, m))
  }
  const mp = kode(`${D}_panels/MilikPanel.tsx`)
  cek('D5 Usulan Saya: Edit/Kirim/Hapus/Batalkan hilang saat Pengajuan hanya Lihat', (mp.match(/&& !kunci\.dikunci && \(/g) ?? []).length === 4)
  const hp = kode(`${D}_panels/HapusUsulanPanel.tsx`)
  cek('D6 Hapus Usulan: tombol baris & tombol hapus ikut kunci', hp.includes('{!kunci.dikunci && <button className="btn btn-danger btn-sm"') && (hp.match(/<PrimaButton menulis variant="danger"/g) ?? []).length === 3)
  cek('D7 Kelola User: pemilih peran diganti label saat hanya Lihat', kode(`${D}_panels/KelolaUserPanel.tsx`).includes("{u.role === 'SUPER_ADMIN' || kunci.dikunci ? ("))
  cek('D8 ACC borongan & kirim ulang revisi = tombol menulis', kode(`${D}_panels/AntrianPanel.tsx`).includes('<PrimaButton menulis variant="primary" size="sm" iconLeft={<CheckCircle2 size={13}/>} onClick={openBulkModal}>')
    && kode(`${D}_modals/DetailModal.tsx`).includes('<PrimaButton\n                menulis\n                variant="warning"'))
  cek('D9 RIMA memakai aturan panel yang sama', kode('lib/sentinel/module-menus.ts').includes('panelUsulan(role, petaBawaanUsulan(role))')
    && moduleMenusFor('usulan_aset', 'PROGRAM' as Role).includes('Set Pagu BLUD') && !moduleMenusFor('usulan_aset', 'ADMIN_KASUBAG' as Role).includes('Batas Waktu'))
}

// ── E. Pintu lain ────────────────────────────────────────────────────────────
{
  const dt = kode('app/api/laporan-drive/tautan/route.ts')
  cek('E1 "Rekap di Drive" ikut Telaah Admin atau Verifikasi', dt.includes("return peta.telaah !== 'TIDAK' || peta.verifikasi !== 'TIDAK';"))
}

// ── F. DB sungguhan ──────────────────────────────────────────────────────────
{
  const { sql } = await import('../lib/data/db')
  const { bersihkanCacheIzin } = await import('../lib/data/menu-access')
  const { petaIzinUsulan } = await import('../lib/usulan/izin-server')
  const { tolakKecualiEdit } = await import('../app/api/usulan/_guard')
  const bersih = async () => {
    await sql`DELETE FROM menu_user_access WHERE user_id IN (SELECT id FROM users WHERE username LIKE 'uji.tk5b.%')`
    await sql`DELETE FROM users WHERE username LIKE 'uji.tk5b.%'`
  }
  const jawab = async (r: Promise<Response | null>) => { const x = await r; return x ? `${x.status}:${(await x.json() as { code?: string }).code}` : 'boleh' }
  try {
    await bersih()
    await sql`INSERT INTO users (username, email, password_hash, role, status, nama_lengkap) VALUES
      ('uji.tk5b.keu', 'uji.tk5b.keu@lokal', 'x', 'KEUANGAN', 'AKTIF', 'Uji Keuangan'),
      ('uji.tk5b.kasubag', 'uji.tk5b.kasubag@lokal', 'x', 'ADMIN_KASUBAG', 'AKTIF', 'Uji Kasubag'),
      ('uji.tk5b.prog', 'uji.tk5b.prog@lokal', 'x', 'PROGRAM', 'AKTIF', 'Uji Program'),
      ('uji.tk5b.admin', 'uji.tk5b.admin@lokal', 'x', 'ADMIN', 'AKTIF', 'Uji Admin')`
    const ids = Object.fromEntries((await sql`SELECT id, username FROM users WHERE username LIKE 'uji.tk5b.%'` as { id: number; username: string }[]).map((r) => [r.username, Number(r.id)]))
    const s = (u: string, role: string) => ({ userId: ids[`uji.tk5b.${u}`], role })
    const keu = s('keu', 'KEUANGAN'), ks = s('kasubag', 'ADMIN_KASUBAG'), pr = s('prog', 'PROGRAM'), ad = s('admin', 'ADMIN')
    bersihkanCacheIzin()
    cek('F1 bawaan: KEUANGAN tak bisa Pagu, Kasubag tak bisa Batas Waktu (dulu API menerima), PROGRAM bisa Pagu',
      await jawab(tolakKecualiEdit(keu, 'pagu')) === '403:MENU_TERTUTUP' && await jawab(tolakKecualiEdit(ks, 'batas-waktu')) === '403:MENU_TERTUTUP'
      && await jawab(tolakKecualiEdit(pr, 'pagu')) === 'boleh' && await jawab(tolakKecualiEdit(ks, 'verifikasi')) === 'boleh')
    await sql`INSERT INTO menu_user_access (user_id, app_key, menu_key, izin) VALUES
      (${keu.userId}, 'usulan_aset', 'usulan_aset.pagu', 'EDIT'),
      (${pr.userId}, 'usulan_aset', 'usulan_aset.verifikasi', 'EDIT'),
      (${ad.userId}, 'usulan_aset', 'usulan_aset.hapus', 'LIHAT'),
      (${ad.userId}, 'usulan_aset', 'usulan_aset.kelola_user', 'LIHAT'),
      (${ks.userId}, 'usulan_aset', 'usulan_aset.verifikasi', 'LIHAT')`
    bersihkanCacheIzin()
    cek('F2 Pagu dibuka per orang untuk KEUANGAN → boleh, dan panelnya tampil',
      await jawab(tolakKecualiEdit(keu, 'pagu')) === 'boleh' && panelUsulan(keu.role, await petaIzinUsulan(keu.userId, keu.role)).includes('set-pagu'))
    cek('F3 Verifikasi untuk PROGRAM tetap tertutup walau diatur Ubah', await jawab(tolakKecualiEdit(pr, 'verifikasi')) === '403:MENU_TERTUTUP')
    cek('F4 ADMIN dipersempit: Hapus & Kelola User Lihat → 403', await jawab(tolakKecualiEdit(ad, 'hapus')) === '403:MENU_BACA_SAJA'
      && await jawab(tolakKecualiEdit(ad, 'kelola-user')) === '403:MENU_BACA_SAJA' && await jawab(tolakKecualiEdit(ad, 'telaah')) === 'boleh')
    cek('F5 Kasubag Verifikasi Lihat → putusan 403, panel Antrian tetap tampil', await jawab(tolakKecualiEdit(ks, 'verifikasi')) === '403:MENU_BACA_SAJA'
      && panelUsulan(ks.role, await petaIzinUsulan(ks.userId, ks.role)).includes('antrian'))
    const res = await tolakKecualiEdit(ad, 'hapus')
    const isi = res ? await res.json() as { message?: string } : {}
    cek('F6 pesan memakai kunci `message` (bentuk balasan modul) dan menyebut menunya', !!isi.message?.includes('menu Hapus Usulan hanya melihat'))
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
