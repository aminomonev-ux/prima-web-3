// app/api/iki/route.ts — list / create / delete dokumen IKI
import { NextRequest, NextResponse } from 'next/server';
import { safeInt } from '@/lib/data/db';
import { writeAuditLog } from '@/lib/security/auditlog';
import { CreateDokumenSchema, TahunSchema, BulkDeleteSchema, ikiRateLimit } from '@/lib/data/iki-schemas';
import { listDokumen, createDokumen, deleteDokumen, bulkDeleteDokumen, IkiFinalError, IkiNotFoundError, IkiTemplatTidakAdaError } from '@/lib/data/iki';
import { guard, tolakKecualiEdit } from './_guard';
import { bolehBatalkanFinal } from '@/lib/constants';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const g = await guard();
  if (!g.ok) return g.res;
  const limited = await ikiRateLimit(g.session.userId, 'list', 60);
  if (limited) return limited;

  const tahunRaw = new URL(req.url).searchParams.get('tahun');
  let tahun: string | undefined;
  if (tahunRaw) {
    const parsed = TahunSchema.safeParse(tahunRaw);
    if (!parsed.success) return NextResponse.json({ ok: false, message: 'Tahun tidak valid' }, { status: 400 });
    tahun = parsed.data;
  }
  try {
    const rows = await listDokumen(tahun);
    return NextResponse.json({ ok: true, data: rows });
  } catch (err) {
    console.error('[IKI GET Error]', err);
    return NextResponse.json({ ok: false, message: 'Terjadi kesalahan server.' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const g = await guard();
  if (!g.ok) return g.res;
  const tolakMenu = await tolakKecualiEdit(g.session, 'dokumen');
  if (tolakMenu) return tolakMenu;
  const limited = await ikiRateLimit(g.session.userId, 'create', 20);
  if (limited) return limited;

  const raw = await req.json().catch(() => null);
  const parsed = CreateDokumenSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, message: 'Data tidak valid: ' + parsed.error.issues[0].message }, { status: 400 });
  }
  try {
    const id = await createDokumen(parsed.data, g.session.userId);
    await writeAuditLog({
      req, eventType: 'IKI_CREATE', userId: g.session.userId, username: g.session.username,
      detail: `Buat dokumen IKI id=${id} ${parsed.data.jabatan} (${parsed.data.nama}) tahun ${parsed.data.tahun} varian ${parsed.data.varian}`
        + (parsed.data.varian === 'CUSTOM' && parsed.data.templat_id ? ` dari templat id=${parsed.data.templat_id}`
          : parsed.data.varian === 'CUSTOM' && parsed.data.bentuk_awal ? ` bentuk seperti ${parsed.data.bentuk_awal}` : ''),
    });
    return NextResponse.json({ ok: true, id });
  } catch (err) {
    if (err instanceof IkiTemplatTidakAdaError) return NextResponse.json({ ok: false, message: err.message }, { status: 404 });
    const isDup = err instanceof Error && err.message.includes('sudah ada');
    if (!isDup) console.error('[IKI POST Error]', err);
    // Jangan bocorkan err.message mentah (bisa berisi pesan MySQL) ke klien
    return NextResponse.json(
      { ok: false, message: isDup ? (err as Error).message : 'Terjadi kesalahan server.' },
      { status: isDup ? 409 : 500 },
    );
  }
}

export async function DELETE(req: NextRequest) {
  const g = await guard();
  if (!g.ok) return g.res;
  const tolakMenu = await tolakKecualiEdit(g.session, 'dokumen');
  if (tolakMenu) return tolakMenu;
  const limited = await ikiRateLimit(g.session.userId, 'delete', 20);
  if (limited) return limited;

  const idParam = new URL(req.url).searchParams.get('id');

  // Bulk delete: tanpa ?id= → baca body { ids: [...] }. FINAL hanya boleh dihapus Admin (PERAN_PEMBATAL_FINAL).
  if (!idParam) {
    const raw = await req.json().catch(() => null);
    const parsed = BulkDeleteSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ ok: false, message: 'Data tidak valid: ' + parsed.error.issues[0].message }, { status: 400 });
    }
    const allowFinal = bolehBatalkanFinal(g.session.role);
    try {
      const { deleted, skippedFinal } = await bulkDeleteDokumen(parsed.data.ids, allowFinal);
      await writeAuditLog({
        req, eventType: 'IKI_DELETE', userId: g.session.userId, username: g.session.username,
        detail: `Hapus massal ${deleted} dokumen IKI id=[${parsed.data.ids.join(',')}]${skippedFinal ? ` (${skippedFinal} FINAL dilewati, bukan Admin)` : ''}`,
      });
      return NextResponse.json({ ok: true, deleted, skippedFinal });
    } catch (err) {
      console.error('[IKI BULK DELETE Error]', err);
      return NextResponse.json({ ok: false, message: 'Terjadi kesalahan server.' }, { status: 500 });
    }
  }

  const id = safeInt(idParam, 0);
  if (id <= 0) return NextResponse.json({ ok: false, message: 'ID tidak valid' }, { status: 400 });
  try {
    await deleteDokumen(id);
    await writeAuditLog({
      req, eventType: 'IKI_DELETE', userId: g.session.userId, username: g.session.username,
      detail: `Hapus dokumen IKI id=${id}`,
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof IkiFinalError) return NextResponse.json({ ok: false, message: err.message }, { status: 409 });
    if (err instanceof IkiNotFoundError) return NextResponse.json({ ok: false, message: err.message }, { status: 404 });
    console.error('[IKI DELETE Error]', err);
    return NextResponse.json({ ok: false, message: 'Terjadi kesalahan server.' }, { status: 500 });
  }
}
