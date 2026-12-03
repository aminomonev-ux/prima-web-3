import { buatGuardModul, type GuardedSession } from '@/lib/security/app-guard';
import { NextResponse } from 'next/server';
import { isIkiRole } from '@/lib/data/iki-schemas';
import { bolehEditIki, petaIzinIki } from '@/lib/iki/izin-server';
import { LABEL_MENU_IKI, type MenuIki } from '@/lib/iki/izin-menu';

export type { GuardedSession };

// Akses: SUPER_ADMIN/ADMIN, atau role lain yang punya app_access 'iki'
// (diatur Admin Panel → User Management).
// T1: argumen ketiga = sakelar maintenance (lihat catatan di app-guard.ts).
export const guard = buatGuardModul(isIkiRole, 'message', 'app_status_iki');

// ─── Izin per menu (Pusat Kendali W3, §13.2 Tahap 5c) ────────────────────────
// Lapis KEDUA sesudah `guard()`, sebelum batas laju & isian. Dipanggil di SETIAP handler tulis — tombol mati di layar
// hanya cerminnya (L82). Pemindai `scripts/_pagar-menu.mjs` gagal bila ada handler tulis tanpa pagar ini.

/** `null` = boleh. Pesan di `message` (bentuk balasan modul ini) — menyebut menunya. */
export async function tolakKecualiEdit(s: GuardedSession, menu: MenuIki): Promise<NextResponse | null> {
  if (await bolehEditIki(s.userId, s.role, menu)) return null;
  const tertutup = (await petaIzinIki(s.userId, s.role))[menu] === 'TIDAK';
  return NextResponse.json({
    ok: false, code: tertutup ? 'MENU_TERTUTUP' : 'MENU_BACA_SAJA',
    message: tertutup
      ? `Menu ${LABEL_MENU_IKI[menu]} tidak dibuka untuk akun Anda.`
      : `Izin Anda di menu ${LABEL_MENU_IKI[menu]} hanya melihat, jadi perubahan tidak disimpan. Hubungi Admin kalau memang perlu mengubahnya.`,
  }, { status: 403 });
}

/** Endpoint milik satu menu baca saja (Unduh): menu harus terbuka (bukan TIDAK). */
export async function tolakKecualiLihat(s: GuardedSession, menu: MenuIki): Promise<NextResponse | null> {
  if ((await petaIzinIki(s.userId, s.role))[menu] !== 'TIDAK') return null;
  return NextResponse.json({ ok: false, code: 'MENU_TERTUTUP', message: `Menu ${LABEL_MENU_IKI[menu]} tidak dibuka untuk akun Anda.` }, { status: 403 });
}
