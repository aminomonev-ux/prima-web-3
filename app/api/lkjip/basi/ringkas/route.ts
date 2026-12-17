// app/api/lkjip/basi/ringkas/route.ts — angka lencana menu LKJIP (butir 23), cache memori 15 menit.
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { guard } from '../../_guard';
import { hitungBasi } from '@/lib/lkjip/basi-server';
import { SELANG_PERIKSA_ULANG_MS } from '@/lib/lkjip/kesegaran';

export const dynamic = 'force-dynamic';

const QuerySchema = z.object({ tahun: z.coerce.number().int().min(2020).max(2100) });
const cache = new Map<string, { pada: number; jumlah: number }>();

export async function GET(req: NextRequest) {
  const g = await guard();
  if (!g.ok) return g.res;
  const parsed = QuerySchema.safeParse({ tahun: req.nextUrl.searchParams.get('tahun') ?? '' });
  if (!parsed.success) return NextResponse.json({ ok: false, jumlah: null });
  const key = `${g.session.userId}:${parsed.data.tahun}`;
  const kini = Date.now();
  const ada = cache.get(key);
  if (ada && kini - ada.pada < SELANG_PERIKSA_ULANG_MS) {
    return NextResponse.json({ ok: true, jumlah: ada.jumlah, tersimpan: true });
  }
  try {
    const cookie = req.headers.get('cookie') ?? '';
    const hasil = await hitungBasi({ tahun: parsed.data.tahun, status: 'semua', origin: req.nextUrl.origin, cookie });
    cache.set(key, { pada: kini, jumlah: hasil.jumlahDokumen });
    return NextResponse.json({ ok: true, jumlah: hasil.jumlahDokumen });
  } catch (err) {
    console.error('[LKJIP Basi Ringkas Error]', err);
    return NextResponse.json({ ok: false, jumlah: null });
  }
}
