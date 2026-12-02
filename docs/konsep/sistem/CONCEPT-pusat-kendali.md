# Konsep — Pusat Kendali: Admin Panel yang selaras, sehat, dan berjaga

> Status: **KONSEP GABUNGAN untuk dibahas (2026-12-02). Belum ada kode, belum ada tabel.** Dasar pemeriksaan: commit
> `ec10385`, disesuaikan dengan `ed90cee` (11 commit sesudahnya: jam Monitor, Uji berbagi Drive, laporan modul
> E-Anggaran/Renaksi/Usulan, tautan "Buka di Drive", `cek-migrasi` + `drive_laporan`).
>
> Menggabungkan dua dokumen, atas permintaan pemilik ("bisa gabungkan?"):
> - **Penyelarasan Admin Panel** (2026-12-02): bagian Admin yang tertinggal dari modul-modul yang tumbuh sesudahnya.
> - **Penjaga Keamanan PRIMA / Defender**, revisi 2 (2026-11-24): mengenali pola serangan dari jejak audit lalu
>   menanggapinya.
>
> Kedua berkas lama dihapus. Riwayatnya tetap ada di git (`CONCEPT-defender-prima.md`,
> `CONCEPT-admin-panel-penyelarasan.md`).
>
> Dokumen terkait yang TIDAK diulang di sini: `CONCEPT-pusat-akses-satu-pintu.md` (asal Pusat Akses, Pemeriksaan,
> Tinjauan), `CONCEPT-pemeliharaan-keluar.md`, `CONCEPT-drive-terpusat.md`, `CONCEPT-drive-laporan-modul.md`,
> `CONCEPT-akses-luar-kantor.md`, `INTRANET-DELTA.md`.
>
> Skema di §8 masih usulan. Kalau disetujui, ia masuk `docs/schema-mysql.sql` + `docs/migrations/` saat tahapnya
> dikerjakan, bukan sebelumnya.

## 0. Kenapa digabung

Kedua konsep ternyata membangun hal yang sama dari dua arah. Kalau dikerjakan terpisah, hasilnya dua salinan:

| Kebutuhan | Penyelarasan Admin | Defender | Digabung jadi |
|---|---|---|---|
| Daftar jenis peristiwa audit yang bisa dibaca layar & mesin | saringan Jejak Audit (J1) | golongan pantau `Record<AuditEventType,…>` | **satu** berkas `jenis-audit` (§5.1) |
| Kabar ke SUPER_ADMIN tanpa membuka tab | lencana Pemeriksaan operasional | lencana + lonceng insiden | **satu** jalur kabar (§5.3) |
| Tempat "sesuatu perlu dilihat" | Pemeriksaan (keadaan) | tab Insiden (kejadian) | dua tab, satu pola tampilan, satu grup rel |
| Pemeliharaan | "jeda tugas terjadwal" (P1) | "bekukan penyimpanan" (fase 2) | **satu** tab dengan tiga tindakan (§7) |
| Pekerja latar | denyut cron (K1) | pemantau yang menumpang permintaan | pemantau jadi **cron** yang ikut berdenyut (§6.1) |
| Status keamanan yang jujur | checklist dihitung dari setelan nyata (S1) | prinsip "jangan mengaku melindungi yang tidak bisa" | satu tab Status |

Prinsip bersama yang dipakai di seluruh dokumen:

1. **Melaporkan, tidak membereskan.** Mesin mengusulkan, manusia memutuskan. Tidak ada pembekuan, pemutusan, atau
   pencabutan akses otomatis.
2. **Admin Panel hanya membaca DB/berkas lokal saat dibuka.** Tidak memanggil Google, tidak menjalankan LibreOffice.
3. **Turunkan dari satu daftar, jangan ketik ulang.** Bagian yang tertinggal hari ini adalah persis bagian yang
   diketik tangan.
4. **Jujur.** Centang hijau hanya untuk yang terbukti. Pesan ke pegawai menyebut sebab sebenarnya.
5. **Pemantau tidak boleh menjatuhkan aplikasi.** Pemantau yang galat cukup diam, sedangkan pagar akses tetap
   gagal-tertutup.
6. **Tidak ada tulisan ke DB per permintaan.** Yang ditulis hanya denyut per cron, satu baris per dugaan, dan titik
   baca terakhir.

## 1. Keadaan hari ini

### 1.1 Peta Admin Panel

15 tujuan dalam 4 grup (`app/(dashboard)/admin/admin-client.tsx`), khusus SUPER_ADMIN.

| Grup | Tab | Sumber datanya | Keadaan |
|---|---|---|---|
| Akun & Akses | Pusat Akses | registry modul + `menu-apps` | selaras; wewenang khusus belum terlihat (W1) |
| | Peran | `MENU_APPS` (BLUD, PK, BBA) | selaras |
| | Permintaan | `promotion_requests` | nama rancu (W4) |
| | Tinjauan | `MODUL_APPS` | izin menu per orang tidak ditinjau (W2) |
| Aplikasi | Sakelar | `LABEL_SAKELAR` dari registry | selaras; tidak menyebut cron tetap jalan (P1) |
| | Pemeliharaan | `app_config.pemeliharaan_jadwal` | selaras; tempat pembekuan nanti (§7) |
| Keamanan | Sesi Aktif | `user_sessions` | selaras |
| | Monitor | `audit_log` login 24 jam | jamnya sudah benar sejak `97516b8` (dulu maju 7 jam); sempit, digantikan tab Insiden (§6) |
| | Status | daftar tangan `SEC_CHECKS` | **keliru** (S1) |
| | Jejak Audit | daftar tangan 11 jenis | **tertinggal** (J1) |
| Sistem | Pemeriksaan | 7 aturan akses | operasional tidak ikut (K4) |
| | Drive & Backup | `drive_health`, `drive_arsip`, `drive_laporan`, `app_config` | lengkap; Uji kini memeriksa folder yang dibagikan "siapa saja yang memiliki link" (`e214a30`); hasilnya baru terlihat di tab ini saja (S3); BBA folder 07 belum (K6) |
| | Broadcast, RIMA | `notifications`, `rima_unanswered` | selaras |
| | Email | `app_config` + `email_log` | **tidak sesuai keadaan** (E1, E2) |

