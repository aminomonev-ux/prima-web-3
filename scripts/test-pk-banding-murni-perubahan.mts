#!/usr/bin/env npx tsx
// Uji murni: banding PK Murni ↔ Perubahan (13), Keselarasan (17/22), Data Modul Basi (4), notifikasi (24).
import { bandingMurniPerubahan, kalimatRingkasBanding } from '../lib/pk/banding-murni-perubahan';
import { susunKeselarasan } from '../lib/renaksi/keselarasan';
import { ringkasKesegaranDokumen } from '../lib/lkjip/kesegaran';
import { ringkasDampakRenaksi, kunciDedupNotif, penerimaNotifRenaksi } from '../lib/renaksi/notif-dampak';

let lulus = 0, gagal = 0;
const cek = (n: string, ok: boolean, info = '') => { if (ok) { lulus++; console.log(`  ok   ${n}`); } else { gagal++; console.log(`  GAGAL ${n}${info ? ' — ' + info : ''}`); } };

console.log('\n[13] banding PK Murni ↔ Perubahan');
{
  const murni = {
    lampiran: [
      { level: 'program', program: 'Program A', uraian: 'Uraian 1', indikator: 'Indikator 1', target: '100', satuan: 'persen' },
      { level: 'kegiatan', program: 'Program A', kegiatan: 'Keg 1', uraian: 'Uraian 2', indikator: 'Indikator 2', target: '10', satuan: 'dok' },
      { level: 'kegiatan', program: 'Program A', kegiatan: 'Keg 1', uraian: 'Uraian 3', indikator: 'Indikator 3', target: '5', satuan: 'kali' },
    ],
    anggaran: [
      { program: 'Program A', uraian: 'Belanja 1', keterangan_sumber: 'APBD', nominal: 1000 },
      { program: 'Program A', uraian: 'Belanja 2', keterangan_sumber: 'BLUD', nominal: 500 },
    ],
  };
  const perubahan = {
    lampiran: [
      { ...murni.lampiran[0], target: '120', satuan: 'persen' },
      { ...murni.lampiran[1], indikator: 'Indikator 2 baru' },
      { level: 'kegiatan', program: 'Program A', kegiatan: 'Keg 9', uraian: 'Uraian baru', indikator: 'Indikator 9', target: '1', satuan: 'kali' },
    ],
    anggaran: [
      { ...murni.anggaran[0], nominal: 1500 },
      { program: 'Program A', uraian: 'Belanja baru', keterangan_sumber: 'APBD', nominal: 300 },
    ],
  };
  const h = bandingMurniPerubahan(murni, perubahan);
  const ubahTarget = h.berubah.some(b => b.kolom.some(k => k[0] === 'Target' && k[1] === '100' && k[2] === '120'));
  cek('perubahan target terdeteksi lama → baru', ubahTarget);
  const ubahInd = h.berubah.some(b => b.kolom.some(k => k[0] === 'Indikator'));
  cek('perubahan indikator terdeteksi', ubahInd);
  const ubahNom = h.berubah.some(b => b.kolom.some(k => k[0] === 'Nominal' && k[1] === '1000' && k[2] === '1500'));
  cek('perubahan nominal anggaran terdeteksi', ubahNom);
  cek('baru: 1 lampiran + 1 anggaran', h.baru.length === 2 && h.baru.some(x => x.bagian === 'lampiran') && h.baru.some(x => x.bagian === 'anggaran'));
  cek('hilang: 1 lampiran + 1 anggaran', h.hilang.length === 2);
  cek('ringkasan menyebut 3 berubah, 2 baru, 2 hilang', kalimatRingkasBanding(h) === '3 baris berubah, 2 baru, 2 hilang', kalimatRingkasBanding(h));

  const tanpaMurni = bandingMurniPerubahan({ lampiran: [], anggaran: [] }, perubahan);
  cek('dokumen tanpa Murni: semua baris baru', tanpaMurni.berubah.length === 0 && tanpaMurni.baru.length > 0 && tanpaMurni.hilang.length === 0);

  const kembarMurni = { lampiran: [murni.lampiran[0], murni.lampiran[0]], anggaran: [] };
  const kembarPer = { lampiran: [{ ...murni.lampiran[0], target: '200' }, { ...murni.lampiran[0], target: '300' }], anggaran: [] };
  const hk = bandingMurniPerubahan(kembarMurni, kembarPer);
  cek('kembar dipasangkan berurutan', hk.berubah.length === 2 && hk.berubah[0].kolom[0][2] === '200' && hk.berubah[1].kolom[0][2] === '300');
}

