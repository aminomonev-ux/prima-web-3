// POST /api/cron/penjaga — Penjaga fase 1 (Pusat Kendali §6): membaca audit_log dari titik terakhir, mencatat dugaan
// per aturan + akun di `penjaga_insiden`, lonceng SA untuk Tinggi. Tiap 2 menit lewat Task Scheduler (panduan §9.2).
// Auth: header Authorization: Bearer ${CRON_SECRET}. Sengaja tidak memeriksa sakelar pemeliharaan — pemantau justru
// paling dibutuhkan saat aplikasi sedang ditutup.
import { NextRequest, NextResponse } from 'next/server';
import { verifyCronSecret } from '@/lib/security/cron-auth';
import { denganDenyut } from '@/lib/admin/denyut-cron';
import { jalankanPenjaga } from '@/lib/admin/penjaga-data';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const auth = verifyCronSecret(req.headers.get('authorization'));
  if (!auth.ok) return NextResponse.json({ ok: false, message: auth.message }, { status: auth.status });
  return denganDenyut('penjaga', async () => {
    try {
      return NextResponse.json({ ok: true, ...(await jalankanPenjaga()) });
    } catch (e) {
      console.error('[cron penjaga]', e);
      return NextResponse.json({ ok: false, message: e instanceof Error ? e.message.slice(0, 200) : 'Terjadi kesalahan server.' }, { status: 500 });
    }
  });
}
