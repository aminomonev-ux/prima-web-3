// ═══ PRIMA — BBA Buku Aset — hapus permanen (CONCEPT-bba-buku-aset.md §24.3) ═══
// Membuang register beserta riwayatnya. Khusus Admin (`bolehBatalkanFinal`, diperiksa route DAN di sini).
// Urutan kunci: `bba_aset_impor` (antre dengan Impor KIB) → rencana yang menjadikannya sasaran → register,
// urut id. Rencana dikunci LEBIH DULU karena Simpan rencana mengunci rencananya lalu membaca asetnya.
import { sql, queryMany, withTransaction, sqlInt, escapeLike, type Penanya } from '@/lib/data/db';
import { acquireBludLock } from '@/lib/data/locks';
import { bolehBatalkanFinal } from '@/lib/constants';
import { pastikanBukti } from '@/lib/data/bba-bukti';
import { ringkasHapus, alasanTolakHapus, type SaringanHapus, type AsetHapus, type RingkasHapus } from '@/lib/bba/hapus-permanen';
import type { RujukanAset } from '@/lib/bba/koreksi';
import type { Golongan } from '@/lib/bba/kib';

export class HapusPermanenError extends Error {
  constructor(public kode: string, pesan: string, public ringkas?: RingkasHapus) { super(pesan); this.name = 'HapusPermanenError'; }
}

export type SasaranHapus = { ids: number[] } | { saringan: SaringanHapus };
export interface HapusPermanenInput { sasaran: SasaranHapus; alasan: string; jumlah_diketik: number; lepas_tautan: boolean }

const POTONG = 1000;
const potong = <T,>(xs: T[]) => Array.from({ length: Math.ceil(xs.length / POTONG) }, (_, i) => xs.slice(i * POTONG, (i + 1) * POTONG));

function whereHapus(f: SaringanHapus): ReturnType<typeof sql> {
  let w = sql`WHERE 1 = 1`;
  if (f.golongan) w = sql`${w} AND a.golongan = ${f.golongan}`;
  if (f.tahun) w = sql`${w} AND a.tahun_perolehan = ${f.tahun}`;
  if (f.status) w = sql`${w} AND a.status = ${f.status}`;
  // Cermin `lahirDiPrima` (lib/bba/aset.ts).
  if (f.asal === 'PENERIMAAN') w = sql`${w} AND a.penerimaan_id IS NOT NULL`;
  else if (f.asal === 'BERKAS') w = sql`${w} AND a.penerimaan_id IS NULL`;
  if (f.berkas) w = sql`${w} AND a.id IN (SELECT r.aset_id FROM bba_aset_riwayat r WHERE r.jenis = 'IMPOR' AND r.sebelum IS NULL AND r.catatan = ${f.berkas})`;
  if (f.q?.trim()) {
    const p = `%${escapeLike(f.q.trim())}%`;
    w = sql`${w} AND (a.nama LIKE ${p} OR a.nama_resmi LIKE ${p} OR a.kode_barang LIKE ${p} OR a.register LIKE ${p} OR a.keterangan LIKE ${p})`;
  }
  return w;
}

const KOLOM = sql`a.id, a.golongan, a.kode_barang, a.register, a.nama_resmi, a.nama, a.tahun_perolehan, a.harga, a.status, a.penerimaan_id`;

export interface BarisHapus extends AsetHapus { kode_barang: string | null; tahun_perolehan: number | null; lokasi_nama: string | null }

function petakan(r: Record<string, unknown>): BarisHapus {
  return {
    id: Number(r.id), golongan: r.golongan as Golongan, kode_barang: (r.kode_barang as string | null) ?? null, register: (r.register as string | null) ?? null,
    nama_resmi: String(r.nama_resmi ?? ''), nama: (r.nama as string | null) ?? null,
    tahun_perolehan: r.tahun_perolehan == null ? null : Number(r.tahun_perolehan), harga: Number(r.harga ?? 0),
    status: (r.status as 'AKTIF' | 'DIHAPUS') ?? 'AKTIF', penerimaan_id: r.penerimaan_id == null ? null : Number(r.penerimaan_id),
    lokasi_nama: (r.lokasi_nama as string | null) ?? null,
  };
}

export const BATAS_DAFTAR_HAPUS = 300;

