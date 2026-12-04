
import { NextRequest, NextResponse } from 'next/server';
import { sql, sqlInt, safeInt, escapeLike } from '@/lib/data/db';
import { getSession } from '@/lib/security/auth';
import { isJenisAudit, isModulAudit, jenisMilikModul } from '@/lib/security/jenis-audit';
import { writeAuditLog } from '@/lib/security/auditlog';
import { checkRateLimit } from '@/lib/security/ratelimit';
import { BATAS_UNDUH_AUDIT, kalimatSaringan } from '@/lib/admin/audit-unduh';

const POLA_TANGGAL = /^\d{4}-\d{2}-\d{2}$/;

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session || session.role !== 'SUPER_ADMIN') {
    return NextResponse.json({ ok: false, message: 'Unauthorized' }, { status: 403 });
  }

  const sp         = req.nextUrl.searchParams;
  // J1 — `unduh=1`: semua baris yang cocok saringan (≤ BATAS_UNDUH_AUDIT), bukan halaman yang sedang tampil.
  const unduh      = sp.get('unduh') === '1';
  const page       = unduh ? 1 : Math.max(1, safeInt(sp.get('page'),  1));
  const limit      = unduh ? BATAS_UNDUH_AUDIT : Math.min(100, Math.max(1, safeInt(sp.get('limit'), 50)));
  const offset     = (page - 1) * limit;
  const eventType  = sp.get('event') ?? '';
  const modul      = sp.get('modul') ?? '';
  const username   = sp.get('username') ?? '';
  const cari       = (sp.get('q') ?? '').slice(0, 100);
  const dateFrom   = sp.get('from') ?? '';
  const dateTo     = sp.get('to') ?? '';

  if ((eventType && !isJenisAudit(eventType)) || (modul && !isModulAudit(modul))
    || (dateFrom && !POLA_TANGGAL.test(dateFrom)) || (dateTo && !POLA_TANGGAL.test(dateTo))) {
    return NextResponse.json({ ok: false, message: 'Saringan tidak dikenal.' }, { status: 400 });
  }

  const whereEvent    = eventType ? sql`AND event_type = ${eventType}`            : sql``;
  const whereModul    = modul && isModulAudit(modul) ? sql`AND event_type IN (${jenisMilikModul(modul)})` : sql``;
  const whereCari     = cari      ? sql`AND detail LIKE ${'%' + escapeLike(cari) + '%'}` : sql``;
  // O5: escapeLike supaya % atau _ di input tidak diperlakukan sebagai wildcard MySQL.
  const whereUsername = username  ? sql`AND username LIKE ${'%' + escapeLike(username) + '%'}` : sql``;
  const whereFrom     = dateFrom  ? sql`AND created_at >= ${dateFrom}`            : sql``;
  const whereTo       = dateTo    ? sql`AND created_at <  DATE_ADD(DATE(${dateTo}), INTERVAL 1 DAY)` : sql``;

  if (unduh) {
    const rl = await checkRateLimit(`audit-unduh:${session.userId}`, 10, 600);
    if (!rl.allowed) return NextResponse.json({ ok: false, message: `Terlalu sering. Coba lagi dalam ${rl.resetIn} detik.` }, { status: 429 });
  }

  const [{ count }] = await sql`
    SELECT COUNT(*) as count FROM audit_log
    WHERE 1=1 ${whereEvent} ${whereModul} ${whereCari} ${whereUsername} ${whereFrom} ${whereTo}
  ` as { count: number }[];

  const rows = await sql`
    SELECT id, user_id, username, event_type, ip_address, user_agent, detail, created_at
    FROM audit_log
    WHERE 1=1 ${whereEvent} ${whereModul} ${whereCari} ${whereUsername} ${whereFrom} ${whereTo}
    ORDER BY created_at DESC, id DESC
    LIMIT ${sqlInt(limit)} OFFSET ${sqlInt(offset)}
  `;

  if (unduh) {
    // Mengunduh jejak audit itu sendiri peristiwa akses data: tercatat, beserta saringan & jumlahnya.
    await writeAuditLog({
      req, eventType: 'AUDIT_LOG_UNDUH', userId: session.userId, username: session.username,
      detail: `Unduh Excel ${(rows as unknown[]).length}/${count} entri; saringan: ${kalimatSaringan({ event: eventType, modul, username, q: cari, from: dateFrom, to: dateTo })}`.slice(0, 2000),
    });
  }

  return NextResponse.json({
    ok: true,
    data: rows,
    pagination: { page, limit, total: count, totalPages: Math.ceil(count / limit) },
  });
}
