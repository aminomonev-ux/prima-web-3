// lib/admin/penjaga-data.ts — Penjaga fase 1: membaca audit dari titik terakhir, mencatat dugaan, membunyikan lonceng.
// SERVER. Konsep: docs/konsep/sistem/CONCEPT-pusat-kendali.md §6. Aturannya MURNI di `penjaga-aturan.ts`.
import { sql, sqlInt, queryMany, execWrite, withTransaction, type TxSql } from '@/lib/data/db';
import { acquireBludLock } from '@/lib/data/locks';
import { addNotif, NOTIF_SUPER_ADMIN } from '@/lib/services/notifications';
import { toDatetimeStr, waktuSekarangWIB } from '@/lib/shared/waktu-wib';
import { bacaAturPusatKendali } from '@/lib/admin/denyut-cron';
import { klaimLonceng } from '@/lib/admin/kesehatan-sistem';
import { WEWENANG_KHUSUS } from '@/lib/akses/wewenang-khusus';
import { JENIS_PANTAU, jenisGolongan } from '@/lib/security/pantau-audit';
import {
  ATURAN_PENJAGA, KODE_BISA_DIATUR, STATUS_TERBUKA, alasanTolakUbah, barisSakelar, detikWib, kalimatInsiden,
  isiLonggar, lahirSuperAdmin, masihTenang, nilaiPantau, perluLonceng, tingkatDugaan, tingkatLebih, tingkatMaks, wibDariDetik,
  type BarisPantau, type Dugaan, type InsidenRingkas, type KodeAturan, type PenjagaAtur, type StatusInsiden, type Tingkat,
} from '@/lib/admin/penjaga-aturan';

export const KUNCI_TITIK = 'penjaga_titik';
/** Batas baris baru per putaran: sisanya dibaca putaran berikutnya (2 menit kemudian), titik tidak melompat. */
export const BATAS_BARIS = 2000;
const BATAS_KONTEKS = 5000;
/** Putaran pertama (titik belum ada) mulai dari audit sehari terakhir, bukan seluruh riwayat. */
const MULAI_PERTAMA_JAM = 24;

export interface HasilPenjaga {
  dibaca: number;
  dugaan: number;
  baru: number;
  diperbarui: number;
  ditenangkan: number;
  lonceng: number;
  titik: number;
  sisa: boolean;
}

function keBaris(r: Record<string, unknown>): BarisPantau {
  return {
    id: Number(r.id), user_id: r.user_id == null ? null : Number(r.user_id),
    username: r.username == null ? null : String(r.username), event_type: String(r.event_type),
    target_user_id: r.target_user_id == null ? null : Number(r.target_user_id),
    detail: r.detail == null ? null : String(r.detail), waktu: String(r.waktu),
  };
}

function keInsiden(r: Record<string, unknown>): InsidenRingkas & { jumlah: number; audit_akhir: number } {
  return {
    id: Number(r.id), kode: String(r.kode) as KodeAturan, status: String(r.status) as StatusInsiden,
    tingkat: String(r.tingkat) as Tingkat, user_id: r.user_id == null ? null : Number(r.user_id),
    username: r.username == null ? null : String(r.username),
    jendela_mulai: toDatetimeStr(r.jendela_mulai), jendela_akhir: toDatetimeStr(r.jendela_akhir),
    ditangani_pada: r.ditangani_pada == null ? null : toDatetimeStr(r.ditangani_pada),
    jumlah: Number(r.jumlah), audit_akhir: Number(r.audit_akhir),
  };
}

/** Jendela terpanjang di antara aturan yang menyala — sejauh itu baris konteks lama perlu dibaca. */
export function jendelaKonteksMenit(a: PenjagaAtur): number {
  return Math.max(1, ...KODE_BISA_DIATUR.filter((k) => a.aturan[k].aktif).map((k) => a.aturan[k].jendelaMenit));
}

async function bacaTitik(tx: TxSql): Promise<number> {
  const r = await tx`SELECT value FROM app_config WHERE \`key\` = ${KUNCI_TITIK} LIMIT 1` as { value: unknown }[];
  const n = Number(r[0]?.value);
  if (r.length && Number.isFinite(n) && n >= 0) return n;
  const m = await tx`SELECT COALESCE(MAX(id), 0) AS m FROM audit_log WHERE created_at < NOW() - INTERVAL ${sqlInt(MULAI_PERTAMA_JAM)} HOUR` as { m: unknown }[];
  return Number(m[0]?.m ?? 0);
}

