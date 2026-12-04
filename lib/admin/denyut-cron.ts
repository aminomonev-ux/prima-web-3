// lib/admin/denyut-cron.ts — tanda hidup tugas terjadwal (Pusat Kendali K1) + pengaturan Pusat Kendali (§5.2).
// Konsep: docs/konsep/sistem/CONCEPT-pusat-kendali.md §2.1 K1, §4.1, §5.2.
//
// Satu kunci `app_config` per tugas (`cron_denyut:<endpoint>`), nol migrasi. Ditulis SESUDAH pekerjaan selesai,
// di luar transaksi mana pun (§12: kebuntuan folder 08), dan galatnya ditelan — denyut yang gagal ditulis tidak
// boleh membuat tugasnya sendiri gagal.
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { sql, bulkInsert, withTransaction } from '@/lib/data/db';
import { waktuSekarangWIB } from '@/lib/shared/waktu-wib';
import {
  JADWAL_CRON, JAM_KERJA_BAWAAN, keadaanCron, ringkasHasilCron, teksJadwal,
  type Denyut, type EndpointCron, type JadwalCron, type JamKerja, type Keadaan,
} from '@/lib/admin/jadwal-cron';
import { PenjagaAturSchema, PENJAGA_BAWAAN } from '@/lib/admin/penjaga-aturan';
import { KUNCI_JEDA_CRON, bacaJedaCron, jedaBerlaku, sedangDijeda, type JedaCron } from '@/lib/admin/jeda-cron';
import { tambahMenit } from '@/lib/security/jadwal-keluar';

export const AWALAN_DENYUT = 'cron_denyut:';
export const AWALAN_DIKENAL = 'cron_dikenal:';
export const KUNCI_ATUR = 'pusat_kendali_atur';

function bacaJson<T>(v: unknown): T | null {
  if (v == null || v === '') return null;
  try { return JSON.parse(String(v)) as T; } catch { return null; }
}

async function tulisDenyut(endpoint: EndpointCron, d: Omit<Denyut, 'terakhirOk'>): Promise<void> {
  try {
    const lama = await sql`SELECT value FROM app_config WHERE \`key\` = ${AWALAN_DENYUT + endpoint} LIMIT 1` as { value: unknown }[];
    const sebelum = bacaJson<Denyut>(lama[0]?.value);
    const isi: Denyut = { ...d, terakhirOk: d.ok ? d.selesai : sebelum?.terakhirOk ?? null };
    await sql`INSERT INTO app_config (\`key\`, value) VALUES (${AWALAN_DENYUT + endpoint}, ${JSON.stringify(isi)})
              ON DUPLICATE KEY UPDATE value = VALUES(value)`;
  } catch (e) {
    console.error('[denyut cron]', endpoint, e);
  }
}

/**
 * Bungkus badan route cron SESUDAH `verifyCronSecret` — permintaan tanpa rahasia tidak menulis apa pun.
 * Hasil dibaca dari balasan route itu sendiri (kode HTTP + JSON), jadi delapan route tidak perlu menulis
 * ringkasan khusus. Galat yang lolos dari route tetap tercatat lalu dilempar lagi.
 */
export async function denganDenyut(endpoint: EndpointCron, kerja: () => Promise<NextResponse>): Promise<NextResponse> {
  const mulai = waktuSekarangWIB();
  // Tahap 9 — jeda: pekerjaan dilewati, denyut tetap ditulis (bertanda dijeda). Gagal membaca jeda = tugas jalan biasa:
  // jeda yang tak terbaca tidak boleh menghentikan cadangan & retensi.
  let jeda = null;
  try {
    const r = await sql`SELECT value FROM app_config WHERE \`key\` = ${KUNCI_JEDA_CRON} LIMIT 1` as { value: unknown }[];
    jeda = bacaJedaCron(r[0]?.value);
  } catch { jeda = null; }
  if (sedangDijeda(jeda, endpoint, mulai)) {
    await tulisDenyut(endpoint, { mulai, selesai: waktuSekarangWIB(), ok: true, kode: 200, ringkas: `dijeda sampai ${jeda!.sampai.slice(0, 16)}`, dijeda: true });
    return NextResponse.json({ ok: true, status: 'dijeda', sampai: jeda!.sampai });
  }
  let res: NextResponse | null = null;
  let galat: unknown = null;
  try {
    res = await kerja();
    return res;
  } catch (e) {
    galat = e;
    throw e;
  } finally {
    let ringkas = '';
    if (res) { try { ringkas = ringkasHasilCron(await res.clone().json()); } catch { ringkas = ''; } }
    else ringkas = galat instanceof Error ? galat.message.slice(0, 200) : 'galat tak dikenal';
    const kode = res?.status ?? 500;
    await tulisDenyut(endpoint, { mulai, selesai: waktuSekarangWIB(), ok: !!res && kode < 400, kode, ringkas });
  }
}

