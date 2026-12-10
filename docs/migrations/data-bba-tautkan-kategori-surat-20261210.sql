-- ═══════════════════════════════════════════════════════════════════════════════════════════════════
-- PRIMA — BBA: tautkan surat penawaran lama yang kategorinya cuma TEKS ke Master Kategori
-- docs/konsep/bba/CONCEPT-bba-master-kategori.md §7.8 (susulan 2026-12-10)
--
-- Kenapa: surat yang kategorinya hanya teks tampil "— <teks> (di luar Master) —" di form, tidak punya
-- KIB, dan Simpan berikutnya bisa ditolak. Sejak 2026-12-10 form mencocokkan teks ke Master saat
-- dibuka, TAPI tautannya baru tersimpan kalau surat itu dibuka lalu di-Simpan satu per satu.
-- Berkas ini melakukan pencocokan yang sama untuk SEMUA surat sekaligus.
--
-- Aturan pencocokan (cermin `pilihanDariBaris` / `selesaikanKategori`):
--   • teks = jenis_kategori, atau kategori bila jenis_kategori kosong
--   • nama dibandingkan tanpa beda huruf besar/kecil & spasi tepi
--   • nama jenis kembar → yang di bawah induk "Modal" menang, lalu id terkecil
--   • hanya menyentuh surat yang kategori_id DAN jenis_kategori_id masih NULL
--
-- KEPUTUSAN kode rekening: TIDAK disamakan dengan kode jenisnya. Kode di surat adalah rekening
-- yang benar-benar dikutip rekanan (mis. 5.2.0.2.9.9.07.01.0015 per unit), sedangkan kode jenis
-- hanya pengelompokan (…07.02). Menimpanya menghapus bukti surat dan tidak bisa dikembalikan.
-- Surat yang kodenya beda CUKUP DILAPORKAN (bagian C) supaya bisa diputuskan manual per surat.
--
-- Aman diulang (idempoten) dan tidak menambah/menghapus kolom. Jalankan di server kantor:
--   mysql -u <user> -p <database> < data-bba-tautkan-kategori-surat-20261210.sql
-- Version surat yang tertaut dinaikkan 1 supaya tab yang sudah terbuka kena 409 (tidak menimpa
-- diam-diam). Cadangkan dulu: mysqldump <database> bba_penawaran > bba_penawaran-sebelum.sql
-- ═══════════════════════════════════════════════════════════════════════════════════════════════════

-- ── A. LAPORAN SEBELUM (baca saja) ────────────────────────────────────────────────────────────────
-- A1: berapa surat yang kategorinya hanya teks, dan berapa yang bisa ditautkan.
SELECT
  COUNT(*)    AS surat_kategori_teks,
  SUM(EXISTS (
    SELECT 1 FROM bba_kategori_aset k
     WHERE LOWER(TRIM(k.nama)) = LOWER(TRIM(COALESCE(NULLIF(TRIM(w.jenis_kategori), ''), NULLIF(TRIM(w.kategori), ''))))
  ))          AS bisa_ditautkan,
  SUM(NOT EXISTS (
    SELECT 1 FROM bba_kategori_aset k
     WHERE LOWER(TRIM(k.nama)) = LOWER(TRIM(COALESCE(NULLIF(TRIM(w.jenis_kategori), ''), NULLIF(TRIM(w.kategori), ''))))
  ))          AS teks_tak_dikenal_master
FROM bba_penawaran w
WHERE w.kategori_id IS NULL AND w.jenis_kategori_id IS NULL
  AND COALESCE(NULLIF(TRIM(w.jenis_kategori), ''), NULLIF(TRIM(w.kategori), '')) IS NOT NULL;

