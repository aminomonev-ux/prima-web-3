#!/usr/bin/env npx tsx
// scripts/test-kinerja-rekap-indikator.mts — agregasi & dokumen Rekap/Laporan per Indikator Renaksi (§10.3).
// Jalankan: npx tsx scripts/test-kinerja-rekap-indikator.mts
import { hitungRekapIndikator } from '../lib/kinerja/rekap-indikator';
import { dokRekapIndikator, dokLaporanIndikator, teksBarisPdf } from '../app/(dashboard)/kinerja/_exports';
import { DAFTAR_SUMBER } from '../lib/lkjip/sumber';
import { salinanKinerjaRekap, KOLOM_KINERJA_INDIKATOR } from '../lib/lkjip/sumber/kinerja-rekap';
import { templatDariSalinan, centangAwalSalinan } from '../lib/lkjip/salinan-modul';
import { bacaSalinan, htmlSalinan } from '../lib/lkjip/salinan-modul';
import type { IndikatorRenaksi, MasterSskRingkas } from '../lib/kinerja/indikator-renaksi';
import type { ItemSskAktif } from '../lib/kinerja/rekap';
import type { RealRow } from '../app/(dashboard)/kinerja/_types';

let lulus = 0;
const gagal: string[] = [];
function ok(nama: string, syarat: unknown, ket = '') {
  if (syarat) { lulus++; console.log(`  ok  ${nama}`); }
  else { gagal.push(nama); console.log(`FAIL  ${nama}${ket ? ' — ' + ket : ''}`); }
}

const IND: IndikatorRenaksi[] = [
  { id: 10, level: 'program', program: 'PROGRAM X', kegiatan: null, sub_kegiatan: null, indikator: 'Indikator Program X' },
  { id: 12, level: 'sub-kegiatan', program: 'PROGRAM X', kegiatan: 'Kegiatan A', sub_kegiatan: 'Sub A', indikator: 'Indikator Sub A' },
  { id: 20, level: 'program', program: 'PROGRAM Y', kegiatan: null, sub_kegiatan: null, indikator: 'Indikator Program Y' },
];
const SSK: MasterSskRingkas[] = [
  { id: 1, nama: 'Uraian A', program_ref: 'PROGRAM X', kegiatan_ref: 'Kegiatan A', subkegiatan_ref: 'Sub A', renaksi_indikator_id: 12 },
  { id: 2, nama: 'Uraian B', program_ref: 'PROGRAM X', kegiatan_ref: 'Kegiatan A', subkegiatan_ref: 'Sub A', renaksi_indikator_id: null },
  { id: 3, nama: 'Uraian C', program_ref: 'PROGRAM Y', kegiatan_ref: null, subkegiatan_ref: null, renaksi_indikator_id: 20 },
];
const items: ItemSskAktif[] = [
  { canonical_id: 'c1', program: 'PROGRAM X', kegiatan: 'Kegiatan A', subkegiatan: 'Sub A', uraian_ssk: 'Uraian A', uraian: 'Rek 1', pagu: 1000, months: null },
  { canonical_id: 'c2', program: 'PROGRAM X', kegiatan: 'Kegiatan A', subkegiatan: 'Sub A', uraian_ssk: 'Uraian B', uraian: 'Rek 2', pagu: 500, months: null },
  { canonical_id: 'c3', program: 'PROGRAM Y', kegiatan: '', subkegiatan: '', uraian_ssk: 'Uraian C', uraian: 'Rek 3', pagu: 2000, months: null },
];
const rows = [
  { bulan: 1, keterangan: 'Rek 1', ssk_canonical_id: 'c1', program: 'PROGRAM X', kegiatan: 'Kegiatan A', subkegiatan: 'Sub A', uraian_ssk: 'Uraian A', real_keuangan: 250, real_fisik: 0 },
  { bulan: 2, keterangan: 'Rek 1', ssk_canonical_id: 'c1', program: 'PROGRAM X', kegiatan: 'Kegiatan A', subkegiatan: 'Sub A', uraian_ssk: 'Uraian A', real_keuangan: 250, real_fisik: 0 },
  { bulan: 1, keterangan: 'Rek 2', ssk_canonical_id: 'c2', program: 'PROGRAM X', kegiatan: 'Kegiatan A', subkegiatan: 'Sub A', uraian_ssk: 'Uraian B', real_keuangan: 100, real_fisik: 0 },
  { bulan: 1, keterangan: 'Rek 3', ssk_canonical_id: 'c3', program: 'PROGRAM Y', kegiatan: '', subkegiatan: '', uraian_ssk: 'Uraian C', real_keuangan: 500, real_fisik: 0 },
] as unknown as RealRow[];

console.log('A. Agregasi per indikator');
const h = hitungRekapIndikator({ items, rows, sdBulan: 2, sskRows: SSK, daftarIndikator: IND });
ok('A1 satu baris per indikator bertanda, urut daftar', h.baris.map(b => b.id).join() === '12,20', h.baris.map(b => b.id).join());
const b12 = h.baris.find(b => b.id === 12)!;
ok('A2 agregate id 12: pagu 1000, real 500 (Jan+Feb), 50%, sisa 500',
  b12.pagu === 1000 && b12.realKeu === 500 && b12.pctKeu === 50 && b12.sisa === 500, JSON.stringify(b12));
