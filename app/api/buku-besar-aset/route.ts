import { NextRequest, NextResponse } from 'next/server';
import { writeAuditLog } from '@/lib/security/auditlog';
import {
  BbaQuerySchema, BbaCreateSchema, BbaUpdateSchema, BbaDeleteSchema, BbaDetailSchema, bbaRateLimit,
} from '@/lib/data/buku-besar-aset-schemas';
import {
  listAset, getAsetKpi, getAsetDetail, createAset, updateAset, deleteAset, hitungTanpaKelompok,
  BbaVersionConflictError, BbaNotFoundError, BbaUsulanLockedError,
  BbaRealisasiRangeError, BbaStatusMismatchError, BbaBerkasTidakDikenalError, BbaBarangTidakDikenalError,
  BbaRiwayatTerkunciError, BbaReferensiBekuError, BbaSasaranBekuError, BbaSasaranTidakDikenalError,
  BbaKategoriTidakDikenalError, BbaKategoriBekuError,
} from '@/lib/data/buku-besar-aset';
import { guard, tolakKecualiEdit } from './_guard';

const ketBarang = (d: { barang_id?: number | null; barang_baru?: string | null }) =>
  d.barang_baru ? ` barang_baru="${d.barang_baru.slice(0, 40)}"` : d.barang_id !== undefined ? ` barang_id=${d.barang_id}` : '';

export async function GET(req: NextRequest) {
  const g = await guard();
  if (!g.ok) return g.res;
  const { searchParams } = new URL(req.url);
  // ?id= → satu item + referensi + bukti (modal item, §4.4). Muatan segar tiap buka: angka
  // kunci `version` untuk Simpan diambil dari sini, bukan dari baris tabel yang bisa basi (L77).
  if (searchParams.has('id')) {
    const p = BbaDetailSchema.safeParse({ id: searchParams.get('id') });
    if (!p.success) return NextResponse.json({ ok: false, message: 'ID tidak valid' }, { status: 400 });
    const detail = await getAsetDetail(p.data.id);
    if (!detail) return NextResponse.json({ ok: false, message: 'Data aset tidak ditemukan.' }, { status: 404 });
    return NextResponse.json({ ok: true, ...detail });
  }
  const parsed = BbaQuerySchema.safeParse({
    tahun:    searchParams.get('tahun')    ?? undefined,
    status:   searchParams.get('status')   ?? undefined,
    sumber:   searchParams.get('sumber')   ?? undefined,
    kategori:  searchParams.get('kategori')  ?? undefined,
    jenis_kategori: searchParams.get('jenis_kategori') ?? undefined,
    kelompok:  searchParams.get('kelompok')  ?? undefined,
    pj:        searchParams.get('pj')        ?? undefined,
    origin:    searchParams.get('origin')    ?? undefined,
    keputusan: searchParams.get('keputusan') ?? undefined,
    jenis:     searchParams.get('jenis')     ?? undefined,
    anggaran:  searchParams.get('anggaran')  ?? undefined,
    q:         searchParams.get('q')         ?? undefined,
    page:     searchParams.get('page')     ?? undefined,
    limit:    searchParams.get('limit')    ?? undefined,
  });
  if (!parsed.success) return NextResponse.json({ ok: false, message: 'Parameter tidak valid: ' + parsed.error.issues[0].message }, { status: 400 });
  // A1: kpi dihitung SQL atas seluruh data ter-filter, bukan dari page
  const [result, kpi, tanpaKelompok] = await Promise.all([
    listAset(parsed.data), getAsetKpi(parsed.data),
    parsed.data.kelompok ? hitungTanpaKelompok(parsed.data) : Promise.resolve(0),
  ]);
  return NextResponse.json({ ok: true, ...result, kpi, tanpaKelompok });
}

export async function POST(req: NextRequest) {
  const g = await guard();
  if (!g.ok) return g.res;
  const ditolak = await tolakKecualiEdit(g.session, 'rencana'); if (ditolak) return ditolak;
  const limited = await bbaRateLimit(g.session.userId, 'create', 30); if (limited) return limited;
  const raw = await req.json().catch(() => null);
  const parsed = BbaCreateSchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ ok: false, message: 'Data tidak valid: ' + parsed.error.issues[0].message }, { status: 400 });
  let hasil: { id: number; canonical_id: string };
  try {
    hasil = await createAset(parsed.data, g.session.userId);
  } catch (err) {
    if (err instanceof BbaBerkasTidakDikenalError || err instanceof BbaBarangTidakDikenalError || err instanceof BbaSasaranTidakDikenalError || err instanceof BbaKategoriTidakDikenalError) return NextResponse.json({ ok: false, message: err.message }, { status: 400 });
    throw err;
  }
  const { id, canonical_id } = hasil;
  const ref = parsed.data.referensi?.length ? ` referensi=${parsed.data.referensi.length}` : '';
  await writeAuditLog({ req, eventType: 'BBA_CREATE', userId: g.session.userId, username: g.session.username, detail: `BBA create ${canonical_id} (${parsed.data.tahun_anggaran}) ${parsed.data.uraian.slice(0, 60)}${ref}${ketBarang(parsed.data)}` });
  return NextResponse.json({ ok: true, id, canonical_id });
}

