-- ═══════════════════════════════════════════════════════════════════════════════════════════════════
-- PRIMA — BBA: tautkan RENCANA (buku_besar_aset) & BARANG (bba_barang) yang kategorinya cuma TEKS
-- docs/konsep/bba/CONCEPT-bba-master-kategori.md §7.8 (susulan 2026-12-10)
--
-- Kenapa: migrasi 2026-11-27 memindahkan teks lama ke `jenis_kategori` dan mengisi `kategori_id`, TAPI
-- `jenis_kategori_id` tetap NULL bila teksnya tidak cocok persis waktu itu (nama jenis baru ditambah
-- sesudahnya, atau teksnya ditulis di kolom `kategori`). Baris begitu tidak punya KIB dan tidak muncul
-- di saringan jenis. Form menautkannya saat dibuka (`pilihanDariBaris`), tetapi tautannya baru tersimpan
-- kalau baris itu dibuka lalu di-Simpan satu per satu. Berkas ini melakukan pencocokan yang sama untuk
-- SEMUA rencana & barang sekaligus. (Surat penawaran: data-bba-tautkan-kategori-surat-20261210.sql.)
--
-- Aturan pencocokan (cermin `pilihanDariBaris` / `selesaikanKategori`):
--   • teks = jenis_kategori, atau kategori, atau kategori_aset bila itu salah satu 6 nama KIB lama
--     (cermin `normalisasiKategoriItem`)
--   • nama dibandingkan tanpa beda huruf besar/kecil & spasi tepi
--   • belum bertaut induk: nama kembar → yang di bawah induk "Modal" menang, lalu id terkecil
--   • induk SUDAH terisi: hanya jenis milik induk itu; kode rekening yang sama didahulukan, lalu id terkecil
--     (baris TIDAK pernah dipindah ke induk lain)
--   • hanya menyentuh baris yang `jenis_kategori_id` masih NULL
--
-- KEPUTUSAN kode rekening: TIDAK disamakan dengan kode jenisnya (alasan sama dengan migrasi surat —
-- kode di rencana/barang adalah rekening yang dipakai, bukan sekadar pengelompokan). Yang beda hanya
-- DILAPORKAN (bagian C) supaya bisa diputuskan manual.
--
-- Aman diulang (idempoten) dan tidak menambah/menghapus kolom. Jalankan di server kantor:
--   mysql -u <user> -p <database> < data-bba-tautkan-kategori-rencana-barang-20261210.sql
-- Version rencana yang tertaut dinaikkan 1 supaya tab yang sudah terbuka kena 409 (tidak menimpa
-- diam-diam). bba_barang tidak punya kolom version. Cadangkan dulu:
--   mysqldump <database> buku_besar_aset bba_barang > bba-sebelum-tautkan.sql
-- ═══════════════════════════════════════════════════════════════════════════════════════════════════

-- ── A. LAPORAN SEBELUM (baca saja) ────────────────────────────────────────────────────────────────
-- A1: berapa rencana yang jenisnya cuma teks, berapa yang bisa ditautkan.
SELECT
  COUNT(*) AS rencana_jenis_teks,
  SUM(EXISTS (
    SELECT 1 FROM bba_kategori_aset k
     WHERE LOWER(TRIM(k.nama)) = LOWER(TRIM(COALESCE(NULLIF(TRIM(b.jenis_kategori), ''), NULLIF(TRIM(b.kategori), ''),
             CASE WHEN UPPER(TRIM(COALESCE(b.kategori_aset, ''))) IN ('TANAH','PERALATAN DAN MESIN','GEDUNG DAN BANGUNAN',
                       'JALAN, IRIGASI, DAN JARINGAN','KONSTRUKSI DALAM PENGERJAAN (KDP)','ALKES & ALDOK')
                  THEN b.kategori_aset END)))
       AND (b.kategori_id IS NULL OR b.kategori_id = k.kategori_id)
  ))          AS bisa_ditautkan,
  SUM(NOT EXISTS (
    SELECT 1 FROM bba_kategori_aset k
     WHERE LOWER(TRIM(k.nama)) = LOWER(TRIM(COALESCE(NULLIF(TRIM(b.jenis_kategori), ''), NULLIF(TRIM(b.kategori), ''),
             CASE WHEN UPPER(TRIM(COALESCE(b.kategori_aset, ''))) IN ('TANAH','PERALATAN DAN MESIN','GEDUNG DAN BANGUNAN',
                       'JALAN, IRIGASI, DAN JARINGAN','KONSTRUKSI DALAM PENGERJAAN (KDP)','ALKES & ALDOK')
                  THEN b.kategori_aset END)))
       AND (b.kategori_id IS NULL OR b.kategori_id = k.kategori_id)
  ))          AS teks_tak_dikenal_master
