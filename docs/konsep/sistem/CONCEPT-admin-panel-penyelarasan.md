# Konsep — Penyelarasan Admin Panel dengan modul-modul yang tumbuh sesudahnya

> Status: **KONSEP untuk dibahas (2026-12-02).** Belum ada kode. Dasar pemeriksaan: commit `83a7288`.
> Diminta pemilik: "modul admin panel ini karena kita sudah melakukan puluhan commit kadang tertinggal …
> cek, upgrade dan menyesuaikan yang tertinggal … buat konsep dulu dan saran perbaikan."
>
> Berkas terkait yang TIDAK diulang di sini: `CONCEPT-defender-prima.md` (mengenali serangan, tab Insiden),
> `CONCEPT-pusat-akses-satu-pintu.md` (asal Pusat Akses, Pemeriksaan, Tinjauan), `CONCEPT-drive-terpusat.md`,
> `CONCEPT-drive-laporan-modul.md`, `CONCEPT-pemeliharaan-keluar.md`, `INTRANET-DELTA.md`.

## 0. Ringkasan

Bagian Admin Panel yang **dibangun di atas registry** (`lib/registry/apps-data.mjs`, `menu-apps.ts`) ikut tumbuh
sendiri dan selaras: Sakelar, pintu modul di Pusat Akses, matriks Peran (termasuk bagian Penawaran BBA yang lahir
1 Des), dan daftar modul Tinjauan. Itu bukti registry bekerja.

Yang tertinggal adalah bagian yang **diketik tangan** atau yang **tidak punya registry**:

1. **Kesehatan operasional tidak terlihat.** Delapan tugas terjadwal, versi aplikasi yang sedang jalan, migrasi wajib,
   dan LibreOffice tidak punya satu pun tanda di Admin Panel. Kejadian nyata pagi ini: `drive-laporan` balas 404
   karena aplikasi belum di-build ulang, dan itu hanya ketahuan dari `cron.log` di PowerShell.
2. **Jejak Audit** cuma menawarkan 11 dari 226 jenis peristiwa.
3. **Status Keamanan** menampilkan centang hijau yang ditulis tangan. Salah satunya keliru untuk server kantor:
   "HTTPS / HSTS" dicentang, padahal server berjalan di HTTP.
4. **Wewenang khusus per peran** tersebar di 10+ konstanta modul (ubah pagu BLUD, buka periode, hapus versi, batalkan
   FINAL, dst.) dan tidak terlihat di Pusat Akses. Akibatnya pertanyaan "apa yang bisa dilakukan orang ini" belum
   terjawab utuh.
5. **Tab Email** menampilkan sakelar dan log seolah berfungsi, padahal pengiriman email sudah dibuang. Log-nya juga
   **pasti kosong** karena satu ketidakcocokan skema (§3 E2).

## 1. Peta Admin Panel hari ini

15 tujuan dalam 4 grup (`app/(dashboard)/admin/admin-client.tsx`). Admin Panel khusus SUPER_ADMIN.

| Grup | Tab | Sumber datanya | Keadaan |
|---|---|---|---|
| Akun & Akses | Pusat Akses | registry modul + `menu-apps` | selaras; wewenang khusus belum terlihat (D1) |
| | Peran | `MENU_APPS` (BLUD, PK, BBA) | selaras |
| | Permintaan | `promotion_requests` | namanya rancu dengan "permintaan akses" (D4) |
| | Tinjauan | `MODUL_APPS` | perkecualian izin menu per orang tidak ikut ditinjau (D2) |
| Aplikasi | Sakelar | `LABEL_SAKELAR` dari registry | selaras; tidak menyebut bahwa tugas terjadwal tetap jalan (H1) |
| | Pemeliharaan | `app_config.pemeliharaan_jadwal` | selaras |
| Keamanan | Sesi Aktif | `user_sessions` | selaras |
| | Monitor | `audit_log` login 24 jam | sempit, dibahas di konsep Defender |
| | Status | daftar tangan `SEC_CHECKS` | **tertinggal** (C1) |
| | Jejak Audit | daftar tangan 11 jenis | **tertinggal** (B1) |
| Sistem | Pemeriksaan | 7 aturan akses | hanya akses; kesehatan operasional tidak ikut (A4) |
| | Drive & Backup | `drive_health`, `drive_arsip`, `drive_laporan`, `app_config` | lengkap untuk Drive umum; BBA (07) belum (A6) |
| | Broadcast | `notifications` | selaras |
| | Email | `app_config` + `email_log` | **tidak sesuai keadaan** (E1, E2) |
| | RIMA | `rima_unanswered` | selaras |

