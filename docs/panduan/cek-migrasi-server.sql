-- ═══ PRIMA — Cek migrasi yang belum dijalankan (BACA SAJA, tidak mengubah apa pun) ═══
-- Dibuat otomatis oleh: node scripts/buat-cek-migrasi.mjs — jangan disunting tangan.
-- Jalankan di database PRIMA server kantor (HeidiSQL/phpMyAdmin/mysql CLI, database aktif = DB PRIMA).
-- status: BELUM = belum dijalankan · SEBAGIAN = sebagian bagiannya belum ada · SUDAH · TERGANTIKAN
--   (migrasi lama yang hasilnya sudah diubah migrasi lain — tidak perlu dijalankan).
-- Migrasi yang cuma mengubah DATA dinilai dari sisa baris yang belum dibereskan.
-- Hasil diurutkan: yang perlu dijalankan di atas. Jalankan migrasinya sesuai urutan berkas.

SELECT migrasi,
       CASE WHEN syarat = 0 THEN 'TERGANTIKAN'
            WHEN terpenuhi = syarat THEN 'SUDAH'
            WHEN terpenuhi = 0 THEN 'BELUM'
            ELSE 'SEBAGIAN' END AS status,
       CONCAT(terpenuhi, '/', syarat) AS penanda,
       yang_kurang
FROM (
SELECT 'migration-018-master-akun.sql' AS migrasi, 1 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'master_akun'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'master_akun'), NULL, 'tabel master_akun')) AS yang_kurang
UNION ALL
SELECT 'migration-019-blud-chain-l7-l8.sql' AS migrasi, 2 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'dpa_blud' AND COLUMN_NAME = 'tipe_baris' AND LOWER(COLUMN_TYPE) = 'enum(''grandmaster'',''master'',''child'',''leader'',''member'',''pleton-leader'',''pleton-member'',''ketua-kelompok-a'',''anggota-kelompok-a'',''ketua-kelompok-b'',''anggota-kelompok-b'',''l7-head'',''l7-sub'',''l8-head'',''l8-sub'')' AND IS_NULLABLE = 'NO'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pergeseran_dpa' AND COLUMN_NAME = 'tipe_baris' AND LOWER(COLUMN_TYPE) = 'enum(''grandmaster'',''master'',''child'',''leader'',''member'',''pleton-leader'',''pleton-member'',''ketua-kelompok-a'',''anggota-kelompok-a'',''ketua-kelompok-b'',''anggota-kelompok-b'',''l7-head'',''l7-sub'',''l8-head'',''l8-sub'')' AND IS_NULLABLE = 'NO'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'dpa_blud' AND COLUMN_NAME = 'tipe_baris' AND LOWER(COLUMN_TYPE) = 'enum(''grandmaster'',''master'',''child'',''leader'',''member'',''pleton-leader'',''pleton-member'',''ketua-kelompok-a'',''anggota-kelompok-a'',''ketua-kelompok-b'',''anggota-kelompok-b'',''l7-head'',''l7-sub'',''l8-head'',''l8-sub'')' AND IS_NULLABLE = 'NO'), NULL, 'dpa_blud.tipe_baris jadi enum(''grandmaster'',''master'',''child'',''leader'',''member'',''pleton-leader'',''pleton-member'',''ketua-kelompok-a'',''anggota-kelompok-a'',''ketua-kelompok-b'',''anggota-kelompok-b'',''l7-head'',''l7-sub'',''l8-head'',''l8-sub'') NOT NULL'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pergeseran_dpa' AND COLUMN_NAME = 'tipe_baris' AND LOWER(COLUMN_TYPE) = 'enum(''grandmaster'',''master'',''child'',''leader'',''member'',''pleton-leader'',''pleton-member'',''ketua-kelompok-a'',''anggota-kelompok-a'',''ketua-kelompok-b'',''anggota-kelompok-b'',''l7-head'',''l7-sub'',''l8-head'',''l8-sub'')' AND IS_NULLABLE = 'NO'), NULL, 'pergeseran_dpa.tipe_baris jadi enum(''grandmaster'',''master'',''child'',''leader'',''member'',''pleton-leader'',''pleton-member'',''ketua-kelompok-a'',''anggota-kelompok-a'',''ketua-kelompok-b'',''anggota-kelompok-b'',''l7-head'',''l7-sub'',''l8-head'',''l8-sub'') NOT NULL')) AS yang_kurang
UNION ALL
SELECT 'migration-020-kinerja-ssk-versi.sql' AS migrasi, 8 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_ssk' AND COLUMN_NAME = 'versi_tipe'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_ssk' AND COLUMN_NAME = 'versi_seq'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_ssk' AND COLUMN_NAME = 'canonical_id'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_ssk' AND COLUMN_NAME = 'parent_versi_id'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_ssk' AND COLUMN_NAME = 'locked_at'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_ssk' AND COLUMN_NAME = 'is_nullified'))
 + (EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_ssk' AND INDEX_NAME = 'idx_ks_versi'))
 + (EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_ssk' AND INDEX_NAME = 'idx_ks_canonical'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_ssk' AND COLUMN_NAME = 'versi_tipe'), NULL, 'kolom kinerja_ssk.versi_tipe'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_ssk' AND COLUMN_NAME = 'versi_seq'), NULL, 'kolom kinerja_ssk.versi_seq'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_ssk' AND COLUMN_NAME = 'canonical_id'), NULL, 'kolom kinerja_ssk.canonical_id'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_ssk' AND COLUMN_NAME = 'parent_versi_id'), NULL, 'kolom kinerja_ssk.parent_versi_id'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_ssk' AND COLUMN_NAME = 'locked_at'), NULL, 'kolom kinerja_ssk.locked_at'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_ssk' AND COLUMN_NAME = 'is_nullified'), NULL, 'kolom kinerja_ssk.is_nullified'),
    IF(EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_ssk' AND INDEX_NAME = 'idx_ks_versi'), NULL, 'indeks kinerja_ssk.idx_ks_versi'),
    IF(EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_ssk' AND INDEX_NAME = 'idx_ks_canonical'), NULL, 'indeks kinerja_ssk.idx_ks_canonical')) AS yang_kurang
UNION ALL
SELECT 'migration-021-kinerja-realisasi-versi.sql' AS migrasi, 5 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_realisasi' AND COLUMN_NAME = 'ssk_canonical_id'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_realisasi' AND COLUMN_NAME = 'ssk_versi_tipe'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_realisasi' AND COLUMN_NAME = 'ssk_versi_seq'))
 + (EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_realisasi' AND INDEX_NAME = 'idx_kr_canonical'))
 + (EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_realisasi' AND INDEX_NAME = 'idx_kr_versi'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_realisasi' AND COLUMN_NAME = 'ssk_canonical_id'), NULL, 'kolom kinerja_realisasi.ssk_canonical_id'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_realisasi' AND COLUMN_NAME = 'ssk_versi_tipe'), NULL, 'kolom kinerja_realisasi.ssk_versi_tipe'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_realisasi' AND COLUMN_NAME = 'ssk_versi_seq'), NULL, 'kolom kinerja_realisasi.ssk_versi_seq'),
    IF(EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_realisasi' AND INDEX_NAME = 'idx_kr_canonical'), NULL, 'indeks kinerja_realisasi.idx_kr_canonical'),
    IF(EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_realisasi' AND INDEX_NAME = 'idx_kr_versi'), NULL, 'indeks kinerja_realisasi.idx_kr_versi')) AS yang_kurang
UNION ALL
SELECT 'migration-022-kinerja-versi-backfill.sql' AS migrasi, 1 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_ssk' AND INDEX_NAME = 'uq_ks_canonical_versi'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_ssk' AND INDEX_NAME = 'uq_ks_canonical_versi'), NULL, 'indeks kinerja_ssk.uq_ks_canonical_versi')) AS yang_kurang
UNION ALL
SELECT 'migration-024-rekap-pk.sql' AS migrasi, 1 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rekap_pk'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rekap_pk'), NULL, 'tabel rekap_pk')) AS yang_kurang
UNION ALL
SELECT 'migration-025-kode-besar.sql' AS migrasi, 1 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kode_besar'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kode_besar'), NULL, 'tabel kode_besar')) AS yang_kurang
UNION ALL
SELECT 'migration-027-penanggung-jawab.sql' AS migrasi, 1 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'penanggung_jawab'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'penanggung_jawab'), NULL, 'tabel penanggung_jawab')) AS yang_kurang
UNION ALL
SELECT 'migration-029-pk-tables.sql' AS migrasi, 8 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pk_sasaran'))
 + (EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pk_program'))
 + (EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pk_unit_kerja'))
 + (EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pk_unit_kerja_blud_pj'))
 + (EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pk_pejabat'))
 + (EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pk_dokumen'))
 + (EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pk_dokumen_lampiran'))
 + (EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pk_dokumen_anggaran'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pk_sasaran'), NULL, 'tabel pk_sasaran'),
    IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pk_program'), NULL, 'tabel pk_program'),
    IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pk_unit_kerja'), NULL, 'tabel pk_unit_kerja'),
    IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pk_unit_kerja_blud_pj'), NULL, 'tabel pk_unit_kerja_blud_pj'),
    IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pk_pejabat'), NULL, 'tabel pk_pejabat'),
    IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pk_dokumen'), NULL, 'tabel pk_dokumen'),
    IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pk_dokumen_lampiran'), NULL, 'tabel pk_dokumen_lampiran'),
    IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pk_dokumen_anggaran'), NULL, 'tabel pk_dokumen_anggaran')) AS yang_kurang
UNION ALL
SELECT 'migration-030-kinerja-sumber-3-tab-baru.sql' AS migrasi, 5 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_master' AND COLUMN_NAME = 'sumber' AND LOWER(COLUMN_TYPE) = 'enum(''gaji'',''blud'',''harlep'',''promkes'',''sarpras'',''obat'',''pemeliharaan'',''pembangunan'')' AND IS_NULLABLE = 'YES'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_rekening' AND COLUMN_NAME = 'sumber' AND LOWER(COLUMN_TYPE) = 'enum(''gaji'',''blud'',''harlep'',''promkes'',''sarpras'',''obat'',''pemeliharaan'',''pembangunan'')' AND IS_NULLABLE = 'NO'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_ssk' AND COLUMN_NAME = 'sumber' AND LOWER(COLUMN_TYPE) = 'enum(''gaji'',''blud'',''harlep'',''promkes'',''sarpras'',''obat'',''pemeliharaan'',''pembangunan'')' AND IS_NULLABLE = 'NO'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_realisasi_nomen' AND COLUMN_NAME = 'sumber' AND LOWER(COLUMN_TYPE) = 'enum(''gaji'',''blud'',''harlep'',''promkes'',''sarpras'',''obat'',''pemeliharaan'',''pembangunan'')' AND IS_NULLABLE = 'NO'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_realisasi' AND COLUMN_NAME = 'sumber' AND LOWER(COLUMN_TYPE) = 'enum(''gaji'',''blud'',''harlep'',''promkes'',''sarpras'',''obat'',''pemeliharaan'',''pembangunan'')' AND IS_NULLABLE = 'NO'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_master' AND COLUMN_NAME = 'sumber' AND LOWER(COLUMN_TYPE) = 'enum(''gaji'',''blud'',''harlep'',''promkes'',''sarpras'',''obat'',''pemeliharaan'',''pembangunan'')' AND IS_NULLABLE = 'YES'), NULL, 'kinerja_master.sumber jadi enum(''gaji'',''blud'',''harlep'',''promkes'',''sarpras'',''obat'',''pemeliharaan'',''pembangunan'') NULL'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_rekening' AND COLUMN_NAME = 'sumber' AND LOWER(COLUMN_TYPE) = 'enum(''gaji'',''blud'',''harlep'',''promkes'',''sarpras'',''obat'',''pemeliharaan'',''pembangunan'')' AND IS_NULLABLE = 'NO'), NULL, 'kinerja_rekening.sumber jadi enum(''gaji'',''blud'',''harlep'',''promkes'',''sarpras'',''obat'',''pemeliharaan'',''pembangunan'') NOT NULL'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_ssk' AND COLUMN_NAME = 'sumber' AND LOWER(COLUMN_TYPE) = 'enum(''gaji'',''blud'',''harlep'',''promkes'',''sarpras'',''obat'',''pemeliharaan'',''pembangunan'')' AND IS_NULLABLE = 'NO'), NULL, 'kinerja_ssk.sumber jadi enum(''gaji'',''blud'',''harlep'',''promkes'',''sarpras'',''obat'',''pemeliharaan'',''pembangunan'') NOT NULL'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_realisasi_nomen' AND COLUMN_NAME = 'sumber' AND LOWER(COLUMN_TYPE) = 'enum(''gaji'',''blud'',''harlep'',''promkes'',''sarpras'',''obat'',''pemeliharaan'',''pembangunan'')' AND IS_NULLABLE = 'NO'), NULL, 'kinerja_realisasi_nomen.sumber jadi enum(''gaji'',''blud'',''harlep'',''promkes'',''sarpras'',''obat'',''pemeliharaan'',''pembangunan'') NOT NULL'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_realisasi' AND COLUMN_NAME = 'sumber' AND LOWER(COLUMN_TYPE) = 'enum(''gaji'',''blud'',''harlep'',''promkes'',''sarpras'',''obat'',''pemeliharaan'',''pembangunan'')' AND IS_NULLABLE = 'NO'), NULL, 'kinerja_realisasi.sumber jadi enum(''gaji'',''blud'',''harlep'',''promkes'',''sarpras'',''obat'',''pemeliharaan'',''pembangunan'') NOT NULL')) AS yang_kurang
UNION ALL
SELECT 'migration-031-kinerja-realisasi-drop-turunan.sql' AS migrasi, 10 AS syarat,
  ((NOT EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_realisasi' AND COLUMN_NAME = 'pagu_awal'))
 + (NOT EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_realisasi' AND COLUMN_NAME = 'target_fisik'))
 + (NOT EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_realisasi' AND COLUMN_NAME = 'pct_fisik'))
 + (NOT EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_realisasi' AND COLUMN_NAME = 'akum_target_fisik'))
 + (NOT EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_realisasi' AND COLUMN_NAME = 'akum_real_fisik'))
 + (NOT EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_realisasi' AND COLUMN_NAME = 'akum_pct_fisik'))
 + (NOT EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_realisasi' AND COLUMN_NAME = 'akum_keuangan'))
 + (NOT EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_realisasi' AND COLUMN_NAME = 'akum_pct_keuangan'))
 + (NOT EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_realisasi' AND COLUMN_NAME = 'deviasi_fisik'))
 + (NOT EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_realisasi' AND COLUMN_NAME = 'deviasi_keuangan'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(NOT EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_realisasi' AND COLUMN_NAME = 'pagu_awal'), NULL, 'kolom lama kinerja_realisasi.pagu_awal masih ada'),
    IF(NOT EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_realisasi' AND COLUMN_NAME = 'target_fisik'), NULL, 'kolom lama kinerja_realisasi.target_fisik masih ada'),
    IF(NOT EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_realisasi' AND COLUMN_NAME = 'pct_fisik'), NULL, 'kolom lama kinerja_realisasi.pct_fisik masih ada'),
    IF(NOT EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_realisasi' AND COLUMN_NAME = 'akum_target_fisik'), NULL, 'kolom lama kinerja_realisasi.akum_target_fisik masih ada'),
    IF(NOT EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_realisasi' AND COLUMN_NAME = 'akum_real_fisik'), NULL, 'kolom lama kinerja_realisasi.akum_real_fisik masih ada'),
    IF(NOT EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_realisasi' AND COLUMN_NAME = 'akum_pct_fisik'), NULL, 'kolom lama kinerja_realisasi.akum_pct_fisik masih ada'),
    IF(NOT EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_realisasi' AND COLUMN_NAME = 'akum_keuangan'), NULL, 'kolom lama kinerja_realisasi.akum_keuangan masih ada'),
    IF(NOT EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_realisasi' AND COLUMN_NAME = 'akum_pct_keuangan'), NULL, 'kolom lama kinerja_realisasi.akum_pct_keuangan masih ada'),
    IF(NOT EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_realisasi' AND COLUMN_NAME = 'deviasi_fisik'), NULL, 'kolom lama kinerja_realisasi.deviasi_fisik masih ada'),
    IF(NOT EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_realisasi' AND COLUMN_NAME = 'deviasi_keuangan'), NULL, 'kolom lama kinerja_realisasi.deviasi_keuangan masih ada')) AS yang_kurang
UNION ALL
SELECT 'migration-032-rencana-aksi.sql' AS migrasi, 1 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rencana_aksi'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rencana_aksi'), NULL, 'tabel rencana_aksi')) AS yang_kurang
UNION ALL
SELECT 'migration-033-ra-progres-negatif.sql' AS migrasi, 1 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rencana_aksi' AND COLUMN_NAME = 'jenis' AND LOWER(COLUMN_TYPE) = 'enum(''akumulatif'',''progres positif'',''progres negatif'',''pengulangan'')' AND IS_NULLABLE = 'NO'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rencana_aksi' AND COLUMN_NAME = 'jenis' AND LOWER(COLUMN_TYPE) = 'enum(''akumulatif'',''progres positif'',''progres negatif'',''pengulangan'')' AND IS_NULLABLE = 'NO'), NULL, 'rencana_aksi.jenis jadi enum(''akumulatif'',''progres positif'',''progres negatif'',''pengulangan'') NOT NULL')) AS yang_kurang
UNION ALL
SELECT 'migration-034-ra-optimistic-locking.sql' AS migrasi, 1 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rencana_aksi' AND COLUMN_NAME = 'version'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rencana_aksi' AND COLUMN_NAME = 'version'), NULL, 'kolom rencana_aksi.version')) AS yang_kurang
UNION ALL
SELECT 'migration-035-ra-sasaran-parent.sql' AS migrasi, 1 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rencana_aksi' AND COLUMN_NAME = 'sasaran'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rencana_aksi' AND COLUMN_NAME = 'sasaran'), NULL, 'kolom rencana_aksi.sasaran')) AS yang_kurang
UNION ALL
SELECT 'migration-036-blud-locks.sql' AS migrasi, 1 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'blud_locks'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'blud_locks'), NULL, 'tabel blud_locks')) AS yang_kurang
UNION ALL
SELECT 'migration-037-role-promotion.sql' AS migrasi, 9 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'system_settings'))
 + (EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'role_promotion_requests'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'promotion_locked_until'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'promotion_failed_count'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'promotion_failed_at'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'probationary_until'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'probationary_from_role'))
 + (EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND INDEX_NAME = 'idx_users_promotion_lock'))
 + (EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND INDEX_NAME = 'idx_users_probation_until'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'system_settings'), NULL, 'tabel system_settings'),
    IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'role_promotion_requests'), NULL, 'tabel role_promotion_requests'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'promotion_locked_until'), NULL, 'kolom users.promotion_locked_until'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'promotion_failed_count'), NULL, 'kolom users.promotion_failed_count'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'promotion_failed_at'), NULL, 'kolom users.promotion_failed_at'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'probationary_until'), NULL, 'kolom users.probationary_until'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'probationary_from_role'), NULL, 'kolom users.probationary_from_role'),
    IF(EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND INDEX_NAME = 'idx_users_promotion_lock'), NULL, 'indeks users.idx_users_promotion_lock'),
    IF(EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND INDEX_NAME = 'idx_users_probation_until'), NULL, 'indeks users.idx_users_probation_until')) AS yang_kurang
