// lib/data/renaksi-rab-kait.ts — kait RAB di jalur tulis Renaksi yang sudah ada (ganti nama, hapus, impor).
// Konsep: docs/konsep/renaksi/CONCEPT-renaksi-rab.md §6. BERKAS DAUN (hanya tipe db): `rencana-aksi.ts` dan
// `import-data.ts` memanggilnya, sedangkan `renaksi-rab.ts` memanggil `rencana-aksi.ts` — lewat sini tidak melingkar.
// Semua fungsi menerima `tx`: dipanggil dari dalam transaksi yang sudah memegang `kunciTahunRenaksi` (L69-b).
import type { TxSql } from '@/lib/data/db';
import type { GantiNama } from '@/lib/renaksi/ganti-nama';

/** Sub kegiatan (atau impor) yang akan meninggalkan dokumen RAB tanpa sub kegiatannya. */
export class RaMasihPunyaRabError extends Error {
  constructor(public readonly jumlah: number, public readonly dokumen: string[]) {
    super(`Sub kegiatan ini masih punya ${jumlah} dokumen RAB (${dokumen.slice(0, 3).join(', ')}${jumlah > 3 ? ', …' : ''}). `
      + 'Hapus atau selesaikan dokumen RAB-nya dulu di menu RAB, baru hapus sub kegiatannya.');
    this.name = 'RaMasihPunyaRabError';
  }
}

export class RaRabJadiYatimError extends Error {
  constructor(public readonly dokumen: string[]) {
    super(`Impor ini membuat ${dokumen.length} dokumen RAB kehilangan sub kegiatannya: ${dokumen.slice(0, 5).join('; ')}${dokumen.length > 5 ? '; …' : ''}. `
      + 'Ganti nama sub kegiatannya lewat Data Entry lebih dulu, atau hapus dokumen RAB itu di menu RAB.');
    this.name = 'RaRabJadiYatimError';
  }
}

const labelDokumen = (r: { sub_kegiatan: unknown; judul: unknown }) =>
  String(r.judul ?? '') ? `${r.sub_kegiatan} — ${r.judul}` : String(r.sub_kegiatan);

/**
 * Ganti nama / pindah induk entitas Renaksi ikut menulis nama di dokumen RAB — lingkupnya cermin
 * `jalarkanGantiNama`. `version` dokumen TIDAK naik: Simpan RAB tidak pernah menulis ketiga nama ini, jadi tab
 * yang terbuka tidak bisa menulis balik nama lama.
 */
export async function jalarkanNamaRab(tx: TxSql, tahun: number, g: GantiNama): Promise<void> {
  if (g.level === 'program') {
    await tx`UPDATE renaksi_rab SET program = ${g.ke}, updated_at = updated_at WHERE tahun = ${tahun} AND program = ${g.dari}`;
  } else if (g.level === 'kegiatan') {
    await tx`
      UPDATE renaksi_rab SET kegiatan = ${g.ke}, program = ${g.indukBaru ?? g.induk ?? ''}, updated_at = updated_at
      WHERE tahun = ${tahun} AND kegiatan = ${g.dari} AND program = ${g.induk ?? ''}
    `;
  } else if (g.level === 'sub-kegiatan') {
    await tx`
      UPDATE renaksi_rab SET sub_kegiatan = ${g.ke}, kegiatan = ${g.indukBaru ?? g.induk ?? ''},
        program = ${g.indukProgramBaru ?? g.indukProgram ?? ''}, updated_at = updated_at
      WHERE tahun = ${tahun} AND sub_kegiatan = ${g.dari} AND kegiatan = ${g.induk ?? ''} AND program = ${g.indukProgram ?? ''}
    `;
  }
}

/** Dokumen RAB milik satu entitas sub kegiatan. */
export async function rabMilikSub(
  tx: TxSql, tahun: number, s: { program: string; kegiatan: string | null; sub_kegiatan: string | null },
): Promise<string[]> {
  const rows = await tx`
    SELECT sub_kegiatan, judul FROM renaksi_rab
    WHERE tahun = ${tahun} AND program = ${s.program} AND kegiatan = ${s.kegiatan ?? ''} AND sub_kegiatan = ${s.sub_kegiatan ?? ''}
    ORDER BY id
  ` as { sub_kegiatan: string; judul: string }[];
  return rows.map(labelDokumen);
}

/** Dokumen RAB yang sub kegiatannya tidak ada (lagi) di Renaksi tahun itu: id → label. */
export async function rabYatim(tx: TxSql, tahun: number): Promise<Map<number, string>> {
  const rows = await tx`
    SELECT d.id, d.sub_kegiatan, d.judul FROM renaksi_rab d
    WHERE d.tahun = ${tahun} AND NOT EXISTS (
      SELECT 1 FROM rencana_aksi r
      WHERE r.tahun = d.tahun AND r.level = 'sub-kegiatan' AND r.program = d.program
        AND COALESCE(r.kegiatan, '') = d.kegiatan AND COALESCE(r.sub_kegiatan, '') = d.sub_kegiatan
    )
    ORDER BY d.id
  ` as { id: number; sub_kegiatan: string; judul: string }[];
  return new Map(rows.map(r => [Number(r.id), labelDokumen(r)]));
}

/**
 * Dipanggil sesudah semua tulisan impor: dokumen yang BARU menjadi yatim oleh impor ini menggagalkannya (transaksi
 * digulung). Yang sudah yatim sebelumnya tidak dihitung — impor ini bukan sebabnya.
 */
