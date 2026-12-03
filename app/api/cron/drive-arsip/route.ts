// POST /api/cron/drive-arsip — rapikan arsip lampiran: satu folder per catatan di Drive terpusat
// (docs/konsep/bba/CONCEPT-bba-penawaran-master.md §5). Jadwal: tiap 6 menit (crontab / Task Scheduler kantor — BUKAN vercel.json).
// Auth: `Authorization: Bearer ${CRON_SECRET}`. Satu perapi pada satu waktu (kunci NOWAIT); ≤ 200 tulisan Drive per putaran,
// berkas lama ikut bertahap. SENGAJA tidak memeriksa sakelar maintenance: sakelar menutup pintu PEMAKAI (alasan sama dengan bba-drive).
import { NextRequest, NextResponse } from 'next/server'
import { writeAuditLog } from '@/lib/security/auditlog'
import { verifyCronSecret } from '@/lib/security/cron-auth'
import { denganDenyut } from '@/lib/admin/denyut-cron'
import { rapikanArsip, segarkanAksesFolder } from '@/lib/data/arsip-folder'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function POST(req: NextRequest) {
  const auth = verifyCronSecret(req.headers.get('authorization'))
  if (!auth.ok) return NextResponse.json({ ok: false, message: auth.message }, { status: auth.status })
  // K1: tanda hidup ditulis sesudah rahasia diperiksa — permintaan tanpa rahasia tidak menulis apa pun.
  return denganDenyut('drive-arsip', () => kerjakan(req))
}

async function kerjakan(req: NextRequest) {
  try {
    const h = await rapikanArsip()
    // Daftar akun yang punya akses Google ke folder arsip (tombol "Buka folder Drive"). Gagal dibaca = daftar lama dipakai.
    if (h.status === 'selesai') await segarkanAksesFolder().catch(e => console.error('[cron drive-arsip] akses', e))
    // Dicatat hanya bila ada yang dipindah/dibuat/gagal — 144 putaran sehari yang tidak melakukan apa pun bukan jejak berguna.
    if (h.status === 'selesai' && (h.langkah || h.galat.length)) {
      await writeAuditLog({ req, eventType: 'DRIVE_ARSIP_RAPIKAN', username: 'cron',
        detail: `Rapikan arsip lampiran: ${h.dipindah} berkas dipindah, ${h.folder} folder dibuat, ${h.pintasan} pintasan${h.sisa ? ' (berlanjut putaran berikutnya)' : ''}${h.galat.length ? `; ${h.galat.length} gagal — ${h.galat.slice(0, 3).join(' · ')}` : ''}`.slice(0, 1000) })
    }
    return NextResponse.json({ ok: true, ...h })
  } catch (e) {
    console.error('[cron drive-arsip]', e)
    return NextResponse.json({ ok: false, message: 'Gagal merapikan arsip lampiran' }, { status: 500 })
  }
}
