-- migration-drive-laporan.sql — status salinan otomatis laporan modul ke Google Drive
-- (docs/konsep/sistem/CONCEPT-drive-laporan-modul.md §5). WAJIB dijalankan sebelum kodenya dipasang: cron
-- /api/cron/drive-laporan dan kartu Admin "Laporan modul di Drive" membaca tabel ini.
-- Aman dijalankan ulang (CREATE TABLE IF NOT EXISTS). Tidak mengubah tabel lain.
--
-- Satu baris = satu berkas di "08 Laporan Modul/<Modul>/…". `kunci` = identitas catatan (mis. 'blud:2026:dpa', 'iki:123'),
-- bukan nama. `jejak` = tanda murah dari DB bahwa isinya mungkin berubah; `sidik` = sha256 ISI berkas (tanpa cap waktu).
-- `dihapus_pada` = catatannya dihapus di PRIMA dan berkasnya sudah dipindah ke "_Dihapus" (berkas Drive tidak pernah dihapus).
CREATE TABLE IF NOT EXISTS drive_laporan (
  kunci          VARCHAR(160) NOT NULL,
  modul          VARCHAR(20)  NOT NULL,
  nama           VARCHAR(255) NOT NULL,
  file_id        VARCHAR(128) NULL,
  folder_id      VARCHAR(128) NULL,
  jejak          VARCHAR(64)  NULL COMMENT 'Jejak data saat kiriman terakhir',
  jejak_menunggu VARCHAR(64)  NULL COMMENT 'Jejak terbaru yang terlihat — jeda diam dihitung dari berubah_ms',
  berubah_ms     BIGINT       NULL COMMENT 'Epoch ms saat jejak_menunggu terakhir berganti',
  sidik          CHAR(64)     NULL COMMENT 'sha256 isi berkas terkirim (docProps dikecualikan)',
  md5            CHAR(32)     NULL COMMENT 'md5 Drive kiriman terakhir — pembanding suntingan di luar PRIMA',
  terkirim_pada  DATETIME     NULL,
  galat          VARCHAR(500) NULL,
  galat_pada     DATETIME     NULL,
  luar_pada      DATETIME     NULL COMMENT 'Terakhir kali berkas disunting di Drive lalu tertimpa kiriman PRIMA',
  luar_oleh      VARCHAR(255) NULL,
  dihapus_pada   DATETIME     NULL,
  PRIMARY KEY (kunci),
  KEY idx_drive_laporan_modul (modul)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='Status salinan otomatis laporan modul (BLUD/IKI/PK/…) ke Google Drive';
