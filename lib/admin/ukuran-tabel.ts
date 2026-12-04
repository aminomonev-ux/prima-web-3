// lib/admin/ukuran-tabel.ts — Pusat Kendali R2: sepuluh tabel terbesar (baca saja) di tab Status. MURNI, aman-klien.
// Gunanya bukan tombol: tabel yang tumbuh tanpa retensi (dulu `email_log`, R1) ketahuan dari sini sebelum disk penuh.

export const JUMLAH_TABEL_TERBESAR = 10;

export interface UkuranTabel { nama: string; baris: number; data: number; indeks: number }

/** Baris mentah `information_schema.TABLES` → angka; `TABLE_ROWS` InnoDB itu PERKIRAAN, layar menyebutnya. */
export function bacaUkuranTabel(rows: readonly Record<string, unknown>[]): UkuranTabel[] {
  return rows
    .map((r) => ({ nama: String(r.nama ?? ''), baris: Number(r.baris ?? 0) || 0, data: Number(r.data ?? 0) || 0, indeks: Number(r.indeks ?? 0) || 0 }))
    .filter((t) => t.nama !== '')
    .sort((a, b) => (b.data + b.indeks) - (a.data + a.indeks) || a.nama.localeCompare(b.nama))
    .slice(0, JUMLAH_TABEL_TERBESAR);
}

/** 1536 → "1,5 KB"; byte biner (1024), satu desimal, gaya Indonesia. */
export function formatUkuran(bytes: number): string {
  const satuan = ['B', 'KB', 'MB', 'GB', 'TB'];
  let n = Math.max(0, bytes), i = 0;
  while (n >= 1024 && i < satuan.length - 1) { n /= 1024; i++; }
  return `${i === 0 ? Math.round(n) : n.toLocaleString('id-ID', { maximumFractionDigits: 1 })} ${satuan[i]}`;
}
