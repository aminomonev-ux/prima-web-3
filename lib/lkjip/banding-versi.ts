// lib/lkjip/banding-versi.ts — ringkasan perbedaan snapshot versi vs dokumen sekarang (MURNI).
import type { SectionNode } from './numbering';

export interface BagianSnapshot {
  old_id: number;
  parent_old_id: number | null;
  depth: number;
  urutan: number;
  judul: string;
  locked: number;
  blocks: { id?: number; tipe: string; urutan: number; payload: unknown }[];
}
export interface SnapshotBanding {
  judul: string;
  style_config: unknown;
  sections: BagianSnapshot[];
}
export interface DokumenBanding {
  judul: string;
  style_config: unknown;
  tree: SectionNode[];
}
export interface RingkasBandingVersi {
  judulBerubah: boolean;
  gayaBerubah: boolean;
  bagianSnapshot: number;
  bagianSekarang: number;
  blokSnapshot: number;
  blokSekarang: number;
  bagianDitambah: string[];
  bagianDihapus: string[];
  bagianBerubah: string[];
  blokBerubah: number;
  identik: boolean;
}

function kanon(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(kanon).join(',')}]`;
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    return `{${Object.keys(o).sort().map(k => `${JSON.stringify(k)}:${kanon(o[k])}`).join(',')}}`;
  }
  return JSON.stringify(v) ?? 'undefined';
}

interface BagianFlat { key: string; judul: string; blocks: { tipe: string; payload: unknown }[] }

/** Pulihkan menulis ulang blok ber-id baru lalu memetakan rujukannya — abaikan id rujukan saat membandingkan isi. */
function kanonBlok(tipe: string, payload: unknown): string {
  if (tipe === 'GRAFIK' && payload && typeof payload === 'object') {
    const o = payload as Record<string, unknown>;
    return kanon({ ...o, tabelBlockId: o.tabelBlockId == null ? o.tabelBlockId : '*' });
  }
  if (tipe === 'NARASI' && payload && typeof payload === 'object') {
    const o = payload as Record<string, unknown>;
    if (typeof o.html === 'string') return kanon({ ...o, html: o.html.replace(/data-rujuk="\d{1,12}"/g, 'data-rujuk="*"') });
  }
  return kanon(payload);
}

function ratakanSnapshot(snap: SnapshotBanding): BagianFlat[] {
  const semua = snap.sections ?? [];
  const idAda = new Set(semua.map(s => Number(s.old_id)));
  const anak = new Map<number | null, BagianSnapshot[]>();
  for (const s of semua) {
    const induk = s.parent_old_id != null && idAda.has(Number(s.parent_old_id)) ? Number(s.parent_old_id) : null;
    const arr = anak.get(induk) ?? [];
    arr.push(s);
    anak.set(induk, arr);
  }
  for (const arr of anak.values()) arr.sort((a, b) => (a.urutan - b.urutan) || (a.old_id - b.old_id));
  const out: BagianFlat[] = [];
  const walk = (induk: number | null, path: number[]) => {
    for (let i = 0; i < (anak.get(induk) ?? []).length; i++) {
      const s = anak.get(induk)![i];
      const key = [...path, i].join('.');
      out.push({
        key, judul: String(s.judul ?? ''),
        blocks: [...(s.blocks ?? [])].sort((a, b) => (a.urutan - b.urutan) || ((a.id ?? 0) - (b.id ?? 0)))
          .map(b => ({ tipe: b.tipe, payload: b.payload })),
      });
      walk(Number(s.old_id), [...path, i]);
    }
  };
  walk(null, []);
  return out;
}

function ratakanSekarang(tree: SectionNode[]): BagianFlat[] {
  const out: BagianFlat[] = [];
  const walk = (arr: SectionNode[], path: number[]) => {
    for (let i = 0; i < arr.length; i++) {
      const s = arr[i];
      const key = [...path, i].join('.');
      out.push({
        key, judul: String(s.judul ?? ''),
        blocks: (s.blocks ?? []).map(b => ({ tipe: b.tipe, payload: b.payload })),
      });
      walk(s.children ?? [], [...path, i]);
    }
  };
  walk(tree ?? [], []);
  return out;
}

export function bandingVersi(snap: SnapshotBanding, dok: DokumenBanding): RingkasBandingVersi {
  const kiri = ratakanSnapshot(snap);
  const kanan = ratakanSekarang(dok.tree);
  const petaKiri = new Map(kiri.map(b => [b.key, b]));
  const petaKanan = new Map(kanan.map(b => [b.key, b]));
  const bagianDitambah: string[] = [];
  const bagianDihapus: string[] = [];
  const bagianBerubah: string[] = [];
  let blokBerubah = 0;

  for (const b of kiri) {
    if (!petaKanan.has(b.key)) bagianDitambah.push(b.judul || '(tanpa judul)');
  }
  for (const b of kanan) {
    const k = petaKiri.get(b.key);
    if (!k) { bagianDihapus.push(b.judul || '(tanpa judul)'); continue; }
    const judulBerubah = k.judul !== b.judul;
    let blokBagianBerubah = false;
    const n = Math.max(k.blocks.length, b.blocks.length);
    for (let i = 0; i < n; i++) {
      const a = k.blocks[i]; const c = b.blocks[i];
      if (!a || !c || a.tipe !== c.tipe || kanonBlok(a.tipe, a.payload) !== kanonBlok(c.tipe, c.payload)) {
        blokBerubah++;
        blokBagianBerubah = true;
      }
    }
    if (judulBerubah || blokBagianBerubah) bagianBerubah.push(b.judul || '(tanpa judul)');
  }

  const blokSnapshot = kiri.reduce((n, b) => n + b.blocks.length, 0);
  const blokSekarang = kanan.reduce((n, b) => n + b.blocks.length, 0);
  const judulBerubah = String(snap.judul ?? '') !== String(dok.judul ?? '');
  const gayaBerubah = kanon(snap.style_config) !== kanon(dok.style_config);
  const identik = !judulBerubah && !gayaBerubah && !bagianDitambah.length && !bagianDihapus.length
    && !bagianBerubah.length && blokBerubah === 0;
  return {
    judulBerubah, gayaBerubah,
    bagianSnapshot: kiri.length, bagianSekarang: kanan.length,
    blokSnapshot, blokSekarang,
    bagianDitambah, bagianDihapus, bagianBerubah, blokBerubah, identik,
  };
}

const daftarRingkas = (arr: string[], batas = 4) =>
  arr.slice(0, batas).join('; ') + (arr.length > batas ? `; … dan ${arr.length - batas} lainnya` : '');

export function kalimatBandingVersi(b: RingkasBandingVersi): string {
  if (b.identik) return `Isi snapshot sama dengan dokumen sekarang (${b.bagianSnapshot} bagian, ${b.blokSnapshot} blok).`;
  const baris: string[] = [
    `Snapshot: ${b.bagianSnapshot} bagian, ${b.blokSnapshot} blok. Sekarang: ${b.bagianSekarang} bagian, ${b.blokSekarang} blok.`,
  ];
  if (b.judulBerubah) baris.push('• Judul dokumen berbeda.');
  if (b.gayaBerubah) baris.push('• Pengaturan halaman/gaya berbeda.');
  if (b.bagianDitambah.length) baris.push(`• Bagian akan ditambah: ${daftarRingkas(b.bagianDitambah)}.`);
  if (b.bagianDihapus.length) baris.push(`• Bagian akan hilang: ${daftarRingkas(b.bagianDihapus)}.`);
  if (b.bagianBerubah.length) baris.push(`• Bagian berubah: ${daftarRingkas(b.bagianBerubah)}.`);
  if (b.blokBerubah) baris.push(`• ${b.blokBerubah} blok berbeda isi/tipe.`);
  return baris.join('\n');
}
