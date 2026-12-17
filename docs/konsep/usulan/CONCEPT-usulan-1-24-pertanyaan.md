# Daftar pertanyaan usulan brainstorming 1–24 (jawaban pemilik sebelum eksekusi)

2026-12-17. **Konsep saja — belum dikerjakan.** Daftar ini mengumpulkan semua "Keputusan yang
diminta" dari konsep usulan 1–24 (8 berkas 1–17 + 7 berkas 18–24) supaya pemilik cukup menjawab
satu tempat. **Kolom "Usulan" adalah jawaban bawaan** — bila pemilik setuju, sebut "semua
sesuai usulan" dan eksekusi bisa mulai. Pertanyaan yang tidak dijawab memakai usulan.

Peta berkas konsep:

| Ide | Berkas |
|---|---|
| 1–2 | `docs/konsep/lkjip/CONCEPT-lkjip-sumber-iki-dan-salin.md` |
| 3 (dan 8) | `docs/konsep/renaksi/CONCEPT-renaksi-banding-pk-draft-iki-custom.md` |
| 4, 6 | `docs/konsep/lkjip/CONCEPT-lkjip-basi-dan-templat.md` |
| 5, 13 | `docs/konsep/pk/CONCEPT-pk-murni-perubahan.md` |
| 7, 9, 10, 11 | `docs/konsep/iki/CONCEPT-iki-renaksi-lanjutan.md` |
| 12, 14 | `docs/konsep/pk/CONCEPT-pk-draft-selaras.md` |
| 15, 16 | `docs/konsep/renaksi/CONCEPT-renaksi-pemakai-lanjutan.md` |
| 17 | `docs/konsep/renaksi/CONCEPT-keselarasan-renaksi-iki-pk.md` |
| 18 | `docs/konsep/renaksi/CONCEPT-penjaga-finalisasi-selaras.md` |
| 19 | `docs/konsep/pk/CONCEPT-pk-tautan-indikator-renaksi.md` |
| 20 | `docs/konsep/iki/CONCEPT-iki-banding-atasan.md` |
| 21 | `docs/konsep/lkjip/CONCEPT-lkjip-sumber-iki-rekap.md` |
| 22 | `docs/konsep/renaksi/CONCEPT-keselarasan-tambah-eanggaran.md` |
| 23 | `docs/konsep/lkjip/CONCEPT-lkjip-lencana-basi.md` |
| 24 | `docs/konsep/renaksi/CONCEPT-renaksi-notifikasi-perubahan.md` |

## Pertanyaan (27 butir)

