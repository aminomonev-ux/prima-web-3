// app/api/iki/capaian-renaksi/route.ts — realisasi keuangan E-Anggaran per renaksi_id (butir 11).
import { NextRequest, NextResponse } from 'next/server';
import { TahunSchema, ikiRateLimit } from '@/lib/data/iki-schemas';
import { rekapIndikatorServer } from '@/lib/data/kinerja-rekap-server';
import { petakanCapaianRenaksi } from '@/lib/iki/capaian';
import { guard } from '../_guard';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const g = await guard();
  if (!g.ok) return g.res;
  const limited = await ikiRateLimit(g.session.userId, 'capaian', 60);
  if (limited) return limited;
  const sp = new URL(req.url).searchParams;
  const parsed = TahunSchema.safeParse(sp.get('tahun') ?? '');
  if (!parsed.success) {
    return NextResponse.json({ ok: false, message: 'Parameter tahun tidak valid' }, { status: 400 });
  }
  const ids = (sp.get('ids') ?? '').split(',').map(x => Number(x.trim())).filter(n => Number.isInteger(n) && n > 0).slice(0, 500);
  if (!ids.length) return NextResponse.json({ ok: true, rows: [] });
  try {
    const { hasil } = await rekapIndikatorServer(Number(parsed.data), 'berlaku');
    const peta = petakanCapaianRenaksi(
      hasil.baris.map(b => ({ id: Number(b.id), pagu: b.pagu, realKeu: b.realKeu })),
      ids,
    );
    return NextResponse.json({
      ok: true,
      rows: [...peta.entries()].map(([id, c]) => ({ id, ...c })),
    });
  } catch (err) {
    console.error('[IKI Capaian GET Error]', err);
    return NextResponse.json({ ok: true, rows: [] });
  }
}
