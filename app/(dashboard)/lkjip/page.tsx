import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { pastikanSesiHalaman } from '@/lib/security/sesi-halaman';
import { sql, queryOne } from '@/lib/data/db';
import { isLkjipRole } from '@/lib/lkjip/schemas';
import { listDokumen } from '@/lib/lkjip/data';
import LkjipClient from './lkjip-client';
import { bekuLayarModul } from '@/lib/security/penjaga-layar';
import { KunciTulisProvider } from '@/components/ui/KunciTulis';
import { petaIzinLkjip } from '@/lib/lkjip/izin-server';

export const dynamic = 'force-dynamic';
export const fetchCache = 'force-no-store';

export default async function LkjipPage() {
  const h = await headers();
  const userId   = h.get('x-user-id');
  const role     = h.get('x-user-role');
  const username = h.get('x-username');
  if (!userId || !role || !username) redirect('/login');
  await pastikanSesiHalaman();

  const row = await queryOne<{ app_access: string[] | null; theme_preference: string }>(
    sql`SELECT app_access, theme_preference FROM users WHERE id = ${Number(userId)} LIMIT 1`,
  );
  if (!isLkjipRole(role, row?.app_access ?? null)) redirect('/menu');

  const beku = await bekuLayarModul('lkjip');
  const izin = await petaIzinLkjip(Number(userId), role);
  const initial = await listDokumen({ page: 1, limit: 50 });
  const themePreference = (row?.theme_preference ?? 'dark') as 'dark' | 'light';

  return (
    <KunciTulisProvider beku={beku}>
      <LkjipClient
        username={username}
        role={role}
        themePreference={themePreference}
        initialRows={initial.rows}
        beku={beku}
        izin={izin}
      />
    </KunciTulisProvider>
  );
}
