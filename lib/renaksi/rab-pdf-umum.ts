// lib/renaksi/rab-pdf-umum.ts — butir teks PDF → kisi sel, untuk PDF RAB yang TIDAK berjangkar kode rekening:
// unduhan RAB PRIMA sendiri dan tabel Word/Excel yang disimpan sebagai PDF. MURNI (tidak memuat pdfjs), supaya
// aturannya bisa diuji dengan butir buatan. Konsep: docs/konsep/renaksi/CONCEPT-renaksi-rab.md §23.
//
// PDF tidak menyimpan tabel, hanya teks berkoordinat. Yang dipakai di sini tiga hal yang bisa dibaca dari teks itu:
// judul kolom (menentukan ADA kolom apa), celah kosong di badan tabel (menentukan BATAS kolom), dan baris mana yang
// membuka rincian baru (bernomor atau berangka). Hasilnya kisi biasa — yang menyusun tetap `susunRabDariKisi`.
import { angkaBerkas, peranJudul, type GayaAngka, type PeranKolom } from '@/lib/renaksi/rab-impor';

export interface ButirPdf {
  hal: number; x: number; x2: number;
  /** Jarak dari atas dengan halaman ditumpuk di satu sumbu: (hal − 1) × 100000 + jarak dari tepi atas halaman. */
  y: number;
  /** Tinggi huruf. */
  h: number;
  s: string;
  /** Jarak ke tepi atas dan tepi bawah halamannya sendiri — untuk mengenali kepala/kaki halaman. */
  atas: number; bawah: number;
}

export interface KisiPdfUmum {
  kisi: string[][];
  gaya: GayaAngka;
  /**
   * Tabel TANPA kolom nomor: garis tanpa angka yang disambung ke uraian di atasnya padahal jaraknya tidak jelas
   * "satu sel" (atau menyeberang halaman). Di tabel bernomor selalu 0 — di sana garis tanpa nomor memang lanjutan.
   */
  ragu: number;
}

/** Judul kolom yang ditulis ke kisi; tiap teksnya harus dikenali balik `peranJudul` sebagai peran yang sama. */
export const JUDUL_KOLOM_PDF: Record<PeranKolom, string> = {
  no: 'No', kode: 'Kode', uraian: 'Uraian', alamat: 'Alamat', koefisien: 'Koefisien', volume: 'Volume', satuan: 'Satuan',
  harga: 'Harga Satuan', jumlah: 'Jumlah', total: 'Total', rekening: 'Rekening Belanja', keterangan: 'Keterangan',
};

const ANGKA = /^-?\d[\d.,]*$/;
// Yang menumpang di bawah judul kolom: "(Rp)" dan baris nomor kolom "(1) (2) …".
const LAMPIRAN_KEPALA = /^\(?\s*(rp\.?|\d{1,2})\s*\)?$/i;
// Judul gabungan di atas beberapa kolom, dan kata kedua judul yang patah baris.
const KATA_KEPALA = /^(rincian|perhitungan|rincian perhitungan|kegiatan)$/i;
const PENUTUP = /^(jumlah|total)(\s+(total|keseluruhan|seluruhnya|rab|biaya))?\s*:?$/i;
const PEMBUKA_TEKS: readonly PeranKolom[] = ['no', 'kode'];
const PEMBUKA_ANGKA: readonly PeranKolom[] = ['volume', 'harga', 'jumlah', 'total'];

interface Garis { y: number; hal: number; h: number; butir: ButirPdf[] }
interface Frasa { x: number; x2: number; s: string }

const rapi = (s: string) => s.replace(/\s+/g, ' ').trim();
/** Peran judul kolom dengan "(Rp)" di ujungnya dibuang: "SATUAN (Rp)" adalah separuh bawah judul "HARGA SATUAN (Rp)". */
const peranFrasa = (s: string): PeranKolom | null => peranJudul(s) ?? peranJudul(s.replace(/\s*\(?\s*rp\.?\s*\)?\s*$/i, ''));

function susunGaris(butir: readonly ButirPdf[]): Garis[] {
  const garis: Garis[] = [];
  for (const b of [...butir].sort((a, c) => a.y - c.y || a.x - c.x)) {
    const g = garis[garis.length - 1];
    if (g && g.hal === b.hal && Math.abs(b.y - g.y) <= Math.max(2, 0.3 * Math.max(b.h, g.h))) { g.butir.push(b); g.h = Math.max(g.h, b.h); }
    else garis.push({ y: b.y, hal: b.hal, h: b.h, butir: [b] });
  }
  for (const g of garis) g.butir.sort((a, c) => a.x - c.x);
  return garis;
}

