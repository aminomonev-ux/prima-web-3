#!/usr/bin/env npx tsx
// scripts/test-rollup-indikator.mts — Tahap 1–4 rollup indikator Renaksi & sumber LKJIP.
// Jalankan: npx tsx scripts/test-rollup-indikator.mts
import { rollupIndikator, type BarisIndikatorRollup } from '../lib/renaksi/rollup-indikator';
import { susunPaguRenaksi, type BarisPagu } from '../lib/renaksi/pagu';
import { hitungRekapIndikator } from '../lib/kinerja/rekap-indikator';
import {
  indikatorSahUntukJalur, opsiIndikatorMaster, indikatorUntukJalur,
  type IndikatorRenaksi, type MasterSskRingkas,
} from '../lib/kinerja/indikator-renaksi';
import { susunTautanInduk, type BarisTautanInduk } from '../lib/renaksi/tautan-induk';
import { setelanKinerjaRekap, tarikKinerjaRekap, KOLOM_KINERJA_INDIKATOR } from '../lib/lkjip/sumber/kinerja-rekap';
import { bangunBadan, KOSONG, type HasilTarik } from '../lib/lkjip/tautan';
import { TabelPayloadSchema } from '../lib/lkjip/schemas';
import type { ItemSskAktif } from '../lib/kinerja/rekap';
import type { RealRow } from '../app/(dashboard)/kinerja/_types';

let lulus = 0;
const gagal: string[] = [];
function ok(nama: string, syarat: unknown, ket = '') {
  if (syarat) { lulus++; console.log(`  ok  ${nama}`); }
  else { gagal.push(nama); console.log(`FAIL  ${nama}${ket ? ' — ' + ket : ''}`); }
}

const B = (
  id: number, level: BarisIndikatorRollup['level'], program: string,
  indikator: string, extra: Partial<BarisIndikatorRollup> = {},
): BarisIndikatorRollup => ({
  id, level, program, kegiatan: null, sub_kegiatan: null, tujuan: null, sasaran: null,
  indikator, induk_indikator_id: null, ...extra,
});

// Rantai lengkap: Tujuan 1 › Sasaran 2 › Program A (3, 4) › Kegiatan A (5) › Sub A (6), Sub B (7)
const rows: BarisIndikatorRollup[] = [
  B(1, 'tujuan', 'Tujuan A', 'Indikator Tujuan A'),
  B(2, 'sasaran', 'Sasaran A', 'Indikator Sasaran A', { tujuan: 'Tujuan A', induk_indikator_id: 1 }),
  B(3, 'program', 'Program A', 'Indikator Program A1', { sasaran: 'Sasaran A', induk_indikator_id: 2 }),
  B(4, 'program', 'Program A', 'Indikator Program A2', { sasaran: 'Sasaran A', induk_indikator_id: 2 }),
  B(5, 'kegiatan', 'Program A', 'Indikator Kegiatan A', { kegiatan: 'Kegiatan A', induk_indikator_id: 4 }),
  B(6, 'sub-kegiatan', 'Program A', 'Indikator Sub A', { kegiatan: 'Kegiatan A', sub_kegiatan: 'Sub A', induk_indikator_id: 5 }),
  B(7, 'sub-kegiatan', 'Program A', 'Indikator Sub B', { kegiatan: 'Kegiatan A', sub_kegiatan: 'Sub B', induk_indikator_id: 5 }),
  // Program B dengan dua indikator dan Kegiatan B belum tertaut → tidak dibagi.
  B(8, 'program', 'Program B', 'Indikator Program B1', { sasaran: 'Sasaran B' }),
  B(9, 'program', 'Program B', 'Indikator Program B2', { sasaran: 'Sasaran B' }),
  B(10, 'kegiatan', 'Program B', 'Indikator Kegiatan B', { kegiatan: 'Kegiatan B' }),
  // Tautan tidak sah: program menunjuk tujuan (beda level).
  B(11, 'program', 'Program C', 'Indikator Program C', { sasaran: 'Sasaran C', induk_indikator_id: 1 }),
];
const langsung = new Map<number, { pagu: number; realKeu: number }>([
  [3, { pagu: 200, realKeu: 50 }],   // tag lama level Program
  [5, { pagu: 100, realKeu: 0 }],   // tag lama level Kegiatan
  [6, { pagu: 1000, realKeu: 400 }],
  [7, { pagu: 500, realKeu: 100 }],
  [10, { pagu: 300, realKeu: 30 }],
]);

