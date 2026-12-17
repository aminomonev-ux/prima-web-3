// Cache memori angka lencana Data Modul Basi; dibersihkan saat isi LKJIP berubah.
import { SELANG_PERIKSA_ULANG_MS } from './kesegaran';

const cache = new Map<string, { pada: number; jumlah: number }>();

const kunciCache = (userId: number, tahun: number) => `${userId}:${tahun}`;

export function bacaCacheBasi(userId: number, tahun: number, sekarang: number = Date.now()): number | null {
  const ada = cache.get(kunciCache(userId, tahun));
  if (!ada || sekarang - ada.pada >= SELANG_PERIKSA_ULANG_MS) return null;
  return ada.jumlah;
}

export function simpanCacheBasi(userId: number, tahun: number, jumlah: number, sekarang: number = Date.now()): void {
  cache.set(kunciCache(userId, tahun), { pada: sekarang, jumlah });
}

export function bersihkanCacheBasi(): void {
  cache.clear();
}
