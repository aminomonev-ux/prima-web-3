# Banding PK Murni ↔ PK Perubahan (dan keadaan RKO Murni ↔ Perubahan)

2026-12-17. **Status: dikerjakan 2026-12-17** — `lib/pk/banding-murni-perubahan.ts`, `GET /api/perjanjian-kinerja/dokumen/[id]/banding-murni`, tombol + dialog "Banding dengan Murni" di form PK Perubahan (`form-client.tsx`, mati dengan sebab "Tidak ada PK Murni tahun ini" bila 404 `TANPA_MURNI`); uji `test-pk-banding-murni-perubahan.mts`. Menjawab usulan brainstorming butir 5 dan 13.
Rujukan bentuk: `CONCEPT-pk-salin-draft.md`, `lib/lkjip/sumber/pk.ts` (memilih dokumen PK
berlaku/murni), `lib/data/pk.ts` (`tulisIsiDokumen`).

---

## Bagian Renaksi/Kinerja RKO Murni ↔ Perubahan (butir 5)

Pembanding pagu **RKO Murni ↔ Renaksi Murni** dan **RKO Perubahan ↔ Renaksi berlaku** sudah
dikerjakan: `CONCEPT-renaksi-rko-murni-perubahan.md` (status DIKERJAKAN) dan
`lib/kinerja/pagu-renaksi.ts` (`Pembanding = 'murni' | 'perubahan'`,
`pembandingPagu`, `pelanggaranSimpanan`). Urutan kerja Renaksi dulu lalu RKO menyusul sudah
ditangani. **Tidak ada rancangan baru untuk bagian ini** — yang belum hanya banding isi
**dokumen PK Murni vs PK Perubahan** di bawah.

---

## 13. Banding dokumen PK Murni ↔ PK Perubahan

### Masalah

Satu unit kerja bisa punya dua dokumen FINAL dalam setahun: `MURNI` dan `PERUBAHAN`. Keduanya
berdiri sendiri; tidak ada tampilan yang menunjukkan apa yang berubah dari Murni ke Perubahan
(sasaran/indikator/target/satuan di lampiran, uraian/sumber/nominal di anggaran). Orangnya
membuka dua dokumen terpisah lalu membandingkan dengan mata.

### Usulan

Fungsi MURNI `lib/pk/banding-murni-perubahan.ts`:

- Masukan: dua dokumen PK (baris lampiran & anggaran masing-masing; header seperlunya).
- Pasangan baris memakai kunci isi, bukan id (id lampiran berganti tiap dokumen disimpan —
  hapus-tulis-ulang): tingkat + jalur program/kegiatan/subkegiatan + uraian + indikator; untuk
  anggaran + keterangan sumber. Bila ada baris berkunci sama (kembar), pasangkan berurutan
  menurut `urutan`; sisa kembar = baru/hilang.
- Keluaran:
  - **Berubah**: indikator, target (`angkaTarget`), satuan (`satuanTarget`), nominal, sumber
    dana, uraian; format `lama → baru`.
  - **Baru di Perubahan** / **Hilang dari Perubahan** (hanya di Murni).
  - **Tetap sama** tidak ditampilkan (dihitung di ringkasan).
- Layar: di halaman dokumen/Form PK untuk dokumen `PERUBAHAN` (dan pratinjau Riwayat), tombol
  **"Banding dengan Murni"**; bila tahun itu tidak punya Murni, tombol mati dengan alasan
  "Tidak ada PK Murni tahun ini". Dialog baca-saja: ringkasan ("12 baris berubah, 2 baru, 1
  hilang") + daftar per bagian (Sasaran & Indikator · Anggaran). Tidak ada tombol terapkan —
  dokumen FINAL tidak disunting; ini murni pembandingan.
- Route baca `GET /api/perjanjian-kinerja/dokumen/[id]/banding-murni` (izin lihat dokumen yang
  sama dengan GET dokumen; dokumen tujuan harus PERUBAHAN FINAL atau DRAFT — pembanding tetap
  berguna untuk draf Perubahan; Murni dicari dengan unit_pertama + tahun yang sama, dokumen
  FINAL).

### Batas

- Dokumen Murni berbeda unit/tahun tidak dicari; tidak ada "pilih dokumen pembanding lain" di
  tahap ini.
- Urutan baris yang bergeser tanpa perubahan isi tidak dilaporkan (diam) — beda dengan Renaksi
  Cetak yang menganggap urutan penting; di PK urutan lampiran tidak mengubah angka.
- Perbandingan teks memakai normalisasi yang sama dengan pembanding PK lain
  (`rapikanIndikator`, `kunciNamaRenaksi`); spasi ganda/tanda bintang tidak dianggap beda.

### Berkas & uji

| Berkas | Perubahan |
|---|---|
| `lib/pk/banding-murni-perubahan.ts` | baru — pembanding MURNI |
| `app/api/perjanjian-kinerja/dokumen/[id]/banding-murni/route.ts` | route baca baru |
| layar Form/Riwayat PK | tombol + dialog baca-saja |
| `scripts/test-pk-banding-murni-perubahan.mts` | uji murni: pasangan berurutan, target+satuan, anggaran, dokumen tanpa Murni |

Nol migrasi.

### Keputusan yang diminta

1. Pembanding juga tersedia untuk dokumen `PERUBAHAN` yang masih DRAFT? Usulan: ya (berguna
   sebelum finalisasi).
2. Apakah "Hilang dari Perubahan" perlu peringatan terpisah (baris Murni tidak ada di
   Perubahan) atau cukup di daftar? Usulan: cukup di daftar + angka di ringkasan.
