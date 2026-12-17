// app/api/rencana-aksi/import/route.ts
// Import matriks Rencana Aksi dari file (.xlsx/.csv/.pdf digital) — 2 langkah:
//   step=preview  multipart → parse saja, TIDAK menulis DB
//   step=commit   JSON      → tulis baris yang sudah dikonfirmasi user di modal
// Terbuka untuk semua pemegang akses modul, bukan Admin saja: import adalah cara
// mengisi Data Entry, dan memaksanya lewat Admin cuma menambah antrean. Mode 'ganti'
// tidak memberi daya rusak baru — hapus baris satu per satu sudah boleh sejak awal,
// dan 'ganti' tetap tunduk Kunci Periode (assertPeriodeTerbuka di import-data.ts).

import { NextRequest, NextResponse } from 'next/server';
import { writeAuditLog } from '@/lib/security/auditlog';
import {
  ImportColOverridesSchema,
  ImportCommitSchema,
  rencanaAksiRateLimit,
} from '@/lib/data/rencana-aksi-schemas';
import { parseRenaksiFile, type ColOverrides } from '@/lib/renaksi/import-renaksi';
import { commitImportRenaksi, dampakTurunanImpor } from '@/lib/renaksi/import-data';
import { pemakaiNamaRenaksi, pemakaiIdRenaksi } from '@/lib/data/renaksi-pemakai';
import { notifGantiNamaRenaksi, notifHapusRenaksi } from '@/lib/data/renaksi-notif';
import { jenisPerubahan, type JenisPerubahan, type PemakaiNama } from '@/lib/renaksi/pemakai';
import { RaPeriodLockedError } from '@/lib/data/rencana-aksi';
import { RaPaguError } from '@/lib/data/renaksi-pagu';
import { RaRabJadiYatimError } from '@/lib/data/renaksi-rab-kait';
import { PaguRenaksiTerlampauiError, detailPaguDitembus, jawabPaguTerlampaui } from '@/lib/data/pagu-renaksi-rko';
import { guard, tolakKecualiEdit } from '../_guard';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_SIZE = 8 * 1024 * 1024;

// L38/G22: percaya magic-number, bukan file.type dari klien
async function sniffMime(buf: Buffer): Promise<string | null> {
  const mod = await import('file-type');
  const r = await mod.fileTypeFromBuffer(buf);
  return r?.mime ?? null;
}

const ALLOWED_MIME: Record<string, string[]> = {
  '.xlsx': ['application/zip', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
  '.pdf': ['application/pdf'],
};

export async function POST(req: NextRequest) {
  const g = await guard();
  if (!g.ok) return g.res;
  const tolakMenu = await tolakKecualiEdit(g.session, 'impor'); if (tolakMenu) return tolakMenu;

  const step = new URL(req.url).searchParams.get('step') ?? 'preview';
  if (step !== 'preview' && step !== 'commit' && step !== 'dampak') {
    return NextResponse.json({ ok: false, error: 'step harus preview, dampak, atau commit' }, { status: 400 });
  }

  const limited = await rencanaAksiRateLimit(g.session.userId, `import-${step}`, step === 'commit' ? 6 : 12);
  if (limited) return limited;

  if (step === 'commit') return handleCommit(req, g.session);
  if (step === 'dampak') return handleDampak(req);
  return handlePreview(req, g.session);
}

/** HANYA membaca: ganti nama/pindah lewat berkas yang meninggalkan turunan (bahan pertanyaan layar). */
async function handleDampak(req: NextRequest) {
  const parsed = ImportCommitSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'Data tidak valid: ' + parsed.error.issues[0].message }, { status: 400 });
  }
  const { tahun, mode, rows } = parsed.data;
  return NextResponse.json({ ok: true, dampak: await dampakTurunanImpor(tahun, mode, rows) });
}

