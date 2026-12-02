// Palet warna isi dokumen (huruf & latar) untuk editor tabel dan narasi LKJIP/IKI — MURNI, aman-klien.
// Warna di sini DATA dokumen (ikut ke Word), bukan warna antarmuka; karena itu ditulis tanpa '#'
// (bentuk yang sama dgn `TabelCell.fc/bg` dan `w:color`/`w:shd` Word).

export type WarnaPalet = { hex: string; nama: string };

type Dasar = { hex: string; nama: string; tingkat: [number, number, string][] };

const TERANG: [number, number, string][] = [[20, 80, 'lebih terang 80%'], [40, 60, 'lebih terang 60%'], [60, 40, 'lebih terang 40%'], [75, 0, 'lebih gelap 25%'], [50, 0, 'lebih gelap 50%']];

// Tema "Office" Word/Excel: baris atas warna dasar, lima baris di bawahnya turunan lumMod/lumOff.
const DASAR: Dasar[] = [
  { hex: 'FFFFFF', nama: 'Putih', tingkat: [[95, 0, 'lebih gelap 5%'], [85, 0, 'lebih gelap 15%'], [75, 0, 'lebih gelap 25%'], [65, 0, 'lebih gelap 35%'], [50, 0, 'lebih gelap 50%']] },
  { hex: '000000', nama: 'Hitam', tingkat: [[50, 50, 'lebih terang 50%'], [65, 35, 'lebih terang 35%'], [75, 25, 'lebih terang 25%'], [85, 15, 'lebih terang 15%'], [95, 5, 'lebih terang 5%']] },
  { hex: 'E7E6E6', nama: 'Abu muda', tingkat: [[90, 0, 'lebih gelap 10%'], [75, 0, 'lebih gelap 25%'], [50, 0, 'lebih gelap 50%'], [25, 0, 'lebih gelap 75%'], [10, 0, 'lebih gelap 90%']] },
  { hex: '44546A', nama: 'Biru keabuan', tingkat: TERANG },
  { hex: '4472C4', nama: 'Biru', tingkat: TERANG },
  { hex: 'ED7D31', nama: 'Oranye', tingkat: TERANG },
  { hex: 'A5A5A5', nama: 'Abu-abu', tingkat: TERANG },
  { hex: 'FFC000', nama: 'Emas', tingkat: TERANG },
  { hex: '5B9BD5', nama: 'Biru muda', tingkat: TERANG },
  { hex: '70AD47', nama: 'Hijau', tingkat: TERANG },
];

export const WARNA_STANDAR: WarnaPalet[] = [
  { hex: 'C00000', nama: 'Merah tua' }, { hex: 'FF0000', nama: 'Merah' }, { hex: 'FFC000', nama: 'Oranye' },
  { hex: 'FFFF00', nama: 'Kuning' }, { hex: '92D050', nama: 'Hijau muda' }, { hex: '00B050', nama: 'Hijau' },
  { hex: '00B0F0', nama: 'Biru muda' }, { hex: '0070C0', nama: 'Biru' }, { hex: '002060', nama: 'Biru tua' },
  { hex: '7030A0', nama: 'Ungu' },
];

function keHsl(hex: string): [number, number, number] {
  const [r, g, b] = [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
  const maks = Math.max(r, g, b), min = Math.min(r, g, b), l = (maks + min) / 2;
  if (maks === min) return [0, 0, l];
  const d = maks - min;
  const s = l > 0.5 ? d / (2 - maks - min) : d / (maks + min);
  const h = maks === r ? (g - b) / d + (g < b ? 6 : 0) : maks === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h / 6, s, l];
}

function dariHsl(h: number, s: number, l: number): string {
  const kanal = (t: number) => {
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    const v = t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p;
    return Math.round(v * 255).toString(16).padStart(2, '0');
  };
  if (s === 0) { const v = Math.round(l * 255).toString(16).padStart(2, '0'); return (v + v + v).toUpperCase(); }
  return (kanal(h + 1 / 3) + kanal(h) + kanal(h - 1 / 3)).toUpperCase();
}

/** Turunan warna tema cara Word: L' = L × lumMod + lumOff (persen). */
export function turunanWarna(hex: string, lumMod: number, lumOff: number): string {
  const [h, s, l] = keHsl(hex);
  return dariHsl(h, s, Math.min(1, Math.max(0, l * lumMod / 100 + lumOff / 100)));
}

/** Kisi tema: baris 0 = warna dasar, baris 1–5 = turunannya (kolom = warna dasar yang sama). */
export function kisiTema(): WarnaPalet[][] {
  const baris: WarnaPalet[][] = [DASAR.map(d => ({ hex: d.hex, nama: d.nama }))];
  for (let i = 0; i < 5; i++) {
    baris.push(DASAR.map(d => {
      const [mod, off, ket] = d.tingkat[i];
      return { hex: turunanWarna(d.hex, mod, off), nama: `${d.nama}, ${ket}` };
    }));
  }
  return baris;
}

/** '#abc', 'abc', '#rrggbb', 'rgb(1,2,3)' → 'RRGGBB' huruf besar tanpa '#'; selain itu null. */
export function normalHex(masukan: string | null | undefined): string | null {
  const t = String(masukan ?? '').trim();
  const rgb = /^rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)$/i.exec(t);
  if (rgb) {
    const k = rgb.slice(1).map(Number);
    if (k.some(n => n > 255)) return null;
    return k.map(n => n.toString(16).padStart(2, '0')).join('').toUpperCase();
  }
  const h = t.replace(/^#/, '');
  if (/^[0-9a-fA-F]{6}$/.test(h)) return h.toUpperCase();
  if (/^[0-9a-fA-F]{3}$/.test(h)) return h.split('').map(c => c + c).join('').toUpperCase();
  return null;
}

/** Latar gelap → huruf putih. Word menggambar huruf "Otomatis" di atas arsiran gelap dgn warna putih; layar meniru. */
export function latarGelap(hex: string): boolean {
  const [r, g, b] = [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16));
  return (r * 299 + g * 587 + b * 114) / 1000 < 128;
}

export const BATAS_WARNA_TERAKHIR = 8;

/** Warna terakhir dipakai: yang baru di depan, tanpa kembar, paling banyak BATAS_WARNA_TERAKHIR. */
export function tambahTerakhir(daftar: readonly string[], hex: string): string[] {
  return [hex, ...daftar.filter(h => h !== hex)].slice(0, BATAS_WARNA_TERAKHIR);
}

const KUNCI_SIMPAN = 'prima.warnaTerakhir';

export function bacaWarnaTerakhir(): string[] {
  try {
    const isi: unknown = JSON.parse(window.localStorage.getItem(KUNCI_SIMPAN) ?? '[]');
    return Array.isArray(isi) ? isi.map(h => normalHex(String(h))).filter((h): h is string => !!h).slice(0, BATAS_WARNA_TERAKHIR) : [];
  } catch { return []; }
}

export function simpanWarnaTerakhir(daftar: readonly string[]): void {
  try { window.localStorage.setItem(KUNCI_SIMPAN, JSON.stringify(daftar)); } catch { /* penyimpanan peramban mati: daftar hanya hidup di layar ini */ }
}
