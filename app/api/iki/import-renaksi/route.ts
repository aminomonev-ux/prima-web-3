// app/api/iki/import-renaksi/route.ts
// Tarik referensi dari aplikasi Rencana Aksi (tabel `rencana_aksi`) untuk prefill
// grup RHK di editor IKI. Pola sejajar PK import-renaksi (sumber sama).
// Mapping (docs/konsep/iki/CONCEPT-iki.md §4.1):
//   RHK diintervensi ← level 'sasaran' · RHK ← outcome_* (fallback nama)
//   aspek_b ← jenis (enum identik) · Target Tahunan ← fmtTarget(target_tahunan, satuan)
//   Target TW I-IV ← q1..q4_target
import { NextRequest, NextResponse } from 'next/server';
import { writeAuditLog } from '@/lib/security/auditlog';
import { bacaRenaksiUntukIki } from '@/lib/data/iki-renaksi';
import { ImportRenaksiQuerySchema, ikiRateLimit } from '@/lib/data/iki-schemas';
import { guard } from '../_guard';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const g = await guard();
  if (!g.ok) return g.res;
  // `pantau=1` = editor DRAFT memeriksa "Rencana Aksi berubah" tiap dibuka
  // (docs/konsep/renaksi/CONCEPT-renaksi-terhubung.md §6): bacaan yang sama, tanpa jejak audit per buka.
  const pantau = new URL(req.url).searchParams.get('pantau') === '1';
  const limited = await ikiRateLimit(g.session.userId, pantau ? 'pantau-renaksi' : 'import-renaksi', pantau ? 60 : 10);
  if (limited) return limited;

  const tahunRaw = new URL(req.url).searchParams.get('tahun') ?? '';
  const parsed = ImportRenaksiQuerySchema.safeParse({ tahun: tahunRaw });
  if (!parsed.success) {
    return NextResponse.json({ ok: false, message: 'Parameter tahun tidak valid' }, { status: 400 });
  }
  const tahun = parsed.data.tahun;
  const rows = await bacaRenaksiUntukIki(tahun);

  if (pantau) return NextResponse.json({ ok: true, tahun, rows });
  await writeAuditLog({
    req, eventType: 'IKI_IMPORT_RENAKSI', userId: g.session.userId, username: g.session.username,
    detail: `Fetch import Renaksi IKI tahun ${tahun}: ${rows.length} baris`,
  });
  return NextResponse.json({ ok: true, tahun, rows });
}