const b20 = h.baris.find(b => b.id === 20)!;
ok('A3 id 20: pagu 2000, real 500, 25%', b20.pagu === 2000 && b20.realKeu === 500 && b20.pctKeu === 25);
ok('A4 item tanpa penanda dihitung terpisah (1 item, pagu 500, real 100)',
  h.tanpaPenanda.jumlahItem === 1 && h.tanpaPenanda.pagu === 500 && h.tanpaPenanda.realKeu === 100, JSON.stringify(h.tanpaPenanda));
ok('A5 total = Rekap Semua (termasuk item belum bertanda): pagu 3500, real 1100, 31,43%',
  h.total.pagu === 3500 && h.total.realKeu === 1100 && h.total.pctKeu === 31.43 && h.total.sisa === 2400, JSON.stringify(h.total));
const h0 = hitungRekapIndikator({ items, rows, sdBulan: 2, sskRows: SSK, daftarIndikator: [] });
ok('A6 daftar indikator kosong: penanda tampil "Indikator tidak ditemukan", tanpa pembagian nol',
  h0.baris.length === 2 && h0.baris.every(b => b.indikator === 'Indikator tidak ditemukan')
  && Number.isFinite(h0.total.pctKeu) && h0.tanpaPenanda.jumlahItem === 1, JSON.stringify(h0.baris.map(b => b.indikator)));
ok('A7 tanpaRealisasi mengikuti seluruh item (termasuk yang tanpa penanda)',
  h.tanpaRealisasi === false
  && hitungRekapIndikator({ items, rows: [] as unknown as RealRow[], sdBulan: 2, sskRows: SSK, daftarIndikator: IND }).tanpaRealisasi === true);

console.log('B. Dokumen ekspor');
const p = {
  hasil: h, tahun: '2026', namaBulan: 'Februari', versiRekap: [], pilihanVersi: 'berlaku' as const,
  sumberDinolkan: [],
};
const d = dokRekapIndikator(p);
const teks = teksBarisPdf(d);
ok('B1 dokumen rekap memuat tingkat, baris indikator + JUMLAH', teks.length === 3 && teks[0][1] === 'Sub Kegiatan' && teks[0][2] === 'Indikator Sub A' && teks[2][2] === 'JUMLAH', JSON.stringify(teks));
ok('B2 catatan menyebut item belum bertanda', d.catatan?.some(c => c.includes('belum bertanda')) === true);
ok('B3 tanpa tanda tangan bila ttd=false', dokRekapIndikator({ ...p, ttd: false }).ttd === undefined);
const dl = dokLaporanIndikator({ hasil: h, tahun: '2026', namaBulan: 'Februari', sumberDinolkan: [] });
ok('B4 dokumen laporan berjudul per indikator dan berisi angka sama',
  dl.kop.judul.toLowerCase().includes('indikator') && teksBarisPdf(dl)[1][3] === '2.000' && teksBarisPdf(dl)[1][4] === '500', JSON.stringify(teksBarisPdf(dl)));
const hNoReal = hitungRekapIndikator({ items, rows: [] as unknown as RealRow[], sdBulan: 2, sskRows: SSK, daftarIndikator: IND });
ok('B5 tanpa realisasi memunculkan catatan di dokumen',
  dokRekapIndikator({ ...p, hasil: hNoReal }).catatan?.some(c => c.includes('belum ada data realisasi')) === true);

console.log('C. Katalog & salinan LKJIP per indikator');
ok('C1 kolom sumber kinerja-rekap mengikuti kelompok setelan',
  DAFTAR_SUMBER['kinerja-rekap'].kolom({ kelompok: 'indikator' }).some(k => k.label === 'Indikator Renaksi')
  && !DAFTAR_SUMBER['kinerja-rekap'].kolom({ kelompok: 'hierarki' }).some(k => k.label === 'Indikator Renaksi'));
ok('C2 katalog indikator memuat sisa', KOLOM_KINERJA_INDIKATOR.some(k => k.kunci === 'sisa'));
const sal = salinanKinerjaRekap({ tahun: 2026, sdBulan: 2, versi: 'berlaku', kedalaman: 'ssk', kelompok: 'indikator' });
const salBaca = bacaSalinan(htmlSalinan(sal, '<table></table>'));
ok('C3 salinan membawa kelompok indikator dan kolom layar',
  salBaca?.setelan.kelompok === 'indikator' && sal.kolom.join() === 'level,label,pagu,realKeu,pctKeu,sisa', JSON.stringify(sal));
const tpl = templatDariSalinan(sal, DAFTAR_SUMBER['kinerja-rekap'].kolom(sal.setelan), centangAwalSalinan(sal));
ok('C4 templat LKJIP dari salinan berlabel Tingkat/Indikator Renaksi/Pagu/Realisasi/%/Sisa',
  tpl.sumber === 'kinerja-rekap' && tpl.setelan.kelompok === 'indikator'
  && tpl.kolom.map(k => k.judul).join('|') === 'Tingkat|Indikator Renaksi|Pagu (Rp)|Realisasi Keuangan (Rp)|% Realisasi Keuangan|Sisa (Rp)', JSON.stringify(tpl.kolom));

console.log(`\n${lulus} lulus, ${gagal.length} gagal`);
if (gagal.length) { console.error(gagal.join('\n')); process.exit(1); }
