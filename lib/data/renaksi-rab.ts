// lib/data/renaksi-rab.ts — lapis data RAB sub kegiatan (docs/konsep/renaksi/CONCEPT-renaksi-rab.md §5–§6).
// Semua jalur tulis: `kunciTahunRenaksi` sebagai perintah PERTAMA (L84) — Simpan membaca sub kegiatan setahun, dan
// ganti nama di Data Entry memegang kunci yang sama.
import { sql, sqlInt, queryMany, withTransaction, bulkInsert, type Penanya, type TxSql } from '@/lib/data/db';
import { kunciTahunRenaksi } from '@/lib/data/rencana-aksi';
import { statusPaguPerubahan } from '@/lib/data/renaksi-pagu';
import {
  AMBANG_TURUN_RAB, alasanTolakRab, bakukanIsi, bakukanKop, jumlahRincian, pastikanUid, sidikRab, tulisRupiah,
  type BarisRab, type FaktorKoefisien, type JenisRab, type KopRab, type StatusRab,
} from '@/lib/renaksi/rab';
import type { BuatRabInput, SimpanRabInput } from '@/lib/data/renaksi-rab-schemas';
import { kunciKodeRekening, susunAcuan, type AcuanHarga } from '@/lib/renaksi/rab-saran';

export class RabError extends Error {
  constructor(public readonly kode: string, pesan: string, public readonly status = 409, public readonly data: Record<string, unknown> = {}) {
    super(pesan);
    this.name = 'RabError';
  }
}

export interface DokumenRab {
  id: number;
  tahun: number;
  program: string;
  kegiatan: string;
  sub_kegiatan: string;
  judul: string;
  jenis: JenisRab;
  sumber: string;
  pagu: number | null;
  status: StatusRab;
  catatan: string | null;
  version: number;
  total: number;
  rincian: number;
  diubah_pada: string | null;
  diubah_oleh: string | null;
  final_pada: string | null;
  final_oleh: string | null;
  /** Sub kegiatannya tidak ada (lagi) di Renaksi tahun itu. */
  yatim: boolean;
  /** Kode nomenklatur sub kegiatannya di Renaksi (boleh kosong) — dicetak di unduhan dan nama berkas Drive. */
  kode_sub: string | null;
}

type BarisDb = Record<string, unknown>;
const angka = (v: unknown): number | null => (v == null ? null : Number(v));

function keDokumen(r: BarisDb): DokumenRab {
  return {
    id: Number(r.id), tahun: Number(r.tahun),
    program: String(r.program), kegiatan: String(r.kegiatan ?? ''), sub_kegiatan: String(r.sub_kegiatan),
    judul: String(r.judul ?? ''), jenis: r.jenis as JenisRab, sumber: String(r.sumber ?? ''),
    pagu: angka(r.pagu), status: r.status as StatusRab, catatan: (r.catatan as string | null) ?? null,
    version: Number(r.version), total: Number(r.total ?? 0), rincian: Number(r.rincian ?? 0),
    diubah_pada: (r.diubah_pada as string | null) ?? null, diubah_oleh: (r.diubah_oleh as string | null) ?? null,
    final_pada: (r.final_pada as string | null) ?? null, final_oleh: (r.final_oleh as string | null) ?? null,
    yatim: Number(r.yatim ?? 0) === 1,
    kode_sub: (r.kode_sub as string | null) || null,
  };
}

function keKoefisien(v: unknown): FaktorKoefisien[] | null {
  let isi = v;
  if (typeof isi === 'string') { try { isi = JSON.parse(isi); } catch { return null; } }
  if (!Array.isArray(isi)) return null;
  const sah = isi.filter((f): f is FaktorKoefisien => !!f && typeof f.n === 'number' && typeof f.s === 'string');
  return sah.length ? sah : null;
}

