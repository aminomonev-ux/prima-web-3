-- ═══════════════════════════════════════════════════════════════════════════════════════════════════
-- PRIMA — E-Anggaran: isi master kelompok belanja (sub-jenis) sesuai Tabel 26–28 LKJIP
-- Konsep: docs/konsep/lkjip/CONCEPT-lkjip-kelompok-belanja.md
--
-- Kenapa: migrasi `migration-kinerja-kelompok-belanja.sql` sengaja tidak men-seed nama sub-jenis.
-- Daftar resmi diambil dari LKJIP RSJD dr. Amino Gondohutomo Tahun 2025:
--   • Tabel 26 — Belanja Pegawai (5 sub-jenis)
--   • Tabel 27 — Belanja Barang dan Jasa (3 sub-jenis)
--   • Tabel 28 — Belanja Modal (6 sub-jenis)
--
-- Aman diulang (idempoten): kunci unik `(jenis, nama)` + INSERT IGNORE, jadi baris yang sudah ada
-- dilewati dan tidak diubah. Baris yang namanya sudah diubah admin akan ditambahkan lagi dari daftar ini.
-- Jalankan di server kantor sebelum memakai panel Master → Kelompok Belanja:
--   mysql -u <user> -p <database> < data-kinerja-kelompok-belanja-20261218.sql
-- ═══════════════════════════════════════════════════════════════════════════════════════════════════
SET NAMES utf8mb4;

INSERT IGNORE INTO kinerja_kelompok_belanja (jenis, nama, urut) VALUES
  -- Tabel 26 — Belanja Pegawai
  ('PEGAWAI', 'Gaji dan Tunjangan PNS', 1),
  ('PEGAWAI', 'Tambahan Penghasilan PNS', 2),
  ('PEGAWAI', 'Gaji dan Tunjangan PPPK', 3),
  ('PEGAWAI', 'Tambahan Penghasilan PPPK', 4),
  ('PEGAWAI', 'Belanja Pegawai BLUD', 5),
  -- Tabel 27 — Belanja Barang dan Jasa
  ('BARANG_JASA', 'Belanja Barang & Jasa BLUD', 1),
  ('BARANG_JASA', 'Belanja Barang & Jasa APBD', 2),
  ('BARANG_JASA', 'Belanja Barang DBHCHT', 3),
  -- Tabel 28 — Belanja Modal
  ('MODAL', 'Belanja Pengadaan Peralatan dan Mesin BLUD', 1),
  ('MODAL', 'Belanja Pengadaan Aset Tetap Lainnya BLUD', 2),
  ('MODAL', 'Pengadaan Alat Kesehatan dan Kedokteran – DAK Fisik', 3),
  ('MODAL', 'Pengadaan Alat Kesehatan dan Kedokteran – DBHCHT', 4),
  ('MODAL', 'Pengadaan Prasarana Ambulance – DAK Fisik', 5),
  ('MODAL', 'Pengadaan Prasarana Ambulance – DBHCHT', 6);

-- Laporan sesudah isi (baca saja): jumlah sub-jenis per jenis belanja.
SELECT jenis, COUNT(*) AS jumlah_sub_jenis
FROM kinerja_kelompok_belanja
GROUP BY jenis;
