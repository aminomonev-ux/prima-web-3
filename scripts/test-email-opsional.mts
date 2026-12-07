// scripts/test-email-opsional.mts — regresi "email akun opsional" + padding tombol Admin Panel (2026-12-07)
//
//   npx tsx --env-file=.env.local scripts/test-email-opsional.mts
//
// Konsep: docs/konsep/sistem/CONCEPT-pusat-kendali.md §2.4d. Migrasi: migration-users-email-opsional.sql.
// Bagian C memakai MySQL sungguhan di dalam SATU transaksi yang di-ROLLBACK (tidak ada baris yang tertinggal).
// Tanpa DB / tanpa migrasi: GAGAL, bukan dilewati — kolom yang masih NOT NULL justru yang dijaga suite ini.

import { readFileSync } from 'node:fs'
import { AdminUserCreateBodySchema } from '../lib/data/admin-schemas'
import { MIGRASI_WAJIB } from '../lib/admin/migrasi-wajib'

let lulus = 0
const gagal: string[] = []
function cek(nama: string, syarat: boolean) { if (syarat) lulus++; else gagal.push(nama) }
const baca = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
const kode = (p: string) => baca(p).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^[ \t]*\/\/.*$/gm, '')

// ── A. Skema: kosong = tanpa email; yang diisi tetap harus email sungguhan ────
const dasar = { username: 'uji.email', password: 'Sandi-Contoh-12345', role: 'UMUM' }
const urai = (email?: unknown) => AdminUserCreateBodySchema.safeParse(email === undefined ? dasar : { ...dasar, email })
{
  const tanpa = urai()
  cek('A1 tanpa kunci email → diterima, email undefined', tanpa.success && tanpa.data.email === undefined)
  for (const [nama, v] of [['string kosong', ''], ['spasi saja', '   ']] as const) {
    const r = urai(v)
    cek(`A2 ${nama} → diterima sebagai tanpa email`, r.success && r.data.email === undefined)
  }
  const sah = urai('  Budi@RSJD.go.id ')
  cek('A3 email sah dirapikan (spasi tepi dibuang) dan dipertahankan', sah.success && sah.data.email === 'Budi@RSJD.go.id')
  for (const v of ['-', 'tidak ada', 'budi@', 'budi.rsjd.go.id']) cek(`A4 isian karangan "${v}" DITOLAK, bukan disimpan`, !urai(v).success)
  cek('A5 pesan penolakan menyebut format email', (urai('-') as { error?: { issues: { message: string }[] } }).error?.issues[0]?.message === 'Format email tidak valid')
  const panjang = `${'a'.repeat(60)}@${'b'.repeat(40)}.id`, pas = `${'a'.repeat(60)}@${'b'.repeat(36)}.id`
  cek('A6 email lebih dari 100 huruf ditolak (lebar kolom), tepat 100 diterima',
    panjang.length === 104 && !urai(panjang).success && pas.length === 100 && urai(pas).success)
  cek('A7 bukan string (angka, null) ditolak', !urai(5).success && !urai(null).success)
}

