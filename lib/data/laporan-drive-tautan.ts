// lib/data/laporan-drive-tautan.ts — tautan "Buka di Drive" (CONCEPT-drive-laporan-modul §7/§14): berkas laporan modul
// yang tercatat terkirim dan belum dipindah ke `_Dihapus`. Hanya membaca DB — status "ada atau belum" sudah dicatat
// mesin kiriman, jadi menampilkan tautan tidak pernah memanggil Google.
import { sql, queryMany } from '@/lib/data/db';
import { urlBerkasDrive, type TautanLaporan } from '@/lib/shared/laporan-drive';

export async function bacaTautanLaporan(kunci: string[]): Promise<Record<string, TautanLaporan>> {
  if (kunci.length === 0) return {};
  const rows = await queryMany<{ kunci: string; file_id: string; nama: string; terkirim: string | null }>(sql`
    SELECT kunci, file_id, nama, DATE_FORMAT(terkirim_pada, '%Y-%m-%d %H:%i') AS terkirim
      FROM drive_laporan WHERE kunci IN (${kunci}) AND file_id IS NOT NULL AND dihapus_pada IS NULL`);
  return Object.fromEntries(rows.map(r => [r.kunci, { url: urlBerkasDrive(r.file_id), nama: r.nama, terkirim: r.terkirim }]));
}