### 1.2 Yang sudah selaras dan tidak disentuh

Bagian yang membaca `lib/registry/apps-data.mjs` / `menu-apps.ts` ikut tumbuh sendiri:
- Sakelar dan pintu modul di Pusat Akses;
- matriks Peran (bagian Penawaran BBA 1 Des muncul tanpa menyentuh Admin);
- modul Tinjauan.

Pemeliharaan & keluar otomatis, Sesi Aktif, Broadcast, RIMA, dan Drive & Backup untuk Drive umum juga selaras.

### 1.3 Bahan keamanan yang sudah ada dan dipakai ulang

| Kemampuan | Berkas | Dipakai untuk |
|---|---|---|
| Jejak audit bertipe + retensi per jenis | `lib/security/auditlog.ts`, `retensi-audit.ts` | sumber pemantau (§6), saringan (J1) |
| Sakelar 3 keadaan + sakelar seluruh aplikasi | `lib/security/guard.ts`, `lib/registry/apps.ts` | membekukan penyimpanan (§7), nol kode beku baru |
| Keterangan beku di layar | `lib/security/beku.ts`, `beku-lingkup.ts` | kalimat yang dibaca pegawai saat dibekukan |
| Pemeliharaan & keluar otomatis, tanya tiap 30 detik | `jadwal-keluar.ts`, `PenjagaPemeliharaan`, `/api/auth/pemeliharaan` | jalur lencana (§5.3), tindakan §7 |
| Lonceng per orang | `lib/services/notifications.ts` | kabar saat Admin tidak dibuka |
| Pemeriksaan Mandiri | `lib/admin/pemeriksaan.ts` | pola tampilan temuan (§4, §6) |
| Tinjauan Akses, Putus sesi | `TabTinjauan`, `TabSessions` | tindak lanjut insiden |
| Setel sandi SA dari server | `scripts/setel-sandi-superadmin.mjs` | akun SA dibajak (§7.3) |
| Rem laju + kunci akun | `ratelimit.ts`, `users.locked_until` | tidak diganti |

### 1.4 Keadaan server yang membatasi rancangan

1. **IP pengguna tidak terlihat.** Selama Nginx belum di depan, `TRUST_PROXY_HEADERS=false` dan semua orang terbaca
   `'unknown'`. Karena itu semua aturan dihitung **per akun**.
2. **Satu proses PM2 di satu laptop Windows yang dimatikan malam hari.** `fail2ban` tidak ada, dan Task Scheduler
   melewatkan jadwal saat mati (panduan §9.1).
3. **Repo publik.** Angka ambang pemantau tidak ditulis di dokumen; disimpan di `app_config` dan diatur dari panel.
4. **SUPER_ADMIN menembus sakelar** (`PERAN_TEMBUS_SAKELAR`), jadi pembekuan tidak menghentikan akun SA yang dibajak
   (§7.3).
5. **Server berjalan HTTP di LAN** (`COOKIE_SECURE=false`, panduan §11.1).

## 2. Temuan

Ukuran kerja: **K** kecil (< ½ hari, nol migrasi), **S** sedang, **B** besar. Kode temuan: K = kesehatan,
J = jejak audit, S = status keamanan, W = wewenang, E = email, R = retensi, U = tampilan, P = pemeliharaan.

### 2.1 Kesehatan operasional

**K1. Tugas terjadwal tidak punya denyut. (S)**
- **Bukti.** 8 route di `app/api/cron/*`.
  - `bba-drive`, `drive-arsip`, dan `drive-laporan` mencatat audit **hanya bila ada yang dikerjakan**. Benar untuk
    jejak audit, tapi akibatnya cron yang diam karena sehat sama dengan cron yang mati.
  - Pagi 2 Des: `drive-laporan` balas 404 (build lama). Itu hanya ketahuan dari `cron.log` di PowerShell.
  - Sejak `4c2333f`–`7bb4dc2` tugas `drive-laporan` melayani **enam** modul (BLUD, E-Anggaran, Rencana Aksi, PK, IKI,
    Usulan). Satu tugas mati kini berarti salinan Drive keenamnya berhenti bersamaan, dan tautan "Buka di Drive" di
    layar modul tetap menunjuk berkas lama tanpa tanda basi.
- **Saran.** `catatDenyut(endpoint, hasil)` di SETIAP route cron, sesudah `verifyCronSecret`, di `finally` (gagal pun
  tercatat), ke `app_config` `cron_denyut:<endpoint>` (satu kunci per cron, nol migrasi). Satu daftar `JADWAL_CRON`
  (endpoint → menit → label) di berkas daun; `JADWAL_CRON_DRIVE_MENIT` diturunkan dari situ. Tab baru **Tugas
  terjadwal** (§4).
