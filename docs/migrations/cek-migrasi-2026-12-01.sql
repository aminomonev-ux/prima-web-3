-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════
-- CEK migrasi rilis 2026-12-01 (BBA penawaran master + arsip Drive per catatan + izin Penawaran + laporan modul Drive) — HANYA MEMBACA.
-- Aman dijalankan kapan saja, sebelum DAN sesudah migrasinya. Jalankan di database PRIMA (HeidiSQL: pilih prima_db dulu;
-- atau: mysql -u prima -p prima_db < cek-migrasi-2026-12-01.sql).
--
-- URUTAN menjalankan migrasi (sama dengan nomor "urut" di hasil):
--   1. paket 2026-11-27  → rinciannya: paket-2026-11-27-cek.sql, lalu paket-2026-11-27-jalankan.sql
--   2. migration-drive-arsip.sql
--   3. migration-drive-arsip-asal.sql
--   4. migration-bba-penawaran-master.sql   (SESUDAH 2: isi awal lampiran mengambil nama berkas dari drive_arsip)
--   5. migration-drive-arsip-folder.sql
--   6. migration-bba-izin-penawaran.sql     (DATA saja, aman diulang — Penawaran jadi bagian izin BBA sendiri)
--      Diperiksa dari ISINYA: tiap pemegang izin Ubah Rencana/Pengadaan dari Admin Panel sudah punya baris Penawaran.
--      Server yang belum pernah memberi izin per orang/peran sama sekali langsung SUDAH — memang tidak ada yang disalin.
--   7. migration-drive-laporan.sql          (tabel baru, aman diulang — laporan modul ke "08 Laporan Modul" di Drive;
--      sesudahnya daftarkan tugas cron drive-laporan, panduan §9.2)
--
-- Hasil 1 = per objek: SUDAH / BELUM.
-- Hasil 2 = ringkasan per migrasi + tindakan.
-- Hasil 3 = pemeriksaan ISI migrasi 4 (pemecahan PIC & lampiran lama) — hanya bermakna bila kolomnya sudah ada.
-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════

SELECT DATABASE() AS `database yang dicek`, VERSION() AS `versi MySQL`;

