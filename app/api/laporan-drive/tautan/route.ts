// GET /api/laporan-drive/tautan?kunci=a,b,c — tautan "Buka di Drive" untuk berkas laporan modul yang SUDAH terkirim
// (CONCEPT-drive-laporan-modul §7/§14). Hanya membaca `drive_laporan`; tidak menyentuh Google.
//
// Pagar per modul = pagar tombol Unduh modul itu, plus sakelar pemeliharaannya (L72). Modul yang ditolak tidak
// menjawab 403: kuncinya cukup tidak ikut di balasan, jadi tautannya tidak tampil — satu halaman bisa meminta
// kunci beberapa modul sekaligus. Akses berkasnya sendiri tetap milik Google Drive (berbagi folder).
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getSession } from '@/lib/security/auth';
import { hasAppAccess } from '@/lib/security/guard';
import { ADMIN_ROLES } from '@/lib/constants';
import { isKinerjaRole } from '@/lib/data/kinerja-schemas';
import { bacaTautanLaporan } from '@/lib/data/laporan-drive-tautan';
import { MODUL_LAPORAN, type ModulLaporan } from '@/lib/shared/laporan-drive';
import { bludMati, bolehLihatSalahSatu as bolehLihatBlud } from '@/app/api/blud/_guard';
import { kinerjaMati } from '@/app/api/kinerja/_guard';
import { guard as guardRenaksi } from '@/app/api/rencana-aksi/_guard';
import { guard as guardIki } from '@/app/api/iki/_guard';
import { guard as guardLkjip } from '@/app/api/lkjip/_guard';
import { pkMati, bolehBukaMenu as bolehBukaPk } from '@/app/api/perjanjian-kinerja/_guard';
import { usulanMati } from '@/app/api/usulan/_guard';
import { petaIzinUsulan } from '@/lib/usulan/izin-server';
import type { MenuBlud } from '@/lib/blud/peran';
import type { MenuKinerja } from '@/lib/kinerja/peran';
import { petaIzinKinerja } from '@/lib/kinerja/izin-server';
import { petaIzinRenaksi } from '@/lib/renaksi/izin-server';
import { petaIzinIki } from '@/lib/iki/izin-server';
import { petaIzinLkjip } from '@/lib/lkjip/izin-server';

const KueriSchema = z.object({
  kunci: z.string().max(4000).transform(s => [...new Set(s.split(',').map(x => x.trim()).filter(Boolean))])
    .pipe(z.array(z.string().max(160).regex(/^[a-z]+:[A-Za-z0-9:_-]+$/)).min(1).max(100)),
});

type Sesi = { userId: number; role: string };

/** Menu BLUD yang memegang tombol Unduh tiap jenis berkas (`blud:<tahun>:<jenis>`). */
function menuBlud(jenis: string): { menu: MenuBlud[]; realisasi: boolean } {
  if (jenis === 'realisasi-pj') return { menu: ['realisasi'], realisasi: true };
  if (jenis === 'spj') return { menu: ['cetak', 'tutup-kas'], realisasi: true };
  return { menu: ['cetak'], realisasi: false };
}

/** Menu E-Anggaran yang memegang tombol Unduh tiap jenis berkas (`kinerja:<tahun>:<jenis>[:sumber]`). */
function menuKinerja(jenis: string): MenuKinerja {
  return jenis.startsWith('rko') ? 'rko' : 'cetak';
}

/** Menu Renaksi yang memegang tombol Unduh tiap jenis berkas (`renaksi:<tahun>:<jenis>[:id]`); null = selalu terbuka. */
function menuRenaksi(jenis: string): 'cetak' | 'rab' | null {
  return jenis === 'cetak' ? 'cetak' : jenis === 'rab' || jenis === 'rab-rekap' ? 'rab' : null;
}

