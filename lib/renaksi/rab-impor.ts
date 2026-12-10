// lib/renaksi/rab-impor.ts — menyusun isi dokumen RAB dari kisi sel berkas. MURNI, aman-klien.
// Konsep: docs/konsep/renaksi/CONCEPT-renaksi-rab.md §16. SATU penyusun untuk tiga pembaca (Excel, HTML ber-akhiran
// .xls, PDF): pembaca hanya menghasilkan kisi teks, aturan baca ada di sini. Hasilnya mengisi form (L78) — berkas ini
// tidak tahu apa pun soal basis data.
import {
  BATAS_BARIS_RAB, BATAS_FAKTOR, bakukanIsi, jumlahRincian, kelompokkanRab, totalRab,
  type BarisRab, type FaktorKoefisien,
} from '@/lib/renaksi/rab';
import { buangBintangUjung } from '@/lib/shared/nama-resmi';
import { parseTSV } from '@/lib/lkjip/tabel';

/** Cara angka ditulis di sumbernya: `mesin` = angka JS (Excel), `id` = 1.250.000,5 (HTML), `en` = 1,250,000.5 (PDF). */
export type GayaAngka = 'mesin' | 'id' | 'en';

export interface KopBerkas {
  program: string; kegiatan: string; sub_kegiatan: string;
  /** Kode di depan nama sub kegiatan, mis. ".1.10.0001"; '' bila tidak ada. */
  kodeSub: string;
  indikator: string;
}

export interface HasilBacaRab {
  /** `ebudgeting` = pohon dari kode rekening; `umum` = kelompok → rincian tanpa pohon kode. */
  bentuk: 'ebudgeting' | 'umum';
  kop: KopBerkas | null;
  /** Semua tingkat apa adanya; `uid` masih kosong — layar yang memberi saat dimasukkan ke form. */
  baris: BarisRab[];
  rincian: number;
  totalBaca: number;
  /** Angka di baris total berkas; null = berkas tidak punya baris total. */
  totalBerkas: number | null;
  peringatan: string[];
}

export class BerkasRabError extends Error {
  constructor(pesan: string) { super(pesan); this.name = 'BerkasRabError'; }
}

const rapi = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ').trim();
const kunci = (s: string) => rapi(s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const potong = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s);
const BATAS_PERINGATAN = 12;

/**
 * Teks angka → bilangan. Dua pemisah hadir = yang TERAKHIR desimal. Satu jenis pemisah: muncul berulang = ribuan;
 * muncul sekali = ribuan hanya bila itu pemisah ribuan gaya sumbernya DAN diikuti tepat tiga digit.
 */
export function angkaBerkas(s: string | null | undefined, gaya: GayaAngka): number | null {
  const t = rapi(s).replace(/^rp\.?\s*/i, '').replace(/\s/g, '');
  if (!t || !/^-?[\d.,]+$/.test(t) || !/\d/.test(t)) return null;
  if (gaya === 'mesin' && /^-?\d+(\.\d+)?$/.test(t)) return Number(t);
  const ribuan = gaya === 'en' ? ',' : '.';
  const titik = t.split('.').length - 1, koma = t.split(',').length - 1;
  let baku: string;
  if (titik && koma) {
    const desimal = t.lastIndexOf('.') > t.lastIndexOf(',') ? '.' : ',';
    baku = t.split(desimal === '.' ? ',' : '.').join('').replace(desimal, '.');
  } else if (titik + koma === 0) baku = t;
  else {
    const p = titik ? '.' : ',';
    const banyak = titik + koma;
    const ekor = t.slice(t.lastIndexOf(p) + 1);
    baku = banyak > 1 || (p === ribuan && ekor.length === 3) ? t.split(p).join('') : t.replace(p, '.');
  }
  const n = Number(baku);
  return Number.isFinite(n) ? n : null;
}

/** "240 orang x 3 kali" → dua faktor. null = bukan bentuk koefisien. */
export function koefisienDariTeks(s: string | null | undefined, gaya: GayaAngka): FaktorKoefisien[] | null {
  const t = rapi(s);
  if (!t) return null;
  const faktor: FaktorKoefisien[] = [];
  for (const bagian of t.split(/\s*[x×*]\s*/i)) {
    const m = /^([\d.,]+)\s*(.*)$/.exec(bagian.trim());
    const n = m ? angkaBerkas(m[1], gaya) : null;
    if (!m || n == null || n <= 0) return null;
    faktor.push({ n, s: m[2].trim().slice(0, 30) });
  }
  return faktor.length && faktor.length <= BATAS_FAKTOR ? faktor : null;
}

