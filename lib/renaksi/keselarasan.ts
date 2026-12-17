// lib/renaksi/keselarasan.ts — penyusun halaman "Keselarasan Renaksi · IKI · PK" (butir 17 & 22). PURE.
// Tidak membaca DB; route yang mengisi masukannya. Aturan pasangan mengikuti modul masing-masing.

import { rapikanIndikator } from '@/lib/shared/nama-resmi';

export interface RenaksiSelarasRow {
  id: number;
  level: string;
  entitas?: string;
  nama?: string;
  indikator: string;
  target?: string;
}
export interface IkiSelarasRow {
  renaksi_id: number | null;
  status: string;
  dokumen_id: number;
  /** true bila kartu IKI punya angka/target berbeda dari Renaksi (hasil bandingKartuRenaksi). */
  beda?: boolean;
}
export interface PkSelarasRow {
  renaksi_id: number | null;
  sumber: 'master' | 'lampiran';
  status: 'DRAFT' | 'FINAL' | string;
  dokumen_id?: number | null;
  beda?: boolean;
}
export interface EanggaranSelarasRow {
  id: number;
  pagu: number;
  realKeu: number;
  /** Ada penanda indikator E-Anggaran (kinerja_master.renaksi_indikator_id) yang menunjuk id ini. */
  tertaut: boolean;
}

export interface BarisKeselarasan {
  id: number;
  level: string;
  entitas: string;
  indikator: string;
  target: string;
  iki: { dipakaiDraft: number; dipakaiFinal: number; dokumenDraft: number; dokumenFinal: number; beda: boolean };
  pk: { master: number; lampiranDraft: number; lampiranFinal: number; beda: boolean };
  eanggaran: { pagu: number; realKeu: number; persen: number | null; tertaut: boolean } | null;
  beda: 'iki' | 'pk' | null;
  bedaIki: boolean;
  bedaPk: boolean;
}

export interface RingkasanKeselarasan {
  indikator: number;
  dipakaiIki: number;
  diPk: number;
  belumIki: number;
  belumPk: number;
  beda: number;
  belumEanggaran: number;
  belumTertautEanggaran: number;
}

const LEVEL_IND = new Set(['tujuan', 'sasaran', 'program', 'kegiatan', 'sub-kegiatan']);

export function susunKeselarasan(input: {
  renaksi: readonly RenaksiSelarasRow[];
  iki?: readonly IkiSelarasRow[] | null;
  pk?: readonly PkSelarasRow[] | null;
  eanggaran?: readonly EanggaranSelarasRow[] | null;
}): { baris: BarisKeselarasan[]; ringkasan: RingkasanKeselarasan } {
  const iki = input.iki ?? null;
  const pk = input.pk ?? null;
  const ea = input.eanggaran ?? null;
  const eaById = new Map((ea ?? []).map(e => [Number(e.id), e]));

  const baris: BarisKeselarasan[] = [];
  const sudah = new Set<number>();
  for (const r of input.renaksi) {
    if (sudah.has(r.id)) continue;
    sudah.add(r.id);
    if (!LEVEL_IND.has(r.level)) continue;
    if (!rapikanIndikator(r.indikator ?? '').trim()) continue;

    const ikiPakai = (iki ?? []).filter(x => x.renaksi_id === r.id);
    const pkPakai = (pk ?? []).filter(x => x.renaksi_id === r.id);
    const master = pkPakai.filter(x => x.sumber === 'master').length;
    const lapDraft = pkPakai.filter(x => x.sumber === 'lampiran' && x.status === 'DRAFT').length;
    const lapFinal = pkPakai.filter(x => x.sumber === 'lampiran' && x.status === 'FINAL').length;
    const bedaIki = iki ? ikiPakai.some(x => x.beda) : false;
    const bedaPk = pk ? pkPakai.some(x => x.beda) : false;
    const e = eaById.get(r.id);

    baris.push({
      id: r.id, level: r.level, entitas: r.entitas ?? r.nama ?? '', indikator: r.indikator, target: r.target ?? '',
      iki: {
        dipakaiDraft: ikiPakai.filter(x => x.status === 'DRAFT').length,
        dipakaiFinal: ikiPakai.filter(x => x.status === 'FINAL').length,
        dokumenDraft: new Set(ikiPakai.filter(x => x.status === 'DRAFT').map(x => x.dokumen_id)).size,
        dokumenFinal: new Set(ikiPakai.filter(x => x.status === 'FINAL').map(x => x.dokumen_id)).size,
        beda: bedaIki,
      },
      pk: { master, lampiranDraft: lapDraft, lampiranFinal: lapFinal, beda: bedaPk },
      eanggaran: ea ? { pagu: e?.pagu ?? 0, realKeu: e?.realKeu ?? 0, persen: e && e.pagu > 0 ? Math.round((e.realKeu / e.pagu) * 10000) / 100 : null, tertaut: !!e?.tertaut } : null,
      beda: bedaIki ? 'iki' : bedaPk ? 'pk' : null,
      bedaIki, bedaPk,
    });
  }

  const ringkasan: RingkasanKeselarasan = {
    indikator: baris.length,
    dipakaiIki: iki ? baris.filter(b => b.iki.dipakaiDraft + b.iki.dipakaiFinal > 0).length : 0,
    diPk: pk ? baris.filter(b => b.pk.master + b.pk.lampiranDraft + b.pk.lampiranFinal > 0).length : 0,
    belumIki: iki ? baris.filter(b => b.iki.dipakaiDraft + b.iki.dipakaiFinal === 0).length : 0,
    belumPk: pk ? baris.filter(b => b.pk.master + b.pk.lampiranDraft + b.pk.lampiranFinal === 0).length : 0,
    beda: baris.filter(b => b.beda).length,
    belumEanggaran: ea ? baris.filter(b => (b.eanggaran?.pagu ?? 0) <= 0 && (b.eanggaran?.realKeu ?? 0) <= 0).length : 0,
    belumTertautEanggaran: ea ? baris.filter(b => !b.eanggaran?.tertaut).length : 0,
  };
  return { baris, ringkasan };
}
