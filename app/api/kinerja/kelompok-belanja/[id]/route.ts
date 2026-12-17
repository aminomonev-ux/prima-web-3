import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/security/auth';
import { safeInt } from '@/lib/data/db';
import {
  updateKelompokBelanjaRow, deleteKelompokBelanjaRow,
  KinerjaKelompokBelanjaTidakAdaError, KinerjaKelompokBelanjaDuplikatError, KinerjaKelompokBelanjaDipakaiError,
} from '@/lib/data/kinerja';
import { writeAuditLog } from '@/lib/security/auditlog';
import { isKinerjaRole, kinerjaRateLimit, KelompokBelanjaUpdateBodySchema, bolehHapusMaster } from '@/lib/data/kinerja-schemas';
import { hasAppAccess } from '@/lib/security/guard';
import { kinerjaMati, tolakKecualiEdit } from '../../_guard';

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ ok: false, message: 'Unauthorized' }, { status: 401 });
  const mati = await kinerjaMati(session.role); if (mati) return mati;
  if (!(await hasAppAccess(session.userId, session.role, isKinerjaRole))) return NextResponse.json({ ok: false, message: 'Akses ditolak' }, { status: 403 });
  const tolakMenu = await tolakKecualiEdit(session, 'master'); if (tolakMenu) return tolakMenu;
  const limited = await kinerjaRateLimit(session.userId, 'update-kelompok-belanja', 30); if (limited) return limited;

  const { id: idRaw } = await params;
  const id = safeInt(idRaw, 0);
  if (id <= 0) return NextResponse.json({ ok: false, message: 'ID kelompok belanja tidak valid' }, { status: 400 });
  const raw = await req.json().catch(() => null);
  const parsed = KelompokBelanjaUpdateBodySchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ ok: false, message: 'Data tidak valid: ' + parsed.error.issues[0].message }, { status: 400 });

  let hasil: { nama_lama: string; jenis: string };
  try {
    hasil = await updateKelompokBelanjaRow(id, parsed.data.nama);
  } catch (e) {
    if (e instanceof KinerjaKelompokBelanjaTidakAdaError) return NextResponse.json({ ok: false, message: e.message }, { status: 404 });
    if (e instanceof KinerjaKelompokBelanjaDuplikatError) return NextResponse.json({ ok: false, message: e.message }, { status: 409 });
    throw e;
  }

  await writeAuditLog({
    req, eventType: 'KINERJA_SAVE_MASTER', userId: session.userId, username: session.username,
    detail: `Ubah kelompok belanja ${hasil.jenis} id=${id}: "${hasil.nama_lama}" -> "${parsed.data.nama}"`,
  });
  return NextResponse.json({ ok: true, ...hasil, nama: parsed.data.nama });
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ ok: false, message: 'Unauthorized' }, { status: 401 });
  const mati = await kinerjaMati(session.role); if (mati) return mati;
  if (!bolehHapusMaster(session.role)) {
    return NextResponse.json({ ok: false, message: 'Hanya SUPER_ADMIN/ADMIN yang dapat menghapus master' }, { status: 403 });
  }
  const tolakMenu = await tolakKecualiEdit(session, 'master'); if (tolakMenu) return tolakMenu;
  const limited = await kinerjaRateLimit(session.userId, 'delete-kelompok-belanja', 10); if (limited) return limited;

  const { id: idRaw } = await params;
  const id = safeInt(idRaw, 0);
  if (id <= 0) return NextResponse.json({ ok: false, message: 'ID kelompok belanja tidak valid' }, { status: 400 });

  let dihapus: { nama: string; jenis: string };
  try {
    dihapus = await deleteKelompokBelanjaRow(id);
  } catch (e) {
    if (e instanceof KinerjaKelompokBelanjaTidakAdaError) return NextResponse.json({ ok: false, message: e.message }, { status: 404 });
    if (e instanceof KinerjaKelompokBelanjaDipakaiError) return NextResponse.json({ ok: false, message: e.message }, { status: 400 });
    throw e;
  }

  await writeAuditLog({
    req, eventType: 'KINERJA_DELETE_MASTER', userId: session.userId, username: session.username,
    detail: `Hapus kelompok belanja ${dihapus.jenis} id=${id}: "${dihapus.nama}"`,
  });
  return NextResponse.json({ ok: true });
}
