// lib/lkjip/sumber/renaksi-rab.ts — sumber "Renaksi · RAB Sub Kegiatan" (konsep RAB §11, §22).
//
// Satu tabel = SATU dokumen RAB. Datanya ditarik lewat GET menu RAB yang sama dengan layarnya, jadi pagar modul
// Rencana Aksi + izin Lihat menu RAB berlaku sendiri. Dokumennya DIPILIH ULANG tiap Perbarui dari sub kegiatan +
// SSK + versi, bukan id yang mati: dokumen yang dibuat lagi atau RAB Perubahan yang terbit belakangan ikut terbawa.

import type { BarisSumber, HasilTarik, JenisKolomSumber, KolomSumber } from '../tautan';
import { GagalTarik, pesanDitolak, angkaDalam, type AmbilJson } from './umum';
import { jumlahRincian, kelompokkanRab, lipatRab, totalRab, tulisKoefisien, tulisRupiah, volumeBaris, type BarisRab } from '@/lib/renaksi/rab';
import { rekeningBerkas } from '@/lib/renaksi/rab-cetak';
import { rapikanNamaEntitas } from '@/lib/shared/nama-resmi';
import type { DokumenRab } from '@/lib/data/renaksi-rab';

export type TampilanRabLkjip = 'lengkap' | 'ringkas' | 'kelompok';
export interface SetelanRenaksiRab {
  tahun:    number;
  /** Label dokumen (`labelDokumenRab`); '' = belum dipilih. */
  dokumen:  string;
  versi:    'berlaku' | 'murni';
  tampilan: TampilanRabLkjip;
}

const MODUL = 'Rencana Aksi (menu RAB)';
const kol = (kunci: string, label: string, jenis: JenisKolomSumber): KolomSumber => ({ kunci, label, jenis });
export const KOLOM_RENAKSI_RAB: KolomSumber[] = [
  kol('no', 'No', 'teks'), kol('uraian', 'Uraian', 'teks'), kol('koefisien', 'Koefisien', 'teks'), kol('volume', 'Volume', 'angka'),
  kol('satuan', 'Satuan', 'teks'), kol('harga', 'Harga Satuan (Rp)', 'rp'), kol('jumlah', 'Jumlah (Rp)', 'rp'),
  kol('rekening', 'Rekening Belanja', 'teks'), kol('keterangan', 'Keterangan', 'teks'),
];
export const KOLOM_BAWAAN_RENAKSI_RAB = ['no', 'uraian', 'volume', 'satuan', 'harga', 'jumlah'];
export const LABEL_TAMPILAN_RAB: Record<TampilanRabLkjip, string> = {
  lengkap: 'Lengkap (semua tingkat)', ringkas: 'Ringkas (kelompok terdekat + rincian)', kelompok: 'Kelompok teratas saja (+ jumlah)',
};

export function setelanRenaksiRab(raw: unknown, tahunDokumen: number): SetelanRenaksiRab {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    tahun:    angkaDalam(o.tahun, 2000, 2100, tahunDokumen),
    dokumen:  typeof o.dokumen === 'string' ? o.dokumen.slice(0, 500) : '',
    versi:    o.versi === 'murni' ? 'murni' : 'berlaku',
    tampilan: o.tampilan === 'ringkas' || o.tampilan === 'kelompok' ? o.tampilan : 'lengkap',
  };
}

type Dok = Pick<DokumenRab, 'id' | 'kegiatan' | 'sub_kegiatan' | 'judul' | 'jenis' | 'status' | 'pagu'>;

/**
 * "Sub Kegiatan — SSK". Dua sub kegiatan senama di kegiatan berbeda dibedakan dengan nama kegiatannya, supaya label
 * tetap menunjuk tepat satu sub kegiatan + SSK (Murni dan Perubahan-nya berbagi label — itu yang dipilih `versi`).
 */
export function labelDokumenRab(d: Dok, semua: readonly Dok[]): string {
  const dasar = `${rapikanNamaEntitas(d.sub_kegiatan)}${d.judul ? ` — ${d.judul}` : ''}`;
  const kembar = semua.some(x => x.kegiatan !== d.kegiatan && `${rapikanNamaEntitas(x.sub_kegiatan)}${x.judul ? ` — ${x.judul}` : ''}` === dasar);
  return kembar ? `${dasar} (${rapikanNamaEntitas(d.kegiatan)})` : dasar;
}

/** Versi Berlaku = RAB Perubahan bila ada, kalau tidak Murni. */
export function pilihDokumenRab<T extends Dok>(dok: readonly T[], label: string, versi: SetelanRenaksiRab['versi']): T | null {
  const milik = dok.filter(d => labelDokumenRab(d, dok) === label);
  const murni = milik.find(d => d.jenis === 'MURNI') ?? null;
  return versi === 'berlaku' ? milik.find(d => d.jenis === 'PERUBAHAN') ?? murni : murni;
}

