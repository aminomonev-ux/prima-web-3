// lib/renaksi/rab-cetak.ts — penyusun unduhan RAB (MURNI, aman-klien). Konsep CONCEPT-renaksi-rab.md §8, §20.
// SATU susunan untuk Excel, PDF, dan salinan Drive (L78): berkas ini menyusun DATA (`DokTabel`), yang menggambar
// penulis bersama `lib/shared/tabel-dokumen.ts`. Rumus Excel tidak ditulis di sini — yang dipulangkan letaknya
// (`rumus`), supaya angka di `DokTabel` (dipakai PDF) dan rumus di Excel berasal dari hitungan yang sama.
import {
  jumlahRincian, kelompokkanRab, kunciSubRab, lipatRab, rapikanKoefisien, totalRab, volumeBaris,
  type BarisRab, type JenisRab, type StatusRab, type TampilanRab,
} from '@/lib/renaksi/rab';
import { labelSumber, paguSubKegiatan, type BarisPagu, type Pagu } from '@/lib/renaksi/pagu';
import { rapikanNamaEntitas } from '@/lib/shared/nama-resmi';
import { periodeTahun, type BlokTtd, type IdentitasDok, type KopDok } from '@/lib/shared/gaya-dokumen';
import type { BarisDok, DokTabel, KolomDok, SelKepala } from '@/lib/shared/tabel-dokumen';

export const MODUL_RAB = 'RENCANA AKSI - RAB';
export const JUDUL_RAB = 'RENCANA ANGGARAN BIAYA KEGIATAN';

/** Dokumen sejauh yang dicetak. */
export interface DokCetakRab {
  id: number;
  tahun: number;
  program: string;
  kegiatan: string;
  sub_kegiatan: string;
  judul: string;
  jenis: JenisRab;
  sumber: string;
  pagu: number | null;
  status: StatusRab;
  catatan?: string | null;
}

/** Direktur dari Master Pejabat PK — satu-satunya penanda tangan RAB (keputusan pemilik K3). */
export interface PejabatCetak { nama: string; jabatan: string; pangkat: string | null; nip: string | null }

export type KertasRab = 'A4' | 'F4';
/** mm, tegak. F4 = folio 21,5 × 33 cm; Excel paperSize 14. */
export const KERTAS_RAB: Record<KertasRab, { mm: [number, number]; excel: number; label: string }> = {
  A4: { mm: [210, 297], excel: 9, label: 'A4' },
  F4: { mm: [215, 330], excel: 14, label: 'F4 (folio)' },
};

export interface OpsiCetakRab {
  tampilan: TampilanRab;
  koefisien: boolean;
  rekening: boolean;
  keterangan: boolean;
  kertas: KertasRab;
  /** null = tanpa tanda tangan (bawaan). */
  direktur: PejabatCetak | null;
}
export const OPSI_CETAK_BAWAAN: OpsiCetakRab = { tampilan: 'lengkap', koefisien: true, rekening: true, keterangan: true, kertas: 'A4', direktur: null };

/** Kolom pilihan yang memang ada isinya — yang kosong seluruhnya tidak ditawarkan dan tidak dicetak. */
export function kolomBerisi(baris: readonly BarisRab[]): { koefisien: boolean; rekening: boolean; keterangan: boolean } {
  return {
    koefisien: baris.some(b => b.tipe === 'RINCIAN' && !!rapikanKoefisien(b.koefisien)),
    rekening: baris.some(b => b.tipe === 'RINCIAN' && !!(b.rekening_kode || b.rekening_nama)),
    keterangan: baris.some(b => !!b.keterangan),
  };
}

/**
 * Koefisien untuk berkas: angka TANPA pemisah ribuan ("1250 orang × 2,5 kali"). Dengan pemisah, "1.250" terbaca
 * 1,25 saat berkas ini diimpor balik (pembaca Excel menganggap titik tunggal sebagai desimal mesin).
 */
