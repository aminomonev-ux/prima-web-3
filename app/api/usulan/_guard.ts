// app/api/usulan/_guard.ts — sakelar pemeliharaan modul Usulan Kebutuhan.
// Konsep: docs/konsep/sistem/CONCEPT-pusat-akses-satu-pintu.md §17.2 Tahap 1 (A1), temuan T-1.
//
// Kenapa berkas ini baru lahir sekarang: `app_status_usulan_aset` sudah punya baris
// di `app_config`, sudah punya tombol di Admin Panel, dan sudah membuat kartunya abu
// di /menu — tapi tidak ada satu pun halaman atau route yang membacanya. Mematikan
// modul Usulan berarti "kartunya abu"; mengetik `/usulan-kebutuhan` langsung tetap
// masuk penuh, baca DAN tulis. Itu persis L72/T1, dan gate G tidak menangkapnya
// karena daftar modulnya ditulis tangan dan Usulan tidak ada di dalamnya.
//
// Sengaja TIDAK dilebur ke pemeriksaan peran yang sudah ada di tiap route: hasilnya
// akan jadi 403 padahal ini 503. "Modul sedang dimatikan" akan hilang sendiri;
// "Anda tidak berhak" perlu minta akses. Penerimanya harus bisa membedakan.
//
// Pagar peran tetap ditulis sebaris di tiap handler (isKasubag/isBidang/…); sejak Pusat
// Kendali Tahap 5b ada lapis izin per menu di bawahnya (`tolakKecualiEdit`).
import { NextResponse } from 'next/server'
import { modulMati } from '@/lib/security/guard'
import { APP_USULAN, getPetaPenimpa } from '@/lib/data/menu-access'
import { keyMenuUsulan } from '@/lib/registry/menu-apps'
import { LABEL_MENU_USULAN, bolehEdit, izinMenu, type MenuUsulan } from '@/lib/usulan/peran'

export const FLAG_USULAN = 'app_status_usulan_aset'

/**
 * Dipanggil di TIAP handler, sesudah `getSession()` dan sebelum apa pun yang
 * menyentuh data:
 *
 *   const mati = await usulanMati(session.role)
 *   if (mati) return mati
 *
 * `role` WAJIB dioper supaya `PERAN_TEMBUS_SAKELAR` (SUPER_ADMIN) tetap bisa masuk
 * memeriksa saat modulnya dimatikan — sama seperti di layar. Lupa mengopernya tidak
 * menimbulkan galat apa pun, cuma membuat SUPER_ADMIN ikut ditolak 503; yang
 * menangkapnya `scripts/test-sesi-dicabut.mts`, bukan tsc.
 */
export function usulanMati(role?: string) {
  return modulMati([FLAG_USULAN], { role })
}

// ─── Izin per menu (Pusat Kendali Tahap 5b, §13.2) ───────────────────────────
// Lapis KEDUA, sesudah `usulanMati` + pagar PERAN yang sudah ada di tiap handler: di dalam modul, menu ini boleh
// diubah? Langkah alur memakai `hanyaUntukPeran`, jadi lapis ini hanya mempersempit. Pagu BLUD & Batas Waktu
// (lewat `/api/config`) justru menggantikan daftar peran — lihat `lib/usulan/peran.ts`.

type Sesi = { userId: number; role: string }

/** `null` = boleh. Balasan memakai kunci `message`, bentuk balasan modul Usulan. */
export async function tolakKecualiEdit(s: Sesi, menu: MenuUsulan): Promise<NextResponse | null> {
  const penimpa = await getPetaPenimpa(s.userId, s.role, APP_USULAN)
  const p = penimpa.get(keyMenuUsulan(menu)) ?? null
  if (bolehEdit(s.role, menu, p)) return null
  const ditutup = izinMenu(s.role, menu, p) === 'TIDAK'
  return NextResponse.json({
    ok: false, code: ditutup ? 'MENU_TERTUTUP' : 'MENU_BACA_SAJA',
    message: ditutup
      ? `Menu ${LABEL_MENU_USULAN[menu]} tidak dibuka untuk akun Anda. Hubungi Admin kalau memang perlu.`
      : `Izin Anda di menu ${LABEL_MENU_USULAN[menu]} hanya melihat, jadi perubahan tidak disimpan. Hubungi Admin kalau memang perlu mengubahnya.`,
  }, { status: 403 })
}
