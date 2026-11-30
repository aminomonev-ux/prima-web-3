-- BBA — Penawaran Rekanan sebagai master: PIC & kontak dipisah, surat boleh banyak lampiran
-- (docs/konsep/bba/CONCEPT-bba-penawaran-master.md §3). WAJIB dijalankan di server kantor SEBELUM kodenya dipasang:
-- daftar Penawaran, panel surat, unduhan Excel, salinan Drive, dan "Ambil dari penawaran" membaca kolom/tabel ini.
-- Sesudah migration-bba-penawaran-matriks.sql dan migration-drive-arsip.sql (nama berkas lama diambil dari drive_arsip).
-- Sekali jalan (ADD COLUMN tidak bisa diulang). Kolom pic_kontak & file_id lama TIDAK di-DROP; kode tidak menulisnya lagi.

ALTER TABLE bba_penawaran
  ADD COLUMN pic_nama VARCHAR(160) NULL COMMENT 'Nama PIC rekanan pada surat ini' AFTER pic_kontak,
  ADD COLUMN kontak   VARCHAR(255) NULL COMMENT 'Telepon / email PIC' AFTER pic_nama;

CREATE TABLE IF NOT EXISTS bba_penawaran_lampiran (
  id           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  penawaran_id BIGINT UNSIGNED NOT NULL,
  file_id      VARCHAR(64)  NOT NULL COMMENT 'Soft-FK uploaded_files.file_id (context buku_besar_aset)',
  nama         VARCHAR(200) NOT NULL COMMENT 'Nama berkas saat diunggah',
  jenis        ENUM('DOKUMEN','FOTO') NOT NULL DEFAULT 'DOKUMEN' COMMENT 'Dari ekstensi nama berkas',
  urutan       SMALLINT UNSIGNED NOT NULL DEFAULT 1,
  created_by   INT          NULL,
  created_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_bpl_surat (penawaran_id, urutan),
  KEY idx_bpl_file (file_id),
  CONSTRAINT fk_bpl_surat FOREIGN KEY (penawaran_id) REFERENCES bba_penawaran(id) ON DELETE CASCADE,
  CONSTRAINT fk_bpl_dibuat FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  COMMENT='BBA — lampiran surat penawaran (≤ 10 per surat); hapus = lepas catatan, berkas Drive tetap';

-- Isi awal PIC & kontak dari pic_kontak. CERMIN `pisahPicKontak` (lib/bba/penawaran.ts, pola `POLA_AWAL_KONTAK`) — mengubah
-- satu wajib mengubah keduanya; test-bba-penawaran bagian M menjalankan blok bertanda di bawah pada tabel sementara.
-- [pisah-pic:mulai]
UPDATE bba_penawaran SET
  pic_nama = CASE
    WHEN REGEXP_INSTR(TRIM(REGEXP_REPLACE(pic_kontak, '[[:space:]]+', ' ')), '(\\(|\\+?[0-9][0-9 .-]{6,}[0-9]|[A-Za-z0-9_.+-]+@[A-Za-z0-9-]+\\.[A-Za-z0-9.]+|\\b(telp|tlp|telepon|hp|wa|whatsapp|email|e-mail)\\b)', 1, 1, 0, 'i') = 0
      THEN LEFT(TRIM(REGEXP_REPLACE(pic_kontak, '[[:space:]]+', ' ')), 160)
    ELSE NULLIF(LEFT(TRIM(REGEXP_REPLACE(LEFT(TRIM(REGEXP_REPLACE(pic_kontak, '[[:space:]]+', ' ')),
      REGEXP_INSTR(TRIM(REGEXP_REPLACE(pic_kontak, '[[:space:]]+', ' ')), '(\\(|\\+?[0-9][0-9 .-]{6,}[0-9]|[A-Za-z0-9_.+-]+@[A-Za-z0-9-]+\\.[A-Za-z0-9.]+|\\b(telp|tlp|telepon|hp|wa|whatsapp|email|e-mail)\\b)', 1, 1, 0, 'i') - 1), '[ :,;(-]+$', '')), 160), '')
  END,
  kontak = CASE
    WHEN REGEXP_INSTR(TRIM(REGEXP_REPLACE(pic_kontak, '[[:space:]]+', ' ')), '(\\(|\\+?[0-9][0-9 .-]{6,}[0-9]|[A-Za-z0-9_.+-]+@[A-Za-z0-9-]+\\.[A-Za-z0-9.]+|\\b(telp|tlp|telepon|hp|wa|whatsapp|email|e-mail)\\b)', 1, 1, 0, 'i') = 0
      THEN NULL
    ELSE TRIM(SUBSTRING(TRIM(REGEXP_REPLACE(pic_kontak, '[[:space:]]+', ' ')),
      REGEXP_INSTR(TRIM(REGEXP_REPLACE(pic_kontak, '[[:space:]]+', ' ')), '(\\(|\\+?[0-9][0-9 .-]{6,}[0-9]|[A-Za-z0-9_.+-]+@[A-Za-z0-9-]+\\.[A-Za-z0-9.]+|\\b(telp|tlp|telepon|hp|wa|whatsapp|email|e-mail)\\b)', 1, 1, 0, 'i')))
  END
WHERE pic_kontak IS NOT NULL AND TRIM(pic_kontak) <> '';

-- Kontak yang seluruhnya dibungkus kurung ("(+62 812…)") dilepas kurungnya.
UPDATE bba_penawaran SET kontak = TRIM(SUBSTRING(kontak, 2, CHAR_LENGTH(kontak) - 2))
WHERE kontak REGEXP '^\\(.*\\)$' AND LOCATE('(', SUBSTRING(kontak, 2, CHAR_LENGTH(kontak) - 2)) = 0;

UPDATE bba_penawaran SET kontak = NULLIF(LEFT(kontak, 255), '') WHERE kontak IS NOT NULL;
-- [pisah-pic:selesai]

-- Berkas surat lama → lampiran pertama. Nama diambil dari catatan unggahan Drive bila ada. Kolasi eksplisit: drive_arsip dan
-- bba_penawaran bisa lahir dengan kolasi bawaan berbeda (utf8mb4_0900_ai_ci vs utf8mb4_unicode_ci) — tanpa ini "Illegal mix of collations".
INSERT INTO bba_penawaran_lampiran (penawaran_id, file_id, nama, jenis, urutan, created_by, created_at)
SELECT w.id, w.file_id,
       LEFT(COALESCE((SELECT a.nama FROM drive_arsip a WHERE a.file_id COLLATE utf8mb4_unicode_ci = w.file_id COLLATE utf8mb4_unicode_ci LIMIT 1), 'Berkas surat'), 200),
       CASE WHEN COALESCE((SELECT a.nama FROM drive_arsip a WHERE a.file_id COLLATE utf8mb4_unicode_ci = w.file_id COLLATE utf8mb4_unicode_ci LIMIT 1), '') REGEXP '\\.(jpe?g|png|gif|webp)$' THEN 'FOTO' ELSE 'DOKUMEN' END,
       1, w.created_by, w.created_at
FROM bba_penawaran w
WHERE w.file_id IS NOT NULL AND w.file_id <> ''
  AND NOT EXISTS (SELECT 1 FROM bba_penawaran_lampiran l WHERE l.penawaran_id = w.id AND l.file_id COLLATE utf8mb4_unicode_ci = w.file_id COLLATE utf8mb4_unicode_ci);
