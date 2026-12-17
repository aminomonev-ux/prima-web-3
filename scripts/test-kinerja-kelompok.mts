#!/usr/bin/env npx tsx
// scripts/test-kinerja-kelompok.mts — regresi kelompok belanja (LKJIP Tabel 25–28).
// Jalankan: npx tsx scripts/test-kinerja-kelompok.mts

import {
  petaKelompokSsk, kelompokUntukRekening, kunciKelompokRekening,
  cocokCariKelompok, indeksCocokKelompok,
  type KelompokBelanjaRingkas,
} from '../lib/kinerja/kelompok-belanja';
import { kalimatSelBentrokSsk } from '../lib/kinerja/bentrok-ssk';
import { jumlahkan, kumpulkanItem, type ItemSskAktif } from '../lib/kinerja/rekap';
import {
  setelanKinerjaKelompok, tarikKinerjaKelompok, kolomKinerjaKelompok,
  salinanKinerjaKelompok,
} from '../lib/lkjip/sumber/kinerja-kelompok';
import { DAFTAR_SUMBER, URUTAN_SUMBER } from '../lib/lkjip/sumber';
import { DAFTAR_TEMPLAT } from '../lib/lkjip/sumber/templat';
import { htmlSalinan, bacaSalinan } from '../lib/lkjip/salinan-modul';
import { dokRekening } from '../app/(dashboard)/kinerja/_exports';
import type { RekeningRow, SumberSSK } from '../app/(dashboard)/kinerja/_types';

let lulus = 0;
const gagal: string[] = [];
function ok(nama: string, syarat: unknown, ket = '') {
  if (syarat) { lulus++; console.log(`  ok  ${nama}`); }
  else { gagal.push(nama); console.error(`  GAGAL ${nama}${ket ? ' — ' + ket : ''}`); }
}

const master: KelompokBelanjaRingkas[] = [
  { id: 1, jenis: 'PEGAWAI', nama: 'Gaji', urut: 1 },
  { id: 2, jenis: 'PEGAWAI', nama: 'Tunjangan', urut: 2 },
  { id: 3, jenis: 'BARANG_JASA', nama: 'Jasa', urut: 1 },
  { id: 4, jenis: 'MODAL', nama: 'Tanah', urut: 1 },
];
const item = (cid: string, pagu: number, kelompok_belanja_id: number | null): ItemSskAktif => ({
  canonical_id: cid, program: 'P', kegiatan: 'K', subkegiatan: 'S', uraian_ssk: 'U-' + cid,
  uraian: 'Uraian ' + cid, pagu, months: null, kelompok_belanja_id,
});
const items = [item('a', 1_000_000, 1), item('b', 500_000, 2), item('c', 300_000, 3), item('d', 200_000, null)];

console.log('\n── A. Peta turunan Rekening ───────────────────────────────────');
const peta = petaKelompokSsk([
  { uraian_ssk: 'U-a', uraian: 'Uraian a', kelompok_belanja_id: 1 },
  { uraian_ssk: 'U-b', uraian: 'Uraian b', kelompok_belanja_id: null },
  { uraian_ssk: 'U-c', uraian: 'Uraian c', kelompok_belanja_id: 3 },
  { uraian_ssk: 'U-c', uraian: 'Uraian c', kelompok_belanja_id: 4 },
  { uraian_ssk: 'U-d', uraian: 'Uraian d', kelompok_belanja_id: 999 },
], master);
const tampil = (u: string, n: string) => JSON.stringify(kelompokUntukRekening({ uraian_ssk: u, uraian: n }, peta));
ok('A1 cocok → jenis & sub-jenis dari master', tampil('U-a', 'Uraian a') === JSON.stringify({ jenis: 'Pegawai', sub: 'Gaji' }));
ok('A2 null → Belum dikelompokkan', tampil('U-b', 'Uraian b') === JSON.stringify({ jenis: 'Belum dikelompokkan', sub: 'Belum dikelompokkan' }));
ok('A3 duplikat beda id → Campur', tampil('U-c', 'Uraian c') === JSON.stringify({ jenis: 'Campur', sub: 'Campur' }));
ok('A4 id master hilang → Belum dikelompokkan', tampil('U-d', 'Uraian d') === JSON.stringify({ jenis: 'Belum dikelompokkan', sub: 'Belum dikelompokkan' }));
ok('A5 tidak ada pasangan SSK → —', tampil('U-x', 'Uraian x') === JSON.stringify({ jenis: '—', sub: '—' }));
ok('A6 kunci memakai uraian_ssk || uraian', kunciKelompokRekening({ uraian_ssk: 'A', uraian: 'B' }) === 'A||B');

