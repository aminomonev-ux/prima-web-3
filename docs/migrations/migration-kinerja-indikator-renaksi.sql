-- migration-kinerja-indikator-renaksi.sql
-- Kolom `kinerja_master.renaksi_indikator_id`: penanda indikator Renaksi yang didukung
-- baris Uraian SSK di E-Anggaran.
-- Konsep: docs/konsep/lkjip/CONCEPT-lkjip-tabel-dari-modul-peningkatan.md §10.
--
-- KENAPA: penghubungan anggaran E-Anggaran ke indikator LKJIP sebelumnya menebak lewat
-- nama entitas; nama bisa beda ejaan dan satu entitas bisa punya beberapa indikator.
-- Penanda ini soft-FK ke `rencana_aksi.id` (tahun yang sama) untuk tipe `uraian_ssk`;
-- Rekening/RKO menurunkannya lewat `uraian_ssk`-nya. Tidak ada FOREIGN KEY: indikator
-- Renaksi bisa dihapus dan baris Master harus tetap tampil "indikator tidak ditemukan",
-- bukan ikut terhapus.
--
-- Isi awal SENGAJA kosong (NULL): Init/Perbarui dari Renaksi mengisi bawaan hanya untuk
-- entitas dengan TEPAT SATU indikator; yang punya beberapa dibiarkan kosong untuk dipilih
-- orangnya lewat tab Master/Rekening. Tidak menebak.
--
-- WAJIB dijalankan di server kantor SEBELUM kodenya dipasang: API Master membaca kolom ini.

ALTER TABLE kinerja_master
  ADD COLUMN renaksi_indikator_id INT NULL DEFAULT NULL
    COMMENT 'Soft-FK ke rencana_aksi.id (tahun sama) — penanda indikator Renaksi untuk tipe uraian_ssk' AFTER asal,
  ADD INDEX idx_km_renaksi_indikator (renaksi_indikator_id);
