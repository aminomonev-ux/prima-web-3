// lib/admin/folder-drive-tinjauan.ts — W5: siapa memegang folder laporan di Drive (Pusat Kendali §2.4).
// MURNI (tanpa impor server): dipakai route Tinjauan dan uji. Sumbernya hasil Uji Drive terakhir —
// PRIMA tidak memanggil Google saat Tinjauan dibuka, dan mencabut aksesnya tetap di Drive.
import { sisaTakTerbaca, type IndukDisimpulkan } from '@/lib/services/drive-status'

export type TandaPemegang = 'akun-drive' | 'asing' | 'nonaktif' | 'diarsipkan' | null

export interface PemegangFolder {
  email: string
  /** Akun PRIMA yang emailnya sama (huruf kecil). */
  akun: { username: string; status: string } | null
  tanda: TandaPemegang
}

export interface FolderTinjauan { nama: string; folderId: string; pemegang: PemegangFolder[] }

export interface FolderDriveTinjauan {
  /** Waktu Uji Drive yang jadi sumbernya; null = belum pernah diuji. */
  waktu: string | null
  /** false = Uji terakhir dibuat sebelum email pemegang ikut disimpan. */
  adaData: boolean
  folder: FolderTinjauan[]
  /** Folder yang izinnya tidak terbaca akun PRIMA (diamnya bukan berarti aman). */
  takTerbaca: number
  jumlahAsing: number
  jumlahNonaktif: number
}

export interface AkunEmail { email: string | null; username: string; status: string; diarsipkan: boolean }

interface UjiSumber {
  waktu?: string
  akun?: { email?: string | null } | null
  berbagi?: { takTerbaca?: number; indukDisimpulkan?: IndukDisimpulkan; pemegang?: { nama: string; folderId: string; email: string[] }[] }
}

export function tinjauFolderDrive(uji: UjiSumber | null, akun: readonly AkunEmail[]): FolderDriveTinjauan {
  const kosong: FolderDriveTinjauan = {
    // Folder induk yang disimpulkan dari subfoldernya tidak dihitung "tak terbaca": pemegangnya ikut terlihat di subfolder.
    waktu: uji?.waktu ?? null, adaData: false, folder: [], takTerbaca: sisaTakTerbaca(uji?.berbagi ?? {}),
    jumlahAsing: 0, jumlahNonaktif: 0,
  }
  const pemegang = uji?.berbagi?.pemegang
  if (!uji || !Array.isArray(pemegang)) return kosong

  const peta = new Map<string, AkunEmail>()
  for (const a of akun) if (a.email) peta.set(a.email.trim().toLowerCase(), a)
  const akunDrive = (uji.akun?.email ?? '').trim().toLowerCase()

  const asing = new Set<string>()
  const nonaktif = new Set<string>()
  const folder = pemegang.map((f) => ({
    nama: f.nama, folderId: f.folderId,
    pemegang: [...new Set(f.email.map((e) => e.trim().toLowerCase()).filter(Boolean))].sort().map((email): PemegangFolder => {
      if (email === akunDrive) return { email, akun: null, tanda: 'akun-drive' }
      const a = peta.get(email)
      if (!a) { asing.add(email); return { email, akun: null, tanda: 'asing' } }
      const ringkas = { username: a.username, status: a.status }
      if (a.diarsipkan) { nonaktif.add(email); return { email, akun: ringkas, tanda: 'diarsipkan' } }
      if (a.status !== 'AKTIF') { nonaktif.add(email); return { email, akun: ringkas, tanda: 'nonaktif' } }
      return { email, akun: ringkas, tanda: null }
    }),
  }))
  return { ...kosong, adaData: true, folder, jumlahAsing: asing.size, jumlahNonaktif: nonaktif.size }
}