/** "01.1.10 - Peningkatan Pelayanan BLUD" → kode + nama. Tanpa awalan kode: seluruhnya nama. */
export function pisahKodeNama(s: string): { kode: string; nama: string } {
  const t = rapi(s);
  const m = /^([\d.]{1,40})\s+-\s+(.+)$/.exec(t);
  return m ? { kode: m[1], nama: m[2].trim() } : { kode: '', nama: t };
}

/** Nama untuk dibandingkan: penanda matriks (bintang) dan tanda baca tidak membedakan. */
export const kunciNamaSub = (s: string | null | undefined): string => kunci(buangBintangUjung(rapi(s)));

export type CocokSub = 'sama' | 'beda' | 'tak-terbaca';
/** Kop berkas vs sub kegiatan dokumen yang dibuka. */
export function cocokSubKegiatan(kop: KopBerkas | null, sub_kegiatan: string): CocokSub {
  if (!kop || !kunciNamaSub(kop.sub_kegiatan)) return 'tak-terbaca';
  return kunciNamaSub(kop.sub_kegiatan) === kunciNamaSub(sub_kegiatan) ? 'sama' : 'beda';
}

export type PeranKolom = 'no' | 'kode' | 'uraian' | 'alamat' | 'koefisien' | 'volume' | 'satuan' | 'harga' | 'jumlah' | 'total' | 'rekening' | 'keterangan';
type Peran = PeranKolom;

/**
 * Sub kegiatan tujuan dari kop berkas (Impor berkas di daftar RAB, konsep §23): hanya bila nama di berkas menunjuk
 * TEPAT satu sub kegiatan. Nama yang sama di dua kegiatan tidak ditebak — pemakainya yang memilih.
 */
export function subDariKop<T extends { sub_kegiatan: string }>(kop: KopBerkas | null, daftar: readonly T[]): T | null {
  const k = kunciNamaSub(kop?.sub_kegiatan);
  if (!k) return null;
  const calon = daftar.filter(s => kunciNamaSub(s.sub_kegiatan) === k);
  return calon.length === 1 ? calon[0] : null;
}
/** Peran sebuah judul kolom; null = bukan judul yang dikenal. Dipakai juga pembaca PDF umum untuk menemukan kepala tabel. */
export function peranJudul(s: string): Peran | null {
  const k = kunci(s);
  if (!k) return null;
  if (k === 'no' || k === 'nomor') return 'no';
  if (k.startsWith('kode')) return 'kode';
  if (k.startsWith('uraian') || k === 'rincian belanja') return 'uraian';
  if (k.startsWith('alamat')) return 'alamat';
  if (k.startsWith('koefisien')) return 'koefisien';
  if (k === 'volume' || k === 'vol') return 'volume';
  if (k === 'satuan') return 'satuan';
  if (k.startsWith('harga')) return 'harga';
  if (k.startsWith('jumlah')) return 'jumlah';
  // Berkas kantor dan unduhan PRIMA memisah JUMLAH (rincian) dari TOTAL (kelompok & penutup).
  if (k.startsWith('total')) return 'total';
  if (k.startsWith('rekening')) return 'rekening';
  if (k.startsWith('keterangan') || k === 'ket') return 'keterangan';
  return null;
}

const LABEL_KOP: Record<string, keyof Omit<KopBerkas, 'kodeSub'>> = {
  program: 'program', kegiatan: 'kegiatan', 'sub kegiatan': 'sub_kegiatan', 'indikator kegiatan': 'indikator', indikator: 'indikator',
};

/**
 * Baris "Program | 01 - …" di atas tabel: label berdiri sendiri di sel pertamanya, atau label dan nilainya dalam
 * SATU sel ("Program : 01 - …" — bentuk unduhan PRIMA dan banyak berkas kantor).
 */
function bacaKop(kisi: readonly string[][], sampai: number): KopBerkas | null {
  const kop: KopBerkas = { program: '', kegiatan: '', sub_kegiatan: '', kodeSub: '', indikator: '' };
  let ada = false;
  for (let r = 0; r < sampai; r++) {
    const sel = kisi[r].map(rapi).filter(Boolean);
    let label = sel[0] ?? '', nilai = sel.slice(1).join(' ').replace(/^:\s*/, '');
    if (sel.length === 1) {
      const m = /^([^:]{3,30}?)\s*:\s*(.+)$/.exec(label);
      if (!m) continue;
      label = m[1]; nilai = m[2];
    }
    const isian = LABEL_KOP[kunci(label)];
    if (!isian || !nilai) continue;
    if (isian === 'indikator') { kop.indikator = nilai; continue; }
    const { kode, nama } = pisahKodeNama(nilai);
    kop[isian] = nama;
    if (isian === 'sub_kegiatan') kop.kodeSub = kode;
    ada = true;
  }
  return ada ? kop : null;
}

