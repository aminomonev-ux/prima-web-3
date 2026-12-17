// app/api/rencana-aksi/keselarasan/route.ts — data halaman Keselarasan Renaksi · IKI · PK (17/22).
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { guard } from '../_guard';
import { rencanaAksiRateLimit } from '@/lib/data/rencana-aksi-schemas';
import { hasAppAccess } from '@/lib/security/guard';
import { isIkiRole } from '@/lib/data/iki-schemas';
import { isPkRole } from '@/lib/data/pk-schemas';
import { isKinerjaRole } from '@/lib/data/kinerja-schemas';
import { muatKeselarasan } from '@/lib/data/keselarasan-server';

export const dynamic = 'force-dynamic';

const QuerySchema = z.object({ tahun: z.coerce.number().int().min(2020).max(2100) });

export async function GET(req: NextRequest) {
  const g = await guard();
  if (!g.ok) return g.res;
  const limited = await rencanaAksiRateLimit(g.session.userId, 'keselarasan', 30);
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
    return NextResponse.json({ ok: true, ...data });
  } catch (err) {
    console.error('[Keselarasan GET Error]', err);
    return NextResponse.json({ ok: false, error: 'Terjadi kesalahan server.' }, { status: 500 });
  }
}
