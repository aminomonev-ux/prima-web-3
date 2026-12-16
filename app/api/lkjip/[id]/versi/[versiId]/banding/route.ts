import { NextRequest, NextResponse } from 'next/server';
import { safeInt } from '@/lib/data/db';
import { bandingkanVersiDokumen } from '@/lib/lkjip/versi';
import { guard } from '../../../../_guard';

export const dynamic = 'force-dynamic';

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string; versiId: string }> }) {
  const g = await guard();
  if (!g.ok) return g.res;
  const p = await params;
  const dokumenId = safeInt(p.id, 0);
  const versiId = safeInt(p.versiId, 0);
  if (dokumenId <= 0 || versiId <= 0) return NextResponse.json({ ok: false, msg: 'ID tidak valid' }, { status: 400 });
  const banding = await bandingkanVersiDokumen(versiId, dokumenId);
  if (!banding) return NextResponse.json({ ok: false, msg: 'Versi tidak ditemukan.' }, { status: 404 });
  return NextResponse.json({ ok: true, banding });
}