- **Yang tertangkap.** Build lama tampil "belum pernah jalan sejak dipasang".

**K2. Versi aplikasi yang berjalan tidak terlihat. (K)** Skrip `postbuild` menulis `.next/prima-versi.json`
`{commit, waktu_build}`. Sengaja bukan `prebuild`, karena `next build` membersihkan isi `.next`. Tab Status
menampilkan "Berjalan: `ec10385` · dibangun 02 Des 07:35". Bila `.git/HEAD` terbaca dan berbeda, kuning: "kode
sudah ditarik tapi belum di-build/restart". Berkas ini tidak diletakkan di `public/`.

**K3. Migrasi wajib yang belum jalan tidak terlihat. (S)**
- Daftar `MIGRASI_WAJIB` (berkas → objek penanda) diperiksa sekali lewat `information_schema`, hasilnya jadi
  temuan merah.
- Uji memastikan tiap migrasi yang ditandai WAJIB di CLAUDE.md punya entri.
- ~~Susulan langsung: `cek-migrasi-2026-12-01.sql` belum memeriksa `drive_laporan`.~~ Sudah (butir 7 berkas itu).
  Justru itu contoh masalahnya: daftar cek ditulis tangan per rilis dan tertinggal sehari. `MIGRASI_WAJIB` menggantikan
  kebiasaan itu, bukan menambah salinan ketiga.

**K4. Lencana Pemeriksaan hanya urusan akses. (K, sesudah K1–K3)** Temuan operasional masuk daftar yang sama:
- cron (K1) dan migrasi (K3);
- backup DB basi (`backupBasi`, sudah ada);
- tujuan Drive gagal terakhir dan laporan modul bergalat;
- folder Drive dibagikan "siapa saja yang memiliki link" atau Uji Drive belum pernah/lebih dari 30 hari (S3);
- BBA ditahan > 3 hari (K6);
- LibreOffice (K5).

**K5. LibreOffice tak punya status; pengubah PDF ada dua. (K untuk status)** `lib/services/docx-pdf.ts` (PK) dan
`lib/lkjip/pdf.ts` (LKJIP, UNO). Status cukup membaca `lokasiLibreOffice()`, tanpa menjalankan konversi.
Menyatukan keduanya adalah tugas terpisah.

**K6. Laporan BBA di Drive (folder 07) tak punya kartu Admin. (K)** Berkas ditahan atau tinjauan menunggu hanya
tampil di `BbaNav`, yaitu bagi pemegang akses BBA. Usul: kartu baca-saja dari fungsi status yang SAMA;
tindakannya tetap di BBA.

### 2.2 Jejak audit

**J1. Saringan 11 dari 226 jenis; tanpa saringan modul/tanggal. (K)**
- **Bukti.** `TabAuditTrail.tsx` mengetik 11 jenis. `AuditEventType` punya 226: BBA 44, BLUD 36, KINERJA 21,
  LKJIP 19, PK 16, PROMOTION 15, RA 14, IKI 10, DRIVE 5, …
- **Saran.** Daftar runtime dari §5.1; pemilih modul → jenis; dari–sampai tanggal (route sudah menerima
  `from`/`to`); cari teks di `detail`; warna lencana dari golongan.
- **Pilihan.** Unduh Excel lewat `DokTabel`.

**J2. Detail panjang polos satu sel. (K)** Dua baris + "selengkapnya".

**J3. Jejak audit bisa hilang diam-diam karena kolom terlalu sempit. (K + migrasi kecil)**
- **Bukti.** `audit_log.event_type` = `VARCHAR(30)`, sedangkan `PROMOTION_BOOTSTRAP_SUPER_ADMIN` = 31 huruf, dipakai
  di `app/api/auth/promotion/submit/route.ts`. MySQL strict menolak INSERT-nya, lalu `writeAuditLog` menelan
  galatnya (memang aturannya).
- **Akibat.** Pembuatan Super Admin lewat jalur bootstrap **tidak pernah tercatat**, dan itu peristiwa keamanan
  paling penting yang bisa terjadi. `KINERJA_MASTER_SELARAS_RENAKSI` tepat 30, satu huruf dari batas.
- **Saran.** `migration-audit-event-lebar.sql`: `MODIFY event_type VARCHAR(64) NOT NULL` + schema acuan. Ditambah
  uji: setiap anggota `JENIS_AUDIT` ≤ lebar kolom di `schema-mysql.sql`, supaya jenis baru yang kepanjangan gagal
  di CI, bukan diam di server.

### 2.3 Status keamanan

**S1. Checklist ditulis tangan, selalu hijau, dan sebagian keliru. (K)**
- **Bukti.** `SEC_CHECKS`: 10 baris `ok: true`.
  - "HTTPS / HSTS ✓", padahal server HTTP, dan `next.config.ts` sendiri mencatat HSTS lewat HTTP diabaikan peramban.
  - "Rate Limit 10 req/60s" ditulis tangan, tidak menyebut `LOGIN_IP_BURST` 100, dan di LAN semua orang berbagi
    satu ember IP.
  - Banner "AMAN" dihitung dari daftar yang mustahil gagal.
