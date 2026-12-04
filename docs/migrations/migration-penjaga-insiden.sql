-- migration-penjaga-insiden.sql
-- Pusat Kendali Tahap 7 — Penjaga fase 1. Konsep: docs/konsep/sistem/CONCEPT-pusat-kendali.md §6, §8.
-- WAJIB dijalankan di server kantor SEBELUM kodenya dipasang: cron penjaga, tab Insiden, lencana Super Admin,
-- dan purge-retention membaca tabel ini.
--
-- Satu baris = satu dugaan (aturan + akun). Sinyalnya TIDAK disalin: tetap di audit_log, ditunjuk lewat rentang id
-- (audit_awal..audit_akhir). Tidak ada IP, isi permintaan, sandi, atau token yang disimpan di sini.
-- Retensi 1 tahun lewat cron purge-retention.
CREATE TABLE IF NOT EXISTS penjaga_insiden (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  kode           VARCHAR(24)  NOT NULL,
  tingkat        ENUM('RENDAH','SEDANG','TINGGI','KRITIS') NOT NULL,
  status         ENUM('BARU','DIPERIKSA','SELESAI','DIABAIKAN') NOT NULL DEFAULT 'BARU',
  user_id        INT          NULL,
  username       VARCHAR(50)  NULL,
  jumlah         INT          NOT NULL DEFAULT 0,
  audit_awal     BIGINT       NOT NULL,
  audit_akhir    BIGINT       NOT NULL,
  jendela_mulai  DATETIME     NOT NULL,
  jendela_akhir  DATETIME     NOT NULL,
  ringkasan      VARCHAR(255) NOT NULL,
  catatan        VARCHAR(500) NULL,
  ditangani_oleh VARCHAR(50)  NULL,
  ditangani_pada DATETIME     NULL,
  created_at     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_pi_status (status, tingkat, created_at),
  INDEX idx_pi_kode_akun (kode, user_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Dipakai pemantau (baris konteks per jenis + waktu) DAN saringan Jejak Audit (J1).
-- Kalau indeks ini sudah ada, MySQL menjawab ER_DUP_KEYNAME (1061) — aman diabaikan.
CREATE INDEX idx_audit_log_event_waktu ON audit_log (event_type, created_at);