function keBaris(r: BarisDb): BarisRab {
  return {
    uid: String(r.uid ?? ''), tipe: r.tipe as BarisRab['tipe'], tingkat: Number(r.tingkat ?? 1), uraian: String(r.uraian),
    rekening_kode: (r.rekening_kode as string | null) ?? null, rekening_nama: (r.rekening_nama as string | null) ?? null,
    koefisien: keKoefisien(r.koefisien), volume: angka(r.volume), satuan: (r.satuan as string | null) ?? null,
    harga_satuan: angka(r.harga_satuan), keterangan: (r.keterangan as string | null) ?? null,
  };
}

/** Kolom + turunan (total, jumlah rincian, yatim) yang sama untuk daftar dan satu dokumen. */
async function pilihDokumen(q: Penanya, tahun: number, id: number | null): Promise<DokumenRab[]> {
  const rows = await q`
    SELECT d.id, d.tahun, d.program, d.kegiatan, d.sub_kegiatan, d.judul, d.jenis, d.sumber, d.pagu, d.status, d.catatan, d.version,
           COALESCE(t.total, 0) AS total, COALESCE(t.rincian, 0) AS rincian,
           DATE_FORMAT(d.updated_at, '%Y-%m-%d %H:%i') AS diubah_pada, u.username AS diubah_oleh,
           DATE_FORMAT(d.final_pada, '%Y-%m-%d %H:%i') AS final_pada, f.username AS final_oleh,
           NOT EXISTS (
             SELECT 1 FROM rencana_aksi r
             WHERE r.tahun = d.tahun AND r.level = 'sub-kegiatan' AND r.program = d.program
               AND COALESCE(r.kegiatan, '') = d.kegiatan AND COALESCE(r.sub_kegiatan, '') = d.sub_kegiatan
           ) AS yatim,
           (
             SELECT MAX(r.kode) FROM rencana_aksi r
             WHERE r.tahun = d.tahun AND r.level = 'sub-kegiatan' AND r.program = d.program
               AND COALESCE(r.kegiatan, '') = d.kegiatan AND COALESCE(r.sub_kegiatan, '') = d.sub_kegiatan
           ) AS kode_sub
    FROM renaksi_rab d
    LEFT JOIN (
      SELECT rab_id, SUM(jumlah) AS total, SUM(tipe = 'RINCIAN') AS rincian FROM renaksi_rab_baris GROUP BY rab_id
    ) t ON t.rab_id = d.id
    LEFT JOIN users u ON u.id = d.updated_by
    LEFT JOIN users f ON f.id = d.final_oleh
    WHERE d.tahun = ${tahun} AND (${id} IS NULL OR d.id = ${id})
    ORDER BY d.program, d.kegiatan, d.sub_kegiatan, d.judul, d.id
  ` as BarisDb[];
  return rows.map(keDokumen);
}

export function daftarRab(tahun: number): Promise<DokumenRab[]> {
  return pilihDokumen(sql, tahun, null);
}

export async function bacaRab(tahun: number, id: number): Promise<{ dokumen: DokumenRab; baris: BarisRab[] } | null> {
  const [dokumen] = await pilihDokumen(sql, tahun, id);
  if (!dokumen) return null;
  const baris = await queryMany<BarisDb>(sql`
    SELECT uid, tipe, tingkat, uraian, rekening_kode, rekening_nama, koefisien, volume, satuan, harga_satuan, keterangan
    FROM renaksi_rab_baris WHERE rab_id = ${id} ORDER BY urutan, id
  `);
  return { dokumen, baris: baris.map(keBaris) };
}

/** Semua dokumen setahun beserta barisnya — bahan Rekap RAB (tombol Unduh dan salinan Drive). Dua kueri, bukan satu per dokumen. */
export async function bacaSemuaRab(tahun: number): Promise<{ dokumen: DokumenRab[]; baris: Map<number, BarisRab[]> }> {
  const dokumen = await pilihDokumen(sql, tahun, null);
  const rows = await queryMany<BarisDb>(sql`
    SELECT b.rab_id, b.uid, b.tipe, b.tingkat, b.uraian, b.rekening_kode, b.rekening_nama, b.koefisien, b.volume, b.satuan, b.harga_satuan, b.keterangan
    FROM renaksi_rab_baris b JOIN renaksi_rab d ON d.id = b.rab_id
    WHERE d.tahun = ${tahun} ORDER BY b.rab_id, b.urutan, b.id
  `);
  const baris = new Map<number, BarisRab[]>(dokumen.map(d => [d.id, []]));
  for (const r of rows) baris.get(Number(r.rab_id))?.push(keBaris(r));
  return { dokumen, baris };
}

