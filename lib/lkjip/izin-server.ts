// lib/lkjip/izin-server.ts — penyelesai izin menu LKJIP di sisi server (pola lib/renaksi/izin-server.ts).
import { APP_LKJIP, getPetaPenimpa } from '@/lib/data/menu-access'
import { keyMenuLkjip } from '@/lib/registry/menu-apps'
import { ATURAN_LKJIP, bolehEdit, type MenuLkjip, type PetaIzinLkjip } from './izin-menu'

export async function petaIzinLkjip(userId: number, role: string): Promise<PetaIzinLkjip> {
  const penimpa = await getPetaPenimpa(userId, role, APP_LKJIP)
  return ATURAN_LKJIP.petaDari(role, (m) => penimpa.get(keyMenuLkjip(m)) ?? null)
}

export async function bolehEditLkjip(userId: number, role: string, menu: MenuLkjip): Promise<boolean> {
  const penimpa = await getPetaPenimpa(userId, role, APP_LKJIP)
  return bolehEdit(role, menu, penimpa.get(keyMenuLkjip(menu)) ?? null)
}
