// app/api/perjanjian-kinerja/dokumen/[id]/banding-murni/route.ts — banding PK Murni ↔ Perubahan (butir 13).
import { NextRequest, NextResponse } from 'next/server';
import { sql, safeInt } from '@/lib/data/db';
import { getSession } from '@/lib/security/auth';
import { pkRateLimit } from '@/lib/data/pk-schemas';
import { bandingMurniPerubahan, kalimatRingkasBanding, barisTampilBanding } from '@/lib/pk/banding-murni-perubahan';
import { bolehLihatSalahSatu, forbidden, pkMati } from '../../../_guard';

export const dynamic = 'force-dynamic';

interface Dok { id: number; tahun: string; jenis_pk: 'MURNI' | 'PERUBAHAN'; unit_pertama: string; status: string }

async function muatIsi(id: number) {
  const lampiran = await sql`
    SELECT level, program, kegiatan, subkegiatan, uraian, indikator, target, satuan
    FROM pk_dokumen_lampiran WHERE dokumen_id = ${id} ORDER BY urutan, id
  ` as { level: string; program: string | null; kegiatan: string | null; subkegiatan: string | null; uraian: string; indikator: string | null; target: string | null; satuan: string | null }[];
  const anggaran = await sql`
    SELECT level, program, kegiatan, subkegiatan, uraian, keterangan_sumber, nominal
    FROM pk_dokumen_anggaran WHERE dokumen_id = ${id} ORDER BY urutan, id
  ` as { level?: string; program: string | null; kegiatan: string | null; subkegiatan: string | null; uraian: string; keterangan_sumber: string | null; nominal: number | string | null }[];
  return { lampiran, anggaran };
}

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ ok: false, message: 'Unauthorized' }, { status: 401 });
  const mati = await pkMati(session.role);
  if (mati) return mati;
  if (!(await bolehLihatSalahSatu(session.userId, session.role, ['beranda', 'form', 'riwayat']))) return forbidden();
  const limited = await pkRateLimit(session.userId, 'banding-murni', 30);
  if (limited) return limited;

  const id = safeInt((await params).id, 0);
  if (!id) return NextResponse.json({ ok: false, message: 'ID tidak valid' }, { status: 400 });
  const docs = await sql`SELECT id, tahun, jenis_pk, unit_pertama, status FROM pk_dokumen WHERE id = ${id} LIMIT 1` as Dok[];
  const dok = docs[0];
  if (!dok) return NextResponse.json({ ok: false, message: 'Dokumen tidak ditemukan' }, { status: 404 });
  if (dok.jenis_pk !== 'PERUBAHAN') {
    return NextResponse.json({ ok: false, message: 'Banding dengan Murni hanya untuk dokumen PK Perubahan.' }, { status: 400 });
  }
  const murniRows = await sql`
    SELECT id, tahun, jenis_pk, unit_pertama, status FROM pk_dokumen
    WHERE tahun = ${dok.tahun} AND jenis_pk = 'MURNI' AND unit_pertama = ${dok.unit_pertama} AND status = 'FINAL'
    ORDER BY id DESC LIMIT 1
  ` as Dok[];
  const murni = murniRows[0];
  if (!murni) {
    return NextResponse.json({ ok: false, code: 'TANPA_MURNI', message: 'Tidak ada PK Murni tahun ini' }, { status: 404 });
  }
  const [isiMurni, isiUbah] = await Promise.all([muatIsi(murni.id), muatIsi(dok.id)]);
  const hasil = bandingMurniPerubahan(isiMurni, isiUbah);
  return NextResponse.json({
    ok: true, murni: { id: murni.id }, perubahan: { id: dok.id },
    hasil, ringkas: kalimatRingkasBanding(hasil), baris: barisTampilBanding(hasil),
  });
}