export function koefisienBerkas(b: Pick<BarisRab, 'koefisien'>): string {
  const sah = rapikanKoefisien(b.koefisien);
  if (!sah) return '';
  return sah.map(f => `${String(f.n).replace('.', ',')}${f.s ? ` ${f.s}` : ''}`).join(' × ');
}

/** "5.1.02.01.01.0052 - Belanja Makan Minum Rapat"; hanya kode atau hanya nama ditulis apa adanya. */
export function rekeningBerkas(b: Pick<BarisRab, 'rekening_kode' | 'rekening_nama'>): string {
  const kode = (b.rekening_kode ?? '').trim(), nama = (b.rekening_nama ?? '').trim();
  return kode && nama ? `${kode} - ${nama}` : kode || nama;
}

/** "DIREKTUR" (cara Master Pejabat PK menulisnya) → "Direktur"; yang sudah bercampur huruf dibiarkan. */
const jabatanCetak = (s: string): string => {
  const t = s.trim();
  if (!t) return 'Direktur';
  return t === t.toUpperCase() ? t.toLowerCase().replace(/(^|\s)\p{L}/gu, h => h.toUpperCase()) : t;
};

export function ttdRab(direktur: PejabatCetak | null): BlokTtd[] {
  if (!direktur) return [];
  return [{ jabatan: jabatanCetak(direktur.jabatan), instansi: true, nama: direktur.nama, pangkat: direktur.pangkat, nip: direktur.nip }];
}

const rupiah = (n: number) => `Rp ${n.toLocaleString('id-ID')}`;

function kopRab(d: DokCetakRab, keterangan: string[]): KopDok {
  return {
    judul: JUDUL_RAB,
    periode: `${periodeTahun(d.tahun)}${d.jenis === 'PERUBAHAN' ? ' - PERUBAHAN' : ''}`,
    keterangan: keterangan.filter(Boolean).join(' · ') || null,
    modul: MODUL_RAB,
  };
}

export function identitasRab(d: DokCetakRab, kodeSub?: string | null): IdentitasDok[] {
  const sub = rapikanNamaEntitas(d.sub_kegiatan);
  return [
    { label: 'Program', nilai: rapikanNamaEntitas(d.program) },
    ...(d.kegiatan ? [{ label: 'Kegiatan', nilai: rapikanNamaEntitas(d.kegiatan) }] : []),
    { label: 'Sub Kegiatan', nilai: kodeSub ? `${kodeSub} - ${sub}` : sub },
    ...(d.judul ? [{ label: 'Sub Sub Kegiatan', nilai: d.judul }] : []),
    ...(d.sumber ? [{ label: 'Sumber Dana', nilai: labelSumber(d.sumber) }] : []),
    ...(d.pagu != null ? [{ label: 'Pagu Anggaran', nilai: rupiah(d.pagu) }] : []),
  ];
}

/** Letak rumus Excel satu baris tampil. Indeks `dari`/`sampai` = urutan baris tampil (0 = baris data pertama). */
export type RumusBaris =
  | { jenis: 'rincian'; berumus: boolean }
  | { jenis: 'kelompok'; dari: number; sampai: number }
  | { jenis: 'total'; dari: number; sampai: number };

export interface HasilSusunRab {
  dok: DokTabel;
  rumus: RumusBaris[];
  /** Indeks kolom (0 = kolom pertama) yang dirujuk rumus. */
  kol: { volume: number; harga: number; jumlah: number; total: number };
}

const TEKS_TAMPILAN = (t: TampilanRab): string =>
  t === 'lengkap' ? '' : t === 'terdekat' ? 'Tampilan ringkas: kelompok terdekat' : `Tampilan ringkas: sampai tingkat ${t}`;

/**
 * Isi dokumen → tabel cetak. Kelompok membawa jumlahnya di kolom TOTAL, rincian di kolom JUMLAH; baris penutup
 * menjumlah kolom JUMLAH. `tampilan` ringkas melipat lewat `lipatRab` — aturan yang sama dengan layar.
 */
