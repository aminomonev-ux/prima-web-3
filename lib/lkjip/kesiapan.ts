// lib/lkjip/kesiapan.ts — gerbang kesiapan Finalisasi LKJIP (MURNI, aman klien).
// Memeriksa isi TERSIMPAN: bagian kosong, blok kosong, tabel tanpa judul,
// sel rumus galat, rujukan putus, dan grafik yang gambarnya sudah tidak cocok dengan tabelnya.

import type { SectionNode } from './numbering';
import { JUDUL_BAB_WAJIB } from './aturan-bab';
import { normalizeRows, tabelBelumDiisi, daftarSelGalat } from './tabel';
import { rujukanDiHtml } from './numbering';
import { sidikGrafik } from './tautan';
import { bangunDataTabel } from './grafik';

export interface TemuanKesiapan {
  kode: string;
  sectionId: number;
  blockId: number | null;
  letak: string;
  judul: string;
  pesan: string;
}

const teksPolos = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/\s+/g, ' ').trim();

function judulBabWajibAda(tree: SectionNode[]): string[] {
  const akar = new Set(tree.map(s => s.judul.trim().toLowerCase()));
  return JUDUL_BAB_WAJIB.filter(j => !akar.has(j.trim().toLowerCase()));
}

export function periksaKesiapan(tree: SectionNode[], adaObjek: Set<number>): TemuanKesiapan[] {
  const temuan: TemuanKesiapan[] = [];
  const semua: SectionNode[] = [];
  const walk = (arr: SectionNode[]) => { for (const s of arr) { semua.push(s); walk(s.children); } };
  walk(tree);

  for (const judul of judulBabWajibAda(tree)) {
    temuan.push({ kode: 'bab-wajib', sectionId: tree[0]?.id ?? 0, blockId: null, letak: 'Kerangka', judul, pesan: `BAB wajib "${judul}" belum ada di kerangka.` });
  }

  const blokById = new Map<number, { section: SectionNode; block: SectionNode['blocks'][number] }>();
  for (const s of semua) for (const b of s.blocks) blokById.set(b.id, { section: s, block: b });

  for (const s of semua) {
    const letak = `${s.nomor} ${s.judul}`.trim();
    if (s.blocks.length === 0) {
      temuan.push({ kode: 'bagian-kosong', sectionId: s.id, blockId: null, letak, judul: s.judul, pesan: 'Bagian ini belum berisi blok.' });
      continue;
    }
    for (const b of s.blocks) {
      const p = (b.payload && typeof b.payload === 'object' ? b.payload : {}) as Record<string, unknown>;
      if (b.tipe === 'NARASI') {
        const html = typeof p.html === 'string' ? p.html : '';
        if (!teksPolos(html)) {
          temuan.push({ kode: 'narasi-kosong', sectionId: s.id, blockId: b.id, letak, judul: 'Narasi', pesan: 'Narasi masih kosong.' });
        }
        const putus = rujukanDiHtml(html).filter(id => !adaObjek.has(id));
        if (putus.length) {
          temuan.push({ kode: 'rujukan-putus', sectionId: s.id, blockId: b.id, letak, judul: 'Narasi', pesan: `${putus.length} rujukan menunjuk tabel/gambar/grafik yang sudah dihapus.` });
        }
      } else if (b.tipe === 'TABEL') {
        const judul = (typeof p.judul === 'string' ? p.judul : '').trim();
        if (!judul) temuan.push({ kode: 'tabel-judul', sectionId: s.id, blockId: b.id, letak, judul: 'Tabel tanpa judul', pesan: 'Tabel belum punya judul.' });
        if (tabelBelumDiisi(p)) temuan.push({ kode: 'tabel-kosong', sectionId: s.id, blockId: b.id, letak, judul: judul || 'Tabel tanpa judul', pesan: 'Tabel masih kosong.' });
        const sel = daftarSelGalat(normalizeRows(p.rows));
        if (sel.length) temuan.push({ kode: 'rumus-galat', sectionId: s.id, blockId: b.id, letak, judul: judul || 'Tabel tanpa judul', pesan: `${sel.length} sel rumus galat (${sel.slice(0, 4).join(', ')}) — dicetak "—" di Word.` });
      } else if (b.tipe === 'GAMBAR') {
        if (!String(p.fileId ?? '').trim()) temuan.push({ kode: 'gambar-kosong', sectionId: s.id, blockId: b.id, letak, judul: 'Gambar', pesan: 'Gambar belum diisi berkasnya.' });
      } else if (b.tipe === 'GRAFIK') {
        if (!String(p.judul ?? '').trim()) temuan.push({ kode: 'grafik-judul', sectionId: s.id, blockId: b.id, letak, judul: 'Grafik tanpa judul', pesan: 'Grafik belum punya judul.' });
        const sumber = String(p.source ?? 'manual');
        const data = Array.isArray(p.data) ? p.data : [];
        const kosong = sumber === 'tabel'
          ? !p.tabelBlockId || !blokById.has(Number(p.tabelBlockId))
          : sumber === 'gambar' ? !String(p.imageFileId ?? '').trim() : data.length === 0;
        if (kosong) temuan.push({ kode: 'grafik-kosong', sectionId: s.id, blockId: b.id, letak, judul: (typeof p.judul === 'string' && p.judul.trim()) || 'Grafik', pesan: 'Grafik belum punya data atau tabel sumber.' });
        if (sumber === 'tabel' && p.tabelBlockId && p.imageFileId && p.tabelSidik) {
          const tabel = blokById.get(Number(p.tabelBlockId));
          if (tabel && tabel.block.tipe === 'TABEL') {
            const tp = tabel.block.payload as { rows?: unknown; headerRows?: number; kolom?: string[] };
            const rows = normalizeRows(tp.rows);
            const kepala = Math.max(0, Math.min(Number(tp.headerRows) || 0, rows.length));
            const lc = Number(p.labelCol) || 0;
            const vcs = Array.isArray(p.valueCols) && p.valueCols.length ? p.valueCols.map(Number) : [Number(p.valueCol) || 1];
            const chartData = bangunDataTabel(rows, kepala, lc, vcs, Array.isArray(tp.kolom) ? tp.kolom : []).data;
            if (sidikGrafik(chartData) !== String(p.tabelSidik)) {
              temuan.push({ kode: 'grafik-basi', sectionId: s.id, blockId: b.id, letak, judul: (typeof p.judul === 'string' && p.judul.trim()) || 'Grafik', pesan: 'Data tabelnya sudah berubah — buka grafik ini lalu Simpan untuk menggambar ulang gambarnya di Word.' });
            }
          }
        }
      }
    }
  }
  return temuan;
}
