// lib/kinerja/izin-server.ts — penyelesai izin menu E-Anggaran di sisi server (pola lib/bba/izin-server.ts).
// SERVER-ONLY; `peran.ts` tetap modul daun supaya layar tidak menyeret data layer.
import { APP_KINERJA, getPetaPenimpa } from '@/lib/data/menu-access'
import { keyMenuKinerja } from '@/lib/registry/menu-apps'
import { ATURAN_KINERJA, type PetaIzinKinerja } from './peran'

/** Sembilan menu sekali baca — layar & route sama-sama butuh lebih dari satu. */
export async function petaIzinKinerja(userId: number, role: string): Promise<PetaIzinKinerja> {
  const penimpa = await getPetaPenimpa(userId, role, APP_KINERJA)
  return ATURAN_KINERJA.petaDari(role, (m) => penimpa.get(keyMenuKinerja(m)) ?? null)
}
