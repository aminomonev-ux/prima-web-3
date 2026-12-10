import { NextRequest, NextResponse } from 'next/server';
import { writeAuditLog } from '@/lib/security/auditlog';
import { bbaRateLimit } from '@/lib/data/buku-besar-aset-schemas';
import { bacaMasterGrid } from '@/lib/bba/master-data';
import { kisiMaster } from '@/lib/bba/master-excel';
import { bukuMaster, buktiMasterBerlaku, pratinjauImporMaster, imporMaster, MasterDitolakError } from '@/lib/data/bba-master';
import { guard, tolakKecualiEdit, tolakKecualiLihat } from '../_guard';

// Master BBA sebagai berkas (docs/konsep/bba/CONCEPT-bba-master-pohon.md §5) — satu bentuk untuk Unduh dan Impor.
//   GET                    — Excel seluruh rekening dan barang (izin Lihat Master). Server mencatat sidik isi Master
//                            saat berkas disusun; itu bukti yang dituntut Kosongkan Master.
//   GET  ?cek=1            — apakah unduhan terakhir orang ini masih cocok dengan isi Master.
//   POST ?step=pratinjau   — membaca berkas dan menghitung yang akan ditambahkan, TIDAK menulis.
//   POST ?step=simpan      — berkas yang SAMA diunggah ulang; server membaca ulang lalu menulis dalam satu transaksi.
// Impor hanya MENAMBAH: rekening dan barang yang sudah ada dilewati apa adanya.

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAKS_UKURAN = 5 * 1024 * 1024;
const MIME_XLSX = ['application/zip', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'];
const tolak = (message: string, status = 400) => NextResponse.json({ ok: false, message }, { status });

export async function GET(req: NextRequest) {
  const g = await guard();
  if (!g.ok) return g.res;
  const ditolak = await tolakKecualiLihat(g.session, 'master'); if (ditolak) return ditolak;
  if (new URL(req.url).searchParams.get('cek')) return NextResponse.json({ ok: true, berlaku: await buktiMasterBerlaku(g.session.userId) });
  const limited = await bbaRateLimit(g.session.userId, 'master-unduh', 10); if (limited) return limited;
  const b = await bukuMaster(g.session.userId);
  await writeAuditLog({ req, eventType: 'BBA_UNDUH', userId: g.session.userId, username: g.session.username, detail: `BBA unduh ${b.nama} (${b.baris} baris Master)` });
  return new NextResponse(b.buffer, {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${b.nama}"`,
      'Cache-Control': 'no-store',
    },
  });
}

export async function POST(req: NextRequest) {
  const g = await guard();
  if (!g.ok) return g.res;
  const ditolak = await tolakKecualiEdit(g.session, 'master'); if (ditolak) return ditolak;
  const step = new URL(req.url).searchParams.get('step');
  if (step !== 'pratinjau' && step !== 'simpan') return tolak('Langkah impor tidak dikenali. Muat ulang halaman, lalu ulangi.');
  const limited = await bbaRateLimit(g.session.userId, `master-impor-${step}`, step === 'simpan' ? 5 : 20); if (limited) return limited;

  const form = await req.formData().catch(() => null);
  const berkas = form?.get('file');
  if (!(berkas instanceof File)) return tolak('Pilih berkas Excel Master.');
  if (berkas.size > MAKS_UKURAN) return tolak(`Berkas lebih dari ${MAKS_UKURAN / 1024 / 1024} MB.`);
  const buf = Buffer.from(await berkas.arrayBuffer());
  // L38/G22 — percaya magic-number, bukan `file.type` kiriman klien.
  const mime = (await (await import('file-type')).fileTypeFromBuffer(buf))?.mime ?? '';
  if (!MIME_XLSX.includes(mime)) return tolak('Berkas harus Excel .xlsx.');

  let kisi: unknown[][];
  try {
    const ExcelJS = (await import('exceljs')).default;
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf as unknown as ArrayBuffer);
    // L67: berkas Master cuma butuh satu lembar — puluhan lembar bukan berkas ini.
    if (wb.worksheets.length > 20) return tolak('Berkas berisi terlalu banyak lembar. Pakai berkas Unduh Master sebagai contoh.');
    kisi = kisiMaster(wb);
  } catch {
    return tolak('Berkas tidak bisa dibaca sebagai Excel. Simpan ulang dari Excel sebagai .xlsx, lalu coba lagi.');
  }
  const baca = bacaMasterGrid(kisi);
  const nama = berkas.name.slice(0, 120);
  if (baca.masalah.length) return NextResponse.json({ ok: false, code: 'BERKAS_BERMASALAH', message: 'Berkas belum bisa diimpor.', masalah: baca.masalah }, { status: 422 });

  if (step === 'pratinjau') return NextResponse.json({ ok: true, terbaca: baca.baris.length, rencana: await pratinjauImporMaster(baca.baris) });

  try {
    const h = await imporMaster(baca.baris, g.session.userId);
    await writeAuditLog({
      req, eventType: 'BBA_MASTER_IMPOR', userId: g.session.userId, username: g.session.username,
      detail: `BBA impor Master "${nama}" ${baca.baris.length} baris → rekening baru=${h.rekening} barang baru=${h.barang} rekening sudah ada=${h.rekeningAda} barang sudah ada=${h.barangAda}`,
    });
    return NextResponse.json({ ok: true, terbaca: baca.baris.length, tersimpan: h });
  } catch (err) {
    if (err instanceof MasterDitolakError) return NextResponse.json({ ok: false, code: err.kode, message: err.message, masalah: err.masalah }, { status: 422 });
    if ((err as { code?: string }).code === 'ER_DUP_ENTRY') return NextResponse.json({ ok: false, code: 'PRATINJAU_BASI', message: 'Master berubah saat impor berjalan. Ulangi dari pratinjau.' }, { status: 409 });
    throw err;
  }
}
