// lib/lkjip/sumber/templat.ts — bentuk tabel LKJIP yang paling sering dipakai, satu klik.
// Templat hanya MENGISI modal (sumber, setelan, kolom); pratinjau & Masukkan tetap di tangan
// orangnya, jadi templat tidak punya jalur tulis sendiri (L78).

import type { KolomTaut, SumberKedua } from '../tautan';
import type { IdSumber } from './index';

export interface KolomTemplat { judul: string; align: 'left' | 'center' | 'right'; taut: KolomTaut }
export interface TemplatTabel {
  id:         string;
  label:      string;
  keterangan: string;
  sumber:     IdSumber;
  setelan:    Record<string, unknown>;
  kolom:      KolomTemplat[];
  /** Kolom yang mengikuti setelan (mis. jumlah tahun Tabel 16). */
  kolomUntuk?: (setelan: Record<string, unknown>, tahunDokumen: number) => KolomTemplat[];
  /** Kepala bertingkat (konsep tabel-excel Tahap B): judul kelompok di atas kolom `dari..sampai`. */
  kelompok?:  { judul: string; dari: number; sampai: number }[];
  /** Kepala kelompok yang bergantung setelan (mis. nama tahun pada Tabel 16). */
  kelompokUntuk?: (setelan: Record<string, unknown>, tahunDokumen: number) => { judul: string; dari: number; sampai: number }[];
  /** Sumber kedua untuk kolom `sumber2` — templat mengisi bagian 1b sekaligus (mis. rupiah E-Anggaran). */
  sumberKedua?: SumberKedua;
}

const sumber = (kunci: string, lain: Partial<KolomTaut> & { isiLain?: string[] } = {}): KolomTaut => {
  const { isiLain, ...sisa } = lain;
  return { isi: { jenis: 'sumber', kunci, ...(isiLain?.length ? { kunciLain: isiLain } : {}) }, ...sisa };
};

