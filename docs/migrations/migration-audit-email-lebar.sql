-- migration-audit-email-lebar.sql
-- Pusat Kendali Tahap 1 — J3 + E2. Konsep: docs/konsep/sistem/CONCEPT-pusat-kendali.md §2.2, §2.5.
-- WAJIB dijalankan di server kantor SEBELUM kodenya dipasang (aman dijalankan ulang: MODIFY idempoten).
--
-- J3. `audit_log.event_type` VARCHAR(30), padahal `PROMOTION_BOOTSTRAP_SUPER_ADMIN` 31 huruf.
-- MySQL strict menolak INSERT-nya dan `writeAuditLog` menelan galatnya (memang aturannya),
-- jadi pembuatan Super Admin lewat jalur bootstrap TIDAK PERNAH tercatat. Dilebarkan ke 64,
-- sama dengan `email_log.event_type`. Uji: scripts/test-pusat-kendali-tahap1.mts bagian A.
ALTER TABLE audit_log MODIFY event_type VARCHAR(64) NOT NULL;

-- E2. Kode email menulis status `SKIPPED_NO_PROVIDER` (edisi intranet tanpa jalur kirim),
-- tapi ENUM tidak memuatnya: INSERT ditolak lalu ditelan `catch {}` → tab Log Email selalu
-- kosong. Nilai lama tetap; hanya ditambah di ujung.
ALTER TABLE email_log
  MODIFY status ENUM('SENT','FAILED','SKIPPED_TOGGLE','SKIPPED_NO_CREDS','SKIPPED_NO_PROVIDER') NOT NULL;
