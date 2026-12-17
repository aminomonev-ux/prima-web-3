// app/api/lkjip/basi/route.ts — daftar blok basi LKJIP (butir 4).
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { guard } from '../_guard';
import { hitungBasi } from '@/lib/lkjip/basi-server';

export const dynamic = 'force-dynamic';

const QuerySchema = z.object({
  tahun: z.coerce.number().int().min(2020).max(2100),
  status: z.enum(['semua', 'DRAFT', 'FINAL']).default('semua'),
});

export async function GET(req: NextRequest) {
  const g = await guard();
  if (!g.ok) return g.res;
  const sp = req.nextUrl.searchParams;
  const parsed = QuerySchema.safeParse({
    tahun: sp.get('tahun') ?? '',
    status: (sp.get('status') || 'semua') as 'semua' | 'DRAFT' | 'FINAL',
  });
  if (!parsed.success) return NextResponse.json({ ok: false, msg: 'Parameter tidak valid' }, { status: 400 });
  try {
    const cookie = req.headers.get('cookie') ?? '';
    const hasil = await hitungBasi({ ...parsed.data, origin: req.nextUrl.origin, cookie });
    return NextResponse.json({ ok: true, ...hasil });
  } catch (err) {
    console.error('[LKJIP Basi GET Error]', err);
    return NextResponse.json({ ok: false, msg: 'Terjadi kesalahan server.' }, { status: 500 });
  }
}
