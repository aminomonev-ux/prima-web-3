#!/usr/bin/env npx tsx
// scripts/test-lkjip-banding-versi.mts — ringkasan perbedaan snapshot vs dokumen sekarang.
import { bandingVersi, kalimatBandingVersi, type SnapshotBanding, type DokumenBanding } from '../lib/lkjip/banding-versi';

let lulus = 0;
const gagal: string[] = [];
function ok(nama: string, syarat: unknown, ket = '') {
  if (syarat) { lulus++; console.log(`  ok  ${nama}`); }
  else { gagal.push(nama); console.log(`FAIL  ${nama}${ket ? ' — ' + ket : ''}`); }
}

const snap = (): SnapshotBanding => ({
  judul: 'LKJIP 2026',
  style_config: { margin: { atas: 2.5 }, nomorPerBab: false },
  sections: [
    { old_id: 10, parent_old_id: null, depth: 0, urutan: 0, judul: 'PENDAHULUAN', locked: 1, blocks: [
      { id: 100, tipe: 'NARASI', urutan: 0, payload: { html: '<p>Lama</p>' } },
    ] },
    { old_id: 11, parent_old_id: 10, depth: 1, urutan: 0, judul: 'Latar Belakang', locked: 0, blocks: [] },
    { old_id: 12, parent_old_id: null, depth: 0, urutan: 1, judul: 'PENUTUP', locked: 1, blocks: [] },
  ],
});

const dok = (ubah?: (d: DokumenBanding) => void): DokumenBanding => {
  const d: DokumenBanding = {
    judul: 'LKJIP 2026',
    style_config: { nomorPerBab: false, margin: { atas: 2.5 } },
    tree: [
      { id: 1, parent_id: null, depth: 0, urutan: 0, judul: 'PENDAHULUAN', locked: 1, nomor: 'BAB I', nomorPlain: 'I', children: [
        { id: 2, parent_id: 1, depth: 1, urutan: 0, judul: 'Latar Belakang', locked: 0, nomor: '1.1', nomorPlain: '1.1', children: [], blocks: [] },
      ], blocks: [
        { id: 3, tipe: 'NARASI', urutan: 0, payload: { html: '<p>Lama</p>' } },
      ] },
      { id: 4, parent_id: null, depth: 0, urutan: 1, judul: 'PENUTUP', locked: 1, nomor: 'BAB II', nomorPlain: 'II', children: [], blocks: [] },
    ],
  };
  ubah?.(d);
  return d;
};

const sama = bandingVersi(snap(), dok());
ok('A1 isi sama (urutan kunci JSON beda) → identik', sama.identik && sama.bagianSnapshot === 3 && sama.blokSnapshot === 1, JSON.stringify(sama));
ok('A2 kalimat versi identik menyebut sama', kalimatBandingVersi(sama).includes('sama dengan dokumen sekarang'), kalimatBandingVersi(sama));

const blokBaru = bandingVersi(snap(), dok(d => {
  d.tree[0].blocks[0].payload = { html: '<p>Baru</p>' };
}));
ok('B1 payload blok berubah terdeteksi', !blokBaru.identik && blokBaru.blokBerubah === 1
  && blokBaru.bagianBerubah[0] === 'PENDAHULUAN', JSON.stringify(blokBaru));
ok('B2 kalimat menyebut bagian berubah & jumlah blok', kalimatBandingVersi(blokBaru).includes('PENDAHULUAN')
  && kalimatBandingVersi(blokBaru).includes('1 blok berbeda'), kalimatBandingVersi(blokBaru));

const bagianBaru = bandingVersi(snap(), dok(d => {
  d.tree.push({ id: 9, parent_id: null, depth: 0, urutan: 2, judul: 'LAMPIRAN', locked: 0, nomor: 'BAB III', nomorPlain: 'III', children: [], blocks: [] });
}));
ok('C1 bagian yang hanya ada sekarang akan hilang saat pulihkan', bagianBaru.bagianDihapus.join(',') === 'LAMPIRAN'
  && bagianBaru.bagianDitambah.length === 0, JSON.stringify(bagianBaru));

const bagianHilang = bandingVersi(snap(), dok(d => { d.tree = d.tree.slice(0, 1); }));
ok('C2 bagian yang hanya ada di snapshot akan ditambah', bagianHilang.bagianDitambah.join(',') === 'PENUTUP'
  && bagianHilang.bagianDihapus.length === 0, JSON.stringify(bagianHilang));

const bedaMeta = bandingVersi(snap(), dok(d => { d.judul = 'LKJIP Revisi'; d.style_config = { margin: { atas: 3 } }; }));
ok('D1 judul & gaya berbeda terdeteksi', bedaMeta.judulBerubah && bedaMeta.gayaBerubah
  && kalimatBandingVersi(bedaMeta).includes('Judul dokumen berbeda')
  && kalimatBandingVersi(bedaMeta).includes('Pengaturan halaman/gaya berbeda'), JSON.stringify(bedaMeta));

// E) Rujukan id blok yang dipetakan ulang sesudah Pulihkan tidak dianggap perubahan isi.
const snapRujuk = snap();
snapRujuk.sections[0].blocks.push(
  { id: 201, tipe: 'GRAFIK', urutan: 1, payload: { judul: 'G', tabelBlockId: 100 } },
  { id: 202, tipe: 'NARASI', urutan: 2, payload: { html: '<p><span data-rujuk="100">Tabel 1</span></p>' } },
);
const dokRujuk = dok(d => {
  d.tree[0].blocks.push(
    { id: 50, tipe: 'GRAFIK', urutan: 1, payload: { judul: 'G', tabelBlockId: 3 } },
    { id: 51, tipe: 'NARASI', urutan: 2, payload: { html: '<p><span data-rujuk="3">Tabel 1</span></p>' } },
  );
});
ok('E1 rujukan blok yang dipetakan ulang tetap dianggap sama', bandingVersi(snapRujuk, dokRujuk).identik,
  JSON.stringify(bandingVersi(snapRujuk, dokRujuk)));

console.log(`\n${lulus} lulus, ${gagal.length} gagal`);
if (gagal.length) { console.error(gagal.join('\n')); process.exit(1); }
process.exit(0);
