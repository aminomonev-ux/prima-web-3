// lib/iki/izin-server.ts — penyelesai izin menu IKI di sisi server (pola lib/renaksi/izin-server.ts).
import { APP_IKI, getPetaPenimpa } from '@/lib/data/menu-access'
import { keyMenuIki } from '@/lib/registry/menu-apps'
import { ATURAN_IKI, bolehEdit, type MenuIki, type PetaIzinIki } from './izin-menu'

export async function petaIzinIki(userId: number, role: string): Promise<PetaIzinIki> {
  const penimpa = await getPetaPenimpa(userId, role, APP_IKI)
  return ATURAN_IKI.petaDari(role, (m) => penimpa.get(keyMenuIki(m)) ?? null)
}

export async function bolehEditIki(userId: number, role: string, menu: MenuIki): Promise<boolean> {
  const penimpa = await getPetaPenimpa(userId, role, APP_IKI)
  return bolehEdit(role, menu, penimpa.get(keyMenuIki(menu)) ?? null)
}