- **Saran.** Tiap baris dihitung dari:
  - konstanta (`MAX_LOGIN_ATTEMPTS`, `LOCK_DURATION_MINUTES`, `RATE_LIMIT_*`, cost bcrypt);
  - env (`COOKIE_SECURE`, `TRUST_PROXY_HEADERS`, Redis tersambung atau jatuh ke penahan per proses);
  - protokol permintaan (HTTP → HSTS "tidak berlaku", kuning, menunjuk panduan §11.2).

  Yang tak bisa dibuktikan dibuang. Tab Status juga memuat versi (K2), PDF (K5), dan ringkasan insiden terbuka.

**S2. Warna rgba ditulis langsung di banner. (K)** Diganti token `--ap-*`.

**S3. Kebocoran lewat Drive hanya terlihat sesaat sesudah Uji ditekan. (K, baru 2 Des)**
- **Keadaan.** `periksaBerbagi` (`lib/services/drive-uji.ts`) memeriksa folder induk, folder tujuan, dan folder
  bersusun "08 Laporan Modul". Hasilnya ikut tersimpan di `app_config` `drive_uji_terakhir` (`berbagi`), tapi hanya
  dibaca kartu Drive & Backup.
- **Kenapa penting sekarang.** Folder Usulan di Drive berisi usulan **semua** sub-bidang, padahal di PRIMA non-admin
  hanya melihat sub-bidangnya sendiri. Berkas Drive tidak tunduk pada hak akses PRIMA, jadi satu folder publik = semua
  isinya terbuka.
- **Saran.** Tanpa memanggil Google (prinsip 2), tab Status dan Pemeriksaan membaca `drive_uji_terakhir`:
  - `publik.length > 0` → **merah**, menyebut foldernya;
  - `takTerbaca > 0` → kuning "periksa manual" (biasanya folder induk buatan pemilik; scope `drive.file` tidak bisa
    membaca izinnya — diamnya bukan berarti aman);
  - Uji belum pernah atau lebih dari 30 hari → kuning, karena berbagi bisa diubah di Drive kapan saja.

### 2.4 Wewenang & akses

**W1. Wewenang khusus per peran tidak terlihat di Pusat Akses. (S)**

| Konstanta | Aksi | Peran |
|---|---|---|
| `PERAN_PENGUBAH_PAGU` (`lib/shared/pagu-blud.ts`) | ubah pagu BLUD Usulan per tahun | SA, ADMIN, PROGRAM |
| `BLUD_BUKA_PERIODE_ROLES` | buka kembali periode BLUD | SA, ADMIN, KEUANGAN |
| `BLUD_HAPUS_VERSI_ROLES`, `BLUD_IMPOR_DPA_ROLES`, `BLUD_CADANGAN_ROLES` | hapus versi, impor, cadangan JSON | SA, ADMIN |
| `PERAN_PEMBATAL_FINAL` (`lib/constants.ts`) | batalkan penghapusan aset, hapus penerimaan final BBA | SA, ADMIN |
| `MASTER_HAPUS_ROLES` (Kinerja) | hapus entri Master E-Anggaran | SA, ADMIN |
| `PK_EDIT_ROLES`, `LANTAI_EDIT` | lantai edit Master Pejabat/Unit PK | SA, ADMIN |
| finalize IKI `DELETE` | buka FINAL IKI | SA |
| `PERAN_TEMBUS_SAKELAR` | masuk modul yang disakelar mati | SA |

- **Saran.** Registry baca-saja `WEWENANG_KHUSUS` (berkas daun) yang **mengimpor** konstanta asalnya, tidak
  menyalinnya. Tampil di berkas orang di Pusat Akses ("karena perannya KEUANGAN, orang ini juga boleh: …") dan di
  tab Peran.
- **Uji pemindai.** Gagal bila ada `export const *_ROLES` / `PERAN_*` yang belum terdaftar.
- Aturan pemantau A4 (§6.2) memakai daftar ini untuk menandai perubahan peran yang membuka wewenang khusus.

**W2. Tinjauan Akses tidak meninjau izin menu per orang. (K–S)** Pengadaan BBA dan (sejak 1 Des) Ubah Penawaran
diberikan per orang, tapi `MODUL_TINJAUAN` hanya pintu modul. Saran: kolom "Perkecualian menu" + akses berjangka
yang berlaku, di layar dan di Excel tinjauan.

**W3. Hanya BLUD, PK, BBA yang punya izin per menu. (keputusan)** E-Anggaran kini punya Tutup Bulan, Reset, dan
Master menjalar. Kalau perlu dipisah: satu `peran.ts` + satu entri `MENU_APPS`.

**W4. Nama tab "Permintaan" rancu. (K)** Isinya promosi peran, sedangkan lencana Pusat Akses juga "permintaan".
Ganti jadi "Promosi Peran" (`id` tab tetap).

**W5. Tinjauan Akses tidak menyebut siapa memegang folder laporan di Drive. (K–S, baru 2 Des)**
- **Keadaan.** Laporan enam modul kini mengalir ke Drive, dan aksesnya diatur lewat berbagi folder, di luar PRIMA.
  `aksesFolderDrive` sudah memulangkan daftar email pemegang folder, tapi Uji hanya memakai bendera `semua`.
- **Saran.** Uji ikut menyimpan email per folder modul. Tinjauan Akses mendapat bagian "Folder Drive" (baca saja,
  dari hasil Uji terakhir): folder → email. Email yang tidak cocok dengan akun PRIMA mana pun, atau akun PRIMA yang
  sudah NONAKTIF tapi masih memegang folder, ditandai. Mencabutnya tetap di Drive.