UNION ALL
SELECT 'migration-038-email-log.sql' AS migrasi, 1 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'email_log'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'email_log'), NULL, 'tabel email_log')) AS yang_kurang
UNION ALL
SELECT 'migration-039-ra-outcome-fields.sql' AS migrasi, 3 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rencana_aksi' AND COLUMN_NAME = 'outcome_program'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rencana_aksi' AND COLUMN_NAME = 'outcome_kegiatan'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rencana_aksi' AND COLUMN_NAME = 'outcome_sub_kegiatan'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rencana_aksi' AND COLUMN_NAME = 'outcome_program'), NULL, 'kolom rencana_aksi.outcome_program'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rencana_aksi' AND COLUMN_NAME = 'outcome_kegiatan'), NULL, 'kolom rencana_aksi.outcome_kegiatan'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rencana_aksi' AND COLUMN_NAME = 'outcome_sub_kegiatan'), NULL, 'kolom rencana_aksi.outcome_sub_kegiatan')) AS yang_kurang
UNION ALL
SELECT 'migration-040-ra-anggaran-nominal.sql' AS migrasi, 1 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rencana_aksi' AND COLUMN_NAME = 'anggaran_nominal'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rencana_aksi' AND COLUMN_NAME = 'anggaran_nominal'), NULL, 'kolom rencana_aksi.anggaran_nominal')) AS yang_kurang
UNION ALL
SELECT 'migration-041-ra-bulanan.sql' AS migrasi, 2 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rencana_aksi' AND COLUMN_NAME = 'bulan_target'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rencana_aksi' AND COLUMN_NAME = 'bulan_realisasi'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rencana_aksi' AND COLUMN_NAME = 'bulan_target'), NULL, 'kolom rencana_aksi.bulan_target'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rencana_aksi' AND COLUMN_NAME = 'bulan_realisasi'), NULL, 'kolom rencana_aksi.bulan_realisasi')) AS yang_kurang
UNION ALL
SELECT 'migration-042-ra-tujuan-level.sql' AS migrasi, 2 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rencana_aksi' AND COLUMN_NAME = 'level' AND LOWER(COLUMN_TYPE) = 'enum(''tujuan'',''sasaran'',''program'',''kegiatan'',''sub-kegiatan'')' AND IS_NULLABLE = 'NO'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rencana_aksi' AND COLUMN_NAME = 'tujuan'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rencana_aksi' AND COLUMN_NAME = 'level' AND LOWER(COLUMN_TYPE) = 'enum(''tujuan'',''sasaran'',''program'',''kegiatan'',''sub-kegiatan'')' AND IS_NULLABLE = 'NO'), NULL, 'rencana_aksi.level jadi enum(''tujuan'',''sasaran'',''program'',''kegiatan'',''sub-kegiatan'') NOT NULL'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rencana_aksi' AND COLUMN_NAME = 'tujuan'), NULL, 'kolom rencana_aksi.tujuan')) AS yang_kurang
UNION ALL
SELECT 'migration-043-ra-decimal.sql' AS migrasi, 10 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rencana_aksi' AND COLUMN_NAME = 'target_rpjmd' AND LOWER(COLUMN_TYPE) = 'decimal(14,2)' AND IS_NULLABLE = 'NO'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rencana_aksi' AND COLUMN_NAME = 'target_tahunan' AND LOWER(COLUMN_TYPE) = 'decimal(14,2)' AND IS_NULLABLE = 'NO'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rencana_aksi' AND COLUMN_NAME = 'q1_target' AND LOWER(COLUMN_TYPE) = 'decimal(14,2)' AND IS_NULLABLE = 'NO'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rencana_aksi' AND COLUMN_NAME = 'q1_realisasi' AND LOWER(COLUMN_TYPE) = 'decimal(14,2)'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rencana_aksi' AND COLUMN_NAME = 'q2_target' AND LOWER(COLUMN_TYPE) = 'decimal(14,2)' AND IS_NULLABLE = 'NO'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rencana_aksi' AND COLUMN_NAME = 'q2_realisasi' AND LOWER(COLUMN_TYPE) = 'decimal(14,2)'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rencana_aksi' AND COLUMN_NAME = 'q3_target' AND LOWER(COLUMN_TYPE) = 'decimal(14,2)' AND IS_NULLABLE = 'NO'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rencana_aksi' AND COLUMN_NAME = 'q3_realisasi' AND LOWER(COLUMN_TYPE) = 'decimal(14,2)'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rencana_aksi' AND COLUMN_NAME = 'q4_target' AND LOWER(COLUMN_TYPE) = 'decimal(14,2)' AND IS_NULLABLE = 'NO'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rencana_aksi' AND COLUMN_NAME = 'q4_realisasi' AND LOWER(COLUMN_TYPE) = 'decimal(14,2)'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rencana_aksi' AND COLUMN_NAME = 'target_rpjmd' AND LOWER(COLUMN_TYPE) = 'decimal(14,2)' AND IS_NULLABLE = 'NO'), NULL, 'rencana_aksi.target_rpjmd jadi decimal(14,2) NOT NULL'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rencana_aksi' AND COLUMN_NAME = 'target_tahunan' AND LOWER(COLUMN_TYPE) = 'decimal(14,2)' AND IS_NULLABLE = 'NO'), NULL, 'rencana_aksi.target_tahunan jadi decimal(14,2) NOT NULL'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rencana_aksi' AND COLUMN_NAME = 'q1_target' AND LOWER(COLUMN_TYPE) = 'decimal(14,2)' AND IS_NULLABLE = 'NO'), NULL, 'rencana_aksi.q1_target jadi decimal(14,2) NOT NULL'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rencana_aksi' AND COLUMN_NAME = 'q1_realisasi' AND LOWER(COLUMN_TYPE) = 'decimal(14,2)'), NULL, 'rencana_aksi.q1_realisasi jadi decimal(14,2)'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rencana_aksi' AND COLUMN_NAME = 'q2_target' AND LOWER(COLUMN_TYPE) = 'decimal(14,2)' AND IS_NULLABLE = 'NO'), NULL, 'rencana_aksi.q2_target jadi decimal(14,2) NOT NULL'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rencana_aksi' AND COLUMN_NAME = 'q2_realisasi' AND LOWER(COLUMN_TYPE) = 'decimal(14,2)'), NULL, 'rencana_aksi.q2_realisasi jadi decimal(14,2)'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rencana_aksi' AND COLUMN_NAME = 'q3_target' AND LOWER(COLUMN_TYPE) = 'decimal(14,2)' AND IS_NULLABLE = 'NO'), NULL, 'rencana_aksi.q3_target jadi decimal(14,2) NOT NULL'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rencana_aksi' AND COLUMN_NAME = 'q3_realisasi' AND LOWER(COLUMN_TYPE) = 'decimal(14,2)'), NULL, 'rencana_aksi.q3_realisasi jadi decimal(14,2)'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rencana_aksi' AND COLUMN_NAME = 'q4_target' AND LOWER(COLUMN_TYPE) = 'decimal(14,2)' AND IS_NULLABLE = 'NO'), NULL, 'rencana_aksi.q4_target jadi decimal(14,2) NOT NULL'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rencana_aksi' AND COLUMN_NAME = 'q4_realisasi' AND LOWER(COLUMN_TYPE) = 'decimal(14,2)'), NULL, 'rencana_aksi.q4_realisasi jadi decimal(14,2)')) AS yang_kurang
UNION ALL
SELECT 'migration-akses-berjangka.sql' AS migrasi, 1 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'akses_kedaluwarsa'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'akses_kedaluwarsa'), NULL, 'tabel akses_kedaluwarsa')) AS yang_kurang
UNION ALL
SELECT 'migration-akses-permintaan.sql' AS migrasi, 1 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'akses_permintaan'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'akses_permintaan'), NULL, 'tabel akses_permintaan')) AS yang_kurang
UNION ALL
SELECT 'migration-audit-target-user.sql' AS migrasi, 2 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'audit_log' AND COLUMN_NAME = 'target_user_id'))
 + (EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'audit_log' AND INDEX_NAME = 'idx_audit_log_target'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'audit_log' AND COLUMN_NAME = 'target_user_id'), NULL, 'kolom audit_log.target_user_id'),
    IF(EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'audit_log' AND INDEX_NAME = 'idx_audit_log_target'), NULL, 'indeks audit_log.idx_audit_log_target')) AS yang_kurang
UNION ALL
SELECT 'migration-bba-aset.sql' AS migrasi, 2 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_aset'))
 + (EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_aset_riwayat'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_aset'), NULL, 'tabel bba_aset'),
    IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_aset_riwayat'), NULL, 'tabel bba_aset_riwayat')) AS yang_kurang