## 2. Yang sudah selaras dan TIDAK perlu disentuh

- **Sakelar, pintu modul, label modul**: turunan `MODUL_APPS`. Modul baru = satu entri, Admin ikut.
- **Matriks Peran**: `MENU_APPS` membaca `MENU_BBA`, jadi bagian `penawaran` (mig `migration-bba-izin-penawaran.sql`)
  muncul sendiri.
- **Drive & Backup**: folder induk, uji, kesehatan per tujuan, arsip per catatan, laporan modul, salinan kedua
  lampiran, dan backup basi semuanya sudah ada, dan semuanya hanya MEMBACA DB.
- **Pemeliharaan & keluar otomatis**, **Sesi Aktif**, **Broadcast**, **RIMA**.

Perbaikan di bawah tidak mengubah keempat hal itu.

## 3. Temuan dan saran

Ukuran kerja ditulis sebagai **K** (kecil, < ½ hari, nol migrasi), **S** (sedang), dan **B** (besar).

### A. Kesehatan operasional — yang paling berharga

**A1. Tugas terjadwal tidak punya denyut. (S)**
- **Bukti.** Delapan route di `app/api/cron/*`. Tiga di antaranya (`bba-drive`, `drive-arsip`, `drive-laporan`)
  sengaja hanya mencatat audit **bila ada yang dikerjakan**. Itu benar untuk jejak audit, tapi akibatnya cron yang
  diam karena sehat tidak bisa dibedakan dari cron yang mati. Tiga lagi mencatat dengan jenis peristiwa modulnya
  (`ACCESS_REVOKE`, `PROMOTION_*`), bukan sebagai "cron jalan".
- **Akibat.** Task Scheduler yang berhenti (laptop di-reset, sandi SYSTEM, tugas terhapus), build lama yang
  menjawab 404, atau `CRON_SECRET` berbeda hanya terlihat di `D:\APLIKASI\logs\cron.log`, yang tidak dibuka siapa pun.
  Pelajaran yang sama sudah ditulis di panduan §9.1 ("jangan percaya `LastRunTime` sendirian").
- **Saran.**
  - Helper `catatDenyut(endpoint, hasil)` dipanggil di SETIAP route cron, sesudah `verifyCronSecret` dan di
    `finally`. Gagal pun tercatat, beserta kalimat galatnya.
  - Simpan di `app_config`, satu kunci per cron (`cron_denyut:<endpoint>` = JSON `{terakhir, ok, galat, lama_ms}`).
    **Nol migrasi**, dan satu kunci per cron berarti `bba-drive` yang jalan tiap 2 menit tidak berebut baris
    dengan cron lain.
  - Satu daftar `JADWAL_CRON` (endpoint → interval menit → label) di berkas daun. `JADWAL_CRON_DRIVE_MENIT`
    yang sudah ada diturunkan dari situ. Panduan §9.2 dan panel membaca angka yang sama.
  - Panel **"Tugas terjadwal"** (baca DB saja) dengan aturan warna:
    - **hijau**: terlambat < 2× interval;
    - **kuning**: terlambat ≥ 2× interval;
    - **merah**: terlambat ≥ 6× interval, atau gagal terakhir, atau belum pernah jalan.
- **Yang tertangkap.** 404 karena build lama terbaca sebagai "belum pernah jalan sejak dipasang", karena route-nya
  tidak ada dan tidak pernah menstempel. Itu persis kejadian pagi ini.