export const DAFTAR_TEMPLAT: TemplatTabel[] = [
  {
    id: 'program-kegiatan-indikator',
    label: 'Program/Kegiatan · Indikator Kinerja · Target',
    keterangan: 'Program dan kegiatan dalam SATU kolom — indikator satu program digabung jadi satu sel, kegiatannya di bawah · target tahunan (Renaksi)',
    sumber: 'renaksi-cetak',
    // `gabung`: indikator satu program dirapatkan dulu, jadi sel program menutup semuanya (bentuk LKJIP biasa).
    setelan: { mode: 'gabung', levels: { tujuan: false, sasaran: false, program: true, kegiatan: true, 'sub-kegiatan': false } },
    kolom: [
      { judul: 'No', align: 'center', taut: { isi: { jenis: 'nomor' } } },
      // Satu kolom dari dua kolom sumber: tiap baris Renaksi hanya mengisi kolom tingkatnya sendiri.
      { judul: 'Program/Kegiatan', align: 'left', taut: sumber('program', { gabungSama: true, isiLain: ['kegiatan'] }) },
      { judul: 'Indikator Kinerja', align: 'left', taut: sumber('indikator') },
      { judul: 'Target', align: 'right', taut: sumber('tahunan') },
    ],
  },
  {
    id: 'program-kegiatan-anggaran-kinerja',
    label: 'Program/Kegiatan · Indikator · Target · Anggaran & Realisasi',
    keterangan: 'Program/kegiatan + indikator + target (Renaksi) · Anggaran (Rp), Realisasi (Rp), % Capaian dari E-Anggaran Rekap S/D Program — dasar pagunya sama dengan realisasinya',
    sumber: 'renaksi-cetak',
    setelan: { mode: 'gabung', levels: { tujuan: false, sasaran: false, program: true, kegiatan: true, 'sub-kegiatan': false } },
    sumberKedua: { sumber: 'kinerja-rekap', setelan: { sdBulan: 12, versi: 'berlaku', kedalaman: 'program' }, cocok: { jenis: 'program' } },
    kolom: [
      { judul: 'No', align: 'center', taut: { isi: { jenis: 'nomor' } } },
      { judul: 'Program/Kegiatan', align: 'left', taut: sumber('program', { gabungSama: true, isiLain: ['kegiatan'] }) },
      { judul: 'Indikator Kinerja', align: 'left', taut: sumber('indikator') },
      { judul: 'Target', align: 'right', taut: sumber('tahunan') },
      // Ketiganya dari baris E-Anggaran yang sama: memakai anggaran Renaksi membuat pagu & % tidak sepadan.
      { judul: 'Anggaran (Rp)', align: 'right', taut: { isi: { jenis: 'sumber2', kunci: 'pagu' } } },
      { judul: 'Realisasi (Rp)', align: 'right', taut: { isi: { jenis: 'sumber2', kunci: 'realKeu' } } },
      { judul: '% Capaian', align: 'right', taut: { isi: { jenis: 'sumber2', kunci: 'pctKeu' } } },
    ],
  },
  {
    id: 'tabel-14-capaian-tahunan',
    label: 'Tabel 14 · Capaian Kinerja Tahun X',
    keterangan: 'Tujuan/Sasaran · indikator · satuan · target · realisasi · persentase · target akhir RPD (Renaksi)',
    sumber: 'renaksi-cetak',
    setelan: { mode: 'flat', levels: { tujuan: true, sasaran: true, program: false, kegiatan: false, 'sub-kegiatan': false } },
    kolom: [
      { judul: 'No', align: 'center', taut: { isi: { jenis: 'nomorTingkat' } } },
      { judul: 'Tujuan/Sasaran Strategis', align: 'left', taut: sumber('sasaran', { gabungSama: true, isiLain: ['tujuan'] }) },
      { judul: 'Indikator Kinerja', align: 'left', taut: sumber('indikator') },
      { judul: 'Satuan', align: 'center', taut: sumber('satuan') },
      { judul: 'Target', align: 'right', taut: sumber('tahunan') },
      { judul: 'Realisasi', align: 'right', taut: sumber('akhir') },
      { judul: 'Persentase', align: 'right', taut: sumber('capaian') },
      { judul: 'Target Akhir RPD', align: 'right', taut: sumber('rpjmd') },
    ],
  },
  {
    id: 'tabel-15-perbandingan-target',
    label: 'Tabel 15 · Perbandingan Target & Realisasi',
    keterangan: 'Tujuan/Sasaran · indikator · target · realisasi · capaian · kategori & sumber data (isian tangan)',
    sumber: 'renaksi-cetak',
    setelan: { mode: 'flat', levels: { tujuan: true, sasaran: true, program: false, kegiatan: false, 'sub-kegiatan': false } },
    kolom: [
      { judul: 'No', align: 'center', taut: { isi: { jenis: 'nomorTingkat' } } },
      { judul: 'Tujuan/Sasaran', align: 'left', taut: sumber('sasaran', { gabungSama: true, isiLain: ['tujuan'] }) },
      { judul: 'Indikator Kinerja', align: 'left', taut: sumber('indikator') },
      { judul: 'Target', align: 'right', taut: sumber('tahunan') },
      { judul: 'Realisasi', align: 'right', taut: sumber('akhir') },
      { judul: 'Capaian (%)', align: 'right', taut: sumber('capaian') },
      { judul: 'Kategori', align: 'left', taut: { isi: { jenis: 'tangan', nilai: {} } } },
      { judul: 'Sumber Data', align: 'left', taut: { isi: { jenis: 'tangan', nilai: {} } } },
    ],
  },
  {
    id: 'tabel-16-realisasi-tiga-tahun',
    label: 'Tabel 16 · Realisasi Kinerja 3 Tahun',
    keterangan: 'Tujuan/Sasaran · indikator · target, realisasi, capaian per tahun (pilih tahun di setelan)',
    sumber: 'renaksi-cetak',
    setelan: { mode: 'flat', multiTahun: 3, levels: { tujuan: false, sasaran: true, program: false, kegiatan: false, 'sub-kegiatan': false } },
    kolom: [
      { judul: 'Tujuan/Sasaran', align: 'left', taut: sumber('sasaran', { gabungSama: true }) },
      { judul: 'Indikator Kinerja', align: 'left', taut: sumber('indikator') },
      { judul: 'Target', align: 'right', taut: sumber('y0:tahunan') },
      { judul: 'Realisasi', align: 'right', taut: sumber('y0:akhir') },
      { judul: 'Capaian (%)', align: 'right', taut: sumber('y0:capaian') },
      { judul: 'Target', align: 'right', taut: sumber('y1:tahunan') },
      { judul: 'Realisasi', align: 'right', taut: sumber('y1:akhir') },
      { judul: 'Capaian (%)', align: 'right', taut: sumber('y1:capaian') },
      { judul: 'Target', align: 'right', taut: sumber('y2:tahunan') },
      { judul: 'Realisasi', align: 'right', taut: sumber('y2:akhir') },
      { judul: 'Capaian (%)', align: 'right', taut: sumber('y2:capaian') },
    ],
    kolomUntuk: s => {
      const daftar = Array.isArray(s.tahunList) ? (s.tahunList as number[]).slice(0, 3) : [];
      const jumlah = Math.max(2, Math.min(3, daftar.length || 3));
      return [
        { judul: 'Tujuan/Sasaran', align: 'left', taut: sumber('sasaran', { gabungSama: true }) },
        { judul: 'Indikator Kinerja', align: 'left', taut: sumber('indikator') },
        ...Array.from({ length: jumlah }, (_, i) => [
          { judul: 'Target', align: 'right' as const, taut: sumber(`y${i}:tahunan`) },
          { judul: 'Realisasi', align: 'right' as const, taut: sumber(`y${i}:akhir`) },
          { judul: 'Capaian (%)', align: 'right' as const, taut: sumber(`y${i}:capaian`) },
        ]).flat(),
      ];
    },
    kelompokUntuk: s => {
      const daftar = Array.isArray(s.tahunList) ? (s.tahunList as number[]) : [];
      return daftar.slice(0, 3).map((y, i) => ({ judul: `Tahun ${y}`, dari: 2 + i * 3, sampai: 4 + i * 3 }));
    },
  },
  {
    id: 'tabel-17-tingkat-kemajuan',
    label: 'Tabel 17 · Tingkat Kemajuan',
    keterangan: 'Tujuan/Sasaran · indikator · capaian · target akhir · tingkat kemajuan (isian tangan)',
    sumber: 'renaksi-cetak',
    setelan: { mode: 'flat', levels: { tujuan: true, sasaran: true, program: false, kegiatan: false, 'sub-kegiatan': false } },
    kolom: [
      { judul: 'No', align: 'center', taut: { isi: { jenis: 'nomorTingkat' } } },
      { judul: 'Tujuan/Sasaran', align: 'left', taut: sumber('sasaran', { gabungSama: true }) },
      { judul: 'Indikator Kinerja', align: 'left', taut: sumber('indikator') },
      { judul: 'Capaian (%)', align: 'right', taut: sumber('capaian') },
      { judul: 'Target Akhir', align: 'right', taut: sumber('rpjmd') },
      { judul: 'Tingkat Kemajuan', align: 'left', taut: { isi: { jenis: 'tangan', nilai: {} } } },
    ],
  },
  {
    id: 'tabel-19-analisis-penyebab',
    label: 'Tabel 19 · Analisis Penyebab',
    keterangan: 'Tujuan/Sasaran · indikator · target · realisasi · capaian · kategori, analisis, solusi (isian tangan)',
    sumber: 'renaksi-cetak',
    setelan: { mode: 'flat', levels: { tujuan: true, sasaran: true, program: false, kegiatan: false, 'sub-kegiatan': false } },
    kolom: [
      { judul: 'No', align: 'center', taut: { isi: { jenis: 'nomorTingkat' } } },
      { judul: 'Tujuan/Sasaran', align: 'left', taut: sumber('sasaran', { gabungSama: true, isiLain: ['tujuan'] }) },
      { judul: 'Indikator Kinerja', align: 'left', taut: sumber('indikator') },
      { judul: 'Target', align: 'right', taut: sumber('tahunan') },
      { judul: 'Realisasi', align: 'right', taut: sumber('akhir') },
      { judul: '% Capaian', align: 'right', taut: sumber('capaian') },
      { judul: 'Kategori', align: 'left', taut: { isi: { jenis: 'tangan', nilai: {} } } },
      { judul: 'Analisis', align: 'left', taut: { isi: { jenis: 'tangan', nilai: {} } } },
      { judul: 'Solusi', align: 'left', taut: { isi: { jenis: 'tangan', nilai: {} } } },
    ],
  },
  {
    id: 'tabel-20-efisiensi-sumber-daya',
    label: 'Tabel 20 · Efisiensi Sumber Daya',
    keterangan: 'Tujuan/Sasaran · indikator (target, realisasi, capaian) · anggaran & realisasi rollup indikator E-Anggaran · tingkat efisiensi = 100 − % capaian keuangan',
    sumber: 'renaksi-cetak',
    setelan: { mode: 'flat', levels: { tujuan: true, sasaran: true, program: false, kegiatan: false, 'sub-kegiatan': false } },
    sumberKedua: { sumber: 'kinerja-rekap', setelan: { sdBulan: 12, versi: 'berlaku', kedalaman: 'program', kelompok: 'indikator', gulung: true }, cocok: { jenis: 'indikator' } },
    kolom: [
      { judul: 'No', align: 'center', taut: { isi: { jenis: 'nomorTingkat' } } },
      { judul: 'Tujuan/Sasaran', align: 'left', taut: sumber('sasaran', { gabungSama: true, isiLain: ['tujuan'] }) },
      { judul: 'Indikator Kinerja', align: 'left', taut: sumber('indikator') },
      { judul: 'Target', align: 'right', taut: sumber('tahunan') },
      { judul: 'Realisasi', align: 'right', taut: sumber('akhir') },
      { judul: '% Capaian', align: 'right', taut: sumber('capaian') },
      { judul: 'Anggaran (Rp)', align: 'right', taut: { isi: { jenis: 'sumber2', kunci: 'pagu' } } },
      { judul: 'Realisasi (Rp)', align: 'right', taut: { isi: { jenis: 'sumber2', kunci: 'realKeu' } } },
      { judul: '% Capaian Keuangan', align: 'right', taut: { isi: { jenis: 'sumber2', kunci: 'pctKeu' } } },
      { judul: 'Tingkat Efisiensi', align: 'right', taut: { isi: { jenis: 'rumus', ekspresi: '=(1-I)*100' }, format: 'angka', desimal: 2 } },
    ],
  },
  {
    id: 'tabel-21-program-kegiatan-menunjang',
    label: 'Tabel 21 · Program/Kegiatan Menunjang',
    keterangan: 'Dua lajur: Tujuan/Sasaran · indikator · % capaian (kiri, digabung) dan Program/Kegiatan · indikator · % capaian · Menunjang/Tidak Menunjang (kanan); atur level & entitas kanan di setelan',
    sumber: 'renaksi-cetak',
    setelan: {
      mode: 'dua-lajur',
      levels: { tujuan: false, sasaran: true, program: true, kegiatan: true, 'sub-kegiatan': true },
      duaLajur: { kiri: ['tujuan', 'sasaran'], kanan: ['program', 'kegiatan', 'sub-kegiatan'], batasKolom: 4, tampilKosong: true },
    },
    kolom: [
      { judul: 'No', align: 'center', taut: { isi: { jenis: 'nomorTingkat' } } },
      { judul: 'Tujuan/Sasaran', align: 'left', taut: sumber('sasaran', { isiLain: ['tujuan'] }) },
      { judul: 'Indikator Kinerja', align: 'left', taut: sumber('indikator') },
      { judul: '% Capaian', align: 'right', taut: sumber('capaian') },
      { judul: 'Program/Kegiatan', align: 'left', taut: sumber('program', { isiLain: ['kegiatan', 'sub_kegiatan'] }) },
      { judul: 'Indikator Kinerja', align: 'left', taut: sumber('indikator') },
      { judul: '% Capaian', align: 'right', taut: sumber('capaian') },
      { judul: 'Menunjang/Tidak Menunjang', align: 'left', taut: { isi: { jenis: 'tangan', nilai: {} } } },
    ],
  },
  {
    id: 'anggaran-kegiatan',
    label: 'Program/Kegiatan dengan Anggaran',
    keterangan: 'Pagu · realisasi · persen per kegiatan, s/d Desember (E-Anggaran Rekap)',
    sumber: 'kinerja-rekap',
    setelan: { sdBulan: 12, versi: 'berlaku', kedalaman: 'kegiatan' },
    kolom: [
      { judul: 'Program/Kegiatan', align: 'left', taut: sumber('label', { bertingkat: true }) },
      { judul: 'Anggaran (Rp)', align: 'right', taut: sumber('pagu') },
      { judul: 'Realisasi (Rp)', align: 'right', taut: sumber('realKeu') },
      { judul: 'Realisasi (%)', align: 'right', taut: sumber('pctKeu') },
    ],
  },
  {
    id: 'anggaran-sub-kegiatan',
    label: 'Program/Kegiatan/Sub Kegiatan dengan Anggaran',
    keterangan: 'Pagu · realisasi · persen sampai sub kegiatan, s/d Desember (E-Anggaran Rekap)',
    sumber: 'kinerja-rekap',
    setelan: { sdBulan: 12, versi: 'berlaku', kedalaman: 'subkegiatan' },
    kolom: [
      { judul: 'Program/Kegiatan/Sub Kegiatan', align: 'left', taut: sumber('label', { bertingkat: true }) },
      { judul: 'Anggaran (Rp)', align: 'right', taut: sumber('pagu') },
      { judul: 'Realisasi (Rp)', align: 'right', taut: sumber('realKeu') },
      { judul: 'Realisasi (%)', align: 'right', taut: sumber('pctKeu') },
    ],
  },
  {
    id: 'pengukuran-kinerja',
    label: 'Pengukuran Kinerja',
    keterangan: 'Sasaran strategis · indikator · target · realisasi · capaian (Renaksi, indikator sasaran)',
    sumber: 'renaksi-cetak',
    setelan: { mode: 'flat', levels: { tujuan: false, sasaran: true, program: false, kegiatan: false, 'sub-kegiatan': false } },
    kolom: [
      { judul: 'No', align: 'center', taut: { isi: { jenis: 'nomor' } } },
      { judul: 'Sasaran Strategis', align: 'left', taut: sumber('sasaran', { gabungSama: true }) },
      { judul: 'Indikator Kinerja', align: 'left', taut: sumber('indikator') },
      { judul: 'Satuan', align: 'center', taut: sumber('satuan') },
      { judul: 'Target', align: 'right', taut: sumber('tahunan') },
      { judul: 'Realisasi', align: 'right', taut: sumber('akhir') },
      { judul: 'Capaian (%)', align: 'right', taut: sumber('capaian') },
    ],
  },
  {
    id: 'capaian-triwulan',
    label: 'Capaian Kinerja per Triwulan',
    keterangan: 'Indikator sasaran · target · realisasi TW I–IV di bawah satu kepala "Realisasi" · capaian (Renaksi)',
    sumber: 'renaksi-cetak',
    setelan: { mode: 'flat', levels: { tujuan: false, sasaran: true, program: false, kegiatan: false, 'sub-kegiatan': false } },
    kolom: [
      { judul: 'No', align: 'center', taut: { isi: { jenis: 'nomor' } } },
      { judul: 'Indikator Kinerja', align: 'left', taut: sumber('indikator') },
      { judul: 'Satuan', align: 'center', taut: sumber('satuan') },
      { judul: 'Target', align: 'right', taut: sumber('tahunan') },
      { judul: 'TW I', align: 'right', taut: sumber('tw1r') },
      { judul: 'TW II', align: 'right', taut: sumber('tw2r') },
      { judul: 'TW III', align: 'right', taut: sumber('tw3r') },
      { judul: 'TW IV', align: 'right', taut: sumber('tw4r') },
      { judul: 'Capaian (%)', align: 'right', taut: sumber('capaian') },
    ],
    kelompok: [{ judul: 'Realisasi', dari: 4, sampai: 7 }],
  },
  {
    id: 'fisik-keuangan',
    label: 'Realisasi Fisik & Keuangan per Program',
    keterangan: 'Pagu · fisik (target, realisasi) · keuangan (Rp, %) per program, s/d Desember (E-Anggaran Rekap)',
    sumber: 'kinerja-rekap',
    setelan: { sdBulan: 12, versi: 'berlaku', kedalaman: 'program' },
    kolom: [
      { judul: 'Program', align: 'left', taut: sumber('label') },
      { judul: 'Pagu (Rp)', align: 'right', taut: sumber('pagu') },
      { judul: 'Target (%)', align: 'right', taut: sumber('targetPct') },
      { judul: 'Realisasi (%)', align: 'right', taut: sumber('pctFisik') },
      { judul: 'Realisasi (Rp)', align: 'right', taut: sumber('realKeu') },
      { judul: 'Serapan (%)', align: 'right', taut: sumber('pctKeu') },
    ],
    kelompok: [{ judul: 'Fisik', dari: 2, sampai: 3 }, { judul: 'Keuangan', dari: 4, sampai: 5 }],
  },
  {
    id: 'anggaran-program',
    label: 'Realisasi Anggaran per Program',
    keterangan: 'Pagu · realisasi · persen · sisa per program, s/d Desember (E-Anggaran Rekap)',
    sumber: 'kinerja-rekap',
    setelan: { sdBulan: 12, versi: 'berlaku', kedalaman: 'program' },
    // Tanpa kolom No: Rekap menaruh TOTAL di baris pertama, jadi nomor urut akan memberinya "1".
    kolom: [
      { judul: 'Program', align: 'left', taut: sumber('label') },
      { judul: 'Anggaran (Rp)', align: 'right', taut: sumber('pagu') },
      { judul: 'Realisasi (Rp)', align: 'right', taut: sumber('realKeu') },
      { judul: 'Realisasi (%)', align: 'right', taut: sumber('pctKeu') },
      // Format angka (bukan 'rp'): kolom rupiah lain tampil tanpa "Rp" karena judulnya sudah "(Rp)".
      { judul: 'Sisa Anggaran (Rp)', align: 'right', taut: { isi: { jenis: 'rumus', ekspresi: '=B-C' }, format: 'angka', desimal: 0 } },
    ],
  },
  {
    id: 'anggaran-sumber-dana',
    label: 'Realisasi Anggaran per Sumber Dana',
    keterangan: 'Pagu · realisasi · serapan · sisa per sumber dana + jumlah (E-Anggaran Laporan)',
    sumber: 'kinerja-laporan',
    setelan: { tampilan: 'sumber' },
    kolom: [
      { judul: 'No', align: 'center', taut: sumber('no') },
      { judul: 'Sumber Dana', align: 'left', taut: sumber('label') },
      { judul: 'Pagu (Rp)', align: 'right', taut: sumber('pagu') },
      { judul: 'Realisasi (Rp)', align: 'right', taut: sumber('realKeu') },
      { judul: 'Serapan (%)', align: 'right', taut: sumber('pctKeu') },
      { judul: 'Sisa Anggaran (Rp)', align: 'right', taut: sumber('sisa') },
    ],
  },
  {
    id: 'anggaran-blud-kelompok',
    label: 'Realisasi Anggaran BLUD per Kelompok Belanja',
    keterangan: 'Pagu · realisasi · serapan · sisa sampai tingkat kelompok belanja, s/d Desember (BLUD Realisasi)',
    sumber: 'blud-realisasi',
    setelan: { tampilan: 'rekening', sdBulan: 12, kedalaman: 3, sembunyikanNol: true },
    kolom: [
      { judul: 'Uraian', align: 'left', taut: sumber('uraian', { bertingkat: true }) },
      { judul: 'Pagu (Rp)', align: 'right', taut: sumber('pagu') },
      { judul: 'Realisasi (Rp)', align: 'right', taut: sumber('realisasi') },
      { judul: 'Serapan (%)', align: 'right', taut: sumber('persen') },
      { judul: 'Sisa (Rp)', align: 'right', taut: sumber('sisa') },
    ],
  },
  {
    id: 'rab-sub-kegiatan',
    label: 'Rencana Anggaran Biaya (RAB)',
    keterangan: 'Uraian · volume · satuan · harga satuan · jumlah dari satu dokumen RAB (pilih dokumennya sesudah menarik)',
    sumber: 'renaksi-rab',
    setelan: { versi: 'berlaku', tampilan: 'lengkap' },
    kolom: [
      { judul: 'No', align: 'center', taut: sumber('no') },
      { judul: 'Uraian', align: 'left', taut: sumber('uraian', { bertingkat: true }) },
      { judul: 'Volume', align: 'right', taut: sumber('volume') },
      { judul: 'Satuan', align: 'center', taut: sumber('satuan') },
      { judul: 'Harga Satuan (Rp)', align: 'right', taut: sumber('harga') },
      { judul: 'Jumlah (Rp)', align: 'right', taut: sumber('jumlah') },
    ],
  },
  {
    id: 'perjanjian-kinerja',
    label: 'Perjanjian Kinerja',
    keterangan: 'Sasaran · indikator · target dari satu PK FINAL (pilih Pihak Pertama sesudah menarik)',
    sumber: 'pk',
    setelan: { versi: 'berlaku', tampilan: 'kinerja' },
    kolom: [
      { judul: 'No', align: 'center', taut: { isi: { jenis: 'nomor' } } },
      { judul: 'Sasaran', align: 'left', taut: sumber('uraian', { gabungSama: true }) },
      { judul: 'Indikator Kinerja', align: 'left', taut: sumber('indikator') },
      { judul: 'Target', align: 'center', taut: sumber('target') },
    ],
  },
  {
    id: 'tabel-25-kelompok-belanja',
    label: 'Realisasi Anggaran per Kelompok Belanja (Tabel 25)',
    keterangan: 'Tabel 25 · Pegawai · Barang dan Jasa · Modal · Belum dikelompokkan · Jumlah (E-Anggaran)',
    sumber: 'kinerja-kelompok',
    setelan: { tampilan: 'ringkas', sdBulan: 12, versi: 'berlaku' },
    kolom: [
      { judul: 'Kelompok Belanja', align: 'left', taut: sumber('label') },
      { judul: 'Pagu (Rp)', align: 'right', taut: sumber('pagu') },
      { judul: 'Realisasi (Rp)', align: 'right', taut: sumber('realKeu') },
      { judul: '% Realisasi', align: 'right', taut: sumber('pctKeu') },
    ],
  },
  {
    id: 'tabel-26-belanja-pegawai',
    label: 'Realisasi Belanja Pegawai per Sub-jenis (Tabel 26)',
    keterangan: 'Tabel 26 · semua sub-jenis Belanja Pegawai + Belum dikelompokkan + Jumlah (E-Anggaran)',
    sumber: 'kinerja-kelompok',
    setelan: { tampilan: 'per-jenis', jenis: 'PEGAWAI', sdBulan: 12, versi: 'berlaku' },
    kolom: [
      { judul: 'Sub-jenis Belanja', align: 'left', taut: sumber('label') },
      { judul: 'Pagu (Rp)', align: 'right', taut: sumber('pagu') },
      { judul: 'Realisasi (Rp)', align: 'right', taut: sumber('realKeu') },
      { judul: '% Realisasi', align: 'right', taut: sumber('pctKeu') },
    ],
  },
  {
    id: 'tabel-27-belanja-barang-jasa',
    label: 'Realisasi Belanja Barang dan Jasa per Sub-jenis (Tabel 27)',
    keterangan: 'Tabel 27 · semua sub-jenis Barang dan Jasa + Belum dikelompokkan + Jumlah (E-Anggaran)',
    sumber: 'kinerja-kelompok',
    setelan: { tampilan: 'per-jenis', jenis: 'BARANG_JASA', sdBulan: 12, versi: 'berlaku' },
    kolom: [
      { judul: 'Sub-jenis Belanja', align: 'left', taut: sumber('label') },
      { judul: 'Pagu (Rp)', align: 'right', taut: sumber('pagu') },
      { judul: 'Realisasi (Rp)', align: 'right', taut: sumber('realKeu') },
      { judul: '% Realisasi', align: 'right', taut: sumber('pctKeu') },
    ],
  },
  {
    id: 'tabel-28-belanja-modal',
    label: 'Realisasi Belanja Modal per Sub-jenis (Tabel 28)',
    keterangan: 'Tabel 28 · semua sub-jenis Belanja Modal + Belum dikelompokkan + Jumlah (E-Anggaran)',
    sumber: 'kinerja-kelompok',
    setelan: { tampilan: 'per-jenis', jenis: 'MODAL', sdBulan: 12, versi: 'berlaku' },
    kolom: [
      { judul: 'Sub-jenis Belanja', align: 'left', taut: sumber('label') },
      { judul: 'Pagu (Rp)', align: 'right', taut: sumber('pagu') },
      { judul: 'Realisasi (Rp)', align: 'right', taut: sumber('realKeu') },
      { judul: '% Realisasi', align: 'right', taut: sumber('pctKeu') },
    ],
  },
];

