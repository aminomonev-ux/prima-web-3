// app/(dashboard)/lkjip/basi/page.tsx — halaman Data Modul Basi (butir 4).
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { pastikanSesiHalaman } from '@/lib/security/sesi-halaman';
import { sql, queryOne } from '@/lib/data/db';
import { isLkjipRole } from '@/lib/lkjip/schemas';
import BasiClient from './basi-client';

export const dynamic = 'force-dynamic';

export default async function BasiPage() {
  const h = await headers();
  const userId = h.get('x-user-id');
  const role = h.get('x-user-role');
  const username = h.get('x-username');
  if (!userId || !role || !username) redirect('/login');
  await pastikanSesiHalaman();
  const row = await queryOne<{ app_access: string[] | null; theme_preference: string }>(
    sql`SELECT app_access, theme_preference FROM users WHERE id = ${Number(userId)} LIMIT 1`,
  );
  if (!isLkjipRole(role, row?.app_access ?? null)) redirect('/menu');
  return (
    <BasiClient
      username={username}
      role={role}
      themePreference={(row?.theme_preference ?? 'dark') as 'dark' | 'light'}
    />
  );
}
