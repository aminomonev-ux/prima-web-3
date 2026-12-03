import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { pastikanSesiHalaman } from '@/lib/security/sesi-halaman';
import { sql, queryOne } from '@/lib/data/db';
import { isDashboardRole } from '@/lib/data/dashboard-schemas';
import { modulSedangMati } from '@/lib/security/guard';
import { urlPemeliharaan } from '@/lib/registry/apps';
import { getDashboardSummary } from '@/lib/data/dashboard';
import { opsiRingkasanDashboard } from '@/lib/dashboard/kartu-server';
import DashboardClient from './dashboard-client';

export const dynamic = 'force-dynamic';
export const fetchCache = 'force-no-store';

export default async function DashboardPage() {
  const h = await headers();
  const userId   = h.get('x-user-id');
  const role     = h.get('x-user-role');
  const username = h.get('x-username');
  if (!userId || !role || !username) redirect('/login');
  await pastikanSesiHalaman();

  const row = await queryOne<{ app_access: string[] | null; theme_preference: string }>(
    sql`SELECT app_access, theme_preference FROM users WHERE id = ${Number(userId)} LIMIT 1`,
  );
  if (!isDashboardRole(role, row?.app_access ?? null)) redirect('/menu');

  // T-1: `app_status_dashboard` masuk whitelist APP_KEYS dan punya tombolnya, tapi tak
  // pernah dibaca. Diperiksa SEBELUM getDashboardSummary — modul yang sedang dimatikan
  // tidak boleh tetap menjalankan agregasi lintas-modulnya.
  if (await modulSedangMati(['app_status_dashboard'], { role })) {
    redirect(urlPemeliharaan('app_status_dashboard'));
  }

  const tahun = String(new Date().getFullYear());
  const initialData = await getDashboardSummary(tahun, await opsiRingkasanDashboard(Number(userId), role));
  const themePreference = (row?.theme_preference ?? 'dark') as 'dark' | 'light';

  return (
    <DashboardClient
      username={username}
      role={role}
      themePreference={themePreference}
      initialTahun={tahun}
      initialData={initialData}
    />
  );
}
