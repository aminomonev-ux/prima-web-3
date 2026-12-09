// ═══ PRIMA — BBA Buku Aset — bukti cadangan (CONCEPT-bba-buku-aset.md §24.2) ═══
// Modul daun (tidak mengimpor data layer BBA lain): dipakai `simpanImpor`, `hapusPermanen`, dan penyusun
// berkas cadangan. Bukti = sidik isi buku saat cadangan diunduh, disimpan per orang di app_config.
import { sql, queryOne, type Penanya, type TxSql } from '@/lib/data/db';
import { nilaiBukti, kunciBukti, PESAN_BUKTI, KODE_BUKTI } from '@/lib/bba/cadangan';

export class BuktiCadanganError extends Error {
  constructor(public kode: string, pesan: string) { super(pesan); this.name = 'BuktiCadanganError'; }
}

/** Berubah tiap kali ada register ditambah, diubah (angka kunci naik), atau dibuang. */
export async function sidikBukuAset(q: Penanya = sql): Promise<string> {
  const rows = await q`
    SELECT CONCAT(COUNT(*), ':', COALESCE(SUM(version), 0), ':', COALESCE(SUM(id), 0), ':', COALESCE(DATE_FORMAT(MAX(updated_at), '%Y%m%d%H%i%s'), '')) AS sidik
    FROM bba_aset
  ` as Array<{ sidik: string }>;
  return String(rows[0]?.sidik ?? '');
}

export async function catatBukti(userId: number, sidik: string): Promise<void> {
  await sql`
    INSERT INTO app_config (\`key\`, value) VALUES (${kunciBukti(userId)}, ${sidik})
    ON DUPLICATE KEY UPDATE value = VALUES(value)
  `;
}

/** Dipanggil di dalam transaksi tulis, SESUDAH kunci `bba_aset_impor` dipegang. */
export async function pastikanBukti(tx: TxSql, userId: number): Promise<void> {
  const rows = await tx`SELECT value FROM app_config WHERE \`key\` = ${kunciBukti(userId)} LIMIT 1` as Array<{ value: string | null }>;
  const nilai = nilaiBukti(rows[0]?.value, await sidikBukuAset(tx));
  if (nilai !== 'ADA') throw new BuktiCadanganError(KODE_BUKTI[nilai], PESAN_BUKTI[nilai]);
}

/** Untuk layar: tombol Simpan / Hapus menyala hanya bila cadangan terakhir orang ini masih cocok dengan isi buku. */
export async function buktiMasihBerlaku(userId: number): Promise<boolean> {
  const row = await queryOne<{ value: string | null }>(sql`SELECT value FROM app_config WHERE \`key\` = ${kunciBukti(userId)} LIMIT 1`);
  return nilaiBukti(row?.value, await sidikBukuAset()) === 'ADA';
}
