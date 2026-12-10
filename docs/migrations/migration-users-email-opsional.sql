-- migration-users-email-opsional.sql  -- Email akun jadi opsional (2026-12-07).
-- Konsep: docs/konsep/sistem/CONCEPT-pusat-kendali.md §2.4d.
--
-- WAJIB dijalankan di server kantor SEBELUM kodenya dipasang: tanpa ini, membuat akun tanpa email ditolak
-- (kolomnya masih NOT NULL) dan Pusat Akses menyebut nama berkas ini di pesannya.
--
-- Di edisi intranet email tidak dipakai untuk masuk (login lewat username), pengiriman email tidak terpasang, dan
-- reset kata sandi lewat Super Admin — tetapi kolomnya NOT NULL, jadi admin terpaksa mengarang alamat.
-- Kolomnya TETAP ada dan TETAP unik: MySQL mengizinkan banyak baris NULL pada indeks unik, jadi email yang diisi
-- tetap tidak boleh kembar. Tidak ada baris yang diubah.
--
-- Aman dijalankan ulang (MODIFY ke bentuk yang sama tidak mengubah apa pun).
-- Periksa sesudahnya:  SHOW COLUMNS FROM users LIKE 'email';   -- kolom Null harus YES

ALTER TABLE users MODIFY email VARCHAR(100) NULL DEFAULT NULL;
