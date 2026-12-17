// app/api/iki/rekap/route.ts — rekap semua kartu RHK IKI setahun (butir 21).
// Satu panggilan untuk sumber LKJIP "IKI · Rekap per Unit"; pagar = akses baca IKI (guard).
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { TahunSchema, ikiRateLimit } from '@/lib/data/iki-schemas';
import { rekapIki } from '@/lib/data/iki';
import { guard } from '../_guard';

export const dynamic = 'force-dynamic';

const QuerySchema = z.object({
  tahun: TahunSchema,
  opd: z.string().trim().max(255).optional(),
  varian: z.enum(['STANDAR', 'DIREKTUR']).optional(),
  jenis: z.enum(['MURNI', 'PERUBAHAN']).optional(),
  status: z.enum(['FINAL', 'DRAFT']).optional(),
});

export async function GET(req: NextRequest) {
  const g = await guard();
  if (!g.ok) return g.res;
  const limited = await ikiRateLimit(g.session.userId, 'rekap', 30);
  if (limited) return limited;
  const sp = new URL(req.url).searchParams;
  const parsed = QuerySchema.safeParse({
    tahun: sp.get('tahun') ?? undefined,
    opd: sp.get('opd') || undefined,
    varian: sp.get('varian') || undefined,
    jenis: sp.get('jenis') || undefined,
    status: sp.get('status') || undefined,
  });
  if (!parsed.success) {
    return NextResponse.json({ ok: false, message: 'Parameter tidak valid: ' + parsed.error.issues[0].message }, { status: 400 });
  }
  try {
    const { rows, catatan } = await rekapIki(parsed.data);
    return NextResponse.json({ ok: true, rows, catatan });
  } catch (err) {
    console.error('[IKI Rekap GET Error]', err);
    return NextResponse.json({ ok: false, message: 'Terjadi kesalahan server.' }, { status: 500 });
  }
}
