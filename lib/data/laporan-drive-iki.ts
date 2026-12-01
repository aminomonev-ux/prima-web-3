// lib/data/laporan-drive-iki.ts — penyedia laporan modul IKI ke Drive (CONCEPT-drive-laporan-modul §3).
// Satu Excel per dokumen, DRAFT & FINAL (keputusan pemilik butir 1), di IKI/<tahun>/<Murni|Perubahan>/.
// Isi = `getDokumen` → `buildIkiWorkbook`, persis jalur Unduh Excel & zip di layar IKI (L78).
import { sql, queryMany } from '@/lib/data/db';
import { getDokumen } from '@/lib/data/iki';
import { buildIkiWorkbook } from '@/lib/iki/export-excel';
import { alasanTakBisaCetak } from '@/lib/iki/layout';
import { namaFolderAman } from '@/lib/shared/arsip-folder';
import { segmenTahun, tahunDisalin, type BerkasLaporan } from '@/lib/shared/laporan-drive';
import type { IsiLaporan, PenyediaLaporan } from '@/lib/data/laporan-drive';

const LABEL_JENIS = { MURNI: 'Murni', PERUBAHAN: 'Perubahan' } as const;

export const penyediaIki: PenyediaLaporan = {
  async daftar(tahunIni) {
    const rows = await queryMany<{ id: number; tahun: string; jenis: 'MURNI' | 'PERUBAHAN'; nama: string; jabatan: string; status: string; version: number; diubah: string | null }>(sql`
      SELECT id, tahun, jenis, nama, jabatan, status, version, DATE_FORMAT(updated_at, '%Y-%m-%d %H:%i:%s') AS diubah
        FROM iki_dokumen ORDER BY tahun, jenis, jabatan, id`);
    const daftar: BerkasLaporan[] = [];
    for (const r of rows) {
      const tahun = Number(r.tahun);
      if (!Number.isInteger(tahun) || !tahunDisalin(tahun, tahunIni)) continue;
      daftar.push({
        kunci: `iki:${r.id}`, modul: 'iki', jenis: 'xlsx', tahun,
        jalur: [segmenTahun('iki', tahun), { kunci: `laporan:iki:${tahun}:${r.jenis}`, nama: LABEL_JENIS[r.jenis] }],
        nama: `${namaFolderAman(r.jabatan)} - ${namaFolderAman(r.nama)}.xlsx`,
        jejak: `${r.version}:${r.status}:${r.diubah ?? ''}`,
      });
    }
    return daftar;
  },

  async tulis(b): Promise<IsiLaporan> {
    const doc = await getDokumen(Number(b.kunci.split(':')[1]));
    if (!doc) throw new Error('Dokumen IKI tidak ditemukan.');
    const alasan = alasanTakBisaCetak(doc);
    if (alasan) return { lewat: `belum bisa dicetak — ${alasan}` };
    return { wb: await buildIkiWorkbook(doc, doc.tahun) };
  },
};
