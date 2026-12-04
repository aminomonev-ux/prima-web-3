// lib/security/pembekuan-data.ts — baca/tulis jadwal "Hentikan penyimpanan sementara" (DB). Aturannya di
// `pembekuan.ts` (MURNI). Pusat Kendali Tahap 8, konsep docs/konsep/sistem/CONCEPT-pusat-kendali.md §7.1.
//
// Peralihan (mulai di batas, kembali di tenggat) tidak punya pemicu sendiri: ia dijalankan oleh pertanyaan tiap
// tab ±30 detik (`/api/auth/pemeliharaan`, tab yang hitungannya habis langsung bertanya lagi) dan oleh cron
// penjaga tiap 2 menit sebagai cadangan saat tidak ada tab terbuka. Tiap peralihan dikunci di baris jadwal
// (`FOR UPDATE`) dan berlaku sekali — pemanggil berbarengan menemukan tahapnya sudah berganti.
import { sql, withTransaction, type Penanya, type TxSql } from '@/lib/data/db';
import { KUNCI_GLOBAL, kunciPesan, kunciSampai } from '@/lib/registry/apps';
import type { AuditEventType } from '@/lib/security/auditlog';
import {
  KUNCI_JADWAL_BEKU, PESAN_ALASAN_BEKU, PESAN_LAMA_BEKU_TIDAK_SAH, alasanBekuSah, alasanTolakBekukan, alasanTolakBukaBeku,
  bacaJadwalBeku, jatuhTempo, kalimatSelesai, langkahBeku, menitLamaBeku, rencanaPulih,
  type JadwalBeku, type SakelarSebelum,
} from './pembekuan';
import { kapanDari } from './jadwal-keluar';

const F = '%Y-%m-%d %H:%i:%s';
const EVENT: AuditEventType = 'PEMELIHARAAN_BEKU';

export class PembekuanError extends Error {
  constructor(message: string, readonly status = 409) { super(message); this.name = 'PembekuanError'; }
}

export async function bacaBekuSekarang(q: Penanya = sql): Promise<{ jadwal: JadwalBeku | null; sekarang: string }> {
  const rows = await q`
    SELECT DATE_FORMAT(NOW(), ${F}) AS sekarang,
           (SELECT value FROM app_config WHERE \`key\` = ${KUNCI_JADWAL_BEKU}) AS jadwal
  ` as { sekarang: string; jadwal: string | null }[];
  return { jadwal: bacaJadwalBeku(rows[0]?.jadwal), sekarang: rows[0]?.sekarang ?? '' };
}

async function kunciBeku(tx: TxSql): Promise<{ jadwal: JadwalBeku | null; sekarang: string }> {
  await tx`INSERT IGNORE INTO app_config (\`key\`, value) VALUES (${KUNCI_JADWAL_BEKU}, '')`;
  const rows = await tx`
    SELECT value AS jadwal, DATE_FORMAT(NOW(), ${F}) AS sekarang
    FROM app_config WHERE \`key\` = ${KUNCI_JADWAL_BEKU}
    FOR UPDATE
  ` as { jadwal: string; sekarang: string }[];
  return { jadwal: bacaJadwalBeku(rows[0]?.jadwal), sekarang: rows[0]?.sekarang ?? '' };
}

const tulisJadwal = (tx: TxSql, j: JadwalBeku) =>
  tx`UPDATE app_config SET value = ${JSON.stringify(j)} WHERE \`key\` = ${KUNCI_JADWAL_BEKU}`;

/** Sakelar global yang sedang tersimpan — nilai + pesan + tenggat, tiga baris `app_config`. */
async function bacaGlobal(tx: TxSql): Promise<SakelarSebelum> {
  const kp = kunciPesan(KUNCI_GLOBAL), ks = kunciSampai(KUNCI_GLOBAL);
  const rows = await tx`
    SELECT \`key\`, value FROM app_config WHERE \`key\` IN (${[KUNCI_GLOBAL, kp, ks]}) FOR UPDATE
  ` as { key: string; value: string }[];
  const peta = new Map(rows.map((r) => [r.key, r.value ?? '']));
  return { nilai: peta.get(KUNCI_GLOBAL) || 'online', pesan: peta.get(kp) ?? '', sampai: peta.get(ks) ?? '' };
}