export async function tolakRabJadiYatim(tx: TxSql, tahun: number, sebelum: ReadonlyMap<number, string>): Promise<void> {
  const baru = [...(await rabYatim(tx, tahun))].filter(([id]) => !sebelum.has(id)).map(([, label]) => label);
  if (baru.length) throw new RaRabJadiYatimError(baru);
}

/**
 * Duplikasi Tahun "ikut salin RAB" (konsep §6, §21). Dipanggil SESUDAH baris Renaksi tahun tujuan tersalin, di transaksi
 * yang memegang kunci tahun tujuan. Salinannya DRAFT, jenis MURNI, pagu dokumen DIKOSONGKAN (pagu tahun baru belum tentu
 * sama). Dari dua dokumen satu sub kegiatan + judul (Murni dan Perubahan) yang diambil Perubahan — rencana terakhirnya.
 * Tidak disalin: dokumen yang sub kegiatannya tidak ada di tahun tujuan, dan yang kembarannya sudah ada di sana.
 */
// Kunci peta lokal — berkas ini sengaja DAUN (lihat kepala berkas), jadi tidak mengimpor `lib/renaksi/rab`.
const kunciSub = (program: string, kegiatan: string, sub: string) => `${program}\u0000${kegiatan}\u0000${sub}`;

export async function salinRabTahun(tx: TxSql, fromTahun: number, toTahun: number, userId: number): Promise<{ dokumen: number; baris: number; dilewati: number }> {
  const asal = await tx`
    SELECT id, program, kegiatan, sub_kegiatan, judul, jenis FROM renaksi_rab WHERE tahun = ${fromTahun} ORDER BY id
  ` as { id: number; program: string; kegiatan: string; sub_kegiatan: string; judul: string; jenis: string }[];
  if (!asal.length) return { dokumen: 0, baris: 0, dilewati: 0 };
  const sub = new Set((await tx`
    SELECT DISTINCT program, COALESCE(kegiatan, '') AS kegiatan, COALESCE(sub_kegiatan, '') AS sub_kegiatan
    FROM rencana_aksi WHERE tahun = ${toTahun} AND level = 'sub-kegiatan'
  ` as { program: string; kegiatan: string; sub_kegiatan: string }[]).map(r => kunciSub(r.program, r.kegiatan, r.sub_kegiatan)));
  const kunci = (r: { program: string; kegiatan: string; sub_kegiatan: string; judul: string }) => `${kunciSub(r.program, r.kegiatan, r.sub_kegiatan)}\u0000${r.judul}`;
  const sudahAda = new Set((await tx`
    SELECT program, kegiatan, sub_kegiatan, judul FROM renaksi_rab WHERE tahun = ${toTahun} AND jenis = 'MURNI'
  ` as { program: string; kegiatan: string; sub_kegiatan: string; judul: string }[]).map(kunci));

  const pilih = new Map<string, { id: number; jenis: string }>();
  for (const d of asal) {
    if (!sub.has(kunciSub(d.program, d.kegiatan, d.sub_kegiatan)) || sudahAda.has(kunci(d))) continue;
    const ada = pilih.get(kunci(d));
    if (!ada || (d.jenis === 'PERUBAHAN' && ada.jenis !== 'PERUBAHAN')) pilih.set(kunci(d), { id: Number(d.id), jenis: d.jenis });
  }
  const ids = [...pilih.values()].map(p => p.id);
  if (!ids.length) return { dokumen: 0, baris: 0, dilewati: asal.length };

  const dok = await tx`
    INSERT INTO renaksi_rab (tahun, program, kegiatan, sub_kegiatan, judul, jenis, sumber, pagu, status, catatan, version, created_by, updated_by)
    SELECT ${toTahun}, program, kegiatan, sub_kegiatan, judul, 'MURNI', sumber, NULL, 'DRAFT', catatan, 0, ${userId}, ${userId}
    FROM renaksi_rab WHERE id IN (${ids}) ORDER BY id
  ` as unknown as Array<{ affectedRows?: number }>;
  // Pasangan asal → salinan lewat nama + judul: di tahun tujuan tiap (sub kegiatan, judul) Murni tunggal — yang
  // kembarannya sudah ada tadi dilewati, jadi yang cocok di sini pasti salinan yang baru dibuat.
  const baris = await tx`
    INSERT INTO renaksi_rab_baris (rab_id, urutan, uid, tipe, tingkat, uraian, rekening_kode, rekening_nama, koefisien, volume, satuan, harga_satuan, jumlah, keterangan)
    SELECT baru.id, b.urutan, b.uid, b.tipe, b.tingkat, b.uraian, b.rekening_kode, b.rekening_nama, b.koefisien, b.volume, b.satuan, b.harga_satuan, b.jumlah, b.keterangan
    FROM renaksi_rab_baris b
    JOIN renaksi_rab asal ON asal.id = b.rab_id AND asal.id IN (${ids})
    JOIN renaksi_rab baru ON baru.tahun = ${toTahun} AND baru.jenis = 'MURNI' AND baru.program = asal.program AND baru.kegiatan = asal.kegiatan
      AND baru.sub_kegiatan = asal.sub_kegiatan AND baru.judul = asal.judul
  ` as unknown as Array<{ affectedRows?: number }>;
  return { dokumen: dok[0]?.affectedRows ?? 0, baris: baris[0]?.affectedRows ?? 0, dilewati: asal.length - ids.length };
}
