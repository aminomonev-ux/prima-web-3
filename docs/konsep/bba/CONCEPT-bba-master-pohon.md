# Master BBA: pohon Barang, sub kelompok KIB, Impor & Kosongkan

Dikerjakan 9 Des 2026 atas permintaan pemilik (8–9 Des). Migrasi: `migration-bba-sub-kelompok.sql` — **wajib dijalankan sebelum kodenya dipasang**.

## 1. Masalah

Master dipakai Penawaran dan Rencana, dan mengisinya membingungkan:

- **Dua daftar kembar.** Tab Kategori berisi ratusan "jenis kategori" (sebenarnya rekening belanja: "Belanja Modal Alat Kedokteran Umum"). Tab Barang, sesudah isi massal 1 Des, berisi nama yang sama tanpa kata "Belanja Modal". Barang yang sebenarnya (CT Scan, laptop) tidak punya tempat yang jelas.
- **Tiga istilah berlapis** — Kategori, Jenis Kategori, Kelompok KIB — dan form barang punya tiga isian untuk itu.
- **Alkes & Aldok berdiri sejajar** dengan Peralatan dan Mesin, padahal KIB resmi hanya A–F dan alat kedokteran bagian KIB B.
- **Tebakan kelompok mendahulukan kata.** Rekening gedung yang namanya memuat "rumah sakit" ditebak Alkes, lalu barangnya masuk golongan B saat ditempatkan.
- Master hampir tidak tersambung ke Buku Aset: tidak ada cara menyaring "mana alkes, mana kendaraan".

## 2. Istilah sesudahnya

| Dulu | Sekarang | Contoh |
|---|---|---|
| Kategori | Jenis belanja | Modal · Barang dan Jasa · Pegawai |
| Jenis Kategori | Rekening belanja | 5.2.02.07.01 Belanja Modal Alat Kedokteran Umum |
| Kelompok KIB | Golongan KIB + **sub kelompok** | B · Peralatan dan Mesin › Alkes & Aldok |
| Barang | Barang | CT Scan |

Nama tabel dan kolom tidak berubah (`bba_kategori_induk`, `bba_kategori_aset`, `kelompok_kib`); yang berganti hanya kata di layar.

## 3. Golongan KIB dan sub kelompok

`bba_kelompok_kib` jadi dua tingkat: `induk_id` (terisi = sub), `golongan` (A–F, hanya tingkat atas), `ruas`.

- **Yang tersimpan tetap satu teks.** Rekening, barang, rencana, dan surat penawaran menyimpan `kelompok_kib` = nama yang paling rinci (sub bila ada). Golongan dan sub-nya diturunkan dari Master lewat `lib/bba/kelompok.ts` (`jalurKelompok`, `labelKelompok`). Tidak ada kolom baru di empat tabel itu, jadi unduhan dan salinan Drive tidak berubah bentuk.
- **Sub tidak diketik per barang.** Kode rekening belanja modal sudah memuatnya: `5.2.<kelompok>.<rincian>`. `ruas` sebuah kelompok menyatakan ruas mana yang jatuh kepadanya — `2` = seluruh kelompok 2, `2.07` = rincian 07 di kelompok 2; aturan `kelompok.rincian` menang atas aturan `kelompok`. Master Akun BLUD menulis kode dalam empat bentuk (`5.2.02.07…`, `5.2.02.99.99.07…`, `5.2.02.99.99.9999.07…`, `5.2.0.2.9.9.07…`); `ruasKodeModal` membaca keempatnya. Bentuk ber-`9999` sempat terlewat dan dibetulkan sesudah commit pertama (uji A1b).
- **Bawaan** (cermin `SUSUNAN_KELOMPOK_KIB`): A Tanah (1), B Peralatan dan Mesin (2), C Gedung dan Bangunan (3), D Jalan/Irigasi/Jaringan (4), E Aset Tetap Lainnya (5), F KDP, Aset Tak Berwujud (6 dan 5.08, bukan KIB). Sub di bawah B: Alat Besar 2.01, Kendaraan 2.02, Alat Bengkel & Ukur 2.03, Alat Kantor & Rumah Tangga 2.05, Studio & Komunikasi 2.06, Alkes & Aldok 2.07, Komputer 2.10.
- **Aset Tetap Lainnya jadi bawaan** (KIB E resmi; dulu buatan sendiri yang bisa terhapus). Alkes & Aldok dipindah jadi sub Peralatan dan Mesin.
- **Tebakan: kode dulu.** `tebakKelompok`: kode menentukan golongan; sub dari ruas; kata kunci alkes hanya memilih sub di dalam Peralatan dan Mesin, atau bila kodenya bukan kode belanja modal. Server memakai Kelompok KIB dari Master (`daftarKelompokKib`), jadi aturan ruas yang disunting langsung berlaku.
- **Ganti nama menjalar.** `ubahKelompokKib` memasang nama baru di rekening, barang, rencana, dan surat penawaran dalam satu transaksi; angka kunci dan `updated_at` rencana tidak disentuh (label saja). Golongan resmi tidak bisa dijadikan sub; kelompok yang masih punya sub tidak bisa dihapus.
- **Golongan awal saat ditempatkan** dihitung server dari induk kelompoknya (`golongan_saran` di antrean Buku Aset) — sub buatan sendiri tidak dikenal kata kunci lama.

