import { NextRequest, NextResponse } from 'next/server';
import { writeAuditLog } from '@/lib/security/auditlog';
import { bbaRateLimit, KosongkanMasterSchema } from '@/lib/data/buku-besar-aset-schemas';
import { pratinjauKosongkan, kosongkanMaster, buktiMasterBerlaku, MasterDitolakError } from '@/lib/data/bba-master';
import { bolehBatalkanFinal } from '@/lib/constants';
import { guard, tolakKecualiEdit } from '../../_guard';

// Kosongkan Master (docs/konsep/bba/CONCEPT-bba-master-pohon.md §6) — khusus Admin (`bolehBatalkanFinal`), diperiksa di
// sini DAN di data layer. Barang yang dipakai rencana atau register Buku Aset ditahan; yang hanya dipakai surat
// penawaran dilepas tautannya lalu dihapus. Butuh bukti Unduh Master dari isi yang sekarang.
//   POST { step: 'pratinjau', barang, rekening }                       — hitungan, tidak menulis.
//   POST { step: 'hapus', barang, rekening, alasan, jumlah_diketik }

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const g = await guard();
  if (!g.ok) return g.res;
  if (!bolehBatalkanFinal(g.session.role)) return NextResponse.json({ ok: false, code: 'KHUSUS_ADMIN', message: 'Kosongkan Master hanya oleh Admin.' }, { status: 403 });
  const ditolak = await tolakKecualiEdit(g.session, 'master'); if (ditolak) return ditolak;
  const limited = await bbaRateLimit(g.session.userId, 'master-kosongkan', 20); if (limited) return limited;
  const p = KosongkanMasterSchema.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ ok: false, message: 'Data tidak valid: ' + p.error.issues[0].message }, { status: 400 });

  if (p.data.step === 'pratinjau') {
    const [ringkas, unduhan] = await Promise.all([pratinjauKosongkan(p.data), buktiMasterBerlaku(g.session.userId)]);
    return NextResponse.json({ ok: true, ringkas, unduhan });
  }
  try {
    const r = await kosongkanMaster(p.data, g.session.userId, g.session.role);
    await writeAuditLog({
      req, eventType: 'BBA_MASTER_KOSONGKAN', userId: g.session.userId, username: g.session.username,
      detail: (`BBA kosongkan Master — barang dihapus ${r.barang.dihapus} dari ${r.barang.semua} (ditahan ${r.barang.ditahan.length + r.barang.ditahanLain}, tautan penawaran dilepas ${r.barang.lepasPenawaran})`
        + ` · rekening dihapus ${r.rekening.dihapus} · alasan: ${p.data.alasan}`).slice(0, 2000),
    });
    return NextResponse.json({ ok: true, ringkas: r });
  } catch (err) {
    if (err instanceof MasterDitolakError) {
      const status = err.kode === 'KHUSUS_ADMIN' ? 403 : err.kode === 'ALASAN' || err.kode === 'KOSONG' ? 400 : 409;
      return NextResponse.json({ ok: false, code: err.kode, message: err.message, ringkas: err.ringkas }, { status });
    }
    throw err;
  }
}
