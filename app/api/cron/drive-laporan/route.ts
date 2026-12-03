// POST /api/cron/drive-laporan — salinan otomatis laporan modul (Excel/Word) ke "08 Laporan Modul" di Drive terpusat
// (docs/konsep/sistem/CONCEPT-drive-laporan-modul.md). Jadwal: tiap 10 menit (Task Scheduler kantor — BUKAN vercel.json).
// Auth: `Authorization: Bearer ${CRON_SECRET}`. Satu pengirim pada satu waktu (kunci NOWAIT). Hanya modul yang dinyalakan
// di Admin Panel → Drive & Backup. SENGAJA tidak memeriksa sakelar maintenance: sakelar menutup pintu PEMAKAI (alasan sama
// dengan bba-drive & drive-arsip).
import { NextRequest, NextResponse } from 'next/server'
import { writeAuditLog } from '@/lib/security/auditlog'
import { verifyCronSecret } from '@/lib/security/cron-auth'
import { denganDenyut } from '@/lib/admin/denyut-cron'
import { kirimLaporanModul } from '@/lib/data/laporan-drive'
import { ringkasKirimLaporan } from '@/lib/shared/laporan-drive'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function POST(req: NextRequest) {
  const auth = verifyCronSecret(req.headers.get('authorization'))
  if (!auth.ok) return NextResponse.json({ ok: false, message: auth.message }, { status: auth.status })
  // K1: tanda hidup ditulis sesudah rahasia diperiksa — permintaan tanpa rahasia tidak menulis apa pun.
  return denganDenyut('drive-laporan', () => kerjakan(req))
}

async function kerjakan(req: NextRequest) {
  try {
    const h = await kirimLaporanModul(false)
    // Dicatat hanya bila ada yang dikirim/dipindah/gagal — 144 putaran sehari yang tidak melakukan apa pun bukan jejak berguna.
    if (h.status === 'selesai' && (h.dikirim.length || h.dipindah.length || h.galat.length)) {
      await writeAuditLog({ req, eventType: 'DRIVE_LAPORAN_KIRIM', username: 'cron', detail: ringkasKirimLaporan(h, 'cron') })
    }
    return NextResponse.json({ ok: true, ...h })
  } catch (e) {
    console.error('[cron drive-laporan]', e)
    return NextResponse.json({ ok: false, message: 'Gagal menyalin laporan modul ke Drive' }, { status: 500 })
  }
}
