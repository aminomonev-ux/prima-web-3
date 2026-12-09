-- migration-bba-sub-kelompok.sql — Golongan KIB & sub kelompok (docs/konsep/bba/CONCEPT-bba-master-pohon.md §3)
-- WAJIB dijalankan di server kantor SEBELUM kodenya dipasang: Master, form Rencana/Penawaran, dan Tempatkan
-- membaca kolom induk_id / golongan / ruas.
--
-- Kelompok KIB jadi dua tingkat: golongan resmi (TANAH … KDP) dan sub kelompok di bawahnya. ALKES & ALDOK, yang
-- selama ini berdiri sejajar, dipindah jadi sub PERALATAN DAN MESIN. Teks `kelompok_kib` yang sudah tersimpan di
-- rekening, barang, rencana, dan surat penawaran TIDAK diubah: ia tetap nama kelompok yang paling rinci.
--
-- `ruas` = ruas kode rekening belanja modal yang jatuh ke kelompok itu ("2" = seluruh kelompok 2,
-- "2.07" = rincian 07 di kelompok 2); cermin SUSUNAN_KELOMPOK_KIB di lib/bba/kategori.ts.
--
-- Aman dijalankan ulang KECUALI pernyataan ALTER (kolom yang sudah ada dijawab ER_DUP_FIELDNAME 1060 — abaikan,
-- lalu jalankan sisanya).

ALTER TABLE bba_kelompok_kib
  ADD COLUMN induk_id INT UNSIGNED NULL COMMENT 'Terisi = sub kelompok di bawah golongan ini' AFTER nama,
  ADD COLUMN golongan CHAR(1) NULL COMMENT 'Golongan KIB A–F (hanya tingkat atas)' AFTER induk_id,
  ADD COLUMN ruas VARCHAR(64) NULL COMMENT 'Ruas kode rekening belanja modal: 2.07, 5, atau beberapa dipisah koma' AFTER golongan,
  ADD KEY idx_bkk_induk (induk_id);

-- Golongan resmi. ASET TETAP LAINNYA (KIB E) jadi bawaan — dulu kelompok buatan sendiri yang bisa terhapus.
INSERT IGNORE INTO bba_kelompok_kib (nama, bawaan, urutan) VALUES
  ('ASET TETAP LAINNYA', 1, 5),
  ('ASET TAK BERWUJUD',  0, 7);

UPDATE bba_kelompok_kib SET golongan = 'A', ruas = '1', urutan = 1 WHERE nama = 'TANAH';
UPDATE bba_kelompok_kib SET golongan = 'B', ruas = '2', urutan = 2 WHERE nama = 'PERALATAN DAN MESIN';
UPDATE bba_kelompok_kib SET golongan = 'C', ruas = '3', urutan = 3 WHERE nama = 'GEDUNG DAN BANGUNAN';
UPDATE bba_kelompok_kib SET golongan = 'D', ruas = '4', urutan = 4 WHERE nama = 'JALAN, IRIGASI, DAN JARINGAN';
UPDATE bba_kelompok_kib SET golongan = 'E', ruas = '5', urutan = 5, bawaan = 1 WHERE nama = 'ASET TETAP LAINNYA';
UPDATE bba_kelompok_kib SET golongan = 'F', urutan = 6 WHERE nama = 'KONSTRUKSI DALAM PENGERJAAN (KDP)';
UPDATE bba_kelompok_kib SET ruas = '6,5.08', urutan = 7 WHERE nama = 'ASET TAK BERWUJUD';

-- Sub kelompok bawaan di bawah PERALATAN DAN MESIN, mengikuti rincian kode rekening.
INSERT IGNORE INTO bba_kelompok_kib (nama, bawaan, urutan) VALUES
  ('ALAT BESAR',                 0, 21),
  ('KENDARAAN',                  0, 22),
  ('ALAT BENGKEL & UKUR',        0, 23),
  ('ALAT KANTOR & RUMAH TANGGA', 0, 25),
  ('STUDIO & KOMUNIKASI',        0, 26),
  ('KOMPUTER',                   0, 30);

UPDATE bba_kelompok_kib s JOIN bba_kelompok_kib p ON p.nama = 'PERALATAN DAN MESIN'
   SET s.induk_id = p.id,
       s.ruas = CASE s.nama
         WHEN 'ALAT BESAR' THEN '2.01' WHEN 'KENDARAAN' THEN '2.02' WHEN 'ALAT BENGKEL & UKUR' THEN '2.03'
         WHEN 'ALAT KANTOR & RUMAH TANGGA' THEN '2.05' WHEN 'STUDIO & KOMUNIKASI' THEN '2.06'
         WHEN 'ALKES & ALDOK' THEN '2.07' WHEN 'KOMPUTER' THEN '2.10' END,
       s.urutan = CASE s.nama WHEN 'ALKES & ALDOK' THEN 27 ELSE s.urutan END
 WHERE s.nama IN ('ALAT BESAR', 'KENDARAAN', 'ALAT BENGKEL & UKUR', 'ALAT KANTOR & RUMAH TANGGA', 'STUDIO & KOMUNIKASI', 'ALKES & ALDOK', 'KOMPUTER')
   AND s.induk_id IS NULL AND s.ruas IS NULL;