console.log('A. Rollup murni');
const r = rollupIndikator(rows, langsung);
const a = (id: number) => r.baris.get(id) ?? { pagu: 0, realKeu: 0 };
ok('A1 angka naik berantai Sub → Kegiatan → Program → Sasaran → Tujuan',
  a(6).pagu === 1000 && a(5).pagu === 1600 && a(5).realKeu === 500
  && a(4).pagu === 1600 && a(4).realKeu === 500 && a(2).pagu === 1800 && a(2).realKeu === 550
  && a(1).pagu === 1800 && a(1).realKeu === 550, JSON.stringify([a(5), a(4), a(2), a(1)]));
ok('A2 indikator program saudara tidak ikut menerima angka anak (hanya angka langsungnya)',
  a(3).pagu === 200 && a(3).realKeu === 50, JSON.stringify(a(3)));
ok('A3 anak belum tertaut di entitas berindikator banyak tidak dibagi, dilaporkan belumTertaut',
  a(8).pagu === 0 && a(9).pagu === 0
  && r.belumTertaut.some(x => x.level === 'program' && x.nama === 'Program B' && x.pagu === 300 && x.realKeu === 30 && x.jumlahAnak === 1),
  JSON.stringify(r.belumTertaut));
ok('A4 tautan beda level dilaporkan tidak sah dan tidak dipakai',
  r.tautanTidakSah.some(x => x.id === 11) && a(11).pagu === 0, JSON.stringify(r.tautanTidakSah));

const paguRows: BarisPagu[] = rows.map(x => ({
  id: x.id, level: x.level, program: x.program, kegiatan: x.kegiatan, sub_kegiatan: x.sub_kegiatan,
  tujuan: x.tujuan, sasaran: x.sasaran, induk_indikator_id: x.induk_indikator_id,
  anggaran_nominal: x.level === 'sub-kegiatan' ? (langsung.get(x.id)?.pagu ?? null) : null,
}));
const pagu = susunPaguRenaksi(paguRows);
const rollMurni = rollupIndikator(rows, new Map([[6, { pagu: 1000, realKeu: 0 }], [7, { pagu: 500, realKeu: 0 }]]));
ok('A5 paritas dengan susunPaguRenaksi untuk angka sub kegiatan yang sama',
  rows.every(x => (rollMurni.baris.get(x.id)?.pagu ?? 0) === (pagu.baris.get(x.id)?.total ?? 0)),
  JSON.stringify(rows.map(x => [x.id, rollMurni.baris.get(x.id)?.pagu ?? 0, pagu.baris.get(x.id)?.total ?? 0])));

console.log('B. Tahap 2 — pilihan indikator Master/Rekening');
const IND: IndikatorRenaksi[] = [
  { id: 10, level: 'program', program: 'PROGRAM X', kegiatan: null, sub_kegiatan: null, indikator: 'Indikator Program X' },
  { id: 11, level: 'kegiatan', program: 'PROGRAM X', kegiatan: 'Kegiatan A', sub_kegiatan: null, indikator: 'Indikator Kegiatan A' },
  { id: 12, level: 'sub-kegiatan', program: 'PROGRAM X', kegiatan: 'Kegiatan A', sub_kegiatan: 'Sub A', indikator: 'Indikator Sub A' },
  { id: 13, level: 'sub-kegiatan', program: 'PROGRAM X', kegiatan: 'Kegiatan A', sub_kegiatan: 'Sub A', indikator: 'Indikator Sub A2' },
];
const jalurA = { program: 'PROGRAM X', kegiatan: 'Kegiatan A', subkegiatan: 'Sub A' };
const jalurB = { program: 'PROGRAM X', kegiatan: 'Kegiatan A', subkegiatan: 'Sub B' };
ok('B1 dropdown Sub A hanya indikator sub-kegiatan (bukan Program/Kegiatan)',
  opsiIndikatorMaster(IND, jalurA).opsi.map(x => x.id).join() === '12,13'
  && opsiIndikatorMaster(IND, jalurA).pesan === null);