- **Batas.** Tautan "Buka di Drive" (`/api/laporan-drive/tautan`) sudah memakai pagar modul yang sama dengan tombol
  Unduh; Usulan khusus ADMIN. Yang tidak bisa dijaga PRIMA hanya berkasnya sendiri, dan itulah yang ditinjau di sini.

### 2.5 Email

**E1. Tab Email menampilkan sakelar yang tak berpengaruh. (K)** Jalur kirim dibuang (INTRANET-DELTA D1-susulan).
Spanduk: "Pengiriman email tidak terpasang di edisi intranet. Pengaturan disimpan tetapi tidak dipakai."

**E2. Log Email pasti kosong. (K + migrasi kecil)** Kode menulis `SKIPPED_NO_PROVIDER`, tapi ENUM
`email_log.status` tidak memuatnya, jadi INSERT ditolak lalu ditelan `catch {}`. Saran:
`migration-email-log-status.sql` + uji: tiap anggota `EmailStatus` ada di ENUM skema.

### 2.6 Retensi

**R1. `email_log` tak pernah dipangkas. (K)** Sesudah E2 ia mulai tumbuh. Masukkan ke `purge-retention`, 12 bulan.

**R2. Ukuran tabel tak terlihat. (K, pilihan)** 10 tabel terbesar dari `information_schema`, baca saja.

### 2.7 Tampilan

**U1. Header Admin tidak memakai `UserBadge`. (K)** Ia punya menu pengguna sendiri dan tanpa tautan Profil.

**U2. Rel disusun ulang.** Lihat §3.

### 2.8 Sakelar & Pemeliharaan

**P1. Cron sengaja tidak tunduk pada sakelar maupun pemeliharaan, tapi layar tidak menyebutnya. (K)** Tambahkan
satu kalimat di Sakelar & Pemeliharaan.

## 3. Susunan rel yang diusulkan

| Grup | Tab |
|---|---|
| Akun & Akses | Pusat Akses · Peran · Promosi Peran · Tinjauan |
| Aplikasi | Sakelar · Pemeliharaan (keluarkan semua, **bekukan penyimpanan**, jeda tugas terjadwal) |
| **Kesehatan Sistem** | Pemeriksaan (lencana) · **Tugas terjadwal** (baru) · Drive & Backup · Status |
| **Keamanan** | **Insiden** (baru, lencana; menggantikan Monitor) · Sesi Aktif · Jejak Audit |
| Komunikasi | Broadcast · Email · RIMA |

Monitor tidak hilang. Grafik login 24 jamnya pindah jadi kartu di atas tab Insiden, karena login gagal adalah salah
satu aturan pantau (A1a/A1b).

## 4. Kesehatan Sistem — rancangan

### 4.1 Tab Tugas terjadwal

| Tugas | Jadwal | Terakhir | Hasil | Keadaan |
|---|---|---|---|---|
| Laporan modul ke Drive | tiap 10 menit | 07:46 | 3 dikirim | hijau |
| Cadangan JSON BLUD | harian 17.00 | kemarin 17:01 | 2 berkas | hijau |
| … | | | | |

Aturan warna:
- **Hijau**: terlambat < 2× interval.
- **Kuning**: ≥ 2× interval.
- **Merah**: ≥ 6× interval, galat terakhir, atau belum pernah jalan.
- Untuk laptop yang dimatikan malam, keterlambatan hanya dihitung pada **jam kerja** (diatur di panel), kalau tidak
  semua cron merah tiap pagi.

Di bawah tabel ada petunjuk tetap: perintah PowerShell §9.3 panduan untuk memeriksa Task Scheduler.

### 4.2 Pemeriksaan

Temuan lama (7, akses) + temuan operasional K1–K6 + J3 (jenis audit kepanjangan, bila ada). Pola tetap P10: judul,
jumlah, keparahan, kalimat ringkas, ke mana pergi, contoh.

## 5. Bagian bersama

### 5.1 Satu daftar jenis audit

Berkas daun `lib/security/jenis-audit.ts`:

```ts
export const JENIS_AUDIT = ['LOGIN_SUCCESS', /* … 226 … */] as const
export type AuditEventType = typeof JENIS_AUDIT[number]
export const modulAudit = (j: AuditEventType) => /* awalan → 'BLUD' | 'BBA' | … */
```

Tiga pemakai, masing-masing `Record<AuditEventType, …>`, sehingga TypeScript menolak jenis baru yang lupa
digolongkan:
- `retensi-audit.ts` (sudah ada);
- `GOLONGAN_PANTAU` (§6.2);
- saringan Jejak Audit (J1).

Ditambah uji lebar kolom (J3).

### 5.2 Ambang & pengaturan

Satu kunci JSON `app_config` `pusat_kendali_atur`, divalidasi Zod saat ditulis (pola `bba_pengaturan`). Isinya:
- jam kerja (dipakai K1 dan A4);
- ambang tiap aturan pantau, masa tenang, dan selang lonceng.

Setiap perubahan dicatat `PENJAGA_ATURAN_UBAH` (lama → baru), karena menaikkan ambang diam-diam adalah cara
termudah membutakan pemantau.

### 5.3 Satu jalur kabar

- **Lencana**: ikut tanya 30 detik `PenjagaPemeliharaan` yang sudah ada (khusus SUPER_ADMIN). Jawabannya ditambah
  `{pemeriksaan_merah, insiden_baru_tinggi}`. Tanpa koneksi baru, tanpa SSE.