UNION ALL
SELECT 'migration-bba-barang-proses.sql' AS migrasi, 5 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_barang'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'buku_besar_aset' AND COLUMN_NAME = 'barang_id'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'buku_besar_aset' AND COLUMN_NAME = 'tgl_proses'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'buku_besar_aset' AND COLUMN_NAME = 'status' AND LOWER(COLUMN_TYPE) = 'enum(''direncanakan'',''diproses'',''realisasi_penuh'',''realisasi_sebagian'',''tidak_terealisasi'')' AND IS_NULLABLE = 'NO'))
 + (EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'buku_besar_aset' AND INDEX_NAME = 'idx_bba_barang'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_barang'), NULL, 'tabel bba_barang'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'buku_besar_aset' AND COLUMN_NAME = 'barang_id'), NULL, 'kolom buku_besar_aset.barang_id'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'buku_besar_aset' AND COLUMN_NAME = 'tgl_proses'), NULL, 'kolom buku_besar_aset.tgl_proses'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'buku_besar_aset' AND COLUMN_NAME = 'status' AND LOWER(COLUMN_TYPE) = 'enum(''direncanakan'',''diproses'',''realisasi_penuh'',''realisasi_sebagian'',''tidak_terealisasi'')' AND IS_NULLABLE = 'NO'), NULL, 'buku_besar_aset.status jadi enum(''direncanakan'',''diproses'',''realisasi_penuh'',''realisasi_sebagian'',''tidak_terealisasi'') NOT NULL'),
    IF(EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'buku_besar_aset' AND INDEX_NAME = 'idx_bba_barang'), NULL, 'indeks buku_besar_aset.idx_bba_barang')) AS yang_kurang
UNION ALL
SELECT 'migration-bba-drive-potret.sql' AS migrasi, 1 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_drive_potret'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_drive_potret'), NULL, 'tabel bba_drive_potret')) AS yang_kurang
UNION ALL
SELECT 'migration-bba-eksisting.sql' AS migrasi, 2 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_lokasi'))
 + (EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_eksisting'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_lokasi'), NULL, 'tabel bba_lokasi'),
    IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_eksisting'), NULL, 'tabel bba_eksisting')) AS yang_kurang
UNION ALL
SELECT 'migration-bba-import-usulan.sql' AS migrasi, 8 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'buku_besar_aset' AND COLUMN_NAME = 'origin'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'buku_besar_aset' AND COLUMN_NAME = 'usulan_item_id'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'buku_besar_aset' AND COLUMN_NAME = 'usulan_no'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'buku_besar_aset' AND COLUMN_NAME = 'usulan_keputusan'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'buku_besar_aset' AND COLUMN_NAME = 'ditolak_oleh'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'buku_besar_aset' AND COLUMN_NAME = 'sub_bidang'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'buku_besar_aset' AND COLUMN_NAME = 'vol_realisasi'))
 + (EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'buku_besar_aset' AND INDEX_NAME = 'uq_bba_usulan_item'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'buku_besar_aset' AND COLUMN_NAME = 'origin'), NULL, 'kolom buku_besar_aset.origin'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'buku_besar_aset' AND COLUMN_NAME = 'usulan_item_id'), NULL, 'kolom buku_besar_aset.usulan_item_id'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'buku_besar_aset' AND COLUMN_NAME = 'usulan_no'), NULL, 'kolom buku_besar_aset.usulan_no'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'buku_besar_aset' AND COLUMN_NAME = 'usulan_keputusan'), NULL, 'kolom buku_besar_aset.usulan_keputusan'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'buku_besar_aset' AND COLUMN_NAME = 'ditolak_oleh'), NULL, 'kolom buku_besar_aset.ditolak_oleh'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'buku_besar_aset' AND COLUMN_NAME = 'sub_bidang'), NULL, 'kolom buku_besar_aset.sub_bidang'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'buku_besar_aset' AND COLUMN_NAME = 'vol_realisasi'), NULL, 'kolom buku_besar_aset.vol_realisasi'),
    IF(EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'buku_besar_aset' AND INDEX_NAME = 'uq_bba_usulan_item'), NULL, 'indeks buku_besar_aset.uq_bba_usulan_item')) AS yang_kurang
UNION ALL
SELECT 'migration-bba-kategori-master.sql' AS migrasi, 1 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_kategori_aset'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_kategori_aset'), NULL, 'tabel bba_kategori_aset')) AS yang_kurang
UNION ALL
SELECT 'migration-bba-koreksi.sql' AS migrasi, 1 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_aset_riwayat' AND COLUMN_NAME = 'jenis' AND LOWER(COLUMN_TYPE) = 'enum(''impor'',''ubah'',''kondisi'',''pindah'',''terima'',''register'',''rehab'',''hapus'',''batal_hapus'')' AND IS_NULLABLE = 'NO'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_aset_riwayat' AND COLUMN_NAME = 'jenis' AND LOWER(COLUMN_TYPE) = 'enum(''impor'',''ubah'',''kondisi'',''pindah'',''terima'',''register'',''rehab'',''hapus'',''batal_hapus'')' AND IS_NULLABLE = 'NO'), NULL, 'bba_aset_riwayat.jenis jadi enum(''impor'',''ubah'',''kondisi'',''pindah'',''terima'',''register'',''rehab'',''hapus'',''batal_hapus'') NOT NULL')) AS yang_kurang
UNION ALL
SELECT 'migration-bba-master-kategori.sql' AS migrasi, 39 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_kategori_induk'))
 + (EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_kelompok_kib'))
 + (NOT EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_kategori_aset' AND INDEX_NAME = 'uq_bba_kategori_nama'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_kategori_aset' AND COLUMN_NAME = 'kategori_id'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_kategori_aset' AND COLUMN_NAME = 'nama' AND LOWER(COLUMN_TYPE) = 'varchar(255)' AND IS_NULLABLE = 'NO'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_kategori_aset' AND COLUMN_NAME = 'kode_rekening'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_kategori_aset' AND COLUMN_NAME = 'kelompok_kib'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_kategori_aset' AND COLUMN_NAME = 'kategori_id' AND LOWER(COLUMN_TYPE) = 'int unsigned' AND IS_NULLABLE = 'NO'))
 + (EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_kategori_aset' AND INDEX_NAME = 'idx_bka_induk'))
 + (EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_kategori_aset' AND INDEX_NAME = 'idx_bka_induk_nama'))
 + (EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_kategori_aset' AND INDEX_NAME = 'idx_bka_kode'))
 + (EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_kategori_aset' AND INDEX_NAME = 'idx_bka_kelompok_kib'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_barang' AND COLUMN_NAME = 'kategori_id'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_barang' AND COLUMN_NAME = 'jenis_kategori_id'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_barang' AND COLUMN_NAME = 'kategori'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_barang' AND COLUMN_NAME = 'jenis_kategori'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_barang' AND COLUMN_NAME = 'kode_rekening'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_barang' AND COLUMN_NAME = 'kelompok_kib'))
 + (EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_barang' AND INDEX_NAME = 'idx_bbg_kat_id'))
 + (EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_barang' AND INDEX_NAME = 'idx_bbg_jenis_id'))
 + (EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_barang' AND INDEX_NAME = 'idx_bbg_kategori'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'buku_besar_aset' AND COLUMN_NAME = 'kategori_id'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'buku_besar_aset' AND COLUMN_NAME = 'jenis_kategori_id'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'buku_besar_aset' AND COLUMN_NAME = 'kategori'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'buku_besar_aset' AND COLUMN_NAME = 'jenis_kategori'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'buku_besar_aset' AND COLUMN_NAME = 'kelompok_kib'))
 + (EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'buku_besar_aset' AND INDEX_NAME = 'idx_bba_kat_id'))
 + (EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'buku_besar_aset' AND INDEX_NAME = 'idx_bba_jenis_id'))
 + (EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'buku_besar_aset' AND INDEX_NAME = 'idx_bba_kategori'))
 + (EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'buku_besar_aset' AND INDEX_NAME = 'idx_bba_kode_rek'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_penawaran' AND COLUMN_NAME = 'kategori_id'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_penawaran' AND COLUMN_NAME = 'jenis_kategori_id'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_penawaran' AND COLUMN_NAME = 'kategori' AND LOWER(COLUMN_TYPE) = 'varchar(100)' AND IS_NULLABLE = 'YES'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_penawaran' AND COLUMN_NAME = 'jenis_kategori'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_penawaran' AND COLUMN_NAME = 'kode_rekening'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_penawaran' AND COLUMN_NAME = 'kelompok_kib'))
 + (EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_penawaran' AND INDEX_NAME = 'idx_bpw_kat_id'))
 + (EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_penawaran' AND INDEX_NAME = 'idx_bpw_jenis_id'))
 + (EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_penawaran' AND INDEX_NAME = 'idx_bpw_kategori'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_kategori_induk'), NULL, 'tabel bba_kategori_induk'),
    IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_kelompok_kib'), NULL, 'tabel bba_kelompok_kib'),
    IF(NOT EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_kategori_aset' AND INDEX_NAME = 'uq_bba_kategori_nama'), NULL, 'indeks lama bba_kategori_aset.uq_bba_kategori_nama masih ada'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_kategori_aset' AND COLUMN_NAME = 'kategori_id'), NULL, 'kolom bba_kategori_aset.kategori_id'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_kategori_aset' AND COLUMN_NAME = 'nama' AND LOWER(COLUMN_TYPE) = 'varchar(255)' AND IS_NULLABLE = 'NO'), NULL, 'bba_kategori_aset.nama jadi varchar(255) NOT NULL'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_kategori_aset' AND COLUMN_NAME = 'kode_rekening'), NULL, 'kolom bba_kategori_aset.kode_rekening'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_kategori_aset' AND COLUMN_NAME = 'kelompok_kib'), NULL, 'kolom bba_kategori_aset.kelompok_kib'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_kategori_aset' AND COLUMN_NAME = 'kategori_id' AND LOWER(COLUMN_TYPE) = 'int unsigned' AND IS_NULLABLE = 'NO'), NULL, 'bba_kategori_aset.kategori_id jadi int unsigned NOT NULL'),
    IF(EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_kategori_aset' AND INDEX_NAME = 'idx_bka_induk'), NULL, 'indeks bba_kategori_aset.idx_bka_induk'),
    IF(EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_kategori_aset' AND INDEX_NAME = 'idx_bka_induk_nama'), NULL, 'indeks bba_kategori_aset.idx_bka_induk_nama'),
    IF(EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_kategori_aset' AND INDEX_NAME = 'idx_bka_kode'), NULL, 'indeks bba_kategori_aset.idx_bka_kode'),
    IF(EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_kategori_aset' AND INDEX_NAME = 'idx_bka_kelompok_kib'), NULL, 'indeks bba_kategori_aset.idx_bka_kelompok_kib'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_barang' AND COLUMN_NAME = 'kategori_id'), NULL, 'kolom bba_barang.kategori_id'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_barang' AND COLUMN_NAME = 'jenis_kategori_id'), NULL, 'kolom bba_barang.jenis_kategori_id'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_barang' AND COLUMN_NAME = 'kategori'), NULL, 'kolom bba_barang.kategori'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_barang' AND COLUMN_NAME = 'jenis_kategori'), NULL, 'kolom bba_barang.jenis_kategori'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_barang' AND COLUMN_NAME = 'kode_rekening'), NULL, 'kolom bba_barang.kode_rekening'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_barang' AND COLUMN_NAME = 'kelompok_kib'), NULL, 'kolom bba_barang.kelompok_kib'),
    IF(EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_barang' AND INDEX_NAME = 'idx_bbg_kat_id'), NULL, 'indeks bba_barang.idx_bbg_kat_id'),
    IF(EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_barang' AND INDEX_NAME = 'idx_bbg_jenis_id'), NULL, 'indeks bba_barang.idx_bbg_jenis_id'),
    IF(EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_barang' AND INDEX_NAME = 'idx_bbg_kategori'), NULL, 'indeks bba_barang.idx_bbg_kategori'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'buku_besar_aset' AND COLUMN_NAME = 'kategori_id'), NULL, 'kolom buku_besar_aset.kategori_id'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'buku_besar_aset' AND COLUMN_NAME = 'jenis_kategori_id'), NULL, 'kolom buku_besar_aset.jenis_kategori_id'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'buku_besar_aset' AND COLUMN_NAME = 'kategori'), NULL, 'kolom buku_besar_aset.kategori'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'buku_besar_aset' AND COLUMN_NAME = 'jenis_kategori'), NULL, 'kolom buku_besar_aset.jenis_kategori'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'buku_besar_aset' AND COLUMN_NAME = 'kelompok_kib'), NULL, 'kolom buku_besar_aset.kelompok_kib'),
    IF(EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'buku_besar_aset' AND INDEX_NAME = 'idx_bba_kat_id'), NULL, 'indeks buku_besar_aset.idx_bba_kat_id'),
    IF(EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'buku_besar_aset' AND INDEX_NAME = 'idx_bba_jenis_id'), NULL, 'indeks buku_besar_aset.idx_bba_jenis_id'),
    IF(EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'buku_besar_aset' AND INDEX_NAME = 'idx_bba_kategori'), NULL, 'indeks buku_besar_aset.idx_bba_kategori'),
    IF(EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'buku_besar_aset' AND INDEX_NAME = 'idx_bba_kode_rek'), NULL, 'indeks buku_besar_aset.idx_bba_kode_rek'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_penawaran' AND COLUMN_NAME = 'kategori_id'), NULL, 'kolom bba_penawaran.kategori_id'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_penawaran' AND COLUMN_NAME = 'jenis_kategori_id'), NULL, 'kolom bba_penawaran.jenis_kategori_id'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_penawaran' AND COLUMN_NAME = 'kategori' AND LOWER(COLUMN_TYPE) = 'varchar(100)' AND IS_NULLABLE = 'YES'), NULL, 'bba_penawaran.kategori jadi varchar(100) NULL'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_penawaran' AND COLUMN_NAME = 'jenis_kategori'), NULL, 'kolom bba_penawaran.jenis_kategori'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_penawaran' AND COLUMN_NAME = 'kode_rekening'), NULL, 'kolom bba_penawaran.kode_rekening'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_penawaran' AND COLUMN_NAME = 'kelompok_kib'), NULL, 'kolom bba_penawaran.kelompok_kib'),
    IF(EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_penawaran' AND INDEX_NAME = 'idx_bpw_kat_id'), NULL, 'indeks bba_penawaran.idx_bpw_kat_id'),
    IF(EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_penawaran' AND INDEX_NAME = 'idx_bpw_jenis_id'), NULL, 'indeks bba_penawaran.idx_bpw_jenis_id'),
    IF(EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_penawaran' AND INDEX_NAME = 'idx_bpw_kategori'), NULL, 'indeks bba_penawaran.idx_bpw_kategori')) AS yang_kurang
UNION ALL
SELECT 'migration-bba-penawaran-matriks.sql' AS migrasi, 10 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_penawaran' AND COLUMN_NAME = 'jenis_surat'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_penawaran' AND COLUMN_NAME = 'pic_kontak'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_penawaran' AND COLUMN_NAME = 'masa_berlaku_teks'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_penawaran' AND COLUMN_NAME = 'status_tindak_lanjut'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_penawaran' AND COLUMN_NAME = 'catatan' AND LOWER(COLUMN_TYPE) = 'varchar(1000)' AND IS_NULLABLE = 'YES'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_penawaran_item' AND COLUMN_NAME = 'merk'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_penawaran_item' AND COLUMN_NAME = 'status_pajak'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_penawaran_item' AND COLUMN_NAME = 'tautan'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_penawaran_item' AND COLUMN_NAME = 'garansi'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_penawaran_item' AND COLUMN_NAME = 'harga_satuan' AND LOWER(COLUMN_TYPE) = 'decimal(18,2)' AND IS_NULLABLE = 'YES'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_penawaran' AND COLUMN_NAME = 'jenis_surat'), NULL, 'kolom bba_penawaran.jenis_surat'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_penawaran' AND COLUMN_NAME = 'pic_kontak'), NULL, 'kolom bba_penawaran.pic_kontak'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_penawaran' AND COLUMN_NAME = 'masa_berlaku_teks'), NULL, 'kolom bba_penawaran.masa_berlaku_teks'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_penawaran' AND COLUMN_NAME = 'status_tindak_lanjut'), NULL, 'kolom bba_penawaran.status_tindak_lanjut'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_penawaran' AND COLUMN_NAME = 'catatan' AND LOWER(COLUMN_TYPE) = 'varchar(1000)' AND IS_NULLABLE = 'YES'), NULL, 'bba_penawaran.catatan jadi varchar(1000) NULL'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_penawaran_item' AND COLUMN_NAME = 'merk'), NULL, 'kolom bba_penawaran_item.merk'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_penawaran_item' AND COLUMN_NAME = 'status_pajak'), NULL, 'kolom bba_penawaran_item.status_pajak'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_penawaran_item' AND COLUMN_NAME = 'tautan'), NULL, 'kolom bba_penawaran_item.tautan'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_penawaran_item' AND COLUMN_NAME = 'garansi'), NULL, 'kolom bba_penawaran_item.garansi'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_penawaran_item' AND COLUMN_NAME = 'harga_satuan' AND LOWER(COLUMN_TYPE) = 'decimal(18,2)' AND IS_NULLABLE = 'YES'), NULL, 'bba_penawaran_item.harga_satuan jadi decimal(18,2) NULL')) AS yang_kurang
UNION ALL
SELECT 'migration-bba-penawaran.sql' AS migrasi, 3 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_penawaran'))
 + (EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_penawaran_item'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_referensi_harga' AND COLUMN_NAME = 'penawaran_item_id'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_penawaran'), NULL, 'tabel bba_penawaran'),
    IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_penawaran_item'), NULL, 'tabel bba_penawaran_item'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_referensi_harga' AND COLUMN_NAME = 'penawaran_item_id'), NULL, 'kolom bba_referensi_harga.penawaran_item_id')) AS yang_kurang
