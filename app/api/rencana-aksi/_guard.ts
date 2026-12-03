import { buatGuardModul, type GuardedSession } from '@/lib/security/app-guard';
import { NextResponse } from 'next/server';
import { isRencanaAksiRole } from '@/lib/data/rencana-aksi-schemas';
import { bolehEditRenaksi, petaIzinRenaksi } from '@/lib/renaksi/izin-server';
import { LABEL_MENU_RENAKSI, type MenuRenaksi } from '@/lib/renaksi/peran';

export type { GuardedSession };

// Akses: SUPER_ADMIN/ADMIN, atau role lain yang punya app_access 'rencana_aksi'
// (diatur Admin Panel → User Management).
//
// Field pesannya `error`, bukan `message` — bentuk balasan dipertahankan supaya klien
// tidak perlu disentuh. Yang DIseragamkan cuma nama kunci hasilnya: dulu `response`,
// sekarang `res` seperti tiga modul lain, supaya tidak ada lagi dua ejaan untuk hal
// yang sama. tsc menandai tiap pemakaian lama.
// T1: argumen ketiga = sakelar maintenance. Tanpa ini, mematikan modul dari Admin
// Panel cuma membuat kartunya abu di /menu — mengetik /rencana-aksi langsung tetap
// tembus. Kunci flagnya sama dengan yang dipakai kartu menu (`app_status_${card.id}`).
export const guard = buatGuardModul(isRencanaAksiRole, 'error', 'app_status_rencana_aksi');

// ─── Izin per menu (Pusat Kendali W3, §13.2) ─────────────────────────────────
// Lapis KEDUA sesudah `guard()`: di dalam modul, menu ini boleh diubah? Dipanggil di SETIAP handler tulis (atau per
// `action` PATCH) sebelum membaca isian — tombol mati di layar hanya cerminnya (L82). Pemindai
// `scripts/_pagar-menu.mjs` gagal bila ada handler tulis tanpa pagar ini.

/** `null` = boleh. Pesan di `error` (bentuk balasan modul ini) — menyebut menunya. */
export async function tolakKecualiEdit(s: GuardedSession, menu: MenuRenaksi): Promise<NextResponse | null> {
  if (await bolehEditRenaksi(s.userId, s.role, menu)) return null;
  return NextResponse.json({
    ok: false, code: 'MENU_BACA_SAJA',
    error: `Izin Anda di menu ${LABEL_MENU_RENAKSI[menu]} hanya melihat, jadi perubahan tidak disimpan. Hubungi Admin kalau memang perlu mengubahnya.`,
  }, { status: 403 });
}

/** Endpoint BACA milik satu layar: menu harus terbuka (bukan TIDAK). */
export async function tolakKecualiLihat(s: GuardedSession, menu: MenuRenaksi): Promise<NextResponse | null> {
  if ((await petaIzinRenaksi(s.userId, s.role))[menu] !== 'TIDAK') return null;
  return NextResponse.json({ ok: false, code: 'MENU_TERTUTUP', error: `Menu ${LABEL_MENU_RENAKSI[menu]} tidak dibuka untuk akun Anda.` }, { status: 403 });
}
