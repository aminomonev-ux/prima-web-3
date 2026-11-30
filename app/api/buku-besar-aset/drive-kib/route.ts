import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { writeAuditLog } from '@/lib/security/auditlog';
import { bbaRateLimit } from '@/lib/data/buku-besar-aset-schemas';
import { unduhKibDrive, timpaKibDrive, TinjauanDriveError } from '@/lib/data/bba-drive-balik';
import { kirimLaporanKeDrive } from '@/lib/data/bba-laporan';
import { NAMA_BERKAS_KIB_DRIVE } from '@/lib/bba/laporan-excel';
import { guard, tolakKecualiEdit, tolakKecualiLihat } from '../_guard';

// Berkas "BBA — Buku Aset (KIB).xlsx" yang disunting di Google Drive (docs/konsep/bba/CONCEPT-bba-penawaran-master.md §4 #1).
// Isinya tidak dibawa balik (sumber KIB = impor sistem aset provinsi). Selama ditahan, salinan otomatis tidak menimpanya.
//   GET  — unduh versi Drive yang menahan (izin LIHAT Buku Aset).
//   POST — "Timpa dengan versi PRIMA" (izin EDIT Buku Aset, keputusan pemilik: semua pemegang EDIT), lalu langsung dikirim.
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const TimpaSchema = z.object({ revisi: z.string().min(1).max(255) });
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

const galat = (err: unknown) => {
  if (err instanceof TinjauanDriveError) return NextResponse.json({ ok: false, code: err.code, message: err.message }, { status: 409 });
  throw err;
};

export async function GET(req: NextRequest) {
  const g = await guard();
  if (!g.ok) return g.res;
  const ditolak = await tolakKecualiLihat(g.session, 'aset'); if (ditolak) return ditolak;
  const limited = await bbaRateLimit(g.session.userId, 'drive-kib-unduh', 20); if (limited) return limited;
  try {
    const { buf, luar, revisiHilang } = await unduhKibDrive();
    const nama = NAMA_BERKAS_KIB_DRIVE.replace(/\.xlsx$/, ' — versi Drive.xlsx');
    await writeAuditLog({ req, eventType: 'BBA_UNDUH', userId: g.session.userId, username: g.session.username,
      detail: `BBA unduh ${nama} (diubah oleh "${(luar.oleh ?? '?').slice(0, 80)}" ${luar.pada ?? ''}${revisiHilang ? ', revisi dipangkas Drive — versi terbaru' : ''})` });
    return new NextResponse(new Uint8Array(buf), { headers: {
      'Content-Type': XLSX,
      'Content-Disposition': `attachment; filename="BBA-Buku-Aset-KIB-versi-Drive.xlsx"; filename*=UTF-8''${encodeURIComponent(nama)}`,
    } });
  } catch (err) { return galat(err); }
}

export async function POST(req: NextRequest) {
  const g = await guard();
  if (!g.ok) return g.res;
  const ditolak = await tolakKecualiEdit(g.session, 'aset'); if (ditolak) return ditolak;
  const limited = await bbaRateLimit(g.session.userId, 'drive-kib-timpa', 10); if (limited) return limited;
  const p = TimpaSchema.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ ok: false, message: 'Data tidak valid: ' + p.error.issues[0].message }, { status: 400 });
  try {
    const luar = await timpaKibDrive(p.data.revisi);
    await writeAuditLog({ req, eventType: 'BBA_DRIVE_BALIK', userId: g.session.userId, username: g.session.username,
      detail: `BBA berkas KIB versi Drive DITIMPA versi PRIMA — revisi ${luar.revisi.slice(-12)} oleh "${(luar.oleh ?? '?').slice(0, 80)}" ${luar.pada ?? ''}` });
    // Kirim segera supaya Drive langsung memuat versi PRIMA; gagal di sini tidak membatalkan pelepasan (cron mencoba lagi).
    const h = await kirimLaporanKeDrive(true).catch(() => null);
    return NextResponse.json({ ok: true, terkirim: !!h && h.status === 'selesai' && h.dikirim.includes(NAMA_BERKAS_KIB_DRIVE) });
  } catch (err) { return galat(err); }
}