ok('B2 tag lama level atas tetap tampil dan diterima saat tidak diubah, ditolak untuk tanda baru',
  opsiIndikatorMaster(IND, jalurA, 11).opsi.some(x => x.id === 11 && x.lama)
  && indikatorSahUntukJalur(IND, jalurA, 11, 11) === true
  && indikatorSahUntukJalur(IND, jalurA, 11, null) === false);
ok('B3 sub kegiatan tanpa indikator menampilkan cadangan level atas berlabel level',
  opsiIndikatorMaster(IND, jalurB).opsi.map(x => x.id).join() === '10,11'
  && opsiIndikatorMaster(IND, jalurB).opsi.every(x => x.cadangan)
  && indikatorSahUntukJalur(IND, jalurB, 11, null) === true
  && indikatorUntukJalur(IND, jalurB).map(x => x.id).join() === '10,11');

console.log('C. Tahap 3 — Rekap per indikator rollup');
const SSK: MasterSskRingkas[] = [
  { id: 1, nama: 'Uraian Tujuan', program_ref: 'Tujuan A', kegiatan_ref: null, subkegiatan_ref: null, renaksi_indikator_id: 1 },
  { id: 2, nama: 'Uraian Sub A', program_ref: 'Program A', kegiatan_ref: 'Kegiatan A', subkegiatan_ref: 'Sub A', renaksi_indikator_id: 6 },
  { id: 3, nama: 'Uraian Sub B', program_ref: 'Program A', kegiatan_ref: 'Kegiatan A', subkegiatan_ref: 'Sub B', renaksi_indikator_id: 7 },
  { id: 4, nama: 'Uraian B', program_ref: 'Program B', kegiatan_ref: 'Kegiatan B', subkegiatan_ref: 'Sub B', renaksi_indikator_id: 10 },
];
const items: ItemSskAktif[] = [
  { canonical_id: 'c1', program: 'Tujuan A', kegiatan: '', subkegiatan: '', uraian_ssk: 'Uraian Tujuan', uraian: 'R0', pagu: 200, months: null },
  { canonical_id: 'c2', program: 'Program A', kegiatan: 'Kegiatan A', subkegiatan: 'Sub A', uraian_ssk: 'Uraian Sub A', uraian: 'R1', pagu: 1000, months: null },
  { canonical_id: 'c3', program: 'Program A', kegiatan: 'Kegiatan A', subkegiatan: 'Sub B', uraian_ssk: 'Uraian Sub B', uraian: 'R2', pagu: 500, months: null },
  { canonical_id: 'c4', program: 'Program B', kegiatan: 'Kegiatan B', subkegiatan: 'Sub B', uraian_ssk: 'Uraian B', uraian: 'R3', pagu: 300, months: null },
  { canonical_id: 'c5', program: 'Program B', kegiatan: 'Kegiatan B', subkegiatan: 'Sub B', uraian_ssk: 'Tanpa penanda', uraian: 'R4', pagu: 70, months: null },
];
const realRows = [
  { bulan: 1, keterangan: 'R1', ssk_canonical_id: 'c2', program: 'Program A', kegiatan: 'Kegiatan A', subkegiatan: 'Sub A', uraian_ssk: 'Uraian Sub A', real_keuangan: 400, real_fisik: 0 },
  { bulan: 1, keterangan: 'R3', ssk_canonical_id: 'c4', program: 'Program B', kegiatan: 'Kegiatan B', subkegiatan: 'Sub B', uraian_ssk: 'Uraian B', real_keuangan: 30, real_fisik: 0 },
] as unknown as RealRow[];
const indRollup: IndikatorRenaksi[] = rows.map(x => ({
  id: x.id, level: x.level, program: x.program, kegiatan: x.kegiatan, sub_kegiatan: x.sub_kegiatan,
  tujuan: x.tujuan, sasaran: x.sasaran, indikator: x.indikator, induk_indikator_id: x.induk_indikator_id,
}));
const h = hitungRekapIndikator({ items, rows: realRows, sdBulan: 1, sskRows: SSK, daftarIndikator: indRollup });
const b = (id: number) => h.baris.find(x => x.id === id);
ok('C1 baris Tujuan/Sasaran inklusif memuat angka seluruh anak yang tertaut',
  b(1)?.pagu === 1700 && b(1)?.realKeu === 400 && b(2)?.pagu === 1500 && b(2)?.realKeu === 400
  && b(6)?.pagu === 1000 && b(7)?.pagu === 500 && b(7)?.realKeu === 0,
  JSON.stringify(h.baris.map(x => [x.id, x.pagu, x.realKeu])));
