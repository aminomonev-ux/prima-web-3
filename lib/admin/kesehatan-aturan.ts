// lib/admin/kesehatan-aturan.ts — aturan Kesehatan Sistem (Pusat Kendali K2–K5): versi berjalan, migrasi wajib,
// LibreOffice, dan temuan operasional untuk Pemeriksaan. Konsep: docs/konsep/sistem/CONCEPT-pusat-kendali.md §2.1, §4.2, §5.3.
//
// MURNI & aman-klien: fakta dikumpulkan `lib/admin/kesehatan-sistem.ts`, aturannya di sini supaya bisa diuji. Satu
// aturan untuk tab Status, Pemeriksaan, DAN lonceng — tiga salinan aturan "merah" pasti mulai berbeda pendapat.
import { BATAS_TAHAN_BBA_HARI, masalahLaporanBba, type BarisBbaDrive } from './laporan-bba-drive';
import type { BarisStatus, PeriksaBerbagiTersimpan } from '@/lib/admin/status-keamanan';
import { barisBerbagiDrive } from '@/lib/admin/status-keamanan';
import type { Keadaan } from '@/lib/admin/jadwal-cron';
import type { Temuan } from '@/lib/admin/pemeriksaan';

export interface VersiBuild { commit: string | null; waktu_build: string }

export interface FaktaVersi {
  /** Isi `.next/prima-versi.json` (ditulis postbuild) — null = tidak ada. */
  build: VersiBuild | null;
  /** Commit yang di-checkout di folder aplikasi (`.git`). null = tidak terbaca. */
  folder: string | null;
  /** Kapan proses yang sedang berjalan mulai (WIB). */
  prosesMulai: string;
}

export interface FaktaMesin {
  versi: FaktaVersi;
  /** null = information_schema tak terbaca. */
  migrasiBelum: { berkas: string; hilang: string[] }[] | null;
  /** Lokasi LibreOffice menurut dua pengubah PDF yang ada (K5): PK (`LIBREOFFICE_PATH`) & LKJIP (`LIBREOFFICE_PROGRAM`). */
  libreOffice: { pk: string | null; lkjip: string | null };
}

const pendek = (c: string | null | undefined) => (c ? c.slice(0, 7) : '?');
const tampilWaktu = (w: string) => w.slice(0, 16);

/**
 * K2: yang berjalan = build terakhir HANYA bila build itu lebih tua dari proses. Build yang lebih muda dari proses berarti
 * `npm run build` sudah jalan tapi PM2 belum di-restart — layar masih melayani kode lama.
 */
export function nilaiVersi(v: FaktaVersi): { nada: 'ok' | 'waspada'; nilai: string; catatan?: string } {
  if (!v.build) {
    return { nada: 'waspada', nilai: 'versi build tidak tercatat', catatan: 'Build ulang dengan npm run build (mode pengembangan tidak mencatatnya).' };
  }
  const dasar = `${pendek(v.build.commit)} · dibangun ${tampilWaktu(v.build.waktu_build)}`;
  if (v.build.waktu_build > v.prosesMulai) {
    return { nada: 'waspada', nilai: `${dasar} · belum dijalankan ulang`, catatan: `Aplikasi berjalan sejak ${tampilWaktu(v.prosesMulai)}, sebelum build ini. Jalankan ulang aplikasi (pm2 restart) supaya kode baru dipakai.` };
  }
  if (v.folder && v.build.commit && v.folder !== v.build.commit) {
    return { nada: 'waspada', nilai: `${dasar} · folder sudah ${pendek(v.folder)}`, catatan: 'Kode sudah ditarik tapi belum di-build. Jalankan npm run build lalu jalankan ulang aplikasi.' };
  }
  return { nada: 'ok', nilai: `Berjalan: ${dasar}` };
}

