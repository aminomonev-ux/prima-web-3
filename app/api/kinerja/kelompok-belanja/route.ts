import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/security/auth';
import {
  getKelompokBelanjaRows, createKelompokBelanjaRow, KinerjaKelompokBelanjaDuplikatError,
} from '@/lib/data/kinerja';
import { writeAuditLog } from '@/lib/security/auditlog';
import { isKinerjaRole, kinerjaRateLimit, KelompokBelanjaCreateBodySchema } from '@/lib/data/kinerja-schemas';
import { hasAppAccess } from '@/lib/security/guard';
import { kinerjaMati, tolakKecualiEdit } from '../_guard';

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ ok: false, message: 'Unauthorized' }, { status: 401 });
  const mati = await kinerjaMati(session.role); if (mati) return mati;
  if (!(await hasAppAccess(session.userId, session.role, isKinerjaRole))) return NextResponse.json({ ok: false, message: 'Akses ditolak' }, { status: 403 });
  const rows = await getKelompokBelanjaRows();
  return NextResponse.json({ ok: true, rows });
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ ok: false, message: 'Unauthorized' }, { status: 401 });
  const mati = await kinerjaMati(session.role); if (mati) return mati;
  if (!(await hasAppAccess(session.userId, session.role, isKinerjaRole))) return NextResponse.json({ ok: false, message: 'Akses ditolak' }, { status: 403 });
  const tolakMenu = await tolakKecualiEdit(session, 'master'); if (tolakMenu) return tolakMenu;
  const limited = await kinerjaRateLimit(session.userId, 'save-kelompok-belanja', 30); if (limited) return limited;

  const raw = await req.json().catch(() => null);
  const parsed = KelompokBelanjaCreateBodySchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ ok: false, message: 'Data tidak valid: ' + parsed.error.issues[0].message }, { status: 400 });
  const { jenis, nama } = parsed.data;

  let id: number;
  try {
    id = await createKelompokBelanjaRow(jenis, nama);
  } catch (e) {
    if (e instanceof KinerjaKelompokBelanjaDuplikatError) return NextResponse.json({ ok: false, message: e.message }, { status: 409 });
    throw e;
  }

  await writeAuditLog({
    req, eventType: 'KINERJA_SAVE_MASTER', userId: session.userId, username: session.username,
    detail: `Tambah kelompok belanja ${jenis}: "${nama}"`,
  });
  return NextResponse.json({ ok: true, id });
}