/** Dokumen RAB satu sub kegiatan, dijumlah per jenis — untuk pita di layar RKO E-Anggaran (baca saja). */
export interface RabPerSub { program: string; kegiatan: string; sub_kegiatan: string; jenis: JenisRab; dokumen: number; final: number; total: number }

export async function ringkasRabPerSub(tahun: number): Promise<RabPerSub[]> {
  const rows = await queryMany<BarisDb>(sql`
    SELECT d.program, d.kegiatan, d.sub_kegiatan, d.jenis, COUNT(*) AS dokumen, SUM(d.status = 'FINAL') AS final, COALESCE(SUM(t.total), 0) AS total
    FROM renaksi_rab d
    LEFT JOIN (SELECT rab_id, SUM(jumlah) AS total FROM renaksi_rab_baris GROUP BY rab_id) t ON t.rab_id = d.id
    WHERE d.tahun = ${tahun}
    GROUP BY d.program, d.kegiatan, d.sub_kegiatan, d.jenis
  `);
  return rows.map(r => ({
    program: String(r.program), kegiatan: String(r.kegiatan ?? ''), sub_kegiatan: String(r.sub_kegiatan), jenis: r.jenis as JenisRab,
    dokumen: Number(r.dokumen ?? 0), final: Number(r.final ?? 0), total: Number(r.total ?? 0),
  }));
}

export interface DirekturRab { nama: string; jabatan: string; pangkat: string | null; nip: string | null }

/**
 * Direktur tahun itu dari Master Pejabat PK (unit akar `pk_unit_kerja`) — HANYA dia. Master Pejabat PK memuat data
 * pribadi semua pejabat dan berlantai SA/ADMIN; RAB tidak boleh jadi pintu samping ke daftar lengkapnya (konsep §8).
 * Tidak jatuh ke tahun lain: Direktur tahun itu belum diisi = null.
 */
export async function direkturPk(tahun: number): Promise<DirekturRab | null> {
  const [r] = await sql`
    SELECT p.nama, p.jabatan, p.pangkat, p.nip
    FROM pk_pejabat p JOIN pk_unit_kerja u ON u.nama_unit = p.unit_kerja
    WHERE (u.atasan_default IS NULL OR u.atasan_default = '') AND u.active = 1 AND p.tahun = ${String(tahun)} AND p.is_active = 1
    ORDER BY u.urutan, p.id LIMIT 1
  ` as { nama: string; jabatan: string; pangkat: string | null; nip: string | null }[];
  return r ? { nama: r.nama, jabatan: r.jabatan, pangkat: r.pangkat || null, nip: r.nip || null } : null;
}

async function assertJudulBelumAda(
  tx: TxSql, d: { tahun: number; program: string; kegiatan: string; sub_kegiatan: string; jenis: JenisRab }, judul: string, kecuali: number,
): Promise<void> {
  const [kembar] = await tx`
    SELECT id FROM renaksi_rab
    WHERE tahun = ${d.tahun} AND program = ${d.program} AND kegiatan = ${d.kegiatan} AND sub_kegiatan = ${d.sub_kegiatan}
      AND jenis = ${d.jenis} AND judul = ${judul} AND id <> ${kecuali}
    LIMIT 1
  ` as { id: number }[];
  if (kembar) {
    throw new RabError('JUDUL_KEMBAR', judul
      ? `Sub kegiatan ini sudah punya dokumen RAB untuk sub sub kegiatan "${judul}". Pakai nama lain.`
      : 'Sub kegiatan ini sudah punya dokumen RAB tanpa sub sub kegiatan. Isi sub sub kegiatannya supaya keduanya bisa dibedakan.', 409);
  }
}