export function teksLibreOffice(lo: FaktaMesin['libreOffice']): { nada: 'ok' | 'waspada'; nilai: string; catatan?: string } {
  if (lo.pk && lo.lkjip) return { nada: 'ok', nilai: 'terpasang (PDF PK dan LKJIP)' };
  const hilang = [!lo.pk && 'PDF PK', !lo.lkjip && 'PDF dan pratinjau LKJIP'].filter(Boolean).join(' dan ');
  return {
    nada: 'waspada', nilai: lo.pk || lo.lkjip ? `sebagian: ${hilang} tidak bisa` : 'tidak terpasang',
    catatan: `${hilang} tidak bisa dibuat. Pasang LibreOffice di server (panduan instalasi); bila terpasang di tempat lain, isi LIBREOFFICE_PATH / LIBREOFFICE_PROGRAM di .env.local.`,
  };
}

/** Baris tambahan tab Status. TIDAK ikut menurunkan tingkat keamanan — ini kesehatan mesin, bukan keamanan. */
export function barisMesin(f: FaktaMesin): BarisStatus[] {
  const v = nilaiVersi(f.versi);
  const lo = teksLibreOffice(f.libreOffice);
  const m = f.migrasiBelum;
  return [
    { kunci: 'versi', label: 'Versi aplikasi', ...v },
    m === null
      ? { kunci: 'migrasi', label: 'Migrasi wajib', nada: 'waspada', nilai: 'tidak terbaca' }
      : m.length
        ? { kunci: 'migrasi', label: 'Migrasi wajib', nada: 'bahaya', nilai: `${m.length} belum dijalankan`, catatan: m.map((x) => x.berkas).join(', ') }
        : { kunci: 'migrasi', label: 'Migrasi wajib', nada: 'ok', nilai: 'semua sudah dijalankan' },
    { kunci: 'libreoffice', label: 'LibreOffice', ...lo },
  ];
}

// ─── Temuan Pemeriksaan (K4) ─────────────────────────────────────────────────

export interface TugasRingkas { label: string; keadaan: Keadaan; kalimat: string; terakhir: string | null }

export interface FaktaSistem extends FaktaMesin {
  tugas: TugasRingkas[];
  backup: { tingkat: 'aman' | 'kuning' | 'merah' | 'belum'; kalimat: string; terakhirOk: string | null };
  /** Tujuan Drive yang kegagalan terakhirnya lebih baru dari keberhasilan terakhir. */
  driveGagal: { label: string; pesan: string; pada: string }[];
  /** Berkas laporan modul (folder 08) yang bergalat. */
  laporanGalat: string[];
  driveUji: { waktu: string; berbagi?: PeriksaBerbagiTersimpan } | null;
  /** K6 — laporan Buku Besar Aset di Drive; `null` = tidak terbaca atau folder induk belum diatur (bukan temuan). */
  bbaDrive: BarisBbaDrive[] | null;
  sekarang: string;
}

const MAKS_CONTOH = 12;
const potong = (x: string[]) => (x.length <= MAKS_CONTOH ? x : [...x.slice(0, MAKS_CONTOH), `… dan ${x.length - MAKS_CONTOH} lagi`]);

/**
 * Temuan operasional. Bentuk = temuan akses (P10): judul, jumlah, keparahan, ringkas, tindakan, contoh — ditambah
 * `keTab` (ke mana pergi) dan `kabar` (kalimat lonceng untuk yang merah: judul + berapa + apa + sejak kapan, §5.3).
 */
