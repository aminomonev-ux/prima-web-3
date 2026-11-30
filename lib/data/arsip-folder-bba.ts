// lib/data/arsip-folder-bba.ts — penyedia klaim arsip lampiran Buku Besar Aset (CONCEPT-bba-penawaran-master §5.2, Tahap G).
// Urutan = prioritas pemilik: surat penawaran (asal berkasnya) → rencana (referensi yang menyalin lampiran surat dapat
// PINTASAN) → buku aset. Folder bersusun:
//   04 Buku Besar Aset/Penawaran/<Rekanan>/<tgl> <nomor>/ · Rencana <tahun>/<kode> <uraian>/ · Buku Aset/<gol>/<kode reg nama>/
import { sql, queryMany } from '@/lib/data/db';
import { kunciRekanan, rapikanNamaRekanan } from '@/lib/bba/penawaran';
import { NAMA_GOLONGAN, type Golongan } from '@/lib/bba/kib';
import { namaFolderAman, namaUnik, type Klaim, type Segmen } from '@/lib/shared/arsip-folder';

const AKAR_PENAWARAN: Segmen = { kunci: 'bba:penawaran', nama: 'Penawaran' };
const AKAR_ASET: Segmen = { kunci: 'bba:aset', nama: 'Buku Aset' };

type BarisSurat = { id: number; rekanan: string; nomor_surat: string | null; tgl: string; file_id: string; nama: string };

/** Folder surat: SETIAP surat subfolder (termasuk yang pertama) supaya susunan seragam saat surat kedua datang (§5.2). */
export function jalurSurat(surat: ReadonlyArray<Pick<BarisSurat, 'id' | 'rekanan' | 'nomor_surat' | 'tgl'>>): Map<number, Segmen[]> {
  const unik = new Map<number, Pick<BarisSurat, 'id' | 'rekanan' | 'nomor_surat' | 'tgl'>>();
  for (const s of surat) if (!unik.has(s.id)) unik.set(s.id, s);
  const daftar = [...unik.values()].sort((a, b) => a.id - b.id);
  // Nama folder rekanan = ejaan surat TERTUA (stabil); ejaan lain ("PT." / "PT") masuk folder yang sama.
  const namaRekanan = new Map<string, string>();
  for (const s of daftar) { const k = kunciRekanan(s.rekanan); if (!namaRekanan.has(k)) namaRekanan.set(k, rapikanNamaRekanan(s.rekanan)); }
  const namaSurat = namaUnik(daftar.map(s => ({ id: s.id, kelompok: kunciRekanan(s.rekanan), nama: namaFolderAman(`${s.tgl} ${s.nomor_surat?.trim() || 'tanpa nomor'}`) })));
  return new Map(daftar.map(s => {
    const k = kunciRekanan(s.rekanan);
    return [s.id, [AKAR_PENAWARAN, { kunci: `bba:penawaran:rekanan:${k || 'tanpa-nama'}`, nama: namaFolderAman(namaRekanan.get(k)) }, { kunci: `bba:penawaran:surat:${s.id}`, nama: namaSurat.get(s.id)! }]];
  }));
}

export const jalurRencana = (r: { id: number; tahun: number; canonical_id: string; uraian: string }): Segmen[] =>
  [{ kunci: `bba:rencana:${r.tahun}`, nama: `Rencana ${r.tahun}` }, { kunci: `bba:rencana:item:${r.id}`, nama: namaFolderAman(`${r.canonical_id} ${r.uraian}`) }];

export const jalurAset = (a: { id: number; golongan: Golongan; kode_barang: string | null; register: string | null; nama: string }): Segmen[] =>
  [AKAR_ASET, { kunci: `bba:aset:gol:${a.golongan}`, nama: `${a.golongan} ${NAMA_GOLONGAN[a.golongan]}` },
    { kunci: `bba:aset:${a.id}`, nama: namaFolderAman([a.kode_barang, a.register, a.nama].filter(Boolean).join(' ')) }];

export async function klaimArsipBba(): Promise<Klaim[]> {
  const [surat, rencana, aset] = await Promise.all([
    queryMany<BarisSurat>(sql`
      SELECT p.id, p.rekanan, p.nomor_surat, DATE_FORMAT(p.tgl_surat, '%Y-%m-%d') AS tgl, l.file_id, l.nama
        FROM bba_penawaran p JOIN bba_penawaran_lampiran l ON l.penawaran_id = p.id
      UNION ALL
      SELECT p.id, p.rekanan, p.nomor_surat, DATE_FORMAT(p.tgl_surat, '%Y-%m-%d'), p.file_id, 'Surat penawaran'
        FROM bba_penawaran p
       WHERE p.file_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM bba_penawaran_lampiran l WHERE l.penawaran_id = p.id AND l.file_id = p.file_id)
       ORDER BY id`),
    queryMany<{ id: number; tahun: number; canonical_id: string; uraian: string; file_id: string; nama: string }>(sql`
      SELECT a.id, a.tahun_anggaran AS tahun, a.canonical_id, a.uraian, l.file_id, l.nama
        FROM bba_lampiran l JOIN buku_besar_aset a ON a.id = l.aset_id WHERE l.file_id IS NOT NULL
      UNION ALL
      SELECT a.id, a.tahun_anggaran, a.canonical_id, a.uraian, r.file_id, CONCAT('Referensi harga ', r.urutan)
        FROM bba_referensi_harga r JOIN buku_besar_aset a ON a.id = r.aset_id WHERE r.file_id IS NOT NULL
       ORDER BY id`),
    queryMany<{ id: number; golongan: Golongan; kode_barang: string | null; register: string | null; nama: string; file_id: string }>(sql`
      SELECT a.id, a.golongan, a.kode_barang, a.register, COALESCE(a.nama, a.nama_resmi) AS nama, w.file_id
        FROM bba_aset_riwayat w JOIN bba_aset a ON a.id = w.aset_id WHERE w.file_id IS NOT NULL
       ORDER BY a.id, w.id`),
  ]);
  const js = jalurSurat(surat);
  return [
    ...surat.map(s => ({ tujuan: 'bba' as const, file_id: s.file_id, nama: s.nama, jalur: js.get(Number(s.id))! })),
    ...rencana.map(r => ({ tujuan: 'bba' as const, file_id: r.file_id, nama: r.nama, jalur: jalurRencana({ ...r, id: Number(r.id), tahun: Number(r.tahun) }) })),
    ...aset.map(a => ({ tujuan: 'bba' as const, file_id: a.file_id, nama: 'Foto riwayat aset', jalur: jalurAset({ ...a, id: Number(a.id) }) })),
  ];
}

/** Folder catatan untuk tombol "Buka folder Drive" — kunci yang SAMA dengan penyedia. */
export const kunciFolderBba = {
  surat: (id: number) => `bba:penawaran:surat:${id}`,
  rencana: (id: number) => `bba:rencana:item:${id}`,
  aset: (id: number) => `bba:aset:${id}`,
} as const;