FROM buku_besar_aset b
WHERE b.jenis_kategori_id IS NULL
  AND COALESCE(NULLIF(TRIM(b.jenis_kategori), ''), NULLIF(TRIM(b.kategori), ''),
        CASE WHEN UPPER(TRIM(COALESCE(b.kategori_aset, ''))) IN ('TANAH','PERALATAN DAN MESIN','GEDUNG DAN BANGUNAN',
                  'JALAN, IRIGASI, DAN JARINGAN','KONSTRUKSI DALAM PENGERJAAN (KDP)','ALKES & ALDOK')
             THEN b.kategori_aset END) IS NOT NULL;

-- A2: rencana yang teksnya tidak ada di Master (atau induknya sudah lain) — perlu dibetulkan manual.
SELECT b.id, b.tahun_anggaran, b.uraian, b.kategori, b.jenis_kategori, b.kategori_aset, b.kode_rekening
  FROM buku_besar_aset b
 WHERE b.jenis_kategori_id IS NULL
   AND COALESCE(NULLIF(TRIM(b.jenis_kategori), ''), NULLIF(TRIM(b.kategori), ''),
         CASE WHEN UPPER(TRIM(COALESCE(b.kategori_aset, ''))) IN ('TANAH','PERALATAN DAN MESIN','GEDUNG DAN BANGUNAN',
                   'JALAN, IRIGASI, DAN JARINGAN','KONSTRUKSI DALAM PENGERJAAN (KDP)','ALKES & ALDOK')
              THEN b.kategori_aset END) IS NOT NULL
   AND NOT EXISTS (
     SELECT 1 FROM bba_kategori_aset k
      WHERE LOWER(TRIM(k.nama)) = LOWER(TRIM(COALESCE(NULLIF(TRIM(b.jenis_kategori), ''), NULLIF(TRIM(b.kategori), ''),
              CASE WHEN UPPER(TRIM(COALESCE(b.kategori_aset, ''))) IN ('TANAH','PERALATAN DAN MESIN','GEDUNG DAN BANGUNAN',
                        'JALAN, IRIGASI, DAN JARINGAN','KONSTRUKSI DALAM PENGERJAAN (KDP)','ALKES & ALDOK')
                   THEN b.kategori_aset END)))
        AND (b.kategori_id IS NULL OR b.kategori_id = k.kategori_id)
   )
 ORDER BY b.tahun_anggaran DESC, b.id DESC;