| # | Ide | Pertanyaan | Usulan (bawaan) | Jawaban pemilik |
|---|---|---|---|---|
| 1 | 1 | IKI varian CUSTOM ikut jadi sumber LKJIP atau ditunda? | Tunda; sumber IKI `STANDAR`/`DIREKTUR` dulu | |
| 2 | 1 | Kolom Uraian & Target Aksi ditawarkan di sumber IKI? | Ya, sebagai kolom opsional (tidak masuk pemetaan bawaan) | |
| 3 | 3/8 | IKI CUSTOM: tautan `renaksi_id` per baris dulu atau pembanding teks dulu? | Pembanding teks dulu (nol migrasi); tautan per baris nanti bila perlu | |
| 4 | 3/8 | Butir CUSTOM yang tidak bisa dipasangkan (ambigu): diam atau disebut? | Disebut sekali di dialog, bukan spanduk | |
| 5 | 6 | Setujui tiga keputusan agen di konsep templat LKJIP: nomor bertingkat otomatis, suntingan sel diingat (`timpaan`), tahun multi jendela 2/3 berurutan? | Setujui seperti tertulis; idealnya tidak ada pekerjaan baru (sudah selesai) | |
| 6 | 12 | Baris Renaksi **baru** yang belum ada di dokumen PK: ditawarkan ditambahkan atau hanya diberitahukan? | Ditawarkan untuk lampiran; anggaran hanya diberitahukan | |
| 7 | 12 | Dokumen PK DRAFT yang belum punya baris sama sekali: tampilkan semua baris Renaksi sebagai "baru" atau diam? | Diam sampai dokumen punya minimal satu baris | |
| 8 | 5/13 | Banding PK Murni ↔ Perubahan juga untuk dokumen PERUBAHAN yang masih DRAFT? | Ya, berguna sebelum finalisasi | |
| 9 | 5/13 | "Hilang dari Perubahan" perlu peringatan terpisah? | Cukup di daftar + angka di ringkasan | |
| 10 | 15/16 | Hapus baris Renaksi yang masih ditunjuk kartu IKI DRAFT: cukup diberitahukan atau minta konfirmasi tambahan? | Cukup diberitahukan sesudah terhapus (kartu IKI punya spanduk untuk melepas tautan) | |
| 11 | 17 | Halaman Keselarasan jadi menu tersendiri atau tab di dalam Renaksi? | Tab di dalam Renaksi (tidak menambah entri menu/hak akses) | |
| 12 | 17 | Angka perbedaan target tampil langsung di halaman Keselarasan atau cukup tautan ke spanduk modul? | Tampil di halaman | |
| 13 | 17 | "Dipakai IKI" menghitung dokumen DRAFT saja atau DRAFT + FINAL? | Keduanya, dipisah angkanya | |
| 14 | 18 | Bila dokumen masih berbeda dari sumber, finalisasi tetap boleh atau wajib sama dulu? | Tetap boleh dengan peringatan (berbeda bisa disengaja) | |
| 15 | 18 | IKI CUSTOM ikut gerbang Finalisasi sejak awal atau STANDAR/DIREKTUR dulu? | Ikut bila pembanding CUSTOM (butir 3) sudah dikerjakan | |
| 16 | 19 | Tautan `renaksi_id` di lampiran dokumen PK saja atau juga Master Sasaran? | Lampiran dokumen saja (satu baris `pk_sasaran` memuat 3 tingkat indikator) | |
| 17 | 19 | Saat Simpan mengirim `renaksi_id` yang sudah tidak ada: tolak 400 atau kosongkan? | Tolak 400 (pola IKI; `RENAKSI_TIDAK_DITEMUKAN`) | |
| 18 | 20 | Kartu baru di dokumen atasan: ditawarkan ditambahkan ke bawahan atau hanya diberitahukan? | Ditawarkan dengan centang, hanya untuk RHK atasan yang cocok grup bawahan | |
| 19 | 20 | Banding RHK atasan untuk IKI CUSTOM ikut tahap pertama atau menyusul? | Menyusul sesudah pembanding Renaksi CUSTOM | |
| 20 | 21 | Kolom identitas pegawai (Nama, NIP, Jabatan) ikut kolom bawaan sumber IKI Rekap? | Ya | |
| 21 | 21 | Status dokumen bawaan sumber IKI Rekap: FINAL saja (bisa diubah) atau semua status tanpa pilihan? | Setelan dengan bawaan FINAL | |
| 22 | 22 | E-Anggaran jadi tab di halaman Keselarasan atau halaman terpisah? | Tab di halaman Keselarasan | |
| 23 | 22 | Unduhan Excel mengikuti saringan yang sedang tampil? | Ya | |
| 24 | 23 | Lencana menu LKJIP menghitung dokumen basi atau blok basi? | Dokumen basi | |
| 25 | 23 | Cache hasil pemeriksaan 15 menit per pengguna per tahun boleh? | Ya | |
| 26 | 24 | Penerima notifikasi: semua pemegang akses modul terdampak atau peran tertentu? | Semua pemegang akses baca modul terdampak | |
| 27 | 24 | Notifikasi dikirim per kejadian atau ringkasan harian? | Ringkasan harian (satu per penerima per hari) | |

## Ide yang tidak punya pertanyaan (bisa langsung dieksekusi bila disetujui)

- **2** (tombol Salin ke LKJIP di PK & IKI) — pertanyaan sumber IKI ada di ide 1 (#1–2).
- **4** (halaman Data Modul Basi).
- **7** (salin Murni→Perubahan mempertahankan `renaksi_id`).
- **9** (impor Excel IKI membawa tautan Renaksi).
- **10** (laporan cakupan indikator Renaksi di IKI).
- **11** (capaian TW baca-saja di editor IKI).
- **14** (periksa target PK ↔ Renaksi per indikator — menyatu dengan 12; pertanyaannya #6–7).
- **5** (RKO Murni ↔ Perubahan) — sudah dikerjakan; tidak ada pekerjaan baru.

## Catatan

- Jawaban cukup ditulis singkat, mis. "1 tunda, 3 teks dulu, 10 konfirmasi saja, sisanya
  sesuai usulan". Bila ada yang dijawab "lain", konsep yang bersangkutan dikoreksi dulu
  sebelum eksekusi.
- Urutan eksekusi yang disarankan tetap: 18 → 19 (keputusan) → 20 → 21 → 22 → 23 → 24,
  sedangkan 1–17 mengikuti urutan di masing-masing konsep (7, 15, 16 → 12, 14 → sisanya).
