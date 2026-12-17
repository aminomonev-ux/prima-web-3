#!/usr/bin/env npx tsx
// scripts/test-lkjip-sumber-iki.mts — uji sumber LKJIP IKI (butir 1), IKI Rekap (butir 21), dan
// salinan modul PK/IKI (butir 2). Tanpa DB: tarik memakai ambil palsu.
import { readFileSync } from 'node:fs';
import { setelanIki, tarikIki, salinanIki } from '../lib/lkjip/sumber/iki';
import { setelanIkiRekap, tarikIkiRekap, KOLOM_BAWAAN_IKI_REKAP } from '../lib/lkjip/sumber/iki-rekap';
import { setelanPk, tarikPk, salinanPk } from '../lib/lkjip/sumber/pk';
import { DAFTAR_SUMBER, URUTAN_SUMBER } from '../lib/lkjip/sumber';
import type { AmbilJson } from '../lib/lkjip/sumber/umum';
import { htmlSalinan, bacaSalinan } from '../lib/lkjip/salinan-modul';

let lulus = 0, gagal = 0;
const cek = (nama: string, ok: boolean, info = '') => {
  if (ok) { lulus++; console.log(`  ok   ${nama}`); }
  else { gagal++; console.log(`  GAGAL ${nama}${info ? ' — ' + info : ''}`); }
};

const daftar = [
  { id: 11, tahun: '2026', nama: 'Budi', nip: '198001', jabatan: 'Kepala Bidang', varian: 'STANDAR', jenis: 'MURNI', status: 'FINAL' },
  { id: 12, tahun: '2026', nama: 'Sari', nip: '198002', jabatan: 'Analis', varian: 'DIREKTUR', jenis: 'PERUBAHAN', status: 'DRAFT' },
  { id: 13, tahun: '2026', nama: 'Bebas', nip: '198003', jabatan: 'Staf', varian: 'CUSTOM', jenis: 'MURNI', status: 'DRAFT' },
];
const detail: Record<number, unknown> = {
  11: {
    id: 11, tahun: '2026', nama: 'Budi', nip: '198001', jabatan: 'Kepala Bidang', varian: 'STANDAR', jenis: 'MURNI', status: 'FINAL',
    rhk: [
      { id: 101, no_urut: 1, rhk_intervensi: 'RHK Atasan', rhk: 'Layanan publik', aspek_b: 'Persen', indikator: 'Kepuasan', target_tahunan: '90', triwulan: [{ triwulan: 1, target_tw: '20', uraian: 'Uraian 1', target_aksi: 'Aksi 1' }] },
      { id: 102, no_urut: 1, rhk_intervensi: null, rhk: 'Layanan publik', aspek_b: 'Persen', indikator: 'Waktu', target_tahunan: '10', triwulan: [] },
    ],
  },
  12: {
    id: 12, tahun: '2026', nama: 'Sari', nip: '198002', jabatan: 'Analis', varian: 'DIREKTUR', jenis: 'PERUBAHAN', status: 'DRAFT',
    rhk: [{ id: 201, no_urut: 1, rhk_intervensi: null, rhk: 'Analisis', aspek_b: 'Jumlah', indikator: 'Dokumen', target_tahunan: '12', triwulan: [] }],
  },
};

function ambilPalsu(url: string) {
  if (url === '/api/iki?tahun=2026') return Promise.resolve({ ok: true, status: 200, data: daftar });
  const m = url.match(/^\/api\/iki\/(\d+)$/);
  if (m && detail[Number(m[1])]) return Promise.resolve({ ok: true, status: 200, data: detail[Number(m[1])] });
  return Promise.resolve({ ok: false, status: 404, message: 'tidak ada' });
}