**A2. Versi aplikasi yang sedang berjalan tidak terlihat. (K)**
- **Saran.**
  - Skrip `postbuild` baru menulis `.next/prima-versi.json` berisi `{commit, waktu_build}` dari
    `git rev-parse --short HEAD`. Tanpa git hasilnya "tidak diketahui", bukan galat. Sengaja `postbuild`, bukan
    `prebuild`: `next build` membersihkan isi `.next` (kecuali cache), jadi berkas yang ditulis sebelum build ikut hilang.
  - Tab Status menampilkan: "Berjalan: `83a7288` · dibangun 02 Des 07:35".
  - Sesudah `git pull`, beda antara commit terakhir di disk dan yang berjalan berarti **lupa build/restart**.
    Itu bisa ditandai kuning bila `.git/HEAD` terbaca server.
- **Jebakan.** Berkas versi tidak boleh di folder `public/`, karena commit internal tidak perlu terbuka untuk umum.
  Simpan di `.next/` dan baca lewat route admin.

**A3. Migrasi wajib yang belum dijalankan tidak terlihat dari aplikasi. (S)**
- **Bukti.** Pemeriksaan migrasi hanya lewat berkas `cek-migrasi-*.sql` di HeidiSQL. `cek-migrasi-2026-12-01.sql`
  bahkan belum memeriksa `drive_laporan` (rilis yang sama), jadi pagi ini dicek manual lewat `SHOW TABLES`.
- **Saran.**
  - Daftar `MIGRASI_WAJIB` = berkas migrasi → objek penanda (tabel/kolom/indeks), bentuk yang sama dengan berkas cek.
  - Diperiksa lewat `information_schema` dalam satu kueri, lalu jadi temuan Pemeriksaan **merah**:
    "migrasi X belum dijalankan — fitur Y akan galat".
  - Uji regresi memastikan tiap `migration-*.sql` yang ditandai WAJIB di CLAUDE.md punya entri.
  - Susulan kecil yang bisa langsung: tambahkan `drive_laporan` ke `cek-migrasi-2026-12-01.sql`.

**A4. Lencana Pemeriksaan hanya menghitung urusan akses. (K, sesudah A1–A3)**
- **Bukti.** `lib/admin/pemeriksaan.ts`: 7 temuan, semuanya akses (kuota, akun menganggur, grant mubazir, izin yatim,
  sakelar lama, sakelar tanpa penjaga, jumlah SA). Backup basi hanya tampil di dalam tab Drive & Backup.
- **Saran.** Temuan operasional masuk daftar yang SAMA (pola P10: melaporkan, tidak membereskan):
  - tugas terjadwal (A1);
  - migrasi (A3);
  - backup database basi (`backupBasi`, sudah ada);
  - tujuan Drive yang gagal terakhir;
  - laporan modul bergalat;
  - berkas BBA ditahan > 3 hari (A6);
  - LibreOffice tidak ada (A5).

  Lencana rel menyala tanpa tab dibuka, dengan mekanisme yang sudah ada.

**A5. LibreOffice tidak punya status, dan pengubah PDF ada dua. (K untuk status)**
- **Bukti.** PDF PK lewat `lib/services/docx-pdf.ts`, PDF LKJIP lewat `lib/lkjip/pdf.ts`. Keduanya punya
  `PdfTidakTersediaError` sendiri. Kalau LibreOffice hilang, orang baru tahu saat menekan Unduh PDF (503), dan
  arsip PDF FINAL LKJIP diam-diam tanpa PDF.
- **Saran.**
  - Status "PDF: tersedia (`C:\Program Files\LibreOffice\program`) / tidak" di tab Status + temuan Pemeriksaan
    (`lokasiLibreOffice()` sudah ada, cukup dibaca; tidak menjalankan konversi).
  - Menyatukan kedua pengubah = tugas terpisah, karena LKJIP butuh UNO (memperbarui Daftar Isi), sedangkan PK tidak.