export async function PATCH(req: NextRequest) {
  const g = await guard();
  if (!g.ok) return g.res;
  const ditolak = await tolakKecualiEdit(g.session, 'rencana'); if (ditolak) return ditolak;
  const limited = await bbaRateLimit(g.session.userId, 'update', 60); if (limited) return limited;
  const raw = await req.json().catch(() => null);
  const parsed = BbaUpdateSchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ ok: false, message: 'Data tidak valid: ' + parsed.error.issues[0].message }, { status: 400 });
  try {
    await updateAset(parsed.data, g.session.userId);
  } catch (err) {
    if (err instanceof BbaVersionConflictError) return NextResponse.json({ ok: false, code: 'VERSION_CONFLICT', message: err.message }, { status: 409 });
    if (err instanceof BbaUsulanLockedError)    return NextResponse.json({ ok: false, message: err.message }, { status: 400 });
    if (err instanceof BbaRealisasiRangeError)  return NextResponse.json({ ok: false, message: err.message }, { status: 400 });
    if (err instanceof BbaStatusMismatchError)  return NextResponse.json({ ok: false, message: err.message }, { status: 400 });
    if (err instanceof BbaNotFoundError)        return NextResponse.json({ ok: false, message: err.message }, { status: 404 });
    if (err instanceof BbaBerkasTidakDikenalError || err instanceof BbaBarangTidakDikenalError || err instanceof BbaSasaranTidakDikenalError || err instanceof BbaKategoriTidakDikenalError) return NextResponse.json({ ok: false, message: err.message }, { status: 400 });
    if (err instanceof BbaReferensiBekuError)   return NextResponse.json({ ok: false, code: 'REFERENSI_BEKU', message: err.message }, { status: 409 });
    if (err instanceof BbaSasaranBekuError)     return NextResponse.json({ ok: false, code: 'SASARAN_BEKU', message: err.message }, { status: 409 });
    if (err instanceof BbaKategoriBekuError)    return NextResponse.json({ ok: false, code: 'KATEGORI_BEKU', message: err.message }, { status: 409 });
    throw err;
  }
  const ref = parsed.data.referensi !== undefined ? ` referensi=${parsed.data.referensi.length}` : '';
  const sas = parsed.data.aset_sasaran !== undefined ? ` sasaran=${parsed.data.aset_sasaran.length}` : '';
  const jenis = parsed.data.jenis_rencana !== undefined ? ` jenis=${parsed.data.jenis_rencana ?? 'kosong'}` : '';
  await writeAuditLog({ req, eventType: 'BBA_UPDATE', userId: g.session.userId, username: g.session.username, detail: `BBA update id=${parsed.data.id}${ref}${sas}${jenis}${ketBarang(parsed.data)}` });
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest) {
  const g = await guard();
  if (!g.ok) return g.res;
  const ditolak = await tolakKecualiEdit(g.session, 'rencana'); if (ditolak) return ditolak;
  const limited = await bbaRateLimit(g.session.userId, 'delete', 30); if (limited) return limited;
  const { searchParams } = new URL(req.url);
  const parsed = BbaDeleteSchema.safeParse({ id: searchParams.get('id') ?? undefined });
  if (!parsed.success) return NextResponse.json({ ok: false, message: 'ID tidak valid' }, { status: 400 });
  let ok = false;
  try {
    ok = await deleteAset(parsed.data.id);
  } catch (err) {
    if (err instanceof BbaRiwayatTerkunciError) return NextResponse.json({ ok: false, code: 'RIWAYAT_TERKUNCI', message: err.message }, { status: 409 });
    throw err;
  }
  if (!ok) return NextResponse.json({ ok: false, message: 'Data tidak ditemukan' }, { status: 404 });
  await writeAuditLog({ req, eventType: 'BBA_DELETE', userId: g.session.userId, username: g.session.username, detail: `BBA delete id=${parsed.data.id}` });
  return NextResponse.json({ ok: true });
}