ok('C2 total = total Rekap Semua termasuk item belum bertanda',
  h.total.pagu === 2070 && h.total.realKeu === 430 && h.tanpaPenanda.jumlahItem === 1 && h.tanpaPenanda.pagu === 70,
  JSON.stringify([h.total, h.tanpaPenanda]));
ok('C3 belum tertaut dilaporkan (Kegiatan B 300/30 tidak dibagi ke Program B)',
  h.belumTertaut.some(x => x.nama === 'Program B' && x.pagu === 300 && x.realKeu === 30)
  && b(8) === undefined && b(9) === undefined);
ok('C4 mode gulung:false tetap perilaku lama (baris langsung)',
  hitungRekapIndikator({ items, rows: realRows, sdBulan: 1, sskRows: SSK, daftarIndikator: indRollup, gulung: false })
    .baris.every(x => x.pagu === x.langsung?.pagu || x.langsung === undefined));

console.log('D. Tahap 4 — sumber kinerja-rekap rollup & LKJIP');
const ambil = async (url: string) => {
  if (url.includes('/api/kinerja/realisasi?')) {
    const sumber = new URL('http://x' + url).searchParams.get('sumber');
    return { ok: true as const, rows: sumber === 'GAJI' ? realRows : [], itemSsk: sumber === 'GAJI' ? items : [], versi: { tipe: 'MURNI', seq: 0 } };
  }
  if (url.includes('/api/kinerja/master/indikator-renaksi')) return { ok: true as const, rows: indRollup };
  if (url.includes('/api/kinerja/master?') && url.includes('tipe=uraian_ssk')) return { ok: true as const, rows: SSK };
  return { ok: true as const, rows: [] };
};
const setRoll = setelanKinerjaRekap({ tahun: 2026, kelompok: 'indikator', gulung: true }, 2026);
ok('D1 setelan gulung tersimpan', setRoll.kelompok === 'indikator' && setRoll.gulung === true);
const tarik = await tarikKinerjaRekap(setRoll, ambil);
const t1 = tarik.baris.find(x => x.kunci === 'ra:1');
ok('D2 baris rollup berkunci ra:<id> dengan angka inklusif',
  t1?.sel.pagu === 1700 && t1?.sel.realKeu === 400 && tarik.baris.some(x => x.kunci === 'ra:6' && x.sel.pagu === 1000),
  JSON.stringify(tarik.baris.map(x => [x.kunci, x.sel.pagu])));
