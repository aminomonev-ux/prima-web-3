// scripts/test-pusat-kendali-tahap3.mts — regresi Pusat Kendali Tahap 3 (Kesehatan Sistem)
//
//   npx tsx --env-file=.env.local scripts/test-pusat-kendali-tahap3.mts
//
// Konsep: docs/konsep/sistem/CONCEPT-pusat-kendali.md §2.1 K1–K5, §3, §4, §5.3, §9 Tahap 3.
// Bagian H memakai MySQL sungguhan (kunci `app_config` uji + denyut satu tugas yang dipulihkan). Tanpa DB: GAGAL.

import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {
  JADWAL_CRON, JAM_KERJA_BAWAAN, keadaanCron, menitCron, menitKerja, ringkasHasilCron, teksJadwal, teksJamKerja,
  type Denyut, type JadwalCron,
} from '../lib/admin/jadwal-cron'
import { JADWAL_CRON_DRIVE_MENIT } from '../lib/bba/drive-kirim'
import { MIGRASI_WAJIB, migrasiBelumJalan, penandaAda, type FaktaSkema } from '../lib/admin/migrasi-wajib'
import { barisMesin, nilaiVersi, teksLibreOffice, temuanSistem, temuanUntukLonceng, type FaktaSistem } from '../lib/admin/kesehatan-aturan'
import { AturPusatKendaliSchema } from '../lib/admin/denyut-cron'
import { bacaCommitGit } from './versi-git.mjs'

let lulus = 0
const gagal: string[] = []
function cek(nama: string, syarat: boolean) { if (syarat) lulus++; else gagal.push(nama) }
const AKAR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const baca = (p: string) => readFileSync(path.join(AKAR, p), 'utf8')
const kode = (p: string) => baca(p).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^[ \t]*\/\/.*$/gm, '')

// ── A. Satu daftar jadwal ────────────────────────────────────────────────────
const folderCron = readdirSync(path.join(AKAR, 'app/api/cron')).filter((d) => existsSync(path.join(AKAR, 'app/api/cron', d, 'route.ts'))).sort()
const daftar = JADWAL_CRON.map((j) => j.endpoint as string).sort()
cek(`A1 JADWAL_CRON = folder app/api/cron (folder: ${folderCron.join(',')})`, JSON.stringify(folderCron) === JSON.stringify(daftar))
{
  const panduan = baca('docs/panduan/PANDUAN-instalasi-prima.md')
  for (const j of JADWAL_CRON as readonly JadwalCron[]) {
    const re = new RegExp(`Pasang-CronPrima '[^']+'\\s+'${j.endpoint}'\\s*\`?\\s*\\(New-ScheduledTaskTrigger ([^\\n]+)`)
    const m = re.exec(panduan)
    let jadwal = ''
    if (m) {
      const harian = /-Daily -At (\d\d:\d\d)/.exec(m[1])
      const menit = /New-TimeSpan -Minutes (\d+)\)/.exec(m[1])
      const jam = /New-TimeSpan -Hours (\d+)\)/.exec(m[1])
      jadwal = harian ? `harian ${harian[1]}` : menit ? `menit ${menit[1]}` : jam ? `menit ${Number(jam[1]) * 60}` : '?'
    }
    const harap = j.harian ? `harian ${j.harian}` : `menit ${j.tiapMenit}`
    cek(`A2 ${j.endpoint}: jadwal di panduan §9.2 = JADWAL_CRON (${jadwal || 'tidak ada'} vs ${harap})`, jadwal === harap)
    cek(`A3 ${j.endpoint}: tercantum di tabel panduan §9`, panduan.includes(`| \`/api/cron/${j.endpoint}\``))
  }
  cek('A4 JADWAL_CRON_DRIVE_MENIT diturunkan dari JADWAL_CRON', JADWAL_CRON_DRIVE_MENIT === menitCron('bba-drive')
    && /JADWAL_CRON_DRIVE_MENIT = menitCron\('bba-drive'\)/.test(kode('lib/bba/drive-kirim.ts')))
  cek('A5 jadwal-cron berkas daun (tanpa impor)', !/^import /m.test(kode('lib/admin/jadwal-cron.ts')))
  cek('A6 teksJadwal', teksJadwal({ endpoint: 'x', label: '', tiapMenit: 60 }) === 'tiap 1 jam'
    && teksJadwal({ endpoint: 'x', label: '', tiapMenit: 10 }) === 'tiap 10 menit' && teksJadwal({ endpoint: 'x', label: '', harian: '08:30' }) === 'harian 08.30')
}