**A6. Laporan BBA di Drive (folder 07) tidak punya kartu di Admin. (K)**
- **Bukti.** Berkas yang ditahan karena disunting di Drive, tinjauan yang menunggu, dan berkas KIB yang dijaga
  hanya tampil di spanduk `BbaNav`, yaitu bagi pemegang akses BBA. SUPER_ADMIN yang tidak membuka BBA tidak tahu
  ada berkas yang tertahan berhari-hari.
- **Saran.** Kartu baca-saja "Laporan Buku Besar Aset di Drive" (berkas, ditahan sejak, terakhir terkirim) dari
  fungsi status yang SAMA dengan yang dibaca `BbaNav`. Tindakannya tetap di BBA (izin bagian), dan Admin hanya
  menautkan ke sana.

### B. Jejak Audit

**B1. Saringan jenis tertinggal 215 jenis; tak ada saringan modul maupun tanggal. (K)**
- **Bukti.** `TabAuditTrail.tsx` mengetik 11 jenis tangan. `AuditEventType` (`lib/security/auditlog.ts`) punya 226
  jenis: BBA 44, BLUD 36, KINERJA 21, LKJIP 19, PK 16, PROMOTION 15, RA 14, IKI 10, DRIVE 5, dst. Route
  `/api/admin/audit-log` sudah menerima `from`/`to`, tapi layar tidak menyediakannya.
- **Saran.**
  - Ubah `AuditEventType` jadi turunan larik runtime (`JENIS_AUDIT = [...] as const`) supaya layar bisa membacanya
    tanpa mengetik ulang. `Record<AuditEventType, …>` di `retensi-audit.ts` tetap memaksa tiap jenis baru digolongkan.
  - Pemilih **modul** (awalan: BLUD, KINERJA, BBA, …) lalu **jenis** di dalamnya, ditambah **dari–sampai tanggal**
    dan saringan teks di `detail`.
  - Warna lencana dari golongan retensi (perubahan data/akses vs lainnya), bukan dari kata "FAILED" saja.
- **Pilihan.** Unduh hasil saringan ke Excel lewat `DokTabel` (format unduhan seragam) untuk auditor.

**B2. Detail panjang tampil polos dalam satu sel. (K)** Saran: dua baris pertama + "selengkapnya".

### C. Status Keamanan

**C1. Checklist ditulis tangan dan selalu hijau. (K)**
- **Bukti.** `SEC_CHECKS` di `TabSecurityStatus.tsx`: 10 baris `ok: true` mati.
  - "HTTPS / HSTS ✓ max-age=63072000", padahal server kantor berjalan HTTP (`COOKIE_SECURE=false`, panduan §11.1),
    dan `next.config.ts` sendiri mencatat HSTS lewat HTTP diabaikan peramban.
  - "Rate Limit Login 10 req/60s" ditulis tangan: kebetulan sama dengan `RATE_LIMIT_REQUESTS`, tapi tidak menyebut
    `LOGIN_IP_BURST` 100, dan di LAN semua orang berbagi satu ember IP (`TRUST_PROXY_HEADERS=false`).
  - Banner "AMAN" dihitung dari daftar yang tidak mungkin gagal.
- **Akibat.** Pelajaran INTRANET-DELTA: "checklist yang mengaku melindungi dengan fitur yang tidak ada lebih buruk
  daripada tidak ada".
- **Saran.** Tiap baris dihitung dari keadaan nyata:
  - konstanta (`MAX_LOGIN_ATTEMPTS`, `LOCK_DURATION_MINUTES`, `RATE_LIMIT_*`, cost bcrypt);
  - env (`COOKIE_SECURE`, `TRUST_PROXY_HEADERS`, Redis terhubung atau jatuh ke penahan per-proses);
  - protokol permintaan (HTTP → HSTS "tidak berlaku", **kuning**, dengan kalimat ke panduan §11.2).

  Baris yang tidak bisa dibuktikan dibuang, bukan dicentang.
- **C2. (K)** Warna banner rgba ditulis langsung → token `--ap-*`.

