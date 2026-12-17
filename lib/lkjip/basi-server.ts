// lib/lkjip/basi-server.ts — pemeriksa Data Modul Basi (butir 4/23) di server.
// Sumber pemeriksaan sama dengan lencana di dokumen: kumpulkanTabelTertaut + kumpulkanNarasiTertaut +
// periksaSemua. Tarikan lewat route internal modul sumber dengan cookie pengguna.
import { sql, queryMany, sqlInt } from '@/lib/data/db';
import { getDokumenDetail } from './data';
import type { SectionNode } from './numbering';
import {
  kumpulkanTabelTertaut, kumpulkanNarasiTertaut, periksaSemua, ringkasKesegaranDokumen,
  type HasilBasiBlok, type DokumenBasi, type BarisBasi,
} from './kesegaran';
import { DAFTAR_SUMBER } from './sumber';
import type { AmbilJson } from './sumber/umum';

export interface HasilBasi {
  baris: BarisBasi[];
  jumlahDokumen: number;
  diperiksa: number;
  lainBelumDiperiksa: number;
}

function ratakan(node: SectionNode[]): SectionNode[] {
  const out: SectionNode[] = [];
  const jalan = (n: SectionNode) => { out.push(n); n.children.forEach(jalan); };
  node.forEach(jalan);
  return out;
}

function ambilInternal(origin: string, cookie: string): AmbilJson {
  return async (url: string) => {
    try {
      const res = await fetch(new URL(url, origin), { headers: cookie ? { cookie } : undefined, cache: 'no-store' });
      let data: unknown;
      try { data = await res.json(); } catch { data = undefined; }
      if (res.ok) return { ok: true, status: res.status, data };
      const pesan = data && typeof data === 'object' && 'message' in data ? String((data as { message?: unknown }).message ?? '') : '';
      return { ok: false, status: res.status, message: pesan };
    } catch (e) {
      return { ok: false, status: 500, message: e instanceof Error ? e.message : 'Gagal terhubung' };
    }
  };
}

export async function hitungBasi(opts: {
  tahun: number;
  status?: 'semua' | 'DRAFT' | 'FINAL';
  origin: string;
  cookie: string;
  batas?: number;
}): Promise<HasilBasi> {
  const batas = opts.batas ?? 15;
  const status = opts.status ?? 'semua';
  const rows = await queryMany<{ id: number; judul: string; tahun: string | number; status: string }>(sql`
    SELECT id, judul, tahun, status FROM lkjip_dokumen
    WHERE tahun = ${String(opts.tahun)}
      ${status === 'semua' ? sql`` : sql`AND status = ${status}`}
    ORDER BY updated_at DESC, id DESC
    LIMIT ${sqlInt(batas + 1)}
  `);
  const lainBelumDiperiksa = Math.max(0, rows.length - batas);
  const dokumen: DokumenBasi[] = rows.slice(0, batas).map(r => ({
    id: Number(r.id), judul: String(r.judul), tahun: r.tahun, status: String(r.status),
  }));
  const hasilSemua: HasilBasiBlok[] = [];
  let diperiksa = 0;
  const ambil = ambilInternal(opts.origin, opts.cookie);

  for (const d of dokumen) {
    const detail = await getDokumenDetail(d.id);
    if (!detail) continue;
    const node = ratakan(detail.tree);
    const tertaut = kumpulkanTabelTertaut(node);
    const narasi = kumpulkanNarasiTertaut(node);
    if (!tertaut.length && !narasi.length) continue;
    diperiksa++;
    const hasil = await periksaSemua(tertaut, narasi, (sumber, setelan) =>
      DAFTAR_SUMBER[sumber].tarik(setelan, ambil, detail.tahun));
    const meta = [...tertaut, ...narasi];
    hasil.forEach((h, i) => {
      const m = meta[i];
      if (!m) return;
      hasilSemua.push({ dokumenId: d.id, blockId: m.blockId, letak: m.letak, judul: m.judul, ringkas: m.ringkas, hasil: h });
    });
  }
  const { baris, jumlahDokumen } = ringkasKesegaranDokumen(dokumen, hasilSemua);
  return { baris, jumlahDokumen, diperiksa, lainBelumDiperiksa };
}
