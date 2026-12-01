import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { writeAuditLog } from '@/lib/security/auditlog';
import { bbaRateLimit } from '@/lib/data/buku-besar-aset-schemas';
import { petaIzinBba } from '@/lib/bba/izin-server';
import { PetaKoreksiSchema } from '@/lib/bba/drive-balik';
import { LEMBAR_BALIK, judulBerkas } from '@/lib/bba/laporan-excel';
import { pratinjauUnggahan, terapkanUnggahan, TinjauanDriveError, IZIN_LEMBAR } from '@/lib/data/bba-drive-balik';
import { guard, tolakKecualiEdit } from '../_guard';

// Laporan BBA yang diunduh, disunting di luar Drive (offline, WA, flashdisk), lalu diunggah balik
// (docs/konsep/bba/CONCEPT-bba-penawaran-master.md §4 #5, U5). Mesin tinjauan & jalur simpan = Drive balik.
//   POST ?step=pratinjau — multipart `berkas` (+ `kunci` petunjuk, `peta`); TIDAK menulis apa pun.
//   POST ?step=terapkan  — berkas YANG SAMA diunggah lagi + `pilihan`; server membaca ulang, sidik beda = 409.
// Izin: EDIT Rencana ATAU Pengadaan; Terapkan menilai izin PER LEMBAR (`IZIN_LEMBAR`) di data layer.
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// proxy.ts hanya meneruskan 10 MB pertama badan permintaan (proxyClientMaxBodySize bawaan Next 16).
const MAKS_UKURAN = 9.5 * 1024 * 1024;
const MIME_XLSX = ['application/zip', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'];
const Lembar = z.enum(LEMBAR_BALIK as unknown as [string, ...string[]]);
const Kunci = z.string().regex(/^(rencana:\d{4}|penawaran)$/, 'Berkas tidak dikenal');
const Peta = PetaKoreksiSchema;
const PilihanSchema = z.object({
  kunci: Kunci, revisi: z.string().min(1).max(255), peta: Peta,
  ubah: z.array(z.object({ lembar: Lembar, id: z.number().int().positive(), versi: z.number().int().min(0).nullable(), sel: z.record(z.string().max(40), z.enum(['drive', 'prima'])) })).max(3000),
  baru: z.array(z.object({ lembar: Lembar, baris: z.number().int().positive() })).max(3000),
  barangBaru: z.array(z.string().trim().min(1).max(160)).max(300),
  barangPeta: z.record(z.string().max(160), z.string().max(160)),
});

/** L38/G22 — percaya magic-number, bukan `file.type` kiriman klien. */
async function endusMime(buf: Buffer): Promise<string | null> {
  const mod = await import('file-type');
  return (await mod.fileTypeFromBuffer(buf))?.mime ?? null;
}
const tolak = (message: string, status = 400) => NextResponse.json({ ok: false, message }, { status });
const json = (v: FormDataEntryValue | null): unknown => { try { return typeof v === 'string' && v ? JSON.parse(v) : null; } catch { return undefined; } };

export async function POST(req: NextRequest) {
  const g = await guard();
  if (!g.ok) return g.res;
  const ditolak = await tolakKecualiEdit(g.session, 'rencana', 'pengadaan', 'penawaran'); if (ditolak) return ditolak;
  const step = new URL(req.url).searchParams.get('step');
  if (step !== 'pratinjau' && step !== 'terapkan') return tolak('Langkah tidak dikenali. Muat ulang halaman.');
  const limited = await bbaRateLimit(g.session.userId, `unggah-laporan-${step}`, step === 'pratinjau' ? 20 : 10); if (limited) return limited;

  const form = await req.formData().catch(() => null);
  const berkas = form?.get('berkas');
  if (!(berkas instanceof File)) return tolak('Pilih berkas Excel laporan BBA.');
  if (berkas.size > MAKS_UKURAN) return tolak('Berkas lebih dari 9,5 MB.');
  const buf = Buffer.from(await berkas.arrayBuffer());
  if (!MIME_XLSX.includes((await endusMime(buf)) ?? '')) return tolak('Berkas harus Excel .xlsx (hasil Unduh Excel atau salinan Drive PRIMA).');
  const petunjuk = Kunci.safeParse(form?.get('kunci')).data ?? null;
  const peta = Peta.safeParse(json(form?.get('peta') ?? null));
  if (!peta.success) return tolak('Pemetaan kolom tidak valid.');

  try {
    if (step === 'pratinjau') {
      const izin = await petaIzinBba(g.session.userId, g.session.role);
      const bolehLembar = Object.fromEntries(LEMBAR_BALIK.map(l => [l, IZIN_LEMBAR[l].some(m => izin[m] === 'EDIT')]));
      return NextResponse.json({ ok: true, pratinjau: await pratinjauUnggahan(buf, petunjuk, peta.data), bolehLembar });
    }
    const p = PilihanSchema.safeParse(json(form?.get('pilihan') ?? null));
    if (!p.success) return tolak('Data tidak valid: ' + (p.error.issues[0]?.message ?? 'pilihan kosong'));
    const izin = await petaIzinBba(g.session.userId, g.session.role);
    const h = await terapkanUnggahan(buf, petunjuk, p.data as Parameters<typeof terapkanUnggahan>[2], g.session.userId, izin);
    await writeAuditLog({ req, eventType: 'BBA_DRIVE_BALIK', userId: g.session.userId, username: g.session.username,
      detail: `BBA laporan UNGGAHAN DITERAPKAN — ${judulBerkas(p.data.kunci)}, berkas "${berkas.name.slice(0, 80)}" (sidik ${p.data.revisi.slice(0, 12)}, asal ${h.pratinjau.asalTepat ? 'dari penanda' : 'tebakan potret paling cocok'}); `
        + `${h.diterapkan.length} diterapkan: ${h.diterapkan.join(' | ')}; ${h.ditolak.length} ditolak: ${h.ditolak.join(' | ')}`.slice(0, 3800) });
    return NextResponse.json({ ok: true, diterapkan: h.diterapkan, ditolak: h.ditolak });
  } catch (err) {
    if (err instanceof TinjauanDriveError) return NextResponse.json({ ok: false, code: err.code, message: err.message }, { status: err.code === 'BERKAS_RUSAK' || err.code === 'BENTURAN_BELUM_DIPILIH' ? 400 : 409 });
    throw err;
  }
}
