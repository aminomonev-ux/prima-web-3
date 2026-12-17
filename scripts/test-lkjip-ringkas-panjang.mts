#!/usr/bin/env npx tsx
// Uji: ringkasan sumber panjang (>500) tidak lagi menolak Simpan blok LKJIP (temuan template E-Anggaran).
import { TautanSchema, TabelPayloadSchema } from '../lib/lkjip/schemas';
import { DAFTAR_TEMPLAT } from '../lib/lkjip/sumber/templat';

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
const raksasa = TautanSchema.safeParse({ ...dasar, ringkas: 'x'.repeat(5000) });
cek('ringkasan ekstrem (>4000) tetap ditolak', !raksasa.success);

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

console.log(`\nRingkasan: ${lulus} lulus, ${gagal} gagal`);
process.exit(gagal ? 1 : 0);
