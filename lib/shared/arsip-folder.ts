// lib/shared/arsip-folder.ts — arsip lampiran satu folder per catatan di Drive terpusat (CONCEPT-bba-penawaran-master §5). MURNI.
//
// Penyedia per modul (lib/data/arsip-folder-*.ts) memulangkan KLAIM: berkas → jalur folder catatannya. Aturan di sini
// memutuskan siapa pemilik berkas (klaim pertama — urutan penyedia = urutan prioritas) dan siapa yang cukup mendapat pintasan.
import type { DriveTujuan } from '@/lib/services/drive-tujuan';

/** Satu folder di jalur: `kunci` = identitas catatan (bukan nama — nama boleh berubah, folder tidak kembar). */
export type Segmen = { kunci: string; nama: string };
/** Klaim satu catatan atas satu berkas. `jalur` dari folder tujuan (mis. "04 Buku Besar Aset") ke folder catatannya. */
export type Klaim = { tujuan: DriveTujuan; file_id: string; nama: string; jalur: Segmen[] };

/** Langkah Drive (tulis) per putaran — berkas lama ikut bertahap, putaran berikutnya melanjutkan. */
export const BATAS_LANGKAH_ARSIP = 200;
/** …dan waktu: `cron.ps1` kantor memutus panggilan sesudah 120 detik — putaran berhenti lebih dulu, sisanya putaran berikutnya. */
export const BATAS_WAKTU_ARSIP_MS = 90_000;
const MAKS_NAMA = 120;

/** Nama folder aman di Drive & ketika diunduh ke Windows: `/ \ : * ? " < > |` → `-`, spasi dirapikan, dipotong. */
export function namaFolderAman(t: string | null | undefined, cadangan = 'tanpa nama'): string {
  const x = String(t ?? '').replace(/[\\/:*?"<>|]+/g, '-').replace(/[\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim();
  const p = x.length > MAKS_NAMA ? x.slice(0, MAKS_NAMA).trim() : x;
  return p || cadangan;
}

/**
 * Nama kembar dalam satu kelompok (mis. dua surat bertanggal & bernomor sama di satu rekanan) → akhiran " (2)", " (3)" urut
 * id — kuncinya id catatan, jadi akhiran stabil antar putaran (catatan lebih baru tidak merebut nama yang lama).
 */
export function namaUnik<T extends { id: number; kelompok: string; nama: string }>(daftar: readonly T[]): Map<number, string> {
  const per = new Map<string, T[]>();
  for (const x of daftar) {
    const k = `${x.kelompok}\u0000${x.nama.toLocaleLowerCase('id-ID')}`;
    per.set(k, [...(per.get(k) ?? []), x]);
  }
  const hasil = new Map<number, string>();
  for (const xs of per.values()) [...xs].sort((a, b) => a.id - b.id).forEach((x, i) => hasil.set(x.id, i ? `${x.nama} (${i + 1})` : x.nama));
  return hasil;
}

const kunciJalur = (k: Klaim) => k.jalur.map(s => s.kunci).join('/');
/** Folder catatan klaim = segmen terakhir jalurnya. */
export const folderKlaim = (k: Klaim): Segmen => k.jalur[k.jalur.length - 1];

/**
 * Pemilik tiap berkas = klaim PERTAMA (penyedia urut prioritas: surat penawaran sebelum referensi rencana yang menyalinnya).
 * Klaim lain ke folder BERBEDA = pintasan; klaim kembar ke folder yang sama dibuang.
 */
export function pemilikDanPintasan(klaim: readonly Klaim[]): Map<string, { pemilik: Klaim; pintasan: Klaim[] }> {
  const m = new Map<string, { pemilik: Klaim; pintasan: Klaim[] }>();
  for (const k of klaim) {
    if (!k.file_id || !k.jalur.length) continue;
    const ada = m.get(k.file_id);
    if (!ada) { m.set(k.file_id, { pemilik: k, pintasan: [] }); continue; }
    const j = kunciJalur(k);
    if (j !== kunciJalur(ada.pemilik) && !ada.pintasan.some(x => kunciJalur(x) === j)) ada.pintasan.push(k);
  }
  return m;
}

/** Status arsip satu berkas dari DB saja (tanpa Google): rapi = sudah di folder catatan pemiliknya. */
export type KeadaanArsip = 'rapi' | 'menunggu' | 'galat';
export function keadaanArsip(pemilik: Klaim, arsip: { folder_kunci: string | null; rapikan_galat: string | null } | undefined): KeadaanArsip {
  if (arsip?.rapikan_galat) return 'galat';
  return arsip?.folder_kunci === folderKlaim(pemilik).kunci ? 'rapi' : 'menunggu';
}
