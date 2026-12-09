// ═══ PRIMA — BBA Buku Aset — berkas cadangan (CONCEPT-bba-buku-aset.md §24.2) ═══
// Menyusun berkasnya lalu mencatat bukti (`bba-bukti.ts`). Sidik dibaca SEBELUM dan SESUDAH isi buku
// dibaca: berkas yang disusun selagi buku berubah tidak boleh jadi bukti cadangan.
import { tulisBukuCadangan } from '@/lib/bba/cadangan-excel';
import { NAMA_BERKAS_CADANGAN } from '@/lib/bba/cadangan';
import { tanggalHariIniWIB, waktuSekarangWIB } from '@/lib/shared/waktu-wib';
import { asetAktifLengkap, bacaPengaturanBba } from '@/lib/data/bba-aset';
import { sidikBukuAset, catatBukti } from '@/lib/data/bba-bukti';

export class CadanganBergeserError extends Error {
  constructor() { super('Buku Aset sedang diubah orang lain. Unduh cadangannya sekali lagi.'); this.name = 'CadanganBergeserError'; }
}

export interface BerkasCadangan { buffer: ArrayBuffer; nama: string; resmi: number; semua: number }

export async function susunCadangan(userId: number): Promise<BerkasCadangan> {
  const sidik = await sidikBukuAset();
  const [rows, pengaturan] = await Promise.all([asetAktifLengkap({ denganDihapus: true }), bacaPengaturanBba()]);
  if ((await sidikBukuAset()) !== sidik) throw new CadanganBergeserError();
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = 'PRIMA';
  const tanggal = tanggalHariIniWIB();
  const jam = waktuSekarangWIB().slice(11, 16);
  const { resmi, semua } = tulisBukuCadangan(wb, rows, pengaturan, tanggal, `${tanggal} ${jam} WIB`);
  const buffer = await wb.xlsx.writeBuffer() as ArrayBuffer;
  await catatBukti(userId, sidik);
  return { buffer, nama: NAMA_BERKAS_CADANGAN(tanggal, jam.replace(':', '')), resmi, semua };
}
