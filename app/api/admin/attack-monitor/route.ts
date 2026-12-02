
import { NextResponse } from 'next/server';
import { sql } from '@/lib/data/db';
import { getSession } from '@/lib/security/auth';

// `audit_log.created_at` = DATETIME DEFAULT NOW() → sudah jam server MySQL (WIB, konvensi CLAUDE.md §Database), jadi diformat apa adanya.
// Dulu `CONVERT_TZ(created_at, '+00:00', '+07:00')` menganggapnya UTC: Monitor & label grafik maju 7 jam (08.45 tampil 15.45).
export async function GET() {
  const session = await getSession();
  if (!session || session.role !== 'SUPER_ADMIN') {
    return NextResponse.json({ ok: false, message: 'Unauthorized' }, { status: 403 });
  }
  const [rows, totals, logs] = await Promise.all([
    sql`
      SELECT
        ANY_VALUE(DATE_FORMAT(created_at, '%H:00')) AS label,
        SUM(CASE WHEN event_type = 'LOGIN_SUCCESS' THEN 1 ELSE 0 END)                                        AS login,
        SUM(CASE WHEN event_type = 'LOGIN_FAILED' THEN 1 ELSE 0 END)                                         AS failed,
        SUM(CASE WHEN event_type IN ('LOGIN_BLOCKED','ACCOUNT_LOCKED') THEN 1 ELSE 0 END)                    AS blocked
      FROM audit_log
      WHERE created_at >= NOW() - INTERVAL 12 HOUR
      GROUP BY DATE_FORMAT(created_at, '%Y-%m-%d %H:00:00')
      ORDER BY DATE_FORMAT(created_at, '%Y-%m-%d %H:00:00')
    `,
    sql`
      SELECT
        SUM(CASE WHEN event_type = 'LOGIN_FAILED' THEN 1 ELSE 0 END)                                                                        AS total_failed,
        SUM(CASE WHEN event_type = 'ACCOUNT_LOCKED' THEN 1 ELSE 0 END)                                                                      AS total_locked,
        SUM(CASE WHEN event_type = 'LOGIN_BLOCKED' THEN 1 ELSE 0 END)                                                                       AS total_blocked,
        SUM(CASE WHEN event_type = 'LOGIN_SUCCESS' THEN 1 ELSE 0 END)                                                                       AS total_login,
        SUM(CASE WHEN event_type NOT IN ('LOGIN_SUCCESS','LOGIN_FAILED','LOGIN_BLOCKED','ACCOUNT_LOCKED','LOGOUT') THEN 1 ELSE 0 END)        AS total_warn,
        COUNT(DISTINCT CASE WHEN event_type IN ('LOGIN_FAILED','LOGIN_BLOCKED') THEN ip_address END)                                         AS unique_ips,
        COUNT(*)                                                                                                                              AS total_all
      FROM audit_log
      WHERE created_at >= NOW() - INTERVAL 24 HOUR
    `,
    sql`
      SELECT id, username, event_type, ip_address, detail,
        DATE_FORMAT(created_at, '%d/%m/%Y, %H.%i.%S') AS created_at
      FROM audit_log
      WHERE created_at >= NOW() - INTERVAL 24 HOUR
      -- Kolom ber-tabel: created_at polos di ORDER BY menunjuk ALIAS teks di atas ('30/11/...' > '01/12/...').
      ORDER BY audit_log.created_at DESC, id DESC
      LIMIT 200
    `,
  ]);
  return NextResponse.json({ ok: true, chart: rows, totals: totals[0], logs });
}