export function susunRab(d: DokCetakRab, baris: readonly BarisRab[], opsi: OpsiCetakRab = OPSI_CETAK_BAWAAN, kodeSub?: string | null): HasilSusunRab {
  const ada = kolomBerisi(baris);
  const pakai = { koefisien: opsi.koefisien && ada.koefisien, rekening: opsi.rekening && ada.rekening, keterangan: opsi.keterangan && ada.keterangan };

  const kolom: KolomDok[] = [
    { judul: 'NO', jenis: 'nomor', lebar: 6 },
    { judul: 'URAIAN KEGIATAN', jenis: 'uraian', lebar: 44 },
    ...(pakai.koefisien ? [{ judul: 'KOEFISIEN', jenis: 'teks' as const, lebar: 22 }] : []),
    { judul: 'VOLUME', jenis: 'desimal', lebar: 9 },
    { judul: 'SATUAN', jenis: 'teks', lebar: 10 },
    { judul: 'HARGA SATUAN (Rp)', jenis: 'rupiah', lebar: 15 },
    { judul: 'JUMLAH (Rp)', jenis: 'rupiah', lebar: 16 },
    { judul: 'TOTAL (Rp)', jenis: 'rupiah', lebar: 16 },
    ...(pakai.rekening ? [{ judul: 'REKENING BELANJA', jenis: 'teks' as const, lebar: 28 }] : []),
    ...(pakai.keterangan ? [{ judul: 'KETERANGAN', jenis: 'teks' as const, lebar: 24 }] : []),
  ];
  const iVol = pakai.koefisien ? 3 : 2;
  const kol = { volume: iVol, harga: iVol + 2, jumlah: iVol + 3, total: iVol + 4 };
  const dua = (teks: string): SelKepala => ({ teks, rowSpan: 2 });
  const kepala: SelKepala[][] = [
    [dua('NO'), dua('URAIAN KEGIATAN'), ...(pakai.koefisien ? [dua('KOEFISIEN')] : []), { teks: 'RINCIAN', colSpan: 3 },
      dua('JUMLAH (Rp)'), dua('TOTAL (Rp)'), ...(pakai.rekening ? [dua('REKENING BELANJA')] : []), ...(pakai.keterangan ? [dua('KETERANGAN')] : [])],
    [{ teks: 'VOLUME' }, { teks: 'SATUAN' }, { teks: 'HARGA SATUAN (Rp)' }],
  ];

  const lipatan = lipatRab(baris, opsi.tampilan);
  const pohon = new Map(kelompokkanRab(baris).filter(k => k.indeks >= 0).map(k => [k.indeks, k]));
  const sel = (isi: { no?: string | number; uraian: string; koefisien?: string; volume?: number | null; satuan?: string; harga?: number | null; jumlah?: number | null; total?: number | null; rekening?: string; keterangan?: string }) => [
    isi.no ?? '', isi.uraian, ...(pakai.koefisien ? [isi.koefisien ?? ''] : []), isi.volume ?? null, isi.satuan ?? '', isi.harga ?? null,
    isi.jumlah ?? null, isi.total ?? null, ...(pakai.rekening ? [isi.rekening ?? ''] : []), ...(pakai.keterangan ? [isi.keterangan ?? ''] : []),
  ];

  const tampil: BarisDok[] = [];
  const rumus: RumusBaris[] = [];
  // Kepala yang masih "terbuka": rentang isinya berakhir saat kepala setingkat atau lebih dangkal muncul.
  const terbuka: { ke: number; tingkat: number }[] = [];
  const tutupSampai = (tingkat: number) => {
    while (terbuka.length && terbuka[terbuka.length - 1].tingkat >= tingkat) {
      const k = terbuka.pop()!;
      rumus[k.ke] = { jenis: 'kelompok', dari: k.ke + 1, sampai: tampil.length - 1 };
    }
  };
  let tingkatKini = 0, urut = 0, belumLengkap = 0;
  baris.forEach((b, i) => {
    if (lipatan && !lipatan.tampil[i]) return;
    if (b.tipe === 'KELOMPOK') {
      const k = pohon.get(i)!;
      // Dilipat = dua tingkat saja (kepala → rincian), jadi semua kepala setingkat.
      const tingkat = lipatan ? 1 : k.tingkat;
      const kepalaLipat = lipatan?.kepala.get(i);
      tutupSampai(tingkat);
      terbuka.push({ ke: tampil.length, tingkat });
      rumus.push({ jenis: 'kelompok', dari: 0, sampai: -1 });
      tampil.push({
        sel: sel({ no: kepalaLipat?.nomor ?? k.nomor, uraian: b.uraian, total: kepalaLipat?.total ?? k.total, keterangan: b.keterangan ?? '' }),
        tingkat: tingkat === 1 ? 'induk1' : tingkat === 2 ? 'induk2' : 'biasa', tebal: true, kedalaman: tingkat - 1,
      });
      tingkatKini = tingkat; urut = 0;
      return;
    }
    const jumlah = jumlahRincian(b);
    if (jumlah == null) belumLengkap++;
    rumus.push({ jenis: 'rincian', berumus: jumlah != null });
    tampil.push({
      sel: sel({
        no: ++urut, uraian: b.uraian, koefisien: koefisienBerkas(b), volume: volumeBaris(b), satuan: b.satuan ?? '', harga: b.harga_satuan,
        jumlah, rekening: rekeningBerkas(b), keterangan: b.keterangan ?? '',
      }),
      kedalaman: tingkatKini,
    });
  });
  tutupSampai(0);
  const nData = tampil.length;
  rumus.push({ jenis: 'total', dari: 0, sampai: nData - 1 });
  tampil.push({ sel: sel({ uraian: 'JUMLAH', total: totalRab(baris) }), total: true });

  const catatan = [
    ...(d.catatan ? [`Catatan: ${d.catatan}`] : []),
    ...(belumLengkap ? [`${belumLengkap} rincian belum punya volume atau harga satuan, jadi jumlahnya belum dihitung.`] : []),
  ];
  return {
    dok: {
      kop: kopRab(d, [d.status === 'DRAFT' ? 'DRAF - belum difinalkan' : '', TEKS_TAMPILAN(opsi.tampilan)]),
      identitas: identitasRab(d, kodeSub),
      kolom, kepala, baris: tampil,
      ...(catatan.length ? { catatan } : {}),
      ...(opsi.direktur ? { ttd: ttdRab(opsi.direktur) } : {}),
      mendatar: kolom.length > 8,
    },
    rumus, kol,
  };
}