const KODE = /^\d+(\.\d+)+$/;
const NOMOR_KELOMPOK = /^[A-Z]{1,2}((\.\d+)*)$/;

/** Sel "Rekening Belanja": "kode - nama", kode saja, atau nama saja. */
function rekeningDariTeks(s: string): { kode: string; nama: string } | null {
  const t = rapi(s);
  if (!t) return null;
  const p = pisahKodeNama(t);
  if (p.kode) return p;
  return /^[\d.]+$/.test(t) ? { kode: t, nama: '' } : { kode: '', nama: t };
}

/**
 * Kisi sel → isi dokumen. Kolom dikenali dari TEKS judulnya (boleh dua baris judul), bukan letaknya.
 * Melempar `BerkasRabError` bila tidak ada tabel rincian yang bisa dikenali.
 */
export function susunRabDariKisi(kisi: readonly string[][], gaya: GayaAngka): HasilBacaRab {
  // ── Baris judul kolom: memuat "Uraian" dan setidaknya satu kolom angka di baris itu atau baris sesudahnya.
  let kepala = -1;
  const peta = new Map<Peran, number>();
  for (let r = 0; r < Math.min(kisi.length, 80) && kepala < 0; r++) {
    const calon = new Map<Peran, number>();
    for (const rr of [r, r + 1]) (kisi[rr] ?? []).forEach((s, c) => { const p = peranJudul(s); if (p && !calon.has(p)) calon.set(p, c); });
    if (calon.has('uraian') && (kisi[r] ?? []).some(s => peranJudul(s) === 'uraian') && (calon.has('jumlah') || calon.has('total')) && (calon.has('volume') || calon.has('harga'))) {
      kepala = r;
      for (const [p, c] of calon) peta.set(p, c);
      // Hanya satu kolom nilai dan judulnya "Total": itulah kolom jumlahnya.
      if (!peta.has('jumlah')) { peta.set('jumlah', peta.get('total')!); peta.delete('total'); }
    }
  }
  if (kepala < 0) throw new BerkasRabError('Tabel rincian tidak ditemukan. Berkas harus punya kolom Uraian, Volume atau Harga Satuan, dan Jumlah.');
  const duaBaris = (kisi[kepala + 1] ?? []).some(s => { const p = peranJudul(s); return p === 'volume' || p === 'harga' || p === 'satuan'; })
    && !(kisi[kepala + 1] ?? []).some(s => peranJudul(s) === 'uraian');
  const mulai = kepala + (duaBaris ? 2 : 1);
  const sel = (b: readonly string[], p: Peran) => (peta.has(p) ? rapi(b[peta.get(p)!]) : '');
  const angka = (b: readonly string[], p: Peran) => angkaBerkas(sel(b, p), gaya);

  const data = kisi.slice(mulai);
  const berpohon = peta.has('kode') && data.filter(b => KODE.test(sel(b, 'kode')) && sel(b, 'kode').split('.').length >= 3).length >= 2;
  const peringatan: string[] = [];
  const ingat = (s: string) => { if (peringatan.length < BATAS_PERINGATAN) peringatan.push(s); };
  const baris: BarisRab[] = [];
  const jumlahBerkas: (number | null)[] = [];
  let totalBerkas: number | null = null;
  let salahKali = 0;

  const rincian = (b: readonly string[], uraian: string, rekening: { kode: string; nama: string } | null): BarisRab => {
    const koefisien = koefisienDariTeks(sel(b, 'koefisien'), gaya);
    const alamat = sel(b, 'alamat');
    const ket = [sel(b, 'keterangan'), alamat ? `Alamat: ${alamat}` : ''].filter(Boolean).join(' · ');
    const harga = angka(b, 'harga');
    return {
      uid: '', tipe: 'RINCIAN', tingkat: 1, uraian: potong(uraian, 500),
      rekening_kode: rekening?.kode || null, rekening_nama: rekening?.nama ? potong(rekening.nama, 255) : null,
      koefisien, volume: angka(b, 'volume'), satuan: potong(sel(b, 'satuan'), 50) || null,
      harga_satuan: harga == null ? null : Math.round(harga), keterangan: potong(ket, 255) || null,
    };
  };

  if (berpohon) {
    // Kedalaman kode → tingkat kelompok; yang bervolume/berharga = rincian. Akun ≤ 6 ruas terdekat = rekeningnya.
    const dasar = Math.min(...data.map(b => sel(b, 'kode')).filter(k => KODE.test(k)).map(k => k.split('.').length));
    let akun: { kode: string; nama: string } | null = null;
    for (const b of data) {
      const kode = sel(b, 'kode'), uraian = sel(b, 'uraian');
      if (!KODE.test(kode)) {
        if (!kode && !uraian && totalBerkas == null && baris.length && angka(b, 'jumlah') != null) totalBerkas = angka(b, 'jumlah');
        if (totalBerkas != null) break;
        continue;
      }
      const ruas = kode.split('.').length;
      const daun = angka(b, 'volume') != null || angka(b, 'harga') != null;
      if (daun) { baris.push(rincian(b, uraian, akun)); jumlahBerkas.push(angka(b, 'jumlah')); continue; }
      if (ruas <= 6) akun = { kode, nama: uraian };
      // Di bawah akun (ruas ≥ 7) e-budgeting menulis "indikator - komponen": komponen = nama kelompok, indikatornya
      // disimpan sekali di keterangan kelompok itu — tidak ada yang dibuang (keputusan pemilik K11).
      const pisah = ruas >= 7 ? uraian.indexOf(' - ') : -1;
      baris.push({
        uid: '', tipe: 'KELOMPOK', tingkat: ruas - dasar + 1,
        uraian: potong(pisah > 0 ? uraian.slice(pisah + 3).trim() : uraian, 500),
        rekening_kode: null, rekening_nama: null, koefisien: null, volume: null, satuan: null, harga_satuan: null,
        keterangan: pisah > 0 ? potong(`Indikator: ${uraian.slice(0, pisah).trim()}`, 255) : null,
      });
      jumlahBerkas.push(angka(b, 'jumlah'));
    }
  } else {
    const berangka = (b: readonly string[]) => angka(b, 'volume') != null || angka(b, 'harga') != null || !!koefisienDariTeks(sel(b, 'koefisien'), gaya);
    // Unduhan PRIMA menomori kelompok dengan huruf (A, A.1) dan SEMUA rincian dengan angka. Di berkas berbentuk begitu,
    // baris bernomor angka yang belum punya volume & harga adalah rincian yang belum lengkap — bukan kelompok.
    const isi = data.filter(b => sel(b, 'uraian') && !/^(jumlah|total)\b/i.test(sel(b, 'uraian')));
    const rincianBernomor = isi.some(b => !berangka(b) && NOMOR_KELOMPOK.test(sel(b, 'no')))
      && isi.filter(berangka).length > 0 && isi.filter(berangka).every(b => /^\d+$/.test(sel(b, 'no')));
    for (const b of data) {
      const uraian = sel(b, 'uraian'), no = sel(b, 'no');
      const vol = angka(b, 'volume'), harga = angka(b, 'harga'), jml = angka(b, 'jumlah') ?? angka(b, 'total');
      if (/^(jumlah|total)\b/i.test(uraian) || (!uraian && /^(jumlah|total)\b/i.test(no))) { totalBerkas = jml; break; }
      if (!uraian) continue;
      if (/^\(?\d+\)?$/.test(uraian) && (b.filter(s => /^\(?\d+\)?$/.test(rapi(s))).length >= 3)) continue;   // baris nomor kolom (1) (2) (3)
      if (vol != null || harga != null || koefisienDariTeks(sel(b, 'koefisien'), gaya) || (rincianBernomor && /^\d+$/.test(no))) {
        const kode = sel(b, 'kode');
        baris.push(rincian(b, uraian, rekeningDariTeks(sel(b, 'rekening')) ?? (kode ? { kode, nama: '' } : null))); jumlahBerkas.push(jml);
      } else {
        const m = NOMOR_KELOMPOK.exec(no);
        baris.push({ ...rincian(b, uraian, null), tipe: 'KELOMPOK', tingkat: m ? 1 + (m[1].match(/\./g)?.length ?? 0) : 1, satuan: null, keterangan: potong(sel(b, 'keterangan'), 255) || null });
        jumlahBerkas.push(jml);
      }
    }
  }

  if (!baris.some(b => b.tipe === 'RINCIAN')) throw new BerkasRabError('Tabelnya terbaca, tetapi tidak ada satu pun rincian bervolume atau berharga di dalamnya.');
  if (baris.length > BATAS_BARIS_RAB) throw new BerkasRabError(`Berkas ini berisi ${baris.length} baris; satu dokumen RAB paling banyak ${BATAS_BARIS_RAB}.`);

  // ── Pemeriksaan terhadap angka berkas sendiri: yang tidak cocok disebut, bukan diam-diam dibetulkan.
  const hasil = bakukanIsi(baris);
  const totalKelompok = new Map(kelompokkanRab(hasil).map(k => [k.indeks, k.total]));
  let salahInduk = 0;
  hasil.forEach((b, i) => {
    const j = jumlahBerkas[i];
    if (j == null) return;
    if (b.tipe === 'RINCIAN') {
      const hitung = jumlahRincian(b);
      if (hitung != null && hitung !== Math.round(j)) { salahKali++; if (salahKali <= 3) ingat(`"${potong(b.uraian, 60)}": volume × harga = ${hitung.toLocaleString('id-ID')}, di berkas tertulis ${Math.round(j).toLocaleString('id-ID')}.`); }
    } else if ((totalKelompok.get(i) ?? 0) !== Math.round(j)) {
      salahInduk++; if (salahInduk <= 3) ingat(`Kelompok "${potong(b.uraian, 60)}": jumlah rinciannya ${(totalKelompok.get(i) ?? 0).toLocaleString('id-ID')}, di berkas tertulis ${Math.round(j).toLocaleString('id-ID')}.`);
    }
  });
  if (salahKali > 3) ingat(`${salahKali - 3} rincian lain juga tidak cocok antara volume × harga dan jumlahnya.`);
  if (salahInduk > 3) ingat(`${salahInduk - 3} kelompok lain juga tidak cocok dengan jumlah rinciannya.`);
  const totalBaca = totalRab(hasil);
  if (totalBerkas != null && Math.round(totalBerkas) !== totalBaca) {
    ingat(`Total di berkas ${Math.round(totalBerkas).toLocaleString('id-ID')}, hasil baca ${totalBaca.toLocaleString('id-ID')} — selisih ${Math.abs(Math.round(totalBerkas) - totalBaca).toLocaleString('id-ID')}.`);
  }

  return {
    bentuk: berpohon ? 'ebudgeting' : 'umum', kop: bacaKop(kisi, kepala), baris: hasil,
    rincian: hasil.filter(b => b.tipe === 'RINCIAN').length, totalBaca,
    totalBerkas: totalBerkas == null ? null : Math.round(totalBerkas), peringatan,
  };
}

