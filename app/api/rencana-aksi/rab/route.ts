// app/api/rencana-aksi/rab/route.ts — RAB sub kegiatan (docs/konsep/renaksi/CONCEPT-renaksi-rab.md §6).
//   GET    ?tahun=            daftar dokumen setahun
//   GET    ?tahun=&id=        satu dokumen + barisnya
//   GET    ?tahun=&semua=1    semua dokumen + barisnya (bahan Rekap RAB)
//   GET    ?tahun=&direktur=1 Direktur tahun itu dari Master Pejabat PK (tanda tangan unduhan) — hanya dia
//   GET    ?tahun=&acuan=id   uraian · satuan · harga terakhir dari dokumen lain (saran & pembanding harga)
//   GET    ?kode=a&kode=b     kode rekening yang TIDAK ada di Master Akun (tanda kecil di editor)
//   GET    ?rekening=teks     saran kode rekening dari Master Akun (kode + uraian saja)
//   POST   buat dokumen · PUT simpan (hapus-tulis-ulang baris, ber-angka-kunci) · DELETE hapus dokumen draf
import { NextRequest, NextResponse } from 'next/server';
import { writeAuditLog } from '@/lib/security/auditlog';
import { TahunSchema, rencanaAksiRateLimit } from '@/lib/data/rencana-aksi-schemas';
import { BuatRabSchema, HapusRabSchema, SimpanRabSchema } from '@/lib/data/renaksi-rab-schemas';
import { RabError, acuanHarga, bacaRab, bacaSemuaRab, buatRab, daftarRab, direkturPk, hapusRab, rekeningDiLuarMaster, saranRekening, simpanRab } from '@/lib/data/renaksi-rab';
import { guard, tolakKecualiEdit, tolakKecualiLihat } from '../_guard';

export const dynamic = 'force-dynamic';

const rupiah = (n: number) => `Rp ${n.toLocaleString('id-ID')}`;

function jawabGalat(e: unknown, label: string): NextResponse {
  if (e instanceof RabError) {
    return NextResponse.json({ ok: false, error: e.message, code: e.kode, ...e.data }, { status: e.status });
  }
  console.error(label, e);
  return NextResponse.json({ ok: false, error: 'Server error' }, { status: 500 });
}

export async function GET(req: NextRequest) {
  const g = await guard();
  if (!g.ok) return g.res;
  const tolakMenu = await tolakKecualiLihat(g.session, 'rab'); if (tolakMenu) return tolakMenu;

  const sp = new URL(req.url).searchParams;
  try {
    const cari = sp.get('rekening');
    if (cari !== null) {
      const teks = cari.trim().slice(0, 64);
      return NextResponse.json({ ok: true, saran: teks.length >= 2 ? await saranRekening(teks) : [] });
    }
    if (sp.get('kode') !== null) {
      const kode = sp.getAll('kode').map(k => k.trim().slice(0, 64)).filter(Boolean).slice(0, 300);
      return NextResponse.json({ ok: true, asing: await rekeningDiLuarMaster(kode) });
    }
    const tahun = TahunSchema.safeParse(sp.get('tahun'));
    if (!tahun.success) return NextResponse.json({ ok: false, error: 'Tahun tidak valid' }, { status: 400 });
    if (sp.get('acuan') !== null) {
      const kecuali = Number(sp.get('acuan'));
      return NextResponse.json({ ok: true, acuan: await acuanHarga(tahun.data, Number.isInteger(kecuali) && kecuali > 0 ? kecuali : 0) });
    }
    if (sp.get('id') !== null) {
      const id = Number(sp.get('id'));
      if (!Number.isInteger(id) || id <= 0) return NextResponse.json({ ok: false, error: 'id tidak valid' }, { status: 400 });
      const isi = await bacaRab(tahun.data, id);
      if (!isi) return NextResponse.json({ ok: false, error: 'Dokumen RAB tidak ditemukan', code: 'TIDAK_ADA' }, { status: 404 });
      return NextResponse.json({ ok: true, ...isi });
    }
    if (sp.get('direktur') !== null) return NextResponse.json({ ok: true, direktur: await direkturPk(tahun.data) });
    if (sp.get('semua') !== null) {
      const limited = await rencanaAksiRateLimit(g.session.userId, 'rab-rekap', 20);
      if (limited) return limited;
      const { dokumen, baris } = await bacaSemuaRab(tahun.data);
      return NextResponse.json({ ok: true, dokumen, baris: Object.fromEntries(baris) });
    }
    return NextResponse.json({ ok: true, data: await daftarRab(tahun.data) });
  } catch (e) {
    return jawabGalat(e, '[RA RAB GET]');
  }
}