// ── B. Kabel: route, layar, token, migrasi, skema acuan, CSS ─────────────────
{
  const route = kode('app/api/admin/users/route.ts')
  cek('B1 pemeriksaan email kembar dilewati bila email kosong',
    route.includes('const dupEmail = email ? await tx`SELECT id FROM users WHERE LOWER(email) = LOWER(${email}) LIMIT 1` : [];'))
  cek('B2 email kosong ditulis NULL, bukan string kosong / karangan', route.includes('${email ? email.toLowerCase() : null}'))
  cek('B3 kolom masih NOT NULL (migrasi belum jalan) → 409 menyebut berkas migrasinya, bukan 500',
    route.includes("(e as { code?: string }).code === 'ER_BAD_NULL_ERROR'") && route.includes("code: 'MIGRASI_BELUM'")
    && route.includes('migration-users-email-opsional.sql'))
  const pa = kode('app/(dashboard)/admin/_panels/TabPusatAkses.tsx')
  cek('B4 modal: tombol Buat akun cukup menunggu username', pa.includes('disabled={kerja || !username.trim()} onClick={() => void kirim()}')
    && !pa.includes('!email.trim()'))
  cek('B5 modal: label "Email (opsional)" dan email kosong TIDAK dikirim', pa.includes('>Email (opsional)</label>')
    && pa.includes('email: email.trim() || undefined,'))
  cek('B6 berkas orang menyebut "tanpa email", bukan teks kosong / null', pa.includes("{u.email || 'tanpa email'}"))
  cek('B7 Kelola User (Usulan) menampilkan tanda kosong', kode('app/(dashboard)/usulan-kebutuhan/_panels/KelolaUserPanel.tsx').includes("{u.email || '—'}"))
  cek('B8 token login tetap berbentuk string untuk akun tanpa email', kode('app/api/auth/login/route.ts').includes("email:    user.email ?? '',"))
  cek('B9 pembaca email lain sudah menyaring kosong (promosi, Tinjauan Drive)',
    kode('lib/security/promotion.ts').includes('email IS NOT NULL') && kode('lib/admin/folder-drive-tinjauan.ts').includes('if (a.email) peta.set(')
    && kode('app/api/admin/promotion/[id]/approve/route.ts').includes('if (u.email) {'))
  const m = MIGRASI_WAJIB.find((x) => x.berkas === 'migration-users-email-opsional.sql')
  cek('B10 migrasi terdaftar di MIGRASI_WAJIB dengan penanda users.email boleh NULL',
    !!m && m.penanda.length === 1 && m.penanda[0].tabel === 'users' && m.penanda[0].kolom === 'email' && m.penanda[0].bolehNull === true)
  const mig = baca('docs/migrations/migration-users-email-opsional.sql')
  cek('B11 berkas migrasi: MODIFY ke NULL, tanpa menyentuh indeks unik & tanpa UPDATE baris',
    /ALTER TABLE users MODIFY email VARCHAR\(100\) NULL DEFAULT NULL;/.test(mig) && !/DROP INDEX|UPDATE users/i.test(mig.replace(/^--.*$/gm, '')))
  cek('B12 skema acuan: email boleh NULL dan tetap UNIQUE', /email\s+VARCHAR\(100\)\s+NULL DEFAULT NULL UNIQUE,/.test(baca('docs/schema-mysql.sql')))
  const css = baca('app/(dashboard)/admin/admin.css')
  cek('B13 PrimaButton ukuran biasa di Admin Panel mendapat padding-nya kembali (reset `.ap-body *` menelannya)',
    css.includes('.ap-body .btn-prima:not([data-size]){padding:8px 16px;}')
    && css.indexOf('.ap-body .btn-prima:not([data-size])') > css.indexOf('.ap-body *::after{box-sizing:border-box;margin:0;padding:0;}'))
  cek('B14 padding itu = padding dasar .btn-prima (satu angka, dua tempat)', /\.btn-prima \{[^}]*padding: 8px 16px;/.test(baca('app/globals.css')))
}

// ── C. MySQL sungguhan: banyak akun tanpa email boleh, email kembar tetap ditolak ──
{
  const { sql, withTransaction } = await import('../lib/data/db')
  try {
    const kol = await sql`SELECT IS_NULLABLE AS n FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'email'` as { n: string }[]
    cek('C1 kolom users.email boleh NULL di basis data ini (migrasi sudah jalan)', kol[0]?.n === 'YES')
    const idx = await sql`SELECT NON_UNIQUE AS nu FROM information_schema.STATISTICS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'email'` as { nu: number }[]
    cek('C2 indeks unik email masih ada', idx.some((i) => Number(i.nu) === 0))

    class Batal extends Error {}
    let duaKosong = false, kembarDitolak = false, kosongTerbaca = false
    try {
      await withTransaction(async ({ tx }) => {
        await tx`INSERT INTO users (username, email, password_hash, role, status) VALUES ('uji.eo.a', NULL, 'x', 'UMUM', 'NONAKTIF')`
        await tx`INSERT INTO users (username, email, password_hash, role, status) VALUES ('uji.eo.b', NULL, 'x', 'UMUM', 'NONAKTIF')`
        duaKosong = true
        const baris = await tx`SELECT email FROM users WHERE username = 'uji.eo.a'` as { email: string | null }[]
        kosongTerbaca = baris[0]?.email === null
        await tx`INSERT INTO users (username, email, password_hash, role, status) VALUES ('uji.eo.c', 'uji.eo@uji.lokal', 'x', 'UMUM', 'NONAKTIF')`
        try {
          await tx`INSERT INTO users (username, email, password_hash, role, status) VALUES ('uji.eo.d', 'uji.eo@uji.lokal', 'x', 'UMUM', 'NONAKTIF')`
        } catch (e) { kembarDitolak = (e as { code?: string }).code === 'ER_DUP_ENTRY' }
        throw new Batal()
      })
    } catch (e) { if (!(e instanceof Batal)) throw e }
    cek('C3 dua akun tanpa email bisa berdampingan (unik mengizinkan banyak NULL)', duaKosong)
    cek('C4 email kosong tersimpan sebagai NULL', kosongTerbaca)
    cek('C5 email yang DIISI tetap tidak boleh kembar', kembarDitolak)
    const sisa = await sql`SELECT COUNT(*) AS n FROM users WHERE username LIKE 'uji.eo.%'` as { n: number }[]
    cek('C6 tidak ada baris uji yang tertinggal (transaksi di-ROLLBACK)', Number(sisa[0].n) === 0)
  } catch (e) {
    gagal.push(`C  MySQL tidak terjangkau / gagal: ${(e as Error).message.slice(0, 160)}`)
  }
}

console.log(`\n${lulus} lulus, ${gagal.length} gagal`)
for (const g of gagal) console.log(`  GAGAL ${g}`)
process.exit(gagal.length ? 1 : 0)
