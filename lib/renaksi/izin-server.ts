// lib/renaksi/izin-server.ts — penyelesai izin menu Rencana Aksi di sisi server (pola lib/kinerja/izin-server.ts).
import { APP_RENAKSI, getPetaPenimpa } from '@/lib/data/menu-access'
import { keyMenuRenaksi } from '@/lib/registry/menu-apps'
import { ATURAN_RENAKSI, bolehEdit, type MenuRenaksi, type PetaIzinRenaksi } from './peran'

export async function petaIzinRenaksi(userId: number, role: string): Promise<PetaIzinRenaksi> {
  const penimpa = await getPetaPenimpa(userId, role, APP_RENAKSI)
  return ATURAN_RENAKSI.petaDari(role, (m) => penimpa.get(keyMenuRenaksi(m)) ?? null)
}

/** Lantai `editHanyaPeran` ikut dinilai — sama dengan tombol layar. */
export async function bolehEditRenaksi(userId: number, role: string, menu: MenuRenaksi): Promise<boolean> {
  const penimpa = await getPetaPenimpa(userId, role, APP_RENAKSI)
  return bolehEdit(role, menu, penimpa.get(keyMenuRenaksi(menu)) ?? null)
}