/** Rekap per rekening satu dokumen: kode · nama · jumlah. Rincian tanpa rekening dijumlah di "Belum berekening". */
export function susunRekapRekening(d: DokCetakRab, baris: readonly BarisRab[]): DokTabel {
  const peta = new Map<string, { kode: string; nama: string; jumlah: number; rincian: number }>();
  let tanpa = 0, nTanpa = 0;
  for (const b of baris) {
    if (b.tipe !== 'RINCIAN') continue;
    const j = jumlahRincian(b) ?? 0;
    const kode = (b.rekening_kode ?? '').trim(), nama = (b.rekening_nama ?? '').trim();
    if (!kode && !nama) { tanpa += j; nTanpa++; continue; }
    const k = `${kode.toLowerCase()}\u0000${kode ? '' : nama.toLowerCase()}`;
    const ada = peta.get(k) ?? { kode, nama, jumlah: 0, rincian: 0 };
    if (!ada.nama && nama) ada.nama = nama;
    ada.jumlah += j; ada.rincian++;
    peta.set(k, ada);
  }
  const urut = [...peta.values()].sort((a, b) => (a.kode || '￿').localeCompare(b.kode || '￿', 'id', { numeric: true }) || a.nama.localeCompare(b.nama, 'id'));
  return {
    kop: { judul: 'REKAP RAB PER REKENING BELANJA', periode: periodeTahun(d.tahun), keterangan: `${rapikanNamaEntitas(d.sub_kegiatan)}${d.judul ? ` - ${d.judul}` : ''}`, modul: MODUL_RAB },
    kolom: [
      { judul: 'No', jenis: 'nomor', lebar: 6 }, { judul: 'Kode', jenis: 'kode', lebar: 22 }, { judul: 'Nama Rekening', jenis: 'uraian', lebar: 50 },
      { judul: 'Rincian', jenis: 'angka', lebar: 9 }, { judul: 'Nilai (Rp)', jenis: 'rupiah', lebar: 18 },
    ],
    baris: [
      ...urut.map((r, i): BarisDok => ({ sel: [i + 1, r.kode, r.nama, r.rincian, r.jumlah] })),
      ...(nTanpa ? [{ sel: [urut.length + 1, '', 'Belum berekening', nTanpa, tanpa] } as BarisDok] : []),
      { sel: ['', '', 'JUMLAH', urut.reduce((a, r) => a + r.rincian, 0) + nTanpa, totalRab(baris)], total: true },
    ],
    mendatar: false,
  };
}

