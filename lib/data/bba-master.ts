// ═══ PRIMA — BBA Master: Unduh, Impor, Kosongkan (CONCEPT-bba-master-pohon.md §5–§6) ═══
// Impor hanya MENAMBAH. Kosongkan khusus Admin dan butuh bukti unduhan Master dari isi yang sekarang (pola bukti
// cadangan Buku Aset, §24.2). Keduanya antre di kunci `bba_master` supaya rencananya dihitung dari isi yang tetap.
import { sql, queryMany, queryOne, withTransaction, bulkInsert, type Penanya, type TxSql } from '@/lib/data/db';
import { acquireBludLock } from '@/lib/data/locks';
import { bolehBatalkanFinal } from '@/lib/constants';
import { tanggalHariIniWIB, waktuSekarangWIB } from '@/lib/shared/waktu-wib';
import { nilaiBukti, PESAN_BUKTI, KODE_BUKTI } from '@/lib/bba/cadangan';
import {
  rencanaImporMaster, ringkasKosongkan, alasanTolakKosongkan, barangDitahan, kunciBuktiMaster, kunciRekening,
  type BarisMaster, type MasterAda, type PakaiBarang, type RencanaImporMaster, type RingkasKosongkan,
} from '@/lib/bba/master-data';
import { tulisBukuMaster, type BarisUnduhMaster } from '@/lib/bba/master-excel';
import { daftarKelompokKib } from '@/lib/data/buku-besar-aset';

export class MasterDitolakError extends Error {
  constructor(public kode: string, pesan: string, public masalah: string[] = [], public ringkas?: RingkasKosongkan) { super(pesan); this.name = 'MasterDitolakError'; }
}

const POTONG = 500;
const potong = <T,>(xs: T[]) => Array.from({ length: Math.ceil(xs.length / POTONG) }, (_, i) => xs.slice(i * POTONG, (i + 1) * POTONG));

/** Berubah tiap kali barang atau rekening ditambah, dihapus, diganti nama, atau dipindah rekeningnya. */
export async function sidikMaster(q: Penanya = sql): Promise<string> {
  const rows = await q`
    SELECT CONCAT(
      (SELECT COUNT(*) FROM bba_barang), ':', (SELECT COALESCE(SUM(id), 0) FROM bba_barang), ':',
      (SELECT COALESCE(SUM(CRC32(CONCAT(nama, '|', COALESCE(jenis_kategori_id, 0), '|', COALESCE(satuan, '')))), 0) FROM bba_barang), ':',
      (SELECT COUNT(*) FROM bba_kategori_aset), ':', (SELECT COALESCE(SUM(id), 0) FROM bba_kategori_aset), ':',
      (SELECT COALESCE(SUM(CRC32(CONCAT(nama, '|', COALESCE(kode_rekening, ''), '|', COALESCE(kelompok_kib, '')))), 0) FROM bba_kategori_aset)
    ) AS sidik
  ` as Array<{ sidik: string }>;
  return String(rows[0]?.sidik ?? '');
}

export async function buktiMasterBerlaku(userId: number): Promise<boolean> {
  const row = await queryOne<{ value: string | null }>(sql`SELECT value FROM app_config WHERE \`key\` = ${kunciBuktiMaster(userId)} LIMIT 1`);
  return nilaiBukti(row?.value, await sidikMaster()) === 'ADA';
}

// ─── Unduh ───────────────────────────────────────────────────────────────────

