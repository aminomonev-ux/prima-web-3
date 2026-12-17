#!/usr/bin/env npx tsx
// Uji: ringkasan sumber panjang (>500) tidak lagi menolak Simpan blok LKJIP (temuan template E-Anggaran).
import { TautanSchema, TabelPayloadSchema } from '../lib/lkjip/schemas';
import { BATAS_MASUKAN_TAUTAN } from '../lib/lkjip/tautan';
import { setelanKinerjaRekap } from '../lib/lkjip/sumber/kinerja-rekap';
import { setelanRenaksiCetak } from '../lib/lkjip/sumber/renaksi-cetak';
import { BATAS_FILTER_BARIS } from '../lib/lkjip/sumber/umum';
import { DAFTAR_TEMPLAT } from '../lib/lkjip/sumber/templat';
import { nilaiPerbarui, potongRingkas } from '../lib/lkjip/tautan';

let lulus = 0, gagal = 0;
const cek = (n: string, ok: boolean, info = '') => { if (ok) { lulus++; console.log(`  ok   ${n}`); } else { gagal++; console.log(`  GAGAL ${n}${info ? ' — ' + info : ''}`); } };

const dasar = {
  sumber: 'kinerja-rekap', setelan: { tahun: 2026 },
  kolom: [{ isi: { jenis: 'sumber', kunci: 'label' } }],
  kunciBaris: ['a'], ditarikPada: '2026-12-17 08:34',
};
const panjang = 'E-Anggaran · Rekap s/d Desember 2026 · ' + 'PROGRAM PEMENUHAN UPAYA KESEHATAN PERORANGAN DAN UPAYA KESEHATAN MASYARAKAT, '.repeat(12);
cek('contoh ringkasan memang > 500 karakter', panjang.length > 500);
const hasil = TautanSchema.safeParse({ ...dasar, ringkas: panjang });
cek('ringkasan panjang diterima (tidak ditolak Simpan)', hasil.success, JSON.stringify(hasil.success ? null : hasil.error.issues));
if (hasil.success) {
  cek('ringkasan tersimpan dipotong <= 500', hasil.data.ringkas.length <= 500 && hasil.data.ringkas.endsWith('…'));
  cek('potongan tetap memuat awalan yang dikenali', hasil.data.ringkas.startsWith('E-Anggaran · Rekap s/d Desember 2026'));
}
const normal = TautanSchema.safeParse({ ...dasar, ringkas: 'Ringkas biasa' });
cek('ringkasan pendek tidak berubah', normal.success && normal.data.ringkas === 'Ringkas biasa');
const r5000 = TautanSchema.safeParse({ ...dasar, ringkas: 'r'.repeat(5000) });
cek('ringkasan 5000 karakter (daftar fokus panjang) diterima & dipotong', r5000.success && r5000.data.ringkas.length <= 500);
const raksasa = TautanSchema.safeParse({ ...dasar, ringkas: 'x'.repeat(BATAS_MASUKAN_TAUTAN + 1) });
cek('ringkasan di atas batas masukan tetap ditolak', !raksasa.success);

// Regresi 17-12-2026: filter banyak baris membuat setelan > 4000 karakter dan dulu menolak Simpan.
const barisBanyak = Array.from({ length: 60 }, (_, i) => `Sub Kegiatan ${i + 1} ${'Uraian Pekerjaan Panjang '.repeat(4)}`.trim());
const setelanBanyak = { tahun: 2026, fProgram: barisBanyak, fKegiatan: barisBanyak, fSubKegiatan: barisBanyak };
cek('contoh setelan banyak baris memang > 4000 karakter', JSON.stringify(setelanBanyak).length > 4000);
const tautanBanyak = TautanSchema.safeParse({ ...dasar, setelan: setelanBanyak, ringkas: panjang });
cek('setelan banyak baris diterima (tidak ditolak Simpan)', tautanBanyak.success, JSON.stringify(tautanBanyak.success ? null : tautanBanyak.error.issues.slice(0, 2)));
if (tautanBanyak.success) {
  const payloadBanyak = TabelPayloadSchema.safeParse({
    judul: '', kolom: ['Uraian'], headerRows: 0, rows: [[{ v: 'A' }]], tautan: tautanBanyak.data,
  });
  cek('payload tabel tertaut dengan setelan banyak baris diterima', payloadBanyak.success);
  cek('nama filter banyak baris tidak ikut terpotong', payloadBanyak.success && (payloadBanyak.data.tautan?.setelan.fSubKegiatan as unknown[]).length === 60);
}
const setelanRaksasa = TautanSchema.safeParse({ ...dasar, setelan: { ...setelanBanyak, catatan: 'x'.repeat(BATAS_MASUKAN_TAUTAN + 1) } });
cek('setelan di atas batas masukan tetap ditolak', !setelanRaksasa.success);