ok('D3 catatan memuat belum bertanda, belum tertaut, dan total Rekap Semua',
  tarik.catatan.some(c => c.includes('belum bertanda'))
  && tarik.catatan.some(c => c.includes('belum tertaut'))
  && tarik.catatan.some(c => c.includes('Total Rekap Semua')));
const tutup = (await DAFTAR_TEMPLAT_T20()).sumberKedua!;
async function DAFTAR_TEMPLAT_T20() {
  const m = await import('../lib/lkjip/sumber/templat');
  return m.DAFTAR_TEMPLAT.find(t => t.id === 'tabel-20-efisiensi-sumber-daya')!;
}
ok('D4 Tabel 20 memakai sumber kedua rollup indikator',
  tutup.sumber === 'kinerja-rekap' && tutup.setelan.kelompok === 'indikator'
  && tutup.setelan.gulung === true && tutup.cocok.jenis === 'indikator');
const utama: HasilTarik = {
  kolom: [{ kunci: 'indikator', label: 'Indikator', jenis: 'teks' }, { kunci: 'anggaran', label: 'Anggaran', jenis: 'rp' }],
  baris: [
    { kunci: 'ra:8', label: 'Indikator Program B1', sel: { indikator: 'Indikator Program B1', program: 'Program B', anggaran: 1 } },
    { kunci: 'ra:9', label: 'Indikator Program B2', sel: { indikator: 'Indikator Program B2', program: 'Program B' } },
  ],
  catatan: [], ringkas: 'uji',
};
const kedua: HasilTarik = {
  kolom: KOLOM_KINERJA_INDIKATOR,
  baris: [
    { kunci: 'ra:8', label: 'Indikator Program B1', sel: { label: 'Indikator Program B1', pagu: 100, realKeu: 10, pctKeu: 10, sisa: 90 } },
    { kunci: 'ra:9', label: 'Indikator Program B2', sel: { label: 'Indikator Program B2', pagu: 200, realKeu: 20, pctKeu: 10, sisa: 180 } },
  ],
  catatan: [], ringkas: 'uji',
};
const bd = bangunBadan(utama, {
  kolom: [{ isi: { jenis: 'sumber', kunci: 'indikator' } }, { isi: { jenis: 'sumber2', kunci: 'pagu' } }],
  sembunyi: [], tebalInduk: true,
}, { hasil: kedua, cocok: { jenis: 'indikator' } });
ok('D5 aturan tanpaRupiah tidak menyembunyikan angka mode rollup (kedua indikator dapat pagu)',
  String(bd.rows[0][1].v) === '100' && String(bd.rows[1][1].v) === '200', JSON.stringify(bd.rows));
const utamaTingkat: HasilTarik = {
  kolom: [{ kunci: 'indikator', label: 'Indikator', jenis: 'teks' }],
  baris: [
    { kunci: 'ra:8', label: 'IK Tujuan', sel: { tujuan: 'TUJUAN A', indikator: 'IK Tujuan' } },
    { kunci: 'ra:9', label: 'IK Sasaran', sel: { sasaran: 'SASARAN A', indikator: 'IK Sasaran' } },
  ],
  catatan: [], ringkas: 'uji',
};
const kolomPaguTingkat = [{ isi: { jenis: 'sumber2', kunci: 'pagu' } as const }];
const bdTujuanBawaan = bangunBadan(utamaTingkat, { kolom: kolomPaguTingkat, sembunyi: [], tebalInduk: false },
  { hasil: kedua, cocok: { jenis: 'indikator' } });
ok('D6 baris Tujuan tidak menampilkan angka sumber kedua secara bawaan; Sasaran tetap tampil',
  bdTujuanBawaan.rows[0][0].v === KOSONG && bdTujuanBawaan.rows[1][0].v === '200',
  JSON.stringify(bdTujuanBawaan.rows.map(r => r[0].v)));
