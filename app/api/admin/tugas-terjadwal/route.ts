// /api/admin/tugas-terjadwal — tab Tugas terjadwal (Pusat Kendali K1, §4.1). SUPER_ADMIN saja.
// GET = denyut tiap tugas + backup DB + jam kerja (hanya membaca DB, tanpa memanggil Google).
// PUT = ubah jam kerja (`pusat_kendali_atur`). Perubahannya dicatat lama → baru: menggeser jam kerja adalah cara
// termudah membuat tugas yang mati tampil hijau (§5.2).
import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/security/auth';
import { checkRateLimit } from '@/lib/security/ratelimit';
import { writeAuditLog } from '@/lib/security/auditlog';
import { JamKerjaSchema, bacaAturPusatKendali, bacaStatusTugas, ubahAturPusatKendali } from '@/lib/admin/denyut-cron';
import { statusBackup } from '@/lib/services/drive-uji';
import { teksJamKerja } from '@/lib/admin/jadwal-cron';
import { z } from 'zod';

// Hanya jam kerja: bagian `penjaga` diubah dari tab Insiden dan dipertahankan apa adanya di sini.
const BodySchema = z.object({ jamKerja: JamKerjaSchema });

export const dynamic = 'force-dynamic';

async function sesiSuperAdmin() {
  const s = await getSession();
  return s?.role === 'SUPER_ADMIN' ? s : null;
}

export async function GET() {
  if (!(await sesiSuperAdmin())) return NextResponse.json({ ok: false, message: 'Unauthorized' }, { status: 403 });
  try {
    const atur = await bacaAturPusatKendali();
    const [tugas, backup] = await Promise.all([bacaStatusTugas(atur.jamKerja), statusBackup()]);
    return NextResponse.json({ ok: true, tugas, backup, atur });
  } catch (e) {
    console.error('[tugas-terjadwal GET]', e);
    return NextResponse.json({ ok: false, message: 'Terjadi kesalahan server.' }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  const session = await sesiSuperAdmin();
  if (!session) return NextResponse.json({ ok: false, message: 'Unauthorized' }, { status: 403 });
  const rl = await checkRateLimit(`pusat-kendali-atur:${session.userId}`, 10, 60);
  if (!rl.allowed) return NextResponse.json({ ok: false, message: `Tunggu ${rl.resetIn} detik.` }, { status: 429 });
  let raw: unknown;
  try { raw = await req.json(); } catch { raw = null; }
  const p = BodySchema.safeParse(raw);
  if (!p.success) return NextResponse.json({ ok: false, message: p.error.issues[0]?.message ?? 'Isian tidak valid.' }, { status: 400 });
  try {
    const { lama, baru } = await ubahAturPusatKendali((l) => ({ ...l, jamKerja: p.data.jamKerja }));
    await writeAuditLog({
      req, eventType: 'CONFIG_UPDATE', userId: session.userId, username: session.username,
      detail: `Jam kerja Pusat Kendali: ${teksJamKerja(lama.jamKerja)} → ${teksJamKerja(p.data.jamKerja)}`,
    });
    return NextResponse.json({ ok: true, atur: baru });
  } catch (e) {
    console.error('[tugas-terjadwal PUT]', e);
    return NextResponse.json({ ok: false, message: 'Terjadi kesalahan server.' }, { status: 500 });
  }
}
