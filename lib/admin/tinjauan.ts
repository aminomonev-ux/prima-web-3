// lib/admin/tinjauan.ts — pembacaan & penulisan Tinjauan Akses Berkala (P3).
// Konsep: docs/konsep/sistem/CONCEPT-pusat-akses-satu-pintu.md §12 P3 (Tahap 8).
//
// CLAUDE.md (AUTHZ-02/V5) sudah menuntut akses direview berkala. Tidak ada alatnya,
// tidak ada catatannya, dan karena itu tidak pernah terjadi.
//
// BENTUKNYA yang menentukan apakah tinjauan itu selesai. Tinjauan yang menuntut membuka
// 40 halaman satu per satu tidak akan pernah selesai; yang membuatnya selesai adalah SATU
// layar yang dibaca dari atas ke bawah, dengan aksinya di baris yang sama, dan penyaring
// yang membuat kunjungan kedua hanya menampilkan yang belum.
//
// Bentuk barisnya + pengekspornya tinggal di `tinjauan-baris.ts` — berkas DAUN tanpa satu
// pun impor server. Berkas INI yang membaca DB, jadi ia tidak boleh jadi tempat tinggal
// apa pun yang dibutuhkan komponen `'use client'`.

import { sql, sqlInt, withTransaction } from '@/lib/data/db'
import { BULAN_TINJAUAN, susunBaris, type BarisTinjauan, type BarisMentah } from '@/lib/admin/tinjauan-baris'
import { tinjauFolderDrive, type FolderDriveTinjauan } from '@/lib/admin/folder-drive-tinjauan'
import { KUNCI_UJI_TERAKHIR } from '@/lib/services/drive-uji'

export {
  BULAN_TINJAUAN, MODUL_TINJAUAN, susunBaris, tinjauanKeAoa,
  type BarisTinjauan, type SumberAkses, type BarisMentah,
} from '@/lib/admin/tinjauan-baris'

/**
 * Semua akun yang belum diarsipkan. SUPER_ADMIN ikut ditampilkan — ia tidak bisa diatur
 * dari layar mana pun, tapi "berapa pemegang kunci induk dan kapan terakhir diperiksa"
 * justru pertanyaan yang paling sering ditanyakan auditor.
 *
 * "Kedaluwarsa" dihitung SQL, bukan dibandingkan dengan jam peramban: dua layar yang
 * membandingkannya sendiri akan berbeda pendapat pada hari salah satunya salah zona
 * waktu, dan penyaring yang meleset satu hari membuat baris yang harus ditinjau
 * menghilang tanpa gejala.
 */
export async function daftarTinjauan(): Promise<BarisTinjauan[]> {
  const rows = await sql`
    SELECT u.id, u.username, u.nama_lengkap, u.role, u.status, u.last_login, u.app_access,
           u.access_reviewed_at, p.username AS peninjau,
           (u.access_reviewed_at IS NULL
            OR u.access_reviewed_at < NOW() - INTERVAL ${sqlInt(BULAN_TINJAUAN)} MONTH) AS kedaluwarsa,
           (SELECT GROUP_CONCAT(CONCAT(m.app_key, '|', m.menu_key, '|', m.izin) ORDER BY m.app_key, m.menu_key SEPARATOR ';')
              FROM menu_user_access m WHERE m.user_id = u.id) AS menu_khusus,
           (SELECT GROUP_CONCAT(CONCAT(k.app_key, '|', DATE_FORMAT(k.berakhir_pada, '%Y-%m-%d')) ORDER BY k.berakhir_pada SEPARATOR ';')
              FROM akses_kedaluwarsa k WHERE k.user_id = u.id AND k.berakhir_pada >= CURDATE()) AS jangka
    FROM users u
    LEFT JOIN users p ON p.id = u.access_reviewed_by
    WHERE u.deleted_at IS NULL
    ORDER BY u.access_reviewed_at IS NOT NULL, u.access_reviewed_at ASC, u.username ASC
  ` as BarisMentah[]
  return susunBaris(rows)
}

/**
 * Menandai satu orang sudah ditinjau.
 *
 * Stempelnya `NOW()` MySQL, bukan jam yang dikirim klien: tanggal tinjauan itu bukti,
 * dan bukti yang tanggalnya ditentukan pihak yang ditinjau bukan bukti.
 *
 * Memulangkan `false` kalau orangnya tidak ada — pemanggil yang memutuskan itu 404,
 * bukan fungsi ini yang melempar.
 */
export async function tandaiDitinjau(userId: number, olehUserId: number): Promise<boolean> {
  let ada = false
  await withTransaction(async ({ tx }) => {
    const baris = await tx`
      SELECT id FROM users WHERE id = ${userId} AND deleted_at IS NULL LIMIT 1
    ` as { id: number }[]
    if (baris.length === 0) return
    ada = true
    await tx`
      UPDATE users
      SET access_reviewed_at = NOW(), access_reviewed_by = ${olehUserId}, updated_at = NOW()
      WHERE id = ${userId}
    `
  })
  return ada
}


/**
 * W5 — pemegang folder laporan di Drive, dari hasil Uji Drive TERAKHIR (tidak memanggil Google).
 * Akun yang diarsipkan ikut dibaca supaya emailnya dikenali sebagai "diarsipkan", bukan "asing".
 */
export async function folderDriveTinjauan(): Promise<FolderDriveTinjauan> {
  let uji: Parameters<typeof tinjauFolderDrive>[0] = null
  try {
    const r = await sql`SELECT value FROM app_config WHERE \`key\` = ${KUNCI_UJI_TERAKHIR} LIMIT 1` as { value?: unknown }[]
    if (r[0]?.value) uji = JSON.parse(String(r[0].value))
  } catch { uji = null }
  const akun = await sql`SELECT email, username, status, (deleted_at IS NOT NULL) AS diarsipkan FROM users` as
    { email: string | null; username: string; status: string; diarsipkan: number }[]
  return tinjauFolderDrive(uji, akun.map((a) => ({ ...a, diarsipkan: Number(a.diarsipkan) === 1 })))
}