- **Lonceng** (`addNotif`, SUPER_ADMIN): untuk temuan **merah** Kesehatan Sistem (cron mati, backup basi merah,
  migrasi hilang) dan insiden **Tinggi**. Paling banyak satu per aturan per selang.
- **Kalimatnya** judul + tiga angka (berapa, siapa/apa, sejak kapan), tanpa kiasan.

## 6. Penjaga — mengenali pola dari jejak audit

### 6.1 Cara kerja

```
 audit_log (sudah ada)
      │  dibaca dari titik terakhir, hanya jenis bergolongan (§5.1)
      ▼
 cron /api/cron/penjaga  (tiap 2 menit, ikut berdenyut K1)
      │  aturan per akun + ambang dari pusat_kendali_atur
      ▼
 penjaga_insiden  ──► lencana tab Insiden (§5.3)
                  └─► lonceng SUPER_ADMIN, dibatasi per aturan
```

**Berubah dari Defender revisi 2: cron, bukan menumpang permintaan.** Revisi 2 menumpang permintaan karena
Task Scheduler belum dipercaya. Sekarang ia sudah terpasang dan K1 membuatnya terlihat. Cron tidak memperlambat
permintaan siapa pun dan punya denyut. Penggantinya diterima: pemantau berhenti kalau Task Scheduler mati, tapi
itu langsung jadi temuan merah K1.

Sisa rancangannya tetap:
- **Titik terakhir** (`id` audit terakhir yang dibaca) di `app_config` `penjaga_titik`, jadi tidak ada yang dibaca
  dua kali atau terlewat sesudah server mati semalam.
- **Batas baris per putaran.**
- **Satu putaran sekaligus** lewat `acquireBludLock('penjaga','pemantau')`.
- **Jam.** `audit_log.created_at` sudah jam WIB server MySQL. Jendela waktu & aturan "di luar jam kerja" (A4) membaca
  kolomnya apa adanya, **tanpa `CONVERT_TZ`**. Monitor lama memakainya dan tampil maju 7 jam sampai `97516b8`. Satu
  jebakan lagi dari perbaikan yang sama: kalau kolom diformat dengan alias bernama `created_at`, `ORDER BY created_at`
  mengurutkan teksnya ('30/11' > '01/12'); tulis `ORDER BY audit_log.created_at` atau urutkan lewat `id`.

### 6.2 Aturan (per akun pelaku)

Golongan pantau: `LOGIN_GAGAL`, `BERKAS_DITOLAK`, `UNDUHAN`, `WEWENANG`, `SAKELAR`, `PENYALAHGUNAAN`, atau `null`.
Angka ambang **tidak ditulis di repo**.

| Kode | Yang dikenali | Bahan | Tingkat |
|---|---|---|---|
| A1a | Sandi salah berulang pada satu akun | `LOGIN_FAILED`, `ACCOUNT_LOCKED`, `LOGIN_BLOCKED` | Sedang |
| A1b | Sandi salah pada banyak akun berbeda (tebak beruntun) | sama, dihitung akun berbeda | Tinggi |
| A2 | Berulang ditolak membuka berkas orang lain | `FILE_DOWNLOAD_DENIED` | Tinggi |
| A3 | Unduhan/ekspor borongan satu akun | golongan `UNDUHAN` (`*_DOWNLOAD`, `*_UNDUH`, `*_EXPORT`, …) | Sedang, kabar saja |
| A4 | Perubahan wewenang di luar jam kerja, berulang pada satu sasaran, atau membuka wewenang khusus (W1) | `ACCESS_*`, `ROLE_CHANGE`, `USER_CREATE`, `PASSWORD_RESET`, `PROMOTION_*` (`target_user_id`) | Sedang |
| A5 | Sakelar dimatikan-dinyalakan berulang | `CONFIG_UPDATE` (`app_status_*`), `PEMELIHARAAN_KELUAR` | Sedang |
| A6 | Penyalahgunaan yang sudah dikenali modulnya | `RIMA_QUERY_ABUSE`, `BRUTE_FORCE`, `PROMOTION_BAD_*` | Sedang |
| A7 | **Baru:** Super Admin baru lahir (bootstrap/promosi ke SA) | `PROMOTION_BOOTSTRAP_SUPER_ADMIN`, `ROLE_CHANGE` ke SA | Tinggi, selalu dikabarkan |

Catatan per aturan:
- A3 bisa sah (cetak akhir bulan), jadi hanya kabar, dengan tombol "abaikan akun ini 7 hari".
- Tingkat naik satu bila dua aturan berbeda menyala untuk akun yang sama dalam satu jendela.
- A7 bergantung pada J3; tanpa kolom yang dilebarkan, peristiwanya tidak pernah ada.

### 6.3 Satu dugaan, satu baris

- Satu insiden per (kode + akun) selama masih terbuka. Sinyal berikutnya menambah hitungan, bukan baris.
- Yang sudah ditangani/diabaikan tidak dibuka lagi sebelum masa tenang lewat.

### 6.4 Tab Insiden

- **Kartu atas**: login 24 jam (bekas Monitor).
- **Daftar dugaan**: tingkat, aturan, akun, jendela, status.
- **Saat diklik**: baris `audit_log` pemicunya, dibaca langsung lewat rentang `id`, tidak disalin.
- **Tombol**: Periksa, Abaikan (alasan wajib), Selesai, dan pintasan ke Putus sesi / Buka Pusat Akses / Pemeliharaan
  dengan pesan terisi.
