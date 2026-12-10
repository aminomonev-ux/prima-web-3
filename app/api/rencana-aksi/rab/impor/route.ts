// app/api/rencana-aksi/rab/impor/route.ts — PEMBACA berkas RAB (docs/konsep/renaksi/CONCEPT-renaksi-rab.md §16).
//   POST multipart `file` → isi dokumen hasil baca. TIDAK menulis apa pun: hasilnya mengisi form, dan yang menyimpan
//   tetap tombol Simpan lewat PUT /api/rencana-aksi/rab (L78).
import { NextRequest, NextResponse } from 'next/server';
import { writeAuditLog } from '@/lib/security/auditlog';
import { rencanaAksiRateLimit } from '@/lib/data/rencana-aksi-schemas';
import { BATAS_UKURAN_BERKAS_RAB, bacaBerkasRab } from '@/lib/renaksi/rab-baca-berkas';
import { BerkasRabError } from '@/lib/renaksi/rab-impor';
import { sanitize } from '@/lib/renaksi/grid';
import { guard, tolakKecualiEdit } from '../../_guard';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const g = await guard();
  if (!g.ok) return g.res;
  const tolakMenu = await tolakKecualiEdit(g.session, 'rab'); if (tolakMenu) return tolakMenu;
  const limited = await rencanaAksiRateLimit(g.session.userId, 'rab-impor', 15);
  if (limited) return limited;

  const form = await req.formData().catch(() => null);
  const file = form?.get('file');
  if (!(file instanceof File)) return NextResponse.json({ ok: false, error: 'Berkas belum dipilih.' }, { status: 400 });
  if (file.size === 0) return NextResponse.json({ ok: false, error: 'Berkasnya kosong.' }, { status: 400 });
  if (file.size > BATAS_UKURAN_BERKAS_RAB) return NextResponse.json({ ok: false, error: 'Berkas lebih dari 5 MB.' }, { status: 400 });
  const nama = sanitize(file.name, 120);
  try {
    const hasil = await bacaBerkasRab(Buffer.from(await file.arrayBuffer()));
    await writeAuditLog({
      req, eventType: 'RA_RAB_IMPOR', userId: g.session.userId, username: g.session.username,
      detail: `Baca berkas RAB "${nama}" (${hasil.jenis}, ${Math.round(file.size / 1024)} KB): ${hasil.rincian} rincian, total Rp ${hasil.totalBaca.toLocaleString('id-ID')}`
        + (hasil.kop?.sub_kegiatan ? ` — sub kegiatan di berkas: ${hasil.kop.sub_kegiatan.slice(0, 120)}` : '')
        + (hasil.peringatan.length ? ` — ${hasil.peringatan.length} peringatan` : ''),
    });
    return NextResponse.json({ ok: true, nama, ...hasil });
  } catch (e) {
    if (e instanceof BerkasRabError) return NextResponse.json({ ok: false, error: e.message, code: 'BERKAS_TIDAK_TERBACA' }, { status: 400 });
    console.error('[RA RAB IMPOR]', e);
    return NextResponse.json({ ok: false, error: 'Berkas ini tidak bisa dibaca. Pastikan berkasnya tidak rusak dan tidak dikunci kata sandi.', code: 'BERKAS_TIDAK_TERBACA' }, { status: 400 });
  }
}