/** Butir sebaris digabung dengan memperhatikan celahnya: menempel = satu kata, renggang sedikit = diberi spasi. */
function gabung(butir: readonly ButirPdf[], h: number): string {
  let s = '', x2 = -Infinity;
  for (const b of butir) {
    s += (s && b.x - x2 > 0.12 * h && !s.endsWith(' ') ? ' ' : '') + b.s;
    x2 = Math.max(x2, b.x2);
  }
  return rapi(s);
}

/** Frasa = butir sebaris yang jaraknya tidak lebih dari satu spasi. Dipakai untuk membaca judul kolom dan kop. */
function frasaGaris(g: Garis): Frasa[] {
  const kelompok: ButirPdf[][] = [];
  for (const b of g.butir) {
    const k = kelompok[kelompok.length - 1];
    if (k && b.x - Math.max(...k.map(x => x.x2)) <= 0.45 * g.h) k.push(b); else kelompok.push([b]);
  }
  return kelompok.map(k => ({ x: k[0].x, x2: Math.max(...k.map(b => b.x2)), s: gabung(k, g.h) })).filter(f => f.s);
}

const LEBAR_CELAH = 4;

/**
 * Batas antara dua kolom bertetangga: celah kosong PERTAMA di badan tabel sesudah judul kolom kiri. Bukan yang
 * terlebar — kolom teks yang isinya pendek-pendek meninggalkan ruang kosong lebar DI DALAM kolomnya sendiri (antara
 * teks dan judulnya yang di tengah), dan memilih itu memindahkan isinya ke kolom kiri.
 */
function batasKolom(kiri: Frasa, kanan: Frasa, isi: readonly ButirPdf[]): number {
  const lo = Math.ceil(kiri.x2), hi = Math.floor(kanan.x);
  if (hi <= lo) return (kiri.x2 + kanan.x) / 2;
  const cakup = new Array<number>(hi - lo + 1).fill(0);
  for (const b of isi) {
    for (let x = Math.max(lo, Math.floor(b.x)); x <= Math.min(hi, Math.ceil(b.x2)); x++) cakup[x - lo]++;
  }
  const min = Math.min(...cakup);
  const celah: { awal: number; akhir: number }[] = [];
  let awal = -1;
  for (let i = 0; i <= cakup.length; i++) {
    if (i < cakup.length && cakup[i] === min) { if (awal < 0) awal = i; continue; }
    if (awal >= 0) celah.push({ awal, akhir: i - 1 });
    awal = -1;
  }
  const lebar = (c: { awal: number; akhir: number }) => c.akhir - c.awal + 1;
  // Celah lebih sempit dari satu spasi lebar = jarak antarkata, bukan batas kolom.
  const pilih = celah.find(c => lebar(c) >= LEBAR_CELAH) ?? celah.reduce((a, c) => (lebar(c) > lebar(a) ? c : a));
  return lo + (pilih.awal + pilih.akhir) / 2;
}

/**
 * null = PDF ini tidak punya tabel rincian yang judul kolomnya bisa dikenali.
 * Batas yang disengaja: judul kelompok TANPA nomor tidak bisa dibedakan pasti dari baris lanjutan uraian — yang
 * berjarak jelas dari baris di atasnya dianggap kelompok, sisanya lanjutan (dan dihitung di `ragu` bila tidak jelas).
 */
