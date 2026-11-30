import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/security/auth';
import { folderCatatan, bolehBukaFolder } from '@/lib/data/arsip-folder';
import { usulanMati } from '../../_guard';

// GET — tautan folder Drive lampiran satu usulan (CONCEPT-bba-penawaran-master §5.1, Tahap H). Baca saja. Tautan HANYA bagi akun
// yang punya akses Google ke folder arsip: Google sendiri yang membatasi isinya, jadi lingkup sub-bidang unduhan PRIMA tidak dilangkahi.
export const runtime = 'nodejs';

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ ok: false, message: 'Unauthorized' }, { status: 401 });
  const mati = await usulanMati(session.role); if (mati) return mati;
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) return NextResponse.json({ ok: false, message: 'Id tidak valid' }, { status: 400 });
  if (!(await bolehBukaFolder(session.userId))) return NextResponse.json({ ok: true, url: null, alasan: 'akses' });
  const f = await folderCatatan(`usulan:${id}`);
  return NextResponse.json({ ok: true, url: f ? `https://drive.google.com/drive/folders/${encodeURIComponent(f)}` : null, alasan: f ? null : 'belum' });
}
