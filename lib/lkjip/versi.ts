// ═══ PRIMA — LKJIP — Versi/Riwayat (snapshot + pulihkan) ══════════
// Hybrid: snapshot struktur (bab+blok+style) di DB utk PULIHKAN/edit-ulang;
// docx arsip ke Drive di-handle route (best-effort). List = metadata only.
import { sql, queryOne, queryMany, withTransaction, bulkInsert, sqlInt } from '@/lib/data/db';
import { getDokumen, getDokumenDetail, LkjipNotFoundError, LkjipFinalError, LkjipVersionConflictError } from './data';
import type { StyleConfig } from './schemas';
import { judulBabWajib } from './aturan-bab';
import { bandingVersi, type RingkasBandingVersi, type SnapshotBanding } from './banding-versi';
import { toDatetimeStr } from '@/lib/shared/waktu-wib';
import { bersihkanCacheBasi } from './basi-cache';

const RETENTION = 20; // simpan N versi terakhir per dokumen (prune otomatis)

/** `id` = id blok saat difoto (foto sebelum 2026-10-14 tidak memuatnya) — perlu untuk
 *  memetakan ulang `GRAFIK.tabelBlockId`, karena Pulihkan menulis ulang semua blok ber-id baru. */
interface SnapBlock { id?: number; tipe: 'NARASI' | 'TABEL' | 'GAMBAR' | 'GRAFIK'; urutan: number; payload: unknown }
interface SnapSection { old_id: number; parent_old_id: number | null; depth: number; urutan: number; judul: string; locked: number; blocks: SnapBlock[] }
interface Snapshot { judul: string; style_config: StyleConfig; sections: SnapSection[] }

export interface VersiMeta {
  id: number; versi_no: number; label: string | null;
  drive_file_id: string | null; drive_name: string | null;
  /** Arsip PDF (konsep kertas-margin-arsip-pdf bagian B); null = versi tanpa PDF. */
  pdf_file_id: string | null; pdf_name: string | null;
  created_at: string; created_by_name: string | null;
}

function safeJson(s: string): unknown { try { return JSON.parse(s); } catch { return {}; } }

/** Bangun snapshot dari state dokumen terkini. */
async function buildSnapshot(dokumenId: number, judul: string, style: StyleConfig): Promise<Snapshot> {
  const sections = await queryMany<{ id: number; parent_id: number | null; depth: number; urutan: number; judul: string; locked: number }>(sql`
    SELECT id, parent_id, depth, urutan, judul, locked FROM lkjip_section WHERE dokumen_id = ${dokumenId}
  `);
  const ids = sections.map(s => Number(s.id));
  let blocks: { id: number; section_id: number; tipe: SnapBlock['tipe']; urutan: number; payload: unknown }[] = [];
  if (ids.length > 0) {
    blocks = await queryMany(sql`SELECT id, section_id, tipe, urutan, payload FROM lkjip_block WHERE section_id IN (${ids})`);
  }
  const bySec = new Map<number, SnapBlock[]>();
  for (const b of blocks) {
    const arr = bySec.get(Number(b.section_id)) ?? [];
    arr.push({ id: Number(b.id), tipe: b.tipe, urutan: Number(b.urutan ?? 0), payload: typeof b.payload === 'string' ? safeJson(b.payload) : b.payload });
    bySec.set(Number(b.section_id), arr);
  }
  return {
    judul, style_config: style,
    sections: sections.map(s => ({
      old_id: Number(s.id),
      parent_old_id: s.parent_id == null ? null : Number(s.parent_id),
      depth: Number(s.depth ?? 0), urutan: Number(s.urutan ?? 0),
      judul: String(s.judul ?? ''), locked: Number(s.locked ?? 0),
      blocks: (bySec.get(Number(s.id)) ?? []).sort((a, b) => a.urutan - b.urutan),
    })),
  };
}