// ─── Pembaca HTML (berkas e-budgeting ber-akhiran .xls) ─────────────────────────────────────────────────────────────

const ENTITAS: Record<string, string> = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
function teksSel(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]*>/g, '')
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
      if (e[0] !== '#') return ENTITAS[e.toLowerCase()] ?? m;
      const kode = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(kode) && kode > 31 && kode < 0x110000 ? String.fromCodePoint(kode) : ' ';
    })
    .replace(/\s+/g, ' ').trim();
}

export const BATAS_BARIS_KISI = 3000;
export const BATAS_KOLOM_KISI = 60;

/**
 * Tabel HTML → kisi teks. Dibaca sebagai TEKS: tidak ada DOM, tidak ada skrip yang jalan, tidak ada tautan (gambar
 * logo) yang diambil. `rowspan`/`colspan` diurai; tiap <table> punya petanya sendiri, barisnya disambung berurutan.
 */
export function kisiDariHtml(html: string): string[][] {
  const kisi: string[][] = [];
  const tabel = [...html.matchAll(/<table\b[^>]*>([\s\S]*?)<\/table>/gi)].map(m => m[1]);
  for (const isi of tabel.length ? tabel : [html]) {
    const awal = kisi.length;
    const tertutup = new Set<string>();
    let r = 0;
    for (const tr of isi.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
      if (kisi.length >= BATAS_BARIS_KISI) return kisi;
      const baris: string[] = [];
      let c = 0;
      const lompat = () => { while (tertutup.has(`${r}:${c}`) && c < BATAS_KOLOM_KISI) { baris[c] = ''; c++; } };
      for (const td of tr[1].matchAll(/<t[dh]\b([^>]*)>([\s\S]*?)<\/t[dh]>/gi)) {
        lompat();
        if (c >= BATAS_KOLOM_KISI) break;
        const rentang = (nama: string, maks: number) => Math.min(Math.max(Number(new RegExp(`${nama}\\s*=\\s*["']?(\\d+)`, 'i').exec(td[1])?.[1] ?? 1) || 1, 1), maks);
        const cs = rentang('colspan', BATAS_KOLOM_KISI - c), rs = rentang('rowspan', 200);
        baris[c] = teksSel(td[2]);
        for (let dr = 0; dr < rs; dr++) for (let dc = 0; dc < cs; dc++) {
          if (dr === 0 && dc === 0) continue;
          if (dr === 0) baris[c + dc] = ''; else tertutup.add(`${r + dr}:${c + dc}`);
        }
        c += cs;
      }
      lompat();
      kisi[awal + r] = Array.from(baris, s => s ?? '');
      r++;
    }
  }
  return kisi;
}

