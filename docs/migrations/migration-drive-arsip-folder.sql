-- migration-drive-arsip-folder.sql — arsip lampiran satu folder per catatan di Drive terpusat.
-- Konsep: docs/konsep/bba/CONCEPT-bba-penawaran-master.md §5 (Tahap G: BBA; Tahap H: Usulan, LKJIP).
--
-- WAJIB dijalankan di server kantor SEBELUM kodenya dipasang: cron "rapikan arsip" dan status Admin Panel → Drive & Backup
-- membaca tabel/kolom ini. Jalankan SESUDAH migration-drive-arsip.sql dan migration-drive-arsip-asal.sql.
-- Kalau MySQL menjawab 1060 "Duplicate column name" / 1061 "Duplicate key name", kolomnya sudah ada — aman diabaikan.
-- (Pemasangan BARU dari migration-drive-arsip.sql sudah membawa ketiga kolom drive_arsip di CREATE TABLE-nya → 1060 di sini wajar.)

-- Folder diingat lewat KUNCI catatan (mis. bba:penawaran:surat:12), bukan nama: nama berubah = folder diganti nama, bukan
-- folder kembar; induk berubah (rekanan surat diganti) = folder dipindah.
CREATE TABLE IF NOT EXISTS drive_folder_catatan (
  kunci        VARCHAR(191) NOT NULL,
  folder_id    VARCHAR(64)  NOT NULL,
  nama         VARCHAR(255) NOT NULL,
  induk_id     VARCHAR(64)  NOT NULL COMMENT 'Folder Drive tempat folder ini berada',
  dibuat_pada  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  diubah_pada  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (kunci),
  UNIQUE KEY uq_dfc_folder (folder_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='Folder arsip lampiran per catatan (cron rapikan arsip) — tidak pernah dihapus';

-- Berkas yang dipakai catatan kedua: aslinya di folder pemilik, catatan lain mendapat PINTASAN (keputusan pemilik P9).
CREATE TABLE IF NOT EXISTS drive_pintasan (
  file_id      VARCHAR(64)  NOT NULL,
  folder_kunci VARCHAR(191) NOT NULL,
  pintasan_id  VARCHAR(64)  NOT NULL,
  dibuat_pada  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (file_id, folder_kunci)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Berkas yang sudah di folder catatannya tidak ditanyakan ulang ke Google: `folder_kunci` = folder tujuan terakhir.
-- `rapikan_galat` = berkas hilang/ditolak Drive — dicatat, putaran berikutnya melewatinya (tidak menghentikan putaran).
ALTER TABLE drive_arsip
  ADD COLUMN folder_kunci  VARCHAR(191) NULL AFTER folder_id,
  ADD COLUMN rapikan_galat VARCHAR(255) NULL AFTER asal_file_id,
  ADD COLUMN rapikan_pada  DATETIME     NULL AFTER rapikan_galat;