// ── Templat pengguna: server jadi sumber utama, peramban hanya cache cepat ────
export const KUNCI_TEMPLAT_CACHE = 'prima:templat-lkjip-v1';
const BATAS_TEMPLAT_PENGGUNA = 20;

function sahkanTemplat(v: unknown): TemplatTabel | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  if (typeof o.id !== 'string' || typeof o.label !== 'string' || !o.label.trim()) return null;
  if (typeof o.sumber !== 'string' || !o.setelan || typeof o.setelan !== 'object' || Array.isArray(o.setelan)) return null;
  if (!Array.isArray(o.kolom) || o.kolom.length === 0 || o.kolom.length > 12) return null;
  const kolom: KolomTemplat[] = [];
  for (const k of o.kolom) {
    if (!k || typeof k !== 'object' || Array.isArray(k)) return null;
    const c = k as Record<string, unknown>;
    if (typeof c.judul !== 'string' || typeof c.align !== 'string' || !['left', 'center', 'right'].includes(c.align)) return null;
    if (!c.taut || typeof c.taut !== 'object' || Array.isArray(c.taut)) return null;
    kolom.push({ judul: c.judul.slice(0, 120), align: c.align as KolomTemplat['align'], taut: c.taut as KolomTaut });
  }
  const sumberKedua = o.sumberKedua && typeof o.sumberKedua === 'object' && !Array.isArray(o.sumberKedua)
    ? o.sumberKedua as SumberKedua : undefined;
  return {
    id: o.id.slice(0, 80), label: o.label.trim().slice(0, 80), keterangan: 'Templat Anda',
    sumber: o.sumber as IdSumber, setelan: o.setelan as Record<string, unknown>, kolom,
    ...(sumberKedua ? { sumberKedua } : {}),
  };
}