const NOMOR_TEMPEL = /^(\d{1,3}[.)]?|[A-Za-z]{1,2}(\.\d+)*[.)]?|[-•*])$/;

/**
 * Tempel banyak baris dari Excel ke tabel editor (konsep §10.3, §21). Bila baris pertamanya judul kolom, dibaca penyusun
 * impor biasa. Tanpa judul kolom, urutannya yang dipakai: [No] · Uraian · [Koefisien] · Volume · Satuan · Harga · [Jumlah].
 * Angka gaya Indonesia (cara Excel berbahasa Indonesia menyalin sel). Baris tanpa angka = kelompok.
 * Sel ber-Alt+Enter datang terkutip — dibaca `parseTSV`, kalau dipecah per baris satu uraian jadi dua.
 */
export function barisDariTempel(teks: string): BarisRab[] {
  const kisi = parseTSV(teks).map(b => b.map(x => rapi(x.v ?? ''))).filter(b => b.some(Boolean));
  if (!kisi.length) return [];
  try { return susunRabDariKisi(kisi, 'id').baris; } catch { /* tanpa judul kolom: dibaca menurut urutannya */ }

  const baris: BarisRab[] = [];
  for (const sel of kisi) {
    if (baris.length >= BATAS_BARIS_RAB) break;
    const c = [...sel];
    let nomor = '';
    if (c.length > 1 && NOMOR_TEMPEL.test(c[0]) && c[1] && angkaBerkas(c[1], 'id') == null) nomor = c.shift()!;
    while (c.length && !c[0]) c.shift();
    const uraian = c.shift() ?? '';
    if (!uraian || /^(jumlah|total)\b/i.test(uraian)) continue;
    let koefisien: FaktorKoefisien[] | null = null;
    let satuan = '', keterangan = '';
    const angka: number[] = [];
    for (const x of c) {
      if (!x) continue;
      const n = angkaBerkas(x, 'id');
      if (n != null) { angka.push(n); continue; }
      const k = /[x×*]/i.test(x) ? koefisienDariTeks(x, 'id') : null;
      if (k && !koefisien && !angka.length) { koefisien = k; continue; }
      if (!satuan && angka.length === 1) satuan = x; else keterangan = keterangan ? `${keterangan} ${x}` : x;
    }
    if (!angka.length && !koefisien) {
      const m = NOMOR_KELOMPOK.exec(nomor.replace(/[.)]$/, ''));
      baris.push({
        uid: '', tipe: 'KELOMPOK', tingkat: m ? 1 + (m[1].match(/\./g)?.length ?? 0) : 1, uraian: potong(uraian, 500),
        rekening_kode: null, rekening_nama: null, koefisien: null, volume: null, satuan: null, harga_satuan: null, keterangan: potong(keterangan, 255) || null,
      });
      continue;
    }
    // Berkoefisien: volumenya hasil hitung, jadi angka yang tertulis sesudahnya = volume (diabaikan) lalu harga.
    const harga = koefisien ? (angka.length >= 2 ? angka[1] : angka[0]) : angka[1];
    baris.push({
      uid: '', tipe: 'RINCIAN', tingkat: 1, uraian: potong(uraian, 500), rekening_kode: null, rekening_nama: null,
      koefisien, volume: koefisien ? null : angka[0] ?? null, satuan: potong(satuan, 50) || null,
      harga_satuan: harga == null ? null : Math.round(harga), keterangan: potong(keterangan, 255) || null,
    });
  }
  return bakukanIsi(baris);
}