const bdTujuanTampil = bangunBadan(utamaTingkat, {
  kolom: kolomPaguTingkat, sembunyi: [], tebalInduk: false, tampilkanAngkaTujuan: true,
}, { hasil: kedua, cocok: { jenis: 'indikator' } });
ok('D7 opsi Tampilkan anggaran & realisasi di Tujuan membuka kembali angka Tujuan',
  bdTujuanTampil.rows[0][0].v === '100' && bdTujuanTampil.rows[1][0].v === '200',
  JSON.stringify(bdTujuanTampil.rows.map(r => r[0].v)));
const parseOpsiTujuan = TabelPayloadSchema.safeParse({
  kolom: ['Indikator', 'Anggaran'], headerRows: 1,
  rows: [[{ v: 'Indikator' }, { v: 'Anggaran' }], [{ v: 'IK Tujuan' }, { v: '100' }]],
  tautan: {
    sumber: 'renaksi-cetak', setelan: {}, ditarikPada: '2026-12-16 10:00', ringkas: 'uji', catatan: [],
    kolom: [{ isi: { jenis: 'sumber', kunci: 'indikator' } }, { isi: { jenis: 'sumber2', kunci: 'pagu' } }],
    kunciBaris: ['ra:1'], sembunyi: [], tebalInduk: false, tampilkanAngkaTujuan: true,
  },
});
ok('D8 skema menyimpan opsi tampilkan angka Tujuan (tidak dibuang Zod)',
  parseOpsiTujuan.success && parseOpsiTujuan.data.tautan?.tampilkanAngkaTujuan === true,
  parseOpsiTujuan.success ? JSON.stringify(parseOpsiTujuan.data.tautan) : parseOpsiTujuan.error.issues[0]?.message);

console.log('E. Tahap 1 — bahan layar Tautan Induk');
const tRows: BarisTautanInduk[] = rows.map(x => ({
  id: x.id, level: x.level, program: x.program, kegiatan: x.kegiatan, sub_kegiatan: x.sub_kegiatan,
  tujuan: x.tujuan, sasaran: x.sasaran, indikator: x.indikator, induk_indikator_id: x.induk_indikator_id,
})).map(x => (x.id === 4 ? { ...x, induk_indikator_id: null } : x));
const susun = susunTautanInduk(tRows);
const gProgramA = susun.grup.find(g => g.levelAnak === 'program' && g.namaEntitas === 'Program A');
const gKegA = susun.grup.find(g => g.levelAnak === 'kegiatan' && g.namaEntitas === 'Kegiatan A');
const gKegB = susun.grup.find(g => g.levelAnak === 'kegiatan' && g.namaEntitas === 'Kegiatan B');
ok('E1 calon induk satu entitas & saran hanya untuk calon tunggal',
  gKegA?.calon.length === 2
  && gProgramA?.calon.map(c => c.id).join() === '2'
  && gProgramA?.anak.find(a => a.id === 4)?.saran === 2
  && susun.ringkasan.total === 10 && susun.ringkasan.tertaut === 6 && susun.ringkasan.kosong === 4,
  JSON.stringify([susun.ringkasan, susun.grup.map(g => [g.kunci, g.calon.map(c => c.id), g.anak.map(a => [a.id, a.induk_indikator_id, a.saran]), g.perluKeputusan])]));
ok('E2 entitas berindikator banyak dengan anak belum tertaut ditandai perlu keputusan',
  susun.ringkasan.perluKeputusan === 1 && gKegB?.perluKeputusan === true && gKegA?.perluKeputusan === false,
  JSON.stringify([susun.ringkasan, gKegB?.perluKeputusan, gKegA?.perluKeputusan]));