export interface DaftarHapus {
  baris: BarisHapus[];
  terpotong: boolean;
  jumlah: number;
  nilai: number;
  perGolongan: { golongan: Golongan; jumlah: number; nilai: number }[];
  /** Berkas impor yang pernah melahirkan register — pilihan saringan "masuk lewat berkas". */
  berkas: { catatan: string; jumlah: number; terakhir: string }[];
  /** Seluruh buku, tanpa saringan — angka di tombol "Seluruh Buku Aset". */
  seluruh: number;
}

export async function daftarHapus(f: SaringanHapus): Promise<DaftarHapus> {
  const w = whereHapus(f);
  const [rows, agg, berkas, seluruh] = await Promise.all([
    queryMany<Record<string, unknown>>(sql`
      SELECT ${KOLOM}, l.nama AS lokasi_nama FROM bba_aset a LEFT JOIN bba_lokasi l ON l.id = a.lokasi_id
      ${w} ORDER BY a.golongan, a.kode_barang, a.register, a.id LIMIT ${sqlInt(BATAS_DAFTAR_HAPUS + 1)}
    `),
    queryMany<{ golongan: Golongan; n: number; nilai: number }>(sql`SELECT a.golongan, COUNT(*) AS n, COALESCE(SUM(a.harga), 0) AS nilai FROM bba_aset a ${w} GROUP BY a.golongan ORDER BY a.golongan`),
    queryMany<{ catatan: string; n: number; terakhir: string }>(sql`
      SELECT r.catatan, COUNT(*) AS n, DATE_FORMAT(MAX(r.dicatat_pada), '%Y-%m-%d %H:%i') AS terakhir
      FROM bba_aset_riwayat r WHERE r.jenis = 'IMPOR' AND r.sebelum IS NULL AND r.catatan IS NOT NULL
      GROUP BY r.catatan ORDER BY MAX(r.dicatat_pada) DESC LIMIT 100
    `),
    queryMany<{ n: number }>(sql`SELECT COUNT(*) AS n FROM bba_aset`),
  ]);
  const perGolongan = agg.map(a => ({ golongan: a.golongan, jumlah: Number(a.n), nilai: Number(a.nilai) }));
  return {
    baris: rows.slice(0, BATAS_DAFTAR_HAPUS).map(petakan), terpotong: rows.length > BATAS_DAFTAR_HAPUS,
    jumlah: perGolongan.reduce((s, g) => s + g.jumlah, 0), nilai: perGolongan.reduce((s, g) => s + g.nilai, 0), perGolongan,
    berkas: berkas.map(b => ({ catatan: String(b.catatan), jumlah: Number(b.n), terakhir: String(b.terakhir ?? '') })),
    seluruh: Number(seluruh[0]?.n ?? 0),
  };
}

async function idSasaran(q: Penanya, s: SasaranHapus): Promise<number[]> {
  if ('ids' in s) return [...new Set(s.ids)].sort((a, b) => a - b);
  const rows = await q`SELECT a.id FROM bba_aset a ${whereHapus(s.saringan)} ORDER BY a.id` as Array<{ id: number }>;
  return rows.map(r => Number(r.id));
}

async function bacaRujukan(q: Penanya, ids: number[]): Promise<{ peta: Map<number, RujukanAset>; rencana: number[] }> {
  const peta = new Map<number, RujukanAset>();
  const rencana = new Set<number>();
  const ambil = (id: number) => { let r = peta.get(id); if (!r) { r = { sasaran: [], gedung: [] }; peta.set(id, r); } return r; };
  for (const bagian of potong(ids)) {
    const sasaran = await q`
      SELECT ra.aset_id, ra.rencana_id, b.canonical_id, b.tahun_anggaran
      FROM bba_rencana_aset ra JOIN buku_besar_aset b ON b.id = ra.rencana_id WHERE ra.aset_id IN (${bagian})
    ` as Array<{ aset_id: number; rencana_id: number; canonical_id: string; tahun_anggaran: number }>;
    for (const s of sasaran) { ambil(Number(s.aset_id)).sasaran.push(`${s.canonical_id} (${s.tahun_anggaran})`); rencana.add(Number(s.rencana_id)); }
    const gedung = await q`SELECT gedung_aset_id, nama FROM bba_lokasi WHERE gedung_aset_id IN (${bagian})` as Array<{ gedung_aset_id: number; nama: string }>;
    for (const g of gedung) ambil(Number(g.gedung_aset_id)).gedung.push(String(g.nama));
  }
  return { peta, rencana: [...rencana].sort((a, b) => a - b) };
}