-- ── Hasil 1: per objek ────────────────────────────────────────────────────────────────────────────────
SELECT x.urut, x.migrasi, x.objek, IF(x.ada, 'SUDAH', 'BELUM') AS status
FROM (
  -- 1. paket 2026-11-27 (penanda utama tiap migrasinya; rincian lengkap di paket-2026-11-27-cek.sql)
  SELECT 1 AS urut, 'paket 2026-11-27' AS migrasi, 'tabel bba_penawaran (migration-bba-penawaran.sql)' AS objek,
         EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_penawaran') AS ada
  UNION ALL SELECT 1, 'paket 2026-11-27', 'tabel bba_drive_potret (migration-bba-drive-potret.sql)',
         EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_drive_potret')
  UNION ALL SELECT 1, 'paket 2026-11-27', 'tabel bba_kategori_induk (migration-bba-master-kategori.sql)',
         EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_kategori_induk')
  UNION ALL SELECT 1, 'paket 2026-11-27', 'kolom bba_penawaran.jenis_surat (migration-bba-penawaran-matriks.sql)',
         EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_penawaran' AND COLUMN_NAME = 'jenis_surat')

  -- 2. migration-drive-arsip.sql
  UNION ALL SELECT 2, 'migration-drive-arsip.sql', 'tabel drive_arsip',
         EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'drive_arsip')
  UNION ALL SELECT 2, 'migration-drive-arsip.sql', 'tabel drive_health',
         EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'drive_health')

  -- 3. migration-drive-arsip-asal.sql
  UNION ALL SELECT 3, 'migration-drive-arsip-asal.sql', 'kolom drive_arsip.asal_file_id',
         EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'drive_arsip' AND COLUMN_NAME = 'asal_file_id')
  UNION ALL SELECT 3, 'migration-drive-arsip-asal.sql', 'indeks drive_arsip.idx_drive_arsip_asal',
         EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'drive_arsip' AND INDEX_NAME = 'idx_drive_arsip_asal')

  -- 4. migration-bba-penawaran-master.sql
  UNION ALL SELECT 4, 'migration-bba-penawaran-master.sql', 'kolom bba_penawaran.pic_nama',
         EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_penawaran' AND COLUMN_NAME = 'pic_nama')
  UNION ALL SELECT 4, 'migration-bba-penawaran-master.sql', 'kolom bba_penawaran.kontak',
         EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_penawaran' AND COLUMN_NAME = 'kontak')
  UNION ALL SELECT 4, 'migration-bba-penawaran-master.sql', 'tabel bba_penawaran_lampiran',
         EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_penawaran_lampiran')

  -- 5. migration-drive-arsip-folder.sql
  UNION ALL SELECT 5, 'migration-drive-arsip-folder.sql', 'tabel drive_folder_catatan',
         EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'drive_folder_catatan')
  UNION ALL SELECT 5, 'migration-drive-arsip-folder.sql', 'tabel drive_pintasan',
         EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'drive_pintasan')
  UNION ALL SELECT 5, 'migration-drive-arsip-folder.sql', 'kolom drive_arsip.folder_kunci',
         EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'drive_arsip' AND COLUMN_NAME = 'folder_kunci')
  UNION ALL SELECT 5, 'migration-drive-arsip-folder.sql', 'kolom drive_arsip.rapikan_galat',
         EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'drive_arsip' AND COLUMN_NAME = 'rapikan_galat')
  UNION ALL SELECT 5, 'migration-drive-arsip-folder.sql', 'kolom drive_arsip.rapikan_pada',
         EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'drive_arsip' AND COLUMN_NAME = 'rapikan_pada')

  -- 6. migration-bba-izin-penawaran.sql (isi data)
  UNION ALL SELECT 6, 'migration-bba-izin-penawaran.sql', 'izin Penawaran per ORANG (Pusat Akses) tersalin', NOT EXISTS (SELECT 1 FROM menu_user_access a WHERE a.app_key = 'buku_besar_aset' AND a.menu_key IN ('buku_besar_aset.rencana', 'buku_besar_aset.pengadaan') AND a.izin = 'EDIT' AND NOT EXISTS (SELECT 1 FROM menu_user_access b WHERE b.user_id = a.user_id AND b.app_key = 'buku_besar_aset' AND b.menu_key = 'buku_besar_aset.penawaran'))
  UNION ALL SELECT 6, 'migration-bba-izin-penawaran.sql', 'izin Penawaran per PERAN (matriks Peran) tersalin', NOT EXISTS (SELECT 1 FROM menu_role_access a WHERE a.app_key = 'buku_besar_aset' AND a.menu_key IN ('buku_besar_aset.rencana', 'buku_besar_aset.pengadaan') AND a.izin = 'EDIT' AND NOT EXISTS (SELECT 1 FROM menu_role_access b WHERE b.role = a.role AND b.app_key = 'buku_besar_aset' AND b.menu_key = 'buku_besar_aset.penawaran'))

  -- 7. migration-drive-laporan.sql
  UNION ALL SELECT 7, 'migration-drive-laporan.sql', 'tabel drive_laporan',
         EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'drive_laporan')
) x
ORDER BY x.urut, x.objek;

-- ── Hasil 2: ringkasan per migrasi ────────────────────────────────────────────────────────────────────
-- Migrasi 3 & 5 boleh SEBAGIAN pada pemasangan baru: drive_arsip yang dibuat dari migration-drive-arsip.sql versi sekarang
-- sudah membawa kolom asal_file_id, folder_kunci, rapikan_galat, rapikan_pada. Menjalankannya tetap aman — ALTER-nya menjawab
-- 1060/1061 "Duplicate …" dan itu boleh diabaikan (bagian CREATE TABLE di migrasi 5 ada di DEPAN ALTER, jadi tetap jalan).
SELECT r.urut, r.migrasi, CONCAT(r.sudah, '/', r.total) AS objek_ada,
       CASE
         WHEN r.sudah = r.total THEN 'SUDAH — lewati'
         WHEN r.urut = 1 THEN 'BELUM/SEBAGIAN — jalankan paket-2026-11-27-cek.sql dulu, ikuti petunjuknya'
         WHEN r.sudah = 0 THEN 'BELUM — jalankan'
         WHEN r.urut IN (3, 5) THEN 'SEBAGIAN — jalankan; galat 1060/1061 "Duplicate …" boleh diabaikan'
         WHEN r.urut = 6 THEN 'BELUM/SEBAGIAN — jalankan (data saja, aman diulang)'
         ELSE 'SEBAGIAN — JANGAN dijalankan utuh (ADD COLUMN gagal di tengah), kirim hasil cek ini dulu'
       END AS tindakan
