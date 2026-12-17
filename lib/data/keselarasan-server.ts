// lib/data/keselarasan-server.ts — pemuat data halaman Keselarasan Renaksi · IKI · PK (17/22).
import { sql, queryMany } from './db';
import { bacaRenaksiUntukIki } from './iki-renaksi';
import { rekapIndikatorServer, indikatorTertautEanggaranServer } from './kinerja-rekap-server';
import { susunKeselarasan, type BarisKeselarasan, type IkiSelarasRow, type PkSelarasRow, type EanggaranSelarasRow, type RingkasanKeselarasan } from '@/lib/renaksi/keselarasan';
import { kunciNamaRenaksi } from '@/lib/kinerja/asal-renaksi';

export interface DataKeselarasan {
  tahun: number;
  baris: BarisKeselarasan[];
  ringkasan: RingkasanKeselarasan;
  akses: { iki: boolean; pk: boolean; eanggaran: boolean };
  catatan: string[];
}

export async function muatKeselarasan(tahun: number, akses: { iki: boolean; pk: boolean; eanggaran: boolean }): Promise<DataKeselarasan> {
  const catatan: string[] = [];
  const ra = await bacaRenaksiUntukIki(tahun);
  const renaksi = ra.map(r => ({
    id: r.renaksi_id, level: r.level, entitas: r.nama || r.parent || '', indikator: r.indikator,
    target: r.target_tahunan,
  }));

  let iki: IkiSelarasRow[] | null = null;
  if (akses.iki) {
    const docs = await queryMany<{ id: number; status: string }>(sql`
      SELECT id, status FROM iki_dokumen WHERE tahun = ${String(tahun)} AND varian <> 'CUSTOM' AND status IN ('DRAFT', 'FINAL')
    `);
    const statusPer = new Map(docs.map(d => [Number(d.id), d.status]));
    const rhk = await queryMany<{ id: number; dokumen_id: number; renaksi_id: number | null; rhk: string; indikator: string; aspek_b: string; target_tahunan: string }>(sql`
      SELECT r.id, r.dokumen_id, r.renaksi_id, r.rhk, r.indikator, r.aspek_b, r.target_tahunan
      FROM iki_rhk r JOIN iki_dokumen d ON d.id = r.dokumen_id
      WHERE d.tahun = ${String(tahun)} AND d.varian <> 'CUSTOM' AND d.status IN ('DRAFT', 'FINAL')
    `);
    const tw = await queryMany<{ rhk_id: number; triwulan: number; target_tw: string }>(sql`
      SELECT t.rhk_id, t.triwulan, t.target_tw FROM iki_rhk_triwulan t
      JOIN iki_rhk r ON r.id = t.rhk_id JOIN iki_dokumen d ON d.id = r.dokumen_id
      WHERE d.tahun = ${String(tahun)} AND d.varian <> 'CUSTOM' AND d.status IN ('DRAFT', 'FINAL')
    `);
    const twPer = new Map<number, Map<number, string>>();
    for (const t of tw) {
      const m = twPer.get(Number(t.rhk_id)) ?? new Map<number, string>();
      m.set(Number(t.triwulan), t.target_tw);
      twPer.set(Number(t.rhk_id), m);
    }
    iki = rhk.map(r => {
      const twMap = twPer.get(Number(r.id));
      let beda = false;
      if (r.renaksi_id != null) {
        const src = ra.find(x => x.renaksi_id === Number(r.renaksi_id));
        if (!src) beda = true;
        else {
          if (kunciNamaRenaksi(r.rhk) !== kunciNamaRenaksi(src.rhk)) beda = true;
          if (String(r.indikator ?? '').trim().toLowerCase() !== String(src.indikator ?? '').trim().toLowerCase()) beda = true;
          if (String(r.aspek_b ?? '') !== String(src.jenis ?? '')) beda = true;
          if (String(r.target_tahunan ?? '').trim() !== String(src.target_tahunan ?? '').trim()) beda = true;
          for (let q = 1; q <= 4; q++) {
            if (String(twMap?.get(q) ?? '').trim() !== String(src.target_tw?.[q - 1] ?? '').trim()) beda = true;
          }
        }
      }
      return {
        renaksi_id: r.renaksi_id == null ? null : Number(r.renaksi_id),
        status: statusPer.get(Number(r.dokumen_id)) ?? 'DRAFT',
        dokumen_id: Number(r.dokumen_id), beda,
      };
    });
  }

  let pk: PkSelarasRow[] | null = null;
  if (akses.pk) {
    pk = [];
    const lamp = await queryMany<{ renaksi_id: number | null; status: string; dokumen_id: number }>(sql`
      SELECT l.renaksi_id, d.status, d.id AS dokumen_id
      FROM pk_dokumen_lampiran l JOIN pk_dokumen d ON d.id = l.dokumen_id
      WHERE d.tahun = ${String(tahun)} AND d.status IN ('DRAFT', 'FINAL')
    `);
    for (const l of lamp) {
      if (l.renaksi_id == null) continue;
      pk.push({ renaksi_id: Number(l.renaksi_id), sumber: 'lampiran', status: l.status, dokumen_id: Number(l.dokumen_id) });
    }
    const master = await queryMany<{ level: string; program: string | null; kegiatan: string | null; subkegiatan: string | null }>(sql`
      SELECT level, program, kegiatan, subkegiatan FROM pk_program WHERE tahun = ${String(tahun)}
    `);
    for (const m of master) {
      const nama = m.level === 'program' ? m.program : m.level === 'kegiatan' ? m.kegiatan : m.subkegiatan;
      if (!nama) continue;
      const lvl = m.level === 'subkegiatan' ? 'sub-kegiatan' : m.level;
      const cocok = ra.find(r => r.level === lvl && kunciNamaRenaksi(r.nama) === kunciNamaRenaksi(nama));
      if (cocok) pk.push({ renaksi_id: cocok.renaksi_id, sumber: 'master', status: 'FINAL' });
    }
  }

  let eanggaran: EanggaranSelarasRow[] | null = null;
  if (akses.eanggaran) {
    try {
      const [{ hasil, adaData }, tertaut] = await Promise.all([
        rekapIndikatorServer(tahun, 'berlaku'),
        indikatorTertautEanggaranServer(tahun),
      ]);
      eanggaran = hasil.baris.map(b => ({ id: Number(b.id), pagu: b.pagu, realKeu: b.realKeu, tertaut: tertaut.has(Number(b.id)) }));
      if (!adaData) catatan.push('Belum ada data E-Anggaran tahun ini.');
    } catch {
      catatan.push('Data E-Anggaran tahun ini gagal dimuat.');
      eanggaran = null;
    }
  }

  const { baris, ringkasan } = susunKeselarasan({ renaksi, iki, pk, eanggaran });
  return { tahun, baris, ringkasan, akses, catatan };
}