const tDup: BarisTautanInduk[] = [
  { id: 20, level: 'sasaran', program: 'Sasaran X', kegiatan: null, sub_kegiatan: null,
    tujuan: 'Tujuan A', sasaran: null, indikator: 'IK Sasaran X', induk_indikator_id: null },
  { id: 21, level: 'sasaran', program: 'Sasaran Y', kegiatan: null, sub_kegiatan: null,
    tujuan: 'Tujuan A', sasaran: null, indikator: 'IK Sasaran Y', induk_indikator_id: null },
  { id: 22, level: 'program', program: 'Program D', kegiatan: null, sub_kegiatan: null,
    tujuan: null, sasaran: 'Sasaran X', indikator: 'IK Program D1', induk_indikator_id: null },
  { id: 23, level: 'program', program: 'Program D', kegiatan: null, sub_kegiatan: null,
    tujuan: null, sasaran: 'Sasaran Y', indikator: 'IK Program D2', induk_indikator_id: 21 },
];
const susunDup = susunTautanInduk(tDup);
const grupDup = susunDup.grup.filter(g => g.levelAnak === 'program' && g.namaEntitas === 'Program D');
ok('E3 program bernama sama di dua sasaran dipecah per sasaran; calon induk tiap sasaran tampil',
  grupDup.length === 2
  && grupDup.some(g => g.namaInduk === 'Sasaran X' && g.anak.map(a => a.id).join() === '22'
    && g.calon.map(c => c.id).join() === '20')
  && grupDup.some(g => g.namaInduk === 'Sasaran Y' && g.anak.map(a => a.id).join() === '23'
    && g.calon.map(c => c.id).join() === '21' && g.anak[0]?.induk_indikator_id === 21),
  JSON.stringify(grupDup.map(g => [g.namaInduk, g.calon.map(c => c.id), g.anak.map(a => [a.id, a.induk_indikator_id, a.saran])])));
const gKegDup = susunDup.grup.find(g => g.levelAnak === 'kegiatan');
ok('E4 kegiatan tetap melihat semua indikator program bernama sama dari dua sasaran',
  (() => {
    const rows2 = [...tDup,
      { id: 24, level: 'kegiatan', program: 'Program D', kegiatan: 'Kegiatan D', sub_kegiatan: null,
        tujuan: null, sasaran: null, indikator: 'IK Kegiatan D', induk_indikator_id: null }] as BarisTautanInduk[];
    const g = susunTautanInduk(rows2).grup.find(x => x.levelAnak === 'kegiatan' && x.namaEntitas === 'Kegiatan D');
    return g?.calon.map(c => c.id).sort((a, b) => a - b).join() === '22,23';
  })(), gKegDup?.calon.map(c => c.id).join());

