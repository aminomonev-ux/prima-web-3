-- migration-renaksi-rab.sql — RAB (Rencana Anggaran Biaya) sub kegiatan di Rencana Aksi.
-- Konsep: docs/konsep/renaksi/CONCEPT-renaksi-rab.md §5.
--
-- WAJIB dijalankan di server kantor SEBELUM kodenya dipasang: menu RAB, hapus sub kegiatan di Data Entry,
-- ganti nama entitas Renaksi, dan Impor Renaksi membaca kedua tabel ini.
-- Aman dijalankan ulang (CREATE TABLE IF NOT EXISTS); tidak mengubah tabel lama.

CREATE TABLE IF NOT EXISTS renaksi_rab (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tahun         SMALLINT UNSIGNED NOT NULL,
  program       VARCHAR(255) NOT NULL,
  kegiatan      VARCHAR(255) NOT NULL DEFAULT '',
  sub_kegiatan  VARCHAR(255) NOT NULL,
  judul         VARCHAR(200) NOT NULL DEFAULT '' COMMENT 'Nama rangkaian kegiatan; kosong = RAB utama sub kegiatan',
  jenis         ENUM('MURNI','PERUBAHAN') NOT NULL DEFAULT 'MURNI',
  sumber        VARCHAR(100) NOT NULL DEFAULT '' COMMENT 'Sumber dana; kosong = tidak dibedakan',
  pagu          BIGINT NULL COMMENT 'Pagu dokumen (Rp); NULL = belum diisi',
  status        ENUM('DRAFT','FINAL') NOT NULL DEFAULT 'DRAFT',
  catatan       VARCHAR(500) NULL,
  version       INT NOT NULL DEFAULT 0,
  final_pada    DATETIME NULL,
  final_oleh    INT NULL,
  created_by    INT NULL,
  updated_by    INT NULL,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_rab_tahun_sub (tahun, sub_kegiatan(100)),
  CONSTRAINT fk_rab_created_by FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT fk_rab_updated_by FOREIGN KEY (updated_by) REFERENCES users(id) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT fk_rab_final_oleh FOREIGN KEY (final_oleh) REFERENCES users(id) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='Dokumen RAB sub kegiatan Rencana Aksi (satu sub kegiatan boleh banyak dokumen)';

CREATE TABLE IF NOT EXISTS renaksi_rab_baris (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  rab_id        INT UNSIGNED NOT NULL,
  urutan        INT NOT NULL,
  tipe          ENUM('KELOMPOK','RINCIAN') NOT NULL,
  uraian        VARCHAR(500) NOT NULL,
  rekening_kode VARCHAR(64) NULL COMMENT 'Kode rekening belanja; teks, dari Master Akun atau ketikan',
  rekening_nama VARCHAR(255) NULL,
  koefisien     JSON NULL COMMENT '[{"n":240,"s":"orang"},{"n":3,"s":"kali"}], maks 4 faktor; NULL = volume diketik',
  volume        DECIMAL(14,2) NULL COMMENT 'Hasil kali koefisien bila ada (ditulis server), kalau tidak isian',
  satuan        VARCHAR(50) NULL,
  harga_satuan  BIGINT NULL,
  jumlah        BIGINT NULL COMMENT '= ROUND(volume x harga_satuan), ditulis server',
  keterangan    VARCHAR(255) NULL,
  INDEX idx_rab_baris (rab_id, urutan),
  CONSTRAINT fk_rab_baris FOREIGN KEY (rab_id) REFERENCES renaksi_rab(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='Baris dokumen RAB: kelompok (judul) dan rincian (volume x harga); rincian milik kelompok terdekat di atasnya';