console.log('\n[1] Sumber IKI');
{
  const s = setelanIki({ tahun: 2026, nip: '198001' }, 2026);
  const h = await tarikIki(s, ambilPalsu as unknown as AmbilJson);
  cek('dua kartu RHK terbaca', h.baris.length === 2, String(h.baris.length));
  cek('kunci unik walau id beda', new Set(h.baris.map(b => b.kunci)).size === 2);
  cek('nilai kartu pertama', h.baris[0].sel.rhk === 'Layanan publik' && h.baris[0].sel.tw1 === '20' && h.baris[0].sel.target_tahunan === '90');
  cek('uraian & target aksi ikut', h.baris[0].sel.uraian === 'Uraian 1' && h.baris[0].sel.target_aksi === 'Aksi 1');
  cek('ringkas memuat nama & jenis', String(h.ringkas).includes('Budi') && String(h.ringkas).includes('Murni'));
  const s2 = setelanIki({ tahun: 2026, dokumen_id: 12 }, 2026);
  const h2 = await tarikIki(s2, ambilPalsu as unknown as AmbilJson);
  cek('DRAFT varian DIREKTUR terbaca + catatan', h2.baris.length === 1 && (h2.catatan ?? []).some(c => c.includes('DRAFT')), JSON.stringify(h2.catatan));
  const s3 = setelanIki({ tahun: 2026, jabatan: 'Tidak Ada' }, 2026);
  const h3 = await tarikIki(s3, ambilPalsu as unknown as AmbilJson);
  cek('tidak cocok → kosong + catatan', h3.baris.length === 0 && (h3.catatan ?? []).some(c => c.includes('cocok')));
  const s4 = setelanIki({ tahun: 2026, nip: '198003' }, 2026);
  const h4 = await tarikIki(s4, ambilPalsu as unknown as AmbilJson);
  cek('CUSTOM ditunda dengan catatan', h4.baris.length === 0 && (h4.catatan ?? []).some(c => c.includes('CUSTOM')), JSON.stringify(h4.catatan));
}

console.log('\n[21] Sumber IKI Rekap');
{
  const s = setelanIkiRekap({ tahun: 2026 }, 2026);
  cek('status bawaan FINAL', s.status === 'FINAL');
  cek('status kosong dihormati (semua)', setelanIkiRekap({ tahun: 2026, status: '' }, 2026).status === '');
  const panggilan: string[] = [];
  const ambil = (url: string) => {
    panggilan.push(url);
    return Promise.resolve({
      ok: true, status: 200,
      rows: [
        { rhk_id: 7, dokumen_id: 1, tahun: '2026', opd: 'Dinas A', nama: 'Budi', nip: '1', jabatan: 'Kabid', varian: 'STANDAR', jenis: 'MURNI', status: 'FINAL', no_urut: 1, rhk_intervensi: 'Atasan', rhk: 'R1', aspek_b: 'P', indikator: 'I1', target_tahunan: '10', target_tw: ['1', '2', '3', '4'], renaksi_id: null },
        { rhk_id: 8, dokumen_id: 1, tahun: '2026', opd: 'Dinas A', nama: 'Budi', nip: '1', jabatan: 'Kabid', varian: 'STANDAR', jenis: 'MURNI', status: 'FINAL', no_urut: 2, rhk_intervensi: null, rhk: 'R2', aspek_b: 'P', indikator: 'I2', target_tahunan: '10', target_tw: ['', '', '', ''], renaksi_id: null },
      ],
      catatan: ['1 dokumen CUSTOM dilewati'],
    });
  };
  const h = await tarikIkiRekap(s, ambil as unknown as AmbilJson);
  cek('satu panggilan rekap', panggilan.length === 1 && panggilan[0].startsWith('/api/iki/rekap?tahun=2026'));
  cek('dua baris RHK', h.baris.length === 2);
  cek('no urut 1..2', h.baris[0].sel.no === 1 && h.baris[1].sel.no === 2);
  cek('kunci rhk_id', h.baris[0].kunci === 'iki-rekap:7' && h.baris[1].kunci === 'iki-rekap:8');
  cek('TW & identitas terisi', h.baris[0].sel.tw4 === '4' && h.baris[0].sel.nama === 'Budi' && h.baris[0].sel.opd === 'Dinas A');
  cek('catatan ikut', (h.catatan ?? []).some(c => c.includes('CUSTOM')));
  cek('kolom bawaan rekap sah', KOLOM_BAWAAN_IKI_REKAP.every(k => h.kolom.some(x => x.kunci === k)));
  const s2 = setelanIkiRekap({ tahun: 2026, opd: 'Dinas B', varian: 'STANDAR', jenis: 'PERUBAHAN', status: '' }, 2026);
  await tarikIkiRekap(s2, ambil as unknown as AmbilJson);
  cek('saringan masuk kueri', panggilan[1].includes('opd=Dinas+B') && panggilan[1].includes('varian=STANDAR') && panggilan[1].includes('jenis=PERUBAHAN') && !panggilan[1].includes('status='));
}

