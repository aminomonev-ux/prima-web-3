// app/api/blud/realisasi/pagu/route.ts — pohon anggaran + pagu efektif + serapan.
// Konsep: docs/konsep/blud/CONCEPT-blud-realisasi.md §2.1, §7.2
//
// Dipakai pemilih baris anggaran di Buku Kas dan layar Realisasi.
// Semua kolom turunan dihitung di sini, tidak ada yang disimpan.
//
// ?mode=cap → hanya sidik jari pagu (§4.4 lapis 3). Layar Realisasi memanggilnya
// tiap ~30 detik; memuat ulang seluruh pohon sesering itu jelas mubazir.
import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/lib/security/auth'
import { getPaguCap } from '@/lib/blud/pagu'
import { bacaPaguRealisasi } from '@/lib/blud/pagu-realisasi'
import { bludRateLimit, TahunSchema } from '@/lib/blud/schemas'
import { bolehLihatSalahSatu, forbidden, unauthorized, realisasiMati } from '../_guard'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const session = await getSession()
  if (!session) return unauthorized()

  const mati = await realisasiMati(session.role)
  if (mati) return mati
  // Pagu tampil di layar Buku Kas DAN Realisasi — cukup salah satunya terbuka.
  if (!(await bolehLihatSalahSatu(session.userId, session.role, ['buku-kas', 'realisasi']))) return forbidden()

  // Jalur `?mode=cap` memang murah, tapi jalur penuhnya baca terberat di modul —
  // pagarnya dipasang di pintu, bukan dipilih per-mode.
  const limited = await bludRateLimit(session.userId, 'view-pagu', 60)
  if (limited) return limited

  const { searchParams } = new URL(req.url)
  const parsed = TahunSchema.safeParse(searchParams.get('tahun'))
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'Tahun anggaran tidak dikenali. Pilih tahun antara 2000 dan 2100.' }, { status: 400 })
  }
  const tahun = parsed.data
  const bulanRaw = searchParams.get('bulan') ?? searchParams.get('sampai_bulan')
  const bulanNum = bulanRaw ? Number(bulanRaw) : NaN
  const bulan = Number.isInteger(bulanNum) && bulanNum >= 1 && bulanNum <= 12 ? bulanNum : null

  try {
    if (searchParams.get('mode') === 'cap') {
      return NextResponse.json({ ok: true, cap: await getPaguCap(tahun) })
    }

    const { data, pagu_sumber, di_luar_pagu } = await bacaPaguRealisasi(tahun, bulan)
    return NextResponse.json({ ok: true, data, tahun, bulan, pagu_sumber, di_luar_pagu })
  } catch (err) {
    console.error('[API /blud/realisasi/pagu GET]', err)
    return NextResponse.json({ ok: false, error: 'Ada gangguan di server. Coba lagi sebentar lagi.' }, { status: 500 })
  }
}
