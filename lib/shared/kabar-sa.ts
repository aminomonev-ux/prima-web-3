// lib/shared/kabar-sa.ts — lencana Kesehatan Sistem untuk SUPER_ADMIN (Pusat Kendali §5.3). Aman-klien.
//
// Jumlahnya datang dari tanya ±30 detik `PenjagaPemeliharaan` yang SUDAH ada (tanpa koneksi atau penanya baru),
// lalu dibagikan ke layar mana pun yang mau menampilkannya (kartu Admin Panel di /menu, rel Pusat Kendali).
import { useSyncExternalStore } from 'react';

let merah: number | null = null;
const pendengar = new Set<() => void>();

export function kabarkanMerahSistem(n: number | null): void {
  if (n === merah) return;
  merah = n;
  for (const f of pendengar) f();
}

function dengar(f: () => void) { pendengar.add(f); return () => { pendengar.delete(f); }; }

/** null = belum ada kabar (bukan SA, atau tanya pertama belum kembali). */
export function useMerahSistem(): number | null {
  return useSyncExternalStore(dengar, () => merah, () => null);
}
