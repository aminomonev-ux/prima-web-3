import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/security/auth';
import { hasAppAccess } from '@/lib/security/guard';
import { isKinerjaRole, TahunSchema } from '@/lib/data/kinerja-schemas';
import { daftarIndikatorRenaksi, daftarIndikatorRenaksiRollup } from '@/lib/data/kinerja-indikator';
import { kinerjaMati } from '../../_guard';

// GET /api/kinerja/master/indikator-renaksi?tahun=2026
// Pilihan indikator Renaksi untuk penanda uraian SSK Master/Rekening.
export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ ok: false, message: 'Unauthorized' }, { status: 401 });
  const mati = await kinerjaMati(session.role); if (mati) return mati;
  if (!(await hasAppAccess(session.userId, session.role, isKinerjaRole)))
    return NextResponse.json({ ok: false, message: 'Akses ditolak' }, { status: 403 });

  const url = new URL(req.url);
  const tahun = url.searchParams.get('tahun') ?? '';
  const parsed = TahunSchema.safeParse(tahun);
  if (!parsed.success) return NextResponse.json({ ok: false, message: 'Tahun tidak valid' }, { status: 400 });
  // `semua=1`: pembaca rollup (semua level + induk_indikator_id) untuk Cetak/Laporan/LKJIP.
  // Tanpa itu: daftar tiga level untuk pilihan penanda Master/Rekening.
  const rows = url.searchParams.get('semua') === '1'
    ? await daftarIndikatorRenaksiRollup(parsed.data)
    : await daftarIndikatorRenaksi(parsed.data);
  return NextResponse.json({ ok: true, rows });
}
