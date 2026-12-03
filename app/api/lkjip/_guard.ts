import { buatGuardModul, type GuardedSession } from '@/lib/security/app-guard';
import { NextResponse } from 'next/server';
import { isLkjipRole } from '@/lib/lkjip/schemas';
import { bolehEditLkjip, petaIzinLkjip } from '@/lib/lkjip/izin-server';
import { LABEL_MENU_LKJIP, type MenuLkjip } from '@/lib/lkjip/izin-menu';

export type { GuardedSession };

// Akses: SUPER_ADMIN/ADMIN, atau role lain (mis. BIDANG_RENBANG) dgn app_access 'lkjip'
// (diatur Admin Panel → User Management).
//
// Field pesannya `msg`, bukan `message` — klien LKJIP membacanya di 7 tempat. Bentuk
// balasannya dipertahankan apa adanya supaya perapian ini tidak menyentuh klien sama
// sekali; penyeragaman nama field adalah pekerjaan tersendiri (server + klien sekaligus).
// T1: argumen ketiga = sakelar maintenance (lihat catatan di app-guard.ts).
// T1b: `app_status_lkjip` dulu TIDAK ADA di APP_KEYS admin panel — kartunya ada di
// /menu dan menyusun kuncinya dari card.id, tapi kuncinya tak pernah bisa ditulis.
// Jadi sakelar LKJIP bukan bocor seperti Renaksi, melainkan mati total.
export const guard = buatGuardModul(isLkjipRole, 'msg', 'app_status_lkjip');

// ─── Izin per menu (Pusat Kendali W3, §13.2 Tahap 5d) ────────────────────────
// Lapis KEDUA sesudah `guard()`, sebelum batas laju & isian. Dipanggil di SETIAP handler tulis — tombol mati di layar
// hanya cerminnya (L82). Pemindai `scripts/_pagar-menu.mjs` gagal bila ada handler tulis tanpa pagar ini.

/** `null` = boleh. Pesan di `msg` (bentuk balasan modul ini) — menyebut menunya. */
export async function tolakKecualiEdit(s: GuardedSession, menu: MenuLkjip): Promise<NextResponse | null> {
  if (await bolehEditLkjip(s.userId, s.role, menu)) return null;
  const tertutup = (await petaIzinLkjip(s.userId, s.role))[menu] === 'TIDAK';
  return NextResponse.json({
    ok: false, code: tertutup ? 'MENU_TERTUTUP' : 'MENU_BACA_SAJA',
    msg: tertutup
      ? `Menu ${LABEL_MENU_LKJIP[menu]} tidak dibuka untuk akun Anda.`
      : `Izin Anda di menu ${LABEL_MENU_LKJIP[menu]} hanya melihat, jadi perubahan tidak disimpan. Hubungi Admin kalau memang perlu mengubahnya.`,
  }, { status: 403 });
}

/** Endpoint milik menu baca saja (Unduh & Pratinjau): menu harus terbuka (bukan TIDAK). */
export async function tolakKecualiLihat(s: GuardedSession, menu: MenuLkjip): Promise<NextResponse | null> {
  if ((await petaIzinLkjip(s.userId, s.role))[menu] !== 'TIDAK') return null;
  return NextResponse.json({ ok: false, code: 'MENU_TERTUTUP', msg: `Menu ${LABEL_MENU_LKJIP[menu]} tidak dibuka untuk akun Anda.` }, { status: 403 });
}
