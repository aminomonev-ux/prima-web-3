// app/(dashboard)/lkjip/basi/page.tsx — halaman Data Modul Basi (butir 4).
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { pastikanSesiHalaman } from '@/lib/security/sesi-halaman';
import { sql, queryOne } from '@/lib/data/db';
import { isLkjipRole } from '@/lib/lkjip/schemas';
import { tanggalHariIniWIB } from '@/lib/shared/waktu-wib';
import BasiClient from './basi-client';

export const dynamic = 'force-dynamic';

const tahunSah = (nilai: string | undefined, bawaan: number): number => {
  const n = Number(nilai ?? '');
  return Number.isInteger(n) && n >= 2020 && n <= 2100 ? n : bawaan;
};

export default async function BasiPage({ searchParams }: { searchParams: Promise<{ tahun?: string | string[] }> }) {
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
  const sp = await searchParams;
  const param = Array.isArray(sp.tahun) ? sp.tahun[0] : sp.tahun;
  const tahun = tahunSah(param, Number(tanggalHariIniWIB().slice(0, 4)));
  return (
    <BasiClient
      username={username}
      role={role}
      themePreference={(row?.theme_preference ?? 'dark') as 'dark' | 'light'}
      initialTahun={tahun}
    />
  );
}
