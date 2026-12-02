// lib/admin/izin-per-modul.ts — tabel orang × menu satu modul (Pusat Kendali W6). SERVER-ONLY.
// Konsep: docs/konsep/sistem/CONCEPT-pusat-kendali.md §2.4 W6.
//
// Isi tulisnya TIDAK ditulis ulang: tiap orang lewat `tulisIzinOrangTx` (lib/admin/pusat-akses.ts),
// badan yang sama dengan Simpan di berkas orang — sidik jari, saringan menu sah, lewati bila sama.
import { sql, withTransaction } from '@/lib/data/db'
import { acquireBludLock } from '@/lib/data/locks'
import { aplikasiMenu, infoMenu, izinMenuRegistry, type Izin } from '@/lib/registry/menu-apps'
import { bolehMasukModul } from '@/lib/registry/apps'
import { bersihkanCacheIzin, getIzinPeran, isIzin, sidikJariIzin } from '@/lib/data/menu-access'
import { tulisIzinOrangTx } from '@/lib/admin/pusat-akses'

export interface BarisOrangModul {
  id: number
  username: string
  nama: string | null
  role: string
  status: string
  /** Bawaan peran (kode + aturan peran di Admin Panel) — yang dipulihkan "ikut peran". */
  bawaan: Record<string, Izin>
  /** Perkecualian tersimpan orang ini. */
  khusus: Record<string, Izin>
  efektif: Record<string, Izin>
  versi: string
}

/** Yang bisa diatur: pintu modulnya terbuka, belum diarsipkan, bukan SUPER_ADMIN (§4.5.4 no. 5). */
export async function daftarOrangModul(appKey: string): Promise<{ orang: BarisOrangModul[]; superAdmin: number }> {
  const menus = aplikasiMenu(appKey)?.menus ?? []
  const users = await sql`
    SELECT id, username, nama_lengkap, role, status, app_access FROM users
     WHERE deleted_at IS NULL ORDER BY role, username
  ` as { id: number; username: string; nama_lengkap: string | null; role: string; status: string; app_access: unknown }[]
  const khususRows = await sql`
    SELECT user_id, menu_key, izin FROM menu_user_access WHERE app_key = ${appKey}
  ` as { user_id: number; menu_key: string; izin: string }[]

  const khususPer = new Map<number, Map<string, Izin>>()
  for (const r of khususRows) {
    if (!isIzin(r.izin) || !infoMenu(appKey, r.menu_key)) continue
    const m = khususPer.get(Number(r.user_id)) ?? new Map<string, Izin>()
    m.set(r.menu_key, r.izin)
    khususPer.set(Number(r.user_id), m)
  }

  let superAdmin = 0
  const peranCache = new Map<string, Map<string, Izin>>()
  const orang: BarisOrangModul[] = []
  for (const u of users) {
    const akses = Array.isArray(u.app_access) ? (u.app_access as unknown[]).filter((k): k is string => typeof k === 'string') : []
    if (!bolehMasukModul(appKey, u.role, akses)) continue
    if (u.role === 'SUPER_ADMIN') { superAdmin++; continue }
    if (!peranCache.has(u.role)) peranCache.set(u.role, await getIzinPeran(appKey, u.role))
    const peran = peranCache.get(u.role)!
    const khusus = khususPer.get(Number(u.id)) ?? new Map<string, Izin>()
    const bawaan: Record<string, Izin> = {}
    const efektif: Record<string, Izin> = {}
    for (const { key } of menus) {
      const b = izinMenuRegistry(appKey, key, u.role, peran.get(key) ?? null)
      const e = izinMenuRegistry(appKey, key, u.role, khusus.get(key) ?? peran.get(key) ?? null)
      if (b) bawaan[key] = b
      if (e) efektif[key] = e
    }
    orang.push({
      id: Number(u.id), username: u.username, nama: u.nama_lengkap, role: u.role, status: u.status,
      bawaan, khusus: Object.fromEntries(khusus), efektif, versi: sidikJariIzin(khusus),
    })
  }
  return { orang, superAdmin }
}

export interface PerubahanOrang {
  userId: number
  /** Peran yang dilihat layar — beda dengan tersimpan = layar basi (perkecualian milik jabatan lama). */
  roleAwal: string
  /** Peta perkecualian UTUH orang ini di modul ini (bukan selisih); kosong = ikut peran. */
  izin: Record<string, Izin>
  versi: string
}