export function bacaCacheTemplat(): TemplatTabel[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(KUNCI_TEMPLAT_CACHE);
    if (!raw) return [];
    const arr = JSON.parse(raw) as unknown;
    if (!Array.isArray(arr)) return [];
    return arr.map(sahkanTemplat).filter((t): t is TemplatTabel => t !== null).slice(0, BATAS_TEMPLAT_PENGGUNA);
  } catch { return []; }
}

export function simpanCacheTemplat(daftar: TemplatTabel[]): void {
  try { localStorage.setItem(KUNCI_TEMPLAT_CACHE, JSON.stringify(daftar.slice(0, BATAS_TEMPLAT_PENGGUNA))); } catch { /* kuota penuh / mode privat */ }
}

export function templatDariPresetServer(p: {
  id: number; nama: string; sumber: string; data: Record<string, unknown>;
}): TemplatTabel | null {
  const d = p.data ?? {};
  const kolom = Array.isArray(d.kolom) ? d.kolom : [];
  const setelan = d.setelan && typeof d.setelan === 'object' && !Array.isArray(d.setelan) ? d.setelan as Record<string, unknown> : {};
  return sahkanTemplat({
    id: String(p.id), label: p.nama, keterangan: 'Templat pengguna', sumber: p.sumber,
    setelan, kolom, ...(d.sumberKedua ? { sumberKedua: d.sumberKedua } : {}),
  });
}