-- A2: surat yang teksnya tidak ada di Master — ini yang tetap perlu dibetulkan manual.
SELECT w.id, w.rekanan, w.nomor_surat, w.tgl_surat,
       COALESCE(NULLIF(TRIM(w.jenis_kategori), ''), NULLIF(TRIM(w.kategori), '')) AS teks_kategori,
       w.kode_rekening
  FROM bba_penawaran w
 WHERE w.kategori_id IS NULL AND w.jenis_kategori_id IS NULL
   AND COALESCE(NULLIF(TRIM(w.jenis_kategori), ''), NULLIF(TRIM(w.kategori), '')) IS NOT NULL
   AND NOT EXISTS (
     SELECT 1 FROM bba_kategori_aset k
      WHERE LOWER(TRIM(k.nama)) = LOWER(TRIM(COALESCE(NULLIF(TRIM(w.jenis_kategori), ''), NULLIF(TRIM(w.kategori), ''))))
   )
 ORDER BY w.tgl_surat DESC, w.id DESC;

-- ── B. TAUTKAN ────────────────────────────────────────────────────────────────────────────────────
UPDATE bba_penawaran w
  JOIN bba_kategori_aset k
    ON LOWER(TRIM(k.nama)) = LOWER(TRIM(COALESCE(NULLIF(TRIM(w.jenis_kategori), ''), NULLIF(TRIM(w.kategori), ''))))
  JOIN bba_kategori_induk i ON i.id = k.kategori_id
   SET w.kategori_id       = k.kategori_id,
       w.jenis_kategori_id = k.id,
       w.kategori          = i.nama,
       w.jenis_kategori    = k.nama,
       w.kelompok_kib      = CASE WHEN LOWER(TRIM(i.nama)) = 'modal' THEN k.kelompok_kib ELSE NULL END,
       w.version           = w.version + 1
 WHERE w.kategori_id IS NULL
   AND w.jenis_kategori_id IS NULL
   -- Nama kembar: hanya kandidat terbaik (Modal dulu, lalu id terkecil) yang dipakai.
   AND NOT EXISTS (
     SELECT 1
       FROM bba_kategori_aset k2
       JOIN bba_kategori_induk i2 ON i2.id = k2.kategori_id
      WHERE LOWER(TRIM(k2.nama)) = LOWER(TRIM(k.nama))
        AND ( (LOWER(TRIM(i2.nama)) = 'modal') > (LOWER(TRIM(i.nama)) = 'modal')
           OR ((LOWER(TRIM(i2.nama)) = 'modal') = (LOWER(TRIM(i.nama)) = 'modal') AND k2.id < k.id) )
   );

-- ── C. LAPORAN SESUDAH (baca saja) ────────────────────────────────────────────────────────────────
-- C1: sisa surat yang kategorinya masih cuma teks (harus = A1.teks_tak_dikenal_master).
SELECT COUNT(*) AS sisa_kategori_teks
  FROM bba_penawaran w
 WHERE w.kategori_id IS NULL AND w.jenis_kategori_id IS NULL
   AND COALESCE(NULLIF(TRIM(w.jenis_kategori), ''), NULLIF(TRIM(w.kategori), '')) IS NOT NULL;

-- C2: surat tertaut yang kode rekeningnya BEDA dari kode jenisnya — sengaja TIDAK diubah.
SELECT w.id, w.rekanan, w.nomor_surat, w.tgl_surat, w.kode_rekening AS kode_di_surat,
       k.kode_rekening AS kode_jenis, k.nama AS jenis
  FROM bba_penawaran w
  JOIN bba_kategori_aset k ON k.id = w.jenis_kategori_id
 WHERE w.kode_rekening IS NOT NULL AND TRIM(w.kode_rekening) <> ''
   AND k.kode_rekening IS NOT NULL AND TRIM(k.kode_rekening) <> ''
   AND LOWER(REPLACE(TRIM(w.kode_rekening), ' ', '')) <> LOWER(REPLACE(TRIM(k.kode_rekening), ' ', ''))
 ORDER BY w.tgl_surat DESC, w.id DESC;