UNION ALL
SELECT 'migration-bba-penerimaan.sql' AS migrasi, 6 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_penerimaan'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_aset' AND COLUMN_NAME = 'penerimaan_id'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_aset' AND COLUMN_NAME = 'siap_dihapus'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_aset' AND COLUMN_NAME = 'hapus_sk_nomor'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_aset' AND COLUMN_NAME = 'hapus_sk_tgl'))
 + (EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_aset' AND INDEX_NAME = 'idx_bba_aset_penerimaan'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_penerimaan'), NULL, 'tabel bba_penerimaan'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_aset' AND COLUMN_NAME = 'penerimaan_id'), NULL, 'kolom bba_aset.penerimaan_id'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_aset' AND COLUMN_NAME = 'siap_dihapus'), NULL, 'kolom bba_aset.siap_dihapus'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_aset' AND COLUMN_NAME = 'hapus_sk_nomor'), NULL, 'kolom bba_aset.hapus_sk_nomor'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_aset' AND COLUMN_NAME = 'hapus_sk_tgl'), NULL, 'kolom bba_aset.hapus_sk_tgl'),
    IF(EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_aset' AND INDEX_NAME = 'idx_bba_aset_penerimaan'), NULL, 'indeks bba_aset.idx_bba_aset_penerimaan')) AS yang_kurang
UNION ALL
SELECT 'migration-bba-referensi-bukti.sql' AS migrasi, 2 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_referensi_harga'))
 + (EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_lampiran'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_referensi_harga'), NULL, 'tabel bba_referensi_harga'),
    IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_lampiran'), NULL, 'tabel bba_lampiran')) AS yang_kurang
UNION ALL
SELECT 'migration-bba-rencana.sql' AS migrasi, 12 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'buku_besar_aset' AND COLUMN_NAME = 'jenis_rencana'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'buku_besar_aset' AND COLUMN_NAME = 'alasan'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'buku_besar_aset' AND COLUMN_NAME = 'anggaran'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'buku_besar_aset' AND COLUMN_NAME = 'anggaran_vol'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'buku_besar_aset' AND COLUMN_NAME = 'anggaran_nilai'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'buku_besar_aset' AND COLUMN_NAME = 'anggaran_pada'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'buku_besar_aset' AND COLUMN_NAME = 'anggaran_oleh'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'buku_besar_aset' AND COLUMN_NAME = 'asal_rencana_id'))
 + (EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'buku_besar_aset' AND INDEX_NAME = 'idx_bba_anggaran'))
 + (EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'buku_besar_aset' AND INDEX_NAME = 'idx_bba_asal_rencana'))
 + (EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_rencana_aset'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_referensi_harga' AND COLUMN_NAME = 'merk_tipe'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'buku_besar_aset' AND COLUMN_NAME = 'jenis_rencana'), NULL, 'kolom buku_besar_aset.jenis_rencana'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'buku_besar_aset' AND COLUMN_NAME = 'alasan'), NULL, 'kolom buku_besar_aset.alasan'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'buku_besar_aset' AND COLUMN_NAME = 'anggaran'), NULL, 'kolom buku_besar_aset.anggaran'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'buku_besar_aset' AND COLUMN_NAME = 'anggaran_vol'), NULL, 'kolom buku_besar_aset.anggaran_vol'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'buku_besar_aset' AND COLUMN_NAME = 'anggaran_nilai'), NULL, 'kolom buku_besar_aset.anggaran_nilai'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'buku_besar_aset' AND COLUMN_NAME = 'anggaran_pada'), NULL, 'kolom buku_besar_aset.anggaran_pada'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'buku_besar_aset' AND COLUMN_NAME = 'anggaran_oleh'), NULL, 'kolom buku_besar_aset.anggaran_oleh'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'buku_besar_aset' AND COLUMN_NAME = 'asal_rencana_id'), NULL, 'kolom buku_besar_aset.asal_rencana_id'),
    IF(EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'buku_besar_aset' AND INDEX_NAME = 'idx_bba_anggaran'), NULL, 'indeks buku_besar_aset.idx_bba_anggaran'),
    IF(EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'buku_besar_aset' AND INDEX_NAME = 'idx_bba_asal_rencana'), NULL, 'indeks buku_besar_aset.idx_bba_asal_rencana'),
    IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_rencana_aset'), NULL, 'tabel bba_rencana_aset'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_referensi_harga' AND COLUMN_NAME = 'merk_tipe'), NULL, 'kolom bba_referensi_harga.merk_tipe')) AS yang_kurang
UNION ALL
SELECT 'migration-bba-ruang.sql' AS migrasi, 5 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_lokasi' AND COLUMN_NAME = 'gedung_aset_id'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_lokasi' AND COLUMN_NAME = 'luas'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_lokasi' AND COLUMN_NAME = 'pj_nama'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_lokasi' AND COLUMN_NAME = 'pj_nip'))
 + (EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_lokasi' AND INDEX_NAME = 'idx_bba_lokasi_gedung'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_lokasi' AND COLUMN_NAME = 'gedung_aset_id'), NULL, 'kolom bba_lokasi.gedung_aset_id'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_lokasi' AND COLUMN_NAME = 'luas'), NULL, 'kolom bba_lokasi.luas'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_lokasi' AND COLUMN_NAME = 'pj_nama'), NULL, 'kolom bba_lokasi.pj_nama'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_lokasi' AND COLUMN_NAME = 'pj_nip'), NULL, 'kolom bba_lokasi.pj_nip'),
    IF(EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_lokasi' AND INDEX_NAME = 'idx_bba_lokasi_gedung'), NULL, 'indeks bba_lokasi.idx_bba_lokasi_gedung')) AS yang_kurang
UNION ALL
SELECT 'migration-bba-simplify-status.sql' AS migrasi, 1 AS syarat,
  ((NOT EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'buku_besar_aset' AND COLUMN_NAME = 'parent_row_id'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(NOT EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'buku_besar_aset' AND COLUMN_NAME = 'parent_row_id'), NULL, 'kolom lama buku_besar_aset.parent_row_id masih ada')) AS yang_kurang
UNION ALL
SELECT 'migration-blud-bukti-setor.sql' AS migrasi, 2 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'blud_bukti_setor'))
 + (EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'blud_bukti_setor_baris'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'blud_bukti_setor'), NULL, 'tabel blud_bukti_setor'),
    IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'blud_bukti_setor_baris'), NULL, 'tabel blud_bukti_setor_baris')) AS yang_kurang
UNION ALL
SELECT 'migration-blud-dpa-pergeseran.sql' AS migrasi, 2 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'dpa_blud'))
 + (EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pergeseran_dpa'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'dpa_blud'), NULL, 'tabel dpa_blud'),
    IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pergeseran_dpa'), NULL, 'tabel pergeseran_dpa')) AS yang_kurang
UNION ALL
SELECT 'migration-blud-dpa-perubahan.sql' AS migrasi, 5 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'dpa_blud' AND COLUMN_NAME = 'vol_sebelum'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'dpa_blud' AND COLUMN_NAME = 'satuan_sebelum'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'dpa_blud' AND COLUMN_NAME = 'harga_sebelum'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'dpa_blud' AND COLUMN_NAME = 'jumlah_sebelum'))
 + (EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'blud_dpa_perubahan'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'dpa_blud' AND COLUMN_NAME = 'vol_sebelum'), NULL, 'kolom dpa_blud.vol_sebelum'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'dpa_blud' AND COLUMN_NAME = 'satuan_sebelum'), NULL, 'kolom dpa_blud.satuan_sebelum'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'dpa_blud' AND COLUMN_NAME = 'harga_sebelum'), NULL, 'kolom dpa_blud.harga_sebelum'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'dpa_blud' AND COLUMN_NAME = 'jumlah_sebelum'), NULL, 'kolom dpa_blud.jumlah_sebelum'),
    IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'blud_dpa_perubahan'), NULL, 'tabel blud_dpa_perubahan')) AS yang_kurang
UNION ALL
SELECT 'migration-blud-gu-periode.sql' AS migrasi, 1 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'blud_gu_periode'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'blud_gu_periode'), NULL, 'tabel blud_gu_periode')) AS yang_kurang
UNION ALL
SELECT 'migration-blud-pejabat.sql' AS migrasi, 1 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'blud_pejabat'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'blud_pejabat'), NULL, 'tabel blud_pejabat')) AS yang_kurang
UNION ALL
SELECT 'migration-blud-pergeseran-tutup.sql' AS migrasi, 1 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'blud_pergeseran_tutup'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'blud_pergeseran_tutup'), NULL, 'tabel blud_pergeseran_tutup')) AS yang_kurang
UNION ALL
SELECT 'migration-blud-permintaan.sql' AS migrasi, 1 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'blud_permintaan'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'blud_permintaan'), NULL, 'tabel blud_permintaan')) AS yang_kurang
UNION ALL
SELECT 'migration-blud-potongan-pengembalian.sql' AS migrasi, 3 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'blud_realisasi_potongan'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'blud_realisasi_tx' AND COLUMN_NAME = 'jenis' AND LOWER(COLUMN_TYPE) = 'enum(''belanja'',''ambil_bank'',''setor_bank'',''penerimaan'',''lain'',''pengembalian'')' AND IS_NULLABLE = 'NO'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'blud_realisasi_alokasi' AND COLUMN_NAME = 'nilai' AND LOWER(COLUMN_TYPE) = 'decimal(18,2)' AND IS_NULLABLE = 'NO'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'blud_realisasi_potongan'), NULL, 'tabel blud_realisasi_potongan'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'blud_realisasi_tx' AND COLUMN_NAME = 'jenis' AND LOWER(COLUMN_TYPE) = 'enum(''belanja'',''ambil_bank'',''setor_bank'',''penerimaan'',''lain'',''pengembalian'')' AND IS_NULLABLE = 'NO'), NULL, 'blud_realisasi_tx.jenis jadi enum(''belanja'',''ambil_bank'',''setor_bank'',''penerimaan'',''lain'',''pengembalian'') NOT NULL'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'blud_realisasi_alokasi' AND COLUMN_NAME = 'nilai' AND LOWER(COLUMN_TYPE) = 'decimal(18,2)' AND IS_NULLABLE = 'NO'), NULL, 'blud_realisasi_alokasi.nilai jadi decimal(18,2) NOT NULL')) AS yang_kurang
UNION ALL
SELECT 'migration-blud-realisasi-anggaran-key.sql' AS migrasi, 4 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'dpa_blud' AND COLUMN_NAME = 'anggaran_key'))
 + (EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'dpa_blud' AND INDEX_NAME = 'idx_anggaran_key'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pergeseran_dpa' AND COLUMN_NAME = 'anggaran_key'))
 + (EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pergeseran_dpa' AND INDEX_NAME = 'idx_anggaran_key'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'dpa_blud' AND COLUMN_NAME = 'anggaran_key'), NULL, 'kolom dpa_blud.anggaran_key'),
    IF(EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'dpa_blud' AND INDEX_NAME = 'idx_anggaran_key'), NULL, 'indeks dpa_blud.idx_anggaran_key'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pergeseran_dpa' AND COLUMN_NAME = 'anggaran_key'), NULL, 'kolom pergeseran_dpa.anggaran_key'),
    IF(EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pergeseran_dpa' AND INDEX_NAME = 'idx_anggaran_key'), NULL, 'indeks pergeseran_dpa.idx_anggaran_key')) AS yang_kurang
UNION ALL
SELECT 'migration-blud-realisasi-tx.sql' AS migrasi, 3 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'blud_realisasi_tx'))
 + (EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'blud_realisasi_alokasi'))
 + (EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'blud_periode'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'blud_realisasi_tx'), NULL, 'tabel blud_realisasi_tx'),
    IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'blud_realisasi_alokasi'), NULL, 'tabel blud_realisasi_alokasi'),
    IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'blud_periode'), NULL, 'tabel blud_periode')) AS yang_kurang