// Regresi 17-12-2026: ringkas >500 dipotong saat Simpan, jadi Periksa berikutnya harus membandingkan
// versi terpotong; kalau tidak, blok selalu dianggap basi sesudah Perbarui.
const tautanPanjang = TautanSchema.parse({ ...dasar, ringkas: panjang });
const payloadUji = {
  judul: '', kolom: ['Uraian'], headerRows: 0, rows: [[{ v: 'A' }]], tautan: tautanPanjang,
} as unknown as Parameters<typeof nilaiPerbarui>[0];
const hasilUji = {
  kolom: [{ kunci: 'label', label: 'Uraian', jenis: 'teks' as const }],
  baris: [{ kunci: 'a', label: 'A', sel: { label: 'A' } }],
  catatan: [], ringkas: panjang,
};
const nilai1 = nilaiPerbarui(payloadUji, hasilUji);
cek('ringkas panjang: sesudah Perbarui tidak dianggap basi lagi', nilai1.sama && nilai1.metaSama);
const tautanBaru = TautanSchema.parse(JSON.parse(JSON.stringify(nilai1.tautanBaru)));
const nilai2 = nilaiPerbarui({ ...payloadUji, tautan: tautanBaru }, hasilUji);
cek('ringkas panjang: tautanBaru tersimpan cocok dengan sumber (stabil)', nilai2.sama && tautanBaru.ringkas === potongRingkas(panjang));

// Semua templat "Tabel dari Modul": penanda yang dibawa templat tetap muat skema setelah ringkas panjang.
for (const t of DAFTAR_TEMPLAT) {
  const payload = TabelPayloadSchema.safeParse({
    judul: t.label,
    kolom: t.kolom.map(k => k.judul),
    rows: [t.kolom.map(() => '')],
    tautan: {
      sumber: t.sumber,
      setelan: t.setelan,
      kolom: t.kolom.map(k => ({ isi: k.taut.isi, format: k.taut.format, desimal: k.taut.desimal })),
      kunciBaris: ['a'],
      ringkas: `${t.label} · ${'fokus "PROGRAM PEMENUHAN UPAYA KESEHATAN PERORANGAN DAN UPAYA KESEHATAN MASYARAKAT" · '.repeat(8)}`,
      ditarikPada: '2026-12-17 08:34',
    },
  });
  cek(`templat ${t.id}: diterima skema & ringkas dipotong`, payload.success && (payload.data.tautan?.ringkas.length ?? 0) <= 500, payload.success ? '' : JSON.stringify(payload.error.issues.slice(0, 2)));
}

const nama500 = Array.from({ length: 500 }, (_, i) => `Baris ${i + 1}`);
cek('batas filter server = 500 (sama dengan batas baris tabel LKJIP)', BATAS_FILTER_BARIS === 500);
cek('E-Anggaran Rekap: 500 nama filter tersimpan utuh', setelanKinerjaRekap({ fSubKegiatan: nama500 }, 2026).fSubKegiatan?.length === 500);
cek('Renaksi: 500 nama filter tersimpan utuh', setelanRenaksiCetak({ fSubKegiatan: nama500 }, 2026).fSubKegiatan?.length === 500);
cek('nama filter di atas 500 dipotong ke batas', setelanKinerjaRekap({ fSubKegiatan: [...nama500, 'lebih'] }, 2026).fSubKegiatan?.length === 500);

console.log(`\nRingkasan: ${lulus} lulus, ${gagal} gagal`);
process.exit(gagal ? 1 : 0);