console.log('\n── B. Setelan ─────────────────────────────────────────────────');
const sRingkas = setelanKinerjaKelompok({ tahun: 2027, tampilan: 'ringkas', jenis: 'MODAL' }, 2026);
ok('B1 ringkas: jenis tetap tersimpan, default bulan 12', sRingkas.tahun === 2027 && sRingkas.sdBulan === 12 && sRingkas.tampilan === 'ringkas' && sRingkas.jenis === 'MODAL');
const sPer = setelanKinerjaKelompok({ tampilan: 'per-jenis', jenis: 'BARANG_JASA', versi: 'murni' }, 2026);
ok('B2 per-jenis: jenis & versi murni', sPer.tampilan === 'per-jenis' && sPer.jenis === 'BARANG_JASA' && sPer.versi === 'murni');
const sRusak = setelanKinerjaKelompok({ tampilan: 'aneh', jenis: 'X' }, 2026);
ok('B3 masukan rusak → ringkas/PEGAWAI', sRusak.tampilan === 'ringkas' && sRusak.jenis === 'PEGAWAI');
ok('B4 kolom per-jenis berlabel Sub-jenis Belanja', kolomKinerjaKelompok({ tampilan: 'per-jenis' })[0].label === 'Sub-jenis Belanja');

console.log('\n── C. Tarik: ringkas & per-jenis ──────────────────────────────');
const ambil = async (url: string) => {
  if (url === '/api/kinerja/kelompok-belanja') return { ok: true, rows: master } as never;
  const u = new URL(url, 'http://x');
  if (u.pathname === '/api/kinerja/realisasi') {
    const sumber = u.searchParams.get('sumber');
    return { ok: true, rows: [], itemSsk: sumber === 'GAJI' ? items : [] } as never;
  }
  return { ok: false, status: 404, message: 'tidak ada' } as never;
};
const total = jumlahkan(kumpulkanItem([], items, 12).items);
const tarikRingkas = await tarikKinerjaKelompok(setelanKinerjaKelompok({ tampilan: 'ringkas' }, 2026), ambil as never);
const labelRingkas = tarikRingkas.baris.map(b => b.label);
ok('C1 ringkas: 3 jenis + Belum + Jumlah', JSON.stringify(labelRingkas) === JSON.stringify(['Pegawai', 'Barang dan Jasa', 'Modal', 'Belum dikelompokkan', 'Jumlah']), JSON.stringify(labelRingkas));
ok('C2 Pegawai = Gaji + Tunjangan', tarikRingkas.baris[0].sel.pagu === 1_500_000);
ok('C3 Modal nol tetap tampil', tarikRingkas.baris[2].sel.pagu === 0);
ok('C4 Belum = item tanpa kelompok', tarikRingkas.baris[3].sel.pagu === 200_000);
ok('C5 Jumlah = total Rekap (paritas)', tarikRingkas.baris[4].sel.pagu === total.pagu && total.pagu === 2_000_000);

const tarikPegawai = await tarikKinerjaKelompok(setelanKinerjaKelompok({ tampilan: 'per-jenis', jenis: 'PEGAWAI' }, 2026), ambil as never);
const labelPegawai = tarikPegawai.baris.map(b => b.label);
ok('C6 per-jenis PEGAWAI: semua sub-jenis master berurutan + Belum + Jumlah', JSON.stringify(labelPegawai) === JSON.stringify(['Gaji', 'Tunjangan', 'Belum dikelompokkan', 'Jumlah']), JSON.stringify(labelPegawai));
const tarikModal = await tarikKinerjaKelompok(setelanKinerjaKelompok({ tampilan: 'per-jenis', jenis: 'MODAL' }, 2026), ambil as never);
ok('C7 sub-jenis nol tetap tampil', tarikModal.baris.map(b => b.label).includes('Tanah') && tarikModal.baris[0].sel.pagu === 0);
ok('C8 Jumlah PEGAWAI = jenis PEGAWAI + Belum (tanpa Barang dan Jasa)', tarikPegawai.baris[3].sel.pagu === 1_700_000, String(tarikPegawai.baris[3].sel.pagu));
ok('C9 catatan per-jenis menyebut jenis lain dikecualikan', tarikPegawai.catatan.some(c => c.includes('jenis belanja lain tidak dihitung')));

console.log('\n── D. Katalog, templat, salinan, Rekening ─────────────────────');
ok('D1 sumber terdaftar di registry + urutan', URUTAN_SUMBER.includes('kinerja-kelompok') && DAFTAR_SUMBER['kinerja-kelompok'].modul === 'E-Anggaran');
ok('D2 kolom bawaan = label, pagu, realKeu, pctKeu', JSON.stringify(DAFTAR_SUMBER['kinerja-kelompok'].kolomBawaan()) === JSON.stringify(['label', 'pagu', 'realKeu', 'pctKeu']));
const ids = ['tabel-25-kelompok-belanja', 'tabel-26-belanja-pegawai', 'tabel-27-belanja-barang-jasa', 'tabel-28-belanja-modal'];
const tpl = (id: string) => DAFTAR_TEMPLAT.find(t => t.id === id);
ok('D3 empat templat 25–28 ada dan bersumber kinerja-kelompok', ids.every(id => tpl(id)?.sumber === 'kinerja-kelompok'));
ok('D4 Tabel 25 ringkas; 26–28 per-jenis sesuai jenisnya',
  tpl(ids[0])?.setelan?.tampilan === 'ringkas'
  && tpl(ids[1])?.setelan?.jenis === 'PEGAWAI' && tpl(ids[1])?.setelan?.tampilan === 'per-jenis'
  && tpl(ids[2])?.setelan?.jenis === 'BARANG_JASA'
  && tpl(ids[3])?.setelan?.jenis === 'MODAL');