export async function buatRab(input: BuatRabInput, userId: number): Promise<number> {
  const kop = bakukanKop({ judul: input.judul, sumber: input.sumber, pagu: input.pagu, catatan: null });
  return withTransaction(async ({ tx }) => {
    await kunciTahunRenaksi(tx, input.tahun);
    // L68: nama sub kegiatan dari klien hanya teks — yang menentukan ada-tidaknya Renaksi.
    const [ada] = await tx`
      SELECT id FROM rencana_aksi
      WHERE tahun = ${input.tahun} AND level = 'sub-kegiatan' AND program = ${input.program}
        AND COALESCE(kegiatan, '') = ${input.kegiatan} AND COALESCE(sub_kegiatan, '') = ${input.sub_kegiatan}
      LIMIT 1 FOR SHARE
    ` as { id: number }[];
    if (!ada) throw new RabError('SUB_TIDAK_ADA', 'Sub kegiatan ini tidak ada di Rencana Aksi tahun itu. Muat ulang halaman, lalu pilih lagi.', 400);
    if (input.jenis === 'PERUBAHAN' && !(await statusPaguPerubahan(tx, input.tahun)).aktif) {
      throw new RabError('PERUBAHAN_BELUM_MULAI', 'Anggaran perubahan tahun ini belum dimulai, jadi RAB Perubahan belum bisa dibuat.', 400);
    }
    await assertJudulBelumAda(tx, input, kop.judul, 0);
    const hasil = await tx`
      INSERT INTO renaksi_rab (tahun, program, kegiatan, sub_kegiatan, judul, jenis, sumber, pagu, created_by, updated_by)
      VALUES (${input.tahun}, ${input.program}, ${input.kegiatan}, ${input.sub_kegiatan}, ${kop.judul}, ${input.jenis}, ${kop.sumber}, ${kop.pagu}, ${userId}, ${userId})
    ` as { insertId?: number }[];
    return Number(hasil[0]?.insertId ?? 0);
  });
}

const KOLOM_BARIS = ['rab_id', 'urutan', 'uid', 'tipe', 'tingkat', 'uraian', 'rekening_kode', 'rekening_nama', 'koefisien', 'volume', 'satuan', 'harga_satuan', 'jumlah', 'keterangan'] as const;

async function kunciDokumen(tx: TxSql, tahun: number, id: number, expected: number): Promise<BarisDb> {
  const [d] = await tx`
    SELECT id, tahun, program, kegiatan, sub_kegiatan, judul, jenis, sumber, pagu, status, catatan, version
    FROM renaksi_rab WHERE id = ${id} AND tahun = ${tahun} FOR UPDATE
  ` as BarisDb[];
  if (!d) throw new RabError('TIDAK_ADA', 'Dokumen RAB ini tidak ditemukan. Mungkin sudah dihapus orang lain.', 404);
  if (Number(d.version) !== expected) {
    throw new RabError('VERSION_CONFLICT', 'Dokumen RAB ini sudah disimpan orang lain sejak Anda membukanya.', 409);
  }
  return d;
}

export interface HasilSimpanRab { berubah: boolean; version: number; total: number; barisLama: number; barisBaru: number }

