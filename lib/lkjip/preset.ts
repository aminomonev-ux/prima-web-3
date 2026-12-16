// lib/lkjip/preset.ts — preset pengguna LKJIP (templat tabel & preset filter) di server.
// Semua pemegang akses LKJIP bisa memakai; yang menghapus hanya pemilik atau ADMIN/SUPER_ADMIN.

import { sql, queryMany, queryOne } from '@/lib/data/db';
import { toDatetimeStr } from '@/lib/shared/waktu-wib';

export type JenisPreset = 'templat' | 'filter';

export class PresetNamaKembarError extends Error {
  constructor() { super('Nama preset itu sudah dipakai akun Anda untuk jenis ini.'); this.name = 'PresetNamaKembarError'; }
}
export class PresetTidakAdaError extends Error {
  constructor() { super('Preset tidak ditemukan.'); this.name = 'PresetTidakAdaError'; }
}
export class PresetAksesError extends Error {
  constructor() { super('Preset ini milik akun lain — hanya pemilik atau Admin yang bisa menghapus.'); this.name = 'PresetAksesError'; }
}

export interface PresetPengguna {
  id: number;
  jenis: JenisPreset;
  nama: string;
  sumber: string;
  data: Record<string, unknown>;
  dibuat_oleh: number | null;
  milik_saya: boolean;
  created_at: string;
}

function bacaData(v: unknown): Record<string, unknown> {
  if (v && typeof v === 'object' && !Array.isArray(v)) return v as Record<string, unknown>;
  try {
    const o = JSON.parse(String(v));
    return o && typeof o === 'object' && !Array.isArray(o) ? o as Record<string, unknown> : {};
  } catch { return {}; }
}

export async function daftarPreset(jenis: JenisPreset, userId: number, sumber?: string): Promise<PresetPengguna[]> {
  const filterSumber = sumber ? sql` AND sumber = ${sumber}` : sql``;
  const rows = await queryMany<Record<string, unknown>>(sql`
    SELECT id, jenis, nama, sumber, data, dibuat_oleh, created_at
    FROM lkjip_preset WHERE jenis = ${jenis}${filterSumber}
    ORDER BY created_at DESC, id DESC LIMIT 100
  `);
  return rows.map(r => ({
    id: Number(r.id), jenis: String(r.jenis) as JenisPreset, nama: String(r.nama ?? ''), sumber: String(r.sumber ?? ''),
    data: bacaData(r.data), dibuat_oleh: r.dibuat_oleh == null ? null : Number(r.dibuat_oleh),
    milik_saya: Number(r.dibuat_oleh) === userId, created_at: toDatetimeStr(r.created_at),
  }));
}

export async function simpanPreset(
  jenis: JenisPreset, nama: string, sumber: string, data: Record<string, unknown>, userId: number,
): Promise<PresetPengguna> {
  const ada = await queryOne<{ id: number }>(sql`
    SELECT id FROM lkjip_preset WHERE jenis = ${jenis} AND dibuat_oleh = ${userId} AND nama = ${nama} LIMIT 1
  `);
  if (ada) throw new PresetNamaKembarError();
  const res = await sql`
    INSERT INTO lkjip_preset (jenis, nama, sumber, data, dibuat_oleh)
    VALUES (${jenis}, ${nama}, ${sumber}, ${JSON.stringify(data)}, ${userId})
  ` as unknown as Array<{ insertId: number }>;
  const id = Number(res[0]?.insertId ?? 0);
  const row = await queryOne<Record<string, unknown>>(sql`
    SELECT id, jenis, nama, sumber, data, dibuat_oleh, created_at FROM lkjip_preset WHERE id = ${id} LIMIT 1
  `);
  return {
    id, jenis, nama, sumber, data: bacaData(row?.data), dibuat_oleh: userId, milik_saya: true,
    created_at: toDatetimeStr(row?.created_at),
  };
}

export async function hapusPreset(id: number, userId: number, role: string): Promise<void> {
  const row = await queryOne<{ dibuat_oleh: number | null }>(sql`SELECT dibuat_oleh FROM lkjip_preset WHERE id = ${id} LIMIT 1`);
  if (!row) throw new PresetTidakAdaError();
  const boleh = Number(row.dibuat_oleh) === userId || role === 'SUPER_ADMIN' || role === 'ADMIN';
  if (!boleh) throw new PresetAksesError();
  await sql`DELETE FROM lkjip_preset WHERE id = ${id}`;
}