/** Satu sub kegiatan di Rekap RAB tahunan. */
export interface SubRekapRab {
  program: string;
  kegiatan: string;
  sub_kegiatan: string;
  paguMurni: Pagu | null;
  paguBerlaku: Pagu | null;
  dokumen: (DokCetakRab & { total: number })[];
}

/**
 * Sub kegiatan Renaksi (pagu Murni & berlaku) dipasangkan dengan dokumennya — SATU pemasang untuk tombol Unduh dan
 * salinan Drive. Dokumen yang sub kegiatannya tidak ada lagi di Renaksi tetap ikut, tanpa pagu.
 */
export function subRekapRab(rows: readonly BarisPagu[], dokumen: readonly (DokCetakRab & { total: number })[]): SubRekapRab[] {
  const milik = new Map<string, (DokCetakRab & { total: number })[]>();
  for (const d of dokumen) {
    const k = kunciSubRab(d.program, d.kegiatan, d.sub_kegiatan);
    milik.set(k, [...(milik.get(k) ?? []), d]);
  }
  const berlaku = new Map(paguSubKegiatan(rows, 'berlaku').map(s => [kunciSubRab(s.program, s.kegiatan, s.sub_kegiatan), s.pagu]));
  const hasil: SubRekapRab[] = paguSubKegiatan(rows, 'murni').map(s => {
    const k = kunciSubRab(s.program, s.kegiatan, s.sub_kegiatan);
    const dok = milik.get(k) ?? [];
    milik.delete(k);
    return { program: s.program, kegiatan: s.kegiatan, sub_kegiatan: s.sub_kegiatan, paguMurni: s.pagu, paguBerlaku: berlaku.get(k) ?? null, dokumen: dok };
  });
  for (const dok of milik.values()) {
    hasil.push({ program: dok[0].program, kegiatan: dok[0].kegiatan, sub_kegiatan: dok[0].sub_kegiatan, paguMurni: null, paguBerlaku: null, dokumen: dok });
  }
  return hasil;
}

/**
 * Rekap RAB setahun: tiap sub kegiatan (pagu Renaksi · Σ pagu dokumen · Σ RAB · selisih) lalu dokumennya. RAB Murni
 * dibanding pagu Murni, RAB Perubahan dibanding pagu berlaku — sub kegiatan yang punya keduanya tampil dua baris.
 */
