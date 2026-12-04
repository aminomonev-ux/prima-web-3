// /api/admin/drive — panel "Drive & Backup" (SUPER_ADMIN saja).
// GET = status (hanya membaca DB, tidak memanggil Google). POST aksi=uji = tombol UJI;
// aksi=atur_induk = isi/kosongkan folder induk. Konsep: docs/konsep/sistem/CONCEPT-drive-terpusat.md §8, §10, §18.
// aksi=laporan_atur / laporan_kirim = laporan modul di Drive (docs/konsep/sistem/CONCEPT-drive-laporan-modul.md §7).
import { bacaLaporanBba } from '@/lib/admin/laporan-bba-drive-data';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getSession } from '@/lib/security/auth';
import { checkRateLimit } from '@/lib/security/ratelimit';
import { writeAuditLog } from '@/lib/security/auditlog';
import { aturFolderInduk, folderInduk, POLA_ID_DRIVE } from '@/lib/services/drive-tujuan';
import { bacaStatusDrive, ujiDrive } from '@/lib/services/drive-uji';
import { statusArsip } from '@/lib/data/arsip-folder';
import { aturModul, kirimLaporanModul, statusLaporanModul } from '@/lib/data/laporan-drive';
import { MODUL_LAPORAN, MODUL_TERSEDIA, MODUL_MANUAL, LABEL_MODUL_LAPORAN, ringkasKirimLaporan } from '@/lib/shared/laporan-drive';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs'; // googleapis

const BodySchema = z.discriminatedUnion('aksi', [
  z.object({ aksi: z.literal('uji') }),
  z.object({ aksi: z.literal('laporan_atur'), modul: z.enum(MODUL_LAPORAN), nyala: z.boolean() }),
  z.object({ aksi: z.literal('laporan_kirim') }),
  z.object({
    aksi: z.literal('atur_induk'),
    // Kosong = hapus isian panel (kembali ke GOOGLE_DRIVE_FOLDER_ID_ROOT di .env.local).
    folder_id: z.string().trim().max(128).refine((v) => v === '' || POLA_ID_DRIVE.test(v), 'ID folder tidak sah. Salin bagian ujung URL …/folders/<ID>, bukan URL-nya.'),
  }),
]);

async function sesiSuperAdmin() {
  const session = await getSession();
  return session?.role === 'SUPER_ADMIN' ? session : null;
}

export async function GET() {
  const session = await sesiSuperAdmin();
  if (!session) return NextResponse.json({ ok: false, message: 'Unauthorized' }, { status: 403 });
  // Arsip lampiran per catatan (CONCEPT-bba-penawaran-master §5): dari DB saja. Gagal (migrasi belum jalan) = null, panel tetap tampil.
  const arsipFolder = await statusArsip().catch(() => null);
  const laporanModul = await statusLaporanModul().catch(() => null);
  // K6 — laporan BBA (folder 07), baca saja dari status BBA yang sama dengan BbaNav.
  const laporanBba = await bacaLaporanBba();
  return NextResponse.json({ ok: true, ...(await bacaStatusDrive()), arsipFolder, laporanModul, laporanBba });
}

export async function POST(req: NextRequest) {
  const session = await sesiSuperAdmin();
  if (!session) return NextResponse.json({ ok: false, message: 'Unauthorized' }, { status: 403 });
  let raw: unknown;
  try { raw = await req.json(); } catch { raw = null; }
  const parsed = BodySchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, message: parsed.error.issues[0]?.message ?? 'Isian tidak valid.' }, { status: 400 });
  }
  const b = parsed.data;

  if (b.aksi === 'uji') {
    // Satu uji = belasan panggilan Google + berkas probe di tiap folder; 1 per 30 detik cukup.
    const rl = await checkRateLimit(`drive-uji:${session.userId}`, 1, 30);
    if (!rl.allowed) return NextResponse.json({ ok: false, message: `Tunggu ${rl.resetIn} detik sebelum menguji lagi.` }, { status: 429 });
    const hasil = await ujiDrive();
    const ok = hasil.tujuan.filter((t) => t.ok).length;
    const kosong = hasil.tujuan.filter((t) => t.kode === 'kosong').length;
    const gagal = hasil.tujuan.filter((t) => !t.ok && t.kode !== 'kosong');
    await writeAuditLog({
      req, eventType: 'DRIVE_UJI', userId: session.userId, username: session.username,
      detail: `Uji Drive: ${ok} ok, ${gagal.length} gagal, ${kosong} belum diatur`
        + (gagal.length ? ` (${gagal.map((t) => `${t.tujuan}:${t.kode}`).join(', ')})` : '')
        + (hasil.galatAkun ? ` · akun: ${hasil.galatAkun.slice(0, 80)}` : ''),
    });
    return NextResponse.json({ ok: true, hasil });
  }

  if (b.aksi === 'laporan_atur') {
    if (MODUL_MANUAL.has(b.modul)) {
      return NextResponse.json({ ok: false, message: `${LABEL_MODUL_LAPORAN[b.modul]} diunggah lewat tombolnya sendiri (Simpan Versi / Finalisasi), tanpa sakelar.` }, { status: 400 });
    }
    if (b.nyala && !MODUL_TERSEDIA.has(b.modul)) {
      return NextResponse.json({ ok: false, message: `${LABEL_MODUL_LAPORAN[b.modul]} belum bisa disalin ke Drive. Penyedianya menyusul.` }, { status: 400 });
    }
    await aturModul(b.modul, b.nyala);
    await writeAuditLog({
      req, eventType: 'DRIVE_LAPORAN_ATUR', userId: session.userId, username: session.username,
      detail: `Laporan modul di Drive: ${LABEL_MODUL_LAPORAN[b.modul]} ${b.nyala ? 'DINYALAKAN' : 'dimatikan'}`,
    });
    return NextResponse.json({ ok: true, laporanModul: await statusLaporanModul() });
  }

  if (b.aksi === 'laporan_kirim') {
    // Satu putaran = sampai 60 tulisan Drive / 90 detik; satu per menit cukup.
    const rl = await checkRateLimit(`drive-laporan:${session.userId}`, 1, 60);
    if (!rl.allowed) return NextResponse.json({ ok: false, message: `Tunggu ${rl.resetIn} detik sebelum mengirim lagi.` }, { status: 429 });
    const h = await kirimLaporanModul(true);
    if (h.status === 'selesai') {
      await writeAuditLog({ req, eventType: 'DRIVE_LAPORAN_KIRIM', userId: session.userId, username: session.username, detail: ringkasKirimLaporan(h, 'tombol') });
    }
    return NextResponse.json({ ok: true, hasil: h, laporanModul: await statusLaporanModul() });
  }

  const rl = await checkRateLimit(`drive-induk:${session.userId}`, 10, 600);
  if (!rl.allowed) return NextResponse.json({ ok: false, message: `Terlalu sering. Coba lagi dalam ${rl.resetIn} detik.` }, { status: 429 });
  const lama = await folderInduk();
  await aturFolderInduk(b.folder_id);
  const baru = await folderInduk();
  await writeAuditLog({
    req, eventType: 'DRIVE_FOLDER_UBAH', userId: session.userId, username: session.username,
    detail: `Folder induk Drive: ${lama.id || '(kosong)'} [${lama.asal ?? '-'}] → ${baru.id || '(kosong)'} [${baru.asal ?? '-'}]`,
  });
  return NextResponse.json({ ok: true, induk: baru });
}