- **Kartu terpisah**: pengaturan ambang (§5.2).

### 6.5 Fase lanjut (menunggu)

- **Fase 3.** Kejadian yang belum masuk audit (403 pagar modul, 404 alamat dicari-cari, 429): dihitung **di memori**
  per akun, ditulis ke DB hanya saat ambang lewat. Hitungan hilang saat server mati, dan itu diterima.
- **Fase 4, sesudah Nginx + `TRUST_PROXY_HEADERS=true`.** Aturan per IP, blokir IP bertenggat, `limit_req` Nginx.
- **Di luar fitur tapi menentukan:**
  - uji pulihkan cadangan terjadwal;
  - TOTP untuk SUPER_ADMIN;
  - kebiasaan Tinjauan Akses.

## 7. Pemeliharaan & tanggapan

### 7.1 Satu tab, tiga tindakan

| Tindakan | Akibat | Keadaan |
|---|---|---|
| Keluarkan semua (+ tahan login) | semua keluar | ada |
| **Bekukan penyimpanan** | semua tulis 503 `MODUL_BACA_SAJA`; baca, cetak, unduh tetap jalan | baru (Defender fase 2) |
| **Jeda tugas terjadwal** | cron membalas "dijeda" (tetap berdenyut, kuning) | baru, pilihan (P1); berguna saat migrasi |

Bekukan penyimpanan:
- **Mekanisme.** Memakai pesan, jeda, dan hitung mundur yang sudah ada. Saat batas lewat, sakelar seluruh aplikasi
  berpindah ke baca-saja.
- **Pagar.** Alasan wajib ≥ 10 huruf dan tenggat wajib; kembali normal sendiri. Membuka lebih awal oleh SA, tercatat.
- **Pesan bawaan.** Jujur: "Penyimpanan dihentikan sementara untuk pemeriksaan keamanan. Anda masih bisa membuka
  dan mencetak data. Simpan pekerjaan Anda sebelum hitungan selesai."
- **Batas.** Layar menyebut "Pembekuan tidak berlaku untuk SUPER_ADMIN". Tidak ada draf di peramban (komputer
  dipakai bergantian).

### 7.2 Tanggapan bertingkat

| Tingkat | Tindakan | Akibat | Siapa |
|---|---|---|---|
| 0 | Catat + kabar | tidak ada | otomatis |
| 1 | Putus sesi satu orang / nonaktifkan | satu orang keluar | SA, dari Insiden |
| 2 | Bekukan penyimpanan | semua tulis berhenti | SA |
| 3 | Tutup satu modul | modul itu tertutup | SA, Sakelar |
| 4 | Keluarkan semua + tahan login | semua keluar | SA, Pemeliharaan |

Tidak ada tingkat yang dijalankan mesin tanpa manusia.

### 7.3 Kalau akun SUPER_ADMIN yang dibajak

1. Dari akun SA lain, putus semua sesinya.
2. Di server: `node scripts/setel-sandi-superadmin.mjs`.
3. Bila perlu, Keluarkan semua + tahan login.
4. Baca Jejak Audit akun itu sejak dugaan pertama, dengan saringan J1.

Langkah ini juga ditulis di panduan operasi server.

## 8. Skema usulan

```sql
-- J3 (Tahap 1)
ALTER TABLE audit_log MODIFY event_type VARCHAR(64) NOT NULL;
-- E2 (Tahap 1)
ALTER TABLE email_log MODIFY status ENUM('SENT','FAILED','SKIPPED_TOGGLE','SKIPPED_NO_CREDS','SKIPPED_NO_PROVIDER') NOT NULL;

-- Penjaga (Tahap 3): satu baris = satu dugaan; sinyalnya tetap di audit_log
CREATE TABLE IF NOT EXISTS penjaga_insiden (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  kode           VARCHAR(24)  NOT NULL,
  tingkat        ENUM('RENDAH','SEDANG','TINGGI','KRITIS') NOT NULL,
  status         ENUM('BARU','DIPERIKSA','SELESAI','DIABAIKAN') NOT NULL DEFAULT 'BARU',
  user_id        INT          NULL,
  username       VARCHAR(50)  NULL,
  jumlah         INT          NOT NULL DEFAULT 0,
  audit_awal     BIGINT       NOT NULL,
  audit_akhir    BIGINT       NOT NULL,
  jendela_mulai  DATETIME     NOT NULL,
  jendela_akhir  DATETIME     NOT NULL,
  ringkasan      VARCHAR(255) NOT NULL,
  catatan        VARCHAR(500) NULL,
  ditangani_oleh VARCHAR(50)  NULL,
  ditangani_pada DATETIME     NULL,
  created_at     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_pi_status (status, tingkat, created_at),
  INDEX idx_pi_kode_akun (kode, user_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- dipakai pemantau DAN saringan Jejak Audit (J1)
CREATE INDEX idx_audit_log_event_waktu ON audit_log (event_type, created_at);
```

Nol tabel untuk Kesehatan Sistem: denyut, pengaturan, dan titik baca di `app_config`.

Retensi insiden 1 tahun lewat `purge-retention`. Kalau baris audit yang ditunjuk sudah terpangkas, layar menyebut
"rincian sudah melewati masa simpan". Tidak ada IP, isi permintaan, sandi, atau token yang disimpan.

## 9. Tahapan