export async function barisUnduhMaster(): Promise<BarisUnduhMaster[]> {
  const [berRekening, tanpa] = await Promise.all([
    queryMany<Record<string, unknown>>(sql`
      SELECT i.nama AS jenis_belanja, k.kode_rekening, k.nama AS nama_rekening, k.kelompok_kib, g.nama AS barang, g.satuan
      FROM bba_kategori_aset k JOIN bba_kategori_induk i ON i.id = k.kategori_id LEFT JOIN bba_barang g ON g.jenis_kategori_id = k.id
      ORDER BY i.urutan, i.nama, k.kode_rekening, k.nama, g.nama
    `),
    queryMany<Record<string, unknown>>(sql`
      SELECT g.kategori AS jenis_belanja, g.kode_rekening, g.jenis_kategori AS nama_rekening, g.kelompok_kib, g.nama AS barang, g.satuan
      FROM bba_barang g WHERE g.jenis_kategori_id IS NULL ORDER BY g.nama
    `),
  ]);
  const t = (v: unknown) => (v == null ? '' : String(v));
  return [...berRekening, ...tanpa].map(r => ({
    jenis_belanja: t(r.jenis_belanja), kode_rekening: t(r.kode_rekening), nama_rekening: t(r.nama_rekening),
    kelompok_kib: t(r.kelompok_kib), barang: t(r.barang), satuan: t(r.satuan),
  }));
}

export async function bukuMaster(userId: number): Promise<{ buffer: ArrayBuffer; nama: string; baris: number }> {
  const sidik = await sidikMaster();
  const rows = await barisUnduhMaster();
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = 'PRIMA';
  const tanggal = tanggalHariIniWIB(), jam = waktuSekarangWIB().slice(11, 16);
  tulisBukuMaster(wb, rows, `${tanggal} ${jam} WIB`);
  const buffer = await wb.xlsx.writeBuffer() as ArrayBuffer;
  // Bukti hanya bila isi Master tidak bergeser selagi berkasnya disusun.
  if ((await sidikMaster()) === sidik) {
    await sql`INSERT INTO app_config (\`key\`, value) VALUES (${kunciBuktiMaster(userId)}, ${sidik}) ON DUPLICATE KEY UPDATE value = VALUES(value)`;
  }
  return { buffer, nama: `Master-BBA-${tanggal}-${jam.replace(':', '')}.xlsx`, baris: rows.length };
}

// ─── Impor ───────────────────────────────────────────────────────────────────

type JenisAda = MasterAda['jenis'][number] & { kategori: string; kelompok_kib: string | null };

async function bacaMasterAda(q: Penanya): Promise<Omit<MasterAda, 'jenis'> & { jenis: JenisAda[] }> {
  const [induk, jenis, barang, kelompok] = await Promise.all([
    q`SELECT id, nama FROM bba_kategori_induk` as PromiseLike<Array<{ id: number; nama: string }>>,
    q`SELECT k.id, k.kategori_id, i.nama AS kategori, k.nama, k.kode_rekening, k.kelompok_kib
      FROM bba_kategori_aset k JOIN bba_kategori_induk i ON i.id = k.kategori_id` as PromiseLike<Array<Record<string, unknown>>>,
    q`SELECT id, nama FROM bba_barang` as PromiseLike<Array<{ id: number; nama: string }>>,
    daftarKelompokKib(q),
  ]);
  return {
    induk: induk.map(i => ({ id: Number(i.id), nama: String(i.nama) })),
    jenis: jenis.map(j => ({
      id: Number(j.id), kategori_id: Number(j.kategori_id), kategori: String(j.kategori ?? ''), nama: String(j.nama ?? ''),
      kode_rekening: (j.kode_rekening as string | null) ?? null, kelompok_kib: (j.kelompok_kib as string | null) ?? null,
    })),
    barang: barang.map(b => ({ id: Number(b.id), nama: String(b.nama) })),
    kelompok,
  };
}

export interface RingkasImporMaster {
  rekening: number; barang: number; rekeningAda: number; barangAda: number; masalah: string[]; peringatan: string[];
  contohRekening: string[]; contohBarang: string[];
}

function ringkasImpor(r: RencanaImporMaster): RingkasImporMaster {
  return {
    rekening: r.rekening.length, barang: r.barang.length, rekeningAda: r.rekeningAda, barangAda: r.barangAda, masalah: r.masalah, peringatan: r.peringatan,
    contohRekening: r.rekening.slice(0, 12).map(x => `${x.kode_rekening ? `${x.kode_rekening} ` : ''}${x.nama}${x.kelompok_kib ? ` · ${x.kelompok_kib}` : ''}`),
    contohBarang: r.barang.slice(0, 12).map(x => x.nama),
  };
}

