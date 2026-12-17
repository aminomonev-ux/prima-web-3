// app/api/iki/cakupan-renaksi/route.ts — cakupan indikator Renaksi di IKI (butir 10).
import { NextRequest, NextResponse } from 'next/server';
import { TahunSchema, ikiRateLimit } from '@/lib/data/iki-schemas';
import { bacaRenaksiUntukIki } from '@/lib/data/iki-renaksi';
import { cakupanRenaksiIki } from '@/lib/iki/cakupan';
import { sql } from '@/lib/data/db';
import { guard } from '../_guard';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const g = await guard();
  if (!g.ok) return g.res;
  const limited = await ikiRateLimit(g.session.userId, 'cakupan', 30);
  if (limited) return limited;
  const parsed = TahunSchema.safeParse(new URL(req.url).searchParams.get('tahun') ?? '');
  if (!parsed.success) {
    return NextResponse.json({ ok: false, message: 'Parameter tahun tidak valid' }, { status: 400 });
  }
  const tahun = parsed.data;
  try {
    const ra = await bacaRenaksiUntukIki(tahun);
    const rhk = await sql`
      SELECT r.renaksi_id, r.dokumen_id, d.status
      FROM iki_rhk r JOIN iki_dokumen d ON d.id = r.dokumen_id
      WHERE d.tahun = ${String(tahun)} AND d.varian <> 'CUSTOM'
        AND r.renaksi_id IS NOT NULL AND d.status IN ('DRAFT', 'FINAL')
    ` as { renaksi_id: number | null; dokumen_id: number; status: string }[];
    const hasil = cakupanRenaksiIki(
      ra.map(r => ({ renaksi_id: r.renaksi_id, level: r.level, entitas: r.nama || r.parent || '', indikator: r.indikator, target_tahunan: r.target_tahunan })),
      rhk.map(r => ({ renaksi_id: r.renaksi_id == null ? null : Number(r.renaksi_id), dokumen_id: Number(r.dokumen_id), status: r.status })),
    );
    return NextResponse.json({ ok: true, tahun, ...hasil });
  } catch (err) {
    console.error('[IKI Cakupan GET Error]', err);
    return NextResponse.json({ ok: false, message: 'Terjadi kesalahan server.' }, { status: 500 });
  }
}
