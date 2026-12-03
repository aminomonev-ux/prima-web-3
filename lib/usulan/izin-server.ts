// lib/usulan/izin-server.ts — penyelesai izin menu Usulan di sisi server (pola lib/renaksi/izin-server.ts).
import { APP_USULAN, getPetaPenimpa } from '@/lib/data/menu-access'
import { keyMenuUsulan } from '@/lib/registry/menu-apps'
import { ATURAN_USULAN, bolehEdit, type MenuUsulan, type PetaIzinUsulan } from './peran'

export async function petaIzinUsulan(userId: number, role: string): Promise<PetaIzinUsulan> {
  const penimpa = await getPetaPenimpa(userId, role, APP_USULAN)
  return ATURAN_USULAN.petaDari(role, (m) => penimpa.get(keyMenuUsulan(m)) ?? null)
}

export async function bolehEditUsulan(userId: number, role: string, menu: MenuUsulan): Promise<boolean> {
  const penimpa = await getPetaPenimpa(userId, role, APP_USULAN)
  return bolehEdit(role, menu, penimpa.get(keyMenuUsulan(menu)) ?? null)
}