async function catatDugaan(
  tx: TxSql, d: Dugaan, atur: PenjagaAtur, sekarang: string,
): Promise<{ hasil: 'baru' | 'diperbarui' | 'tenang'; lonceng?: string }> {
  const akunSama = d.user_id != null
    ? await tx`SELECT id, kode, status, tingkat, user_id, username, jumlah, audit_akhir,
                 DATE_FORMAT(jendela_mulai, '%Y-%m-%d %H:%i:%s') AS jendela_mulai, DATE_FORMAT(jendela_akhir, '%Y-%m-%d %H:%i:%s') AS jendela_akhir,
                 DATE_FORMAT(ditangani_pada, '%Y-%m-%d %H:%i:%s') AS ditangani_pada
                 FROM penjaga_insiden WHERE user_id = ${d.user_id}
                  AND (status IN ('BARU','DIPERIKSA') OR ditangani_pada >= NOW() - INTERVAL 90 DAY) FOR UPDATE`
    : await tx`SELECT id, kode, status, tingkat, user_id, username, jumlah, audit_akhir,
                 DATE_FORMAT(jendela_mulai, '%Y-%m-%d %H:%i:%s') AS jendela_mulai, DATE_FORMAT(jendela_akhir, '%Y-%m-%d %H:%i:%s') AS jendela_akhir,
                 DATE_FORMAT(ditangani_pada, '%Y-%m-%d %H:%i:%s') AS ditangani_pada
                 FROM penjaga_insiden WHERE kode = ${d.kode} AND user_id IS NULL AND username <=> ${d.username}
                  AND (status IN ('BARU','DIPERIKSA') OR ditangani_pada >= NOW() - INTERVAL 90 DAY) FOR UPDATE`;
  const semua = (akunSama as Record<string, unknown>[]).map(keInsiden);
  const kodeIni = semua.filter((i) => i.kode === d.kode);
  const terbuka = kodeIni.find((i) => STATUS_TERBUKA.includes(i.status));
  const tingkat = tingkatDugaan(d, semua);
  const akhirId = d.ids[d.ids.length - 1];

  if (terbuka) {
    const tambah = d.ids.filter((id) => id > terbuka.audit_akhir).length;
    if (tambah === 0 && !tingkatLebih(tingkat, terbuka.tingkat)) return { hasil: 'diperbarui' };
    const jumlah = terbuka.jumlah + tambah;
    const t = tingkatMaks(terbuka.tingkat, tingkat);
    const akhir = wibDariDetik(Math.max(detikWib(terbuka.jendela_akhir), detikWib(d.jendela_akhir)));
    const kalimat = kalimatInsiden(d.kode, { jumlah, username: d.username ?? terbuka.username, jendela_mulai: terbuka.jendela_mulai, rinci: d.rinci });
    await tx`UPDATE penjaga_insiden SET jumlah = ${jumlah}, tingkat = ${t}, audit_akhir = GREATEST(audit_akhir, ${akhirId}),
               jendela_akhir = ${akhir}, ringkasan = ${kalimat}, username = COALESCE(${d.username}, username)
             WHERE id = ${terbuka.id}`;
    return { hasil: 'diperbarui', lonceng: perluLonceng(d.kode, t, terbuka.tingkat) ? kalimat : undefined };
  }
  if (masihTenang(d.kode, kodeIni, sekarang, atur)) return { hasil: 'tenang' };
  const kalimat = kalimatInsiden(d.kode, { jumlah: d.ids.length, username: d.username, jendela_mulai: d.jendela_mulai, rinci: d.rinci });
  await tx`INSERT INTO penjaga_insiden
             (kode, tingkat, status, user_id, username, jumlah, audit_awal, audit_akhir, jendela_mulai, jendela_akhir, ringkasan)
           VALUES (${d.kode}, ${tingkat}, 'BARU', ${d.user_id}, ${d.username}, ${d.ids.length}, ${d.ids[0]}, ${akhirId},
                   ${d.jendela_mulai}, ${d.jendela_akhir}, ${kalimat})`;
  return { hasil: 'baru', lonceng: perluLonceng(d.kode, tingkat, null) ? kalimat : undefined };
}

