// Zoom tampilan narasi LKJIP: selera layar per peramban, BUKAN isi dokumen — Word & simpanan tidak tersentuh.
// Kotak teks tetap selebar bidang tulis kertas lalu diperbesar utuh, jadi patah baris tetap sama dengan Word.

export type PilihanZoom = 'pas' | 100 | 125 | 150;

export const PILIHAN_ZOOM: readonly PilihanZoom[] = ['pas', 100, 125, 150];
export const ZOOM_MAKS = 2;
export const KUNCI_ZOOM = 'prima.lkjip.zoomNarasi';
export const PERISTIWA_ZOOM = 'lk-zoom-narasi';

export function bacaPilihanZoom(teks: string | null | undefined): PilihanZoom {
  if (teks === '100' || teks === '125' || teks === '150') return Number(teks) as PilihanZoom;
  return 'pas';
}

/**
 * Skala yang dipakai. "Pas lebar" = lebar kartu ÷ lebar kotak (1 sampai ZOOM_MAKS); angka tetap dibatasi
 * pas lebar supaya kotak tidak lebih lebar dari kartu — kalau terpotong, patah barisnya tidak lagi sama dengan Word.
 * Kartu yang lebih sempit dari bidang tulis tetap 1 (perilaku lama: indent mengecil, huruf tidak).
 */
export function skalaZoom(pilihan: PilihanZoom, lebarTersedia: number, lebarKotak: number): number {
  const pas = lebarTersedia > 0 && lebarKotak > 0 ? Math.min(ZOOM_MAKS, lebarTersedia / lebarKotak) : 1;
  const mau = pilihan === 'pas' ? pas : Math.min(pilihan / 100, pas);
  return Math.max(1, Math.floor(mau * 100) / 100);
}

export const labelZoom = (pilihan: PilihanZoom, skala: number) =>
  pilihan === 'pas' ? `Pas lebar (${Math.round(skala * 100)}%)` : `${pilihan}%`;

export const bacaZoomTersimpan = (): PilihanZoom => {
  try { return bacaPilihanZoom(localStorage.getItem(KUNCI_ZOOM)); } catch { return 'pas'; }
};
export const langgananZoom = (ubah: () => void) => {
  window.addEventListener('storage', ubah);
  window.addEventListener(PERISTIWA_ZOOM, ubah);
  return () => { window.removeEventListener('storage', ubah); window.removeEventListener(PERISTIWA_ZOOM, ubah); };
};
export const aturZoom = (p: PilihanZoom) => {
  try { localStorage.setItem(KUNCI_ZOOM, String(p)); } catch { /* mode privat */ }
  window.dispatchEvent(new Event(PERISTIWA_ZOOM));
};
