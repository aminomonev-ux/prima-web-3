// GET /api/auth/pemeliharaan — ditanya tiap tab PRIMA ±30 detik: ada hitung mundur keluar otomatis?
//
// SENGAJA tidak memperpanjang sesi (tanpa createToken / last_active): kalau memperpanjang, komputer
// yang ditinggal dengan tab terbuka tidak akan pernah kena batas idle 60 menit.
// Konsep: docs/konsep/sistem/CONCEPT-pemeliharaan-keluar.md
import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { getSession, COOKIE_NAME } from '@/lib/security/auth';
import { checkRateLimit } from '@/lib/security/ratelimit';
import { alasanSesiDitolak, statusTabSesi } from '@/lib/security/jadwal-keluar-data';
import { merahSistem } from '@/lib/admin/kesehatan-sistem';
import { hitungInsidenBaru } from '@/lib/admin/penjaga-data';
import { PERAN_TEMBUS_SAKELAR } from '@/lib/security/guard';
import { bacaJadwalBeku, jatuhTempo, statusBekuTab } from '@/lib/security/pembekuan';
import { terapkanPembekuan } from '@/lib/security/pembekuan-data';

export const dynamic = 'force-dynamic';

export async function GET() {
  const token = (await cookies()).get(COOKIE_NAME)?.value;
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ ok: false, message: 'Sesi berakhir', alasan: await alasanSesiDitolak(token) }, { status: 401 });
  }
  // Beberapa tab × tiap 30 detik + tiap tab kembali dibuka.
  const rl = await checkRateLimit(`pemeliharaan:${session.userId}`, 60, 60);
  if (!rl.allowed) {
    return new NextResponse(null, { status: 429, headers: { 'Retry-After': String(rl.resetIn) } });
  }
  // Pusat Kendali §5.3 — lencana Kesehatan Sistem menumpang tanya ini (tanpa koneksi baru), khusus SUPER_ADMIN.
  // Hitungannya di-cache per proses; sekalian membunyikan lonceng untuk temuan merah.
  // Tahap 7: dugaan Penjaga berstatus BARU (semua & Tinggi ke atas) ikut di jawaban yang sama.
  let kabar = {};
  if (session.role === 'SUPER_ADMIN') {
    const [merah, ins] = await Promise.all([merahSistem(), hitungInsidenBaru()]);
    kabar = { pemeriksaan_merah: merah, ...(ins ? { insiden_baru: ins.baru, insiden_baru_tinggi: ins.baruTinggi } : {}) };
  }
  if (!session.sessionId) return NextResponse.json({ ok: true, aktif: false, ...kabar });
  const { status, sekarang, beku: bekuMentah } = await statusTabSesi(session.sessionId);
  // Tahap 8 — "hentikan penyimpanan": tab ini sekaligus pemicu peralihannya (batas/tenggat). Hanya bila jatuh tempo
  // ada transaksi; selebihnya jadwal dibaca dari kueri sesi di atas. Gagal menerapkan = tetap menjawab hitung mundur.
  let jadwalBeku = bacaJadwalBeku(bekuMentah), kiniBeku = sekarang;
  if (jatuhTempo(jadwalBeku, sekarang)) {
    try { ({ jadwal: jadwalBeku, sekarang: kiniBeku } = await terapkanPembekuan()); }
    catch (e) { console.error('[pemeliharaan] peralihan penghentian penyimpanan gagal', e); }
  }
  const beku = { ...statusBekuTab(jadwalBeku, kiniBeku), tembus: PERAN_TEMBUS_SAKELAR.includes(session.role) };
  return NextResponse.json({ ok: true, ...status, beku, ...kabar });
}