export async function simpanRab(input: SimpanRabInput, userId: number): Promise<HasilSimpanRab> {
  const kop: KopRab = bakukanKop({ judul: input.judul, sumber: input.sumber, pagu: input.pagu, catatan: input.catatan ?? null });
  // uid: baris tanpa identitas (tab lama, pemanggil non-layar) atau yang kembar diberi yang baru di sini.
  const baris = pastikanUid(bakukanIsi(input.baris.map(b => ({
    ...b, uid: b.uid ?? '', tingkat: b.tingkat ?? 1,
    rekening_kode: b.rekening_kode ?? null, rekening_nama: b.rekening_nama ?? null, koefisien: b.koefisien ?? null,
    volume: b.volume ?? null, satuan: b.satuan ?? null, harga_satuan: b.harga_satuan ?? null, keterangan: b.keterangan ?? null,
  }))));
  const tolak = alasanTolakRab(kop, baris);
  if (tolak) throw new RabError('ISI_TIDAK_SAH', tolak, 400);

  return withTransaction(async ({ tx, conn }) => {
    await kunciTahunRenaksi(tx, input.tahun);
    const d = await kunciDokumen(tx, input.tahun, input.id, input.expected_version);
    if (d.status === 'FINAL') throw new RabError('RAB_FINAL', 'Dokumen RAB ini sudah final, jadi tidak bisa diubah.', 409);
    const identitas = {
      tahun: input.tahun, program: String(d.program), kegiatan: String(d.kegiatan ?? ''),
      sub_kegiatan: String(d.sub_kegiatan), jenis: d.jenis as JenisRab,
    };
    await assertJudulBelumAda(tx, identitas, kop.judul, input.id);

    const lama = (await tx`
      SELECT uid, tipe, tingkat, uraian, rekening_kode, rekening_nama, koefisien, volume, satuan, harga_satuan, keterangan FROM renaksi_rab_baris WHERE rab_id = ${input.id} ORDER BY urutan, id
    ` as BarisDb[]).map(keBaris);
    const total = baris.reduce((a, b) => a + (jumlahRincian(b) ?? 0), 0);
    const kopLama: KopRab = { judul: String(d.judul ?? ''), sumber: String(d.sumber ?? ''), pagu: angka(d.pagu), catatan: (d.catatan as string | null) ?? null };
    if (sidikRab(kopLama, lama) === sidikRab(kop, baris)) {
      return { berubah: false, version: input.expected_version, total, barisLama: lama.length, barisBaru: baris.length };
    }

    // L87: pagar dibaca SEBELUM DELETE. Simpan itu hapus-lalu-tulis-ulang; larik kosong atau yang menyusut
    // lebih dari separuh ditanyakan dulu, bukan diam-diam menghapus isi dokumen.
    const kosong = baris.length === 0 && lama.length > 0;
    const menyusut = lama.length >= AMBANG_TURUN_RAB && baris.length < lama.length / 2;
    if ((kosong || menyusut) && !input.force) {
      throw new RabError('BARIS_BERKURANG', 'Baris dokumen ini berkurang banyak.', 409, { existing: lama.length, incoming: baris.length });
    }

    await tx`DELETE FROM renaksi_rab_baris WHERE rab_id = ${input.id}`;
    if (baris.length) {
      await bulkInsert('renaksi_rab_baris', KOLOM_BARIS, baris.map((b, i) => [
        input.id, i + 1, b.uid, b.tipe, b.tingkat, b.uraian, b.rekening_kode, b.rekening_nama,
        b.koefisien ? JSON.stringify(b.koefisien) : null, b.volume, b.satuan, b.harga_satuan, jumlahRincian(b), b.keterangan,
      ]), conn);
    }
    await tx`
      UPDATE renaksi_rab SET judul = ${kop.judul}, sumber = ${kop.sumber}, pagu = ${kop.pagu}, catatan = ${kop.catatan},
        version = version + 1, updated_by = ${userId}
      WHERE id = ${input.id}
    `;
    return { berubah: true, version: input.expected_version + 1, total, barisLama: lama.length, barisBaru: baris.length };
  });
}

/**
 * DRAFT → FINAL. Yang ditahan: dokumen tanpa rincian, rincian yang jumlahnya belum bisa dihitung, total melebihi pagu
 * dokumen (konsep §4.5), dan dokumen yatim. Total di bawah pagu boleh — layar yang menyebut sisanya sebelum bertanya.
 * `updated_at` dipertahankan: finalisasi bukan suntingan isi, "diubah oleh" tetap penyunting terakhirnya.
 */