/** Ditulis seperti tab Sakelar menulisnya: tiga baris, di transaksi yang sama dengan jadwalnya. */
async function tulisGlobal(tx: TxSql, s: SakelarSebelum): Promise<void> {
  for (const [k, v] of [[KUNCI_GLOBAL, s.nilai], [kunciPesan(KUNCI_GLOBAL), s.pesan], [kunciSampai(KUNCI_GLOBAL), s.sampai]] as const) {
    await tx`INSERT INTO app_config (\`key\`, value) VALUES (${k}, ${v}) ON DUPLICATE KEY UPDATE value = ${v}`;
  }
}

/**
 * Menjalankan semua langkah yang jatuh tempo. Memulangkan kalimat jejak untuk tiap peralihan; pemanggil
 * mencatatnya SESUDAH commit (`catatSistem`) — jejak yang gagal ditulis tidak boleh membatalkan penghentiannya.
 */
export async function terapkanDalam(tx: TxSql): Promise<{ jadwal: JadwalBeku | null; sekarang: string; jejak: string[] }> {
  const { jadwal, sekarang } = await kunciBeku(tx);
  const jejak: string[] = [];
  let j = jadwal;
  for (let i = 0; i < 3 && j; i++) {
    const langkah = langkahBeku(j, sekarang, await bacaGlobal(tx));
    if (!langkah) break;
    if (langkah.jenis === 'MULAI') {
      await tulisGlobal(tx, { nilai: langkah.nilai, pesan: langkah.pesan, sampai: langkah.sampai });
      j = { ...j, tahap: 'BERLAKU', sebelum: langkah.sebelum };
      jejak.push(`Penyimpanan dihentikan sementara sampai ${kapanDari(j.sampai, sekarang)} (sakelar seluruh aplikasi HANYA BACA; sebelumnya ${langkah.sebelum.nilai})`);
    } else {
      if (langkah.jenis === 'AKHIRI' && langkah.pulihkan) await tulisGlobal(tx, langkah.pulihkan);
      j = { ...j, tahap: 'SELESAI', selesai_pada: sekarang, selesai_cara: langkah.cara };
      jejak.push(kalimatSelesai(j));
    }
  }
  if (j && j !== jadwal) await tulisJadwal(tx, j);
  return { jadwal: j, sekarang, jejak };
}

/** Peralihan otomatis tidak punya pelaku orang: tercatat atas nama SISTEM, tanpa IP. Gagal = diam (aturan audit). */
async function catatSistem(jejak: readonly string[]): Promise<void> {
  for (const detail of jejak) {
    try {
      await sql`INSERT INTO audit_log (username, event_type, detail) VALUES ('SISTEM', ${EVENT}, ${detail})`;
    } catch (e) {
      console.error('[pembekuan] jejak audit gagal ditulis', e);
    }
  }
}

let terakhirPeriksa = 0;
const JEDA_PERIKSA_MS = 3_000;

/**
 * Pintu otomatis. Pemeriksaan murah (satu SELECT) dulu; transaksi hanya kalau ada langkah jatuh tempo.
 * `paksa` melewati jeda 3 detik per proses — dipakai cron & tombol panel.
 */
export async function terapkanPembekuan(paksa = false): Promise<{ jadwal: JadwalBeku | null; sekarang: string }> {
  const kini = Date.now();
  const dibaca = await bacaBekuSekarang();
  if (!paksa && kini - terakhirPeriksa < JEDA_PERIKSA_MS) return dibaca;
  terakhirPeriksa = kini;
  if (!jatuhTempo(dibaca.jadwal, dibaca.sekarang)) return dibaca;
  const hasil = await withTransaction(({ tx }) => terapkanDalam(tx));
  await catatSistem(hasil.jejak);
  return { jadwal: hasil.jadwal, sekarang: hasil.sekarang };
}