export async function pratinjauImporMaster(baris: readonly BarisMaster[]): Promise<RingkasImporMaster> {
  return ringkasImpor(rencanaImporMaster(await bacaMasterAda(sql), baris));
}

export async function imporMaster(baris: readonly BarisMaster[], userId: number): Promise<RingkasImporMaster> {
  return withTransaction(async ({ tx, conn }) => {
    await acquireBludLock(tx, 'bba_master', 'semua');
    const ada = await bacaMasterAda(tx);
    const r = rencanaImporMaster(ada, baris);
    if (r.masalah.length) throw new MasterDitolakError('BERKAS_BERMASALAH', 'Berkas belum bisa diimpor.', r.masalah);

    const idRekening = new Map<string, JenisAda>();
    if (r.rekening.length) {
      const [mx] = await tx`SELECT COALESCE(MAX(id), 0) AS id, COALESCE(MAX(urutan), 0) AS urutan FROM bba_kategori_aset` as Array<{ id: number; urutan: number }>;
      for (const bagian of potong(r.rekening.map((x, i) => [x.kategori_id, x.nama, x.kode_rekening, x.kelompok_kib, Number(mx.urutan) + i + 1]))) {
        await bulkInsert('bba_kategori_aset', ['kategori_id', 'nama', 'kode_rekening', 'kelompok_kib', 'urutan'], bagian, conn);
      }
      // Id dibaca balik lewat kuncinya — AUTO_INCREMENT borongan tidak dijamin berurutan sama dengan urutan kirim.
      const baru = await tx`
        SELECT k.id, k.kategori_id, i.nama AS kategori, k.nama, k.kode_rekening, k.kelompok_kib
        FROM bba_kategori_aset k JOIN bba_kategori_induk i ON i.id = k.kategori_id WHERE k.id > ${Number(mx.id)}
      ` as Array<Record<string, unknown>>;
      for (const j of baru) {
        const jenis: JenisAda = {
          id: Number(j.id), kategori_id: Number(j.kategori_id), kategori: String(j.kategori ?? ''), nama: String(j.nama ?? ''),
          kode_rekening: (j.kode_rekening as string | null) ?? null, kelompok_kib: (j.kelompok_kib as string | null) ?? null,
        };
        idRekening.set(kunciRekening(jenis.kategori_id, jenis.kode_rekening ?? '', jenis.nama), jenis);
      }
    }
    const jenisAda = new Map(ada.jenis.map(j => [j.id, j]));
    for (const bagian of potong(r.barang)) {
      await bulkInsert('bba_barang', ['nama', 'kategori_id', 'jenis_kategori_id', 'kategori', 'jenis_kategori', 'kode_rekening', 'kelompok_kib', 'satuan', 'created_by'], bagian.map(b => {
        const j = b.rekening_kunci ? idRekening.get(b.rekening_kunci) : b.rekening_id ? jenisAda.get(b.rekening_id) : undefined;
        return [b.nama, j?.kategori_id ?? null, j?.id ?? null, j?.kategori ?? null, j?.nama ?? null, j?.kode_rekening ?? null, j?.kelompok_kib ?? null, b.satuan, userId];
      }), conn);
    }
    return ringkasImpor(r);
  });
}

// ─── Kosongkan ───────────────────────────────────────────────────────────────

async function pakaiBarang(q: Penanya, kunci: boolean): Promise<PakaiBarang[]> {
  // Kunci barisnya DULU, baru pemakainya dihitung: Simpan rencana/penawaran memegang barangnya FOR SHARE dan menunggu.
  if (kunci) await q`SELECT id FROM bba_barang ORDER BY id FOR UPDATE`;
  const rows = await q`
    SELECT g.id, g.nama,
           (SELECT COUNT(*) FROM buku_besar_aset b WHERE b.barang_id = g.id) AS rencana,
           (SELECT COUNT(*) FROM bba_aset a WHERE a.barang_id = g.id) AS aset,
           (SELECT COUNT(*) FROM bba_eksisting e WHERE e.barang_id = g.id) AS pendataan,
           (SELECT COUNT(*) FROM bba_penawaran_item p WHERE p.barang_id = g.id) AS penawaran
    FROM bba_barang g ORDER BY g.nama
  ` as Array<Record<string, unknown>>;
  return rows.map(r => ({ id: Number(r.id), nama: String(r.nama ?? ''), rencana: Number(r.rencana ?? 0), aset: Number(r.aset ?? 0), pendataan: Number(r.pendataan ?? 0), penawaran: Number(r.penawaran ?? 0) }));
}

