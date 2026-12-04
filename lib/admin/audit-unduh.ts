// lib/admin/audit-unduh.ts — Pusat Kendali J1 (unduh Excel jejak audit) & J2 (detail panjang). MURNI, aman-klien.
// Dokumen disusun lewat `DokTabel` (gaya unduhan seragam). Isinya = SEMUA baris yang cocok saringan layar, dibaca
// server sekaligus (bukan halaman 50 baris yang sedang tampil), dibatasi `BATAS_UNDUH_AUDIT` — dan bila terpotong,
// dokumennya sendiri yang menyebutnya: berkas ini dilampirkan ke pemeriksa, kekurangan yang diam = laporan keliru.
import type { DokTabel } from '@/lib/shared/tabel-dokumen';
import { MODUL_AUDIT } from '@/lib/security/jenis-audit';
import { toDatetimeStr } from '@/lib/shared/waktu-wib';

export const BATAS_UNDUH_AUDIT = 5000;
/** J2 — detail lebih panjang dari ini (atau berbaris) dipotong dua baris + "selengkapnya". */
export const BATAS_DETAIL_RINGKAS = 160;

export interface SaringAudit { event?: string; modul?: string; username?: string; q?: string; from?: string; to?: string }
export interface BarisAuditUnduh {
  id: number; created_at: unknown; event_type: string; username: string | null; ip_address: string | null; detail: string | null;
}

export const perluDipotong = (detail: string | null | undefined) =>
  !!detail && (detail.length > BATAS_DETAIL_RINGKAS || detail.includes('\n'));

/** "Modul Sistem · jenis CONFIG_UPDATE · 2026-12-01 s.d. 2026-12-04" — dipakai kop berkas DAN jejak unduhannya. */
export function kalimatSaringan(s: SaringAudit): string {
  const bagian: string[] = [];
  if (s.modul) bagian.push(`modul ${MODUL_AUDIT.find((m) => m.kunci === s.modul)?.label ?? s.modul}`);
  if (s.event) bagian.push(`jenis ${s.event}`);
  if (s.username) bagian.push(`akun memuat "${s.username}"`);
  if (s.q) bagian.push(`detail memuat "${s.q}"`);
  if (s.from || s.to) bagian.push(`${s.from || 'awal'} s.d. ${s.to || 'kini'}`);
  return bagian.length ? bagian.join(' · ') : 'tanpa saringan';
}

export function susunDokAudit(baris: readonly BarisAuditUnduh[], saring: SaringAudit, total: number, stempel: string): DokTabel {
  const terpotong = total > baris.length;
  return {
    kop: {
      judul: 'JEJAK AUDIT PRIMA', subjudul: 'ADMIN PANEL', periode: `PER ${stempel}`,
      keterangan: `Saringan: ${kalimatSaringan(saring)}`, modul: 'ADMIN PANEL',
    },
    kolom: [
      { judul: 'No', jenis: 'nomor', lebar: 7 },
      { judul: 'Waktu', jenis: 'kode', lebar: 20 },
      { judul: 'Peristiwa', jenis: 'kode', lebar: 30 },
      { judul: 'Akun', lebar: 18 },
      { judul: 'IP', jenis: 'kode', lebar: 16 },
      { judul: 'Keterangan', jenis: 'uraian', lebar: 80 },
    ],
    baris: baris.map((r, i) => ({
      sel: [i + 1, toDatetimeStr(r.created_at), r.event_type, r.username ?? '', r.ip_address ?? '', r.detail ?? ''],
    })),
    catatan: [
      terpotong
        ? `Berkas ini memuat ${baris.length.toLocaleString('id-ID')} entri terbaru dari ${total.toLocaleString('id-ID')} yang cocok. Persempit saringan tanggal untuk sisanya.`
        : `Memuat seluruh ${total.toLocaleString('id-ID')} entri yang cocok saringan.`,
      'Waktu = jam server (WIB). IP dikosongkan sesudah 12 bulan sesuai aturan retensi.',
    ],
    mendatar: true,
  };
}