export function temuanSistem(f: FaktaSistem): Temuan[] {
  const out: Temuan[] = [];

  const mati = f.tugas.filter((t) => t.keadaan === 'merah');
  const telat = f.tugas.filter((t) => t.keadaan === 'kuning');
  const terakhirMati = mati.map((t) => t.terakhir).filter((x): x is string => !!x).sort()[0];
  out.push({
    id: 'cron', golongan: 'sistem', keTab: 'tugas-terjadwal',
    judul: 'Tugas terjadwal berhenti atau terlambat',
    jumlah: mati.length + telat.length,
    keparahan: mati.length ? 'merah' : telat.length ? 'kuning' : 'aman',
    ringkas: 'Tugas yang menyalin ke Drive, mencabut akses berjangka, dan membersihkan data lama. Tugas yang mati tidak menampilkan pesan galat di layar modul, jadi hanya terlihat di sini.',
    tindakan: 'Buka tab Tugas terjadwal, lalu periksa tugasnya di Task Scheduler server.',
    contoh: potong([...mati, ...telat].map((t) => `${t.label}: ${t.kalimat}`)),
    kabar: mati.length
      ? `Tugas terjadwal berhenti: ${mati.length} tugas (${mati.map((t) => t.label).join(', ')}), ${terakhirMati ? `terakhir jalan ${tampilWaktu(terakhirMati)}` : 'belum pernah jalan'}.`
      : undefined,
  });

  const m = f.migrasiBelum;
  out.push({
    id: 'migrasi', golongan: 'sistem', keTab: 'security-status',
    judul: 'Migrasi database wajib yang belum dijalankan',
    jumlah: m?.length ?? 0,
    keparahan: m === null ? 'kuning' : m.length ? 'merah' : 'aman',
    ringkas: m === null
      ? 'Struktur database tidak terbaca, jadi migrasi tidak bisa diperiksa.'
      : 'Kode yang terpasang membaca tabel atau kolom dari migrasi ini. Selama belum dijalankan, layar yang memakainya gagal.',
    tindakan: 'Jalankan berkasnya (folder docs/migrations) di MySQL server, lalu jalankan ulang aplikasi.',
    contoh: potong((m ?? []).map((x) => `${x.berkas}: ${x.hilang.join(', ')} belum ada`)),
    kabar: m?.length ? `Migrasi wajib belum dijalankan: ${m.length} berkas (${m.map((x) => x.berkas).join(', ')}).` : undefined,
  });

  const v = nilaiVersi(f.versi);
  out.push({
    id: 'versi', golongan: 'sistem', keTab: 'security-status',
    judul: 'Versi aplikasi yang berjalan',
    jumlah: v.nada === 'ok' ? 0 : 1,
    keparahan: v.nada === 'ok' ? 'aman' : 'kuning',
    ringkas: v.nada === 'ok' ? v.nilai : 'Kode yang berjalan dibandingkan dengan build terakhir dan kode di folder aplikasi. Keduanya harus sama.',
    tindakan: v.catatan ?? '',
    contoh: v.nada === 'ok' ? [] : [v.nilai],
  });

  const b = f.backup;
  out.push({
    id: 'backup', golongan: 'sistem', keTab: 'drive-backup',
    judul: 'Backup database',
    jumlah: b.tingkat === 'aman' ? 0 : 1,
    keparahan: b.tingkat === 'merah' ? 'merah' : b.tingkat === 'aman' ? 'aman' : 'kuning',
    ringkas: b.terakhirOk ? `Backup terakhir berhasil ${tampilWaktu(b.terakhirOk)}.` : 'Belum ada backup yang tercatat.',
    tindakan: 'Buka tab Drive & Backup, lalu periksa tugas PRIMA Backup DB dan scripts\\backup-db.log di server.',
    contoh: b.kalimat ? [b.kalimat] : [],
    kabar: b.tingkat === 'merah' ? `Backup database basi: terakhir berhasil ${b.terakhirOk ? tampilWaktu(b.terakhirOk) : 'tidak tercatat'}.` : undefined,
  });

  const gagal = [
    ...f.driveGagal.map((d) => `${d.label}: ${d.pesan} (${tampilWaktu(d.pada)})`),
    ...f.laporanGalat.map((x) => `Laporan modul: ${x}`),
  ];
  out.push({
    id: 'drive-gagal', golongan: 'sistem', keTab: 'drive-backup',
    judul: 'Unggahan Drive yang gagal',
    jumlah: f.driveGagal.length + f.laporanGalat.length,
    keparahan: gagal.length ? 'kuning' : 'aman',
    ringkas: 'Tujuan Drive yang kegagalan terakhirnya belum disusul keberhasilan, dan berkas laporan modul yang gagal disalin.',
    tindakan: 'Buka tab Drive & Backup, tekan Uji, lalu ikuti saran per tujuan.',
    contoh: potong(gagal),
  });

  const berbagi = barisBerbagiDrive(f);
  out.push({
    id: 'drive-berbagi', golongan: 'sistem', keTab: 'drive-backup',
    judul: 'Berbagi folder Drive',
    jumlah: berbagi.nada === 'ok' ? 0 : berbagi.nada === 'bahaya' ? (f.driveUji?.berbagi?.publik.length ?? 1) : 1,
    keparahan: berbagi.nada === 'bahaya' ? 'merah' : berbagi.nada === 'ok' ? 'aman' : 'kuning',
    ringkas: 'Folder Drive yang dibagikan "siapa saja yang memiliki link" membuka seluruh cadangan dan laporan ke luar kantor.',
    tindakan: berbagi.catatan ?? 'Tekan Uji di tab Drive & Backup.',
    // Hijau karena disimpulkan (bukan dibaca langsung) tetap menyebut dasarnya — tindakan tidak digambar untuk yang aman.
    contoh: berbagi.nada === 'ok' ? (berbagi.catatan ? [berbagi.catatan] : []) : [berbagi.nilai],
    kabar: berbagi.nada === 'bahaya' ? `Folder Drive dibuka publik: ${berbagi.nilai}.` : undefined,
  });

  // K6 — berkas BBA yang ditahan lama: salinannya di Drive makin basi, dan dulu hanya pemegang akses BBA yang melihatnya.
  const bba = masalahLaporanBba(f.bbaDrive ?? []);
  out.push({
    id: 'bba-drive', golongan: 'sistem', keTab: 'drive-backup',
    judul: 'Laporan Buku Besar Aset di Drive ditahan atau gagal',
    jumlah: bba.lama.length + bba.galat.length,
    keparahan: bba.lama.length + bba.galat.length ? 'kuning' : 'aman',
    ringkas: `Berkas yang disunting di Drive ditahan sampai ditinjau di BBA. Lewat ${BATAS_TAHAN_BBA_HARI} hari, salinan di Drive makin tertinggal dari PRIMA.`,
    tindakan: 'Minta pemegang akses BBA membuka Buku Besar Aset → spanduk perubahan Drive, lalu tinjau atau timpa.',
    contoh: potong([
      ...bba.lama.map((b) => `${b.judul}: ditahan ${b.hari_ditahan === null ? 'sejak waktu tak terbaca' : `${b.hari_ditahan} hari`}${b.oleh ? ` (disunting ${b.oleh})` : ''}`),
      ...bba.galat.map((b) => `${b.judul}: ${b.galat}`),
    ]),
  });

  const lo = teksLibreOffice(f.libreOffice);
  out.push({
    id: 'libreoffice', golongan: 'sistem', keTab: 'security-status',
    judul: 'LibreOffice untuk PDF',
    jumlah: lo.nada === 'ok' ? 0 : 1,
    keparahan: lo.nada === 'ok' ? 'aman' : 'kuning',
    ringkas: 'PDF Perjanjian Kinerja dan PDF/pratinjau LKJIP dibuat LibreOffice di server.',
    tindakan: lo.catatan ?? '',
    contoh: lo.nada === 'ok' ? [] : [lo.nilai],
  });

  return out;
}

/** Temuan yang memicu lonceng (§5.3): Kesehatan Sistem yang MERAH dan punya kalimat kabar. */
export function temuanUntukLonceng(t: readonly Temuan[]): Temuan[] {
  return t.filter((x) => x.golongan === 'sistem' && x.keparahan === 'merah' && !!x.kabar);
}