// ─── Pengaturan Pusat Kendali (§5.2) ─────────────────────────────────────────

const JamSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Jam ditulis JJ:MM, mis. 07:00');

export const JamKerjaSchema = z.object({
  hari: z.array(z.number().int().min(1).max(7)).min(1, 'Pilih minimal satu hari kerja').max(7)
    .transform((h) => [...new Set(h)].sort((a, b) => a - b)),
  mulai: JamSchema,
  selesai: JamSchema,
}).refine((j) => j.mulai < j.selesai, { message: 'Jam selesai harus sesudah jam mulai', path: ['selesai'] });

// `penjaga` ber-`.default`: isian lama (Tahap 3, jam kerja saja) tetap terbaca. Tiap bagian disimpan lewat
// `ubahAturPusatKendali` dengan isi LAMA bagian lain — menyimpan jam kerja tidak boleh membuang ambang Penjaga.
export const AturPusatKendaliSchema = z.object({
  jamKerja: JamKerjaSchema,
  penjaga: PenjagaAturSchema.default(PENJAGA_BAWAAN),
});
export type AturPusatKendali = z.infer<typeof AturPusatKendaliSchema>;

export const ATUR_BAWAAN: AturPusatKendali = { jamKerja: JAM_KERJA_BAWAAN, penjaga: PENJAGA_BAWAAN };

/** Isian rusak / belum ada = bawaan, bukan galat: panel kesehatan tidak boleh mati karena satu kunci. */
export async function bacaAturPusatKendali(): Promise<AturPusatKendali> {
  try {
    const r = await sql`SELECT value FROM app_config WHERE \`key\` = ${KUNCI_ATUR} LIMIT 1` as { value: unknown }[];
    const p = AturPusatKendaliSchema.safeParse(bacaJson(r[0]?.value));
    return p.success ? p.data : ATUR_BAWAAN;
  } catch { return ATUR_BAWAAN; }
}

/**
 * Ubah satu bagian pengaturan di bawah kunci baris (L69-a: INSERT IGNORE dulu, baru FOR UPDATE). Jam kerja (tab Tugas
 * terjadwal) dan ambang Penjaga (tab Insiden) berbagi satu kunci JSON: baca-lalu-tulis tanpa kunci membuat dua SA yang
 * menyimpan bersamaan saling menghapus bagian lain.
 */
export async function ubahAturPusatKendali(ubah: (lama: AturPusatKendali) => AturPusatKendali): Promise<{ lama: AturPusatKendali; baru: AturPusatKendali }> {
  return withTransaction(async ({ tx }) => {
    await tx`INSERT IGNORE INTO app_config (\`key\`, value) VALUES (${KUNCI_ATUR}, ${JSON.stringify(ATUR_BAWAAN)})`;
    const r = await tx`SELECT value FROM app_config WHERE \`key\` = ${KUNCI_ATUR} FOR UPDATE` as { value: unknown }[];
    const p = AturPusatKendaliSchema.safeParse(bacaJson(r[0]?.value));
    const lama = p.success ? p.data : ATUR_BAWAAN;
    const baru = AturPusatKendaliSchema.parse(ubah(lama));
    await tx`UPDATE app_config SET value = ${JSON.stringify(baru)} WHERE \`key\` = ${KUNCI_ATUR}`;
    return { lama, baru };
  });
}

// ─── Jeda tugas terjadwal (Tahap 9, §7.1) ────────────────────────────────────

