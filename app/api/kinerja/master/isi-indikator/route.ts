// POST /api/kinerja/master/isi-indikator — isi penanda Indikator Renaksi untuk entri Master
// Uraian SSK yang belum bertanda, hanya bila jalurnya (program/kegiatan/sub kegiatan) punya
// TEPAT SATU indikator Renaksi. `dry` = pratinjau untuk dialog. Aturannya di lib/data/kinerja-indikator.ts.

import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/security/auth';
import { withTransaction } from '@/lib/data/db';
import { calonDefaultIndikatorRenaksi, isiDefaultIndikatorRenaksi } from '@/lib/data/kinerja-indikator';
import { writeAuditLog } from '@/lib/security/auditlog';
import { isKinerjaRole, kinerjaRateLimit, MasterTahunAksiBodySchema } from '@/lib/data/kinerja-schemas';
import { hasAppAccess } from '@/lib/security/guard';
import { kinerjaMati, tolakKecualiEdit } from '../../_guard';

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ ok: false, message: 'Unauthorized' }, { status: 401 });
  const mati = await kinerjaMati(session.role); if (mati) return mati;
  if (!(await hasAppAccess(session.userId, session.role, isKinerjaRole))) return NextResponse.json({ ok: false, message: 'Akses ditolak' }, { status: 403 });
  const tolakMenu = await tolakKecualiEdit(session, 'master'); if (tolakMenu) return tolakMenu;

  const raw = await req.json().catch(() => null);
  const parsed = MasterTahunAksiBodySchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ ok: false, message: 'Data tidak valid: ' + parsed.error.issues[0].message }, { status: 400 });
  const { tahun, dry } = parsed.data;

  const limited = await kinerjaRateLimit(session.userId, 'isi-indikator-master', 10);
  if (limited) return limited;

  if (dry) {
    const calon = await calonDefaultIndikatorRenaksi(tahun);
    return NextResponse.json({
      ok: true, jumlah: calon.length,
      contoh: calon.slice(0, 20).map(c => ({ nama: c.nama, indikator: c.indikator })),
    });
  }

  const jumlah = await withTransaction(async ({ tx }) => isiDefaultIndikatorRenaksi(tx, tahun));
  if (jumlah > 0) {
    await writeAuditLog({
      req,
      eventType: 'KINERJA_SAVE_MASTER',
      userId:    session.userId,
      username:  session.username,
      detail:    `Isi penanda Indikator Renaksi tahun ${tahun}: ${jumlah} entri Uraian SSK`,
    });
  }
  return NextResponse.json({ ok: true, jumlah, contoh: [] });
}
