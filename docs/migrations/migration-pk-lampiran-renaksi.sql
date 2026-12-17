-- Tautan baris lampiran dokumen PK ke indikator Renaksi (butir 19).
-- Konsep: docs/konsep/pk/CONCEPT-pk-tautan-indikator-renaksi.md
-- Soft-FK ke rencana_aksi.id, tahun sama; nullable — payload lama tetap sah (NULL).
ALTER TABLE pk_dokumen_lampiran
  ADD COLUMN renaksi_id INT NULL,
  ADD INDEX idx_pk_lampiran_renaksi (renaksi_id);