-- A3: berapa barang yang jenisnya cuma teks.
SELECT
  COUNT(*)    AS barang_jenis_teks,
  SUM(EXISTS (
    SELECT 1 FROM bba_kategori_aset k
     WHERE LOWER(TRIM(k.nama)) = LOWER(TRIM(COALESCE(NULLIF(TRIM(g.jenis_kategori), ''), NULLIF(TRIM(g.kategori), ''),
             CASE WHEN UPPER(TRIM(COALESCE(g.kategori_aset, ''))) IN ('TANAH','PERALATAN DAN MESIN','GEDUNG DAN BANGUNAN',
                       'JALAN, IRIGASI, DAN JARINGAN','KONSTRUKSI DALAM PENGERJAAN (KDP)','ALKES & ALDOK')
                  THEN g.kategori_aset END)))
       AND (g.kategori_id IS NULL OR g.kategori_id = k.kategori_id)
  ))          AS bisa_ditautkan,
  SUM(NOT EXISTS (
    SELECT 1 FROM bba_kategori_aset k
     WHERE LOWER(TRIM(k.nama)) = LOWER(TRIM(COALESCE(NULLIF(TRIM(g.jenis_kategori), ''), NULLIF(TRIM(g.kategori), ''),
             CASE WHEN UPPER(TRIM(COALESCE(g.kategori_aset, ''))) IN ('TANAH','PERALATAN DAN MESIN','GEDUNG DAN BANGUNAN',
                       'JALAN, IRIGASI, DAN JARINGAN','KONSTRUKSI DALAM PENGERJAAN (KDP)','ALKES & ALDOK')
                  THEN g.kategori_aset END)))
       AND (g.kategori_id IS NULL OR g.kategori_id = k.kategori_id)
  ))          AS teks_tak_dikenal_master
FROM bba_barang g
WHERE g.jenis_kategori_id IS NULL
  AND COALESCE(NULLIF(TRIM(g.jenis_kategori), ''), NULLIF(TRIM(g.kategori), ''),
        CASE WHEN UPPER(TRIM(COALESCE(g.kategori_aset, ''))) IN ('TANAH','PERALATAN DAN MESIN','GEDUNG DAN BANGUNAN',
                  'JALAN, IRIGASI, DAN JARINGAN','KONSTRUKSI DALAM PENGERJAAN (KDP)','ALKES & ALDOK')
             THEN g.kategori_aset END) IS NOT NULL;

-- A4: barang yang teksnya tidak ada di Master.
SELECT g.id, g.nama, g.kategori, g.jenis_kategori, g.kategori_aset, g.kode_rekening
  FROM bba_barang g
 WHERE g.jenis_kategori_id IS NULL
   AND COALESCE(NULLIF(TRIM(g.jenis_kategori), ''), NULLIF(TRIM(g.kategori), ''),
         CASE WHEN UPPER(TRIM(COALESCE(g.kategori_aset, ''))) IN ('TANAH','PERALATAN DAN MESIN','GEDUNG DAN BANGUNAN',
                   'JALAN, IRIGASI, DAN JARINGAN','KONSTRUKSI DALAM PENGERJAAN (KDP)','ALKES & ALDOK')
              THEN g.kategori_aset END) IS NOT NULL
   AND NOT EXISTS (
     SELECT 1 FROM bba_kategori_aset k
      WHERE LOWER(TRIM(k.nama)) = LOWER(TRIM(COALESCE(NULLIF(TRIM(g.jenis_kategori), ''), NULLIF(TRIM(g.kategori), ''),
              CASE WHEN UPPER(TRIM(COALESCE(g.kategori_aset, ''))) IN ('TANAH','PERALATAN DAN MESIN','GEDUNG DAN BANGUNAN',
                        'JALAN, IRIGASI, DAN JARINGAN','KONSTRUKSI DALAM PENGERJAAN (KDP)','ALKES & ALDOK')
                   THEN g.kategori_aset END)))
        AND (g.kategori_id IS NULL OR g.kategori_id = k.kategori_id)
   )
 ORDER BY g.nama;