export async function finalkanRab(tahun: number, id: number, expected: number, userId: number): Promise<{ version: number; total: number; label: string }> {
  return withTransaction(async ({ tx }) => {
    await kunciTahunRenaksi(tx, tahun);
    const d = await kunciDokumen(tx, tahun, id, expected);
    if (d.status === 'FINAL') throw new RabError('RAB_FINAL', 'Dokumen RAB ini sudah final.', 409);
    const [ada] = await tx`
      SELECT id FROM rencana_aksi
      WHERE tahun = ${tahun} AND level = 'sub-kegiatan' AND program = ${String(d.program)}
        AND COALESCE(kegiatan, '') = ${String(d.kegiatan ?? '')} AND COALESCE(sub_kegiatan, '') = ${String(d.sub_kegiatan)}
      LIMIT 1 FOR SHARE
    ` as { id: number }[];
    if (!ada) throw new RabError('SUB_TIDAK_ADA', 'Sub kegiatan dokumen ini tidak ada lagi di Rencana Aksi, jadi belum bisa difinalkan.', 409);
    const [r] = await tx`
      SELECT COUNT(*) AS rincian, COALESCE(SUM(jumlah IS NULL), 0) AS kosong, COALESCE(SUM(jumlah), 0) AS total
      FROM renaksi_rab_baris WHERE rab_id = ${id} AND tipe = 'RINCIAN'
    ` as { rincian: number; kosong: number; total: number }[];
    const rincian = Number(r?.rincian ?? 0), kosong = Number(r?.kosong ?? 0), total = Number(r?.total ?? 0);
    if (rincian === 0) throw new RabError('RAB_KOSONG', 'Dokumen ini belum punya rincian, jadi belum bisa difinalkan.', 409);
    if (kosong > 0) {
      throw new RabError('RINCIAN_BELUM_LENGKAP', `${kosong} rincian belum lengkap volume atau harga satuannya. Lengkapi dulu, baru finalkan.`, 409, { jumlah: kosong });
    }
    const pagu = angka(d.pagu);
    if (pagu != null && total > pagu) {
      throw new RabError('MELEBIHI_PAGU',
        `Total RAB Rp ${tulisRupiah(total)} melebihi pagu dokumen Rp ${tulisRupiah(pagu)} sebesar Rp ${tulisRupiah(total - pagu)}. Kurangi rinciannya atau sesuaikan pagu dokumennya dulu.`,
        409, { total, pagu });
    }
    await tx`
      UPDATE renaksi_rab SET status = 'FINAL', final_pada = NOW(), final_oleh = ${userId}, version = version + 1, updated_at = updated_at
      WHERE id = ${id}
    `;
    return { version: expected + 1, total, label: `${d.sub_kegiatan}${d.judul ? ` — ${d.judul}` : ''}` };
  });
}

/** FINAL → DRAFT. Lantai peran (SA/ADMIN) dan alasan diperiksa route; di sini status & angka kuncinya. */
export async function bukaRab(tahun: number, id: number, expected: number): Promise<{ version: number; label: string }> {
  return withTransaction(async ({ tx }) => {
    await kunciTahunRenaksi(tx, tahun);
    const d = await kunciDokumen(tx, tahun, id, expected);
    if (d.status !== 'FINAL') throw new RabError('BUKAN_FINAL', 'Dokumen RAB ini memang belum final.', 409);
    await tx`
      UPDATE renaksi_rab SET status = 'DRAFT', final_pada = NULL, final_oleh = NULL, version = version + 1, updated_at = updated_at
      WHERE id = ${id}
    `;
    return { version: expected + 1, label: `${d.sub_kegiatan}${d.judul ? ` — ${d.judul}` : ''}` };
  });
}

