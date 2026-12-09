import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { pastikanSesiHalaman } from '@/lib/security/sesi-halaman';
import { sql, queryOne } from '@/lib/data/db';
import { isAsetRole } from '@/lib/data/buku-besar-aset-schemas';
import { daftarHapus } from '@/lib/data/bba-hapus-permanen';
import { buktiMasihBerlaku } from '@/lib/data/bba-bukti';
import { bolehBatalkanFinal } from '@/lib/constants';
import { bekuLayarModul } from '@/lib/security/penjaga-layar';
import { KunciTulisProvider } from '@/components/ui/KunciTulis';
import { izinLayarBba } from '../_izin';
import PengaturanClient from './pengaturan-client';

// Pengaturan Buku Besar Aset (CONCEPT-bba-buku-aset.md §24.3) — khusus Admin: lantai peran, bukan izin menu.

export const dynamic = 'force-dynamic';
export const fetchCache = 'force-no-store';

export default async function PengaturanBbaPage() {
  const h = await headers();
  const userId = h.get('x-user-id');
  const role = h.get('x-user-role');
  const username = h.get('x-username');
  if (!userId || !role || !username) redirect('/login');
  await pastikanSesiHalaman();

  const row = await queryOne<{ app_access: string[] | null; theme_preference: string }>(
    sql`SELECT app_access, theme_preference FROM users WHERE id = ${Number(userId)} LIMIT 1`,
  );
  if (!isAsetRole(role, row?.app_access ?? null)) redirect('/menu');
  const { peta, bolehUbah } = await izinLayarBba('aset');
  if (!bolehBatalkanFinal(role) || !bolehUbah) redirect('/buku-besar-aset');

  const [beku, awal, cadangan] = await Promise.all([bekuLayarModul('buku_besar_aset'), daftarHapus({}), buktiMasihBerlaku(Number(userId))]);

  return (
    <KunciTulisProvider beku={beku}>
      <PengaturanClient username={username} role={role} themePreference={(row?.theme_preference ?? 'dark') as 'dark' | 'light'}
        beku={beku} izin={peta} awal={awal} cadanganAwal={cadangan} />
    </KunciTulisProvider>
  );
}