/**
 * Satu putaran (§6.1): satu putaran sekaligus lewat kunci `penjaga/pemantau`; titik + dugaan ditulis di transaksi yang
 * sama, jadi tidak ada audit yang dibaca dua kali atau terlewat. Lonceng dibunyikan SESUDAH commit.
 */
export async function jalankanPenjaga(opsi: { sekarang?: string } = {}): Promise<HasilPenjaga> {
  const atur = await bacaAturPusatKendali();
  const peranWewenang = new Set(WEWENANG_KHUSUS.flatMap((w) => w.peran));
  const sekarang = opsi.sekarang ?? waktuSekarangWIB();
  const lonceng: { kode: KodeAturan; kalimat: string }[] = [];

  const hasil = await withTransaction(async ({ tx }) => {
    await acquireBludLock(tx, 'penjaga', 'pemantau');
    const titik = await bacaTitik(tx);
    const mx = await tx`SELECT COALESCE(MAX(id), 0) AS m FROM audit_log` as { m: unknown }[];
    const maxId = Number(mx[0]?.m ?? 0);
    const baru = (await tx`
      SELECT id, user_id, username, event_type, target_user_id, detail, DATE_FORMAT(created_at, '%Y-%m-%d %H:%i:%s') AS waktu
        FROM audit_log
       WHERE id > ${titik} AND id <= ${maxId} AND event_type IN (${[...JENIS_PANTAU]})
       ORDER BY id LIMIT ${sqlInt(BATAS_BARIS)}` as Record<string, unknown>[]).map(keBaris);
    const sisa = baru.length === BATAS_BARIS;
    const titikBaru = sisa ? baru[baru.length - 1].id : Math.max(titik, maxId);
    const r: HasilPenjaga = { dibaca: baru.length, dugaan: 0, baru: 0, diperbarui: 0, ditenangkan: 0, lonceng: 0, titik: titikBaru, sisa };

    if (baru.length) {
      const awal = Math.min(...baru.map((b) => detikWib(b.waktu)));
      const batas = wibDariDetik(awal - jendelaKonteksMenit(atur.penjaga) * 60);
      const konteks = (await tx`
        SELECT id, user_id, username, event_type, target_user_id, detail, DATE_FORMAT(created_at, '%Y-%m-%d %H:%i:%s') AS waktu
          FROM audit_log
         WHERE id <= ${titik} AND event_type IN (${[...JENIS_PANTAU]}) AND created_at >= ${batas}
         ORDER BY id DESC LIMIT ${sqlInt(BATAS_KONTEKS)}` as Record<string, unknown>[]).map(keBaris).reverse();
      const dugaan = nilaiPantau({ baris: [...konteks, ...baru], titik, atur: atur.penjaga, jamKerja: atur.jamKerja, peranWewenang });
      r.dugaan = dugaan.length;
      for (const d of dugaan) {
        const h = await catatDugaan(tx, d, atur.penjaga, sekarang);
        if (h.hasil === 'baru') r.baru++; else if (h.hasil === 'diperbarui') r.diperbarui++; else r.ditenangkan++;
        if (h.lonceng) lonceng.push({ kode: d.kode, kalimat: h.lonceng });
      }
    }
    await tx`INSERT INTO app_config (\`key\`, value) VALUES (${KUNCI_TITIK}, ${String(titikBaru)})
             ON DUPLICATE KEY UPDATE value = VALUES(value)`;
    return r;
  });

  // Paling banyak satu lonceng per aturan per selang (§5.3); dua dugaan Tinggi satu aturan di satu putaran = satu lonceng.
  for (const kode of new Set(lonceng.map((l) => l.kode))) {
    const l = lonceng.find((x) => x.kode === kode)!;
    try {
      if (await klaimLonceng(`penjaga:${kode}`, sekarang, atur.penjaga.selangLoncengJam)) {
        await addNotif(NOTIF_SUPER_ADMIN, 'SUPER_ADMIN', 'PENJAGA_INSIDEN', `Penjaga: ${l.kalimat}`);
        hasil.lonceng++;
      }
    } catch (e) { console.error('[penjaga] lonceng', kode, e); }
  }
  invalidasiHitungan();
  return hasil;
}

