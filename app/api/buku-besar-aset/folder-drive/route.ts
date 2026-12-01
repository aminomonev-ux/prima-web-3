import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { folderCatatan, bolehBukaFolder } from '@/lib/data/arsip-folder';
import { kunciFolderBba } from '@/lib/data/arsip-folder-bba';
import { guard, tolakKecualiLihat } from '../_guard';
import type { MenuBba } from '@/lib/bba/peran';

// GET ?jenis=surat|rencana|aset&id= — tautan folder Drive catatan (CONCEPT-bba-penawaran-master §5.1). Baca saja: bagian
// pemilik catatannya tidak ditutup; tautan HANYA bagi akun yang punya akses Google ke folder arsip (selain itu `url: null` + alasan).
export const runtime = 'nodejs';
const Q = z.object({ jenis: z.enum(['surat', 'rencana', 'aset']), id: z.coerce.number().int().positive() });
const BAGIAN: Record<z.infer<typeof Q>['jenis'], MenuBba> = { surat: 'penawaran', rencana: 'rencana', aset: 'aset' };

export async function GET(req: NextRequest) {
  const g = await guard();
  if (!g.ok) return g.res;
  const sp = new URL(req.url).searchParams;
  const p = Q.safeParse({ jenis: sp.get('jenis'), id: sp.get('id') });
  if (!p.success) return NextResponse.json({ ok: false, message: 'Parameter tidak valid' }, { status: 400 });
  const ditutup = await tolakKecualiLihat(g.session, BAGIAN[p.data.jenis]); if (ditutup) return ditutup;
  if (!(await bolehBukaFolder(g.session.userId))) return NextResponse.json({ ok: true, url: null, alasan: 'akses' });
  const id = await folderCatatan(kunciFolderBba[p.data.jenis](p.data.id));
  return NextResponse.json({ ok: true, url: id ? `https://drive.google.com/drive/folders/${encodeURIComponent(id)}` : null, alasan: id ? null : 'belum' });
}