-- ── B. TAUTKAN ────────────────────────────────────────────────────────────────────────────────────
-- B1: rencana yang induknya belum ada — induk & jenis diisi, nama kembar → Modal lalu id terkecil.
UPDATE buku_besar_aset b
  JOIN bba_kategori_aset k
    ON LOWER(TRIM(k.nama)) = LOWER(TRIM(COALESCE(NULLIF(TRIM(b.jenis_kategori), ''), NULLIF(TRIM(b.kategori), ''),
         CASE WHEN UPPER(TRIM(COALESCE(b.kategori_aset, ''))) IN ('TANAH','PERALATAN DAN MESIN','GEDUNG DAN BANGUNAN',
                   'JALAN, IRIGASI, DAN JARINGAN','KONSTRUKSI DALAM PENGERJAAN (KDP)','ALKES & ALDOK')
              THEN b.kategori_aset END)))
  JOIN bba_kategori_induk i ON i.id = k.kategori_id
   SET b.kategori_id       = k.kategori_id,
       b.jenis_kategori_id = k.id,
       b.kategori          = i.nama,
       b.jenis_kategori    = k.nama,
       b.kelompok_kib      = CASE WHEN LOWER(TRIM(i.nama)) = 'modal' THEN COALESCE(k.kelompok_kib, b.kelompok_kib) ELSE NULL END,
       b.version           = b.version + 1
 WHERE b.kategori_id IS NULL
   AND b.jenis_kategori_id IS NULL
   AND NOT EXISTS (
     SELECT 1
       FROM bba_kategori_aset k2
       JOIN bba_kategori_induk i2 ON i2.id = k2.kategori_id
      WHERE LOWER(TRIM(k2.nama)) = LOWER(TRIM(k.nama))
        AND ( (LOWER(TRIM(i2.nama)) = 'modal') > (LOWER(TRIM(i.nama)) = 'modal')
           OR ((LOWER(TRIM(i2.nama)) = 'modal') = (LOWER(TRIM(i.nama)) = 'modal') AND k2.id < k.id) )
   );

-- B2: rencana yang induknya SUDAH terisi — hanya jenis milik induk itu; kode rekening sama didahulukan, lalu id terkecil.
UPDATE buku_besar_aset b
  JOIN bba_kategori_aset k
    ON LOWER(TRIM(k.nama)) = LOWER(TRIM(COALESCE(NULLIF(TRIM(b.jenis_kategori), ''), NULLIF(TRIM(b.kategori), ''),
         CASE WHEN UPPER(TRIM(COALESCE(b.kategori_aset, ''))) IN ('TANAH','PERALATAN DAN MESIN','GEDUNG DAN BANGUNAN',
                   'JALAN, IRIGASI, DAN JARINGAN','KONSTRUKSI DALAM PENGERJAAN (KDP)','ALKES & ALDOK')
              THEN b.kategori_aset END)))
   AND k.kategori_id = b.kategori_id
  JOIN bba_kategori_induk i ON i.id = k.kategori_id
   SET b.jenis_kategori_id = k.id,
       b.kategori          = i.nama,
       b.jenis_kategori    = k.nama,
       b.kelompok_kib      = CASE WHEN LOWER(TRIM(i.nama)) = 'modal' THEN COALESCE(k.kelompok_kib, b.kelompok_kib) ELSE NULL END,
       b.version           = b.version + 1
 WHERE b.kategori_id IS NOT NULL
   AND b.jenis_kategori_id IS NULL
   AND NOT EXISTS (
     SELECT 1
       FROM bba_kategori_aset k2
      WHERE k2.kategori_id = k.kategori_id
        AND LOWER(TRIM(k2.nama)) = LOWER(TRIM(k.nama))
        AND ( (LOWER(REPLACE(TRIM(COALESCE(k2.kode_rekening, '')), ' ', '')) = LOWER(REPLACE(TRIM(COALESCE(b.kode_rekening, '')), ' ', ''))
               AND LOWER(REPLACE(TRIM(COALESCE(k.kode_rekening, '')), ' ', '')) <> LOWER(REPLACE(TRIM(COALESCE(b.kode_rekening, '')), ' ', '')))
           OR ((LOWER(REPLACE(TRIM(COALESCE(k2.kode_rekening, '')), ' ', '')) = LOWER(REPLACE(TRIM(COALESCE(b.kode_rekening, '')), ' ', '')))
             = (LOWER(REPLACE(TRIM(COALESCE(k.kode_rekening, '')), ' ', '')) = LOWER(REPLACE(TRIM(COALESCE(b.kode_rekening, '')), ' ', '')))
               AND k2.id < k.id) )
   );