### D. Akses

**D1. Wewenang khusus per peran tidak terlihat di Pusat Akses. (S)**
- **Bukti.** Aturan "peran X boleh aksi Y" yang hidup di luar registry dan matriks menu:

  | Konstanta | Aksi | Peran |
  |---|---|---|
  | `PERAN_PENGUBAH_PAGU` (`lib/shared/pagu-blud.ts`) | ubah pagu BLUD Usulan per tahun | SA, ADMIN, PROGRAM |
  | `BLUD_BUKA_PERIODE_ROLES` | buka kembali periode BLUD | SA, ADMIN, KEUANGAN |
  | `BLUD_HAPUS_VERSI_ROLES`, `BLUD_IMPOR_DPA_ROLES`, `BLUD_CADANGAN_ROLES` | hapus versi / impor / cadangan JSON | SA, ADMIN |
  | `PERAN_PEMBATAL_FINAL` (`lib/constants.ts`) | batalkan penghapusan aset, hapus penerimaan final BBA | SA, ADMIN |
  | `MASTER_HAPUS_ROLES` (Kinerja) | hapus entri Master E-Anggaran | SA, ADMIN |
  | `PK_EDIT_ROLES`, `LANTAI_EDIT` | lantai edit Master Pejabat/Unit PK | SA, ADMIN |
  | finalize IKI `DELETE` | buka FINAL IKI | SA |
  | `PERAN_TEMBUS_SAKELAR` | masuk modul yang disakelar mati | SA |

  Matriks Peran hanya menunjukkan izin menu; Pusat Akses hanya pintu modul + izin menu. Orang KEUANGAN yang
  "ternyata bisa membuka periode" tidak bisa dijelaskan dari layar mana pun.
- **Saran.**
  - Registry baca-saja `WEWENANG_KHUSUS` (berkas daun) yang **mengimpor** konstanta asalnya, tidak menyalin angka
    peran. Isinya: modul, kalimat aksi, peran, dan apakah bisa ditembus per orang.
  - Ditampilkan di berkas orang di Pusat Akses ("Karena perannya KEUANGAN, orang ini juga boleh: …") dan di tab
    Peran per modul.
  - Uji regresi memindai `export const *_ROLES` / `PERAN_*` dan gagal bila ada yang belum terdaftar. Pola
    gate G: penjaga punya daftar yang ditagih ke kode, bukan diingat.
- **Bukan bagian saran ini.** Menjadikan wewenang itu bisa diatur per orang. Itu keputusan per aksi (§5).

**D2. Tinjauan Akses tidak meninjau perkecualian izin menu per orang. (K–S)**
- **Bukti.** `MODUL_TINJAUAN` = pintu modul saja. Sejak BBA Tahap A, **Pengadaan** diberikan per orang lewat Pusat
  Akses, dan 1 Des `migration-bba-izin-penawaran.sql` menyalin hak itu jadi **Ubah Penawaran**. Hak itu kini
  sepenting pintu modul, tapi tidak muncul di layar tinjauan maupun unduhannya.
- **Saran.**
  - Kolom "Perkecualian menu" (jumlah + rincian `modul · menu · izin`) di baris Tinjauan dan di Excel unduhannya.
  - Akses berjangka yang masih berlaku ikut disebut.

**D3. Hanya tiga modul yang punya izin per menu. (keputusan)** BLUD, PK, dan BBA punya izin per menu; E-Anggaran,
LKJIP, IKI, dan Renaksi semua-atau-tidak. Ini bukan kelalaian (AUTHZ-02), tapi perlu dikonfirmasi: E-Anggaran kini
punya Tutup Bulan, Reset, dan Master menjalar yang mengubah data lintas sumber. Kalau perlu dipisah, polanya =
satu `peran.ts` + satu entri `MENU_APPS`.

**D4. Nama tab "Permintaan" rancu. (K)** Isinya promosi peran, sedangkan lencana angka di Pusat Akses juga
"permintaan" (permintaan akses dari modul). Saran: ganti label jadi **"Promosi Peran"**. `id` tab tetap.