UNION ALL
SELECT 'migration-blud-riwayat-drive.sql' AS migrasi, 1 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'blud_riwayat_simpan' AND COLUMN_NAME = 'drive_file_id'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'blud_riwayat_simpan' AND COLUMN_NAME = 'drive_file_id'), NULL, 'kolom blud_riwayat_simpan.drive_file_id')) AS yang_kurang
UNION ALL
SELECT 'migration-blud-riwayat-simpan.sql' AS migrasi, 1 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'blud_riwayat_simpan'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'blud_riwayat_simpan'), NULL, 'tabel blud_riwayat_simpan')) AS yang_kurang
UNION ALL
SELECT 'migration-blud-saldo-awal-ditetapkan.sql' AS migrasi, 2 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'blud_periode' AND COLUMN_NAME = 'saldo_awal_ditetapkan_at'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'blud_periode' AND COLUMN_NAME = 'saldo_awal_ditetapkan_oleh'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'blud_periode' AND COLUMN_NAME = 'saldo_awal_ditetapkan_at'), NULL, 'kolom blud_periode.saldo_awal_ditetapkan_at'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'blud_periode' AND COLUMN_NAME = 'saldo_awal_ditetapkan_oleh'), NULL, 'kolom blud_periode.saldo_awal_ditetapkan_oleh')) AS yang_kurang
UNION ALL
SELECT 'migration-blud-tahun-anggaran.sql' AS migrasi, 6 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'dpa_blud' AND COLUMN_NAME = 'tahun_anggaran'))
 + (EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'dpa_blud' AND INDEX_NAME = 'idx_tahun_versi'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pergeseran_dpa' AND COLUMN_NAME = 'tahun_anggaran'))
 + (EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pergeseran_dpa' AND INDEX_NAME = 'idx_tahun_versi'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rekap_pk' AND COLUMN_NAME = 'tahun_anggaran'))
 + (EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rekap_pk' AND INDEX_NAME = 'idx_tahun_versi'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'dpa_blud' AND COLUMN_NAME = 'tahun_anggaran'), NULL, 'kolom dpa_blud.tahun_anggaran'),
    IF(EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'dpa_blud' AND INDEX_NAME = 'idx_tahun_versi'), NULL, 'indeks dpa_blud.idx_tahun_versi'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pergeseran_dpa' AND COLUMN_NAME = 'tahun_anggaran'), NULL, 'kolom pergeseran_dpa.tahun_anggaran'),
    IF(EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pergeseran_dpa' AND INDEX_NAME = 'idx_tahun_versi'), NULL, 'indeks pergeseran_dpa.idx_tahun_versi'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rekap_pk' AND COLUMN_NAME = 'tahun_anggaran'), NULL, 'kolom rekap_pk.tahun_anggaran'),
    IF(EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rekap_pk' AND INDEX_NAME = 'idx_tahun_versi'), NULL, 'indeks rekap_pk.idx_tahun_versi')) AS yang_kurang
UNION ALL
SELECT 'migration-blud-tx-updated-by.sql' AS migrasi, 1 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'blud_realisasi_tx' AND COLUMN_NAME = 'updated_by'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'blud_realisasi_tx' AND COLUMN_NAME = 'updated_by'), NULL, 'kolom blud_realisasi_tx.updated_by')) AS yang_kurang
UNION ALL
SELECT 'migration-dpa-import-usulan.sql' AS migrasi, 4 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'dpa_blud' AND COLUMN_NAME = 'origin'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'dpa_blud' AND COLUMN_NAME = 'usulan_item_id'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'dpa_blud' AND COLUMN_NAME = 'usulan_no'))
 + (EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'dpa_blud' AND INDEX_NAME = 'idx_dpa_usulan_item'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'dpa_blud' AND COLUMN_NAME = 'origin'), NULL, 'kolom dpa_blud.origin'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'dpa_blud' AND COLUMN_NAME = 'usulan_item_id'), NULL, 'kolom dpa_blud.usulan_item_id'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'dpa_blud' AND COLUMN_NAME = 'usulan_no'), NULL, 'kolom dpa_blud.usulan_no'),
    IF(EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'dpa_blud' AND INDEX_NAME = 'idx_dpa_usulan_item'), NULL, 'indeks dpa_blud.idx_dpa_usulan_item')) AS yang_kurang
UNION ALL
SELECT 'migration-drive-arsip-asal.sql' AS migrasi, 2 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'drive_arsip' AND COLUMN_NAME = 'asal_file_id'))
 + (EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'drive_arsip' AND INDEX_NAME = 'idx_drive_arsip_asal'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'drive_arsip' AND COLUMN_NAME = 'asal_file_id'), NULL, 'kolom drive_arsip.asal_file_id'),
    IF(EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'drive_arsip' AND INDEX_NAME = 'idx_drive_arsip_asal'), NULL, 'indeks drive_arsip.idx_drive_arsip_asal')) AS yang_kurang
UNION ALL
SELECT 'migration-drive-arsip.sql' AS migrasi, 2 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'drive_arsip'))
 + (EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'drive_health'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'drive_arsip'), NULL, 'tabel drive_arsip'),
    IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'drive_health'), NULL, 'tabel drive_health')) AS yang_kurang
UNION ALL
SELECT 'migration-drop-is-latest.sql' AS migrasi, 4 AS syarat,
  ((NOT EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'dpa_blud' AND INDEX_NAME = 'idx_versi_latest'))
 + (NOT EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'dpa_blud' AND COLUMN_NAME = 'is_latest'))
 + (NOT EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pergeseran_dpa' AND INDEX_NAME = 'idx_versi_latest'))
 + (NOT EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pergeseran_dpa' AND COLUMN_NAME = 'is_latest'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(NOT EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'dpa_blud' AND INDEX_NAME = 'idx_versi_latest'), NULL, 'indeks lama dpa_blud.idx_versi_latest masih ada'),
    IF(NOT EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'dpa_blud' AND COLUMN_NAME = 'is_latest'), NULL, 'kolom lama dpa_blud.is_latest masih ada'),
    IF(NOT EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pergeseran_dpa' AND INDEX_NAME = 'idx_versi_latest'), NULL, 'indeks lama pergeseran_dpa.idx_versi_latest masih ada'),
    IF(NOT EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pergeseran_dpa' AND COLUMN_NAME = 'is_latest'), NULL, 'kolom lama pergeseran_dpa.is_latest masih ada')) AS yang_kurang
UNION ALL
SELECT 'migration-drop-notif-dibaca.sql' AS migrasi, 3 AS syarat,
  ((NOT EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'notifications' AND INDEX_NAME = 'idx_notif_recipient'))
 + (NOT EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'notifications' AND INDEX_NAME = 'idx_notif_recipient_full'))
 + (NOT EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'notifications' AND COLUMN_NAME = 'dibaca'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(NOT EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'notifications' AND INDEX_NAME = 'idx_notif_recipient'), NULL, 'indeks lama notifications.idx_notif_recipient masih ada'),
    IF(NOT EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'notifications' AND INDEX_NAME = 'idx_notif_recipient_full'), NULL, 'indeks lama notifications.idx_notif_recipient_full masih ada'),
    IF(NOT EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'notifications' AND COLUMN_NAME = 'dibaca'), NULL, 'kolom lama notifications.dibaca masih ada')) AS yang_kurang
UNION ALL
SELECT 'migration-iki-custom.sql' AS migrasi, 4 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'iki_dokumen' AND COLUMN_NAME = 'varian' AND LOWER(COLUMN_TYPE) = 'enum(''standar'',''direktur'',''custom'')' AND IS_NULLABLE = 'NO'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'iki_dokumen' AND COLUMN_NAME = 'tabel_custom'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'iki_dokumen' AND COLUMN_NAME = 'templat_id'))
 + (EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'iki_templat'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'iki_dokumen' AND COLUMN_NAME = 'varian' AND LOWER(COLUMN_TYPE) = 'enum(''standar'',''direktur'',''custom'')' AND IS_NULLABLE = 'NO'), NULL, 'iki_dokumen.varian jadi enum(''standar'',''direktur'',''custom'') NOT NULL'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'iki_dokumen' AND COLUMN_NAME = 'tabel_custom'), NULL, 'kolom iki_dokumen.tabel_custom'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'iki_dokumen' AND COLUMN_NAME = 'templat_id'), NULL, 'kolom iki_dokumen.templat_id'),
    IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'iki_templat'), NULL, 'tabel iki_templat')) AS yang_kurang
UNION ALL
SELECT 'migration-iki-jenis.sql' AS migrasi, 3 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'iki_dokumen' AND COLUMN_NAME = 'jenis'))
 + (NOT EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'iki_dokumen' AND INDEX_NAME = 'uk_iki_nip_tahun_jabatan'))
 + (EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'iki_dokumen' AND INDEX_NAME = 'uk_iki_nip_tahun_jabatan_jenis'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'iki_dokumen' AND COLUMN_NAME = 'jenis'), NULL, 'kolom iki_dokumen.jenis'),
    IF(NOT EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'iki_dokumen' AND INDEX_NAME = 'uk_iki_nip_tahun_jabatan'), NULL, 'indeks lama iki_dokumen.uk_iki_nip_tahun_jabatan masih ada'),
    IF(EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'iki_dokumen' AND INDEX_NAME = 'uk_iki_nip_tahun_jabatan_jenis'), NULL, 'indeks iki_dokumen.uk_iki_nip_tahun_jabatan_jenis')) AS yang_kurang
UNION ALL
SELECT 'migration-iki-nip-jabatan.sql' AS migrasi, 1 AS syarat,
  ((NOT EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'iki_dokumen' AND INDEX_NAME = 'uk_iki_nip_tahun'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(NOT EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'iki_dokumen' AND INDEX_NAME = 'uk_iki_nip_tahun'), NULL, 'indeks lama iki_dokumen.uk_iki_nip_tahun masih ada')) AS yang_kurang
UNION ALL
SELECT 'migration-iki-versi.sql' AS migrasi, 1 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'iki_versi'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'iki_versi'), NULL, 'tabel iki_versi')) AS yang_kurang
UNION ALL
SELECT 'migration-iki.sql' AS migrasi, 3 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'iki_dokumen'))
 + (EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'iki_rhk'))
 + (EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'iki_rhk_triwulan'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'iki_dokumen'), NULL, 'tabel iki_dokumen'),
    IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'iki_rhk'), NULL, 'tabel iki_rhk'),
    IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'iki_rhk_triwulan'), NULL, 'tabel iki_rhk_triwulan')) AS yang_kurang