FROM (
  SELECT 1 AS urut, 'paket 2026-11-27' AS migrasi, 4 AS total,
         (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME IN ('bba_penawaran', 'bba_drive_potret', 'bba_kategori_induk'))
       + (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_penawaran' AND COLUMN_NAME = 'jenis_surat') AS sudah
  UNION ALL
  SELECT 2, 'migration-drive-arsip.sql', 2,
         (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME IN ('drive_arsip', 'drive_health'))
  UNION ALL
  SELECT 3, 'migration-drive-arsip-asal.sql', 2,
         (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'drive_arsip' AND COLUMN_NAME = 'asal_file_id')
       + (SELECT COUNT(DISTINCT INDEX_NAME) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'drive_arsip' AND INDEX_NAME = 'idx_drive_arsip_asal')
  UNION ALL
  SELECT 4, 'migration-bba-penawaran-master.sql', 3,
         (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_penawaran' AND COLUMN_NAME IN ('pic_nama', 'kontak'))
       + (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_penawaran_lampiran')
  UNION ALL
  SELECT 5, 'migration-drive-arsip-folder.sql', 5,
         (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME IN ('drive_folder_catatan', 'drive_pintasan'))
       + (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'drive_arsip' AND COLUMN_NAME IN ('folder_kunci', 'rapikan_galat', 'rapikan_pada'))
  UNION ALL
  SELECT 6, 'migration-bba-izin-penawaran.sql', 2, (NOT EXISTS (SELECT 1 FROM menu_user_access a WHERE a.app_key = 'buku_besar_aset' AND a.menu_key IN ('buku_besar_aset.rencana', 'buku_besar_aset.pengadaan') AND a.izin = 'EDIT' AND NOT EXISTS (SELECT 1 FROM menu_user_access b WHERE b.user_id = a.user_id AND b.app_key = 'buku_besar_aset' AND b.menu_key = 'buku_besar_aset.penawaran'))) + (NOT EXISTS (SELECT 1 FROM menu_role_access a WHERE a.app_key = 'buku_besar_aset' AND a.menu_key IN ('buku_besar_aset.rencana', 'buku_besar_aset.pengadaan') AND a.izin = 'EDIT' AND NOT EXISTS (SELECT 1 FROM menu_role_access b WHERE b.role = a.role AND b.app_key = 'buku_besar_aset' AND b.menu_key = 'buku_besar_aset.penawaran')))
  UNION ALL
  SELECT 7, 'migration-drive-laporan.sql', 1,
         (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'drive_laporan')
) r
ORDER BY r.urut;

-- ── Hasil 3: isi migrasi 4 sudah terbawa? ─────────────────────────────────────────────────────────────
-- Kueri dirakit hanya bila kolom/tabelnya ada (merujuk kolom yang belum ada = galat). Dua angka harus 0 sesudah migrasi 4:
--   surat_pic_belum_dipecah  = surat ber-pic_kontak lama yang pic_nama DAN kontak-nya masih kosong
--   surat_berkas_tanpa_lampiran = surat ber-file_id lama yang belum punya baris lampiran
SET @m4_siap = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_penawaran'
                  AND COLUMN_NAME IN ('pic_nama', 'kontak', 'pic_kontak', 'file_id')) = 4
             AND EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bba_penawaran_lampiran');
SET @q = IF(@m4_siap,
  'SELECT
     (SELECT COUNT(*) FROM bba_penawaran WHERE pic_kontak IS NOT NULL AND TRIM(pic_kontak) <> '''' AND pic_nama IS NULL AND kontak IS NULL) AS surat_pic_belum_dipecah,
     (SELECT COUNT(*) FROM bba_penawaran w WHERE w.file_id IS NOT NULL AND w.file_id <> ''''
        AND NOT EXISTS (SELECT 1 FROM bba_penawaran_lampiran l WHERE l.penawaran_id = w.id)) AS surat_berkas_tanpa_lampiran',
  'SELECT ''migrasi 4 belum dijalankan — pemeriksaan isi dilewati'' AS keterangan');
PREPARE cek_m4 FROM @q;
EXECUTE cek_m4;
DEALLOCATE PREPARE cek_m4;
