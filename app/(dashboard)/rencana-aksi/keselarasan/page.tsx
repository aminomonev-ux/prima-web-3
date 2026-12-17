// app/(dashboard)/rencana-aksi/keselarasan/page.tsx — halaman Keselarasan Renaksi · IKI · PK (17/22).
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { pastikanSesiHalaman } from '@/lib/security/sesi-halaman';
import { sql, queryOne } from '@/lib/data/db';
import { isRencanaAksiRole } from '@/lib/data/rencana-aksi-schemas';
import { modulSedangMati } from '@/lib/security/guard';
import { urlPemeliharaan } from '@/lib/registry/apps';
import KeselarasanClient from './keselarasan-client';

export const dynamic = 'force-dynamic';

export default async function KeselarasanPage({ searchParams }: { searchParams: Promise<{ tahun?: string }> }) {
  const h = await headers();
  const userId = h.get('x-user-id');
  const role = h.get('x-user-role');
  const username = h.get('x-username');
  if (!userId || !role || !username) redirect('/login');
  await pastikanSesiHalaman();
  const row = await queryOne<{ app_access: string[] | null; theme_preference: string }>(
    sql`SELECT app_access, theme_preference FROM users WHERE id = ${Number(userId)} LIMIT 1`,
  );
  if (!isRencanaAksiRole(role, row?.app_access ?? null)) redirect('/menu');
  if (await modulSedangMati(['app_status_rencana_aksi'], { role })) redirect(urlPemeliharaan('app_status_rencana_aksi'));
  const sp = await searchParams;
  const now = new Date().getFullYear();
  const t = Number(sp.tahun);
  const tahun = Number.isInteger(t) && t >= 2020 && t <= 2100 ? t : Math.min(Math.max(now, 2026), 2045);
  return (
    <KeselarasanClient
      tahun={tahun}
      username={username}
      role={role}
      themePreference={(row?.theme_preference ?? 'dark') as 'dark' | 'light'}
    />
  );
}