UNION ALL
SELECT 'migration-item-asal-mysql.sql' AS migrasi, 4 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'usulan_items' AND COLUMN_NAME = 'nama_asal'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'usulan_items' AND COLUMN_NAME = 'spesifikasi_asal'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'usulan_items' AND COLUMN_NAME = 'qty_asal'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'usulan_items' AND COLUMN_NAME = 'harga_asal'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'usulan_items' AND COLUMN_NAME = 'nama_asal'), NULL, 'kolom usulan_items.nama_asal'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'usulan_items' AND COLUMN_NAME = 'spesifikasi_asal'), NULL, 'kolom usulan_items.spesifikasi_asal'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'usulan_items' AND COLUMN_NAME = 'qty_asal'), NULL, 'kolom usulan_items.qty_asal'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'usulan_items' AND COLUMN_NAME = 'harga_asal'), NULL, 'kolom usulan_items.harga_asal')) AS yang_kurang
UNION ALL
SELECT 'migration-jenis-usulan.sql' AS migrasi, 1 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'usulan_headers' AND COLUMN_NAME = 'jenis_usulan'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'usulan_headers' AND COLUMN_NAME = 'jenis_usulan'), NULL, 'kolom usulan_headers.jenis_usulan')) AS yang_kurang
UNION ALL
SELECT 'migration-kinerja-bulan-tutup.sql' AS migrasi, 1 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_bulan_tutup'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_bulan_tutup'), NULL, 'tabel kinerja_bulan_tutup')) AS yang_kurang
UNION ALL
SELECT 'migration-kinerja-master-asal.sql' AS migrasi, 1 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_master' AND COLUMN_NAME = 'asal'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_master' AND COLUMN_NAME = 'asal'), NULL, 'kolom kinerja_master.asal')) AS yang_kurang
UNION ALL
SELECT 'migration-kinerja-master-hierarki-ref.sql' AS migrasi, 4 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_master' AND COLUMN_NAME = 'kegiatan_ref'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_master' AND COLUMN_NAME = 'subkegiatan_ref'))
 + (EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_master' AND INDEX_NAME = 'idx_km_kegiatan_ref'))
 + (EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_master' AND INDEX_NAME = 'idx_km_subkegiatan_ref'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_master' AND COLUMN_NAME = 'kegiatan_ref'), NULL, 'kolom kinerja_master.kegiatan_ref'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_master' AND COLUMN_NAME = 'subkegiatan_ref'), NULL, 'kolom kinerja_master.subkegiatan_ref'),
    IF(EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_master' AND INDEX_NAME = 'idx_km_kegiatan_ref'), NULL, 'indeks kinerja_master.idx_km_kegiatan_ref'),
    IF(EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_master' AND INDEX_NAME = 'idx_km_subkegiatan_ref'), NULL, 'indeks kinerja_master.idx_km_subkegiatan_ref')) AS yang_kurang
UNION ALL
SELECT 'migration-kinerja-master-idx-subkegiatan.sql' AS migrasi, 1 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_master' AND INDEX_NAME = 'idx_km_subkegiatan_ref'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_master' AND INDEX_NAME = 'idx_km_subkegiatan_ref'), NULL, 'indeks kinerja_master.idx_km_subkegiatan_ref')) AS yang_kurang
UNION ALL
SELECT 'migration-kinerja-master-program-ref.sql' AS migrasi, 2 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_master' AND COLUMN_NAME = 'program_ref'))
 + (EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_master' AND INDEX_NAME = 'idx_km_program_ref'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_master' AND COLUMN_NAME = 'program_ref'), NULL, 'kolom kinerja_master.program_ref'),
    IF(EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_master' AND INDEX_NAME = 'idx_km_program_ref'), NULL, 'indeks kinerja_master.idx_km_program_ref')) AS yang_kurang
UNION ALL
SELECT 'migration-kinerja-pendapatan-perubahan.sql' AS migrasi, 1 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_pendapatan_real' AND COLUMN_NAME = 'target_perubahan'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_pendapatan_real' AND COLUMN_NAME = 'target_perubahan'), NULL, 'kolom kinerja_pendapatan_real.target_perubahan')) AS yang_kurang
UNION ALL
SELECT 'migration-kinerja-phase34.sql' AS migrasi, 9 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_realisasi_nomen'))
 + (EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_realisasi_nomen' AND INDEX_NAME = 'idx_krn_tahun_sumber'))
 + (EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_realisasi'))
 + (EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_realisasi' AND INDEX_NAME = 'idx_kr_tahun_sumber'))
 + (EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_realisasi' AND INDEX_NAME = 'idx_kr_tahun_sumber_bulan'))
 + (EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_pendapatan_crr'))
 + (EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_pendapatan_crr' AND INDEX_NAME = 'idx_kpc_tahun'))
 + (EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_pendapatan_real'))
 + (EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_pendapatan_real' AND INDEX_NAME = 'idx_kpr_tahun'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_realisasi_nomen'), NULL, 'tabel kinerja_realisasi_nomen'),
    IF(EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_realisasi_nomen' AND INDEX_NAME = 'idx_krn_tahun_sumber'), NULL, 'indeks kinerja_realisasi_nomen.idx_krn_tahun_sumber'),
    IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_realisasi'), NULL, 'tabel kinerja_realisasi'),
    IF(EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_realisasi' AND INDEX_NAME = 'idx_kr_tahun_sumber'), NULL, 'indeks kinerja_realisasi.idx_kr_tahun_sumber'),
    IF(EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_realisasi' AND INDEX_NAME = 'idx_kr_tahun_sumber_bulan'), NULL, 'indeks kinerja_realisasi.idx_kr_tahun_sumber_bulan'),
    IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_pendapatan_crr'), NULL, 'tabel kinerja_pendapatan_crr'),
    IF(EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_pendapatan_crr' AND INDEX_NAME = 'idx_kpc_tahun'), NULL, 'indeks kinerja_pendapatan_crr.idx_kpc_tahun'),
    IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_pendapatan_real'), NULL, 'tabel kinerja_pendapatan_real'),
    IF(EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_pendapatan_real' AND INDEX_NAME = 'idx_kpr_tahun'), NULL, 'indeks kinerja_pendapatan_real.idx_kpr_tahun')) AS yang_kurang
UNION ALL
SELECT 'migration-kinerja-phase5.sql' AS migrasi, 1 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_master' AND COLUMN_NAME = 'tipe' AND LOWER(COLUMN_TYPE) = 'enum(''program'',''kegiatan'',''subkegiatan'',''uraian_ssk'',''sumber_anggaran'')' AND IS_NULLABLE = 'NO'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_master' AND COLUMN_NAME = 'tipe' AND LOWER(COLUMN_TYPE) = 'enum(''program'',''kegiatan'',''subkegiatan'',''uraian_ssk'',''sumber_anggaran'')' AND IS_NULLABLE = 'NO'), NULL, 'kinerja_master.tipe jadi enum(''program'',''kegiatan'',''subkegiatan'',''uraian_ssk'',''sumber_anggaran'') NOT NULL')) AS yang_kurang
UNION ALL
SELECT 'migration-kinerja-realisasi-hierarki.sql' AS migrasi, 4 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_realisasi' AND COLUMN_NAME = 'program'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_realisasi' AND COLUMN_NAME = 'kegiatan'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_realisasi' AND COLUMN_NAME = 'subkegiatan'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_realisasi' AND COLUMN_NAME = 'uraian_ssk'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_realisasi' AND COLUMN_NAME = 'program'), NULL, 'kolom kinerja_realisasi.program'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_realisasi' AND COLUMN_NAME = 'kegiatan'), NULL, 'kolom kinerja_realisasi.kegiatan'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_realisasi' AND COLUMN_NAME = 'subkegiatan'), NULL, 'kolom kinerja_realisasi.subkegiatan'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_realisasi' AND COLUMN_NAME = 'uraian_ssk'), NULL, 'kolom kinerja_realisasi.uraian_ssk')) AS yang_kurang
UNION ALL
SELECT 'migration-kinerja-realisasi-map.sql' AS migrasi, 2 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_realisasi_map'))
 + (EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_realisasi_map' AND INDEX_NAME = 'idx_krm_tahun'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_realisasi_map'), NULL, 'tabel kinerja_realisasi_map'),
    IF(EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_realisasi_map' AND INDEX_NAME = 'idx_krm_tahun'), NULL, 'indeks kinerja_realisasi_map.idx_krm_tahun')) AS yang_kurang
UNION ALL
SELECT 'migration-kinerja-riwayat-simpan.sql' AS migrasi, 1 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_riwayat_simpan'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_riwayat_simpan'), NULL, 'tabel kinerja_riwayat_simpan')) AS yang_kurang
UNION ALL
SELECT 'migration-kinerja-ssk-add-ref-cols.sql' AS migrasi, 3 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_ssk' AND COLUMN_NAME = 'program'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_ssk' AND COLUMN_NAME = 'kegiatan'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_ssk' AND COLUMN_NAME = 'subkegiatan'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_ssk' AND COLUMN_NAME = 'program'), NULL, 'kolom kinerja_ssk.program'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_ssk' AND COLUMN_NAME = 'kegiatan'), NULL, 'kolom kinerja_ssk.kegiatan'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_ssk' AND COLUMN_NAME = 'subkegiatan'), NULL, 'kolom kinerja_ssk.subkegiatan')) AS yang_kurang
UNION ALL
SELECT 'migration-kinerja-tutup-per-versi.sql' AS migrasi, 4 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_bulan_tutup' AND COLUMN_NAME = 'versi_tipe'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_bulan_tutup' AND COLUMN_NAME = 'versi_seq'))
 + (EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_realisasi_foto'))
 + (EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_realisasi_foto_baris'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_bulan_tutup' AND COLUMN_NAME = 'versi_tipe'), NULL, 'kolom kinerja_bulan_tutup.versi_tipe'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_bulan_tutup' AND COLUMN_NAME = 'versi_seq'), NULL, 'kolom kinerja_bulan_tutup.versi_seq'),
    IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_realisasi_foto'), NULL, 'tabel kinerja_realisasi_foto'),
    IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_realisasi_foto_baris'), NULL, 'tabel kinerja_realisasi_foto_baris')) AS yang_kurang
UNION ALL
SELECT 'migration-kinerja-uq-versi.sql' AS migrasi, 1 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_ssk' AND INDEX_NAME = 'uq_ks_canonical_versi'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_ssk' AND INDEX_NAME = 'uq_ks_canonical_versi'), NULL, 'indeks kinerja_ssk.uq_ks_canonical_versi')) AS yang_kurang
UNION ALL
SELECT 'migration-kinerja.sql' AS migrasi, 7 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_master'))
 + (EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_master' AND INDEX_NAME = 'idx_km_tahun_tipe'))
 + (EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_master' AND INDEX_NAME = 'idx_km_sumber'))
 + (EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_rekening'))
 + (EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_rekening' AND INDEX_NAME = 'idx_kr_tahun_sumber'))
 + (EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_ssk'))
 + (EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_ssk' AND INDEX_NAME = 'idx_ks_tahun_sumber'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_master'), NULL, 'tabel kinerja_master'),
    IF(EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_master' AND INDEX_NAME = 'idx_km_tahun_tipe'), NULL, 'indeks kinerja_master.idx_km_tahun_tipe'),
    IF(EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_master' AND INDEX_NAME = 'idx_km_sumber'), NULL, 'indeks kinerja_master.idx_km_sumber'),
    IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_rekening'), NULL, 'tabel kinerja_rekening'),
    IF(EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_rekening' AND INDEX_NAME = 'idx_kr_tahun_sumber'), NULL, 'indeks kinerja_rekening.idx_kr_tahun_sumber'),
    IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_ssk'), NULL, 'tabel kinerja_ssk'),
    IF(EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kinerja_ssk' AND INDEX_NAME = 'idx_ks_tahun_sumber'), NULL, 'indeks kinerja_ssk.idx_ks_tahun_sumber')) AS yang_kurang
UNION ALL
SELECT 'migration-lkjip-grafik.sql' AS migrasi, 1 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'lkjip_block' AND COLUMN_NAME = 'tipe' AND LOWER(COLUMN_TYPE) = 'enum(''narasi'',''tabel'',''gambar'',''grafik'')' AND IS_NULLABLE = 'NO'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'lkjip_block' AND COLUMN_NAME = 'tipe' AND LOWER(COLUMN_TYPE) = 'enum(''narasi'',''tabel'',''gambar'',''grafik'')' AND IS_NULLABLE = 'NO'), NULL, 'lkjip_block.tipe jadi enum(''narasi'',''tabel'',''gambar'',''grafik'') NOT NULL')) AS yang_kurang
UNION ALL
SELECT 'migration-lkjip-style.sql' AS migrasi, 1 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'lkjip_dokumen' AND COLUMN_NAME = 'style_config'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'lkjip_dokumen' AND COLUMN_NAME = 'style_config'), NULL, 'kolom lkjip_dokumen.style_config')) AS yang_kurang
UNION ALL
SELECT 'migration-lkjip-versi-pdf.sql' AS migrasi, 2 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'lkjip_versi' AND COLUMN_NAME = 'pdf_file_id'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'lkjip_versi' AND COLUMN_NAME = 'pdf_name'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'lkjip_versi' AND COLUMN_NAME = 'pdf_file_id'), NULL, 'kolom lkjip_versi.pdf_file_id'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'lkjip_versi' AND COLUMN_NAME = 'pdf_name'), NULL, 'kolom lkjip_versi.pdf_name')) AS yang_kurang
UNION ALL
SELECT 'migration-lkjip-versi.sql' AS migrasi, 1 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'lkjip_versi'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'lkjip_versi'), NULL, 'tabel lkjip_versi')) AS yang_kurang
UNION ALL
SELECT 'migration-lkjip.sql' AS migrasi, 3 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'lkjip_dokumen'))
 + (EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'lkjip_section'))
 + (EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'lkjip_block'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'lkjip_dokumen'), NULL, 'tabel lkjip_dokumen'),
    IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'lkjip_section'), NULL, 'tabel lkjip_section'),
    IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'lkjip_block'), NULL, 'tabel lkjip_block')) AS yang_kurang
UNION ALL
SELECT 'migration-menu-access.sql' AS migrasi, 2 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'menu_role_access'))
 + (EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'menu_user_access'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'menu_role_access'), NULL, 'tabel menu_role_access'),
    IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'menu_user_access'), NULL, 'tabel menu_user_access')) AS yang_kurang
UNION ALL
SELECT 'migration-notifikasi-dibaca.sql' AS migrasi, 2 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'notifikasi_dibaca'))
 + (EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'notifications' AND INDEX_NAME = 'idx_notif_recipient_waktu'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'notifikasi_dibaca'), NULL, 'tabel notifikasi_dibaca'),
    IF(EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'notifications' AND INDEX_NAME = 'idx_notif_recipient_waktu'), NULL, 'indeks notifications.idx_notif_recipient_waktu')) AS yang_kurang