const jumlahRekening = async (q: Penanya) => Number(((await q`SELECT COUNT(*) AS n FROM bba_kategori_aset`) as Array<{ n: number }>)[0]?.n ?? 0);

export interface PilihKosongkan { barang: boolean; rekening: boolean }

export async function pratinjauKosongkan(pilih: PilihKosongkan): Promise<RingkasKosongkan> {
  return ringkasKosongkan(pilih, pilih.barang ? await pakaiBarang(sql, false) : [], pilih.rekening ? await jumlahRekening(sql) : 0);
}

export async function kosongkanMaster(
  input: PilihKosongkan & { alasan: string; jumlah_diketik: number }, userId: number, role: string,
): Promise<RingkasKosongkan> {
  if (!bolehBatalkanFinal(role)) throw new MasterDitolakError('KHUSUS_ADMIN', 'Kosongkan Master hanya oleh Admin.');
  return withTransaction(({ tx }) => kosongkanMasterDi(tx, input, userId));
}

/** Badan Kosongkan pada transaksi pemanggil — uji menjalankannya di transaksi yang dibatalkan, supaya Master sungguhan tidak ikut terhapus. */
export async function kosongkanMasterDi(tx: TxSql, input: PilihKosongkan & { alasan: string; jumlah_diketik: number }, userId: number): Promise<RingkasKosongkan> {
  {
    await acquireBludLock(tx, 'bba_master', 'semua');
    const bukti = await tx`SELECT value FROM app_config WHERE \`key\` = ${kunciBuktiMaster(userId)} LIMIT 1` as Array<{ value: string | null }>;
    const nilai = nilaiBukti(bukti[0]?.value, await sidikMaster(tx));
    if (nilai !== 'ADA') {
      throw new MasterDitolakError(KODE_BUKTI[nilai], nilai === 'BASI' ? 'Isi Master berubah sejak berkasnya diunduh. Unduh Master lagi, lalu ulangi.' : PESAN_BUKTI.TIDAK_ADA.replace('cadangan Excel', 'Master (Excel)'));
    }
    const barang = input.barang ? await pakaiBarang(tx, true) : [];
    const ringkas = ringkasKosongkan(input, barang, input.rekening ? await jumlahRekening(tx) : 0);
    const tolak = alasanTolakKosongkan(ringkas, input);
    if (tolak) throw new MasterDitolakError(tolak.kode, tolak.pesan, [], ringkas);

    if (input.barang) {
      for (const bagian of potong(barang.filter(b => !barangDitahan(b)).map(b => b.id))) {
        // Nama barang yang tertulis di surat tetap; statusnya jadi "belum ditautkan" (CONCEPT-bba-penawaran-matriks §3).
        await tx`UPDATE bba_penawaran_item SET barang_id = NULL WHERE barang_id IN (${bagian})`;
        await tx`DELETE FROM bba_barang WHERE id IN (${bagian})`;
      }
    }
    if (input.rekening) {
      // Pemakainya tetap menyimpan nama dan kode rekeningnya sebagai teks; yang dilepas hanya id-nya (pola `lepasTautanKategori`).
      await tx`UPDATE buku_besar_aset SET jenis_kategori_id = NULL, updated_at = updated_at WHERE jenis_kategori_id IS NOT NULL`;
      await tx`UPDATE bba_barang SET jenis_kategori_id = NULL WHERE jenis_kategori_id IS NOT NULL`;
      await tx`UPDATE bba_penawaran SET jenis_kategori_id = NULL, updated_at = updated_at WHERE jenis_kategori_id IS NOT NULL`;
      await tx`DELETE FROM bba_kategori_aset`;
    }
    return ringkas;
  }
}