-- B3: barang yang induknya belum ada (cermin B1; bba_barang tidak punya version).
UPDATE bba_barang g
  JOIN bba_kategori_aset k
    ON LOWER(TRIM(k.nama)) = LOWER(TRIM(COALESCE(NULLIF(TRIM(g.jenis_kategori), ''), NULLIF(TRIM(g.kategori), ''),
         CASE WHEN UPPER(TRIM(COALESCE(g.kategori_aset, ''))) IN ('TANAH','PERALATAN DAN MESIN','GEDUNG DAN BANGUNAN',
                   'JALAN, IRIGASI, DAN JARINGAN','KONSTRUKSI DALAM PENGERJAAN (KDP)','ALKES & ALDOK')
              THEN g.kategori_aset END)))
  JOIN bba_kategori_induk i ON i.id = k.kategori_id
   SET g.kategori_id       = k.kategori_id,
       g.jenis_kategori_id = k.id,
       g.kategori          = i.nama,
       g.jenis_kategori    = k.nama,
       g.kelompok_kib      = CASE WHEN LOWER(TRIM(i.nama)) = 'modal' THEN COALESCE(k.kelompok_kib, g.kelompok_kib) ELSE NULL END
 WHERE g.kategori_id IS NULL
   AND g.jenis_kategori_id IS NULL
   AND NOT EXISTS (
     SELECT 1
       FROM bba_kategori_aset k2
       JOIN bba_kategori_induk i2 ON i2.id = k2.kategori_id
      WHERE LOWER(TRIM(k2.nama)) = LOWER(TRIM(k.nama))
        AND ( (LOWER(TRIM(i2.nama)) = 'modal') > (LOWER(TRIM(i.nama)) = 'modal')
           OR ((LOWER(TRIM(i2.nama)) = 'modal') = (LOWER(TRIM(i.nama)) = 'modal') AND k2.id < k.id) )
   );

-- B4: barang yang induknya SUDAH terisi (cermin B2).
UPDATE bba_barang g
  JOIN bba_kategori_aset k
    ON LOWER(TRIM(k.nama)) = LOWER(TRIM(COALESCE(NULLIF(TRIM(g.jenis_kategori), ''), NULLIF(TRIM(g.kategori), ''),
         CASE WHEN UPPER(TRIM(COALESCE(g.kategori_aset, ''))) IN ('TANAH','PERALATAN DAN MESIN','GEDUNG DAN BANGUNAN',
                   'JALAN, IRIGASI, DAN JARINGAN','KONSTRUKSI DALAM PENGERJAAN (KDP)','ALKES & ALDOK')
              THEN g.kategori_aset END)))
   AND k.kategori_id = g.kategori_id
  JOIN bba_kategori_induk i ON i.id = k.kategori_id
   SET g.jenis_kategori_id = k.id,
       g.kategori          = i.nama,
       g.jenis_kategori    = k.nama,
       g.kelompok_kib      = CASE WHEN LOWER(TRIM(i.nama)) = 'modal' THEN COALESCE(k.kelompok_kib, g.kelompok_kib) ELSE NULL END
 WHERE g.kategori_id IS NOT NULL
   AND g.jenis_kategori_id IS NULL
   AND NOT EXISTS (
     SELECT 1
       FROM bba_kategori_aset k2
      WHERE k2.kategori_id = k.kategori_id
        AND LOWER(TRIM(k2.nama)) = LOWER(TRIM(k.nama))
        AND ( (LOWER(REPLACE(TRIM(COALESCE(k2.kode_rekening, '')), ' ', '')) = LOWER(REPLACE(TRIM(COALESCE(g.kode_rekening, '')), ' ', ''))
               AND LOWER(REPLACE(TRIM(COALESCE(k.kode_rekening, '')), ' ', '')) <> LOWER(REPLACE(TRIM(COALESCE(g.kode_rekening, '')), ' ', '')))
           OR ((LOWER(REPLACE(TRIM(COALESCE(k2.kode_rekening, '')), ' ', '')) = LOWER(REPLACE(TRIM(COALESCE(g.kode_rekening, '')), ' ', '')))
             = (LOWER(REPLACE(TRIM(COALESCE(k.kode_rekening, '')), ' ', '')) = LOWER(REPLACE(TRIM(COALESCE(g.kode_rekening, '')), ' ', '')))
               AND k2.id < k.id) )
   );