// ─── Lencana (§5.3) ──────────────────────────────────────────────────────────

const SEGAR_MS = 20_000;
let hitungan: { pada: number; nilai: { baru: number; baruTinggi: number } | null } | null = null;

function invalidasiHitungan() { hitungan = null; }

/** Dugaan berstatus BARU (semua & Tinggi ke atas). null = tabel belum ada (migrasi belum dijalankan). */
export async function hitungInsidenBaru(): Promise<{ baru: number; baruTinggi: number } | null> {
  if (hitungan && Date.now() - hitungan.pada < SEGAR_MS) return hitungan.nilai;
  let nilai: { baru: number; baruTinggi: number } | null;
  try {
    const r = await queryMany<{ baru: unknown; tinggi: unknown }>(sql`
      SELECT COUNT(*) AS baru, COALESCE(SUM(tingkat IN ('TINGGI','KRITIS')), 0) AS tinggi
        FROM penjaga_insiden WHERE status = 'BARU'`);
    nilai = { baru: Number(r[0]?.baru ?? 0), baruTinggi: Number(r[0]?.tinggi ?? 0) };
  } catch { nilai = null; }
  hitungan = { pada: Date.now(), nilai };
  return nilai;
}

// ─── Tab Insiden (§6.4) ──────────────────────────────────────────────────────

export interface BarisInsiden {
  id: number; kode: KodeAturan; label: string; tingkat: Tingkat; status: StatusInsiden;
  user_id: number | null; username: string | null; jumlah: number;
  audit_awal: number; audit_akhir: number; jendela_mulai: string; jendela_akhir: string;
  ringkasan: string; catatan: string | null; ditangani_oleh: string | null; ditangani_pada: string | null;
  kabar_saja: boolean;
}

export async function daftarInsiden(saring: 'terbuka' | 'ditutup' | 'semua', batas = 200): Promise<BarisInsiden[]> {
  const syarat = saring === 'terbuka' ? sql`status IN ('BARU','DIPERIKSA')`
    : saring === 'ditutup' ? sql`status IN ('SELESAI','DIABAIKAN')` : sql`1 = 1`;
  const rows = await queryMany<Record<string, unknown>>(sql`
    SELECT id, kode, tingkat, status, user_id, username, jumlah, audit_awal, audit_akhir,
           DATE_FORMAT(jendela_mulai, '%Y-%m-%d %H:%i:%s') AS jendela_mulai, DATE_FORMAT(jendela_akhir, '%Y-%m-%d %H:%i:%s') AS jendela_akhir,
           ringkasan, catatan, ditangani_oleh, DATE_FORMAT(ditangani_pada, '%Y-%m-%d %H:%i:%s') AS ditangani_pada
      FROM penjaga_insiden WHERE ${syarat}
     ORDER BY FIELD(status, 'BARU', 'DIPERIKSA', 'SELESAI', 'DIABAIKAN'), FIELD(tingkat, 'KRITIS', 'TINGGI', 'SEDANG', 'RENDAH'),
              penjaga_insiden.jendela_akhir DESC, id DESC
     LIMIT ${sqlInt(batas)}`);
  return rows.map((r) => {
    const kode = String(r.kode) as KodeAturan;
    return {
      id: Number(r.id), kode, label: ATURAN_PENJAGA[kode]?.label ?? kode, tingkat: String(r.tingkat) as Tingkat,
      status: String(r.status) as StatusInsiden, user_id: r.user_id == null ? null : Number(r.user_id),
      username: r.username == null ? null : String(r.username), jumlah: Number(r.jumlah),
      audit_awal: Number(r.audit_awal), audit_akhir: Number(r.audit_akhir),
      jendela_mulai: toDatetimeStr(r.jendela_mulai), jendela_akhir: toDatetimeStr(r.jendela_akhir), ringkasan: String(r.ringkasan),
      catatan: r.catatan == null ? null : String(r.catatan), ditangani_oleh: r.ditangani_oleh == null ? null : String(r.ditangani_oleh),
      ditangani_pada: r.ditangani_pada == null ? null : toDatetimeStr(r.ditangani_pada), kabar_saja: !!ATURAN_PENJAGA[kode]?.kabarSaja,
    };
  });
}