// ── B. Denyut di tiap route cron ─────────────────────────────────────────────
for (const ep of folderCron) {
  const k = kode(`app/api/cron/${ep}/route.ts`)
  const iAuth = k.indexOf("if (!auth.ok) return")
  const iDenyut = k.indexOf(`denganDenyut('${ep}'`)
  cek(`B1 ${ep}: denganDenyut dengan nama folder sendiri`, iDenyut > 0)
  cek(`B2 ${ep}: rahasia diperiksa SEBELUM denyut (tanpa rahasia tidak menulis)`, iAuth > 0 && iAuth < iDenyut)
  cek(`B3 ${ep}: verifyCronSecret tetap di route`, k.includes("verifyCronSecret(req.headers.get('authorization'))"))
}
{
  const d = kode('lib/admin/denyut-cron.ts')
  const badan = d.slice(d.indexOf('export async function denganDenyut'), d.indexOf('// ─── Pengaturan'))
  cek('B4 denyut ditulis di finally (gagal pun tercatat)', /finally \{[\s\S]*tulisDenyut\(/.test(badan))
  cek('B5 kode ≥ 400 = gagal', /ok: !!res && kode < 400/.test(badan))
  cek('B6 galat tulis denyut ditelan (tugas tidak ikut gagal)', /async function tulisDenyut[\s\S]*?catch \(e\) \{\s*console\.error/.test(d))
}

// ── C. Jam kerja & keadaan ───────────────────────────────────────────────────
const JK = JAM_KERJA_BAWAAN
{
  // 2026-12-04 = Jumat, 12-05 Sabtu, 12-07 Senin.
  cek('C1 menitKerja dalam satu hari', menitKerja('2026-12-04 08:00:00', '2026-12-04 10:30:00', JK) === 150)
  cek('C2 malam tidak dihitung', menitKerja('2026-12-03 16:00:00', '2026-12-04 08:00:00', JK) === 120)
  cek('C3 akhir pekan tidak dihitung', menitKerja('2026-12-04 16:00:00', '2026-12-07 08:00:00', JK) === 120)
  cek('C4 terbalik = 0', menitKerja('2026-12-04 10:00:00', '2026-12-04 09:00:00', JK) === 0)
  cek('C5 hari kerja disetel (Sabtu ikut)', menitKerja('2026-12-05 07:00:00', '2026-12-05 08:00:00', { ...JK, hari: [6] }) === 60)
  cek('C5b teksJamKerja', teksJamKerja(JK) === 'Senin–Jumat 07.00–17.00')

  const sepuluh: JadwalCron = { endpoint: 'drive-laporan', label: 'L', tiapMenit: 10 }
  const den = (selesai: string, ok = true): Denyut => ({ mulai: selesai, selesai, ok, kode: ok ? 200 : 500, ringkas: ok ? 'x' : 'boom', terakhirOk: null })
  const k = (d: Denyut | null, sekarang: string, dikenal: string | null = null, j: JadwalCron = sepuluh) => keadaanCron(j, d, dikenal, sekarang, JK).keadaan
  cek('C6 < 2× selang = hijau', k(den('2026-12-04 08:00:00'), '2026-12-04 08:19:00') === 'hijau')
  cek('C7 tepat 2× = kuning', k(den('2026-12-04 08:00:00'), '2026-12-04 08:20:00') === 'kuning')
  cek('C8 < 6× = kuning', k(den('2026-12-04 08:00:00'), '2026-12-04 08:59:00') === 'kuning')
  cek('C9 tepat 6× = merah', k(den('2026-12-04 08:00:00'), '2026-12-04 09:00:00') === 'merah')
  cek('C10 malam & akhir pekan tidak membuat merah', k(den('2026-12-04 16:55:00'), '2026-12-07 07:10:00') === 'hijau')
  cek('C11 galat terakhir = merah walau baru', k(den('2026-12-04 08:00:00', false), '2026-12-04 08:01:00') === 'merah')
  cek('C12 belum pernah, baru dikenal = menunggu', k(null, '2026-12-04 08:10:00', '2026-12-04 08:00:00') === 'menunggu')
  cek('C13 belum pernah ≥ 2× selang sejak dikenal = merah', k(null, '2026-12-04 08:20:00', '2026-12-04 08:00:00') === 'merah')
  const harian: JadwalCron = { endpoint: 'akses-kedaluwarsa', label: 'H', harian: '08:30' }
  cek('C14 harian: kemarin jalan, hari ini belum = hijau', k(den('2026-12-03 08:31:00'), '2026-12-04 10:00:00', null, harian) === 'hijau')
  cek('C15 harian: dua hari kerja terlewat = kuning', k(den('2026-12-02 08:31:00'), '2026-12-04 10:00:00', null, harian) === 'kuning')
  cek('C16 harian: Jumat sore → Senin pagi = hijau', k(den('2026-12-04 17:00:00'), '2026-12-07 10:00:00', null, harian) === 'hijau')
  cek('C17 harian: belum pernah, baru dikenal siang = menunggu', k(null, '2026-12-04 16:00:00', '2026-12-04 11:00:00', harian) === 'menunggu')
}
{
  cek('D1 ringkas: angka & larik bukan nol', ringkasHasilCron({ ok: true, status: 'selesai', dikirim: ['a', 'b'], gagal: [], tetap: 0, sisa: false }) === 'selesai · dikirim 2')
  cek('D2 ringkas: tanpa kerja', ringkasHasilCron({ ok: true, dicabut: 0 }) === 'tidak ada yang dikerjakan')
  cek('D3 ringkas: gagal = pesannya', ringkasHasilCron({ ok: false, message: 'Gagal menyalin' }) === 'Gagal menyalin')
  cek('D4 ringkas: durasi tidak dihitung', ringkasHasilCron({ ok: true, duration_ms: 50, processed: 1 }) === 'processed 1')
}
{
  const a = AturPusatKendaliSchema.safeParse({ jamKerja: { hari: [5, 1, 1], mulai: '07:00', selesai: '17:00' } })
  cek('D5 Zod jam kerja: hari dirapikan', a.success && JSON.stringify(a.data.jamKerja.hari) === '[1,5]')
  cek('D6 Zod: selesai ≤ mulai ditolak', !AturPusatKendaliSchema.safeParse({ jamKerja: { hari: [1], mulai: '17:00', selesai: '07:00' } }).success)
  cek('D7 Zod: tanpa hari ditolak', !AturPusatKendaliSchema.safeParse({ jamKerja: { hari: [], mulai: '07:00', selesai: '17:00' } }).success)
  cek('D8 Zod: jam rusak ditolak', !AturPusatKendaliSchema.safeParse({ jamKerja: { hari: [1], mulai: '7:00', selesai: '17:00' } }).success)
}

// ── E. Versi (K2) ────────────────────────────────────────────────────────────
{
  const C1 = 'a'.repeat(40), C2 = 'b'.repeat(40)
  cek('E1 tanpa berkas build = waspada', nilaiVersi({ build: null, folder: C1, prosesMulai: '2026-12-04 07:00:00' }).nada === 'waspada')
  const belumRestart = nilaiVersi({ build: { commit: C1, waktu_build: '2026-12-04 09:00:00' }, folder: C1, prosesMulai: '2026-12-04 07:00:00' })
  cek('E2 build lebih muda dari proses = belum dijalankan ulang', belumRestart.nada === 'waspada' && belumRestart.nilai.includes('belum dijalankan ulang'))
  const belumBuild = nilaiVersi({ build: { commit: C1, waktu_build: '2026-12-04 06:00:00' }, folder: C2, prosesMulai: '2026-12-04 07:00:00' })
  cek('E3 folder ≠ build = belum di-build', belumBuild.nada === 'waspada' && belumBuild.nilai.includes('bbbbbbb'))
  const ok = nilaiVersi({ build: { commit: C1, waktu_build: '2026-12-04 06:00:00' }, folder: C1, prosesMulai: '2026-12-04 07:00:00' })
  cek('E4 sama = ok "Berjalan: aaaaaaa · dibangun"', ok.nada === 'ok' && ok.nilai === 'Berjalan: aaaaaaa · dibangun 2026-12-04 06:00')
  cek('E5 .git tak terbaca tidak dianggap beda', nilaiVersi({ build: { commit: C1, waktu_build: '2026-12-04 06:00:00' }, folder: null, prosesMulai: '2026-12-04 07:00:00' }).nada === 'ok')

  let gitAsli = ''
  try { gitAsli = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: AKAR }).toString().trim() } catch { gitAsli = '' }
  cek('E6 bacaCommitGit = git rev-parse HEAD', !!gitAsli && bacaCommitGit(AKAR) === gitAsli)

  const tmp = mkdtempSync(path.join(os.tmpdir(), 'uji-versi-'))
  try {
    mkdirSync(path.join(tmp, '.git/refs/heads'), { recursive: true })
    writeFileSync(path.join(tmp, '.git/HEAD'), 'ref: refs/heads/kerja\n')
    writeFileSync(path.join(tmp, '.git/packed-refs'), `# pack-refs\n${C2} refs/heads/kerja\n`)
    cek('E7 ref dari packed-refs', bacaCommitGit(tmp) === C2)
    writeFileSync(path.join(tmp, '.git/refs/heads/kerja'), `${C1}\n`)
    cek('E8 ref lepas didahulukan dari packed-refs', bacaCommitGit(tmp) === C1)
    execFileSync(process.execPath, [path.join(AKAR, 'scripts/tulis-versi.mjs')], { cwd: tmp, stdio: 'ignore' })
    const tulis = JSON.parse(readFileSync(path.join(tmp, '.next/prima-versi.json'), 'utf8'))
    cek('E9 postbuild menulis .next/prima-versi.json {commit, waktu_build}', tulis.commit === C1 && /^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(tulis.waktu_build))
    const lain = mkdtempSync(path.join(os.tmpdir(), 'uji-versi-'))
    cek('E10 tanpa .git = null', bacaCommitGit(lain) === null)
    rmSync(lain, { recursive: true, force: true })
  } finally { rmSync(tmp, { recursive: true, force: true }) }
  const pkg = JSON.parse(baca('package.json'))
  cek('E11 package.json postbuild = tulis-versi (prebuild tetap)', pkg.scripts.postbuild === 'node scripts/tulis-versi.mjs' && /\.next\/types/.test(pkg.scripts.prebuild))
}

// ── F. Migrasi wajib (K3) ────────────────────────────────────────────────────
{
  const claude = baca('CLAUDE.md')
  const wajib = new Set<string>()
  const re = /(migration-[\w-]+\.sql)`((?:\s*\+\s*`migration-[\w-]+\.sql`)*)[,\s—*]*(?:WAJIB|wajib)\b\s*(?:dijalankan|sebelum|\))/g
  for (let m; (m = re.exec(claude));) {
    wajib.add(m[1])
    for (const x of m[2].matchAll(/migration-[\w-]+\.sql/g)) wajib.add(x[0])
  }
  const dalam = new Set(MIGRASI_WAJIB.map((m) => m.berkas))
  const lupa = [...wajib].filter((b) => !dalam.has(b))
  cek(`F1 tiap migrasi WAJIB di CLAUDE.md ada di MIGRASI_WAJIB (lupa: ${lupa.join(', ') || '-'}; ditemukan ${wajib.size})`, lupa.length === 0 && wajib.size >= 25)
  const skema = baca('docs/schema-mysql.sql').toLowerCase()
  for (const m of MIGRASI_WAJIB) {
    const p = path.join(AKAR, 'docs/migrations', m.berkas)
    cek(`F2 ${m.berkas}: berkasnya ada`, existsSync(p))
    if (!existsSync(p)) continue
    const isi = readFileSync(p, 'utf8').replace(/--[^\n]*/g, '').toLowerCase()
    for (const pn of m.penanda) {
      const nama = (pn.indeks ?? pn.kolom ?? pn.tabel).toLowerCase()
      cek(`F3 ${m.berkas}: penanda ${pn.tabel}.${nama} memang disebut berkas itu`, isi.includes(pn.tabel.toLowerCase()) && isi.includes(nama))
      cek(`F4 ${m.berkas}: penanda ${pn.tabel}.${nama} ada di skema acuan`, skema.includes(`create table if not exists ${pn.tabel.toLowerCase()}`) && skema.includes(nama)
        && (!pn.kolom || !pn.tipeMemuat || skema.includes(pn.tipeMemuat.toLowerCase())))
    }
  }
  const fakta = (o: Partial<FaktaSkema> = {}): FaktaSkema => ({ tabel: new Set(), kolom: new Map(), indeks: new Set(), ...o })
  cek('F5 tabel ada', penandaAda({ tabel: 'X' }, fakta({ tabel: new Set(['x']) })))
  cek('F6 kolom bertipe salah = belum', !penandaAda({ tabel: 'a', kolom: 'b', tipeMemuat: 'varchar(64)' }, fakta({ kolom: new Map([['a.b', { tipe: 'varchar(30)', bolehNull: false }]]) })))
  cek('F7 kolom harus boleh NULL', !penandaAda({ tabel: 'a', kolom: 'b', bolehNull: true }, fakta({ kolom: new Map([['a.b', { tipe: 'decimal(14,2)', bolehNull: false }]]) })))
  cek('F8 indeks', penandaAda({ tabel: 'a', indeks: 'UQ' }, fakta({ indeks: new Set(['a.uq']) })))
  const belum = migrasiBelumJalan(fakta(), [{ berkas: 'm.sql', penanda: [{ tabel: 't' }] }])
  cek('F9 migrasiBelumJalan menyebut berkas & penandanya', belum.length === 1 && belum[0].berkas === 'm.sql' && belum[0].hilang[0] === 'tabel t')
}

// ── G. Temuan Pemeriksaan & lonceng (K4, K5, §5.3) ───────────────────────────
{
  const dasar: FaktaSistem = {
    versi: { build: { commit: 'a'.repeat(40), waktu_build: '2026-12-04 06:00:00' }, folder: 'a'.repeat(40), prosesMulai: '2026-12-04 07:00:00' },
    migrasiBelum: [], libreOffice: { pk: '/x', lkjip: '/y' },
    tugas: [{ label: 'Laporan modul ke Drive', keadaan: 'hijau', kalimat: '', terakhir: '2026-12-04 08:00:00' }],
    backup: { tingkat: 'aman', kalimat: '', terakhirOk: '2026-12-04 12:01:00' },
    driveGagal: [], laporanGalat: [],
    bbaDrive: null,
    driveUji: { waktu: '2026-12-01 09:00:00', berbagi: { diperiksa: 3, takTerbaca: 0, publik: [] } },
    sekarang: '2026-12-04 13:00:00',
  }
  const t = temuanSistem(dasar)
  cek('G1 semua sehat = semua aman, golongan sistem', t.every((x) => x.keparahan === 'aman' && x.golongan === 'sistem') && t.length === 8)
  cek('G2 sehat = tanpa lonceng', temuanUntukLonceng(t).length === 0)
  const mati = temuanSistem({ ...dasar, tugas: [{ label: 'Laporan modul ke Drive', keadaan: 'merah', kalimat: 'Tidak jalan', terakhir: '2026-12-02 07:46:00' }] })
  const cron = mati.find((x) => x.id === 'cron')!
  cek('G3 tugas merah → temuan merah + kabar menyebut tugas & sejak kapan', cron.keparahan === 'merah' && !!cron.kabar
    && cron.kabar.includes('Laporan modul ke Drive') && cron.kabar.includes('2026-12-02 07:46'))
  const telat = temuanSistem({ ...dasar, tugas: [{ label: 'L', keadaan: 'kuning', kalimat: 't', terakhir: null }] }).find((x) => x.id === 'cron')!
  cek('G4 tugas kuning → kuning tanpa lonceng', telat.keparahan === 'kuning' && !telat.kabar)
  const mig = temuanSistem({ ...dasar, migrasiBelum: [{ berkas: 'migration-x.sql', hilang: ['tabel x'] }] })
  cek('G5 migrasi belum = merah + lonceng', temuanUntukLonceng(mig).some((x) => x.id === 'migrasi'))
  cek('G6 skema tak terbaca = kuning, bukan aman', temuanSistem({ ...dasar, migrasiBelum: null }).find((x) => x.id === 'migrasi')!.keparahan === 'kuning')
  cek('G7 backup merah = lonceng', temuanUntukLonceng(temuanSistem({ ...dasar, backup: { tingkat: 'merah', kalimat: 'x', terakhirOk: '2026-11-28 12:00:00' } })).some((x) => x.id === 'backup'))
  cek('G8 backup belum = kuning', temuanSistem({ ...dasar, backup: { tingkat: 'belum', kalimat: 'x', terakhirOk: null } }).find((x) => x.id === 'backup')!.keparahan === 'kuning')
  const publik = temuanSistem({ ...dasar, driveUji: { waktu: '2026-12-01 09:00:00', berbagi: { diperiksa: 3, takTerbaca: 0, publik: [{ nama: '08 Laporan', folderId: 'f' }] } } })
  cek('G9 folder publik = merah + lonceng', temuanUntukLonceng(publik).some((x) => x.id === 'drive-berbagi'))
  cek('G10 uji > 30 hari = kuning', temuanSistem({ ...dasar, sekarang: '2027-01-15 09:00:00' }).find((x) => x.id === 'drive-berbagi')!.keparahan === 'kuning')
  const gagalDrive = temuanSistem({ ...dasar, driveGagal: [{ label: 'Backup database', pesan: 'quota', pada: '2026-12-04 12:00:00' }], laporanGalat: ['DPA 2026: x'] })
  cek('G11 Drive gagal & laporan galat = kuning, dua contoh', gagalDrive.find((x) => x.id === 'drive-gagal')!.jumlah === 2)
  cek('G12 versi beda = kuning tanpa lonceng', (() => { const v = temuanSistem({ ...dasar, versi: { ...dasar.versi, folder: 'b'.repeat(40) } }).find((x) => x.id === 'versi')!; return v.keparahan === 'kuning' && !v.kabar })())
  cek('G13 LibreOffice sebagian = waspada menyebut yang hilang', (() => { const l = teksLibreOffice({ pk: '/x', lkjip: null }); return l.nada === 'waspada' && l.nilai.includes('LKJIP') })())
  cek('G14 barisMesin tiga baris (versi, migrasi, libreoffice)', barisMesin(dasar).map((b) => b.kunci).join(',') === 'versi,migrasi,libreoffice')
  cek('G16 lonceng hanya untuk MERAH walau temuan kuning membawa kalimat', temuanUntukLonceng([{ id: 'x', judul: '', jumlah: 1, keparahan: 'kuning', ringkas: '', tindakan: '', contoh: [], kabar: 'k', golongan: 'sistem' }]).length === 0)
  cek('G15 lonceng hanya untuk sistem', temuanUntukLonceng([{ id: 'x', judul: '', jumlah: 1, keparahan: 'merah', ringkas: '', tindakan: '', contoh: [], kabar: 'k', golongan: 'akses' }]).length === 0)
}

// ── I. Kabel ─────────────────────────────────────────────────────────────────
{
  const pem = kode('app/api/admin/pemeriksaan/route.ts')
  cek('I1 Pemeriksaan = akses + sistem', pem.includes('jalankanPemeriksaanSistem()') && pem.includes('jalankanPemeriksaan()'))
  const pml = kode('app/api/auth/pemeliharaan/route.ts')
  // Tahap 7: jawaban SA kini juga membawa hitungan insiden Penjaga — tetap di dalam cabang SUPER_ADMIN yang sama.
  cek('I2 tanya 30 detik membawa merah HANYA untuk SUPER_ADMIN', /if \(session\.role === 'SUPER_ADMIN'\) \{[\s\S]{0,200}merahSistem\(\)[\s\S]{0,200}pemeriksaan_merah: merah/.test(pml) && /let kabar = \{\};/.test(pml))
  cek('I3 PenjagaPemeliharaan membagikan angkanya', kode('components/guards/PenjagaPemeliharaan.tsx').includes('kabarkanMerahSistem(d.pemeriksaan_merah)'))
  cek('I4 kartu Admin Panel di /menu menampilkan temuan merah', /card\.id === 'admin' && merahSistem \?/.test(kode('app/(dashboard)/menu/menu-client.tsx')))
  const ac = kode('app/(dashboard)/admin/admin-client.tsx')
  // Rel diringkas 7 Des (§2.4b): empat grup; kesehatan mesin tetap terpisah dari Keamanan (grup "Aplikasi & Sistem").
  const urut = ['Akun & Akses', 'Aplikasi & Sistem', 'Keamanan', 'Lainnya'].map((g) => ac.indexOf(`judul: '${g}'`))
  cek('I5 rel §3: empat grup berurutan', urut.every((x, i) => x > 0 && (i === 0 || x > urut[i - 1])))
  const ks = ac.slice(urut[1], urut[2])
  cek('I6 Aplikasi & Sistem: Sakelar · Pemeliharaan · Pemeriksaan · Status · Tugas terjadwal · Drive & Backup',
    ['app-control', 'pemeliharaan', 'pemeriksaan', 'security-status', 'tugas-terjadwal', 'drive-backup'].every((id) => ks.includes(`'${id}'`))
    && !['sessions', 'insiden', 'audit-trail'].some((id) => ks.includes(`'${id}'`)))
  cek('I7 tab Tugas terjadwal hanya SA', /tab === 'tugas-terjadwal' && isSA && <TabTugasTerjadwal/.test(ac))
  const tt = kode('app/api/admin/tugas-terjadwal/route.ts')
  cek('I8 route Tugas terjadwal SA + perubahan jam kerja diaudit lama → baru', /role === 'SUPER_ADMIN'/.test(tt) && /teksJamKerja\(lama\.jamKerja\)} → \$\{teksJamKerja\(p\.data\.jamKerja\)/.test(tt))
  const ss = kode('app/api/admin/system-status/route.ts')
  cek('I9 tab Status membawa fakta mesin', ss.includes('kumpulkanFaktaMesin()') && kode('app/(dashboard)/admin/_panels/TabSecurityStatus.tsx').includes('barisMesin(mesin)'))
  cek('I10 kesehatan-aturan & kabar-sa tidak menyeret DB', !/@\/lib\/data\/db/.test(baca('lib/admin/kesehatan-aturan.ts')) && !/@\/lib\/data\/db/.test(baca('lib/shared/kabar-sa.ts'))
    && !/^import (?!type)[^\n]*pemeriksaan'/m.test(baca('lib/admin/kesehatan-aturan.ts')))
  const ksis = kode('lib/admin/kesehatan-sistem.ts')
  cek('I11 lonceng lewat alamat antrean SA', ksis.includes("addNotif(NOTIF_SUPER_ADMIN, 'SUPER_ADMIN', 'KESEHATAN_SISTEM'"))
  cek('I12 lonceng diklaim atomik sebelum dikirim', /if \(await klaimLonceng\(t\.id, sekarang\)\) await addNotif/.test(ksis))
}

// ── H. DB sungguhan ──────────────────────────────────────────────────────────
{
  const { sql, pool } = await import('../lib/data/db') as typeof import('../lib/data/db') & { pool?: { end(): Promise<void> } }
  const { denganDenyut, bacaStatusTugas, AWALAN_DENYUT } = await import('../lib/admin/denyut-cron')
  const { klaimLonceng, kumpulkanFaktaMesin } = await import('../lib/admin/kesehatan-sistem')
  const { NextResponse } = await import('next/server')
  const { waktuSekarangWIB } = await import('../lib/shared/waktu-wib')
  const EP = 'promotion-expire'
  const KUNCI = AWALAN_DENYUT + EP
  let simpan: { value: string } | undefined
  try {
    simpan = (await sql`SELECT value FROM app_config WHERE \`key\` = ${KUNCI}` as { value: string }[])[0]
    await sql`DELETE FROM app_config WHERE \`key\` IN (${KUNCI}, 'kabar_lonceng:uji-tk3')`
    await denganDenyut(EP, async () => NextResponse.json({ ok: true, expired_requests: 2, errors: [] }))
    const d1 = JSON.parse((await sql`SELECT value FROM app_config WHERE \`key\` = ${KUNCI}` as { value: string }[])[0].value)
    cek('H1 putaran berhasil menulis denyut + ringkasan', d1.ok === true && d1.kode === 200 && d1.ringkas === 'expired requests 2' && d1.terakhirOk === d1.selesai)
    await denganDenyut(EP, async () => NextResponse.json({ ok: false, message: 'Gagal menjalankan' }, { status: 500 }))
    const d2 = JSON.parse((await sql`SELECT value FROM app_config WHERE \`key\` = ${KUNCI}` as { value: string }[])[0].value)
    cek('H2 putaran gagal: ok=false, kode 500, terakhirOk dipertahankan', d2.ok === false && d2.kode === 500 && d2.terakhirOk === d1.terakhirOk)
    let dilempar = false
    try { await denganDenyut(EP, async () => { throw new Error('meledak') }) } catch { dilempar = true }
    const d3 = JSON.parse((await sql`SELECT value FROM app_config WHERE \`key\` = ${KUNCI}` as { value: string }[])[0].value)
    cek('H3 galat yang lolos tetap tercatat lalu dilempar lagi', dilempar && d3.ok === false && d3.ringkas === 'meledak')
    const st = await bacaStatusTugas()
    cek('H4 status semua tugas + "dikenal" tertanam', st.length === JADWAL_CRON.length && st.every((t) => !!t.dikenal))
    cek('H5 tugas yang gagal terakhir = merah', st.find((t) => t.endpoint === EP)?.keadaan === 'merah')
    // Jam SEKARANG, bukan tanggal mati: batas selang dihitung dari jam dinding, jadi "2026-12-04 08:00" sempat lulus
    // sehari lalu dan gagal sendiri begitu hari itu lewat 14.00.
    const kini = waktuSekarangWIB()
    cek('H6 klaim lonceng pertama boleh', await klaimLonceng('uji-tk3', kini))
    cek('H7 klaim kedua dalam selang ditolak', !(await klaimLonceng('uji-tk3', kini)))
    await sql`UPDATE app_config SET value = '2020-01-01 00:00:00' WHERE \`key\` = 'kabar_lonceng:uji-tk3'`
    cek('H7b sesudah selang lewat boleh lagi', await klaimLonceng('uji-tk3', kini))
    const m = await kumpulkanFaktaMesin()
    cek(`H8 DB pengembangan: semua migrasi wajib sudah jalan (${m.migrasiBelum?.map((x) => x.berkas).join(', ') || '-'})`, Array.isArray(m.migrasiBelum) && m.migrasiBelum.length === 0)
  } catch (e) {
    cek(`H DB: ${(e as Error).message}`, false)
  } finally {
    try {
      await sql`DELETE FROM app_config WHERE \`key\` IN (${KUNCI}, 'kabar_lonceng:uji-tk3')`
      if (simpan) await sql`INSERT INTO app_config (\`key\`, value) VALUES (${KUNCI}, ${simpan.value})`
    } catch { /* */ }
    await pool?.end?.().catch(() => {})
  }
}

console.log(`\n${lulus} lulus, ${gagal.length} gagal`)
for (const g of gagal) console.log('  GAGAL ' + g)
process.exit(gagal.length ? 1 : 0)
