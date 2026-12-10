import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { writeAuditLog } from '@/lib/security/auditlog';
import { bbaRateLimit } from '@/lib/data/buku-besar-aset-schemas';
import { bukuRencanaBuffer, bukuPenawaranBuffer } from '@/lib/data/bba-laporan';
import { LEMBAR_BUKU } from '@/lib/bba/laporan-excel';
import { guard, tolakKecualiLihat } from '../_guard';

// "BBA {tahun} — Rencana s.d. Pengadaan.xlsx" (docs/konsep/bba/CONCEPT-bba-revamp-alur.md §5B.1) dan, dengan `berkas=penawaran`,
// "BBA — Penawaran Rekanan.xlsx" (CONCEPT-bba-penawaran-master §2) — penyusun yang SAMA dengan salinan Drive. `lembar` = lembar
// yang aktif saat dibuka (menu tempat tombolnya ditekan). Izin = LIHAT bagian berkasnya: Rencana, atau Penawaran.
export const runtime = 'nodejs';
const Q = z.object({
  tahun:          z.coerce.number().int().min(2020).max(2100),
  lembar:         z.enum(LEMBAR_BUKU).default('Ringkasan'),
  kategori:       z.string().trim().max(100).optional(),
  jenis_kategori: z.string().trim().max(255).optional(),
  kelompok:       z.string().trim().max(128).optional(),
});
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export async function GET(req: NextRequest) {
  const g = await guard();
  if (!g.ok) return g.res;
  const sp = new URL(req.url).searchParams;
  const penawaran = sp.get('berkas') === 'penawaran';
  const ditolak = await tolakKecualiLihat(g.session, penawaran ? 'penawaran' : 'rencana'); if (ditolak) return ditolak;
  if (penawaran) {
    const limited = await bbaRateLimit(g.session.userId, 'unduh', 30); if (limited) return limited;
    const { buffer, nama } = await bukuPenawaranBuffer();
    await writeAuditLog({ req, eventType: 'BBA_UNDUH', userId: g.session.userId, username: g.session.username, detail: `BBA unduh ${nama}` });
    return new NextResponse(new Uint8Array(buffer), { headers: {
      'Content-Type': XLSX,
      'Content-Disposition': `attachment; filename="BBA-Penawaran-Rekanan.xlsx"; filename*=UTF-8''${encodeURIComponent(nama)}`,
    } });
  }
  const p = Q.safeParse({
    tahun: sp.get('tahun') ?? undefined,
    lembar: sp.get('lembar') ?? undefined,
    kategori: sp.get('kategori') || undefined,
    jenis_kategori: sp.get('jenis_kategori') || undefined,
    kelompok: sp.get('kelompok') || undefined,
  });
  if (!p.success) return NextResponse.json({ ok: false, message: 'Parameter tidak valid' }, { status: 400 });
  const limited = await bbaRateLimit(g.session.userId, 'unduh', 30); if (limited) return limited;
  const { buffer, nama } = await bukuRencanaBuffer(p.data.tahun, p.data.lembar, {
    kategori: p.data.kategori,
    jenis_kategori: p.data.jenis_kategori,
    kelompok: p.data.kelompok,
  });
  await writeAuditLog({ req, eventType: 'BBA_UNDUH', userId: g.session.userId, username: g.session.username, detail: `BBA unduh ${nama}` });
  return new NextResponse(new Uint8Array(buffer), { headers: {
    'Content-Type': XLSX,
    'Content-Disposition': `attachment; filename="BBA-${p.data.tahun}-Rencana-sd-Pengadaan.xlsx"; filename*=UTF-8''${encodeURIComponent(nama)}`,
  } });
}