## 4. Layar Master

Tab: **Barang** (bawaan) · **Rekening** · Ruangan · Pengaturan.

- **Barang** — yang diisi sehari-hari. Form: nama, satuan, dan SATU isian rekening. Jenis belanja, golongan KIB, dan sub kelompok tampil sendiri mengikuti rekeningnya. Rekening yang belum ada di Master bisa diambil dari Master Akun / Kode Besar BLUD di tempat itu juga (langsung masuk Master).
- Daftarnya **pohon**: Jenis belanja › Golongan › Sub › Rekening › Barang (`susunPohon`, tidak ada yang disimpan untuk pohon ini). Begitu Master lebih dari 30 barang, yang belum dipakai dilipat; mencari selalu menjangkau semuanya.
- **Rekening** — daftar rujukan: rekening per jenis belanja, dan penyunting Golongan KIB & sub kelompok (tambah sub, ganti nama, ruas, induk).
- **Form Rencana & Penawaran**: label mengikuti istilah baru; kelompok ditulis lengkap ("B · PERALATAN DAN MESIN › ALKES & ALDOK"). Di form surat penawaran, rekening surat yang masih kosong mengikuti barang pertama yang dipilih (isian tangan tidak ditimpa) dan keterangan rekening tampil di tiap barang.

## 5. Unduh dan Impor Master

Satu bentuk berkas untuk keduanya: kolom **Jenis Belanja · Kode Rekening · Nama Rekening · Kelompok KIB · Barang · Satuan**, satu baris satu barang; baris tanpa Barang = rekening saja; Kelompok KIB kosong = ditebak dari kode.

- Impor **hanya menambah**. Rekening dikenali lewat jenis belanja + kode (atau + nama bila tanpa kode), barang lewat namanya; yang sudah ada dilewati apa adanya. Satu baris bermasalah = tidak ada yang ditulis.
- Pratinjau dulu (tidak menulis), lalu Simpan mengunggah berkas yang sama dan server membacanya ulang. Antre di kunci `bba_master`.
- Kolom dikenali dari judulnya (`bacaMasterGrid`); kop dan baris hiasan dilewati.

## 6. Kosongkan Master

Tombol di Master, khusus Admin dan Super Admin (`bolehBatalkanFinal`, route dan data layer).

- Pilihan: barang, rekening, atau keduanya. Jenis belanja dan golongan KIB tidak ikut. Master Akun dan Kode Besar BLUD tidak tersentuh.
- **Barang yang dipakai rencana atau register Buku Aset ditahan** dan disebut. Rencana yang sudah didanai wajib punya barang, jadi melepasnya merusak statusnya.
- **Barang yang hanya dipakai surat penawaran** dilepas dari suratnya lalu dihapus; nama barang di surat tetap, statusnya jadi "belum ditautkan" (keputusan pemilik: ditautkan ulang dengan tangan).
- **Rekening** dihapus; pemakainya tetap menyimpan nama dan kodenya sebagai teks, yang dilepas hanya id-nya.
- Penjaga: bukti Unduh Master dari isi yang sekarang (sidik isi Master per orang, pola §24.2 Buku Aset) · alasan ≥ 10 huruf · jumlah yang akan dihapus diketik.
- Audit `BBA_MASTER_KOSONGKAN`; impor `BBA_MASTER_IMPOR`.

## 7. Belum dikerjakan

- **Saringan sub kelompok di Buku Aset** (tahap berikutnya). Bahannya sudah ada: `ruasKodeAset` membaca kode barang provinsi (`1.3.<kelompok>.<rincian>`), yang bersusun sama dengan kode belanja modal. Belum dicocokkan dengan berkas KIB kantor.
- Berkas data Master untuk diimpor disiapkan terpisah atas permintaan pemilik.

## 8. Uji

`npx tsx --env-file=.env.local scripts/test-bba-master-pohon.mts` (41; bagian D MySQL kotak pasir 2058, data `UJIM`), 44 uji mutasi: 40 tertangkap, 4 ditutup sesudahnya. Kosongkan Master diuji di transaksi yang dibatalkan (`kosongkanMasterDi`) supaya Master di basis data uji tidak ikut terhapus. `test-bba-kategori` disesuaikan dengan aturan tebakan baru.
