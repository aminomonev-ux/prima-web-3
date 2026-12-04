
import { NextRequest, NextResponse } from 'next/server';
import { sql, sqlInt } from '@/lib/data/db';
import { getSession, cookieSesiSecure } from '@/lib/security/auth';
import { SESSION_INACTIVE_MINUTES } from '@/lib/constants';
import { backendRateLimit } from '@/lib/security/ratelimit';
import { StrongPasswordSchema } from '@/lib/data/auth-schemas';
import { JENIS_AUDIT } from '@/lib/security/jenis-audit';
import { STATUS_EMAIL } from '@/lib/services/email';
import { KUNCI_UJI_TERAKHIR } from '@/lib/services/drive-uji';
import { waktuSekarangWIB } from '@/lib/shared/waktu-wib';
import { kumpulkanFaktaMesin } from '@/lib/admin/kesehatan-sistem';
import { bacaUkuranTabel, JUMLAH_TABEL_TERBESAR, type UkuranTabel } from '@/lib/admin/ukuran-tabel';
import { ujiAturanSandi, type FaktaServer, type PeriksaBerbagiTersimpan } from '@/lib/admin/status-keamanan';

/** S1: fakta untuk checklist tab Status — dibaca dari setelan & DB, bukan ditulis tangan. Admin tidak memanggil Google. */
async function kumpulkanFakta(req: NextRequest): Promise<FaktaServer> {
  const percaya = process.env.TRUST_PROXY_HEADERS === 'true';
  const proto = (percaya ? req.headers.get('x-forwarded-proto') : null) ?? req.nextUrl.protocol.replace(':', '');

  let lebarKolomAudit: number | null = null;
  let enumEmailKurang: string[] | null = null;
  try {
    const r = await sql`
      SELECT TABLE_NAME AS t, COLUMN_NAME AS c, CHARACTER_MAXIMUM_LENGTH AS n, COLUMN_TYPE AS tipe
        FROM information_schema.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE()
         AND ((TABLE_NAME = 'audit_log' AND COLUMN_NAME = 'event_type') OR (TABLE_NAME = 'email_log' AND COLUMN_NAME = 'status'))
    ` as { t: string; c: string; n: number | null; tipe: string }[];
    const audit = r.find((x) => x.t === 'audit_log');
    if (audit?.n != null) lebarKolomAudit = Number(audit.n);
    const email = r.find((x) => x.t === 'email_log');
    if (email) enumEmailKurang = STATUS_EMAIL.filter((st) => !String(email.tipe).includes(`'${st}'`));
  } catch { /* tak terbaca → baris kuning, bukan galat halaman */ }

  let driveUji: FaktaServer['driveUji'] = null;
  try {
    const r = await sql`SELECT value FROM app_config WHERE \`key\` = ${KUNCI_UJI_TERAKHIR} LIMIT 1` as { value?: unknown }[];
    if (r[0]?.value) {
      const u = JSON.parse(String(r[0].value)) as { waktu?: string; berbagi?: PeriksaBerbagiTersimpan };
      if (u.waktu) driveUji = { waktu: u.waktu, berbagi: u.berbagi };
    }
  } catch { driveUji = null; }

  const terpanjang = JENIS_AUDIT.reduce((a, j) => (j.length > a.length ? j : a), '');
  return {
    protokol: proto === 'https' ? 'https' : 'http',
    cookieSecure: cookieSesiSecure(),
    percayaHeaderProxy: percaya,
    backendRateLimit: backendRateLimit(),
    sandi: ujiAturanSandi((calon) => StrongPasswordSchema.safeParse(calon).success),
    lebarKolomAudit,
    jenisAuditTerpanjang: { nama: terpanjang, panjang: terpanjang.length },
    enumEmailKurang,
    driveUji,
    sekarang: waktuSekarangWIB(),
  };
}

/** R2 — sepuluh tabel terbesar dari `information_schema` (baca saja). Tak terbaca = kartu kosong, bukan galat halaman. */
async function tabelTerbesar(): Promise<UkuranTabel[] | null> {
  try {
    const r = await sql`
      SELECT TABLE_NAME AS nama, TABLE_ROWS AS baris, DATA_LENGTH AS data, INDEX_LENGTH AS indeks
        FROM information_schema.TABLES
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE'
       ORDER BY (DATA_LENGTH + INDEX_LENGTH) DESC
       LIMIT ${sqlInt(JUMLAH_TABEL_TERBESAR)}
    ` as Record<string, unknown>[];
    return bacaUkuranTabel(r);
  } catch { return null; }
}

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session || session.role !== 'SUPER_ADMIN') {
    return NextResponse.json({ ok: false, message: 'Unauthorized' }, { status: 403 });
  }
  const threshold = SESSION_INACTIVE_MINUTES * 60 * 0.5;
  const [userStats, sessionStats, fakta, mesin, tabel] = await Promise.all([
    sql`
      SELECT
        COUNT(*)                                                          AS total,
        SUM(CASE WHEN status = 'AKTIF'     THEN 1 ELSE 0 END)            AS aktif,
        SUM(CASE WHEN status = 'NONAKTIF'  THEN 1 ELSE 0 END)            AS nonaktif,
        SUM(CASE WHEN status = 'MENUNGGU'  THEN 1 ELSE 0 END)            AS menunggu,
        SUM(CASE WHEN locked_until > NOW() THEN 1 ELSE 0 END)            AS locked
      FROM users
    `,
    sql`
      SELECT
        COUNT(*)                                                                                                                AS total,
        SUM(CASE WHEN invalidated_at IS NULL AND TIMESTAMPDIFF(SECOND, last_active, NOW()) < ${threshold} THEN 1 ELSE 0 END)   AS aktif,
        SUM(CASE WHEN invalidated_at IS NULL AND TIMESTAMPDIFF(SECOND, last_active, NOW()) >= ${threshold} THEN 1 ELSE 0 END)  AS idle,
        SUM(CASE WHEN invalidated_at IS NOT NULL THEN 1 ELSE 0 END)                                                            AS expired,
        COUNT(DISTINCT CASE WHEN invalidated_at IS NULL THEN username END)                                                     AS unik
      FROM user_sessions
    `,
    kumpulkanFakta(req),
    kumpulkanFaktaMesin(),
    tabelTerbesar(),
  ]);
  return NextResponse.json({
    ok: true,
    users:    userStats[0],
    sessions: sessionStats[0],
    fakta,
    mesin,
    tabel,
  });
}
