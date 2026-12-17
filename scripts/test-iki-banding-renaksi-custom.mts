#!/usr/bin/env npx tsx
// Uji murni: banding Renaksi untuk IKI CUSTOM (butir 3a/8).
import { bandingRenaksiCustom, kalimatSpandukCustom, kunciPilihCustom, terapkanBandingCustom } from '../lib/iki/banding-renaksi-custom';
import type { BentukBerperan } from '../lib/iki/peran';
import type { RenaksiImportRow } from '../app/(dashboard)/iki/_lib/types';

let lulus = 0, gagal = 0;
const cek = (n: string, ok: boolean, info = '') => { if (ok) { lulus++; console.log(`  ok   ${n}`); } else { gagal++; console.log(`  GAGAL ${n}${info ? ' — ' + info : ''}`); } };

const sel = (v: string) => ({ v });
const JUDUL = ['No', 'RHK', 'Indikator', 'Target', 'TW1', 'TW2', 'TW3', 'TW4', 'Uraian', 'Cara hitung'];
const tabel: BentukBerperan = {
  rows: [
    JUDUL.map(sel),
    [sel('1'), sel('Layanan Publik'), sel('Kepuasan'), sel('90'), sel('20'), sel('25'), sel('25'), sel('25'), sel('Uraian pegawai'), sel('Akumulatif')],
    [sel('2'), sel('Tata Kelola'), sel('SAKIP'), sel('80'), sel('20'), sel('20'), sel('20'), sel('20'), sel('Uraian lain'), sel('Akumulatif')],
  ],
  kolom: JUDUL.map(k => k),
  align: JUDUL.map(() => 'left') as BentukBerperan['align'],
  colWidths: JUDUL.map(() => 100),
  headerRows: 1, kolomNomor: 0, gaya: { jumlah: false } as BentukBerperan['gaya'],
  peran: { rhk: 1, indikator: 2, target_tahunan: 3, tw1: 4, tw2: 5, tw3: 6, tw4: 7, cara_hitung: 9 },
};
const ra: RenaksiImportRow[] = [
  { renaksi_id: 1, induk_indikator_id: null, level: 'kegiatan', sasaran_induk: '', rhk: 'Layanan Publik', nama: 'A', parent: '', indikator: 'Kepuasan', jenis: 'Akumulatif', target_tahunan: '100', target_tw: ['25', '25', '25', '25'] },
  { renaksi_id: 2, induk_indikator_id: null, level: 'kegiatan', sasaran_induk: '', rhk: 'Tata Kelola', nama: 'A', parent: '', indikator: 'SAKIP', jenis: 'Akumulatif', target_tahunan: '80', target_tw: ['20', '20', '20', '20'] },
];

console.log('\n[3a] bandingRenaksiCustom');
{
  const h = bandingRenaksiCustom(tabel, ra);
  cek('satu baris berubah (target 90 → 100 + TW I)', h.berubah.length === 1 && h.berubah[0].renaksiId === 1, JSON.stringify(h));
  cek('kolom beda: target tahunan + TW I', h.berubah[0]?.kolom.map(k => k[0]).join(',') === 'Target tahunan,Target TW I', JSON.stringify(h.berubah[0]?.kolom));
  cek('baris kedua tidak berubah (TW III/IV kosong di tabel bukan beda?)', h.berubah.every(b => b.baris !== 3));
  cek('kalimat spanduk menyebut 1 baris', kalimatSpandukCustom(h, 2026)?.includes('1 baris') === true);
  const ambigu = bandingRenaksiCustom(tabel, [...ra, { ...ra[0], renaksi_id: 9 }]);
  cek('renaksi kembar = ambigu, tidak ditebak', ambigu.berubah.length === 0 && ambigu.ambigu === 1);
  const tanpa = bandingRenaksiCustom({ ...tabel, peran: { target_tahunan: 3 } }, ra);
  cek('tanpa kolom peran: disebut belum ditandai', tanpa.tanpaPeran.length === 2 && tanpa.berubah.length === 0);
  const ter = terapkanBandingCustom(tabel, h, new Set([kunciPilihCustom(h.berubah[0].indeksItem)]));
  const baris1 = ter.rows[1].map(c => c.v);
  cek('terapkan: target baris 1 menjadi 100, TW I 25', baris1[3] === '100' && baris1[4] === '25', JSON.stringify(baris1));
  cek('terapkan: Uraian pegawai tidak tersentuh', baris1[8] === 'Uraian pegawai');
  const kosong = terapkanBandingCustom(tabel, h, new Set());
  cek('tanpa centang tidak mengubah tabel', kosong === tabel);
}

console.log(`\nRingkasan: ${lulus} lulus, ${gagal} gagal`);
process.exit(gagal ? 1 : 0);