export function susunRekapTahun(tahun: number, sub: readonly SubRekapRab[]): DokTabel {
  const baris: BarisDok[] = [];
  let nomor = 0, sPagu = 0, sPaguDok = 0, sRab = 0, nDok = 0;
  for (const s of sub) {
    for (const jenis of ['MURNI', 'PERUBAHAN'] as const) {
      const milik = s.dokumen.filter(x => x.jenis === jenis);
      if (jenis === 'PERUBAHAN' && !milik.length) continue;
      const pagu = (jenis === 'MURNI' ? s.paguMurni : s.paguBerlaku)?.total ?? null;
      const paguDok = milik.reduce((a, x) => a + (x.pagu ?? 0), 0);
      const rab = milik.reduce((a, x) => a + x.total, 0);
      // Yang dijumlahkan ke baris penutup hanya babak Murni — Perubahan menggantikannya, bukan menambah.
      if (jenis === 'MURNI') { sPagu += pagu ?? 0; sPaguDok += paguDok; sRab += rab; }
      baris.push({
        sel: [++nomor, `${rapikanNamaEntitas(s.sub_kegiatan)}${jenis === 'PERUBAHAN' ? ' (Perubahan)' : ''}`, milik.length, pagu, milik.length ? paguDok : null, milik.length ? rab : null, pagu == null ? null : pagu - rab, ''],
        tingkat: 'induk1', tebal: true,
        warnaTeks: [null, null, null, null, null, null, pagu != null && pagu - rab < 0 ? 'turun' : null, null],
      });
      for (const x of milik) {
        nDok++;
        baris.push({
          sel: ['', x.judul || 'RAB utama', '', null, x.pagu, x.total, x.pagu == null ? null : x.pagu - x.total,
            [x.status === 'FINAL' ? 'Final' : 'Draf', x.sumber ? labelSumber(x.sumber) : ''].filter(Boolean).join(' · ')],
          kedalaman: 1,
          warnaTeks: [null, null, null, null, null, null, x.pagu != null && x.pagu - x.total < 0 ? 'turun' : null, null],
        });
      }
    }
  }
  baris.push({ sel: ['', 'JUMLAH (anggaran murni)', nDok, sPagu, sPaguDok, sRab, sPagu - sRab, ''], total: true });
  return {
    kop: { judul: 'REKAP RENCANA ANGGARAN BIAYA', subjudul: 'RENCANA AKSI & KINERJA', periode: periodeTahun(tahun), keterangan: `${sub.length} sub kegiatan · ${nDok} dokumen RAB`, modul: MODUL_RAB },
    kolom: [
      { judul: 'No', jenis: 'nomor', lebar: 6 }, { judul: 'Sub Kegiatan / Sub Sub Kegiatan', jenis: 'uraian', lebar: 54 }, { judul: 'Dokumen', jenis: 'angka', lebar: 10 },
      { judul: 'Pagu Renaksi (Rp)', jenis: 'rupiah', lebar: 18 }, { judul: 'Pagu Dokumen (Rp)', jenis: 'rupiah', lebar: 18 }, { judul: 'Total RAB (Rp)', jenis: 'rupiah', lebar: 18 },
      { judul: 'Sisa (Rp)', jenis: 'rupiah', lebar: 18 }, { judul: 'Keterangan', jenis: 'teks', lebar: 20 },
    ],
    baris,
    catatan: ['Sisa = pagu dikurangi total RAB. Angka dalam kurung berarti total RAB melebihi pagunya.'],
    mendatar: true,
  };
}

const bersihNama = (s: string) => s.replace(/[\\/:*?"<>|[\]\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim();

/** Nama berkas tanpa akhiran: "[kode] Sub Kegiatan - Sub Sub Kegiatan (perubahan) (draf)". Dipakai tombol Unduh DAN salinan Drive. */
export function namaBerkasRab(d: Pick<DokCetakRab, 'sub_kegiatan' | 'judul' | 'jenis' | 'status'>, kodeSub?: string | null): string {
  const inti = bersihNama(`${kodeSub ? `${kodeSub} ` : ''}${rapikanNamaEntitas(d.sub_kegiatan)}${d.judul ? ` - ${d.judul}` : ''}`).slice(0, 150).trim();
  return `${inti}${d.jenis === 'PERUBAHAN' ? ' (perubahan)' : ''}${d.status === 'DRAFT' ? ' (draf)' : ''}`;
}

/** Nama lembar Excel: ≤ 31 huruf, tanpa tanda terlarang, tidak kembar dengan yang sudah dipakai. */
export function namaLembar(teks: string, dipakai: Set<string>): string {
  const dasar = bersihNama(teks).replace(/'/g, '').slice(0, 31).trim() || 'RAB';
  let nama = dasar;
  for (let n = 2; dipakai.has(nama.toLowerCase()); n++) {
    const ekor = ` (${n})`;
    nama = `${dasar.slice(0, 31 - ekor.length).trim()}${ekor}`;
  }
  dipakai.add(nama.toLowerCase());
  return nama;
}