export class BoronganDitolakError extends Error {
  constructor(message: string, public readonly kode: 'BERUBAH' | 'PERAN_BERUBAH' | 'TIDAK_BISA', public readonly username?: string) {
    super(message)
    this.name = 'BoronganDitolakError'
  }
}

export interface HasilBorongan { ditulis: { userId: number; username: string; sebelum: string; sesudah: string }[] }

/**
 * Satu transaksi untuk semua orang: satu basi = seluruhnya batal (L77).
 * Urutan kunci sama dengan `simpanBerkasOrang` — baris `users` dulu (id menaik), baru kunci
 * `menu_access` (kunci teks menaik) — supaya dua jalur tidak pernah saling menunggu.
 */
export async function simpanBorongan(appKey: string, daftar: PerubahanOrang[], olehUserId: number): Promise<HasilBorongan> {
  const hasil: HasilBorongan = { ditulis: [] }
  const urut = [...daftar].sort((a, b) => a.userId - b.userId)
  await withTransaction(async ({ tx, conn }) => {
    const ids = urut.map((d) => d.userId)
    const rows = await tx`
      SELECT id, username, role, app_access, deleted_at FROM users WHERE id IN (${ids}) ORDER BY id FOR UPDATE
    ` as { id: number; username: string; role: string; app_access: unknown; deleted_at: unknown }[]
    const per = new Map(rows.map((r) => [Number(r.id), r]))

    for (const d of urut) {
      const u = per.get(d.userId)
      if (!u || u.deleted_at) throw new BoronganDitolakError('Salah satu akun sudah tidak ada. Muat ulang.', 'TIDAK_BISA')
      if (u.role === 'SUPER_ADMIN') throw new BoronganDitolakError('Akses menu Super Admin tidak bisa dibatasi.', 'TIDAK_BISA', u.username)
      if (u.role !== d.roleAwal) {
        throw new BoronganDitolakError(`Peran ${u.username} sudah diubah dari layar lain. Muat ulang dulu.`, 'PERAN_BERUBAH', u.username)
      }
      const akses = Array.isArray(u.app_access) ? (u.app_access as unknown[]).filter((k): k is string => typeof k === 'string') : []
      if (!bolehMasukModul(appKey, u.role, akses)) {
        throw new BoronganDitolakError(`${u.username} sudah tidak bisa masuk modul ini. Muat ulang.`, 'TIDAK_BISA', u.username)
      }
      for (const [k, v] of Object.entries(d.izin)) {
        const info = infoMenu(appKey, k)
        if (v === 'EDIT' && info?.editHanyaPeran && !info.editHanyaPeran.includes(u.role)) {
          throw new BoronganDitolakError(
            `Menu ${info.label} hanya bisa diubah ${info.editHanyaPeran.join(' & ')}. Izin ubah untuk ${u.username} tidak akan berlaku.`,
            'TIDAK_BISA', u.username)
        }
      }
    }

    for (const kunci of urut.map((d) => `${appKey}:user:${d.userId}`).sort()) {
      await acquireBludLock(tx, 'menu_access', kunci)
    }

    for (const d of urut) {
      const u = per.get(d.userId)!
      const sebelum = await tx`
        SELECT menu_key, izin FROM menu_user_access WHERE user_id = ${d.userId} AND app_key = ${appKey}
      ` as { menu_key: string; izin: string }[]
      const petaSebelum = new Map(sebelum.filter((r) => isIzin(r.izin)).map((r) => [r.menu_key, r.izin as Izin]))
      try {
        const berubah = await tulisIzinOrangTx(tx, conn, d.userId, appKey, d.izin, d.versi, olehUserId)
        if (berubah) {
          hasil.ditulis.push({
            userId: d.userId, username: u.username,
            sebelum: sidikJariIzin(petaSebelum), sesudah: sidikJariIzin(new Map(Object.entries(d.izin))),
          })
        }
      } catch (e) {
        if (e instanceof Error && e.name === 'IzinBerubahError') {
          throw new BoronganDitolakError(`Izin menu ${u.username} baru saja diubah orang lain. Muat ulang dulu.`, 'BERUBAH', u.username)
        }
        throw e
      }
    }
  })
  bersihkanCacheIzin()
  return hasil
}
