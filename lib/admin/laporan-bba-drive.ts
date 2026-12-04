// lib/admin/laporan-bba-drive.ts — Pusat Kendali K6: laporan Buku Besar Aset di Drive (folder 07) dilihat dari Admin.
// MURNI, aman-klien. Bahannya fungsi status BBA yang SAMA dengan `BbaNav` (`bacaStatusDrive`, `kunciBerkasAktif`) —
// kartu ini hanya membaca; tindakan (tinjau, timpa, kirim sekarang) tetap di BBA karena butuh izin per lembar BBA.
// Sebelum ini berkas yang ditahan berminggu-minggu hanya terlihat oleh pemegang akses BBA.
import type { StatusBerkasDrive } from '@/lib/bba/drive-kirim';

/** Berkas ditahan lebih lama dari ini = temuan kuning di Pemeriksaan: salinan Drive-nya makin basi tiap hari. */
export const BATAS_TAHAN_BBA_HARI = 3;

export type KeadaanBbaDrive = 'aman' | 'menunggu' | 'ditahan' | 'galat';

export interface BarisBbaDrive {
  kunci: string;
  judul: string;
  keadaan: KeadaanBbaDrive;
  terkirim_pada: string | null;
  galat: string | null;
  /** Waktu suntingan Drive yang menahan (ISO UTC dari Drive), bila ditahan. */
  ditahan_sejak: string | null;
  hari_ditahan: number | null;
  oleh: string | null;
}

export interface MasukanBbaDrive { kunci: string; judul: string; status: StatusBerkasDrive; aktif: boolean }

/** Satu baris per berkas yang dijaga (aktif) ATAU yang masih menyisakan tahanan/galat. Urut: masalah dulu. */
export function ringkasLaporanBba(masukan: readonly MasukanBbaDrive[], sekarangMs: number): BarisBbaDrive[] {
  const urut: Record<KeadaanBbaDrive, number> = { ditahan: 0, galat: 1, menunggu: 2, aman: 3 };
  return masukan
    .filter((m) => m.aktif || !!m.status.luar || !!m.status.galat)
    .map((m): BarisBbaDrive => {
      const s = m.status;
      const sejak = s.luar ? (s.luar.pada ?? null) : null;
      const ms = sejak ? Date.parse(sejak) : NaN;
      const keadaan: KeadaanBbaDrive = s.luar ? 'ditahan' : s.galat ? 'galat'
        : m.aktif && s.sidik_terlihat !== s.sidik_terkirim ? 'menunggu' : 'aman';
      return {
        kunci: m.kunci, judul: m.judul, keadaan, terkirim_pada: s.terkirim_pada ?? null, galat: s.galat ?? null,
        ditahan_sejak: sejak, hari_ditahan: Number.isNaN(ms) ? null : Math.max(0, Math.floor((sekarangMs - ms) / 86_400_000)),
        oleh: s.luar?.oleh ?? null,
      };
    })
    .sort((a, b) => urut[a.keadaan] - urut[b.keadaan] || a.judul.localeCompare(b.judul));
}

/** Yang jadi temuan: ditahan ≥ batas hari (tanggal tak terbaca dihitung lama — diamnya bukan berarti baru), atau bergalat. */
export function masalahLaporanBba(baris: readonly BarisBbaDrive[]): { lama: BarisBbaDrive[]; galat: BarisBbaDrive[] } {
  return {
    lama: baris.filter((b) => b.keadaan === 'ditahan' && (b.hari_ditahan === null || b.hari_ditahan >= BATAS_TAHAN_BBA_HARI)),
    galat: baris.filter((b) => b.keadaan === 'galat'),
  };
}

export const LABEL_KEADAAN_BBA: Record<KeadaanBbaDrive, string> = {
  aman: 'TERKIRIM', menunggu: 'MENUNGGU KIRIM', ditahan: 'DITAHAN', galat: 'GAGAL',
};
