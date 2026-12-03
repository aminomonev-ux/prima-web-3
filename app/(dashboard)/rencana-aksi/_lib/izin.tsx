'use client';
// app/(dashboard)/rencana-aksi/_lib/izin.tsx — izin per menu Rencana Aksi di layar (Pusat Kendali §13.2).
// Petanya diselesaikan di page.tsx dengan aturan yang SAMA dengan pagar route (`app/api/rencana-aksi/_guard.ts`);
// komponen membaca lewat konteks supaya tidak perlu dioper lewat lima tingkat prop.
import { createContext, useContext, type ReactNode } from 'react';
import { bolehEdit, LABEL_MENU_RENAKSI, type MenuRenaksi, type PetaIzinRenaksi } from '@/lib/renaksi/peran';

interface IzinLayar { peta: PetaIzinRenaksi; role: string }
const Ctx = createContext<IzinLayar | null>(null);

export function IzinRenaksiProvider({ peta, role, children }: IzinLayar & { children: ReactNode }) {
  return <Ctx.Provider value={{ peta, role }}>{children}</Ctx.Provider>;
}

export function useIzinRenaksi() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useIzinRenaksi di luar IzinRenaksiProvider');
  return {
    peta: v.peta,
    /** Lantai `editHanyaPeran` ikut dinilai — sama dengan route. */
    ubah: (m: MenuRenaksi) => bolehEdit(v.role, m, v.peta[m]),
    buka: (m: MenuRenaksi) => v.peta[m] !== 'TIDAK',
  };
}

export function sebabLihat(m: MenuRenaksi): string {
  return `Izin Anda di menu ${LABEL_MENU_RENAKSI[m]} hanya melihat.`;
}
