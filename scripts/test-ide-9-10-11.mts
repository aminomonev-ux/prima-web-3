#!/usr/bin/env npx tsx
// Uji murni: impor Excel IKI → tautan Renaksi (9), cakupan indikator (10), capaian TW (11).
import { cocokkanImporKeRenaksi } from '../lib/iki/cocokkan-impor';
import { cakupanRenaksiIki } from '../lib/iki/cakupan';
import { petakanCapaianRenaksi, kalimatCapaianKeuangan } from '../lib/iki/capaian';

let lulus = 0, gagal = 0;
const cek = (n: string, ok: boolean, info = '') => { if (ok) { lulus++; console.log(`  ok   ${n}`); } else { gagal++; console.log(`  GAGAL ${n}${info ? ' — ' + info : ''}`); } };

const renaksi = [
  { renaksi_id: 1, rhk: 'Layanan Publik', indikator: 'Kepuasan masyarakat', parent: 'Program A', nama: 'Program A' },
  { renaksi_id: 2, rhk: 'Layanan Publik', indikator: 'Waktu layanan', parent: 'Program A' },
  { renaksi_id: 3, rhk: 'Tata Kelola', indikator: 'Nilai SAKIP', parent: 'Program B' },
];
console.log('\n[9] cocokkanImporKeRenaksi');
{
  const groups = [
    { rhk_intervensi: 'Program A', rhkList: [{ rhk: '  layanan   publik ', indikator: 'KEPUASAN MASYARAKAT' }, { rhk: 'Tak Ada', indikator: 'X' }] },
    { rhk_intervensi: null, rhkList: [{ rhk: 'Tata Kelola', indikator: 'Nilai SAKIP' }] },
  ];
  const h = cocokkanImporKeRenaksi(groups, renaksi, 'STANDAR');
  cek('dua pasangan tunggal (ejaan dinormalisasi)', h.cocok === 2 && h.peta.get('0:0') === 1 && h.peta.get('1:0') === 3, JSON.stringify([...h.peta]));
  cek('total 3 butir', h.total === 3);
  const kembar = [{ rhk_intervensi: null, rhkList: [{ rhk: 'Layanan Publik', indikator: 'X' }] }];
  const h2 = cocokkanImporKeRenaksi(kembar, [
    { renaksi_id: 1, rhk: 'Layanan Publik', indikator: 'X' },
    { renaksi_id: 2, rhk: 'Layanan Publik', indikator: 'X' },
  ], 'DIREKTUR');
  cek('kembar ditolak (ambigu, tidak ditebak)', h2.cocok === 0 && h2.ambigu === 1, JSON.stringify(h2));
  const h3 = cocokkanImporKeRenaksi([{ rhk_intervensi: null, rhkList: [{ rhk: 'A', indikator: 'B' }] }], renaksi, 'CUSTOM');
  cek('CUSTOM tidak ditawari', h3.total === 0 && h3.cocok === 0);
  const h4 = cocokkanImporKeRenaksi(
    [{ rhk_intervensi: null, rhkList: [{ rhk: 'Layanan Publik', indikator: 'X' }, { rhk: 'Layanan Publik', indikator: 'X' }] }],
    [{ renaksi_id: 5, rhk: 'Layanan Publik', indikator: 'X' }], 'STANDAR');
  cek('satu baris Renaksi tidak dipakai dua butir', h4.cocok === 0);
  const h5 = cocokkanImporKeRenaksi([{ rhk_intervensi: null, rhkList: [{ rhk: 'Tata Kelola', indikator: 'Nilai SAKIP' }] }], renaksi, 'DIREKTUR');
  cek('DIREKTUR tanpa kolom atasan tetap cocok', h5.peta.get('0:0') === 3);
}

console.log('\n[10] cakupanRenaksiIki');
{
  const ra = [
    { renaksi_id: 1, level: 'kegiatan', entitas: 'Program A', indikator: 'Ind 1', target_tahunan: '100' },
    { renaksi_id: 2, level: 'program', entitas: 'Program B', indikator: 'Ind 2' },
    { renaksi_id: 3, level: 'sasaran', entitas: 'S', indikator: '' },
    { renaksi_id: 4, level: 'sumber', entitas: 'APBD', indikator: 'Ind X' },
  ];
  const rhk = [
    { renaksi_id: 1, dokumen_id: 10, status: 'DRAFT' },
    { renaksi_id: 1, dokumen_id: 11, status: 'FINAL' },
    { renaksi_id: 1, dokumen_id: 11, status: 'FINAL' },
    { renaksi_id: 99, dokumen_id: 12, status: 'DRAFT' },
  ];
  const h = cakupanRenaksiIki(ra, rhk);
  cek('hanya level berindikator (2 baris)', h.baris.length === 2, String(h.baris.length));
  const b1 = h.baris.find(b => b.renaksi_id === 1)!;
  cek('hitung DRAFT/FINAL & dokumen berbeda', b1.dipakaiDraft === 1 && b1.dipakaiFinal === 2 && b1.dokumenDraft === 1 && b1.dokumenFinal === 1);
  const b2 = h.baris.find(b => b.renaksi_id === 2)!;
  cek('belum dipakai = 0 semua', b2.dipakaiDraft === 0 && b2.dipakaiFinal === 0 && b2.dokumen.length === 0);
  cek('tautan yatim dilaporkan', h.tautanYatim === 1);
}

console.log('\n[11] petakanCapaianRenaksi');
{
  const sumber = [{ id: 1, pagu: 2000, realKeu: 1234.5 }, { id: 2, pagu: 0, realKeu: 500 }, { id: 3, pagu: 0, realKeu: 0 }];
  const m = petakanCapaianRenaksi(sumber, [1, 2, 3, 4]);
  cek('id 1 dipetakan + persen', m.get(1)?.pagu === 2000 && m.get(1)?.persen === 61.73);
  cek('pagu 0 tanpa angka 0%', m.get(2)?.persen === null);
  cek('id tanpa angka dilewati', !m.has(3) && !m.has(4));
  const teks = kalimatCapaianKeuangan(m.get(1)!);
  cek('kalimat menyebut keuangan & rupiah', teks.includes('keuangan E-Anggaran') && teks.includes('Rp') && teks.includes('%'));
}

console.log(`\nRingkasan: ${lulus} lulus, ${gagal} gagal`);
process.exit(gagal ? 1 : 0);
