-- migration-kinerja-kelompok-belanja.sql
-- Master kelompok belanja global (semua tahun) + penanda sub-jenis per baris SSK.
-- Konsep: docs/konsep/lkjip/CONCEPT-lkjip-kelompok-belanja.md
--
-- KENAPA: tabel LKJIP 25–28 mengelompokkan realisasi menurut jenis belanja
-- (Pegawai, Barang dan Jasa, Modal) dan sub-jenisnya. Penanda disimpan sebagai
-- id ke master global supaya ganti nama sub-jenis otomatis ikut di semua tahun
-- dan semua versi SSK; tingkat 1 diturunkan dari kolom `jenis` master.
--
-- WAJIB dijalankan di server kantor SEBELUM kodenya dipasang: API SSK membaca
-- kolom `kelompok_belanja_id` dan API master kelompok membaca tabel ini.

CREATE TABLE IF NOT EXISTS kinerja_kelompok_belanja (
  id         INT          NOT NULL AUTO_INCREMENT PRIMARY KEY,
  jenis      ENUM('PEGAWAI','BARANG_JASA','MODAL') NOT NULL,
  nama       VARCHAR(255) NOT NULL,
  urut       INT          NOT NULL DEFAULT 0,
  created_at DATETIME     NOT NULL DEFAULT NOW(),
  updated_at DATETIME     NOT NULL DEFAULT NOW() ON UPDATE NOW(),
  UNIQUE KEY uq_kkb_jenis_nama (jenis, nama)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Tidak ada seed sub-jenis: daftar resmi Tabel 26–28 diisi lewat Master → Kelompok Belanja.

ALTER TABLE kinerja_ssk
  ADD COLUMN kelompok_belanja_id INT NULL DEFAULT NULL
    COMMENT 'Soft-FK ke kinerja_kelompok_belanja.id — sub-jenis belanja baris SSK' AFTER subkegiatan,
  ADD INDEX idx_ks_kelompok_belanja (kelompok_belanja_id),
  ADD CONSTRAINT fk_ks_kelompok_belanja FOREIGN KEY (kelompok_belanja_id)
    REFERENCES kinerja_kelompok_belanja(id) ON DELETE RESTRICT;