/** Baris `cron_jeda` dikunci dulu (dibuat kosong bila belum ada — L69-a). Memulangkan jeda lama untuk jejak audit. */
async function ubahJeda(ubah: (lama: JedaCron | null, sekarang: string) => JedaCron | null): Promise<{ lama: JedaCron | null; baru: JedaCron | null }> {
  return withTransaction(async ({ tx }) => {
    await tx`INSERT IGNORE INTO app_config (\`key\`, value) VALUES (${KUNCI_JEDA_CRON}, '')`;
    const r = await tx`SELECT value FROM app_config WHERE \`key\` = ${KUNCI_JEDA_CRON} FOR UPDATE` as { value: unknown }[];
    const sekarang = waktuSekarangWIB();
    const lama = jedaBerlaku(bacaJedaCron(r[0]?.value), sekarang);
    const baru = ubah(lama, sekarang);
    await tx`UPDATE app_config SET value = ${baru ? JSON.stringify(baru) : ''} WHERE \`key\` = ${KUNCI_JEDA_CRON}`;
    return { lama, baru };
  });
}

/** Menimpa jeda yang sedang berlaku (daftar & tenggat baru) — satu jeda sekaligus, sama seperti satu daftar tugas. */
export const jedaTugas = (o: { tugas: EndpointCron[]; menit: number; alasan: string; oleh: string }) =>
  ubahJeda((_lama, sekarang) => ({ tugas: [...new Set(o.tugas)], sampai: tambahMenit(sekarang, o.menit), oleh: o.oleh, alasan: o.alasan.trim(), pada: sekarang }));

export const lanjutkanTugas = () => ubahJeda(() => null);

export async function bacaJedaSekarang(): Promise<JedaCron | null> {
  try {
    const r = await sql`SELECT value FROM app_config WHERE \`key\` = ${KUNCI_JEDA_CRON} LIMIT 1` as { value: unknown }[];
    return jedaBerlaku(bacaJedaCron(r[0]?.value), waktuSekarangWIB());
  } catch { return null; }
}

// ─── Membaca untuk layar ─────────────────────────────────────────────────────

export interface BarisTugas {
  endpoint: EndpointCron;
  label: string;
  jadwal: string;
  denyut: Denyut | null;
  dikenal: string | null;
  keadaan: Keadaan;
  kalimat: string;
}

/**
 * Status semua tugas. "Dikenal sejak" ditanam sekali per tugas (INSERT IGNORE) saat pertama dibaca —
 * itu patokan "belum pernah jalan sejak dipasang" untuk tugas yang lupa didaftarkan di Task Scheduler.
 */
export async function bacaStatusTugas(jamKerja?: JamKerja): Promise<BarisTugas[]> {
  const sekarang = waktuSekarangWIB();
  const jk = jamKerja ?? (await bacaAturPusatKendali()).jamKerja;
  const kunci = [...JADWAL_CRON.flatMap((j) => [AWALAN_DENYUT + j.endpoint, AWALAN_DIKENAL + j.endpoint]), KUNCI_JEDA_CRON];
  let peta = new Map<string, unknown>();
  try {
    await bulkInsert('app_config', ['key', 'value'], JADWAL_CRON.map((j) => [AWALAN_DIKENAL + j.endpoint, sekarang]), undefined, { abaikanKembar: true });
  } catch (e) { console.error('[denyut cron] dikenal', e); }
  try {
    const rows = await sql`SELECT \`key\`, value FROM app_config WHERE \`key\` IN (${kunci})` as { key: string; value: unknown }[];
    peta = new Map(rows.map((r) => [r.key, r.value]));
  } catch { peta = new Map(); }
  const jeda = jedaBerlaku(bacaJedaCron(peta.get(KUNCI_JEDA_CRON)), sekarang);
  return (JADWAL_CRON as readonly (JadwalCron & { endpoint: EndpointCron })[]).map((j) => {
    const denyut = bacaJson<Denyut>(peta.get(AWALAN_DENYUT + j.endpoint));
    const dikenalMentah = peta.get(AWALAN_DIKENAL + j.endpoint);
    const dikenal = dikenalMentah ? String(dikenalMentah) : null;
    const k = keadaanCron(j, denyut, dikenal, sekarang, jk, jeda && sedangDijeda(jeda, j.endpoint, sekarang) ? jeda : null);
    return {
      endpoint: j.endpoint, label: j.label, jadwal: teksJadwal(j),
      denyut, dikenal, keadaan: k.keadaan, kalimat: k.kalimat,
    };
  });
}
