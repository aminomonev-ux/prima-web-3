// lib/dashboard/kartu-server.ts — peta kartu Dashboard yang terbuka untuk satu orang (server).
import { APP_DASHBOARD, getPetaPenimpa } from '@/lib/data/menu-access'
import { keyKartuDashboard } from '@/lib/registry/menu-apps'
import { modulSedangMati } from '@/lib/security/guard'
import { petaIzinBlud } from '@/lib/blud/izin-server'
import {
  ATURAN_DASHBOARD, KARTU_DASHBOARD, MENU_MODUL_KARTU, kartuDashboardTerbuka, type PetaKartu,
} from './kartu'

export async function petaKartuDashboard(userId: number, role: string): Promise<PetaKartu> {
  const apps = [...new Set(Object.values(MENU_MODUL_KARTU).map((m) => m.app))]
  const [penimpaDash, ...penimpaModul] = await Promise.all([
    getPetaPenimpa(userId, role, APP_DASHBOARD),
    ...apps.map((a) => getPetaPenimpa(userId, role, a)),
  ])
  const perApp = new Map(apps.map((a, i) => [a, penimpaModul[i]]))
  const hasil = {} as PetaKartu
  for (const k of KARTU_DASHBOARD) {
    const izinDash = ATURAN_DASHBOARD.izinMenu(role, k, penimpaDash.get(keyKartuDashboard(k)) ?? null)
    const { app, menu } = MENU_MODUL_KARTU[k]
    hasil[k] = kartuDashboardTerbuka(izinDash, perApp.get(app)?.get(menu) ?? null)
  }
  return hasil
}

/**
 * Bahan ringkasan untuk SATU orang — dipakai route `/api/dashboard` DAN halaman `/dashboard`.
 * Serapan BLUD tunduk pagar BLUD (menu Realisasi + sakelarnya, L69/L72) di atas aturan kartu.
 */
export async function opsiRingkasanDashboard(userId: number, role: string): Promise<{ kartu: PetaKartu; bolehSerapanBlud: boolean }> {
  const [kartu, peta, realisasiMati] = await Promise.all([
    petaKartuDashboard(userId, role),
    petaIzinBlud(userId, role),
    modulSedangMati(['app_status_blud_realisasi'], { role }),
  ])
  return { kartu, bolehSerapanBlud: kartu.blud && peta['realisasi'] !== 'TIDAK' && !realisasiMati }
}
