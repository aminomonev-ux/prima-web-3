# Tautan `renaksi_id` di lampiran dokumen PK

2026-12-17. **Konsep saja — belum dikerjakan.** Menjawab usulan brainstorming butir 19.
Fondasi untuk butir 3 (bagian PK), 12, 14, dan 17. Pola mengikuti `iki_rhk.renaksi_id`
(`CONCEPT-renaksi-terhubung.md` Tahap E). Butuh migrasi.

---

## 19. Masalah

Semua pembanding PK ↔ Renaksi sekarang memasangkan baris lewat **nama/isi**
(`lib/pk/selaras-renaksi.ts`, konsep butir 12): jalur program/kegiatan/sub + uraian/indikator
yang dinormalisasi. Akibatnya:

- ejaan beda sedikit (singkatan, tanda baca, ganti nama yang belum diterapkan) = tidak
  berpasangan, terbaca "baru" + "hilang";
- dua baris kembar = ambigu, tidak dinilai;
- butir 12/14/17 mewarisi ketidakpastian yang sama.

IKI sudah menyelesaikan ini dengan menyimpan `renaksi_id` per kartu RHK. PK belum punya
padanannya.

## Usulan

### 19.1 Data

- Kolom baru nullable **`pk_dokumen_lampiran.renaksi_id INT NULL`** (soft-FK ke
  `rencana_aksi.id`, tahun sama) — satu baris lampiran = satu indikator, jadi satu id cocok.
- **Hanya di lampiran dokumen**, bukan di `pk_sasaran`: satu baris `pk_sasaran` memuat tiga
  tingkat indikator sekaligus (indikator_program, indikator_kegiatan, indikator_subkegiatan),
  jadi satu kolom id tidak cukup. Master Sasaran tetap membandingkan isi lewat nama seperti
  Tahap D.
- `docs/schema-mysql.sql` + migrasi `docs/migrations/migration-pk-lampiran-renaksi.sql`
  (`ADD COLUMN renaksi_id INT NULL`, tanpa `IF NOT EXISTS`, plus `INDEX (renaksi_id)`).
- Isi awal **tidak** ditebak di SQL. Skrip sekali jalan `scripts/isi-tautan-renaksi-pk.mts`
  (opsional dijalankan operator) mengisi id lewat pencocokan nama yang sama dengan butir 12,
  hanya untuk pasangan tunggal; sisanya tetap NULL. Skrip melaporkan jumlah terisi/tidak.

### 19.2 Jalur tulis (L69 — semua pintu)

| Pintu | Yang ditulis |
|---|---|
| `tulisIsiDokumen` (`lib/data/pk.ts`) — dipakai Simpan Form POST/PATCH dan `salinJadiDraft` | `renaksi_id` per baris lampiran; salin draft ikut membawa |
| Validasi API (L68) | id yang dikirim harus ada di `rencana_aksi` tahun dokumen; id tidak dikenal → 400 `RENAKSI_TIDAK_DITEMUKAN` (pola `saveDokumen` IKI) |
| Tarik dari Renaksi di layar PK | baris yang ditarik membawa `renaksi_id` baris Renaksi asalnya |
| Tarik dari Master Sasaran | `renaksi_id` hanya bila Master baris itu punya padanan tunggal; selain itu NULL |
| Import/Word/Finalize | tidak menulis kolom ini; Finalize hanya membaca |

- `pk-schemas.ts`: field `renaksi_id: z.number().int().positive().nullable().optional()` di
  skema baris lampiran (bukan wajib — payload lama tanpa field tetap sah, tersimpan NULL).
- `GET /api/perjanjian-kinerja/dokumen/[id]` ikut memulangkan `renaksi_id` per lampiran.

### 19.3 Dipakai pembanding

- `lib/pk/banding-lampiran.ts` (butir 12): baris ber-`renaksi_id` dipasangkan lewat id (pasti),
  baru cadangan nama untuk baris tanpa id. Baris yang id-nya tidak ada di Renaksi = "tidak ada
  lagi di Renaksi" (tidak dihapus; ditawarkan lepas tautan / biarkan).
- `lib/pk/...` pemeriksa target (butir 14) dan halaman Keselarasan (butir 17) memakai pasangan
  yang sama — tidak ada pencocokan nama kedua.

## Batas

- Skrip isi awal bisa salah memasangkan baris ejaan mirip — karena itu hanya pasangan tunggal,
  dan kolomnya hanya memengaruhi pembanding/tampilan, tidak menulis angka.
- Renaksi yang dihapus/diganti id tidak memutus diam-diam: validasi Simpan menolak id yatim, dan
  halaman baca menampilkan "baris Renaksi sudah tidak ada".
- Dokumen PK FINAL lama tetap tanpa tautan (tidak diisi mundur oleh skrip bila tidak diminta;
  skrip bisa dibatasi DRAFT).

## Berkas & uji

| Berkas | Perubahan |
|---|---|
| `docs/schema-mysql.sql`, `docs/migrations/migration-pk-lampiran-renaksi.sql` | kolom + indeks |
| `lib/data/pk.ts`, `lib/pk/pk-schemas.ts` | simpan/salin/validasi/balasan GET |
| route + layar impor Renaksi/Master PK | membawa `renaksi_id` |
| `scripts/isi-tautan-renaksi-pk.mts` | pengisian awal lewat nama |
| `scripts/test-pk-tautan-renaksi.mts` | uji DB kotak pasir 2099: Simpan dengan id sah/yatim, salin draft membawa, pembanding lewat id |

## Keputusan yang diminta

1. Tautan hanya di lampiran dokumen (usulan) atau juga Master Sasaran? Usulan: lampiran saja;
   Master Sasaran tetap lewat nama karena satu barisnya memuat tiga tingkat indikator.
2. Saat Simpan mengirim `renaksi_id` yang sudah tidak ada di Renaksi: tolak 400 (usulan, pola
   IKI) atau kosongkan menjadi NULL? Usulan: tolak 400 supaya tautan yatim tidak lahir.

## Status pelaksanaan (2026-12-17)

Sudah dikerjakan: migrasi `migration-pk-lampiran-renaksi.sql` + skema acuan + `migrasi-wajib`;
`renaksi_id` di `pk-schemas.ts`, `tulisIsiDokumen`, GET dokumen, salin draft, validasi POST/PATCH
(`400 RENAKSI_TIDAK_DITEMUKAN`, L68); pembanding memasangkan lewat id lebih dulu
(`lib/pk/banding-lampiran.ts`), `sumberDariRenaksi` membawa id, picker Master mencari padanan
tunggal (`cariRenaksiIdTunggal`); skrip isi awal `scripts/isi-tautan-renaksi-pk.mts`; uji
`scripts/test-pk-tautan-renaksi.mts` + perluasan `test-pk-banding-lampiran.mts`.
