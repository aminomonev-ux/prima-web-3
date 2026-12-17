import { NextRequest, NextResponse } from 'next/server';
import { writeAuditLog } from '@/lib/security/auditlog';
import { DuplikasiTahunSchema, rencanaAksiRateLimit } from '@/lib/data/rencana-aksi-schemas';
import { duplicateYear, RaTahunTujuanBerisiError } from '@/lib/data/rencana-aksi';
import { guard, tolakKecualiEdit } from '../_guard';

export const dynamic = 'force-dynamic';

// POST /api/rencana-aksi/duplikasi — salin struktur + target 1 tahun penuh ke
// tahun kosong (realisasi 0 / bulan_realisasi NULL). Khusus ADMIN/SUPER_ADMIN.
export async function POST(req: NextRequest) {
  const g = await guard();
  if (!g.ok) return g.res;
  if (g.session.role !== 'ADMIN' && g.session.role !== 'SUPER_ADMIN') {
    return NextResponse.json({ ok: false, error: 'Duplikasi tahun khusus Admin' }, { status: 403 });
  }
  const tolakMenu = await tolakKecualiEdit(g.session, 'pengaturan'); if (tolakMenu) return tolakMenu;
  const limited = await rencanaAksiRateLimit(g.session.userId, 'duplikasi', 5);
  if (limited) return limited;

  const raw = await req.json().catch(() => null);
  const parsed = DuplikasiTahunSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: 'Data tidak valid: ' + parsed.error.issues[0].message },
      { status: 400 },
    );
  }
  const { dari_tahun, ke_tahun, ikut_rab } = parsed.data;
  // Menyalin RAB = menulis dokumen RAB: butuh izin Ubah menu RAB juga, bukan hanya Pengaturan.
  if (ikut_rab) { const tolakRab = await tolakKecualiEdit(g.session, 'rab'); if (tolakRab) return tolakRab; }

  try {
    const { inserted, rab } = await duplicateYear(dari_tahun, ke_tahun, g.session.userId, { ikutRab: ikut_rab === true });
    if (inserted === 0) {
      return NextResponse.json({ ok: false, error: `Tahun ${dari_tahun} tidak punya data untuk disalin` }, { status: 400 });
    }
    await writeAuditLog({
      req, eventType: 'RA_DUPLIKASI_TAHUN',
      userId: g.session.userId, username: g.session.username,
      detail: `Duplikasi Rencana Aksi ${dari_tahun} → ${ke_tahun}: ${inserted} indikator (realisasi kosong)`
        + (rab ? `; ${rab.dokumen} dokumen RAB ikut disalin sebagai draf (${rab.baris} baris, pagu dokumen dikosongkan${rab.dilewati ? `; ${rab.dilewati} dilewati` : ''})` : ''),
    });
    const catatan = `Modul lain (E-Anggaran, PK, IKI) belum menarik data tahun ${ke_tahun}; tarik lewat menu masing-masing.`;
    return NextResponse.json({ ok: true, inserted, rab, catatan });
  } catch (e) {
    if (e instanceof RaTahunTujuanBerisiError) {
      return NextResponse.json({ ok: false, error: e.message }, { status: 400 });
    }
    console.error('[RA DUPLIKASI]', e);
    return NextResponse.json({ ok: false, error: 'Server error' }, { status: 500 });
  }
}