/** Simpan versi (snapshot ke DB). Return id + versi_no. Prune retention. */
export async function saveVersi(dokumenId: number, label: string | undefined, userId: number): Promise<{ id: number; versi_no: number }> {
  const doc = await getDokumen(dokumenId);
  if (!doc) throw new LkjipNotFoundError();
  const snap = await buildSnapshot(dokumenId, doc.judul, doc.style_config);
  return withTransaction(async ({ tx }) => {
    const mx = await tx`SELECT COALESCE(MAX(versi_no), 0) + 1 AS n FROM lkjip_versi WHERE dokumen_id = ${dokumenId}` as Array<{ n: number }>;
    const versi_no = Number(mx[0]?.n ?? 1);
    const res = await tx`
      INSERT INTO lkjip_versi (dokumen_id, versi_no, label, snapshot, created_by)
      VALUES (${dokumenId}, ${versi_no}, ${label?.trim() || null}, ${JSON.stringify(snap)}, ${userId})
    ` as unknown as Array<{ insertId: number }>;
    const id = Number(res[0]?.insertId ?? 0);
    // Prune: sisakan RETENTION versi terbaru (by versi_no)
    await tx`
      DELETE FROM lkjip_versi WHERE dokumen_id = ${dokumenId} AND id NOT IN (
        SELECT id FROM (
          SELECT id FROM lkjip_versi WHERE dokumen_id = ${dokumenId} ORDER BY versi_no DESC LIMIT ${sqlInt(RETENTION)}
        ) keep
      )
    `;
    return { id, versi_no };
  });
}

export async function setVersiDrive(versiId: number, fileId: string, name: string): Promise<void> {
  await sql`UPDATE lkjip_versi SET drive_file_id = ${fileId}, drive_name = ${name} WHERE id = ${versiId}`;
}

export async function setVersiPdf(versiId: number, fileId: string, name: string): Promise<void> {
  await sql`UPDATE lkjip_versi SET pdf_file_id = ${fileId}, pdf_name = ${name} WHERE id = ${versiId}`;
}

export interface BerkasArsip { id: string; nama: string }
/** Arsip satu versi — dicari lewat dokumen DAN versi, jadi versi milik dokumen lain tidak pernah cocok. */
export async function arsipVersi(dokumenId: number, versiId: number): Promise<{ word: BerkasArsip | null; pdf: BerkasArsip | null } | null> {
  const r = await queryOne<{ drive_file_id: string | null; drive_name: string | null; pdf_file_id: string | null; pdf_name: string | null }>(sql`
    SELECT drive_file_id, drive_name, pdf_file_id, pdf_name FROM lkjip_versi WHERE id = ${versiId} AND dokumen_id = ${dokumenId} LIMIT 1
  `);
  if (!r) return null;
  return {
    word: r.drive_file_id ? { id: r.drive_file_id, nama: r.drive_name ?? 'arsip.docx' } : null,
    pdf: r.pdf_file_id ? { id: r.pdf_file_id, nama: r.pdf_name ?? 'arsip.pdf' } : null,
  };
}

export async function listVersi(dokumenId: number): Promise<VersiMeta[]> {
  const rows = await queryMany<Record<string, unknown>>(sql`
    SELECT v.id, v.versi_no, v.label, v.drive_file_id, v.drive_name, v.pdf_file_id, v.pdf_name, v.created_at, u.username AS created_by_name
    FROM lkjip_versi v LEFT JOIN users u ON u.id = v.created_by
    WHERE v.dokumen_id = ${dokumenId}
    ORDER BY v.versi_no DESC LIMIT 100
  `);
  return rows.map(r => ({
    id: Number(r.id), versi_no: Number(r.versi_no), label: (r.label as string | null) ?? null,
    drive_file_id: (r.drive_file_id as string | null) ?? null, drive_name: (r.drive_name as string | null) ?? null,
    pdf_file_id: (r.pdf_file_id as string | null) ?? null, pdf_name: (r.pdf_name as string | null) ?? null,
    // Bukan String(Date) = "Wed Oct 14 2026 …": pemformat tanggal panel Riwayat tidak bisa membacanya.
    created_at: toDatetimeStr(r.created_at), created_by_name: (r.created_by_name as string | null) ?? null,
  }));
}

export async function bandingkanVersiDokumen(versiId: number, dokumenId: number): Promise<RingkasBandingVersi | null> {
  const row = await queryOne<{ dokumen_id: number; snapshot: unknown }>(sql`
    SELECT dokumen_id, snapshot FROM lkjip_versi WHERE id = ${versiId} LIMIT 1
  `);
  if (!row || Number(row.dokumen_id) !== dokumenId) return null;
  const doc = await getDokumenDetail(dokumenId);
  if (!doc) return null;
  const snap = (typeof row.snapshot === 'string' ? safeJson(row.snapshot) : row.snapshot) as SnapshotBanding;
  return bandingVersi(snap, doc);
}