export function kisiPdfUmum(butir: readonly ButirPdf[]): KisiPdfUmum | null {
  const garis = susunGaris(butir);
  const fr = garis.map(frasaGaris);

  // ── Baris judul kolom: memuat "Uraian", dan di sekitarnya ada Volume/Harga serta Jumlah/Total.
  let jangkar = -1;
  for (let i = 0; i < garis.length && jangkar < 0; i++) {
    if (!fr[i].some(f => peranFrasa(f.s) === 'uraian')) continue;
    const dekat = new Set<PeranKolom>();
    garis.forEach((g, j) => {
      if (g.hal !== garis[i].hal || Math.abs(g.y - garis[i].y) > 45) return;
      for (const f of fr[j]) { const p = peranFrasa(f.s); if (p) dekat.add(p); }
    });
    if ((dekat.has('volume') || dekat.has('harga')) && (dekat.has('jumlah') || dekat.has('total'))) jangkar = i;
  }
  if (jangkar < 0) return null;

  const bagianKepala = (j: number) => garis[j].hal === garis[jangkar].hal && fr[j].length > 0 && fr[j].every(f => peranFrasa(f.s) !== null || LAMPIRAN_KEPALA.test(f.s) || KATA_KEPALA.test(f.s));
  let atas = jangkar, bawah = jangkar;
  while (atas > 0 && bagianKepala(atas - 1)) atas--;
  while (bawah < garis.length - 1 && bagianKepala(bawah + 1)) bawah++;

  // ── Sel judul: judul yang bertumpuk di kolom yang sama ("HARGA" di atas "SATUAN") adalah SATU judul.
  const benih: (Frasa & { y: number })[] = [];
  for (let j = atas; j <= bawah; j++) for (const f of fr[j]) if (peranFrasa(f.s)) benih.push({ ...f, y: garis[j].y });
  benih.sort((a, b) => a.x - b.x);
  const selKepala: { x: number; x2: number; bagian: { y: number; s: string }[] }[] = [];
  for (const b of benih) {
    const k = selKepala.find(s => Math.min(s.x2, b.x2) - Math.max(s.x, b.x) >= 0.3 * Math.min(s.x2 - s.x, b.x2 - b.x));
    if (k) { k.x = Math.min(k.x, b.x); k.x2 = Math.max(k.x2, b.x2); k.bagian.push(b); }
    else selKepala.push({ x: b.x, x2: b.x2, bagian: [b] });
  }
  const kolom = selKepala.map(k => {
    const bagian = [...k.bagian].sort((a, b) => a.y - b.y);
    return { x: k.x, x2: k.x2, s: '', peran: (peranFrasa(bagian.map(b => b.s).join(' ')) ?? peranFrasa(bagian[0].s))! };
  }).sort((a, b) => (a.x + a.x2) - (b.x + b.x2));
  if (kolom.length < 3 || !kolom.some(k => k.peran === 'uraian')) return null;

  // ── Badan tabel: sesudah judul, tanpa judul yang diulang di halaman berikutnya dan tanpa kepala/kaki halaman.
  const teksKepala = new Set<string>();
  for (let j = atas; j <= bawah; j++) for (const f of fr[j]) teksKepala.add(f.s.toLowerCase());
  const perabot = new Set<string>();
  const kunciPerabot = (j: number) => `${Math.round(Math.min(...garis[j].butir.map(b => b.atas)) / 2)}|${fr[j].map(f => f.s).join(' ').replace(/\d+/g, '#')}`;
  const diTepi = (j: number) => garis[j].butir.some(b => b.atas < 28 || b.bawah < 40);
  if (garis[garis.length - 1].hal > 1) {
    const muncul = new Map<string, Set<number>>();
    garis.forEach((g, j) => { if (diTepi(j)) muncul.set(kunciPerabot(j), (muncul.get(kunciPerabot(j)) ?? new Set()).add(g.hal)); });
    for (const [k, hal] of muncul) if (hal.size > 1) perabot.add(k);
  }
  let badan: number[] = [];
  for (let j = bawah + 1; j < garis.length; j++) {
    if (!fr[j].length || fr[j].every(f => teksKepala.has(f.s.toLowerCase()))) continue;
    if (diTepi(j) && perabot.has(kunciPerabot(j))) continue;
    badan.push(j);
  }
  // Baris penutup ("JUMLAH" + angkanya): yang sesudahnya — catatan, tanda tangan — bukan bagian tabel.
  const penutup = badan.findIndex(j => fr[j].some(f => PENUTUP.test(f.s)) && fr[j].some(f => ANGKA.test(f.s))
    && fr[j].every(f => PENUTUP.test(f.s) || ANGKA.test(f.s) || /^rp\.?$/i.test(f.s)));
  if (penutup >= 0) badan = badan.slice(0, penutup + 1);
  const isi = (penutup >= 0 ? badan.slice(0, -1) : badan).flatMap(j => garis[j].butir);
  if (!isi.length) return null;

  const batas = kolom.slice(0, -1).map((k, i) => batasKolom(k, kolom[i + 1], isi));
  const kolomButir = (b: ButirPdf) => {
    // Angka rata kanan atau tengah → titik tengahnya; teks rata kiri (dan boleh melebar ke kolom lain) → tepi kirinya.
    const t = ANGKA.test(b.s) ? (b.x + b.x2) / 2 : b.x + 0.5;
    let c = 0;
    while (c < batas.length && t > batas[c]) c++;
    return c;
  };

  const cUraian = kolom.findIndex(k => k.peran === 'uraian');
  const bernomor = kolom.some(k => PEMBUKA_TEKS.includes(k.peran));
  const baris = badan.map(j => {
    const g = garis[j];
    const per: ButirPdf[][] = kolom.map(() => []);
    for (const b of g.butir) per[kolomButir(b)].push(b);
    const teks = per.map(p => gabung(p, g.h));
    const pembuka = kolom.some((k, c) => !!teks[c] && (PEMBUKA_TEKS.includes(k.peran) || (PEMBUKA_ANGKA.includes(k.peran) && angkaBerkas(teks[c], 'id') != null)));
    return { y: g.y, hal: g.hal, h: g.h, teks, pembuka };
  });

  // ── Garis → baris tabel. Yang bernomor atau berangka membuka baris baru; sisanya lanjutan sel di atasnya.
  interface Ekor { teks: string[]; celah: number }
  const hasil: { teks: string[]; ekor: Ekor[]; pembuka: boolean }[] = [];
  let ragu = 0;
  baris.forEach((l, n) => {
    const sebelum = baris[n - 1];
    const celah = sebelum && sebelum.hal === l.hal ? l.y - sebelum.y : Infinity;
    const kini = hasil[hasil.length - 1];
    if (l.pembuka || !kini) {
      const awal: string[][] = [];
      // Sel yang teksnya rata tengah (bukan rata atas): baris pertama uraiannya dicetak DI ATAS garis berangka.
      // Garis berangka tanpa uraian mengambil garis lepas di atasnya: seluruh baris lepas itu bila ia berdiri sendiri,
      // atau ekor baris sebelumnya mulai dari celahnya yang paling lebar.
      if (l.pembuka && kini && !l.teks[cUraian] && celah <= 1.4 * l.h) {
        if (!kini.pembuka) {
          awal.push(kini.teks, ...kini.ekor.map(e => e.teks));
          hasil.pop();
        } else if (kini.ekor.length) {
          let k = 0;
          kini.ekor.forEach((e, i) => { if (e.celah > kini.ekor[k].celah) k = i; });
          if (celah < kini.ekor[k].celah) awal.push(...kini.ekor.splice(k).map(e => e.teks));
        }
      }
      hasil.push({ teks: kolom.map((_, c) => rapi([...awal.map(a => a[c]), l.teks[c]].filter(Boolean).join(' '))), ekor: [], pembuka: l.pembuka });
      return;
    }
    // Berjarak jelas dari garis di atasnya (di halaman yang sama): baris sendiri — judul kelompok tanpa nomor.
    if (celah !== Infinity && celah > 1.4 * l.h) { hasil.push({ teks: l.teks, ekor: [], pembuka: false }); return; }
    // Tabel bernomor: garis tanpa nomor memang lanjutan (termasuk sel yang menyeberang halaman). Tanpa kolom nomor,
    // judul kelompok tidak punya penanda lain — yang jaraknya tidak jelas "satu sel" dihitung supaya disebut di pratinjau.
    if (!bernomor && (celah === Infinity || celah > 1.25 * l.h)) ragu++;
    kini.ekor.push({ teks: l.teks, celah });
  });
  const data = hasil.map(r => kolom.map((_, c) => rapi([r.teks[c], ...r.ekor.map(e => e.teks[c])].filter(Boolean).join(' '))));

  // ── Kop di atas tabel: "Program : …". Nilai yang turun ke baris berikutnya disambung ke baris labelnya.
  const kop: string[][] = [];
  let xNilai = -1;
  for (let j = 0; j < atas; j++) {
    if (garis[j].hal !== garis[jangkar].hal) continue;
    const f = fr[j];
    if (f.length === 1 && kop.length && xNilai >= 0 && Math.abs(f[0].x - xNilai) <= 3) { kop[kop.length - 1][1] += ` ${f[0].s}`; continue; }
    kop.push(f.length === 1 ? [f[0].s] : [f[0].s, f.slice(1).map(x => x.s).join(' ')]);
    xNilai = f.length > 1 ? f[1].x : -1;
  }

  let id = 0, en = 0;
  for (const b of isi) {
    if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(b.s)) id++;
    else if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(b.s)) en++;
  }

  return {
    kisi: [...kop, kolom.map(k => JUDUL_KOLOM_PDF[k.peran]), kolom.map((_, c) => `(${c + 1})`), ...data],
    gaya: en > id ? 'en' : 'id',
    ragu,
  };
}