-- ── C. LAPORAN SESUDAH (baca saja) ────────────────────────────────────────────────────────────────
-- C1: sisa rencana yang jenisnya masih cuma teks (harus = A1.teks_tak_dikenal_master).
SELECT COUNT(*) AS sisa_rencana_jenis_teks
  FROM buku_besar_aset b
 WHERE b.jenis_kategori_id IS NULL
   AND COALESCE(NULLIF(TRIM(b.jenis_kategori), ''), NULLIF(TRIM(b.kategori), ''),
         CASE WHEN UPPER(TRIM(COALESCE(b.kategori_aset, ''))) IN ('TANAH','PERALATAN DAN MESIN','GEDUNG DAN BANGUNAN',
                   'JALAN, IRIGASI, DAN JARINGAN','KONSTRUKSI DALAM PENGERJAAN (KDP)','ALKES & ALDOK')
              THEN b.kategori_aset END) IS NOT NULL;

-- C2: sisa barang yang jenisnya masih cuma teks (harus = A3.teks_tak_dikenal_master).
SELECT COUNT(*) AS sisa_barang_jenis_teks
  FROM bba_barang g
 WHERE g.jenis_kategori_id IS NULL
   AND COALESCE(NULLIF(TRIM(g.jenis_kategori), ''), NULLIF(TRIM(g.kategori), ''),
         CASE WHEN UPPER(TRIM(COALESCE(g.kategori_aset, ''))) IN ('TANAH','PERALATAN DAN MESIN','GEDUNG DAN BANGUNAN',
                   'JALAN, IRIGASI, DAN JARINGAN','KONSTRUKSI DALAM PENGERJAAN (KDP)','ALKES & ALDOK')
              THEN g.kategori_aset END) IS NOT NULL;

-- C3: rencana tertaut yang kode rekeningnya BEDA dari kode jenisnya — sengaja TIDAK diubah.
SELECT b.id, b.tahun_anggaran, b.uraian, b.kode_rekening AS kode_di_rencana,
       k.kode_rekening AS kode_jenis, k.nama AS jenis
  FROM buku_besar_aset b
  JOIN bba_kategori_aset k ON k.id = b.jenis_kategori_id
 WHERE b.kode_rekening IS NOT NULL AND TRIM(b.kode_rekening) <> ''
   AND k.kode_rekening IS NOT NULL AND TRIM(k.kode_rekening) <> ''
   AND LOWER(REPLACE(TRIM(b.kode_rekening), ' ', '')) <> LOWER(REPLACE(TRIM(k.kode_rekening), ' ', ''))
 ORDER BY b.tahun_anggaran DESC, b.id DESC;

-- C4: barang tertaut yang kode rekeningnya BEDA dari kode jenisnya — sengaja TIDAK diubah.
SELECT g.id, g.nama, g.kode_rekening AS kode_di_barang, k.kode_rekening AS kode_jenis, k.nama AS jenis
  FROM bba_barang g
  JOIN bba_kategori_aset k ON k.id = g.jenis_kategori_id
 WHERE g.kode_rekening IS NOT NULL AND TRIM(g.kode_rekening) <> ''
   AND k.kode_rekening IS NOT NULL AND TRIM(k.kode_rekening) <> ''
   AND LOWER(REPLACE(TRIM(g.kode_rekening), ' ', '')) <> LOWER(REPLACE(TRIM(k.kode_rekening), ' ', ''))
 ORDER BY g.nama;