console.log('\n[2] Salin ke LKJIP: PK & IKI');
{
  const sPk = setelanPk({ tahun: 2026, pihak: 'Dinas A', tampilan: 'anggaran', status: 'DRAFT', dokumen_id: 5 }, 2026);
  cek('setelan PK DRAFT + dokumen_id', sPk.status === 'DRAFT' && sPk.dokumen_id === 5);
  const salPk = salinanPk(sPk);
  const bulatPk = bacaSalinan(htmlSalinan(salPk, ''));
  cek('salinan PK terbaca bulat', !!bulatPk && bulatPk.sumber === 'pk' && (bulatPk.setelan as { status?: string }).status === 'DRAFT' && (bulatPk.setelan as { dokumen_id?: number }).dokumen_id === 5);
  cek('salinan PK berjudul anggaran', salPk.judul.includes('Anggaran') && salPk.kolom.length > 0 && salPk.kolom.length === salPk.judulKolom?.length);

  const dokPkFinal = [{ id: 5, tahun: '2026', unit_pertama: 'Dinas A', jenis_pk: 'MURNI', tanggal_dokumen: '2026-01-02', status: 'DRAFT' }];
  const dokPkFinal2 = [{ ...dokPkFinal[0], status: 'FINAL' }];
  let pkFinal: unknown[] = dokPkFinal;
  const ambilPk = (url: string) => {
    if (url.startsWith('/api/perjanjian-kinerja/dokumen')) return Promise.resolve({ ok: true, status: 200, data: pkFinal } as never);
    return Promise.resolve({ ok: false, status: 404 });
  };
  const hDraft = await tarikPk(sPk, ambilPk as unknown as AmbilJson).catch(e => ({ err: String(e), baris: [] as unknown[], catatan: [] as string[] }));
  cek('tarikPk DRAFT dokumen_id di daftar FINAL -> gagal ramah', 'err' in hDraft || hDraft.baris.length === 0);
  pkFinal = dokPkFinal2;
  const hFinal = await tarikPk(sPk, ambilPk as unknown as AmbilJson);
  cek('dokumen_id tidak ada di status yang diminta -> gagal ramah', hFinal.baris.length === 0 && (hFinal.catatan ?? []).length > 0);

  const salIki = salinanIki({ tahun: 2026, dokumen_id: 11, nip: '198001', jabatan: 'Kepala Bidang', jenis: 'MURNI', status: 'FINAL', varian: 'STANDAR' });
  const bulatIki = bacaSalinan(htmlSalinan(salIki, ''));
  cek('salinan IKI terbaca bulat', !!bulatIki && bulatIki.sumber === 'iki' && (bulatIki.setelan as { dokumen_id?: number }).dokumen_id === 11);
  const salRekap = (await import('../lib/lkjip/sumber/iki-rekap')).salinanIkiRekap({ tahun: 2026, opd: '', varian: '', jenis: '', status: 'FINAL' });
  const bulatRekap = bacaSalinan(htmlSalinan(salRekap, ''));
  cek('salinan IKI Rekap terbaca bulat', !!bulatRekap && bulatRekap.sumber === 'iki-rekap');

  const sumberTxt = readFileSync('lib/lkjip/tautan.ts', 'utf8');
  cek('SumberTaut memuat iki & iki-rekap', sumberTxt.includes("'iki'") && sumberTxt.includes("'iki-rekap'"));
  cek('DAFTAR_SUMBER mendaftar iki & iki-rekap', !!DAFTAR_SUMBER['iki'] && !!DAFTAR_SUMBER['iki-rekap']);
  cek('URUTAN_SUMBER memuat keduanya di akhir', URUTAN_SUMBER.indexOf('iki') > URUTAN_SUMBER.indexOf('pk') && URUTAN_SUMBER.includes('iki-rekap'));
  const formTxt = readFileSync('app/(dashboard)/perjanjian-kinerja/form/form-client.tsx', 'utf8');
  const ikiTxt = readFileSync('app/(dashboard)/iki/[id]/editor-client.tsx', 'utf8');
  cek('tombol Salin ke LKJIP di Form PK', formTxt.includes('SalinKeLkjip') && formTxt.includes('salinanPk'));
  cek('tombol Salin ke LKJIP di editor IKI', ikiTxt.includes('SalinKeLkjip') && ikiTxt.includes('salinanIki'));
}

console.log(`\nRingkasan: ${lulus} lulus, ${gagal} gagal`);
process.exit(gagal ? 1 : 0);
