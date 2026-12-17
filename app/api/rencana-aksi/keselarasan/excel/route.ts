// app/api/rencana-aksi/keselarasan/excel/route.ts — unduhan Excel halaman Keselarasan (22.3).
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { guard } from '../../_guard';
import { rencanaAksiRateLimit } from '@/lib/data/rencana-aksi-schemas';
import { hasAppAccess } from '@/lib/security/guard';
import { isIkiRole } from '@/lib/data/iki-schemas';
import { isPkRole } from '@/lib/data/pk-schemas';
import { isKinerjaRole } from '@/lib/data/kinerja-schemas';
import { muatKeselarasan } from '@/lib/data/keselarasan-server';
import { loadExcelJs } from '@/lib/shared/excel-export';

export const dynamic = 'force-dynamic';

const QuerySchema = z.object({ tahun: z.coerce.number().int().min(2020).max(2100) });

function isiLembar(wb: Awaited<ReturnType<typeof loadExcelJs>> extends { Workbook: new () => infer W } ? W : never, nama: string, kepala: string[], baris: (string | number | null)[][]) {
  const ws = wb.addWorksheet(nama);
  ws.addRow(kepala);
  for (const r of baris) ws.addRow(r);
  ws.getRow(1).font = { bold: true };
}

export async function GET(req: NextRequest) {
  const g = await guard();
  if (!g.ok) return g.res;
  const limited = await rencanaAksiRateLimit(g.session.userId, 'keselarasan-excel', 10);
  if (limited) return limited;
  const parsed = QuerySchema.safeParse({ tahun: new URL(req.url).searchParams.get('tahun') ?? '' });
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'Parameter tahun tidak valid' }, { status: 400 });
  }
  const s = g.session;
  try {
    const [iki, pk, eanggaran] = await Promise.all([
      hasAppAccess(s.userId, s.role, isIkiRole),
      hasAppAccess(s.userId, s.role, isPkRole),
      hasAppAccess(s.userId, s.role, isKinerjaRole),
    ]);
    const data = await muatKeselarasan(parsed.data.tahun, { iki, pk, eanggaran });
    const ExcelJS = await loadExcelJs();
    const wb = new ExcelJS.Workbook();
    isiLembar(wb, 'Ringkasan', ['Keterangan', 'Jumlah'], [
      ['Tahun', data.tahun],
      ['Indikator Renaksi', data.ringkasan.indikator],
      ['Dipakai di IKI', data.ringkasan.dipakaiIki],
      ['Ada di PK', data.ringkasan.diPk],
      ['Belum dipakai di IKI', data.ringkasan.belumIki],
      ['Belum ada di PK', data.ringkasan.belumPk],
      ['Angka berbeda', data.ringkasan.beda],
      ['Belum di E-Anggaran', data.ringkasan.belumEanggaran],
      ['Belum tertaut ke E-Anggaran', data.ringkasan.belumTertautEanggaran],
      ...data.catatan.map(c => ['Catatan', c]),
    ]);
    isiLembar(wb, 'IKI', ['Tingkat', 'Entitas', 'Indikator', 'Target', 'DRAFT', 'FINAL', 'Dokumen DRAFT', 'Dokumen FINAL', 'Beda'],
      data.baris.map(b => [b.level, b.entitas, b.indikator, b.target, b.iki.dipakaiDraft, b.iki.dipakaiFinal, b.iki.dokumenDraft, b.iki.dokumenFinal, b.iki.beda ? 'Ya' : 'Tidak']));
    isiLembar(wb, 'PK', ['Tingkat', 'Entitas', 'Indikator', 'Target', 'Master', 'Lampiran DRAFT', 'Lampiran FINAL', 'Beda'],
      data.baris.map(b => [b.level, b.entitas, b.indikator, b.target, b.pk.master, b.pk.lampiranDraft, b.pk.lampiranFinal, b.pk.beda ? 'Ya' : 'Tidak']));
    isiLembar(wb, 'E-Anggaran', ['Tingkat', 'Entitas', 'Indikator', 'Target', 'Pagu', 'Realisasi Keuangan', '% Realisasi', 'Tertaut'],
      data.baris.map(b => [b.level, b.entitas, b.indikator, b.target, b.eanggaran?.pagu ?? '', b.eanggaran?.realKeu ?? '', b.eanggaran?.persen ?? '', b.eanggaran?.tertaut ? 'Ya' : 'Tidak']));
    const buf = await wb.xlsx.writeBuffer();
    return new NextResponse(buf as ArrayBuffer, {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="keselarasan-${data.tahun}.xlsx"`,
      },
    });
  } catch (err) {
    console.error('[Keselarasan Excel Error]', err);
    return NextResponse.json({ ok: false, error: 'Terjadi kesalahan server.' }, { status: 500 });
  }
}
