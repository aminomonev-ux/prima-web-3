import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { writeAuditLog } from '@/lib/security/auditlog';
import { TahunSchema, rencanaAksiRateLimit } from '@/lib/data/rencana-aksi-schemas';
import {
  daftarTautanInduk, simpanTautanInduk, RaIndukIndikatorError,
} from '@/lib/data/rencana-aksi';
import { guard, tolakKecualiEdit, tolakKecualiLihat } from '../_guard';

export const dynamic = 'force-dynamic';

const BodySchema = z.object({
  tahun: TahunSchema,
  items: z.array(z.object({
    id: z.number().int().positive(),
    induk_indikator_id: z.number().int().positive().nullable(),
  })).min(1).max(1000),
});

// GET /api/rencana-aksi/tautan-induk?tahun=2026 — baris semua level untuk layar Tautan Induk.
export async function GET(req: NextRequest) {
  const g = await guard();
  if (!g.ok) return g.res;
  const tolakLihat = await tolakKecualiLihat(g.session, 'data-entry');
  if (tolakLihat) return tolakLihat;
  const parsed = TahunSchema.safeParse(new URL(req.url).searchParams.get('tahun'));
  if (!parsed.success) return NextResponse.json({ ok: false, error: 'Tahun tidak valid' }, { status: 400 });
  try {
    const rows = await daftarTautanInduk(parsed.data);
    return NextResponse.json({ ok: true, tahun: parsed.data, rows });
  } catch (e) {
    console.error('[RA TAUTAN INDUK GET]', e);
    return NextResponse.json({ ok: false, error: 'Server error' }, { status: 500 });
  }
}

// POST /api/rencana-aksi/tautan-induk — simpan borongan per tahun.
export async function POST(req: NextRequest) {
  const g = await guard();
  if (!g.ok) return g.res;
  const tolakMenu = await tolakKecualiEdit(g.session, 'data-entry');
  if (tolakMenu) return tolakMenu;
  const limited = await rencanaAksiRateLimit(g.session.userId, 'tautan-induk', 10);
  if (limited) return limited;

  const raw = await req.json().catch(() => null);
  const parsed = BodySchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'Data tidak valid: ' + parsed.error.issues[0].message }, { status: 400 });
  }
  const { tahun, items } = parsed.data;
  try {
    const hasil = await simpanTautanInduk(tahun, items, g.session.userId);
    if (hasil.diubah > 0) {
      await writeAuditLog({
        req, eventType: 'RA_TAUTAN_INDUK',
        userId: g.session.userId, username: g.session.username,
        detail: `Tautan induk indikator Rencana Aksi ${tahun}: ${hasil.diubah} baris diubah, ${hasil.dilewati} tidak berubah`,
      });
    }
    return NextResponse.json({ ok: true, ...hasil });
  } catch (e) {
    if (e instanceof RaIndukIndikatorError) {
      return NextResponse.json({ ok: false, error: e.message, code: 'INDUK_INDIKATOR_TIDAK_SAH' }, { status: 400 });
    }
    console.error('[RA TAUTAN INDUK POST]', e);
    return NextResponse.json({ ok: false, error: 'Server error' }, { status: 500 });
  }
}