export interface BarisRincian { id: number; waktu: string; username: string | null; event_type: string; ip_address: string | null; detail: string | null; target_user_id: number | null }

/** Baris audit pemicu, dibaca langsung lewat rentang id (tidak disalin). `terpangkas` = baris awalnya sudah lewat masa simpan. */
export async function rincianInsiden(id: number): Promise<{ baris: BarisRincian[]; terpangkas: boolean } | null> {
  const r = await queryMany<Record<string, unknown>>(sql`SELECT kode, user_id, username, audit_awal, audit_akhir FROM penjaga_insiden WHERE id = ${id} LIMIT 1`);
  if (!r.length) return null;
  const kode = String(r[0].kode) as KodeAturan;
  const uid = r[0].user_id == null ? null : Number(r[0].user_id);
  const nama = r[0].username == null ? null : String(r[0].username);
  const awal = Number(r[0].audit_awal), akhir = Number(r[0].audit_akhir);
  const jenis = jenisGolongan(ATURAN_PENJAGA[kode]?.golongan ?? 'LOGIN_GAGAL');
  const akun = kode === 'A1b' ? sql`1 = 1`
    : uid != null ? sql`user_id = ${uid}`
      : sql`user_id IS NULL AND LOWER(username) = LOWER(${nama ?? ''})`;
  const rows = await queryMany<Record<string, unknown>>(sql`
    SELECT id, DATE_FORMAT(created_at, '%Y-%m-%d %H:%i:%s') AS waktu, username, event_type, ip_address, detail, target_user_id, user_id
      FROM audit_log
     WHERE id BETWEEN ${awal} AND ${akhir} AND event_type IN (${jenis}) AND ${akun}
     ORDER BY id LIMIT 300`);
  const bp = rows.map((x) => ({ ...keBaris(x), ip_address: x.ip_address == null ? null : String(x.ip_address) }));
  const cocok = bp.filter((b) => kode === 'A5' ? barisSakelar(b) : kode === 'A7' ? lahirSuperAdmin(b) : kode === 'A4' ? !lahirSuperAdmin(b)
    : kode === 'A8' ? isiLonggar(b) !== null : true);
  const ada = await queryMany<{ n: unknown }>(sql`SELECT COUNT(*) AS n FROM audit_log WHERE id = ${awal}`);
  return {
    terpangkas: Number(ada[0]?.n ?? 0) === 0,
    baris: cocok.map((b) => ({ id: b.id, waktu: b.waktu, username: b.username, event_type: b.event_type, ip_address: b.ip_address, detail: b.detail, target_user_id: b.target_user_id })),
  };
}

export class InsidenBentrokError extends Error {}
export class InsidenDitolakError extends Error {}

/** Ubah status di bawah syarat "status masih seperti yang dilihat" — dua SA yang menangani bersamaan dijawab 409. */
export async function ubahStatusInsiden(p: { id: number; dari: StatusInsiden; ke: StatusInsiden; catatan: string; oleh: string }): Promise<void> {
  const tolak = alasanTolakUbah(p.dari, p.ke, p.catatan);
  if (tolak) throw new InsidenDitolakError(tolak);
  const tutup = !STATUS_TERBUKA.includes(p.ke);
  const res = await execWrite(sql`
    UPDATE penjaga_insiden
       SET status = ${p.ke}, catatan = ${p.catatan.trim() || null}, ditangani_oleh = ${p.oleh},
           ditangani_pada = ${tutup ? sql`NOW()` : sql`ditangani_pada`}
     WHERE id = ${p.id} AND status = ${p.dari}`);
  if (res.affectedRows === 0) throw new InsidenBentrokError('Dugaan ini sudah diubah orang lain. Muat ulang daftarnya.');
  invalidasiHitungan();
}

/** Retensi 1 tahun (keputusan #5). Dipanggil purge-retention di luar transaksinya: tabel yang belum ada tidak boleh
 *  menggagalkan pemangkasan lain. */
export async function pangkasInsiden(): Promise<number> {
  const res = await execWrite(sql`DELETE FROM penjaga_insiden WHERE created_at < NOW() - INTERVAL 1 YEAR`);
  return res.affectedRows;
}
