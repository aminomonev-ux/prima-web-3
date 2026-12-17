// lib/renaksi/notif-dampak.ts — penentu dampak & penerima notifikasi Renaksi (butir 24). PURE.
// Pengiriman notifikasi tetap di luar transaksi (try/catch) oleh pemanggil.

import { buildNotifRecipients } from '@/lib/services/notifications';
import { BIDANG_ROLES } from '@/lib/constants';

const PERAN_DIKENAL = new Set<string>(['SUPER_ADMIN', 'ADMIN', 'ADMIN_KASUBAG', 'ADMIN_KABAG', ...BIDANG_ROLES]);

export type ModulTerdampak = 'E-Anggaran' | 'PK' | 'IKI' | 'LKJIP';

export interface DampakRenaksi {
  tahun: number | string;
  jenis: 'ganti-nama' | 'hapus' | 'simpan';
  namaLama?: string;
  namaBaru?: string;
  /** Modul yang masih memakai baris/nama itu (dari pemakaiNamaRenaksi / pemakaiIdRenaksi). */
  dipakai: ModulTerdampak[];
}

export interface RingkasanNotif {
  tipe: 'RENAKSI_BERUBAH';
  tahun: number | string;
  jenis: 'ganti-nama' | 'hapus';
  modul: ModulTerdampak[];
  pesan: string;
}

const daftarModul = (m: readonly ModulTerdampak[]) =>
  [...new Set(m)].join(', ');

/** null = tidak ada dampak / simpan biasa → tidak kirim notifikasi. */
export function ringkasDampakRenaksi(d: DampakRenaksi): RingkasanNotif | null {
  if (d.jenis === 'simpan') return null;
  const modul = [...new Set(d.dipakai)];
  if (!modul.length) return null;
  if (d.jenis === 'ganti-nama') {
    const lama = (d.namaLama ?? '').trim();
    const baru = (d.namaBaru ?? '').trim();
    if (lama && baru && lama === baru) return null;
    return {
      tipe: 'RENAKSI_BERUBAH', tahun: d.tahun, jenis: 'ganti-nama', modul,
      pesan: `Rencana Aksi ${d.tahun} berubah: ${lama || '(tanpa nama)'} → ${baru || '(tanpa nama)'}. Masih dipakai di ${daftarModul(modul)}. Buka modulnya untuk memperbarui.`,
    };
  }
  return {
    tipe: 'RENAKSI_BERUBAH', tahun: d.tahun, jenis: 'hapus', modul,
    pesan: `Rencana Aksi ${d.tahun} berubah: ada baris yang dihapus. Masih dipakai di ${daftarModul(modul)}. Buka modulnya untuk memperbarui.`,
  };
}

/** Kunci dedup ringkasan harian: satu notifikasi per penerima per tahun per hari. */
export function kunciDedupNotif(tahun: number | string, tanggal: string): string {
  return `RENAKSI_BERUBAH|${tahun}|${tanggal}`;
}

/**
 * Penerima = pemegang akses modul terdampak (lewat daftar peran yang sudah ada di notifikasi).
 * Pembuat perubahan tidak menerima kecuali juga pemegang modul lain — satu notifikasi.
 * Peran tak dikenal / tidak menghasilkan antrean = dilewati (tidak kirim ke semua orang).
 */
export function penerimaNotifRenaksi(
  pengguna: readonly { role: string; username: string }[],
  pembuat: string,
): { recipient: string; role: string }[] {
  const seen = new Set<string>();
  const out: { recipient: string; role: string }[] = [];
  for (const u of pengguna) {
    if (!PERAN_DIKENAL.has(u.role)) continue;
    const targets = buildNotifRecipients(u.role, u.username);
    if (!targets.length) continue;
    if (u.username === pembuat) continue;
    for (const recipient of targets) {
      const k = `${recipient}|${u.role}`;
      if (seen.has(k)) continue;
      seen.add(k);
      out.push({ recipient, role: u.role });
    }
  }
  return out;
}