/** Hapus dokumen DRAFT. FINAL ditolak — dibuka kembali dulu (`bukaRab`), supaya penghapusannya dua langkah yang tercatat. */
export async function hapusRab(tahun: number, id: number, expected: number): Promise<{ label: string; baris: number }> {
  return withTransaction(async ({ tx }) => {
    await kunciTahunRenaksi(tx, tahun);
    const d = await kunciDokumen(tx, tahun, id, expected);
    if (d.status === 'FINAL') throw new RabError('RAB_FINAL', 'Dokumen RAB yang sudah final tidak bisa dihapus.', 409);
    const [n] = await tx`SELECT COUNT(*) AS n FROM renaksi_rab_baris WHERE rab_id = ${id}` as { n: number }[];
    await tx`DELETE FROM renaksi_rab WHERE id = ${id}`;
    return { label: `${d.sub_kegiatan}${d.judul ? ` — ${d.judul}` : ''}`, baris: Number(n?.n ?? 0) };
  });
}

const BATAS_SARAN = 20;

/** Saran kode rekening dari Master Akun BLUD — kode + uraian saja, supaya pemegang RAB tidak perlu akses modul BLUD. */
const BATAS_BARIS_ACUAN = 6000;

/**
 * Bahan saran uraian & pembanding harga: rincian berharga dari dokumen LAIN, tahun ini dan tahun lalu, terbaru dulu —
 * diringkas jadi satu acuan per uraian (`susunAcuan`). Dokumen yang sedang dibuka dikecualikan: harganya sendiri bukan
 * pembanding.
 */
export async function acuanHarga(tahun: number, kecualiId: number): Promise<AcuanHarga[]> {
  const rows = await queryMany<{ uraian: string; satuan: string | null; harga: unknown; tahun: unknown }>(sql`
    SELECT b.uraian, b.satuan, b.harga_satuan AS harga, d.tahun
    FROM renaksi_rab_baris b JOIN renaksi_rab d ON d.id = b.rab_id
    WHERE d.tahun IN (${tahun}, ${tahun - 1}) AND d.id <> ${kecualiId} AND b.tipe = 'RINCIAN' AND b.harga_satuan IS NOT NULL AND b.uraian <> ''
    ORDER BY d.tahun DESC, d.updated_at DESC, d.id DESC, b.urutan
    LIMIT ${sqlInt(BATAS_BARIS_ACUAN)}
  `);
  return susunAcuan(rows.map(r => ({ uraian: String(r.uraian), satuan: r.satuan, harga: Number(r.harga), tahun: Number(r.tahun) })));
}

/**
 * Dari kode yang ditanyakan, mana yang TIDAK ada di Master Akun — untuk tanda kecil di editor (kode di luar Master
 * tetap boleh). Master Akun yang masih kosong = tidak ada yang ditandai: tanpa pembanding, semua kode akan tertuduh.
 */
export async function rekeningDiLuarMaster(kode: readonly string[]): Promise<string[]> {
  const unik = [...new Map(kode.map(k => [kunciKodeRekening(k), k.trim()])).entries()].filter(([k]) => k).slice(0, 300);
  if (!unik.length) return [];
  const [isi] = await sql`SELECT COUNT(*) AS n FROM master_akun WHERE kode <> ''` as { n: unknown }[];
  if (Number(isi?.n ?? 0) === 0) return [];
  const ada = new Set((await queryMany<{ kode: string }>(sql`
    SELECT DISTINCT kode FROM master_akun WHERE REPLACE(LOWER(kode), ' ', '') IN (${unik.map(([k]) => k)})
  `)).map(r => kunciKodeRekening(r.kode)));
  return unik.filter(([k]) => !ada.has(k)).map(([, asli]) => asli);
}

export async function saranRekening(cari: string): Promise<{ kode: string; uraian: string }[]> {
  const pola = `%${cari.replace(/[\\%_]/g, m => `\\${m}`)}%`;
  const rows = await queryMany<{ kode: string; uraian: string }>(sql`
    SELECT kode, uraian FROM master_akun
    WHERE kode <> '' AND (kode LIKE ${pola} OR uraian LIKE ${pola})
    ORDER BY (kode LIKE ${`${cari.replace(/[\\%_]/g, m => `\\${m}`)}%`}) DESC, urutan, id
    LIMIT ${sqlInt(BATAS_SARAN)}
  `);
  return rows.map(r => ({ kode: String(r.kode), uraian: String(r.uraian) }));
}
