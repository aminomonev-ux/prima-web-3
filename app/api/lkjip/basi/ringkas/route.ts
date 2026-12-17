// app/api/lkjip/basi/ringkas/route.ts — angka lencana menu LKJIP (butir 23), cache memori 15 menit.
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { guard } from '../../_guard';
import { hitungBasi } from '@/lib/lkjip/basi-server';
import { bacaCacheBasi, simpanCacheBasi } from '@/lib/lkjip/basi-cache';

export const dynamic = 'force-dynamic';

const QuerySchema = z.object({ tahun: z.coerce.number().int().min(2020).max(2100) });

export async function GET(req: NextRequest) {
  const g = await guard();
  if (!g.ok) return g.res;
  const parsed = QuerySchema.safeParse({ tahun: req.nextUrl.searchParams.get('tahun') ?? '' });
  if (!parsed.success) return NextResponse.json({ ok: false, jumlah: null });
  const userId = g.session.userId;
  const tahun = parsed.data.tahun;
  const tersimpan = bacaCacheBasi(userId, tahun);
  if (tersimpan !== null) {
    return NextResponse.json({ ok: true, jumlah: tersimpan, tersimpan: true });
  }
  try {
    const cookie = req.headers.get('cookie') ?? '';
    const hasil = await hitungBasi({ tahun, status: 'semua', origin: req.nextUrl.origin, cookie });
    simpanCacheBasi(userId, tahun, hasil.jumlahDokumen);
    return NextResponse.json({ ok: true, jumlah: hasil.jumlahDokumen });
  } catch (err) {
    console.error('[LKJIP Basi Ringkas Error]', err);
    return NextResponse.json({ ok: false, jumlah: null });
  }
}
