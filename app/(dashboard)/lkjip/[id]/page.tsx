import { headers } from 'next/headers';
import { redirect, notFound } from 'next/navigation';
import { pastikanSesiHalaman } from '@/lib/security/sesi-halaman';
import { sql, queryOne, safeInt } from '@/lib/data/db';
import { isLkjipRole } from '@/lib/lkjip/schemas';
import { getDokumenDetail } from '@/lib/lkjip/data';
import EditorClient from './editor-client';
import { bekuLayarModul } from '@/lib/security/penjaga-layar';
import { KunciTulisProvider } from '@/components/ui/KunciTulis';
import { petaIzinLkjip } from '@/lib/lkjip/izin-server';
import { pdfTersedia } from '@/lib/lkjip/pdf';

export const dynamic = 'force-dynamic';
export const fetchCache = 'force-no-store';

export default async function LkjipEditorPage({ params }: { params: Promise<{ id: string }> }) {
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

  const id = safeInt((await params).id, 0);
  if (id <= 0) notFound();
  const detail = await getDokumenDetail(id);
  if (!detail) notFound();

  const beku = await bekuLayarModul('lkjip');
  const izin = await petaIzinLkjip(Number(userId), role);
  const themePreference = (row?.theme_preference ?? 'dark') as 'dark' | 'light';

  return (
    <KunciTulisProvider beku={beku}>
      <EditorClient
        username={username}
        role={role}
        themePreference={themePreference}
        initialDetail={detail}
        beku={beku}
        izin={izin}
        pdfTersedia={pdfTersedia()}
      />
    </KunciTulisProvider>
  );
}
