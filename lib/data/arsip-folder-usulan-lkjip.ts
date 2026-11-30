// lib/data/arsip-folder-usulan-lkjip.ts — penyedia klaim arsip lampiran Usulan & LKJIP (CONCEPT-bba-penawaran-master §5.2, Tahap H).
//   05 Lampiran Usulan/<tahun>/<no usulan> <sub bidang>/          — berkas item usulan (`usulan_items.file_url`)
//   02 LKJIP/<tahun> <judul>/Gambar/ · Arsip versi/                — gambar & grafik blok, arsip Word/PDF tiap Simpan Versi
import { sql, queryMany } from '@/lib/data/db';
import { berkasBlok } from '@/lib/lkjip/atur-gambar';
import { namaFolderAman, type Klaim, type Segmen } from '@/lib/shared/arsip-folder';

/** Id berkas dari `file_url` usulan — bentuk proxy `/api/upload/download?id=…`; tautan lain (situs luar) bukan berkas PRIMA. */
export function idDariFileUrl(url: string | null | undefined): string | null {
  const m = /^\/api\/upload\/download\?(?:[^#]*&)?id=([\w-]{10,128})(?:[&#]|$)/.exec(String(url ?? '').trim());
  return m ? m[1] : null;
}

export const jalurUsulan = (u: { id: number; tahun: string | null; no_usulan: string; sub_bidang: string }): Segmen[] => {
  const tahun = String(u.tahun ?? '').trim() || 'tanpa tahun';
  return [{ kunci: `usulan:tahun:${tahun}`, nama: namaFolderAman(tahun) }, { kunci: `usulan:${u.id}`, nama: namaFolderAman(`${u.no_usulan} ${u.sub_bidang}`) }];
};

export const jalurLkjip = (d: { id: number; tahun: number; judul: string }, bagian: 'gambar' | 'arsip'): Segmen[] => [
  { kunci: `lkjip:dok:${d.id}`, nama: namaFolderAman(`${d.tahun} ${d.judul}`) },
  bagian === 'gambar' ? { kunci: `lkjip:dok:${d.id}:gambar`, nama: 'Gambar' } : { kunci: `lkjip:dok:${d.id}:arsip`, nama: 'Arsip versi' },
];

export async function klaimArsipUsulan(): Promise<Klaim[]> {
  const rows = await queryMany<{ id: number; tahun: string | null; no_usulan: string; sub_bidang: string; file_url: string; nama_barang: string }>(sql`
    SELECT h.id, h.tahun_anggaran AS tahun, h.no_usulan, h.sub_bidang, i.file_url, i.nama_barang
      FROM usulan_items i JOIN usulan_headers h ON h.id = i.usulan_id
     WHERE i.file_url LIKE '/api/upload/download?%'
     ORDER BY h.id, i.no_item`);
  return rows.flatMap(r => {
    const id = idDariFileUrl(r.file_url);
    return id ? [{ tujuan: 'usulan' as const, file_id: id, nama: `Lampiran ${r.nama_barang}`.slice(0, 200), jalur: jalurUsulan({ ...r, id: Number(r.id) }) }] : [];
  });
}

export async function klaimArsipLkjip(): Promise<Klaim[]> {
  const [blok, versi] = await Promise.all([
    queryMany<{ id: number; tahun: number; judul: string; tipe: string; payload: unknown }>(sql`
      SELECT d.id, d.tahun, d.judul, b.tipe, b.payload
        FROM lkjip_block b JOIN lkjip_section s ON s.id = b.section_id JOIN lkjip_dokumen d ON d.id = s.dokumen_id
       WHERE b.tipe IN ('GAMBAR', 'GRAFIK')
       ORDER BY d.id, s.id, b.id`),
    queryMany<{ id: number; tahun: number; judul: string; versi_no: number; drive_file_id: string | null; pdf_file_id: string | null }>(sql`
      SELECT d.id, d.tahun, d.judul, v.versi_no, v.drive_file_id, v.pdf_file_id
        FROM lkjip_versi v JOIN lkjip_dokumen d ON d.id = v.dokumen_id
       WHERE v.drive_file_id IS NOT NULL OR v.pdf_file_id IS NOT NULL
       ORDER BY d.id, v.versi_no`),
  ]);
  const dok = (r: { id: number; tahun: number; judul: string }) => ({ id: Number(r.id), tahun: Number(r.tahun), judul: r.judul });
  return [
    // Pembaca berkas blok WAJIB lewat `berkasBlok` (gambar tambahan ikut).
    ...blok.flatMap(b => berkasBlok(b.tipe, typeof b.payload === 'string' ? JSON.parse(b.payload) : b.payload)
      .map(f => ({ tujuan: 'lkjip' as const, file_id: f, nama: b.tipe === 'GRAFIK' ? 'Grafik' : 'Gambar', jalur: jalurLkjip(dok(b), 'gambar') }))),
    ...versi.flatMap(v => [[v.drive_file_id, 'Word'], [v.pdf_file_id, 'PDF']].filter(([f]) => !!f)
      .map(([f, j]) => ({ tujuan: 'lkjip_arsip' as const, file_id: f!, nama: `Versi ${v.versi_no} (${j})`, jalur: jalurLkjip(dok(v), 'arsip') }))),
  ];
}