async function bacaBaris(q: Penanya, ids: number[], kunci: boolean): Promise<AsetHapus[]> {
  const hasil: AsetHapus[] = [];
  for (const bagian of potong(ids)) {
    const rows = await q`SELECT ${KOLOM} FROM bba_aset a WHERE a.id IN (${bagian}) ORDER BY a.id ${kunci ? sql`FOR UPDATE` : sql``}` as Record<string, unknown>[];
    hasil.push(...rows.map(petakan));
  }
  return hasil;
}

/** Tanpa menulis: jumlah, nilai, dan apa saja yang ikut terdampak. */
export async function pratinjauHapus(sasaran: SasaranHapus): Promise<RingkasHapus> {
  const ids = await idSasaran(sql, sasaran);
  if (ids.length === 0) return ringkasHapus([]);
  const [rows, rujukan] = await Promise.all([bacaBaris(sql, ids, false), bacaRujukan(sql, ids)]);
  return ringkasHapus(rows, rujukan.peta);
}

export interface HasilHapusPermanen { ringkas: RingkasHapus; lepasSasaran: number; lepasGedung: number; idAwal: number; idAkhir: number }

export async function hapusPermanen(input: HapusPermanenInput, userId: number, role: string): Promise<HasilHapusPermanen> {
  if (!bolehBatalkanFinal(role)) throw new HapusPermanenError('KHUSUS_ADMIN', 'Hapus permanen hanya oleh Admin.');
  return withTransaction(async ({ tx }) => {
    await acquireBludLock(tx, 'bba_aset_impor', 'semua');
    await pastikanBukti(tx, userId);
    const ids = await idSasaran(tx, input.sasaran);
    const awal = ids.length ? await bacaRujukan(tx, ids) : { peta: new Map<number, RujukanAset>(), rencana: [] };
    if (awal.rencana.length) await tx`SELECT id FROM buku_besar_aset WHERE id IN (${awal.rencana}) ORDER BY id FOR UPDATE`;
    const rows = await bacaBaris(tx, ids, true);
    const kini = rows.length ? await bacaRujukan(tx, rows.map(r => r.id)) : awal;
    const ringkas = ringkasHapus(rows, kini.peta);
    const tolak = alasanTolakHapus(ringkas, input);
    if (tolak) throw new HapusPermanenError(tolak.kode, tolak.pesan, ringkas);
    // Rencana yang menautkan diri SESUDAH kunci rencana diambil belum terkunci — ulangi, jangan menulis di atasnya.
    const terkunci = new Set(awal.rencana);
    if (kini.rencana.some(id => !terkunci.has(id))) throw new HapusPermanenError('JUMLAH_BEDA', 'Tautan rencana berubah saat diproses. Ulangi dari pratinjau.', ringkas);

    const hapusIds = rows.map(r => r.id);
    let lepasSasaran = 0, lepasGedung = 0;
    if (ringkas.dirujuk.length) {
      for (const bagian of potong(hapusIds)) {
        // L74: hasil tulis lewat `tx` = larik berisi satu { affectedRows }.
        const s = await tx`DELETE FROM bba_rencana_aset WHERE aset_id IN (${bagian})` as Array<{ affectedRows?: number }>;
        const g = await tx`UPDATE bba_lokasi SET gedung_aset_id = NULL WHERE gedung_aset_id IN (${bagian})` as Array<{ affectedRows?: number }>;
        lepasSasaran += Number(s[0]?.affectedRows ?? 0); lepasGedung += Number(g[0]?.affectedRows ?? 0);
      }
      // Tab rencana yang terbuka memegang daftar sasaran lama — angka kuncinya dinaikkan supaya ia ditolak, bukan menulis balik.
      if (kini.rencana.length) await tx`UPDATE buku_besar_aset SET version = version + 1 WHERE id IN (${kini.rencana})`;
    }
    for (const bagian of potong(hapusIds)) await tx`DELETE FROM bba_aset WHERE id IN (${bagian})`;
    return { ringkas, lepasSasaran, lepasGedung, idAwal: hapusIds[0], idAkhir: hapusIds[hapusIds.length - 1] };
  });
}