export async function POST(req: NextRequest) {
  const g = await guard();
  if (!g.ok) return g.res;
  const tolakMenu = await tolakKecualiEdit(g.session, 'rab'); if (tolakMenu) return tolakMenu;
  const limited = await rencanaAksiRateLimit(g.session.userId, 'rab-buat', 20);
  if (limited) return limited;

  const parsed = BuatRabSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'Data tidak valid: ' + parsed.error.issues[0].message }, { status: 400 });
  }
  try {
    const id = await buatRab(parsed.data, g.session.userId);
    const d = parsed.data;
    await writeAuditLog({
      req, eventType: 'RA_RAB_SIMPAN', userId: g.session.userId, username: g.session.username,
      detail: `Buat dokumen RAB ${d.tahun} #${id}: ${d.sub_kegiatan}${d.judul.trim() ? ` — ${d.judul.trim()}` : ''} (${d.jenis === 'PERUBAHAN' ? 'perubahan' : 'murni'})`,
    });
    return NextResponse.json({ ok: true, id });
  } catch (e) {
    return jawabGalat(e, '[RA RAB POST]');
  }
}

export async function PUT(req: NextRequest) {
  const g = await guard();
  if (!g.ok) return g.res;
  const tolakMenu = await tolakKecualiEdit(g.session, 'rab'); if (tolakMenu) return tolakMenu;
  const limited = await rencanaAksiRateLimit(g.session.userId, 'rab-simpan', 30);
  if (limited) return limited;

  const parsed = SimpanRabSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    const i = parsed.error.issues[0];
    const baris = i.path[0] === 'baris' && typeof i.path[1] === 'number' ? `Baris ${i.path[1] + 1}: ` : '';
    return NextResponse.json({ ok: false, error: `Data tidak valid. ${baris}${i.message}` }, { status: 400 });
  }
  try {
    const hasil = await simpanRab(parsed.data, g.session.userId);
    if (hasil.berubah) {
      await writeAuditLog({
        req, eventType: 'RA_RAB_SIMPAN', userId: g.session.userId, username: g.session.username,
        detail: `Simpan dokumen RAB ${parsed.data.tahun} #${parsed.data.id}: ${hasil.barisLama} → ${hasil.barisBaru} baris, total ${rupiah(hasil.total)}`
          + (parsed.data.force ? ' — baris berkurang banyak, dinyatakan sengaja' : ''),
      });
    }
    return NextResponse.json({ ok: true, ...hasil });
  } catch (e) {
    return jawabGalat(e, '[RA RAB PUT]');
  }
}

export async function DELETE(req: NextRequest) {
  const g = await guard();
  if (!g.ok) return g.res;
  const tolakMenu = await tolakKecualiEdit(g.session, 'rab'); if (tolakMenu) return tolakMenu;
  const limited = await rencanaAksiRateLimit(g.session.userId, 'rab-hapus', 20);
  if (limited) return limited;

  const parsed = HapusRabSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false, error: 'Data tidak valid' }, { status: 400 });
  try {
    const { label, baris } = await hapusRab(parsed.data.tahun, parsed.data.id, parsed.data.expected_version);
    await writeAuditLog({
      req, eventType: 'RA_RAB_HAPUS', userId: g.session.userId, username: g.session.username,
      detail: `Hapus dokumen RAB ${parsed.data.tahun} #${parsed.data.id}: ${label} (${baris} baris)`,
    });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return jawabGalat(e, '[RA RAB DELETE]');
  }
}