/** Baris dokumen → baris tabel. Jumlah kelompok dan jumlah rincian menempati kolom yang sama (`jumlah`). */
export function barisTabelRab(baris: readonly BarisRab[], tampilan: TampilanRabLkjip): BarisSumber[] {
  const pohon = new Map(kelompokkanRab(baris).filter(k => k.indeks >= 0).map(k => [k.indeks, k]));
  const lipatan = tampilan === 'ringkas' ? lipatRab(baris, 'terdekat') : null;
  const hasil: BarisSumber[] = [];
  const kosong = { koefisien: '', volume: null, satuan: '', harga: null, rekening: '' };
  let tingkatKini = 0, urut = 0, lepas = 0;
  baris.forEach((b, i) => {
    const kunci = `rab:${b.uid || `#${i}`}`;
    if (b.tipe === 'KELOMPOK') {
      const k = pohon.get(i)!;
      if (lipatan ? !lipatan.tampil[i] : tampilan === 'kelompok' && k.tingkat > 1) return;
      const kepala = lipatan?.kepala.get(i);
      const tingkat = lipatan ? 1 : k.tingkat;
      hasil.push({
        kunci, label: b.uraian, tebal: true, indent: tingkat - 1,
        sel: { no: kepala?.nomor ?? k.nomor, uraian: b.uraian, ...kosong, jumlah: kepala?.total ?? k.total, keterangan: b.keterangan ?? '' },
      });
      tingkatKini = tingkat; urut = 0;
      return;
    }
    const jumlah = jumlahRincian(b);
    if (tampilan === 'kelompok') { if (tingkatKini === 0) lepas += jumlah ?? 0; return; }
    hasil.push({
      kunci, label: b.uraian, indent: tingkatKini,
      sel: {
        no: String(++urut), uraian: b.uraian, koefisien: tulisKoefisien(b.koefisien), volume: volumeBaris(b), satuan: b.satuan ?? '',
        harga: b.harga_satuan, jumlah, rekening: rekeningBerkas(b), keterangan: b.keterangan ?? '',
      },
    });
  });
  // Tampilan "kelompok" tidak memuat rincian; rincian yang berdiri sebelum kelompok pertama tetap harus terhitung.
  if (tampilan === 'kelompok' && lepas > 0) {
    hasil.unshift({ kunci: 'rab:TANPA-KELOMPOK', label: 'Tanpa kelompok', sel: { no: '', uraian: 'Tanpa kelompok', ...kosong, jumlah: lepas, keterangan: '' } });
  }
  hasil.push({ kunci: 'rab:JUMLAH', label: 'JUMLAH', tebal: true, sel: { no: '', uraian: 'JUMLAH', ...kosong, jumlah: totalRab(baris), keterangan: '' } });
  return hasil;
}

export async function tarikRenaksiRab(s: SetelanRenaksiRab, ambil: AmbilJson): Promise<HasilTarik> {
  const d = await ambil(`/api/rencana-aksi/rab?tahun=${s.tahun}`);
  if (!d.ok) throw new GagalTarik(pesanDitolak(MODUL, d.status, d.message ?? ''));
  const semua = ((d as { data?: DokumenRab[] }).data ?? []);
  const pilihan = { dokumen: [...new Set(semua.map(x => labelDokumenRab(x, semua)))].sort((a, b) => a.localeCompare(b, 'id')) };
  const kolom = KOLOM_RENAKSI_RAB;
  const kosong = (catatan: string): HasilTarik => ({ kolom, baris: [], catatan: [catatan], ringkas: `RAB ${s.tahun}`, pilihan });

  if (!semua.length) return kosong(`Belum ada dokumen RAB tahun ${s.tahun}.`);
  if (!s.dokumen) return kosong('Pilih dokumen RAB dulu, lalu tarik ulang.');
  const dok = pilihDokumenRab(semua, s.dokumen, s.versi);
  if (!dok) throw new GagalTarik(`Dokumen RAB "${s.dokumen}"${s.versi === 'murni' ? ' (Murni)' : ''} tahun ${s.tahun} tidak ditemukan lagi. Pilih dokumen lain.`);

  const isi = await ambil(`/api/rencana-aksi/rab?tahun=${s.tahun}&id=${dok.id}`);
  if (!isi.ok) throw new GagalTarik(pesanDitolak(MODUL, isi.status, isi.message ?? ''));
  const mentah = ((isi as { baris?: BarisRab[] }).baris ?? []);
  const total = totalRab(mentah);
  const belumLengkap = mentah.filter(b => b.tipe === 'RINCIAN' && jumlahRincian(b) == null).length;

  const catatan: string[] = [];
  if (dok.pagu != null) catatan.push(`Pagu dokumen Rp ${tulisRupiah(dok.pagu) || '0'}; total RAB Rp ${tulisRupiah(total) || '0'}.`);
  if (belumLengkap) catatan.push(`${belumLengkap} rincian belum punya volume atau harga satuan, jadi jumlahnya belum dihitung.`);
  if (!mentah.length) catatan.push('Dokumen RAB ini masih kosong.');
  // Catatan, bukan `info`: lencana `info` di editor berbunyi "Ada versi lebih baru" — salah untuk kabar draf.
  if (dok.status !== 'FINAL') catatan.push('Dokumen RAB ini masih draf — angkanya masih bisa berubah.');
  const info: string[] = [];
  if (s.versi === 'murni' && semua.some(x => x.jenis === 'PERUBAHAN' && labelDokumenRab(x, semua) === s.dokumen)) {
    info.push('Dokumen ini sudah punya RAB Perubahan; yang dipakai di sini versi Murni.');
  }

  return {
    kolom, baris: mentah.length ? barisTabelRab(mentah, s.tampilan) : [], catatan, pilihan,
    ...(info.length ? { info } : {}),
    ringkas: `RAB · ${s.dokumen} ${s.tahun} · ${dok.jenis === 'PERUBAHAN' ? 'Perubahan' : 'Murni'} · ${dok.status === 'FINAL' ? 'final' : 'draf'} · ${LABEL_TAMPILAN_RAB[s.tampilan].toLowerCase()}`,
  };
}
