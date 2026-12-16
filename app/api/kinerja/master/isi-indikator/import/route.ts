// POST /api/kinerja/master/isi-indikator/import — PEMBACA BERKAS SAJA (pola Import Master).
// Excel berisi dua kolom: Nama Uraian SSK | Indikator Renaksi (id atau teks indikator).
// Hasil pencocokan dipulangkan ke layar; penulisan lewat POST /api/kinerja/master/isi-indikator `pasangan`.

import { NextRequest, NextResponse } from 'next/server';
import ExcelJS from 'exceljs';
import { getSession } from '@/lib/security/auth';
import { hasAppAccess } from '@/lib/security/guard';
import { sql } from '@/lib/data/db';
import { isKinerjaRole, kinerjaRateLimit } from '@/lib/data/kinerja-schemas';
import { writeAuditLog } from '@/lib/security/auditlog';
import { bacaBarisPenanda, tulisLembarPenanda } from '@/lib/kinerja/penanda-import';
import { kinerjaMati, tolakKecualiEdit } from '../../../_guard';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_SIZE = 10 * 1024 * 1024;
const MAX_ROWS = 5000;
const ZIP_LIKE_MIME = ['application/zip', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'];
const teks = (v: unknown) => String(v ?? '').replace(/\s+/g, ' ').trim();

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ ok: false, message: 'Unauthorized' }, { status: 401 });
  const mati = await kinerjaMati(session.role); if (mati) return mati;
  if (!(await hasAppAccess(session.userId, session.role, isKinerjaRole))) return NextResponse.json({ ok: false, message: 'Akses ditolak' }, { status: 403 });
  const limited = await kinerjaRateLimit(session.userId, 'isi-indikator-templat', 30); if (limited) return limited;

  const tahun = Number(new URL(req.url).searchParams.get('tahun'));
  if (!Number.isInteger(tahun) || tahun < 2015 || tahun > 2100) return NextResponse.json({ ok: false, message: 'Tahun tidak valid' }, { status: 400 });
  const rows = await sql`
    SELECT m.nama, COALESCE(r.indikator, '') AS indikator
    FROM kinerja_master m
    LEFT JOIN rencana_aksi r ON r.id = m.renaksi_indikator_id AND r.tahun = m.tahun
    WHERE m.tahun = ${tahun} AND m.tipe = 'uraian_ssk'
    ORDER BY m.id
  ` as { nama: string; indikator: string }[];
  const wb = new ExcelJS.Workbook();
  tulisLembarPenanda(wb, rows.map(r => ({ nama: r.nama, indikator: r.indikator })));
  const isi = Buffer.from(await wb.xlsx.writeBuffer());
  return new NextResponse(isi, { headers: {
    'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'Content-Disposition': `attachment; filename="Templat Penanda Indikator ${tahun}.xlsx"`,
  } });
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ ok: false, message: 'Unauthorized' }, { status: 401 });
  const mati = await kinerjaMati(session.role); if (mati) return mati;
  if (!(await hasAppAccess(session.userId, session.role, isKinerjaRole))) return NextResponse.json({ ok: false, message: 'Akses ditolak' }, { status: 403 });
  const tolakMenu = await tolakKecualiEdit(session, 'master'); if (tolakMenu) return tolakMenu;
  const limited = await kinerjaRateLimit(session.userId, 'isi-indikator-import', 10); if (limited) return limited;

  const form = await req.formData().catch(() => null);
  const tahun = Number(form?.get('tahun'));
  if (!Number.isInteger(tahun) || tahun < 2015 || tahun > 2100) return NextResponse.json({ ok: false, message: 'Tahun tidak valid' }, { status: 400 });
  const file = form?.get('file') as File | null;
  if (!file) return NextResponse.json({ ok: false, message: 'Tidak ada berkas yang dipilih.' }, { status: 400 });
  if (file.size > MAX_SIZE) return NextResponse.json({ ok: false, message: 'Ukuran berkas melebihi 10MB.' }, { status: 400 });
  if (!/\.xlsx$/i.test(file.name ?? '')) return NextResponse.json({ ok: false, message: 'Format berkas harus .xlsx.' }, { status: 400 });

  const buf = Buffer.from(await file.arrayBuffer());
  const mod = await import('file-type');
  const sniffed = (await mod.fileTypeFromBuffer(buf))?.mime ?? null;
  if (!sniffed || !ZIP_LIKE_MIME.includes(sniffed)) return NextResponse.json({ ok: false, message: 'Isi berkas tidak sesuai ekstensinya.' }, { status: 400 });

  let wb: ExcelJS.Workbook;
  try {
    wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf as unknown as ArrayBuffer);
  } catch { return NextResponse.json({ ok: false, message: 'Gagal membaca berkas Excel.' }, { status: 400 }); }
  const ws = wb.worksheets?.[0];
  if (!ws) return NextResponse.json({ ok: false, message: 'Berkas tidak punya sheet.' }, { status: 400 });

  const hasilBaca = bacaBarisPenanda(ws, MAX_ROWS);
  if (!hasilBaca.headerDikenali) {
    return NextResponse.json({
      ok: false,
      message: 'Baris header tidak ditemukan di 8 baris pertama. Susun baris pertama: kolom A = Nama Uraian SSK, kolom B = Indikator Renaksi (id atau teks). Unduh templat penanda untuk contoh yang benar.',
    }, { status: 400 });
  }
  const barisData = hasilBaca.baris;
  if (!barisData.length) return NextResponse.json({ ok: false, message: 'Tidak ada baris data. Susun kolom A = Nama Uraian SSK dan kolom B = Indikator Renaksi (id atau teks).' }, { status: 400 });

  const master = await sql`
    SELECT id, nama FROM kinerja_master WHERE tahun = ${tahun} AND tipe = 'uraian_ssk'
  ` as { id: number; nama: string }[];
  const indikator = await sql`
    SELECT id, indikator FROM rencana_aksi WHERE tahun = ${tahun} AND level IN ('program','kegiatan','sub-kegiatan')
  ` as { id: number; indikator: string }[];
  const masterPerNama = new Map<string, number>();
  for (const m of master) { const k = teks(m.nama).toLowerCase(); if (!masterPerNama.has(k)) masterPerNama.set(k, Number(m.id)); }
  const indPerId = new Map<number, string>();
  const indPerNama = new Map<string, number>();
  for (const i of indikator) {
    indPerId.set(Number(i.id), i.indikator);
    const k = teks(i.indikator).toLowerCase();
    if (!indPerNama.has(k)) indPerNama.set(k, Number(i.id));
  }

  const cocok: { id: number; nama: string; indikator_id: number; indikator: string }[] = [];
  const tidakCocok: { baris: number; nama: string; alasan: string }[] = [];
  const sudah = new Set<number>();
  barisData.forEach(b => {
    const id = masterPerNama.get(teks(b.nama).toLowerCase());
    if (!id) { tidakCocok.push({ baris: b.baris, nama: b.nama || '(kosong)', alasan: 'Uraian SSK tidak ditemukan di Master tahun ini.' }); return; }
    let indId: number | undefined;
    if (/^\d+$/.test(b.indikator)) indId = indPerId.has(Number(b.indikator)) ? Number(b.indikator) : undefined;
    else indId = indPerNama.get(teks(b.indikator).toLowerCase());
    if (!indId) { tidakCocok.push({ baris: b.baris, nama: b.nama, alasan: `Indikator "${b.indikator}" tidak ditemukan di Renaksi tahun ini.` }); return; }
    if (sudah.has(id)) { tidakCocok.push({ baris: b.baris, nama: b.nama, alasan: 'Uraian SSK muncul lebih dari sekali di berkas.' }); return; }
    sudah.add(id);
    cocok.push({ id, nama: b.nama, indikator_id: indId, indikator: indPerId.get(indId) ?? '' });
  });

  await writeAuditLog({
    req, eventType: 'KINERJA_IMPORT_MASTER', userId: session.userId, username: session.username,
    detail: `Baca berkas penanda indikator tahun ${tahun} "${file.name}" (${cocok.length} cocok, ${tidakCocok.length} tidak cocok)`,
  });
  return NextResponse.json({ ok: true, cocok, tidakCocok });
}
