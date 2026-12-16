import { NextRequest, NextResponse } from 'next/server';
import { writeAuditLog } from '@/lib/security/auditlog';
import { lkjipRateLimit, PresetCreateSchema, PresetDeleteSchema } from '@/lib/lkjip/schemas';
import {
  daftarPreset, simpanPreset, hapusPreset, PresetNamaKembarError, PresetTidakAdaError, PresetAksesError,
  type JenisPreset,
} from '@/lib/lkjip/preset';
import { guard, tolakKecualiEdit } from '../_guard';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const g = await guard();
  if (!g.ok) return g.res;
  const limited = await lkjipRateLimit(g.session.userId, 'preset-list', 120); if (limited) return limited;
  const { searchParams } = new URL(req.url);
  const jenis = searchParams.get('jenis') === 'filter' ? 'filter' : 'templat';
  const sumber = searchParams.get('sumber')?.slice(0, 40) || undefined;
  const rows = await daftarPreset(jenis as JenisPreset, g.session.userId, sumber);
  return NextResponse.json({ ok: true, rows });
}

export async function POST(req: NextRequest) {
  const g = await guard();
  if (!g.ok) return g.res;
  const tolakMenu = await tolakKecualiEdit(g.session, 'dokumen');
  if (tolakMenu) return tolakMenu;
  const limited = await lkjipRateLimit(g.session.userId, 'preset-save', 30); if (limited) return limited;
  const parsed = PresetCreateSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false, msg: 'Data tidak valid: ' + parsed.error.issues[0].message }, { status: 400 });
  const p = parsed.data;
  try {
    const preset = await simpanPreset(p.jenis, p.nama, p.sumber, p.data as Record<string, unknown>, g.session.userId);
    await writeAuditLog({
      req, eventType: 'LKJIP_UPDATE', userId: g.session.userId, username: g.session.username,
      detail: `LKJIP simpan preset ${p.jenis} id=${preset.id} "${p.nama.slice(0, 80)}" (${p.sumber})`,
    });
    return NextResponse.json({ ok: true, preset });
  } catch (e) {
    if (e instanceof PresetNamaKembarError) return NextResponse.json({ ok: false, msg: e.message }, { status: 409 });
    throw e;
  }
}

export async function DELETE(req: NextRequest) {
  const g = await guard();
  if (!g.ok) return g.res;
  const tolakMenu = await tolakKecualiEdit(g.session, 'dokumen');
  if (tolakMenu) return tolakMenu;
  const limited = await lkjipRateLimit(g.session.userId, 'preset-del', 30); if (limited) return limited;
  const { searchParams } = new URL(req.url);
  const parsed = PresetDeleteSchema.safeParse({ id: searchParams.get('id') ?? undefined });
  if (!parsed.success) return NextResponse.json({ ok: false, msg: 'ID tidak valid' }, { status: 400 });
  try {
    await hapusPreset(parsed.data.id, g.session.userId, g.session.role);
    await writeAuditLog({
      req, eventType: 'LKJIP_UPDATE', userId: g.session.userId, username: g.session.username,
      detail: `LKJIP hapus preset id=${parsed.data.id}`,
    });
    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof PresetTidakAdaError) return NextResponse.json({ ok: false, msg: e.message }, { status: 404 });
    if (e instanceof PresetAksesError) return NextResponse.json({ ok: false, msg: e.message }, { status: 403 });
    throw e;
  }
}
