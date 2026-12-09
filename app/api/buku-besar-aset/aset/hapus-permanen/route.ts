import { NextRequest, NextResponse } from 'next/server';
import { writeAuditLog } from '@/lib/security/auditlog';
import { bbaRateLimit } from '@/lib/data/buku-besar-aset-schemas';
import { HapusPermanenSchema, SaringanHapusSchema } from '@/lib/data/bba-aset-schemas';
import { daftarHapus, pratinjauHapus, hapusPermanen, HapusPermanenError } from '@/lib/data/bba-hapus-permanen';
import { BuktiCadanganError, buktiMasihBerlaku } from '@/lib/data/bba-bukti';
import { bolehBatalkanFinal } from '@/lib/constants';
import { guard, tolakKecualiEdit, type GuardedSession } from '../../_guard';

// Hapus permanen register Buku Aset (docs/konsep/bba/CONCEPT-bba-buku-aset.md §24.3) — halaman Pengaturan.
// Khusus Admin (`bolehBatalkanFinal`), diperiksa di sini DAN di data layer; bukan izin menu, jadi tidak bisa
// dibuka lewat matriks Admin Panel. Jejaknya audit `BBA_ASET_HAPUS_PERMANEN`, karena barisnya sudah tiada.
//   GET  ?golongan=&tahun=&status=&asal=&berkas=&q=  — daftar + ringkasan yang cocok saringan.
//   POST { step: 'pratinjau', sasaran }              — jumlah, nilai, dan akibatnya; tidak menulis.
//   POST { step: 'hapus', sasaran, alasan, jumlah_diketik, lepas_tautan }

export const dynamic = 'force-dynamic';

const tolakBukanAdmin = (s: GuardedSession) => bolehBatalkanFinal(s.role) ? null
  : NextResponse.json({ ok: false, code: 'KHUSUS_ADMIN', message: 'Hapus permanen data Buku Aset hanya oleh Admin.' }, { status: 403 });

export async function GET(req: NextRequest) {
  const g = await guard();
  if (!g.ok) return g.res;
  const bukan = tolakBukanAdmin(g.session); if (bukan) return bukan;
  const ditolak = await tolakKecualiEdit(g.session, 'aset'); if (ditolak) return ditolak;
  const p = SaringanHapusSchema.safeParse(Object.fromEntries([...new URL(req.url).searchParams].filter(([, v]) => v !== '')));
  if (!p.success) return NextResponse.json({ ok: false, message: 'Saringan tidak valid: ' + p.error.issues[0].message }, { status: 400 });
  const [daftar, cadangan] = await Promise.all([daftarHapus(p.data), buktiMasihBerlaku(g.session.userId)]);
  return NextResponse.json({ ok: true, ...daftar, cadangan });
}

export async function POST(req: NextRequest) {
  const g = await guard();
  if (!g.ok) return g.res;
  const bukan = tolakBukanAdmin(g.session); if (bukan) return bukan;
  const ditolak = await tolakKecualiEdit(g.session, 'aset'); if (ditolak) return ditolak;
  const limited = await bbaRateLimit(g.session.userId, 'aset-hapus-permanen', 30); if (limited) return limited;
  const p = HapusPermanenSchema.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ ok: false, message: 'Data tidak valid: ' + p.error.issues[0].message }, { status: 400 });

  if (p.data.step === 'pratinjau') return NextResponse.json({ ok: true, ringkas: await pratinjauHapus(p.data.sasaran) });

  try {
    const h = await hapusPermanen(p.data, g.session.userId, g.session.role);
    const sasaran = 'ids' in p.data.sasaran ? `${p.data.sasaran.ids.length} register dicentang` : `saringan ${JSON.stringify(p.data.sasaran.saringan)}`;
    await writeAuditLog({
      req, eventType: 'BBA_ASET_HAPUS_PERMANEN', userId: g.session.userId, username: g.session.username,
      detail: (`BBA hapus permanen ${h.ringkas.jumlah} register (${h.ringkas.perGolongan.map(x => `${x.golongan}:${x.jumlah}`).join(' ')}) nilai ${Math.round(h.ringkas.nilai)}`
        + ` · id ${h.idAwal}–${h.idAkhir} · ${sasaran} · dari penerimaan ${h.ringkas.dariPenerimaan} · sudah ber-SK ${h.ringkas.dihapusSk}`
        + ` · lepas sasaran ${h.lepasSasaran} gedung ${h.lepasGedung} · alasan: ${p.data.alasan}`).slice(0, 4000),
    });
    return NextResponse.json({ ok: true, dihapus: h.ringkas.jumlah, lepasSasaran: h.lepasSasaran, lepasGedung: h.lepasGedung });
  } catch (err) {
    if (err instanceof BuktiCadanganError) return NextResponse.json({ ok: false, code: err.kode, message: err.message }, { status: 409 });
    if (err instanceof HapusPermanenError) {
      const status = err.kode === 'KHUSUS_ADMIN' ? 403 : err.kode === 'ALASAN' || err.kode === 'KOSONG' ? 400 : 409;
      return NextResponse.json({ ok: false, code: err.kode, message: err.message, ringkas: err.ringkas }, { status });
    }
    throw err;
  }
}