async function bolehKunci(s: Sesi, modul: ModulLaporan, kunci: string): Promise<boolean> {
  switch (modul) {
    case 'blud': {
      const { menu, realisasi } = menuBlud(kunci.split(':')[2] ?? '');
      // Berjenjang: lingkup 'realisasi' ikut mati bila BLUD mati (bludMati).
      if (await bludMati(s.role, realisasi ? 'realisasi' : undefined)) return false;
      return bolehLihatBlud(s.userId, s.role, menu);
    }
    case 'kinerja': {
      if (await kinerjaMati(s.role) || !(await hasAppAccess(s.userId, s.role, isKinerjaRole))) return false;
      return (await petaIzinKinerja(s.userId, s.role))[menuKinerja(kunci.split(':')[2] ?? '')] !== 'TIDAK';
    }
    case 'renaksi': {
      // Cetak gabungan ikut menu Cetak; dokumen & Rekap RAB ikut menu RAB; Matriks Bulanan hidup di layar Indikator
      // (Realisasi, selalu terbuka).
      const g = await guardRenaksi();
      if (!g.ok) return false;
      const menu = menuRenaksi(kunci.split(':')[2] ?? '');
      return menu === null || (await petaIzinRenaksi(s.userId, s.role))[menu] !== 'TIDAK';
    }
    case 'iki': {
      // Tombol "Buka di Drive" IKI duduk di samping Unduh PDF/Excel — ikut menu Unduh.
      const g = await guardIki();
      return g.ok && (await petaIzinIki(s.userId, s.role)).unduh !== 'TIDAK';
    }
    case 'lkjip': {
      // Salinan Drive LKJIP = Word/PDF hasil Simpan Versi & Finalisasi — ikut menu Unduh & Pratinjau.
      const g = await guardLkjip();
      return g.ok && (await petaIzinLkjip(s.userId, s.role)).unduh !== 'TIDAK';
    }
    case 'pk':      return !(await pkMati(s.role)) && bolehBukaPk(s.userId, s.role, 'riwayat');
    // Rekap Usulan di Drive berisi SEMUA sub-bidang; layar non-admin hanya mengunduh sub-bidangnya sendiri.
    // Tombolnya hidup di Semua Usulan (Telaah Admin) & Data Usulan (Verifikasi) — salah satunya harus terbuka.
    case 'usulan': {
      if (await usulanMati(s.role) || !(ADMIN_ROLES as readonly string[]).includes(s.role)) return false;
      const peta = await petaIzinUsulan(s.userId, s.role);
      return peta.telaah !== 'TIDAK' || peta.verifikasi !== 'TIDAK';
    }
  }
}

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ ok: false, message: 'Unauthorized' }, { status: 401 });
  const q = KueriSchema.safeParse({ kunci: req.nextUrl.searchParams.get('kunci') ?? '' });
  if (!q.success) return NextResponse.json({ ok: false, message: 'Kunci tidak valid' }, { status: 400 });

  // Diputuskan per (modul, jenis menu) sekali, bukan per kunci: satu halaman Riwayat PK bisa meminta puluhan kunci.
  const putusan = new Map<string, Promise<boolean>>();
  const diizinkan: string[] = [];
  for (const k of q.data.kunci) {
    const modul = k.split(':')[0] as ModulLaporan;
    if (!(MODUL_LAPORAN as readonly string[]).includes(modul)) continue;
    const jenis = k.split(':')[2] ?? '';
    const kelompok = modul === 'blud' ? `blud:${menuBlud(jenis).menu.join('+')}`
      : modul === 'kinerja' ? `kinerja:${menuKinerja(jenis)}`
      : modul === 'renaksi' ? `renaksi:${menuRenaksi(jenis) ?? 'lain'}` : modul;
    if (!putusan.has(kelompok)) putusan.set(kelompok, bolehKunci(session, modul, k));
    if (await putusan.get(kelompok)) diizinkan.push(k);
  }
  return NextResponse.json({ ok: true, data: await bacaTautanLaporan(diizinkan) });
}