console.log('F. Program bernama sama di dua sasaran');
{
  const dupRows: BarisIndikatorRollup[] = [
    B(101, 'tujuan', 'TUJ', 'IK Tuj'),
    B(102, 'sasaran', 'SAS A', 'IK Sas A', { tujuan: 'TUJ', induk_indikator_id: 101 }),
    B(103, 'sasaran', 'SAS B', 'IK Sas B', { tujuan: 'TUJ', induk_indikator_id: 101 }),
    B(104, 'program', 'PROG KEMBAR', 'IK Prog A1', { sasaran: 'SAS A', induk_indikator_id: 102 }),
    B(105, 'program', 'PROG KEMBAR', 'IK Prog A2', { sasaran: 'SAS A', induk_indikator_id: 102 }),
    B(106, 'program', 'PROG KEMBAR', 'IK Prog B1', { sasaran: 'SAS B', induk_indikator_id: 103 }),
    B(107, 'kegiatan', 'PROG KEMBAR', 'IK Keg', { kegiatan: 'KEG', induk_indikator_id: 106 }),
    B(108, 'sub-kegiatan', 'PROG KEMBAR', 'IK Sub', { kegiatan: 'KEG', sub_kegiatan: 'SUB', induk_indikator_id: 107 }),
  ];
  const langsungDup = new Map([[108, { pagu: 1000, realKeu: 100 }]]);
  const rDup = rollupIndikator(dupRows, langsungDup);
  const ad = (id: number) => rDup.baris.get(id) ?? { pagu: 0, realKeu: 0 };
  ok('F1 rollup: kegiatan yang tertaut ke program Sasaran B naik ke Sasaran B saja; Tujuan tidak ganda',
    ad(106).pagu === 1000 && ad(103).pagu === 1000 && ad(102).pagu === 0 && ad(101).pagu === 1000
    && ad(104).pagu === 0 && ad(105).pagu === 0,
    JSON.stringify(dupRows.map(x => [x.id, ad(x.id).pagu])));
  const paguDupRows: BarisPagu[] = dupRows.map(x => ({
    id: x.id, level: x.level, program: x.program, kegiatan: x.kegiatan, sub_kegiatan: x.sub_kegiatan,
    tujuan: x.tujuan, sasaran: x.sasaran, induk_indikator_id: x.induk_indikator_id,
    anggaran_nominal: x.level === 'sub-kegiatan' ? 1000 : null,
  }));
  const pDup = susunPaguRenaksi(paguDupRows);
  const pd = (id: number) => pDup.baris.get(id)?.total ?? 0;
  ok('F2 pagu: paritas rollup & total entitas program dipisah per sasaran',
    pd(106) === 1000 && pd(103) === 1000 && pd(102) === 0 && pd(101) === 1000
    && (pDup.entitas.get('program|SAS A\u0000PROG KEMBAR')?.total.total ?? -1) === 0
    && (pDup.entitas.get('program|SAS B\u0000PROG KEMBAR')?.total.total ?? -1) === 1000
    && dupRows.every(x => (rDup.baris.get(x.id)?.pagu ?? 0) === (pDup.baris.get(x.id)?.total ?? 0)),
    JSON.stringify([dupRows.map(x => [x.id, pd(x.id)]), [...pDup.entitas.entries()].filter(([k]) => k.includes('KEMBAR'))]));
  const unlinkedRows = dupRows.map(x => x.id === 107 ? { ...x, induk_indikator_id: null } : x);
  const rUnlinked = rollupIndikator(unlinkedRows, langsungDup);
  const pUnlinked = susunPaguRenaksi(unlinkedRows.map(x => ({
    id: x.id, level: x.level, program: x.program, kegiatan: x.kegiatan, sub_kegiatan: x.sub_kegiatan,
    tujuan: x.tujuan, sasaran: x.sasaran, induk_indikator_id: x.induk_indikator_id,
    anggaran_nominal: x.level === 'sub-kegiatan' ? 1000 : null,
  })));
  ok('F3 kegiatan belum tertaut ikut program pertama (Sasaran A) dan total Sasaran/Tujuan dihitung sekali',
    (rUnlinked.baris.get(107)?.pagu ?? 0) === 1000
    && (rUnlinked.baris.get(101)?.pagu ?? 0) === 0
    && rUnlinked.belumTertaut.some(x => x.level === 'program' && x.nama === 'PROG KEMBAR' && x.induk === 'SAS A' && x.pagu === 1000)
    && !rUnlinked.belumTertaut.some(x => x.induk === 'SAS B')
    && (pUnlinked.entitas.get('program|SAS A\u0000PROG KEMBAR')?.total.total ?? -1) === 1000
    && (pUnlinked.entitas.get('program|SAS B\u0000PROG KEMBAR')?.total.total ?? -1) === 0
    && (pUnlinked.entitas.get('sasaran|SAS A')?.total.total ?? -1) === 1000
    && (pUnlinked.entitas.get('sasaran|SAS B')?.total.total ?? -1) === 0
    && (pUnlinked.entitas.get('tujuan|TUJ')?.total.total ?? -1) === 1000,
    JSON.stringify([rUnlinked.belumTertaut, [...pUnlinked.entitas.entries()].filter(([k]) => k.includes('KEMBAR') || k.includes('SAS') || k.includes('TUJ'))]));
}

console.log(`\n${lulus} lulus, ${gagal.length} gagal`);
if (gagal.length) { console.error(gagal.join('\n')); process.exit(1); }