### E. Tab yang tidak sesuai keadaan

**E1. Tab Email menampilkan sakelar yang tidak berpengaruh. (K)** Sejak INTRANET-DELTA D1-susulan, jalur kirim
dibuang. Sakelar per peristiwa, alamat penerima, dan kuota harian di tab ini tidak berpengaruh pada apa pun.
Saran: spanduk di atas tab ("Pengiriman email tidak terpasang di edisi intranet. Pengaturan di bawah disimpan
tetapi tidak dipakai"). Pilihan lain: pindahkan tab ke bawah grup dengan lencana "tidak aktif". Jangan dihapus,
karena jalurnya bisa dihidupkan bila kantor punya relay SMTP.

**E2. Log Email pasti kosong — kode dan skema tidak cocok. (K + migrasi kecil)**
- **Bukti.** `lib/services/email.ts` menulis `status = 'SKIPPED_NO_PROVIDER'`, sedangkan
  `email_log.status` di `docs/schema-mysql.sql` adalah `ENUM('SENT','FAILED','SKIPPED_TOGGLE','SKIPPED_NO_CREDS')`.
  Di MySQL strict, INSERT itu galat dan ditelan `catch {}` di `logEmail`.
- **Akibat.** Tabel log di tab Email selalu "kosong", dan tidak ada jejak bahwa sistem pernah mencoba mengirim
  (promosi peran memanggil `sendEmail` 5 tempat).
- **Saran.** `migration-email-log-status.sql` menambah nilai ENUM + schema acuan.
- **Pelajaran.** `check-schema.mjs` membandingkan tipe kolom, tapi tidak membandingkan nilai ENUM yang DITULIS kode.
  Uji kecil: tiap anggota tipe `EmailStatus` ada di ENUM skema.

### F. Retensi & kebersihan data

**F1. `email_log` tidak pernah dipangkas. (K)** Kecil hari ini karena E2 membuatnya kosong, tapi sesudah E2
diperbaiki ia tumbuh. Saran: masuk `purge-retention`, 12 bulan.

**F2. Ukuran tabel tidak terlihat. (K, pilihan)** Kartu info baca-saja: 10 tabel terbesar dari `information_schema`
(`audit_log`, riwayat simpan BLUD/E-Anggaran, `bba_aset_riwayat`, `drive_arsip`, …). Gunanya mengetahui sebelum
disk laptop server penuh, bukan memangkas apa pun.

### G. Kerangka layar

**G1. Header Admin punya menu pengguna sendiri. (K)** Ia tidak memakai `components/ui/UserBadge.tsx` (CLAUDE.md:
"reuse, jangan re-implement"). Sejak revamp BBA, "Menu aplikasi" ada di `UserBadge` dan bertanya dulu lewat
`bolehTinggalkanHalaman`. Admin melakukan hal yang sama dengan kodenya sendiri, dan tidak menautkan **Profil**
(ganti sandi). Saran: pakai `UserBadge`, perilakunya identik.

**G2. Grup rel "Sistem" campur aduk. (K)** Usulan susunan:

| Grup | Isi |
|---|---|
| Akun & Akses | Pusat Akses, Peran, Promosi Peran, Tinjauan |
| Aplikasi | Sakelar, Pemeliharaan |
| **Kesehatan Sistem** | Pemeriksaan, **Tugas terjadwal (baru, A1)**, Drive & Backup, Status (versi, PDF, keamanan nyata) |
| Keamanan | Sesi Aktif, Monitor, Jejak Audit (+ Insiden bila Defender dikerjakan) |
| Komunikasi | Broadcast, Email, RIMA |

### H. Sakelar & tugas terjadwal

**H1. Cron sengaja tidak tunduk pada Sakelar dan Pemeliharaan, tapi layar tidak menyebutnya. (K)**
Mencadangkan dan menyalin ke Drive tetap diinginkan saat modul dimatikan (CLAUDE.md, cadangan BLUD). Tapi admin
yang mematikan BLUD untuk perbaikan data wajar mengira salinan Drive BLUD ikut berhenti. Saran: satu kalimat di
Sakelar & Pemeliharaan: "Tugas terjadwal (Drive, cadangan) tetap berjalan; matikan per modul di Drive & Backup".
Sakelar "jeda semua tugas terjadwal" = keputusan (§5).

## 4. Tahapan yang disarankan

| Tahap | Isi | Migrasi | Kenapa urutan ini |
|---|---|---|---|
| **1** | C1 status nyata, B1 saringan audit, E1 spanduk Email, E2 ENUM email_log, D4 nama tab, A3-susulan `cek-migrasi` + `drive_laporan`, C2, G1 | `migration-email-log-status.sql` (kecil) | kecil semua; membuang kalimat yang keliru lebih dulu |
| **2** | A1 denyut + tab Tugas terjadwal, A2 versi berjalan, A3 migrasi wajib, A4 temuan operasional di Pemeriksaan, A5 status PDF, G2 grup rel | nol (denyut di `app_config`) | yang pagi ini terbukti dibutuhkan |
| **3** | D1 wewenang khusus, D2 perkecualian menu di Tinjauan | nol | butuh registry baru + uji pemindai |
| **4** | A6 kartu BBA, F1 retensi email, F2 ukuran tabel, H1 | nol | pelengkap |
| terpisah | Defender (Insiden, pola serangan), satukan dua pengubah PDF | menurut konsepnya | sudah punya konsep sendiri |

Tiap tahap: uji regresi + uji mutasi seperti biasa, push main, dan langkah server (migrasi/cron) disebut di laporan.

## 5. Keputusan yang perlu dari pemilik

1. **D3**: E-Anggaran (dan/atau LKJIP, IKI, Renaksi) perlu izin per menu seperti BLUD/PK/BBA, atau tetap
   semua-atau-tidak?
2. **D1**: cukup ditampilkan (baca saja), atau ada wewenang yang mau bisa diberikan per orang? Contohnya buka
   periode BLUD untuk satu staf KEUANGAN tertentu saja.
3. **E1**: tab Email cukup diberi spanduk, atau disembunyikan sampai ada relay SMTP?
4. **H1**: perlu tombol "jeda semua tugas terjadwal" di Pemeliharaan (misalnya saat menjalankan migrasi), atau cukup
   per modul?
5. **A1 ambang**: kuning di 2× interval dan merah di 6× cocok? Untuk laptop yang dimatikan malam hari, cron siang
   akan merah tiap pagi sampai jalan pertama. Usulnya: hanya dinilai pada jam kerja 07.00–17.00 WIB.
6. **B1**: perlu unduh Excel jejak audit hasil saringan (untuk auditor), atau cukup dilihat di layar?

## 6. Risiko & jebakan

- **Admin Panel tidak boleh memanggil layanan luar saat dibuka.** Status Drive, PDF, dan versi hanya membaca DB/berkas
  lokal (pola `bacaStatusDrive`). Satu panggilan Google yang lambat membuat seluruh tab menggantung.
- **Denyut wajib ditulis di `finally`** dan tanpa menahan kunci modul. Menulis `app_config` di dalam transaksi
  pengirim Drive = kembali ke kebuntuan yang pernah terjadi (folder 08 dibuat di dalam transaksi pengirim).
- **Berkas yang dibaca komponen `'use client'` harus berkas daun.** `JADWAL_CRON`, `JENIS_AUDIT`, dan
  `WEWENANG_KHUSUS` tidak boleh mengimpor apa pun yang menyeret mysql2 (preseden: satu konstanta pernah merobohkan
  rute dashboard).
- **Jangan menyalin daftar peran ke registry baru.** `WEWENANG_KHUSUS` mengimpor konstanta asalnya, karena salinan
  pasti berbeda begitu salah satu disunting (L69/L78).
- **Pemeriksaan melaporkan, tidak membereskan** (P10). Temuan operasional menunjuk tindakan, tidak menjalankannya.