export interface OpsiBekukan { pesan: string; alasan: string; menit: number; lamaJam: number; oleh: string }

export async function bekukanDalam(tx: TxSql, o: OpsiBekukan): Promise<JadwalBeku> {
  // Langkah yang jatuh tempo diselesaikan dulu supaya penolakan menilai keadaan yang sebenarnya.
  const { jadwal: lama, sekarang } = await terapkanDalam(tx);
  const tolak = alasanTolakBekukan(lama, sekarang);
  if (tolak) throw new PembekuanError(tolak);
  if (!alasanBekuSah(o.alasan)) throw new PembekuanError(PESAN_ALASAN_BEKU, 400);
  const lamaMenit = menitLamaBeku(o.lamaJam);
  if (lamaMenit === null) throw new PembekuanError(PESAN_LAMA_BEKU_TIDAK_SAH, 400);
  const [w] = await tx`
    SELECT DATE_FORMAT(CAST(${sekarang} AS DATETIME) + INTERVAL ${o.menit} MINUTE, ${F}) AS batas,
           DATE_FORMAT(CAST(${sekarang} AS DATETIME) + INTERVAL ${o.menit + lamaMenit} MINUTE, ${F}) AS sampai
  ` as { batas: string; sampai: string }[];
  const baru: JadwalBeku = {
    pesan: o.pesan.trim(), alasan: o.alasan.trim(), dikirim: sekarang, batas: w.batas, sampai: w.sampai, oleh: o.oleh,
    tahap: 'MENUNGGU', sebelum: null, selesai_pada: '', selesai_cara: '', dibuka_oleh: '', dibuka_alasan: '',
  };
  await tulisJadwal(tx, baru);
  return baru;
}

/** Membuka lebih awal (keputusan #4): satu SA + alasan. MENUNGGU = dibatalkan; BERLAKU = sakelar dipulihkan. */
export async function bukaBekuDalam(tx: TxSql, o: { oleh: string; alasan: string }): Promise<JadwalBeku> {
  const { jadwal, sekarang } = await terapkanDalam(tx);
  const tolak = alasanTolakBukaBeku(jadwal, o.alasan);
  if (tolak || !jadwal) throw new PembekuanError(tolak ?? 'Tidak ada penghentian penyimpanan yang berjalan.', tolak === PESAN_ALASAN_BEKU ? 400 : 409);
  let cara: JadwalBeku['selesai_cara'] = 'DIBATALKAN';
  if (jadwal.tahap === 'BERLAKU') {
    const r = rencanaPulih(jadwal, await bacaGlobal(tx), 'DIBUKA');
    if (r.pulihkan) await tulisGlobal(tx, r.pulihkan);
    cara = r.cara;
  }
  const baru: JadwalBeku = {
    ...jadwal, tahap: 'SELESAI', selesai_pada: sekarang, selesai_cara: cara, dibuka_oleh: o.oleh, dibuka_alasan: o.alasan.trim(),
  };
  await tulisJadwal(tx, baru);
  return baru;
}

/** Kedua tindakan panel; jejak peralihan otomatis yang ikut terselesaikan di dalamnya dicatat SISTEM. */
export async function bekukanPenyimpanan(o: OpsiBekukan): Promise<JadwalBeku> {
  const { hasil, jejak } = await withTransaction(async ({ tx }) => {
    const sebelum = await terapkanDalam(tx);
    return { hasil: await bekukanDalam(tx, o), jejak: sebelum.jejak };
  });
  await catatSistem(jejak);
  return hasil;
}

export async function bukaPembekuan(o: { oleh: string; alasan: string }): Promise<JadwalBeku> {
  const { hasil, jejak } = await withTransaction(async ({ tx }) => {
    const sebelum = await terapkanDalam(tx);
    return { hasil: await bukaBekuDalam(tx, o), jejak: sebelum.jejak };
  });
  await catatSistem(jejak);
  return hasil;
}
