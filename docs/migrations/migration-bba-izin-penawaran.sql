-- migration-bba-izin-penawaran.sql — Penawaran Rekanan jadi bagian izin BBA sendiri (2026-12-01).
--
-- Dulu siapa pun yang EDIT bagian Rencana ATAU Pengadaan otomatis boleh mengubah Penawaran. Kini Penawaran bagian sendiri
-- (lib/bba/peran.ts) yang diatur di Admin Panel; bawaan kode: SUPER_ADMIN/ADMIN/PROGRAM = Ubah, lainnya = Lihat.
-- Migrasi ini menyalin izin Ubah yang PERNAH diberikan lewat Admin Panel (per orang di Pusat Akses, per peran di matriks
-- Peran) untuk Rencana/Pengadaan menjadi Ubah Penawaran — supaya tidak ada petugas yang mendadak kehilangan haknya.
--
-- Hanya MENAMBAH (INSERT IGNORE): pengaturan Penawaran yang sudah ada tidak ditimpa. Aman dijalankan ulang, aman sebelum
-- atau sesudah kodenya dipasang (kode lama tidak membaca key ini). Tanpa perubahan skema.
-- Sesudahnya: cek dengan blok "cek" di paling bawah — kedua angka harus 0.

INSERT IGNORE INTO menu_user_access (user_id, app_key, menu_key, izin, updated_by)
SELECT DISTINCT user_id, 'buku_besar_aset', 'buku_besar_aset.penawaran', 'EDIT', updated_by
FROM menu_user_access
WHERE app_key = 'buku_besar_aset'
  AND menu_key IN ('buku_besar_aset.rencana', 'buku_besar_aset.pengadaan')
  AND izin = 'EDIT';

INSERT IGNORE INTO menu_role_access (app_key, role, menu_key, izin, updated_by)
SELECT DISTINCT 'buku_besar_aset', role, 'buku_besar_aset.penawaran', 'EDIT', updated_by
FROM menu_role_access
WHERE app_key = 'buku_besar_aset'
  AND menu_key IN ('buku_besar_aset.rencana', 'buku_besar_aset.pengadaan')
  AND izin = 'EDIT';

-- ── cek (hanya membaca) ──────────────────────────────────────────────────────────────────────────────
-- orang_belum / peran_belum = pemegang Ubah Rencana/Pengadaan dari Admin Panel yang belum punya baris Penawaran.
SELECT
  (SELECT COUNT(DISTINCT a.user_id) FROM menu_user_access a
     WHERE a.app_key = 'buku_besar_aset' AND a.menu_key IN ('buku_besar_aset.rencana', 'buku_besar_aset.pengadaan') AND a.izin = 'EDIT'
       AND NOT EXISTS (SELECT 1 FROM menu_user_access b WHERE b.user_id = a.user_id AND b.app_key = 'buku_besar_aset' AND b.menu_key = 'buku_besar_aset.penawaran')) AS orang_belum,
  (SELECT COUNT(DISTINCT a.role) FROM menu_role_access a
     WHERE a.app_key = 'buku_besar_aset' AND a.menu_key IN ('buku_besar_aset.rencana', 'buku_besar_aset.pengadaan') AND a.izin = 'EDIT'
       AND NOT EXISTS (SELECT 1 FROM menu_role_access b WHERE b.role = a.role AND b.app_key = 'buku_besar_aset' AND b.menu_key = 'buku_besar_aset.penawaran')) AS peran_belum;