console.log('\n[17/22] susunKeselarasan');
{
  const renaksi = [
    { id: 1, level: 'kegiatan', entitas: 'Program A', indikator: 'Ind 1', target: '100' },
    { id: 2, level: 'program', entitas: 'Program B', indikator: 'Ind 2', target: '50' },
    { id: 3, level: 'kegiatan', entitas: 'Program C', indikator: 'Ind 3', target: '10' },
  ];
  const iki = [
    { renaksi_id: 1, dokumen_id: 10, status: 'DRAFT', beda: true },
    { renaksi_id: 1, dokumen_id: 11, status: 'FINAL', beda: false },
  ];
  const pk = [
    { renaksi_id: 1, sumber: 'master' as const, status: 'FINAL' },
    { renaksi_id: 2, sumber: 'lampiran' as const, status: 'DRAFT', beda: true },
  ];
  const ea = [{ id: 1, pagu: 1000, realKeu: 500, tertaut: true }, { id: 2, pagu: 0, realKeu: 0, tertaut: false }];
  const h = susunKeselarasan({ renaksi, iki, pk, eanggaran: ea });
  const b1 = h.baris.find(b => b.id === 1)!;
  cek('IKI dipisah DRAFT/FINAL', b1.iki.dipakaiDraft === 1 && b1.iki.dipakaiFinal === 1 && b1.iki.dokumenDraft === 1 && b1.iki.dokumenFinal === 1);
  cek('PK master + lampiran DRAFT', b1.pk.master === 1 && b1.pk.lampiranDraft === 0);
  cek('beda IKI ditandai', b1.beda === 'iki' && b1.bedaIki === true);
  const b2 = h.baris.find(b => b.id === 2)!;
  cek('beda PK ditandai', b2.beda === 'pk' && b2.bedaPk === true);
  cek('E-Anggaran pagu/real/persen/tertaut', b1.eanggaran?.pagu === 1000 && b1.eanggaran?.persen === 50 && b1.eanggaran?.tertaut === true);
  cek('ringkasan: indikator 3, belum IKI 2, belum PK 1, beda 2', h.ringkasan.indikator === 3 && h.ringkasan.belumIki === 2 && h.ringkasan.belumPk === 1 && h.ringkasan.beda === 2, JSON.stringify(h.ringkasan));
  cek('ringkasan E-Anggaran: belum beranggaran 2, belum tertaut 2', h.ringkasan.belumEanggaran === 2 && h.ringkasan.belumTertautEanggaran === 2);
  const tanpaIki = susunKeselarasan({ renaksi, iki: null, pk, eanggaran: null });
  cek('tanpa izin IKI: bagian IKI tidak diisi (bukan nol data)', tanpaIki.baris.every(b => b.iki.dipakaiDraft === 0) && tanpaIki.ringkasan.dipakaiIki === 0 && tanpaIki.baris[0].eanggaran === null);
}

