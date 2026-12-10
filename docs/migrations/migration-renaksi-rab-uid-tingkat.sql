-- migration-renaksi-rab-uid-tingkat.sql — baris RAB mendapat identitas tetap (uid) dan tingkat kelompok.
-- Konsep: docs/konsep/renaksi/CONCEPT-renaksi-rab.md §17 (penggabungan bentrok simpan) dan §18 (dokumen bertingkat).
--
-- WAJIB dijalankan di server kantor SEBELUM kodenya dipasang, SESUDAH migration-renaksi-rab.sql: Simpan dan baca
-- dokumen RAB menyebut kedua kolom ini.
-- Dijalankan sekali. Diulang → galat 1060 "Duplicate column" di perintah pertama; itu artinya sudah ada, aman diabaikan.

ALTER TABLE renaksi_rab_baris
  ADD COLUMN uid CHAR(12) NOT NULL DEFAULT '' COMMENT 'Identitas baris lintas simpanan (a-z0-9), unik per dokumen - bahan penggabungan bentrok' AFTER urutan,
  ADD COLUMN tingkat TINYINT UNSIGNED NOT NULL DEFAULT 1 COMMENT 'Kedalaman baris KELOMPOK, 1 = teratas (rincian selalu 1)' AFTER tipe;

-- Baris yang sudah ada diberi identitas acak (12 heksadesimal). MD5 atas id + UUID + RAND: tiap baris dihitung sendiri.
UPDATE renaksi_rab_baris SET uid = LEFT(MD5(CONCAT(id, '-', UUID(), '-', RAND())), 12) WHERE uid = '';

ALTER TABLE renaksi_rab_baris ADD UNIQUE KEY uq_rab_baris_uid (rab_id, uid);
