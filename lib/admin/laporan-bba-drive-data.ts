// lib/admin/laporan-bba-drive-data.ts — bahan kartu K6 dari fungsi status BBA yang sama dengan `BbaNav` (baca saja,
// tanpa memanggil Google). Aturannya di `laporan-bba-drive.ts`.
import { bacaStatusDrive, kunciBerkasAktif } from '@/lib/data/bba-laporan';
import { judulBerkas } from '@/lib/bba/laporan-excel';
import { tujuanTerkonfigurasi } from '@/lib/services/drive-tujuan';
import { ringkasLaporanBba, type BarisBbaDrive } from './laporan-bba-drive';

export interface StatusLaporanBba { diatur: boolean; terakhir: { pada: string; ok: boolean; pesan: string } | null; baris: BarisBbaDrive[] }

/** `null` = tidak terbaca (tabel BBA belum ada / galat DB) — kartu & Pemeriksaan diam, bukan menuduh. */
export async function bacaLaporanBba(): Promise<StatusLaporanBba | null> {
  try {
    const [st, aktif, diatur] = await Promise.all([bacaStatusDrive(), kunciBerkasAktif(), tujuanTerkonfigurasi('bba_laporan')]);
    const kunci = new Set([...Object.keys(st.berkas), ...aktif]);
    const baris = ringkasLaporanBba([...kunci].map((k) => ({ kunci: k, judul: judulBerkas(k), status: st.berkas[k] ?? {}, aktif: aktif.has(k) })), Date.now());
    return { diatur, terakhir: st.terakhir ?? null, baris };
  } catch (e) {
    console.error('[laporan BBA Drive]', e);
    return null;
  }
}