const salinan = salinanKinerjaKelompok(setelanKinerjaKelompok({ tampilan: 'per-jenis', jenis: 'MODAL' }, 2026));
ok('D5 salinan sumber kinerja-kelompok diterima bacaSalinan', bacaSalinan(htmlSalinan(salinan, '<table></table>'))?.sumber === 'kinerja-kelompok');

const rek: RekeningRow[] = [
  { id: 1, program: 'P', kegiatan: 'K', subkegiatan: 'S', uraian_ssk: 'U-a', uraian: 'Uraian a', sumber_anggaran: 'BLUD' },
  { id: 2, program: 'P', kegiatan: 'K', subkegiatan: 'S', uraian_ssk: 'U-b', uraian: 'Uraian b', sumber_anggaran: 'BLUD' },
];
const ssk = [
  { uraian_ssk: 'U-a', uraian: 'Uraian a', kelompok_belanja_id: 1 },
  { uraian_ssk: 'U-b', uraian: 'Uraian b', kelompok_belanja_id: null },
];
const dok = dokRekening(rek, 'BLUD' as SumberSSK, '2026', { sskRows: ssk, kelompokBelanja: master });
ok('D6 dokRekening dengan opsi menambah 2 kolom turunan', dok.kolom.some(k => k.judul === 'Jenis Belanja') && dok.kolom.some(k => k.judul === 'Sub-jenis Belanja') && dok.kolom.length === 9);
ok('D7 nilai turunan terisi sesuai peta', dok.baris[0].sel.includes('Pegawai') && dok.baris[0].sel.includes('Gaji') && dok.baris[1].sel.includes('Belum dikelompokkan'));
ok('D8 tanpa opsi bentuk lama tidak berubah', dokRekening(rek, 'BLUD' as SumberSSK, '2026').kolom.length === 7);

console.log('\n── E. Pengelompokan massal & dialog bentrok ──────────────────');
const barisBulk = [
  { uraian_ssk: 'Belanja Jasa', uraian: 'Honorarium Narasumber', kelompok_belanja_id: null, pagu: 100 },
  { uraian_ssk: 'Belanja Jasa', uraian: 'Belanja Perjalanan Dinas', kelompok_belanja_id: 3, pagu: 200 },
  { uraian_ssk: 'Belanja Modal', uraian: 'Perjalanan Dinas Dalam Daerah', kelompok_belanja_id: null, pagu: 300 },
];
ok('E1 cocok rekening tanpa peduli huruf besar/kecil', cocokCariKelompok(barisBulk[0], 'HONORARIUM', 'rekening'));
ok('E2 pencarian Uraian SSK', JSON.stringify(indeksCocokKelompok(barisBulk, { cari: 'jasa', mode: 'uraian', hanyaBelum: false })) === '[0,1]');
ok('E3 keduanya = rekening atau uraian SSK', JSON.stringify(indeksCocokKelompok(barisBulk, { cari: 'perjalanan', mode: 'keduanya', hanyaBelum: false })) === '[1,2]');
ok('E4 hanyaBelum menyisihkan baris yang sudah berkelompok',
  JSON.stringify(indeksCocokKelompok(barisBulk, { cari: 'perjalanan', mode: 'rekening', hanyaBelum: true })) === '[2]'
  && JSON.stringify(indeksCocokKelompok(barisBulk, { cari: 'perjalanan', mode: 'rekening', hanyaBelum: false })) === '[1,2]');
ok('E5 kata kunci kosong tidak memilih semua', indeksCocokKelompok(barisBulk, { cari: '  ', mode: 'keduanya', hanyaBelum: false }).length === 0);
ok('E6 kalimat bentrok kelompok memakai nama sub-jenis',
  kalimatSelBentrokSsk({ kunci: 'c:1', label: 'Rek A', kolom: 'kelompok_belanja_id', milikSaya: 4, tersimpan: 3 },
    n => 'Rp ' + n, id => id === 4 ? 'Tanah' : 'Gaji')
  === '• Rek A — kelompok belanja: Anda Tanah · tersimpan Gaji');
ok('E7 tanpa resolver: kosong disebut Belum dikelompokkan, id disebut #id',
  kalimatSelBentrokSsk({ kunci: 'c:1', label: 'Rek A', kolom: 'kelompok_belanja_id', milikSaya: 0, tersimpan: 3 }, n => 'Rp ' + n)
  === '• Rek A — kelompok belanja: Anda Belum dikelompokkan · tersimpan #3');

console.log(`\n${lulus} lulus, ${gagal.length} gagal`);
if (gagal.length) process.exit(1);
