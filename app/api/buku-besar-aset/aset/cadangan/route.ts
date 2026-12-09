import { NextRequest, NextResponse } from 'next/server';
import { writeAuditLog } from '@/lib/security/auditlog';
import { bbaRateLimit } from '@/lib/data/buku-besar-aset-schemas';
import { susunCadangan, CadanganBergeserError } from '@/lib/data/bba-cadangan';
import { buktiMasihBerlaku } from '@/lib/data/bba-bukti';
import { guard, tolakKecualiEdit } from '../../_guard';

// Cadangan Buku Aset (docs/konsep/bba/CONCEPT-bba-buku-aset.md §24.2) — berkasnya sekaligus BUKTI: server mencatat
// sidik isi buku saat berkas ini disusun, dan jalur yang menimpa atau menghapus menolak tanpa bukti yang masih cocok.
//   GET            — berkas Excel (lembar KIB bentuk provinsi + "Isian PRIMA").
//   GET ?cek=1     — apakah cadangan terakhir orang ini masih cocok dengan isi buku (untuk tombol di layar).
// Izinnya Ubah Buku Aset: berkas ini pembuka jalur tulis dan memuat seluruh buku.

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const g = await guard();
  if (!g.ok) return g.res;
  const ditolak = await tolakKecualiEdit(g.session, 'aset'); if (ditolak) return ditolak;

  if (new URL(req.url).searchParams.get('cek')) {
    return NextResponse.json({ ok: true, berlaku: await buktiMasihBerlaku(g.session.userId) });
  }
  const limited = await bbaRateLimit(g.session.userId, 'aset-cadangan', 10); if (limited) return limited;

  try {
    const b = await susunCadangan(g.session.userId);
    await writeAuditLog({
      req, eventType: 'BBA_ASET_UNDUH', userId: g.session.userId, username: g.session.username,
      detail: `BBA unduh cadangan ${b.nama} (${b.semua} register, ${b.resmi} di lembar KIB)`,
    });
    return new NextResponse(b.buffer, {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="${b.nama}"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    if (err instanceof CadanganBergeserError) return NextResponse.json({ ok: false, code: 'CADANGAN_BERGESER', message: err.message }, { status: 409 });
    throw err;
  }
}
