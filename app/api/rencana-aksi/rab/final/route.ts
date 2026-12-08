// app/api/rencana-aksi/rab/final/route.ts — Finalisasi dokumen RAB (docs/konsep/renaksi/CONCEPT-renaksi-rab.md §18).
//   POST    DRAFT → FINAL   (izin Ubah menu Finalisasi RAB)
//   DELETE  FINAL → DRAFT   (lantai SA/ADMIN + izin yang sama + alasan)
import { NextRequest, NextResponse } from 'next/server';
import { writeAuditLog } from '@/lib/security/auditlog';
import { bolehBatalkanFinal } from '@/lib/constants';
import { rencanaAksiRateLimit } from '@/lib/data/rencana-aksi-schemas';
import { BukaRabSchema, FinalRabSchema } from '@/lib/data/renaksi-rab-schemas';
import { RabError, bukaRab, finalkanRab } from '@/lib/data/renaksi-rab';
import { guard, tolakKecualiEdit } from '../../_guard';

export const dynamic = 'force-dynamic';

const rupiah = (n: number) => `Rp ${n.toLocaleString('id-ID')}`;

function jawabGalat(e: unknown, label: string): NextResponse {
  if (e instanceof RabError) {
    return NextResponse.json({ ok: false, error: e.message, code: e.kode, ...e.data }, { status: e.status });
  }
  console.error(label, e);
  return NextResponse.json({ ok: false, error: 'Server error' }, { status: 500 });
}

export async function POST(req: NextRequest) {
  const g = await guard();
  if (!g.ok) return g.res;
  const tolakMenu = await tolakKecualiEdit(g.session, 'rab-final'); if (tolakMenu) return tolakMenu;
  const limited = await rencanaAksiRateLimit(g.session.userId, 'rab-final', 20);
  if (limited) return limited;

  const parsed = FinalRabSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false, error: 'Data tidak valid' }, { status: 400 });
  try {
    const h = await finalkanRab(parsed.data.tahun, parsed.data.id, parsed.data.expected_version, g.session.userId);
    await writeAuditLog({
      req, eventType: 'RA_RAB_FINAL', userId: g.session.userId, username: g.session.username,
      detail: `Finalkan dokumen RAB ${parsed.data.tahun} #${parsed.data.id}: ${h.label}, total ${rupiah(h.total)}`,
    });
    return NextResponse.json({ ok: true, version: h.version });
  } catch (e) {
    return jawabGalat(e, '[RA RAB FINAL POST]');
  }
}

export async function DELETE(req: NextRequest) {
  const g = await guard();
  if (!g.ok) return g.res;
  // Membuka dokumen final = membatalkan pengesahan; lantainya sama dengan modul lain (PERAN_PEMBATAL_FINAL).
  if (!bolehBatalkanFinal(g.session.role)) {
    return NextResponse.json({ ok: false, code: 'KHUSUS_ADMIN', error: 'Membuka kembali dokumen RAB yang sudah final hanya bisa dilakukan Admin.' }, { status: 403 });
  }
  const tolakMenu = await tolakKecualiEdit(g.session, 'rab-final'); if (tolakMenu) return tolakMenu;
  const limited = await rencanaAksiRateLimit(g.session.userId, 'rab-buka', 10);
  if (limited) return limited;

  const parsed = BukaRabSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'Data tidak valid: ' + parsed.error.issues[0].message }, { status: 400 });
  }
  try {
    const h = await bukaRab(parsed.data.tahun, parsed.data.id, parsed.data.expected_version);
    await writeAuditLog({
      req, eventType: 'RA_RAB_BUKA', userId: g.session.userId, username: g.session.username,
      detail: `Buka kembali dokumen RAB final ${parsed.data.tahun} #${parsed.data.id}: ${h.label} — alasan: ${parsed.data.alasan}`,
    });
    return NextResponse.json({ ok: true, version: h.version });
  } catch (e) {
    return jawabGalat(e, '[RA RAB FINAL DELETE]');
  }
}
