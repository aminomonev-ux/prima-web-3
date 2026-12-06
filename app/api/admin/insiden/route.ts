// /api/admin/insiden — tab Insiden (Pusat Kendali §6.4). SUPER_ADMIN saja.
// GET            = daftar dugaan + pengaturan ambang + denyut cron penjaga (`?saring=terbuka|ditutup|semua`)
// GET ?id=       = baris audit pemicu (dibaca lewat rentang id, tidak disalin)
// PATCH          = ubah status dugaan {id, dari, ke, catatan}; 409 bila sudah diubah orang lain
// PUT            = ubah ambang Penjaga; dicatat PENJAGA_ATURAN_UBAH lama → baru (§5.2: menaikkan ambang diam-diam
//                  adalah cara termudah membutakan pemantau)
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getSession } from '@/lib/security/auth';
import { checkRateLimit } from '@/lib/security/ratelimit';
import { writeAuditLog } from '@/lib/security/auditlog';
import { bacaAturPusatKendali, bacaStatusTugas, ubahAturPusatKendali } from '@/lib/admin/denyut-cron';
import {
  daftarInsiden, rincianInsiden, ubahStatusInsiden, InsidenBentrokError, InsidenDitolakError,
} from '@/lib/admin/penjaga-data';
import { PenjagaAturSchema, STATUS_INSIDEN, bedaAtur, detailAturUbah, longgarAtur, masihBawaan } from '@/lib/admin/penjaga-aturan';

export const dynamic = 'force-dynamic';

async function sesiSuperAdmin() {
  const s = await getSession();
  return s?.role === 'SUPER_ADMIN' ? s : null;
}

const tolak = () => NextResponse.json({ ok: false, message: 'Unauthorized' }, { status: 403 });
const galat = (where: string, e: unknown) => {
  console.error(`[insiden ${where}]`, e);
  // Tabel belum ada = migrasi belum dijalankan: sebut berkasnya, jangan cuma "kesalahan server".
  const belum = (e as { code?: string })?.code === 'ER_NO_SUCH_TABLE';
  return NextResponse.json({
    ok: false,
    message: belum ? 'Tabel Penjaga belum ada. Jalankan docs/migrations/migration-penjaga-insiden.sql di server.' : 'Terjadi kesalahan server.',
  }, { status: belum ? 503 : 500 });
};

export async function GET(req: NextRequest) {
  if (!(await sesiSuperAdmin())) return tolak();
  const sp = req.nextUrl.searchParams;
  try {
    const id = Number(sp.get('id'));
    if (sp.has('id')) {
      if (!Number.isInteger(id) || id <= 0) return NextResponse.json({ ok: false, message: 'id tidak valid.' }, { status: 400 });
      const r = await rincianInsiden(id);
      if (!r) return NextResponse.json({ ok: false, message: 'Dugaan tidak ditemukan.' }, { status: 404 });
      return NextResponse.json({ ok: true, ...r });
    }
    const s = sp.get('saring');
    const saring = s === 'ditutup' || s === 'semua' ? s : 'terbuka';
    const atur = await bacaAturPusatKendali();
    const [data, tugas] = await Promise.all([daftarInsiden(saring), bacaStatusTugas(atur.jamKerja)]);
    const cron = tugas.find((t) => t.endpoint === 'penjaga') ?? null;
    return NextResponse.json({
      ok: true, data, atur: atur.penjaga, bawaan: masihBawaan(atur.penjaga),
      cron: cron ? { keadaan: cron.keadaan, kalimat: cron.kalimat, terakhir: cron.denyut?.terakhirOk ?? null } : null,
    });
  } catch (e) { return galat('GET', e); }
}

const PatchSchema = z.object({
  id: z.number().int().positive(),
  dari: z.enum(STATUS_INSIDEN),
  ke: z.enum(STATUS_INSIDEN),
  catatan: z.string().max(500, 'Catatan paling panjang 500 huruf').default(''),
});

export async function PATCH(req: NextRequest) {
  const session = await sesiSuperAdmin();
  if (!session) return tolak();
  const rl = await checkRateLimit(`insiden-ubah:${session.userId}`, 30, 60);
  if (!rl.allowed) return NextResponse.json({ ok: false, message: `Tunggu ${rl.resetIn} detik.` }, { status: 429 });
  let raw: unknown;
  try { raw = await req.json(); } catch { raw = null; }
  const p = PatchSchema.safeParse(raw);
  if (!p.success) return NextResponse.json({ ok: false, message: p.error.issues[0]?.message ?? 'Isian tidak valid.' }, { status: 400 });
  try {
    await ubahStatusInsiden({ ...p.data, oleh: session.username });
    await writeAuditLog({
      req, eventType: 'PENJAGA_INSIDEN_UBAH', userId: session.userId, username: session.username,
      detail: `Dugaan #${p.data.id}: ${p.data.dari} → ${p.data.ke}${p.data.catatan.trim() ? ` · ${p.data.catatan.trim()}` : ''}`,
    });
    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof InsidenDitolakError) return NextResponse.json({ ok: false, message: e.message }, { status: 400 });
    if (e instanceof InsidenBentrokError) return NextResponse.json({ ok: false, code: 'BENTROK', message: e.message }, { status: 409 });
    return galat('PATCH', e);
  }
}

export async function PUT(req: NextRequest) {
  const session = await sesiSuperAdmin();
  if (!session) return tolak();
  const rl = await checkRateLimit(`pusat-kendali-atur:${session.userId}`, 10, 60);
  if (!rl.allowed) return NextResponse.json({ ok: false, message: `Tunggu ${rl.resetIn} detik.` }, { status: 429 });
  let raw: unknown;
  try { raw = await req.json(); } catch { raw = null; }
  const p = z.object({ penjaga: PenjagaAturSchema }).safeParse(raw);
  if (!p.success) return NextResponse.json({ ok: false, message: p.error.issues[0]?.message ?? 'Isian tidak valid.' }, { status: 400 });
  try {
    const { lama, baru } = await ubahAturPusatKendali((l) => ({ ...l, penjaga: p.data.penjaga }));
    const beda = bedaAtur(lama.penjaga, baru.penjaga);
    if (beda.length) {
      await writeAuditLog({
        req, eventType: 'PENJAGA_ATURAN_UBAH', userId: session.userId, username: session.username,
        // A8 membaca penanda pelonggaran di depan kalimat ini.
        detail: detailAturUbah(beda, longgarAtur(lama.penjaga, baru.penjaga)),
      });
    }
    return NextResponse.json({ ok: true, atur: baru.penjaga, bawaan: masihBawaan(baru.penjaga), berubah: beda.length });
  } catch (e) { return galat('PUT', e); }
}