export interface BlokPulih { idBaru: number; sidLama: number; snap: SnapBlock }
export interface BlokSekarang { id: number; section_id: number; urutan: number; tipe: string }

/**
 * GRAFIK menunjuk TABEL lewat `tabelBlockId` (id blok), dan Pulihkan melahirkan semua blok
 * ber-id baru — tanpa pemetaan ini grafik kehilangan tabelnya. Dipetakan lewat `id` foto;
 * foto lama (tanpa id) lewat letak blok tabel itu SEKARANG (bab + urutan) yang dicocokkan
 * dengan letaknya di foto. Tidak ketemu → null (grafik minta dipilihkan tabel lagi), bukan
 * menunjuk blok yang sudah tidak ada.
 */
export function petakanRujukanGrafik(masuk: BlokPulih[], sekarang: BlokSekarang[]): { id: number; payload: Record<string, unknown> }[] {
  const ke = petaBlokBaru(masuk, sekarang);
  const ubah: { id: number; payload: Record<string, unknown> }[] = [];
  for (const m of masuk) {
    if (m.snap.tipe !== 'GRAFIK' || !m.snap.payload || typeof m.snap.payload !== 'object') continue;
    const p = m.snap.payload as Record<string, unknown>;
    const lama = Number(p.tabelBlockId);
    if (!Number.isInteger(lama) || lama <= 0) continue;
    const baru = ke(lama, m, 'TABEL');
    if (baru !== lama) ubah.push({ id: m.idBaru, payload: { ...p, tabelBlockId: baru } });
  }
  return ubah;
}

/**
 * id blok LAMA → id blok BARU sesudah Pulihkan. Lewat `id` foto; foto lama (tanpa id) lewat letak
 * blok itu SEKARANG (bab + urutan + tipe) yang dicocokkan dengan letaknya di foto. Tidak ketemu → null.
 */
function petaBlokBaru(masuk: BlokPulih[], sekarang: BlokSekarang[]) {
  const petaId = new Map<number, number>();
  for (const m of masuk) if (m.snap.id != null) petaId.set(m.snap.id, m.idBaru);
  const lewatLetak = (idLama: number, tipe?: string): number | null => {
    const kini = sekarang.find(b => Number(b.id) === idLama && (!tipe || b.tipe === tipe));
    if (!kini) return null;
    return masuk.find(m => m.snap.tipe === kini.tipe && m.sidLama === Number(kini.section_id) && m.snap.urutan === Number(kini.urutan))?.idBaru ?? null;
  };
  return (idLama: number, perujuk: BlokPulih, tipe?: string): number | null =>
    petaId.get(idLama) ?? (perujuk.snap.id == null ? lewatLetak(idLama, tipe) : null);
}

/**
 * Rujukan silang di narasi (`<span data-rujuk="id">`, konsep tabel-excel §12.5) menunjuk ID BLOK —
 * cacat yang sama dgn grafik: tanpa pemetaan, semua rujukan sesudah Pulihkan jadi "Tabel ?".
 * Yang tujuannya tak ditemukan dibiarkan menunjuk id lama (tetap tertulis "?", dan Finalisasi menyebutnya).
 */
export function petakanRujukanNarasi(masuk: BlokPulih[], sekarang: BlokSekarang[]): { id: number; payload: Record<string, unknown> }[] {
  const ke = petaBlokBaru(masuk, sekarang);
  const ubah: { id: number; payload: Record<string, unknown> }[] = [];
  for (const m of masuk) {
    if (m.snap.tipe !== 'NARASI' || !m.snap.payload || typeof m.snap.payload !== 'object') continue;
    const p = m.snap.payload as Record<string, unknown>;
    if (typeof p.html !== 'string' || !p.html.includes('data-rujuk')) continue;
    let berubah = false;
    const html = p.html.replace(/data-rujuk="(\d{1,12})"/g, (asli, id: string) => {
      const baru = ke(Number(id), m);
      if (baru === null || baru === Number(id)) return asli;
      berubah = true;
      return `data-rujuk="${baru}"`;
    });
    if (berubah) ubah.push({ id: m.idBaru, payload: { ...p, html } });
  }
  return ubah;
}

/** Pulihkan dokumen ke snapshot versi (rebuild bab+blok). CAS pada dokumen version.
 *  @param dokumenId dokumen dari URL — versi WAJIB milik dokumen ini (cegah cross-doc). */