| Tahap | Isi | Migrasi | Alasan urutan |
|---|---|---|---|
| **1 — Betulkan yang keliru** | S1 (+ S3 di tab Status), S2, E1, E2, J3, W4, U1, P1 (kalimat), J1 tahap awal (daftar runtime §5.1 + saringan modul/tanggal) | `migration-audit-email-lebar.sql` (J3 + E2) | kecil; dua di antaranya membuat jejak hilang diam-diam |
| **2 — Kesehatan Sistem** | K1 denyut + tab Tugas terjadwal, K2, K3, K4, K5, rel baru §3, jalur kabar §5.3 untuk temuan merah | nol | terbukti dibutuhkan pagi 2 Des; jadi fondasi cron penjaga |
| **3 — Penjaga fase 1** | `penjaga_insiden`, cron penjaga, golongan pantau, tab Insiden (menyerap Monitor), pengaturan ambang, aturan A1a–A7 | `migration-penjaga-insiden.sql` + indeks audit | butuh §5.1 (tahap 1) & denyut (tahap 2) |
| **4 — Wewenang** | W1, W2, W5 | nol | A4 memakai daftar W1; W5 memakai hasil Uji Drive |
| **5 — Bekukan penyimpanan** | §7.1, pintasan dari Insiden | nol | tindakan, sesudah pengenalnya ada |
| **6 — Pelengkap** | K6, J2, R1, R2, (jeda cron) | nol | |
| nanti | Fase 3/4, TOTP SA, uji pulihkan cadangan, satukan pengubah PDF, W3 | | butuh Nginx / keputusan |

Tiap tahap: uji regresi + uji mutasi, push main, dan langkah server (migrasi/cron/Task Scheduler) disebut di laporan.
Tahap 3 menambah satu tugas Task Scheduler (`penjaga`, tiap 2 menit).

## 10. Keputusan yang perlu dari pemilik

1. **Urutan tahap** di §9: setuju, atau Penjaga (tahap 3) didahulukan?
2. **Penerima kabar**: hanya SUPER_ADMIN, atau ADMIN juga?
3. **Jam kerja** (dipakai keterlambatan cron DAN aturan A4): mis. 07.00–17.00 hari kerja? Disimpan di panel.
4. **Membuka pembekuan lebih awal**: cukup satu SA + alasan (usul), atau dua orang?
5. **Masa simpan insiden**: usul 1 tahun.
6. **Kanal luar** (surel/WA): perlu, atau cukup lencana + lonceng? Catatan: email tidak terpasang di intranet.
7. **W3**: E-Anggaran (atau LKJIP/IKI/Renaksi) perlu izin per menu?
8. **W1**: cukup ditampilkan, atau ada wewenang yang ingin bisa diberikan per orang (mis. buka periode BLUD untuk
   satu staf KEUANGAN saja)?
9. **E1**: tab Email cukup diberi spanduk, atau disembunyikan?
10. **Jeda tugas terjadwal** di Pemeliharaan: perlu?
11. **J1**: perlu unduh Excel jejak audit hasil saringan untuk auditor?
12. **S3/W5**: pemeriksaan berbagi Drive cukup saat tombol Uji ditekan (usul: ya, ditambah pengingat kuning bila
    > 30 hari), atau dijalankan cron harian? Cron harian berarti satu panggilan Google per folder tiap hari.

## 11. Yang diputuskan TIDAK dikerjakan

- Penyaring serangan (WAF) di dalam aplikasi; tempatnya di depan aplikasi.
- Pembekuan atau pemutusan otomatis untuk seluruh kantor.
- Aturan/blokir per IP sebelum Nginx terpasang.
- Menyimpan isi permintaan mencurigakan.
- Menulis sinyal per permintaan ke tabel.
- SSE untuk kabar.
- Draf peramban saat pembekuan.
- Mengganti `audit_log`.
- Tombol "perbaiki otomatis" di Pemeriksaan.

## 12. Risiko & jebakan

| Risiko | Tanganan |
|---|---|
| Dugaan keliru akhir bulan (cetak, impor) | A3 kabar saja; abaikan akun 7 hari; ambang disetel dari data 2 minggu |
| Ambang dinaikkan diam-diam | tercatat `PENJAGA_ATURAN_UBAH` |
| Semua cron merah tiap pagi (laptop mati malam) | keterlambatan hanya dihitung di jam kerja |
| Denyut ditulis di dalam transaksi pengirim Drive | di `finally`, di luar transaksi (ingat kebuntuan folder 08) |
| Panel menggantung karena layanan luar | Admin hanya membaca DB & berkas lokal |
| Berkas daftar menyeret mysql2 ke peramban | `jenis-audit`, `JADWAL_CRON`, `WEWENANG_KHUSUS` = berkas daun |
| Daftar peran disalin lalu berbeda | `WEWENANG_KHUSUS` mengimpor konstanta asal + uji pemindai |
| Akun SA dibajak mengubah ambang/menembus beku | §7.3; perubahan ambang terjejak; TOTP nanti |
| Jenis audit baru kepanjangan | uji lebar kolom (J3) |
| Angka ambang terbaca publik | di `app_config`, tidak di repo |
| Jendela waktu pemantau bergeser 7 jam | `audit_log.created_at` sudah WIB; tanpa `CONVERT_TZ` (§6.1) |
| Folder Drive dibuka publik sesudah Uji terakhir | pengingat Uji > 30 hari (S3); keputusan #12 |
| Lonceng tumpah ruah | satu per aturan per selang |
