import { headers } from 'next/headers';
import { redirect, notFound } from 'next/navigation';
import { pastikanSesiHalaman } from '@/lib/security/sesi-halaman';
import { sql, queryOne, safeInt } from '@/lib/data/db';
import { isIkiRole } from '@/lib/data/iki-schemas';
import { getDokumen } from '@/lib/data/iki';
import EditorClient from './editor-client';
import type { IkiDokumen } from '../_lib/types';
import { bekuLayarModul } from '@/lib/security/penjaga-layar';
import { KunciTulisProvider } from '@/components/ui/KunciTulis';
import { petaIzinIki } from '@/lib/iki/izin-server';

export const dynamic = 'force-dynamic';
export const fetchCache = 'force-no-store';

export default async function IkiEditorPage({ params }: { params: Promise<{ id: string }> }) {
  const h = await headers();
  const userId   = h.get('x-user-id');
  const role     = h.get('x-user-role');
  const username = h.get('x-username');
  if (!userId || !role || !username) redirect('/login');
  await pastikanSesiHalaman();

  const row = await queryOne<{ app_access: string[] | null; theme_preference: string }>(
    sql`SELECT app_access, theme_preference FROM users WHERE id = ${Number(userId)} LIMIT 1`,
  );
  if (!isIkiRole(role, row?.app_access ?? null)) redirect('/menu');

  const id = safeInt((await params).id, 0);
  if (id <= 0) notFound();
  const doc = await getDokumen(id);
  if (!doc) notFound();

  // Editor ikut dapat spanduknya: DI SINILAH orang menyimpan. Layar daftar saja
  // berarti yang paling butuh tahu justru yang tidak diberi tahu (L69).
  const beku = await bekuLayarModul('iki');
  const izin = await petaIzinIki(Number(userId), role);
  const themePreference = (row?.theme_preference ?? 'dark') as 'dark' | 'light';

  return (
    <KunciTulisProvider beku={beku}>
      <EditorClient
        username={username}
        role={role}
        themePreference={themePreference}
        initialDoc={doc as unknown as IkiDokumen}
        beku={beku}
        izin={izin}
      />
    </KunciTulisProvider>
  );
}