export async function restoreVersi(versiId: number, dokumenId: number, expectedVersion: number, userId: number): Promise<void> {
  const row = await queryOne<{ dokumen_id: number; snapshot: unknown }>(sql`
    SELECT dokumen_id, snapshot FROM lkjip_versi WHERE id = ${versiId} LIMIT 1
  `);
  if (!row || Number(row.dokumen_id) !== dokumenId) throw new LkjipNotFoundError('Versi tidak ditemukan.');
  const doc = await getDokumen(dokumenId);
  if (!doc) throw new LkjipNotFoundError();
  if (doc.status === 'FINAL') throw new LkjipFinalError();
  const snap = (typeof row.snapshot === 'string' ? safeJson(row.snapshot) : row.snapshot) as Snapshot;
  const secs = [...(snap.sections ?? [])].sort((a, b) => (a.depth - b.depth) || (a.urutan - b.urutan));

  await withTransaction(async ({ tx, conn }) => {
    const upd = await tx`
      UPDATE lkjip_dokumen SET
        judul        = ${snap.judul ?? doc.judul},
        style_config = ${JSON.stringify(snap.style_config ?? doc.style_config)},
        version      = version + 1,
        updated_by   = ${userId}
      WHERE id = ${dokumenId} AND version = ${expectedVersion}
    ` as unknown as Array<{ affectedRows?: number }>;
    if ((upd[0]?.affectedRows ?? 0) !== 1) throw new LkjipVersionConflictError();

    // Letak blok SEBELUM dihapus — cadangan pemetaan grafik untuk foto lama tanpa id blok.
    const sekarang = await tx`
      SELECT b.id, b.section_id, b.urutan, b.tipe FROM lkjip_block b
      JOIN lkjip_section s ON s.id = b.section_id WHERE s.dokumen_id = ${dokumenId}
    ` as unknown as BlokSekarang[];

    await tx`DELETE FROM lkjip_section WHERE dokumen_id = ${dokumenId}`; // blok ikut CASCADE

    const idMap = new Map<number, number>();
    for (const s of secs) {
      const parentNew = s.parent_old_id == null ? null : (idMap.get(s.parent_old_id) ?? null);
      // B12: foto yang diambil sebelum BAB wajib berbendera (semuanya `locked: 0`) tidak
      // boleh melepas kuncinya saat dipulihkan — dikenali dengan aturan yang sama dengan
      // migration-lkjip-bab-wajib.sql.
      const locked = s.locked || (s.parent_old_id == null && judulBabWajib(s.judul)) ? 1 : 0;
      const res = await tx`
        INSERT INTO lkjip_section (dokumen_id, parent_id, depth, urutan, judul, locked)
        VALUES (${dokumenId}, ${parentNew}, ${s.depth}, ${s.urutan}, ${s.judul}, ${locked})
      ` as unknown as Array<{ insertId: number }>;
      idMap.set(s.old_id, Number(res[0]?.insertId ?? 0));
    }
    const blockRows: unknown[][] = [];
    const urutMasuk: Omit<BlokPulih, 'idBaru'>[] = [];
    for (const s of secs) {
      const sid = idMap.get(s.old_id);
      if (!sid) continue;
      for (const b of s.blocks ?? []) {
        blockRows.push([sid, b.urutan, b.tipe, JSON.stringify(b.payload)]);
        urutMasuk.push({ sidLama: s.old_id, snap: b });
      }
    }
    if (blockRows.length === 0) return;
    await bulkInsert('lkjip_block', ['section_id', 'urutan', 'tipe', 'payload'], blockRows, conn);

    // Satu koneksi, baris ditulis berurutan → id AUTO_INCREMENT menaik mengikuti urutan baris.
    const baru = await tx`
      SELECT id FROM lkjip_block WHERE section_id IN (${[...idMap.values()]}) ORDER BY id
    ` as unknown as Array<{ id: number }>;
    if (baru.length !== urutMasuk.length) return;
    const masuk = urutMasuk.map((u, i) => ({ ...u, idBaru: Number(baru[i].id) }));
    // Hanya blok GRAFIK & NARASI yang rujukannya berubah — sedikit per dokumen, tiap baris payload-nya sendiri.
    for (const u of [...petakanRujukanGrafik(masuk, sekarang), ...petakanRujukanNarasi(masuk, sekarang)]) {
      await tx`UPDATE lkjip_block SET payload = ${JSON.stringify(u.payload)} WHERE id = ${u.id}`;
    }
  });
  bersihkanCacheBasi();
}