UNION ALL
SELECT 'migration-pergeseran-mutasi.sql' AS migrasi, 1 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pergeseran_mutasi'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pergeseran_mutasi'), NULL, 'tabel pergeseran_mutasi')) AS yang_kurang
UNION ALL
SELECT 'migration-pergeseran-pj.sql' AS migrasi, 2 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pergeseran_dpa' AND COLUMN_NAME = 'penanggung_jawab'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pergeseran_dpa' AND COLUMN_NAME = 'keterangan'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pergeseran_dpa' AND COLUMN_NAME = 'penanggung_jawab'), NULL, 'kolom pergeseran_dpa.penanggung_jawab'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pergeseran_dpa' AND COLUMN_NAME = 'keterangan'), NULL, 'kolom pergeseran_dpa.keterangan')) AS yang_kurang
UNION ALL
SELECT 'migration-pergeseran-uraian-geser.sql' AS migrasi, 2 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pergeseran_dpa' AND COLUMN_NAME = 'bertambah'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pergeseran_dpa' AND COLUMN_NAME = 'berkurang'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pergeseran_dpa' AND COLUMN_NAME = 'bertambah'), NULL, 'kolom pergeseran_dpa.bertambah'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pergeseran_dpa' AND COLUMN_NAME = 'berkurang'), NULL, 'kolom pergeseran_dpa.berkurang')) AS yang_kurang
UNION ALL
SELECT 'migration-pk-asal.sql' AS migrasi, 2 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pk_program' AND COLUMN_NAME = 'asal'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pk_sasaran' AND COLUMN_NAME = 'asal'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pk_program' AND COLUMN_NAME = 'asal'), NULL, 'kolom pk_program.asal'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pk_sasaran' AND COLUMN_NAME = 'asal'), NULL, 'kolom pk_sasaran.asal')) AS yang_kurang
UNION ALL
SELECT 'migration-pk-dokumen-version.sql' AS migrasi, 1 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pk_dokumen' AND COLUMN_NAME = 'version'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pk_dokumen' AND COLUMN_NAME = 'version'), NULL, 'kolom pk_dokumen.version')) AS yang_kurang
UNION ALL
SELECT 'migration-pk-sasaran-lebar.sql' AS migrasi, 3 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pk_sasaran' AND COLUMN_NAME = 'program' AND LOWER(COLUMN_TYPE) = 'varchar(500)' AND IS_NULLABLE = 'NO'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pk_sasaran' AND COLUMN_NAME = 'kegiatan' AND LOWER(COLUMN_TYPE) = 'varchar(500)'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pk_sasaran' AND COLUMN_NAME = 'subkegiatan' AND LOWER(COLUMN_TYPE) = 'varchar(500)'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pk_sasaran' AND COLUMN_NAME = 'program' AND LOWER(COLUMN_TYPE) = 'varchar(500)' AND IS_NULLABLE = 'NO'), NULL, 'pk_sasaran.program jadi varchar(500) NOT NULL'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pk_sasaran' AND COLUMN_NAME = 'kegiatan' AND LOWER(COLUMN_TYPE) = 'varchar(500)'), NULL, 'pk_sasaran.kegiatan jadi varchar(500)'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pk_sasaran' AND COLUMN_NAME = 'subkegiatan' AND LOWER(COLUMN_TYPE) = 'varchar(500)'), NULL, 'pk_sasaran.subkegiatan jadi varchar(500)')) AS yang_kurang
UNION ALL
SELECT 'migration-pk-satuan.sql' AS migrasi, 8 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pk_sasaran' AND COLUMN_NAME = 'satuan_program'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pk_sasaran' AND COLUMN_NAME = 'satuan_kegiatan'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pk_sasaran' AND COLUMN_NAME = 'satuan_subkegiatan'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pk_dokumen_lampiran' AND COLUMN_NAME = 'satuan'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pk_dokumen_lampiran' AND COLUMN_NAME = 'program' AND LOWER(COLUMN_TYPE) = 'varchar(500)'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pk_dokumen_lampiran' AND COLUMN_NAME = 'kegiatan' AND LOWER(COLUMN_TYPE) = 'varchar(500)'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pk_dokumen_lampiran' AND COLUMN_NAME = 'subkegiatan' AND LOWER(COLUMN_TYPE) = 'varchar(500)'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pk_dokumen_lampiran' AND COLUMN_NAME = 'uraian' AND LOWER(COLUMN_TYPE) = 'varchar(500)' AND IS_NULLABLE = 'NO'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pk_sasaran' AND COLUMN_NAME = 'satuan_program'), NULL, 'kolom pk_sasaran.satuan_program'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pk_sasaran' AND COLUMN_NAME = 'satuan_kegiatan'), NULL, 'kolom pk_sasaran.satuan_kegiatan'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pk_sasaran' AND COLUMN_NAME = 'satuan_subkegiatan'), NULL, 'kolom pk_sasaran.satuan_subkegiatan'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pk_dokumen_lampiran' AND COLUMN_NAME = 'satuan'), NULL, 'kolom pk_dokumen_lampiran.satuan'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pk_dokumen_lampiran' AND COLUMN_NAME = 'program' AND LOWER(COLUMN_TYPE) = 'varchar(500)'), NULL, 'pk_dokumen_lampiran.program jadi varchar(500)'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pk_dokumen_lampiran' AND COLUMN_NAME = 'kegiatan' AND LOWER(COLUMN_TYPE) = 'varchar(500)'), NULL, 'pk_dokumen_lampiran.kegiatan jadi varchar(500)'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pk_dokumen_lampiran' AND COLUMN_NAME = 'subkegiatan' AND LOWER(COLUMN_TYPE) = 'varchar(500)'), NULL, 'pk_dokumen_lampiran.subkegiatan jadi varchar(500)'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pk_dokumen_lampiran' AND COLUMN_NAME = 'uraian' AND LOWER(COLUMN_TYPE) = 'varchar(500)' AND IS_NULLABLE = 'NO'), NULL, 'pk_dokumen_lampiran.uraian jadi varchar(500) NOT NULL')) AS yang_kurang
UNION ALL
SELECT 'migration-renaksi-ganti-nama.sql' AS migrasi, 1 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'renaksi_ganti_nama'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'renaksi_ganti_nama'), NULL, 'tabel renaksi_ganti_nama')) AS yang_kurang
UNION ALL
SELECT 'migration-renaksi-induk-indikator.sql' AS migrasi, 2 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rencana_aksi' AND COLUMN_NAME = 'induk_indikator_id'))
 + (EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rencana_aksi' AND INDEX_NAME = 'idx_ra_induk_indikator'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rencana_aksi' AND COLUMN_NAME = 'induk_indikator_id'), NULL, 'kolom rencana_aksi.induk_indikator_id'),
    IF(EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rencana_aksi' AND INDEX_NAME = 'idx_ra_induk_indikator'), NULL, 'indeks rencana_aksi.idx_ra_induk_indikator')) AS yang_kurang
UNION ALL
SELECT 'migration-renaksi-kode.sql' AS migrasi, 2 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rencana_aksi' AND COLUMN_NAME = 'kode'))
 + (EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rencana_aksi' AND INDEX_NAME = 'idx_tahun_level_kode'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rencana_aksi' AND COLUMN_NAME = 'kode'), NULL, 'kolom rencana_aksi.kode'),
    IF(EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rencana_aksi' AND INDEX_NAME = 'idx_tahun_level_kode'), NULL, 'indeks rencana_aksi.idx_tahun_level_kode')) AS yang_kurang
UNION ALL
SELECT 'migration-renaksi-pagu-sumber.sql' AS migrasi, 2 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rencana_aksi_pagu'))
 + (EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'renaksi_pagu_perubahan'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rencana_aksi_pagu'), NULL, 'tabel rencana_aksi_pagu'),
    IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'renaksi_pagu_perubahan'), NULL, 'tabel renaksi_pagu_perubahan')) AS yang_kurang
UNION ALL
SELECT 'migration-renaksi-pindah-induk.sql' AS migrasi, 2 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'renaksi_ganti_nama' AND COLUMN_NAME = 'induk_baru'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'renaksi_ganti_nama' AND COLUMN_NAME = 'induk_program_baru'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'renaksi_ganti_nama' AND COLUMN_NAME = 'induk_baru'), NULL, 'kolom renaksi_ganti_nama.induk_baru'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'renaksi_ganti_nama' AND COLUMN_NAME = 'induk_program_baru'), NULL, 'kolom renaksi_ganti_nama.induk_program_baru')) AS yang_kurang
UNION ALL
SELECT 'migration-renaksi-realisasi-null.sql' AS migrasi, 4 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rencana_aksi' AND COLUMN_NAME = 'q1_realisasi' AND LOWER(COLUMN_TYPE) = 'decimal(14,2)' AND IS_NULLABLE = 'YES'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rencana_aksi' AND COLUMN_NAME = 'q2_realisasi' AND LOWER(COLUMN_TYPE) = 'decimal(14,2)' AND IS_NULLABLE = 'YES'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rencana_aksi' AND COLUMN_NAME = 'q3_realisasi' AND LOWER(COLUMN_TYPE) = 'decimal(14,2)' AND IS_NULLABLE = 'YES'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rencana_aksi' AND COLUMN_NAME = 'q4_realisasi' AND LOWER(COLUMN_TYPE) = 'decimal(14,2)' AND IS_NULLABLE = 'YES'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rencana_aksi' AND COLUMN_NAME = 'q1_realisasi' AND LOWER(COLUMN_TYPE) = 'decimal(14,2)' AND IS_NULLABLE = 'YES'), NULL, 'rencana_aksi.q1_realisasi jadi decimal(14,2) NULL'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rencana_aksi' AND COLUMN_NAME = 'q2_realisasi' AND LOWER(COLUMN_TYPE) = 'decimal(14,2)' AND IS_NULLABLE = 'YES'), NULL, 'rencana_aksi.q2_realisasi jadi decimal(14,2) NULL'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rencana_aksi' AND COLUMN_NAME = 'q3_realisasi' AND LOWER(COLUMN_TYPE) = 'decimal(14,2)' AND IS_NULLABLE = 'YES'), NULL, 'rencana_aksi.q3_realisasi jadi decimal(14,2) NULL'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rencana_aksi' AND COLUMN_NAME = 'q4_realisasi' AND LOWER(COLUMN_TYPE) = 'decimal(14,2)' AND IS_NULLABLE = 'YES'), NULL, 'rencana_aksi.q4_realisasi jadi decimal(14,2) NULL')) AS yang_kurang
UNION ALL
SELECT 'migration-rename-buku-besar-aset.sql' AS migrasi, 2 AS syarat,
  ((NOT EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'inventaris_modal'))
 + (EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'buku_besar_aset'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(NOT EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'inventaris_modal'), NULL, 'tabel lama inventaris_modal masih ada'),
    IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'buku_besar_aset'), NULL, 'tabel buku_besar_aset')) AS yang_kurang
UNION ALL
SELECT 'migration-rima-feedback-v4.sql' AS migrasi, 7 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rima_unanswered' AND COLUMN_NAME = 'kind'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rima_unanswered' AND COLUMN_NAME = 'chosen_intent'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rima_unanswered' AND COLUMN_NAME = 'label_intent'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rima_unanswered' AND COLUMN_NAME = 'label_status'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rima_unanswered' AND COLUMN_NAME = 'labeled_by'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rima_unanswered' AND COLUMN_NAME = 'labeled_at'))
 + (EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rima_unanswered' AND INDEX_NAME = 'idx_rima_unans_label'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rima_unanswered' AND COLUMN_NAME = 'kind'), NULL, 'kolom rima_unanswered.kind'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rima_unanswered' AND COLUMN_NAME = 'chosen_intent'), NULL, 'kolom rima_unanswered.chosen_intent'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rima_unanswered' AND COLUMN_NAME = 'label_intent'), NULL, 'kolom rima_unanswered.label_intent'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rima_unanswered' AND COLUMN_NAME = 'label_status'), NULL, 'kolom rima_unanswered.label_status'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rima_unanswered' AND COLUMN_NAME = 'labeled_by'), NULL, 'kolom rima_unanswered.labeled_by'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rima_unanswered' AND COLUMN_NAME = 'labeled_at'), NULL, 'kolom rima_unanswered.labeled_at'),
    IF(EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rima_unanswered' AND INDEX_NAME = 'idx_rima_unans_label'), NULL, 'indeks rima_unanswered.idx_rima_unans_label')) AS yang_kurang
UNION ALL
SELECT 'migration-rima-unanswered.sql' AS migrasi, 1 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rima_unanswered'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rima_unanswered'), NULL, 'tabel rima_unanswered')) AS yang_kurang
UNION ALL
SELECT 'migration-security-index.sql' AS migrasi, 1 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND INDEX_NAME = 'idx_users_username_lower'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND INDEX_NAME = 'idx_users_username_lower'), NULL, 'indeks users.idx_users_username_lower')) AS yang_kurang
UNION ALL
SELECT 'migration-tinjauan-akses.sql' AS migrasi, 3 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'access_reviewed_at'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'access_reviewed_by'))
 + (EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND INDEX_NAME = 'idx_users_reviewed'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'access_reviewed_at'), NULL, 'kolom users.access_reviewed_at'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'access_reviewed_by'), NULL, 'kolom users.access_reviewed_by'),
    IF(EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND INDEX_NAME = 'idx_users_reviewed'), NULL, 'indeks users.idx_users_reviewed')) AS yang_kurang
UNION ALL
SELECT 'migration-upload-sniff-flag.sql' AS migrasi, 1 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'uploaded_files' AND COLUMN_NAME = 'sniff_ok'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'uploaded_files' AND COLUMN_NAME = 'sniff_ok'), NULL, 'kolom uploaded_files.sniff_ok')) AS yang_kurang
UNION ALL
SELECT 'migration-uploaded-files.sql' AS migrasi, 2 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'uploaded_files'))
 + (EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'uploaded_files' AND INDEX_NAME = 'idx_uploaded_files_user'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'uploaded_files'), NULL, 'tabel uploaded_files'),
    IF(EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'uploaded_files' AND INDEX_NAME = 'idx_uploaded_files_user'), NULL, 'indeks uploaded_files.idx_uploaded_files_user')) AS yang_kurang
UNION ALL
SELECT 'migration-users-app-access.sql' AS migrasi, 9 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'email_verified'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'email_verify_token'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'email_verify_expiry'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'reset_token'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'reset_token_expiry'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'failed_attempts'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'locked_until'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'last_login'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'app_access'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'email_verified'), NULL, 'kolom users.email_verified'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'email_verify_token'), NULL, 'kolom users.email_verify_token'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'email_verify_expiry'), NULL, 'kolom users.email_verify_expiry'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'reset_token'), NULL, 'kolom users.reset_token'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'reset_token_expiry'), NULL, 'kolom users.reset_token_expiry'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'failed_attempts'), NULL, 'kolom users.failed_attempts'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'locked_until'), NULL, 'kolom users.locked_until'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'last_login'), NULL, 'kolom users.last_login'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'app_access'), NULL, 'kolom users.app_access')) AS yang_kurang
UNION ALL
SELECT 'migration-usulan-index.sql' AS migrasi, 2 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'usulan_headers' AND INDEX_NAME = 'idx_usulan_headers_created_by'))
 + (EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'usulan_headers' AND INDEX_NAME = 'idx_usulan_headers_tanggal'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'usulan_headers' AND INDEX_NAME = 'idx_usulan_headers_created_by'), NULL, 'indeks usulan_headers.idx_usulan_headers_created_by'),
    IF(EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'usulan_headers' AND INDEX_NAME = 'idx_usulan_headers_tanggal'), NULL, 'indeks usulan_headers.idx_usulan_headers_tanggal')) AS yang_kurang
