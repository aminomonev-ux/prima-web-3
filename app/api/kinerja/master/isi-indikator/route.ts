// POST /api/kinerja/master/isi-indikator — isi penanda Indikator Renaksi untuk entri Master
// Uraian SSK yang jalurnya (program/kegiatan/sub kegiatan) punya TEPAT SATU indikator Renaksi.
// `dry` = pratinjau untuk dialog; `timpa` = ikut menimpa penanda lama yang berbeda;
// `pasangan` = terapkan pasangan eksplisit hasil impor Excel.

import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/security/auth';
import { sql, withTransaction } from '@/lib/data/db';
import {
  calonDefaultIndikatorRenaksi, isiDefaultIndikatorRenaksi, isiPasanganIndikator,
  IndikatorRenaksiTidakSahError,
} from '@/lib/data/kinerja-indikator';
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
  const { tahun, dry, timpa, pasangan } = parsed.data;

  const limited = await kinerjaRateLimit(session.userId, 'isi-indikator-master', 10);
  if (limited) return limited;

  if (pasangan?.length) {
    if (dry) return NextResponse.json({ ok: true, jumlah: pasangan.length, contoh: [] });
    try {
      const jumlah = await withTransaction(async ({ tx }) => isiPasanganIndikator(tx, tahun, pasangan));
      if (jumlah > 0) {
        await writeAuditLog({
          req, eventType: 'KINERJA_SAVE_MASTER', userId: session.userId, username: session.username,
          detail: `Impor penanda Indikator Renaksi tahun ${tahun}: ${jumlah} entri Uraian SSK`,
        });
      }
      return NextResponse.json({ ok: true, jumlah, contoh: [] });
    } catch (e) {
      if (e instanceof IndikatorRenaksiTidakSahError) return NextResponse.json({ ok: false, message: e.message }, { status: 400 });
      throw e;
    }
  }

  if (dry) {
    const semua = await calonDefaultIndikatorRenaksi(tahun, sql, true);
    const kosong = semua.filter(c => c.lama == null);
    return NextResponse.json({
      ok: true, jumlah: semua.length, jumlahKosong: kosong.length, jumlahTimpa: semua.length - kosong.length,
      contoh: semua.slice(0, 20).map(c => ({ nama: c.nama, indikator: c.indikator, timpa: c.lama != null })),
    });
  }

  const jumlah = await withTransaction(async ({ tx }) => isiDefaultIndikatorRenaksi(tx, tahun, timpa));
  if (jumlah > 0) {
    await writeAuditLog({
      req, eventType: 'KINERJA_SAVE_MASTER', userId: session.userId, username: session.username,
      detail: `Isi penanda Indikator Renaksi tahun ${tahun}${timpa ? ' (timpa penanda lama)' : ''}: ${jumlah} entri Uraian SSK`,
    });
  }
  return NextResponse.json({ ok: true, jumlah, contoh: [] });
}
