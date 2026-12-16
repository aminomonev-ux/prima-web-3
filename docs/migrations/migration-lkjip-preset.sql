-- Preset pengguna LKJIP (templat tabel & preset filter) — dipakai /api/lkjip/preset.
CREATE TABLE IF NOT EXISTS lkjip_preset (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  jenis       ENUM('templat','filter') NOT NULL,
  nama        VARCHAR(80)     NOT NULL,
  sumber      VARCHAR(40)     NOT NULL,
  data        JSON            NOT NULL,
  dibuat_oleh INT             NULL,
  created_at  DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_lkp_pemilik (jenis, dibuat_oleh, nama),
  KEY idx_lkp_jenis (jenis, sumber),
  CONSTRAINT fk_lkp_user FOREIGN KEY (dibuat_oleh) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  COMMENT='LKJIP — preset pengguna (templat tabel & preset filter)';