async function handlePreview(req: NextRequest, session: { userId: number; username: string }) {
  const form = await req.formData().catch(() => null);
  const file = form?.get('file') as File | null;
  if (!file) return NextResponse.json({ ok: false, error: 'Tidak ada file yang dipilih.' }, { status: 400 });
  if (file.size > MAX_SIZE) return NextResponse.json({ ok: false, error: 'Ukuran file melebihi 8MB.' }, { status: 400 });

  const name = (file.name ?? '').toLowerCase();
  const ext = ['.xlsx', '.csv', '.pdf'].find(e => name.endsWith(e));
  if (!ext) return NextResponse.json({ ok: false, error: 'Format file harus .xlsx, .csv, atau .pdf.' }, { status: 400 });

  const buf = Buffer.from(await file.arrayBuffer());
  const expected = ALLOWED_MIME[ext];
  if (expected) {
    const sniffed = await sniffMime(buf);
    if (!sniffed || !expected.includes(sniffed)) {
      return NextResponse.json({ ok: false, error: `Isi file tidak cocok dengan ekstensi ${ext}.` }, { status: 400 });
    }
  }

  let overrides: ColOverrides | undefined;
  const ovrRaw = form?.get('overrides');
  if (typeof ovrRaw === 'string' && ovrRaw) {
    let parsedOvr: unknown;
    try { parsedOvr = JSON.parse(ovrRaw); } catch {
      return NextResponse.json({ ok: false, error: 'Pemetaan kolom tidak valid.' }, { status: 400 });
    }
    const check = ImportColOverridesSchema.safeParse(parsedOvr);
    if (!check.success) return NextResponse.json({ ok: false, error: 'Pemetaan kolom tidak valid.' }, { status: 400 });
    overrides = check.data as ColOverrides;
  }

  try {
    const result = await parseRenaksiFile(buf, file.name, overrides ?? {});
    await writeAuditLog({
      req,
      eventType: 'RA_IMPORT_PREVIEW',
      userId: session.userId,
      username: session.username,
      detail: `Preview import "${file.name}" (${result.kind}): ${result.rows.length} baris — `
        + Object.entries(result.levelCount).filter(([, n]) => n > 0).map(([lv, n]) => `${lv}:${n}`).join(' '),
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (e) {
    const error = e instanceof Error ? e.message : 'Gagal membaca isi file.';
    return NextResponse.json({ ok: false, error }, { status: 400 });
  }
}

async function handleCommit(req: NextRequest, session: { userId: number; username: string }) {
  const raw = await req.json().catch(() => null);
  const parsed = ImportCommitSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: 'Data tidak valid: ' + parsed.error.issues[0].message },
      { status: 400 },
    );
  }

  try {
    const { tahun, mode, rows, bawa_turunan, alasan_pagu_renaksi } = parsed.data;
    const result = await commitImportRenaksi(tahun, mode, rows, session.userId, bawa_turunan, alasan_pagu_renaksi ?? null);
    if (result.paguDitembus.length) {
      await writeAuditLog({
        req, eventType: 'PAGU_RENAKSI_DITEMBUS', userId: session.userId, username: session.username,
        detail: `Impor Rencana Aksi ${tahun} mode=${mode}: ${detailPaguDitembus(result.paguDitembus, alasan_pagu_renaksi)}`,
      });
    }
    await writeAuditLog({
      req,
      eventType: 'RA_IMPORT_COMMIT',
      userId: session.userId,
      username: session.username,
      detail: `Import ${tahun} mode=${mode}: ${result.disimpan} tersimpan `
        + `(${result.ditambah} baru, ${result.diperbarui} diperbarui, ${result.dilewati} dilewati, ${result.ditahan.length} ditahan, ${result.disesuaikan} disesuaikan ke nama tersimpan) — `
        + Object.entries(result.perLevel).map(([lv, n]) => `${lv}:${n}`).join(' ')
        + (result.gantiNama.length ? ` — dicatat ${result.gantiNama.length} ganti nama/pindah induk untuk modul penyalin` : '')
        + (result.tautanDiisi || result.tautanTakDikenal.length
          ? ` — tautan indikator induk: ${result.tautanDiisi} diisi, ${result.tautanTakDikenal.length} tidak dikenali` : '')
        + (result.turunanDijalarkan ? ` — ${result.turunanDijalarkan} baris turunan ikut dipindah/diganti nama` : ''),
    });
    // Keterangan sesudah commit (butir 16): modul lain yang masih memakai nama lama / baris
    // yang dihapus. Hanya membaca — gagal membaca tidak menggagalkan impor.
    const { idsTerhapus, ...hasil } = result;
    const per = new Map<string, PemakaiNama>();
    for (const g of result.gantiNama) {
      for (const p of await pemakaiNamaRenaksi(tahun, g).catch(() => [] as PemakaiNama[])) {
        if (p.jumlah <= 0) continue;
        const kunci = `${p.modul}\u0000${p.tempat}`;
        const ada = per.get(kunci);
        if (ada) ada.jumlah += p.jumlah; else per.set(kunci, { ...p });
      }
    }
    const dipakai = [...per.values()];
    const jenis = [...new Set(result.gantiNama.map(g => jenisPerubahan(g)))];
    const perubahan: JenisPerubahan | null = jenis.length ? (jenis.length === 1 ? jenis[0] : 'nama-induk') : null;
    const dipakaiId = idsTerhapus.length ? await pemakaiIdRenaksi(tahun, idsTerhapus).catch(() => null) : null;
    await notifGantiNamaRenaksi(tahun, result.gantiNama, session.username);
    await notifHapusRenaksi(tahun, idsTerhapus, session.username);
    return NextResponse.json({ ok: true, ...hasil, dipakai, perubahan, dipakaiId });
  } catch (e) {
    // T2: mode 'ganti' bisa tertolak Kunci Periode. Pesannya menyebut sampai bulan
    // ke berapa terkunci — jauh lebih berguna daripada "Gagal menyimpan hasil
    // import." yang membuat orang mengira filenya yang bermasalah.
    if (e instanceof RaPeriodLockedError) {
      return NextResponse.json({ ok: false, error: e.message, code: 'PERIOD_LOCKED' }, { status: 400 });
    }
    if (e instanceof RaPaguError) {
      return NextResponse.json({ ok: false, error: e.message, code: e.kode }, { status: e.kode === 'PAGU_TIDAK_SAH' ? 400 : 409 });
    }
    if (e instanceof PaguRenaksiTerlampauiError) return jawabPaguTerlampaui(e, 'error');
    if (e instanceof RaRabJadiYatimError) {
      return NextResponse.json({ ok: false, error: e.message, code: 'RAB_JADI_YATIM' }, { status: 409 });
    }
    console.error('[RA IMPORT COMMIT]', e);
    return NextResponse.json({ ok: false, error: 'Gagal menyimpan hasil import.' }, { status: 500 });
  }
}