UNION ALL
SELECT 'migration-usulan-jenis-belanja.sql' AS migrasi, 4 AS syarat,
  ((NOT EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'usulan_headers' AND COLUMN_NAME = 'keterangan'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'usulan_headers' AND COLUMN_NAME = 'jenis_belanja' AND LOWER(COLUMN_TYPE) = 'text' AND IS_NULLABLE = 'YES'))
 + (NOT EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'usulan_items' AND COLUMN_NAME = 'keterangan'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'usulan_items' AND COLUMN_NAME = 'jenis_belanja' AND LOWER(COLUMN_TYPE) = 'text' AND IS_NULLABLE = 'YES'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(NOT EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'usulan_headers' AND COLUMN_NAME = 'keterangan'), NULL, 'kolom lama usulan_headers.keterangan masih ada'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'usulan_headers' AND COLUMN_NAME = 'jenis_belanja' AND LOWER(COLUMN_TYPE) = 'text' AND IS_NULLABLE = 'YES'), NULL, 'usulan_headers.jenis_belanja jadi text NULL'),
    IF(NOT EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'usulan_items' AND COLUMN_NAME = 'keterangan'), NULL, 'kolom lama usulan_items.keterangan masih ada'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'usulan_items' AND COLUMN_NAME = 'jenis_belanja' AND LOWER(COLUMN_TYPE) = 'text' AND IS_NULLABLE = 'YES'), NULL, 'usulan_items.jenis_belanja jadi text NULL')) AS yang_kurang
UNION ALL
SELECT 'migration-usulan-kasubag-nominal.sql' AS migrasi, 1 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'usulan_items' AND COLUMN_NAME = 'kasubag_nominal'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'usulan_items' AND COLUMN_NAME = 'kasubag_nominal'), NULL, 'kolom usulan_items.kasubag_nominal')) AS yang_kurang
UNION ALL
SELECT 'migration-usulan-kasubag-qty-harga.sql' AS migrasi, 2 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'usulan_items' AND COLUMN_NAME = 'kasubag_qty'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'usulan_items' AND COLUMN_NAME = 'kasubag_harga'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'usulan_items' AND COLUMN_NAME = 'kasubag_qty'), NULL, 'kolom usulan_items.kasubag_qty'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'usulan_items' AND COLUMN_NAME = 'kasubag_harga'), NULL, 'kolom usulan_items.kasubag_harga')) AS yang_kurang
UNION ALL
SELECT 'migration-usulan-pergeseran.sql' AS migrasi, 1 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'usulan_headers' AND COLUMN_NAME = 'jenis_usulan' AND LOWER(COLUMN_TYPE) = 'enum(''murni'',''perubahan'',''pergeseran'')' AND IS_NULLABLE = 'NO'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'usulan_headers' AND COLUMN_NAME = 'jenis_usulan' AND LOWER(COLUMN_TYPE) = 'enum(''murni'',''perubahan'',''pergeseran'')' AND IS_NULLABLE = 'NO'), NULL, 'usulan_headers.jenis_usulan jadi enum(''murni'',''perubahan'',''pergeseran'') NOT NULL')) AS yang_kurang
UNION ALL
SELECT '016_normalize_bidang_reset_null.sql' AS migrasi, 1 AS syarat,
  ((NOT EXISTS(SELECT 1 FROM usulan_items WHERE bidang_by = '' OR bidang_keputusan = '' OR bidang_catatan = ''))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(NOT EXISTS(SELECT 1 FROM usulan_items WHERE bidang_by = '' OR bidang_keputusan = '' OR bidang_catatan = ''), NULL, 'usulan_items masih ada isian bidang berupa teks kosong')) AS yang_kurang
UNION ALL
SELECT '017_users_theme_preference.sql' AS migrasi, 1 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'theme_preference'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'theme_preference'), NULL, 'kolom users.theme_preference')) AS yang_kurang
UNION ALL
SELECT 'migration-023-kinerja-realisasi-relink.sql' AS migrasi, 1 AS syarat,
  ((NOT EXISTS(SELECT 1 FROM kinerja_realisasi r JOIN kinerja_ssk s ON s.tahun = r.tahun AND s.sumber = r.sumber AND s.versi_tipe = 'MURNI' AND s.versi_seq = 0 AND COALESCE(s.uraian_ssk,'') = COALESCE(r.uraian_ssk,'') AND s.uraian = r.keterangan WHERE r.ssk_canonical_id = '' OR r.ssk_canonical_id IS NULL))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(NOT EXISTS(SELECT 1 FROM kinerja_realisasi r JOIN kinerja_ssk s ON s.tahun = r.tahun AND s.sumber = r.sumber AND s.versi_tipe = 'MURNI' AND s.versi_seq = 0 AND COALESCE(s.uraian_ssk,'') = COALESCE(r.uraian_ssk,'') AND s.uraian = r.keterangan WHERE r.ssk_canonical_id = '' OR r.ssk_canonical_id IS NULL), NULL, 'realisasi yang bisa ditautkan ke SSK masih tanpa ssk_canonical_id')) AS yang_kurang
UNION ALL
SELECT 'migration-026-kode-besar-level.sql' AS migrasi, 2 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kode_besar' AND COLUMN_NAME = 'level'))
 + (EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kode_besar' AND COLUMN_NAME = 'parent_kode'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kode_besar' AND COLUMN_NAME = 'level'), NULL, 'kolom kode_besar.level'),
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'kode_besar' AND COLUMN_NAME = 'parent_kode'), NULL, 'kolom kode_besar.parent_kode')) AS yang_kurang
UNION ALL
SELECT 'migration-028-retention-policy.sql' AS migrasi, 2 AS syarat,
  ((EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'deleted_at'))
 + (EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND INDEX_NAME = 'idx_users_deleted_at'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'deleted_at'), NULL, 'kolom users.deleted_at'),
    IF(EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND INDEX_NAME = 'idx_users_deleted_at'), NULL, 'indeks users.idx_users_deleted_at')) AS yang_kurang
UNION ALL
SELECT 'migration-blud-fix-tinyint.sql' AS migrasi, 0 AS syarat, 0 AS terpenuhi, 'TERGANTIKAN migration-drop-is-latest.sql (kolom is_latest sudah dibuang)' AS yang_kurang
UNION ALL
SELECT 'migration-blud-flag-realisasi.sql' AS migrasi, 2 AS syarat,
  ((EXISTS(SELECT 1 FROM app_config WHERE `key` = 'app_status_blud_realisasi'))
 + (EXISTS(SELECT 1 FROM app_config WHERE `key` = 'app_status_blud'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM app_config WHERE `key` = 'app_status_blud_realisasi'), NULL, 'sakelar app_status_blud_realisasi'),
    IF(EXISTS(SELECT 1 FROM app_config WHERE `key` = 'app_status_blud'), NULL, 'sakelar app_status_blud')) AS yang_kurang
UNION ALL
SELECT 'migration-hapus-sakelar-yatim.sql' AS migrasi, 1 AS syarat,
  ((NOT EXISTS(SELECT 1 FROM app_config WHERE `key` IN ('app_status_jp_renbang','app_status_kinerja','app_status_probis')))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(NOT EXISTS(SELECT 1 FROM app_config WHERE `key` IN ('app_status_jp_renbang','app_status_kinerja','app_status_probis')), NULL, 'sakelar yatim (jp_renbang/kinerja/probis) masih ada')) AS yang_kurang
UNION ALL
SELECT 'migration-inventaris-modal.sql' AS migrasi, 0 AS syarat, 0 AS terpenuhi, 'TERGANTIKAN migration-rename-buku-besar-aset.sql (tabel jadi buku_besar_aset)' AS yang_kurang
UNION ALL
SELECT 'migration-kinerja-uraian-ssk-no-sumber.sql' AS migrasi, 1 AS syarat,
  ((NOT EXISTS(SELECT 1 FROM kinerja_master WHERE tipe = 'uraian_ssk' AND sumber IS NOT NULL))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(NOT EXISTS(SELECT 1 FROM kinerja_master WHERE tipe = 'uraian_ssk' AND sumber IS NOT NULL), NULL, 'kinerja_master uraian_ssk masih bersumber')) AS yang_kurang
UNION ALL
SELECT 'migration-lkjip-bab-wajib.sql' AS migrasi, 1 AS syarat,
  ((NOT EXISTS(SELECT 1 FROM lkjip_section WHERE parent_id IS NULL AND locked = 0 AND UPPER(TRIM(judul)) IN ('PENDAHULUAN','PERENCANAAN KINERJA','AKUNTABILITAS KINERJA','PENUTUP')))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(NOT EXISTS(SELECT 1 FROM lkjip_section WHERE parent_id IS NULL AND locked = 0 AND UPPER(TRIM(judul)) IN ('PENDAHULUAN','PERENCANAAN KINERJA','AKUNTABILITAS KINERJA','PENUTUP')), NULL, 'BAB wajib LKJIP belum dikunci')) AS yang_kurang
UNION ALL
SELECT 'migration-notif-recipient-peran.sql' AS migrasi, 1 AS syarat,
  ((NOT EXISTS(SELECT 1 FROM notifications WHERE recipient IN ('SUPER_ADMIN','ADMIN','ADMIN_KASUBAG','ADMIN_KABAG') OR recipient LIKE 'BIDANG\\_%'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(NOT EXISTS(SELECT 1 FROM notifications WHERE recipient IN ('SUPER_ADMIN','ADMIN','ADMIN_KASUBAG','ADMIN_KABAG') OR recipient LIKE 'BIDANG\\_%'), NULL, 'notifikasi berpenerima peran bentuk lama')) AS yang_kurang
UNION ALL
SELECT 'migration-pagu-blud-per-tahun.sql' AS migrasi, 1 AS syarat,
  ((NOT EXISTS(SELECT 1 FROM app_config WHERE `key` = 'pagu_blud'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(NOT EXISTS(SELECT 1 FROM app_config WHERE `key` = 'pagu_blud'), NULL, 'kunci lama app_config pagu_blud masih ada')) AS yang_kurang
UNION ALL
SELECT 'migration-rima-query-flag.sql' AS migrasi, 1 AS syarat,
  ((EXISTS(SELECT 1 FROM app_config WHERE `key` = 'app_status_rima_query'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM app_config WHERE `key` = 'app_status_rima_query'), NULL, 'sakelar app_status_rima_query')) AS yang_kurang
UNION ALL
SELECT 'migration-seed-sakelar-lengkap.sql' AS migrasi, 5 AS syarat,
  ((EXISTS(SELECT 1 FROM app_config WHERE `key` = 'app_status_global'))
 + (EXISTS(SELECT 1 FROM app_config WHERE `key` = 'app_status_dashboard'))
 + (EXISTS(SELECT 1 FROM app_config WHERE `key` = 'app_status_buku_besar_aset'))
 + (EXISTS(SELECT 1 FROM app_config WHERE `key` = 'app_status_lkjip'))
 + (EXISTS(SELECT 1 FROM app_config WHERE `key` = 'app_status_sentinel_bot'))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(EXISTS(SELECT 1 FROM app_config WHERE `key` = 'app_status_global'), NULL, 'sakelar app_status_global'),
    IF(EXISTS(SELECT 1 FROM app_config WHERE `key` = 'app_status_dashboard'), NULL, 'sakelar app_status_dashboard'),
    IF(EXISTS(SELECT 1 FROM app_config WHERE `key` = 'app_status_buku_besar_aset'), NULL, 'sakelar app_status_buku_besar_aset'),
    IF(EXISTS(SELECT 1 FROM app_config WHERE `key` = 'app_status_lkjip'), NULL, 'sakelar app_status_lkjip'),
    IF(EXISTS(SELECT 1 FROM app_config WHERE `key` = 'app_status_sentinel_bot'), NULL, 'sakelar app_status_sentinel_bot')) AS yang_kurang
UNION ALL
SELECT 'migration-uploaded-files-modul.sql' AS migrasi, 1 AS syarat,
  ((NOT EXISTS(SELECT 1 FROM uploaded_files f WHERE f.context IS NULL AND (EXISTS(SELECT 1 FROM usulan_items i WHERE i.file_url LIKE CONCAT('%download?id=', f.file_id, '%') COLLATE utf8mb4_unicode_ci) OR EXISTS(SELECT 1 FROM lkjip_block b WHERE JSON_UNQUOTE(JSON_EXTRACT(b.payload, '$.fileId')) = f.file_id COLLATE utf8mb4_unicode_ci OR JSON_UNQUOTE(JSON_EXTRACT(b.payload, '$.imageFileId')) = f.file_id COLLATE utf8mb4_unicode_ci))))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(NOT EXISTS(SELECT 1 FROM uploaded_files f WHERE f.context IS NULL AND (EXISTS(SELECT 1 FROM usulan_items i WHERE i.file_url LIKE CONCAT('%download?id=', f.file_id, '%') COLLATE utf8mb4_unicode_ci) OR EXISTS(SELECT 1 FROM lkjip_block b WHERE JSON_UNQUOTE(JSON_EXTRACT(b.payload, '$.fileId')) = f.file_id COLLATE utf8mb4_unicode_ci OR JSON_UNQUOTE(JSON_EXTRACT(b.payload, '$.imageFileId')) = f.file_id COLLATE utf8mb4_unicode_ci))), NULL, 'uploaded_files lampiran Usulan/LKJIP masih tanpa context')) AS yang_kurang
UNION ALL
SELECT 'migration-usulan-total-nominal-backfill.sql' AS migrasi, 1 AS syarat,
  ((NOT EXISTS(SELECT 1 FROM usulan_headers h WHERE ABS(h.total_nominal - (SELECT COALESCE(SUM(i.nominal_disetujui), 0) FROM usulan_items i WHERE i.usulan_id = h.id AND i.status = 'DISETUJUI')) > 0.5))) AS terpenuhi,
  CONCAT_WS('; ',
    IF(NOT EXISTS(SELECT 1 FROM usulan_headers h WHERE ABS(h.total_nominal - (SELECT COALESCE(SUM(i.nominal_disetujui), 0) FROM usulan_items i WHERE i.usulan_id = h.id AND i.status = 'DISETUJUI')) > 0.5), NULL, 'total_nominal usulan belum sama dengan jumlah item disetujui')) AS yang_kurang
) cek
ORDER BY FIELD(CASE WHEN syarat = 0 THEN 'TERGANTIKAN' WHEN terpenuhi = syarat THEN 'SUDAH' WHEN terpenuhi = 0 THEN 'BELUM' ELSE 'SEBAGIAN' END,
               'BELUM', 'SEBAGIAN', 'SUDAH', 'TERGANTIKAN'), migrasi;