console.log('\n[4] ringkasKesegaranDokumen');
{
  const dok = [
    { id: 1, judul: 'LKJIP 2026', tahun: 2026, status: 'FINAL' },
    { id: 2, judul: 'LKJIP 2025', tahun: 2025, status: 'DRAFT' },
    { id: 3, judul: 'LKJIP 2024', tahun: 2024, status: 'FINAL' },
  ];
  const hasil = [
    { dokumenId: 1, blockId: 10, letak: 'BAB I', judul: 'Tabel A', hasil: { blockId: 10, status: 'berubah' as const, ringkas: 'PK · 2026' } },
    { dokumenId: 1, blockId: 11, letak: 'BAB I', judul: 'Tabel B', hasil: { blockId: 11, status: 'sama' as const } },
    { dokumenId: 1, blockId: 12, letak: 'BAB II', judul: 'Tabel C', hasil: { blockId: 12, status: 'gagal' as const, pesan: '403' } },
    { dokumenId: 2, blockId: 20, letak: 'BAB I', judul: 'Tabel D', hasil: { blockId: 20, status: 'berubah' as const, ringkas: 'Renaksi · 2025' } },
    { dokumenId: 3, blockId: 30, letak: 'BAB I', judul: 'Tabel E', hasil: { blockId: 30, status: 'sama' as const } },
  ];
  const r = ringkasKesegaranDokumen(dok, hasil);
  cek('hanya blok berubah yang tampil (2)', r.baris.length === 2);
  cek('jumlah dokumen unik (2)', r.jumlahDokumen === 2);
  cek('blok gagal tidak dihitung', !r.baris.some(b => b.judulBlok === 'Tabel C'));
  cek('baris membawa judul dokumen & letak', r.baris[0].judulDokumen === 'LKJIP 2026' && r.baris[0].letak === 'BAB I' && r.baris[0].status === 'FINAL');
}

console.log('\n[24] notifikasi Renaksi');
{
  const dasar = { tahun: 2026, dipakai: ['IKI', 'PK'] as ('IKI' | 'PK')[] };
  cek('simpan biasa tanpa dampak = null', ringkasDampakRenaksi({ ...dasar, jenis: 'simpan', namaLama: 'A', namaBaru: 'B' }) === null);
  cek('dampak kosong = null', ringkasDampakRenaksi({ tahun: 2026, jenis: 'ganti-nama', namaLama: 'A', namaBaru: 'B', dipakai: [] }) === null);
  cek('nama sama = null', ringkasDampakRenaksi({ ...dasar, jenis: 'ganti-nama', namaLama: 'A', namaBaru: 'A' }) === null);
  const g = ringkasDampakRenaksi({ ...dasar, jenis: 'ganti-nama', namaLama: 'Program Lama', namaBaru: 'Program Baru' });
  cek('ganti nama: pesan menyebut lama → baru & modul', !!g && g.tipe === 'RENAKSI_BERUBAH' && g.pesan.includes('Program Lama → Program Baru') && g.pesan.includes('IKI, PK'));
  const hps = ringkasDampakRenaksi({ ...dasar, jenis: 'hapus' });
  cek('hapus: pesan menyebut baris dihapus', !!hps && hps.pesan.includes('dihapus') && hps.jenis === 'hapus');
  cek('dedup per tahun + hari', kunciDedupNotif(2026, '2026-12-17') === 'RENAKSI_BERUBAH|2026|2026-12-17' && kunciDedupNotif(2026, '2026-12-18') !== kunciDedupNotif(2026, '2026-12-17'));
  const pengguna = [
    { role: 'SUPER_ADMIN', username: 'admin' },
    { role: 'ADMIN_KABAG', username: 'kabag' },
    { role: 'TIDAK_DIKENAL', username: 'aneh' },
  ];
  const pen = penerimaNotifRenaksi(pengguna, 'admin');
  cek('pembuat tidak menerima; peran tak dikenal dilewati', pen.every(p => p.recipient !== '__SUPER_ADMIN__') && pen.length > 0 && !pen.some(p => p.role === 'TIDAK_DIKENAL'));
  const tanpa = penerimaNotifRenaksi([{ role: 'TIDAK_DIKENAL', username: 'x' }], 'y');
  cek('tidak dikenal semua = tidak kirim ke siapa pun', tanpa.length === 0);
}

console.log(`\nRingkasan: ${lulus} lulus, ${gagal} gagal`);
process.exit(gagal ? 1 : 0);
