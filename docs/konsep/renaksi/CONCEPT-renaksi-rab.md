# CONCEPT — RAB (Rencana Anggaran Biaya) per sub kegiatan di Rencana Aksi

> Status: **KONSEP, belum dieksekusi** (7 Desember 2026). Menunggu jawaban §14 dari pemilik.
> Bahan: dua contoh RAB kantor tahun 2027 (Program Pemberdayaan Masyarakat Bidang Kesehatan, pagu Rp 210.000.000;
> Sub Kegiatan Operasional Pelayanan Rumah Sakit, pagu Rp 100.000.000).

## 1. Masalah

Rencana Aksi sudah menyimpan **pagu** tiap sub kegiatan (per sumber dana, Murni dan Perubahan), tetapi tidak
menyimpan **untuk apa** pagu itu dipakai. Rinciannya (snack 720 OK × Rp 15.000, uang harian 96 OH × Rp 370.000,
sewa tenda, narasumber, dan seterusnya) hidup di berkas Excel masing-masing penyusun. Akibatnya:

- jumlah RAB tidak pernah dibandingkan dengan pagu di PRIMA — selisih baru ketahuan saat diperiksa orang;
- tiap orang punya bentuk berkas sendiri, harga satuan yang sama diketik berbeda di tiap berkas;
- berkasnya tidak ikut ke Drive bersama laporan Renaksi lain, dan tidak ada jejak siapa mengubah apa.

## 2. Yang dibangun, dalam satu kalimat

Menu **RAB** di modul Rencana Aksi: tiap sub kegiatan bisa punya satu atau beberapa dokumen RAB berisi
kelompok dan rincian (volume × harga satuan), dijumlah dan dibandingkan dengan pagu secara langsung, lalu
diunduh sebagai Excel/PDF **bergaya seragam PRIMA dengan isi seperti berkas kantor** dan disalin otomatis ke Drive.

## 3. Istilah

| Istilah | Arti |
|---|---|
| Dokumen RAB | Satu lembar RAB: kop (program, kegiatan, sub kegiatan), pagu, dan tabel rincian. |
| Sub sub kegiatan (SSK) | Nama dokumen RAB di dalam satu sub kegiatan ("Saksi Ahli dan Home Visit"). Kosong = RAB utama sub kegiatan itu. Sampai 8 Des 2026 layar menyebutnya "Judul rangkaian"; kolomnya di basis data tetap `judul`. |
| Kelompok | Baris judul berwarna di dalam tabel: "A. Media Promosi Kesehatan", "Saksi Ahli", "Pokir 3 titik". |
| Rincian | Baris belanja: uraian, volume, satuan, harga satuan, jumlah. |
| Pagu dokumen | Angka "PAGU ANGGARAN" di kop. Batas untuk dokumen itu. |
| Pagu Renaksi | Pagu sub kegiatan yang sudah ada di Renaksi (`rencana_aksi_pagu`), per sumber dana. |

## 4. Keputusan rancangan (dan alasannya)

**4.1 Satu sub kegiatan boleh punya BANYAK dokumen RAB.** Contoh kedua membuktikannya: "Operasional Pelayanan
Rumah Sakit" berpagu puluhan miliar, sedangkan RAB-nya Rp 100.000.000 — itu RAB satu rangkaian kegiatan, bukan
seluruh sub kegiatan. Jadi tiap dokumen punya **judul** dan **pagu dokumen** sendiri, dan yang dijaga adalah
jumlah seluruh dokumen terhadap pagu Renaksi.

**4.2 RAB menempel pada ENTITAS sub kegiatan, bukan pada baris indikator.** Pagu Renaksi milik baris indikator,
tetapi RAB kantor ditulis per sub kegiatan. Identitas entitas di Renaksi adalah nama (program › kegiatan › sub
kegiatan), jadi dokumen RAB menyimpan ketiga nama itu, dan **ganti nama / pindah induk di Data Entry menjalar ke
dokumen RAB di transaksi yang sama** (L69). Beda dengan E-Anggaran/PK yang berada di modul lain dan hanya
"diberi tahu": RAB ada di modul yang sama, jadi boleh dan wajib ikut ditulis.

**4.3 Dua tingkat saja: kelompok → rincian.** Kedua contoh tidak lebih dalam dari itu. Rincian milik baris
kelompok terdekat **di atasnya** (`kelompokkanRab`). Rancangan awal menyimpan nomor kelompok per baris; dibuang saat
dieksekusi karena urutan baris di sini **ditulis PRIMA sendiri** (hapus-tulis-ulang berurutan), jadi ia memang
pohonnya. Pelajaran impor DPA ("urutan bukan pohon") berlaku untuk berkas dari luar, dan itu urusan pembaca impor
(Tahap 3), bukan tabel ini. Dua sumber kebenaran untuk hal yang sama hanya menunggu saat berbeda pendapat.

**4.4 `jumlah = volume × harga satuan`, dihitung satu fungsi.** `jumlahRincian()` MURNI dipakai layar dan server;
server menghitung ulang saat Simpan dan mengabaikan angka `jumlah` kiriman klien. Rupiah bulat (`BIGINT`),
volume boleh dua angka di belakang koma (`bulatkanDesimal`). Total kelompok dan total dokumen **tidak disimpan**:
dijumlah saat dibaca.

**4.5 Pagu membandingkan, tidak membungkam.**
- Dokumen: total rincian ≠ pagu dokumen → ditandai (sisa / lebih). Boleh disimpan sebagai draf.
- Sub kegiatan: Σ pagu dokumen > pagu Renaksi (per sumber dana bila dokumennya bersumber) → pita peringatan.
- Yang menahan hanya **Finalisasi**: dokumen yang totalnya melebihi pagu dokumen tidak bisa difinalkan.
  Kurang dari pagu boleh, dengan konfirmasi yang menyebut sisanya.
- Babak Perubahan mengikuti aturan yang sudah ada ("murni dengan murni"): RAB Murni dibanding pagu Murni,
  RAB Perubahan dibanding pagu berlaku — lewat `paguSubKegiatan(rows, jenis)` yang sudah ada, tanpa rumus kedua.

**4.6 Berhenti di form.** Impor Excel, tempel dari Excel, "Salin dari RAB lain", dan saran harga hanya mengisi
layar. Yang menulis ke basis data tetap SATU tombol Simpan (L78/L80). Nol jalur tulis kedua.

**4.7 Tanpa master harga di tahap awal.** PRIMA belum punya master standar harga. Saran uraian/satuan/harga
diambil dari rincian RAB yang sudah tersimpan (tahun ini dan tahun lalu) — pola yang sama dengan saran rekanan
di Penawaran BBA. Master standar harga bisa menyusul tanpa mengubah tabel RAB.

**4.8 Koefisien yang menghitung volume (K7, keputusan pemilik 7 Des).** Tiap rincian boleh membawa koefisien:
sampai empat faktor, masing-masing angka + satuan, dikalikan — `240 orang × 3 kali` = volume 720. Istilah dan
bentuknya sama dengan kolom Koefisien di RKA/SIPD.
- Koefisien terisi → **volume dihitung server** (hasil kali faktor, dibulatkan 2 desimal) dan sel Volume hanya
  baca. Koefisien kosong → volume diketik seperti biasa. Satu aturan `volumeDariKoefisien()` untuk layar dan server.
- Satuan volume tetap isian sendiri (OK, OH, paket): hasil "orang × kali" tidak selalu punya nama baku.
- Yang disimpan koefisiennya **dan** volumenya (volume dipakai penjumlahan SQL; satu penulis, server).
- Unduhan: kolom Koefisien ikut dicetak di antara Kegiatan dan Volume, bisa dimatikan per dokumen.
- Impor berkas kantor yang tidak punya koefisien tetap masuk sebagai volume ketikan.

**4.9 Kode rekening belanja (K8, hasil telusur web 7 Des — belum diputuskan).** Kode rekening belanja daerah
memang baku nasional: Permendagri 90/2019 (klasifikasi, kodefikasi, nomenklatur) dengan lampiran yang
dimutakhirkan lewat Kepmendagri (050-3708/2020, 050-5889/2021, lalu perubahan-perubahannya: 900.1.15.5-1317/2023,
900.1.15.5-3406/2024, dan menurut satu sumber 900.1.15.5-2850/2025). Bentuknya enam ruas, misalnya
`5.1.02.01.01.0052` Belanja Makanan dan Minuman Rapat (terkonfirmasi di sebuah Perbup 2023).
- Lampirannya beredar sebagai PDF ribuan baris; berkas Excel resminya tidak ditemukan lewat pencarian.
- PRIMA **sudah** memegang daftar berkode sama: Master Akun BLUD (yang 1 Des dipakai mengisi 572 jenis Modal BBA)
  dan Rekening E-Anggaran. Mengimpor lampiran Permendagri sebagai master ketiga berarti tiga daftar untuk hal yang
  sama.
- **Keputusan pemilik (7 Des): dibuat, sementara dalam bentuk ini.** Tiap rincian punya dua isian tidak wajib,
  kode rekening dan nama rekening. Mengetik memunculkan saran dari Master Akun BLUD (cari kode atau nama); memilih
  saran mengisi keduanya. **Boleh diketik sendiri** di luar Master — kode yang tidak ada di Master diberi tanda
  kecil, tidak ditolak.
- Yang disimpan **teksnya** (kode + nama), bukan id Master Akun: Master Akun ditulis ulang seluruhnya tiap Simpan
  (id berganti), dan RAB yang sudah final tidak boleh ikut berubah bila Master dirapikan.
- Saran dibaca lewat endpoint Renaksi sendiri yang memulangkan kode + uraian saja, berpagar izin Lihat menu RAB —
  pemegang RAB tidak perlu punya akses modul BLUD.
- Unduhan: lembar "Rekap per rekening" (kode · nama · jumlah, rincian tanpa rekening dijumlah di baris "Belum
  berekening") di Excel per dokumen dan di Rekap RAB tahunan. Kolom rekening di lembar utama bisa dimatikan.
- Tetap tanpa kirim otomatis ke RKO/DPA.

## 5. Data

Migrasi `docs/migrations/migration-renaksi-rab.sql` (**wajib dijalankan sebelum kodenya dipasang**) + entri
`MIGRASI_WAJIB` + `docs/schema-mysql.sql`.

```sql
CREATE TABLE renaksi_rab (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tahun         SMALLINT UNSIGNED NOT NULL,
  program       VARCHAR(255) NOT NULL,
  kegiatan      VARCHAR(255) NOT NULL,
  sub_kegiatan  VARCHAR(255) NOT NULL,
  judul         VARCHAR(200) NOT NULL DEFAULT '' COMMENT 'Nama rangkaian kegiatan; kosong = RAB utama sub kegiatan',
  jenis         ENUM('MURNI','PERUBAHAN') NOT NULL DEFAULT 'MURNI',
  sumber        VARCHAR(100) NOT NULL DEFAULT '' COMMENT 'Sumber dana; kosong = tidak dibedakan',
  pagu          BIGINT NULL COMMENT 'Pagu dokumen (Rp); NULL = belum diisi',
  status        ENUM('DRAFT','FINAL') NOT NULL DEFAULT 'DRAFT',
  catatan       VARCHAR(500) NULL,
  version       INT NOT NULL DEFAULT 0,
  final_pada    DATETIME NULL,
  final_oleh    INT NULL,
  created_by INT NULL, updated_by INT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_rab_tahun_sub (tahun, sub_kegiatan(100))
);

CREATE TABLE renaksi_rab_baris (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  rab_id        INT UNSIGNED NOT NULL,
  urutan        INT NOT NULL,
  tipe          ENUM('KELOMPOK','RINCIAN') NOT NULL,
  uraian        VARCHAR(500) NOT NULL,
  rekening_kode VARCHAR(64) NULL COMMENT 'Kode rekening belanja; teks, dari Master Akun atau ketikan',
  rekening_nama VARCHAR(255) NULL,
  koefisien     JSON NULL COMMENT '[{"n":240,"s":"orang"},{"n":3,"s":"kali"}], maks 4 faktor; NULL = volume diketik',
  volume        DECIMAL(14,2) NULL COMMENT 'Hasil kali koefisien bila ada (ditulis server), kalau tidak isian',
  satuan        VARCHAR(50) NULL,
  harga_satuan  BIGINT NULL,
  jumlah        BIGINT NULL COMMENT '= ROUND(volume × harga_satuan), ditulis server',
  keterangan    VARCHAR(255) NULL,
  CONSTRAINT fk_rab_baris FOREIGN KEY (rab_id) REFERENCES renaksi_rab(id) ON DELETE CASCADE,
  INDEX idx_rab_baris (rab_id, urutan)
);
```

Judul kembar (sub kegiatan + jenis + judul yang sama) dijaga `assertJudulBelumAda` di bawah `kunciTahunRenaksi`,
bukan indeks unik: kunci tahun sudah mengantrekan semua jalur tulis RAB, dan indeks atas tiga kolom nama 255 huruf
melewati batas panjang kunci. Kolom bantu `kunci_sub` dari rancangan awal dibuang bersama indeksnya — ia harus
dihitung ulang di tiap ganti nama, satu tempat lagi yang bisa tertinggal.

Penomoran kelompok ("A.", "B.") **dihitung saat digambar**, tidak disimpan (pola penanda matriks Renaksi).
Sakelar per dokumen menentukan bentuknya: huruf, angka, atau tanpa nomor (contoh kedua tanpa nomor).

## 6. Jalur tulis dan pagarnya

| Aksi | Route | Pagar |
|---|---|---|
| Daftar & isi dokumen | `GET /api/rencana-aksi/rab` | `guard()` modul + Lihat menu RAB |
| Buat / Simpan | `POST`, `PUT /api/rencana-aksi/rab` | `guard()` → `tolakKecualiEdit(s, 'rab')` → batas laju → Zod |
| Hapus dokumen | `DELETE` | sama; dokumen FINAL ditolak (membukanya kembali urusan Finalisasi, Tahap 3) |
| Finalisasi / buka kembali | `POST`, `DELETE …/rab/[id]/final` | `tolakKecualiEdit(s, 'rab-final')`; buka kembali lantai SA/ADMIN |
| Baca berkas Excel | `POST …/rab/impor` (pembaca saja) | Ubah menu RAB; tidak menulis apa pun |
| Catat unduhan | `POST …/rab/unduh-log` | Lihat menu RAB |

Aturan Simpan (`simpanRab`, satu transaksi `withTransaction` + `bulkInsert`):

1. `kunciTahunRenaksi(tx, tahun)` sebagai perintah PERTAMA (L84) — Simpan RAB membaca sub kegiatan dan pagu
   setahun, dan ganti nama di Data Entry memegang kunci yang sama. Tanpa ini RAB bisa tersimpan di bawah nama
   yang sedang diganti.
2. Sub kegiatan harus ADA di Renaksi tahun itu (soft-FK diperiksa, L68). Dokumen baru untuk sub kegiatan yang
   tidak ada ditolak.
3. Angka kunci dokumen (`version`, L48/L51). Basi → 409 `VERSION_CONFLICT`. Tahap 1: layar menawarkan memuat versi
   terbaru (ketikan di layar hilang, dan itu disebut di dialognya). Menggabung seperti Realisasi E-Anggaran menyusul.
4. Isi sama persis dengan yang tersimpan → tidak menulis apa pun (tanpa naik versi, tanpa audit).
5. Pagar L87 **sebelum** DELETE: larik kosong, atau baris turun lebih dari separuh pada dokumen ≥ 10 baris → 409
   `BARIS_BERKURANG` (membawa jumlah lama dan baru), ditanyakan lalu diulang dengan `force`. Kodenya sengaja bukan
   `PENURUNAN_DRASTIS`: `konfirmasiPenurunan()` milik E-Anggaran dan kalimatnya menyebut Riwayat Simpan, yang RAB
   belum punya.
6. Status FINAL → ditolak (409 `RAB_FINAL`).
7. DELETE baris lama, `bulkInsert` baris baru dengan `jumlah` hasil hitung server, `version + 1`.

Yang ikut disesuaikan di jalur Renaksi yang sudah ada (L69):

- **Ganti nama & pindah induk** (`jalarkanGantiNama`, Data Entry dan Impor): program/kegiatan/sub kegiatan di
  `renaksi_rab` ikut ditulis di transaksi yang sama (`jalarkanNamaRab`), tanpa menaikkan `version` dokumen.
- **Hapus sub kegiatan** (baris indikator terakhir entitasnya): ditolak 400 `MASIH_PUNYA_RAB` dengan daftar
  dokumennya; tidak ada hapus diam-diam. Impor yang membuat dokumen RAB kehilangan sub kegiatannya ditolak 409
  `RAB_JADI_YATIM` dan seluruh impornya digulung (dokumen yang sudah yatim sebelumnya tidak dihitung).
- **Duplikasi Tahun**: pilihan baru "ikut salin RAB" (bawaan tidak). Salinannya DRAFT, `jenis` MURNI, pagu
  dokumen dikosongkan — pagu tahun baru belum tentu sama.
- **Sub kegiatan yang lenyap** lewat jalur yang tidak terduga: dokumennya menjadi **yatim** — tetap ada, ditandai
  di daftar, tidak pernah dihapus otomatis.

## 7. Izin dan Admin Panel

Menu Renaksi bertambah dua (`lib/renaksi/peran.ts`, lewat `buatAturanMenu` yang sudah ada). **Tahap 1 hanya
memasang menu RAB**; menu Finalisasi RAB lahir bersama fiturnya (dikerjakan 8 Desember, §18) — menu izin tanpa layar hanya membuat
Admin Panel menawarkan sakelar yang tidak mengubah apa pun.

| Menu | Kunci registry | Bawaan | Catatan |
|---|---|---|---|
| RAB | `rencana_aksi.rab` | semua pemegang akses **Ubah** | Lihat = boleh membuka dan mengunduh; Tutup = menu hilang dari sidebar |
| Finalisasi RAB | `rencana_aksi.rab_final` | semua pemegang akses **Ubah** | Buka kembali FINAL tetap lantai SA/ADMIN |

Karena registry `MENU_APPS` dibaca langsung oleh Admin Panel, yang berikut **ikut tanpa menyentuh berkas admin**:
matriks Peran, Pusat Akses (Satu orang dan Semua orang), Excel "Siapa bisa apa", Tinjauan Akses.
Yang harus disunting tangan:

- `TUGAS_RENAKSI`: tugas baru **Penyusun RAB** (Ubah: RAB) dan **Penyusun & Pengesah RAB** (Ubah: RAB,
  Finalisasi RAB); "Penyusun Renaksi" tidak diubah; "Pemantau" otomatis Lihat.
- `MENU_AKSI`/pemindai `scripts/_pagar-menu.mjs`: route RAB baru wajib terbaca memanggil pagar menunya.
- Jenis audit baru (≤ 64 huruf, awalan `RA_` sudah dikenal): `RA_RAB_SIMPAN`, `RA_RAB_HAPUS`, `RA_RAB_FINAL`,
  `RA_RAB_BUKA`, `RA_RAB_IMPOR`, `RA_RAB_UNDUH`. Tiap jenis **wajib digolongkan** di `RETENSI_PERISTIWA`
  (perubahan data = 5 tahun) dan `GOLONGAN_PANTAU` — `tsc` menolak yang lupa.
- Layar: `useIzinRenaksi` + `KunciMenu` (menu Lihat mengunci tombol tulis dan menyebut sebabnya); sidebar tidak
  menggambar menu RAB yang ditutup; `?menu=rab` tidak membuka menu bertanda Tutup.
- Sakelar modul Renaksi (PEMELIHARAAN / HANYA BACA) berlaku apa adanya: semua route lewat `guard()` lebih dulu
  (gate G), layar lewat `KunciTulis`.

## 8. Unduhan: gaya seragam PRIMA, isi seperti berkas kantor

**Keputusan pemilik (K1, 7 Des): digabung.** Tampilannya gaya seragam PRIMA yang dipakai modul lain (kop instansi,
kepala tabel navy, nomor kolom, baris total amber, A4 dengan kepala berulang), sedangkan **isinya** mengikuti berkas
kantor: baris Program, Kegiatan, Sub Kegiatan, pagu anggaran, dan susunan kolomnya.

Satu penyusun `susunRab()` (MURNI, `lib/renaksi/rab-cetak.ts`) menghasilkan `DokTabel` yang ditulis
`tulisTabelExcel`/`gambarTabelPdf` (`lib/shared/tabel-dokumen.ts`) — layar pratinjau, tombol Unduh, dan salinan
Drive memanggil penyusun yang sama (L78). RAB **tidak** menulis kop, warna, atau format angka sendiri.

Susunannya:

1. Kop: nama instansi, lalu `RENCANA ANGGARAN BIAYA KEGIATAN TAHUN {tahun}`.
2. Baris identitas: `Program …`, `Kegiatan …`, `Sub Kegiatan …`; bila dokumen berjudul, `Rangkaian: {judul}`;
   bila bersumber, `Sumber dana: …`.
3. `PAGU ANGGARAN = Rp 210.000.000`.
4. Kepala tabel: NO · KEGIATAN · RINCIAN (Volume · Satuan · Harga satuan (Rp)) · JUMLAH (Rp) · TOTAL (Rp), lalu
   baris nomor kolom `(1) (2) …`.
5. Baris kelompok berlatar (gaya "tingkat" penyusun bersama), totalnya di kolom TOTAL.
6. Baris rincian: jumlah di kolom JUMLAH.
7. Baris `JUMLAH` penutup bergaya baris total.

Yang harus diperiksa saat eksekusi, **belum dibuktikan**: apakah `DokTabel` sudah mendukung (a) baris identitas
lebih dari yang muat di kop lima baris, (b) kepala dua tingkat "RINCIAN", dan (c) baris kelompok berlatar di tengah
badan. Kalau belum, yang diperluas penyusun bersamanya (pilihan baru, pemakai lama tidak tersentuh) — bukan RAB yang
membuat gaya kedua.

**Tanda tangan (K3, 7 Des).** Bawaan tanpa tanda tangan. Bila dicentang, yang menandatangani **Direktur saja**:
nama, NIP, pangkat, dan jabatan dibaca dari Master Pejabat PK (`pk_pejabat`, unit akar `pk_unit_kerja` = Direktur,
tahun yang sama dengan RAB, `is_active`).
- Dibaca server lewat endpoint sempit yang memulangkan **Direktur saja** — pola `GET /api/blud/pejabat?untuk=cetak`.
  Master Pejabat PK berisi data pribadi semua pejabat dan berlantai SA/ADMIN; RAB tidak boleh jadi pintu samping
  ke daftar lengkapnya.
- Pagarnya izin Lihat menu RAB. Pemegang RAB tidak perlu punya akses modul PK.
- Direktur tahun itu belum diisi di PK → tanda tangan tidak dicetak dan layar menyebut sebabnya ("Direktur {tahun}
  belum diisi di Master Pejabat PK"). Tidak ada nama karangan dan tidak jatuh diam-diam ke tahun lain.
- Salinan Drive mengikuti setelan dokumen (centang tanda tangan disimpan per dokumen).
- Catatan: BLUD punya sumber Direktur sendiri (Pengaturan Pejabat SPJ). Dua sumber untuk satu orang bisa berbeda
  ejaan; RAB memakai PK sesuai keputusan pemilik, dan tidak menyalin datanya.

Excel memuat **rumus hidup**: jumlah rincian `=ROUND(vol×harga,0)`, total kelompok `=SUM(…)`, JUMLAH akhir
`=SUM` atas total kelompok. Rincian tanpa volume atau harga ditulis **angka**, bukan rumus (pelajaran `#VALUE!`
di Dokumen DPA). Volume 0 ditulis "-" di kolom jumlah seperti contoh. PDF lewat jsPDF; semua teks wajib lolos
gate F (glyph WinAnsi).

Pilihan saat mengunduh: kertas A4/F4 tegak, tanda tangan (centang, bawaan mati), dan **Rekap RAB {tahun}** (satu
workbook: lembar Rekap berisi sub kegiatan · pagu Renaksi · Σ pagu dokumen · Σ RAB · selisih, lalu satu lembar per
dokumen).

## 9. Google Drive

Lewat mesin "Laporan modul di Drive" yang sudah ada (cron `drive-laporan`, penyedia `penyediaRenaksi`):

```
08 Laporan Modul / Rencana Aksi / 2027 /
   Cetak Renaksi 2027.xlsx              (sudah ada)
   Matriks Bulanan 2027.xlsx            (sudah ada)
   Rekap RAB 2027.xlsx                  (baru)
   RAB /
      1.02.05.1.01.0005 Peningkatan Upaya Advokasi Kesehatan.xlsx
      1.02.02.1.02.0001 Operasional Pelayanan Rumah Sakit - Saksi Ahli dan Home Visit.xlsx
```

- Kunci berkas `renaksi:{tahun}:rab:{id}` dan `renaksi:{tahun}:rab-rekap`; jejak = `version` + `updated_at`
  dokumen. Isi yang sama tidak diunggah ulang (sidik isi sudah ditangani mesinnya).
- Draf **ikut disalin** dan namanya diberi "(draf)"; begitu final, berkas yang sama berganti nama. (§14 K4)
- Dokumen dihapus → berkasnya pindah ke `_Dihapus` (perilaku mesin).
- `VERSI_PENYUSUN` Renaksi dinaikkan; keterangan modul di Admin → Drive & Backup (`ISI_MODUL_LAPORAN`) ditambah.
- Tombol **Buka di Drive** (`components/drive/BukaDiDrive.tsx`) di editor dan di daftar, dengan kunci yang
  persis sama dengan penyedia (dijaga uji `test-drive-laporan` H3). Tautan hanya untuk yang berizin Lihat RAB.
- Jalur Simpan RAB **tidak pernah menyentuh Drive** (L84: satu panggilan Google yang lambat tidak boleh menahan
  kunci setahun).

## 10. Tampilan (UI/UX)

Mengikuti `docs/design/DESIGN-SYSTEM.md`: `PrimaButton` (Simpan = primary, Tambah/Buat = purple, Finalisasi dan
Excel = success, Hapus = danger + `DeleteButton`), angka rupiah `JetBrains Mono`, ikon `lucide-react`,
konfirmasi `confirmDialog`, tooltip `data-tooltip`, tema gelap dan terang.

### 10.1 Sidebar

Grup baru **RAB** di antara Data Entry dan Cetak. Angka kecil di sebelahnya = jumlah sub kegiatan yang RAB-nya
melebihi pagu (hilang bila nol).

### 10.2 Daftar RAB (gambar 1)

- Kepala: pemilih tahun (ikut tahun modul), chip babak Murni/Perubahan, tombol **Buat RAB**, **Unduh rekap**,
  **Buka di Drive**.
- Empat kartu angka: pagu Renaksi seluruh sub kegiatan · sudah dirinci di RAB · belum dirinci · sub kegiatan
  yang melebihi pagu.
- Chip saring: Semua · Belum punya RAB · Draf · Final · Melebihi pagu · Yatim.
- Tabel pohon Program › Kegiatan › Sub kegiatan (bisa dilipat, seperti Data Entry). Tiap sub kegiatan: pagu
  Renaksi (per sumber bila ada), batang keterisian, jumlah dokumen, total RAB, selisih. Dokumennya menjorok di
  bawahnya: judul, sumber, pagu dokumen, total, status, penyunting terakhir.
- Satu tombol langkah berikutnya per baris ("Buat RAB" bila belum ada, "Lanjutkan" untuk draf, "Buka" untuk
  final) + menu ⋯ (Salin jadi draf baru, Unduh Excel, Unduh PDF, Hapus).
- Ponsel: kartu per sub kegiatan, tanpa gulir mendatar.

### 10.3 Editor RAB (gambar 2)

- **Kop** (bisa dilipat): program, kegiatan, sub kegiatan (hanya baca, dari Renaksi), judul rangkaian, jenis,
  sumber dana (pilihan = sumber yang ada di pagu sub kegiatan itu), pagu dokumen dengan tombol "Pakai pagu
  Renaksi".
- **Tabel**: kolom No · Uraian · Volume · Satuan · Harga satuan · Jumlah · Keterangan. Baris kelompok berlatar
  dan menampilkan totalnya; rincian menjorok. Tiap baris ber-`memo`, hanya baris yang angkanya bergeser yang
  digambar ulang (L81).
- **Papan ketik seperti Excel**: Enter = rincian baru di bawah, Ctrl+Enter = kelompok baru, Tab antarsel,
  Alt+↑/↓ memindah baris, tempel banyak baris langsung dari Excel (uraian · volume · satuan · harga).
- **Saran**: mengetik uraian memunculkan uraian serupa dari RAB lain beserta satuan dan harga terakhirnya; memilih
  mengisi tiga sel itu. Harga yang berbeda dari harga terakhir uraian yang sama diberi tanda kecil, tidak ditolak.
- **Bilah bawah menempel**: Pagu dokumen · Total RAB · Sisa (hijau pas, amber kurang, merah lebih) · tombol
  Simpan · Finalisasi. Titik "belum tersimpan" dihitung dari isi layar terhadap isi tersimpan (L79b), dan
  meninggalkan halaman ditanya lewat `useIngatkanBelumTersimpan` (didaftarkan di `test-keluar-belum-tersimpan`).
- Peringatan sebaris, bukan dialog: volume 0, harga kosong, rincian di luar kelompok, uraian kembar dalam satu
  kelompok.
- Tombol bantu: **Impor Excel**, **Salin dari RAB lain**, **Urutkan nomor**, **Pratinjau cetak**.
- Dokumen FINAL: seluruh isian hanya baca, spanduk menyebut siapa dan kapan memfinalkan.

### 10.4 Pratinjau cetak dan keluaran (gambar 3)

Panel kanan memperlihatkan lembar seperti hasil unduhan (kop gaya PRIMA, baris Program/Kegiatan/Sub Kegiatan, pagu,
kelompok berlatar, baris JUMLAH). Panel kiri: kertas, bentuk nomor kelompok, tanda tangan Direktur, lalu **Unduh Excel**,
**Unduh PDF**, **Buka di Drive**, dan keterangan kapan terakhir disalin ke Drive.

### 10.5 Impor Excel RAB kantor

**Rancangan terinci sesudah pemilik memberi contoh berkas ada di §16** (berkas e-budgeting ternyata HTML, bukan Excel;
PDF wajib terbaca).

Dua langkah seperti impor Renaksi: pilih berkas → pratinjau (kolom dikenali dari judulnya, kop dibaca untuk
mencocokkan sub kegiatan, baris kelompok dikenali dari latar/tebal/tanpa volume, total berkas dibanding hasil
baca) → **Masukkan ke form**. Pembaca lewat `lib/shared/excel-sel.ts` dan `lib/shared/impor-tabel.ts`; berkas
unduhan PRIMA sendiri harus bisa diimpor balik (uji bolak-balik). Tidak menulis basis data.

## 11. Modul lain yang tersentuh

| Tempat | Perubahan | Tahap |
|---|---|---|
| Admin Panel — Peran, Pusat Akses, Tinjauan | otomatis dari registry; tugas baru ditulis tangan | 1 |
| Jejak Audit, Insiden (pemantau), retensi | jenis `RA_RAB_*` digolongkan | 1 |
| Admin → Pemeriksaan | entri `MIGRASI_WAJIB` | 1 |
| Laporan modul di Drive + "Buka di Drive" | penyedia Renaksi bertambah berkas | 2 |
| RIMA | `module-menus.ts` menyebut menu RAB; provider Renaksi menjawab "sub kegiatan mana yang RAB-nya melebihi pagu" | 3 |
| LKJIP | sumber tabel tertaut baru **Renaksi · RAB** (satu dokumen jadi tabel, bisa di-Perbarui) | 3 |
| E-Anggaran (RKO) | pita pagu Renaksi menambah satu baris baca-saja "RAB: n dokumen, Rp …" | 3 |
| Dashboard | tidak berubah | — |
| PK, IKI, BLUD, BBA, Usulan | tidak berubah | — |

Sengaja **tidak** dikerjakan: mengirim rincian RAB menjadi baris RKO E-Anggaran atau DPA BLUD. Rincian RAB tidak
berkode rekening, dan dua modul itu punya pagar tulisnya sendiri; menyambungnya berarti jalur tulis kedua.

## 12. Uji

- `scripts/test-renaksi-rab.mts`: aturan murni (jumlah, total, banding pagu Murni/Perubahan, penomoran kelompok,
  yatim) + MySQL kotak pasir tahun 2069 (simpan, isi sama tidak menulis, bentrok versi, penurunan drastis,
  final, ganti nama menjalar, hapus sub kegiatan ditolak, balapan Simpan × ganti nama lewat
  `performance_schema.data_lock_waits`).
- `scripts/test-renaksi-rab-cetak.mts`: Excel dan PDF sungguhan dibanding sel-per-sel dengan dua contoh kantor;
  rumus dihitung ulang; impor balik berkas unduhan sendiri.
- Disesuaikan: `test-pusat-kendali-tahap5a` (6 → 7 menu di Tahap 1, 8 saat Finalisasi), pemindai pagar
  menu, `test-drive-laporan` (berkas baru + H3, Tahap 2), `test-keluar-belum-tersimpan`.
- Uji mutasi untuk tiap pagar, dan cek peramban: gelap, terang, 375 px.

## 13. Tahapan

| Tahap | Isi | Migrasi |
|---|---|---|
| 1 | Tabel, daftar, editor (koefisien + kolom rekening), Simpan, izin menu RAB + Admin Panel, audit, penjalaran ganti nama, pagar hapus & impor | ya |
| 2 | Unduh Excel/PDF bentuk kantor, pratinjau, Rekap RAB, salinan Drive + Buka di Drive | tidak |
| 3 | Impor Excel, tempel dari Excel, saran harga, Finalisasi, Salin jadi draf, Duplikasi Tahun ikut RAB | tidak |
| 4 | RIMA, LKJIP tabel tertaut, pita di RKO | tidak |

Tiap tahap berdiri sendiri dan bisa dipasang di server tanpa menunggu tahap berikutnya.

## 14. Keputusan pemilik

Diputuskan 7 Desember 2026:

| No | Pertanyaan | Keputusan |
|---|---|---|
| K1 | Bentuk unduhan | **Digabung**: gaya seragam PRIMA, isi seperti berkas kantor (Program, Kegiatan, Sub Kegiatan, pagu, kolom rincian). Lihat §8. |
| K2 | Satu sub kegiatan boleh banyak dokumen RAB? | Ya. |
| K3 | Tanda tangan | Bawaan tanpa tanda tangan. Bila dicentang: **Direktur saja**, nama/NIP/jabatan dari Master Pejabat PK. Lihat §8. |
| K4 | Draf ikut ke Drive? | Ya, ditandai "(draf)". |
| K5 | Total melebihi pagu | Diperingatkan; yang ditahan hanya Finalisasi. |
| K6 | Siapa boleh menyusun secara bawaan | Semua pemegang akses Renaksi; dipersempit per orang di Pusat Akses. |

| K7 | Asal angka volume | **Koefisien yang menghitung** (lihat §4.8). |
| K8 | Kolom rekening belanja per rincian | **Dibuat**, tidak wajib: dipilih dari Master Akun yang ada **atau diketik sendiri**; lembar "Rekap per rekening" di unduhan; tanpa kirim otomatis ke RKO/DPA (lihat §4.9). "Sementara begini dulu." |

Semua keputusan sudah terjawab; konsep siap dieksekusi per tahap (§13).

## 15. Catatan pelaksanaan Tahap 1 (8 Desember 2026)

**Yang terpasang.** Migrasi `migration-renaksi-rab.sql` (wajib sebelum kodenya dipasang; terdaftar di
`MIGRASI_WAJIB`) · aturan murni `lib/renaksi/rab.ts` · lapis data `lib/data/renaksi-rab.ts` + kait
`lib/data/renaksi-rab-kait.ts` (berkas daun, supaya `rencana-aksi.ts` dan `import-data.ts` bisa memanggilnya tanpa
melingkar) · route `/api/rencana-aksi/rab` · menu izin `rab` + tugas "Penyusun RAB" · audit `RA_RAB_SIMPAN` /
`RA_RAB_HAPUS` · layar `RabPanel.tsx` (daftar) dan `RabEditor.tsx` (satu dokumen) · sidebar "RAB Sub Kegiatan".

**Yang berbeda dari rancangan, dan sebabnya** (rinciannya di bagian masing-masing):
- Keanggotaan kelompok dari urutan baris, tanpa kolom `kelompok` (§4.3).
- Tanpa kolom `kunci_sub` dan indeks uniknya; judul kembar dijaga di bawah kunci tahun (§5).
- Hanya menu izin RAB; menu Finalisasi menyusul bersama fiturnya (§7).
- Kode galat `BARIS_BERKURANG`, bukan `PENURUNAN_DRASTIS` (§6 no. 5).
- Bentrok versi: tawaran muat ulang, belum penggabungan (§6 no. 3).
- Kelompok daftar per Program › Kegiatan (dua baris kepala), bukan pohon tiga tingkat: kegiatan tanpa RAB sendiri
  hanya menambah satu lipatan yang tidak memuat apa pun.

**Ikut dibetulkan di shell Renaksi.** Editor RAB adalah layar pertama di modul ini yang menahan isian di form, jadi
tombol Keluar kini bertanya **sebelum** sesi dimatikan lalu melepas pengingat, dan Menu, Ganti Password, ganti tahun,
serta pindah menu di sidebar ikut bertanya (`bolehTinggalkanHalaman`). Dijaga `test-keluar-belum-tersimpan` (B1, B2,
B2b).

**Ketahuan saat dijalankan, bukan dari kode.**
- `bacaRupiah("1.00")` memulangkan 1: menghapus satu angka dari "1.000" membuat harga seratus rupiah jadi satu rupiah.
  Kini hanya koma yang dibaca sebagai pemisah sen.
- Tombol tambah baris ikut bergulir mendatar bersama tabel (di layar 1024 px tombolnya hilang dari pandangan) —
  dipindah ke luar wadah gulir.
- Angka Total RAB sempat merah padahal rinciannya jauh di bawah pagu (yang berlebih pagu dokumennya); merah kini hanya
  bila rinciannya sendiri melewati pagu, sisanya dijelaskan pita.

**Belum dikerjakan (sengaja, tahap berikutnya).** Unduhan Excel/PDF, pratinjau cetak, salinan Drive (Tahap 2) ·
Finalisasi + menu izinnya, impor Excel, tempel dari Excel, saran uraian/harga, "Salin jadi draf", Duplikasi Tahun
ikut RAB, tanda kode rekening di luar Master Akun, penggabungan bentrok versi, Alt+↑/↓ (Tahap 3) · RIMA provider,
LKJIP tabel tertaut, pita di RKO, angka "melebihi pagu" di sidebar (Tahap 4). Dokumen RAB Perubahan yang babaknya
kemudian dibatalkan tetap ada dan tetap bisa dibuka; membuat yang baru ditolak.

**Uji.** `npx tsx --env-file=.env.local scripts/test-renaksi-rab.mts` (85; bagian B MySQL kotak pasir 2069), 45 uji
mutasi tertangkap — satu celah uji ketahuan dari situ: "larik kosong ditanyakan dulu" hanya diuji pada dokumen ≥ 10
baris, di mana pagar "menyusut" menutupinya; kini diuji juga pada dokumen 7 baris. Diperiksa di peramban pada data
kotak pasir 2044 (akun dummy): buat, isi lewat papan ketik, koefisien, simpan, ditanya saat pindah menu, pita
melebihi pagu, hapus draf, tema gelap dan terang, 375 px.

## 16. Impor RAB — rancangan dari contoh pemilik (8 Desember 2026, belum dieksekusi)

Pemilik memberi tiga berkas contoh dan satu syarat: impor harus menerima berkas dari luar (**termasuk PDF**), bukan
hanya unduhan PRIMA yang diunggah kembali. Salinan contohnya di `docs/referensi/rab/` — **lokal saja**, tidak ikut
repo (memuat rincian anggaran dan NIP).

### 16.1 Yang ditemukan di ketiga contoh

| Berkas | Sub kegiatan | Baris berkode | Rincian | Total |
|---|---|---|---|---|
| Pelayanan dan Penunjang Pelayanan BLUD | `.1.10.0001` | 112 | 28 | 77.145.537.000 |
| Penyediaan Gaji dan Tunjangan ASN | `.1.02.0001` | 62 | 15 | 59.126.735.000 |
| Pengadaan Obat, BHP, BMHP, Vaksin, Makan-Minum | `.1.01.0027` | 8 | 3 | 3.000.000.000 |

- **Berkasnya bukan Excel.** Akhirannya `.xls`, isinya **tabel HTML** (`<table>…`) ekspor e-budgeting provinsi
  "RINCIAN ANGGARAN BELANJA". exceljs tidak bisa membukanya, dan pembaca `.xls` biner pun tidak. Yang dibutuhkan
  pembaca HTML sendiri: teks saja, tanpa menjalankan apa pun dan tanpa mengambil gambar logo yang ditautkan berkasnya.
- **Susunannya seragam di ketiganya:** kop tiga baris, lalu Program · Kegiatan · Indikator Kegiatan · Sub Kegiatan
  (masing-masing "kode - nama"), lalu tabel tujuh kolom: Kode Rekening · Uraian · Alamat (hibah/bansos, kosong) ·
  Volume · Satuan · Harga Satuan · Jumlah. Ditutup baris total dan tanda tangan Direktur.
- **Pohonnya dari kode rekening**, 3 sampai 8 ruas: ruas 3–6 = akun (`5.1.2.1.1.37` Belanja Obat-Obatan), ruas 7 =
  "indikator - komponen", ruas 8 = **rincian** (satu-satunya yang bervolume).
- **Angkanya bersih:** di ke-46 rincian `volume × harga = jumlah` persis; ke-136 baris induk = jumlah anak
  langsungnya; total berkas = jumlah akar. Harga ditulis polos (`300000000`), jumlah bertitik (`2.700.000.000`).
- Lima rincian tanpa satuan. Tidak ada volume berkoma di contoh, tetapi pembaca tetap harus menerimanya.
- **Ini rincian seluruh sub kegiatan**, bukan RAB satu rangkaian kegiatan seperti dua contoh gambar pertama. Jadi
  satu berkas = satu dokumen "RAB utama" sub kegiatannya, dan totalnya memang setara pagunya.

### 16.2 Empat bentuk masukan, satu hasil

| Masukan | Pembaca | Catatan |
|---|---|---|
| HTML ber-akhiran `.xls`/`.html` (e-budgeting) | pembaca HTML baru (`lib/renaksi/rab-baca-html.ts`), teks saja | dikenali dari ISI (`<table`), bukan akhiran |
| PDF digital laporan yang sama | `readGrid` (`lib/renaksi/grid.ts`, pdfjs teks + koordinat) | PDF hasil pindai ditolak, bukan OCR. **Butuh satu contoh PDF** untuk kalibrasi batas kolom |
| `.xlsx` kantor bentuk kelompok → rincian | exceljs lewat `lib/shared/excel-sel.ts` + `impor-tabel.ts` | dua contoh gambar awal |
| Unduhan PRIMA sendiri (Tahap 2) | pembaca `.xlsx` yang sama | bolak-balik wajib identik |

Keempatnya bermuara ke SATU penyusun (`susunRabDariKisi`, murni): kisi sel → kop + baris RAB + laporan baca. Kolom
dikenali dari teks judulnya, bukan letaknya. Hasilnya **hanya mengisi form** (L78); yang menulis tetap tombol Simpan.

### 16.3 Pemetaan berkas e-budgeting ke dokumen RAB

- **Rincian** (ruas 8) → baris RINCIAN: uraian, volume, satuan, harga satuan. `rekening_kode` + `rekening_nama`
  diisi akun 6 ruas di atasnya (`5.1.2.1.1.37` · Belanja Obat-Obatan-Obat), apa adanya sebagai teks.
- **Kelompok** → satu tingkat akun dijadikan baris KELOMPOK (lihat K9). Tingkat akun lain tidak disimpan: totalnya
  bisa dihitung ulang, dan dipakai sebagai **pemeriksaan** (jumlah per akun hasil baca vs angka di berkas).
- Teks ruas 7 ("indikator - komponen") → bagian sesudah " - " masuk `keterangan` rincian (lihat K11).
- Total berkas → `pagu` dokumen, ditawarkan, bisa dikosongkan.
- Kode Master Akun BLUD berbentuk lain (`5.1.02.99.99.9999.01.01.0037`), jadi kode dari berkas **tidak dipetakan** ke
  Master; ia disimpan sebagai teks. Saran Master tetap tersedia saat menyunting.

### 16.4 Mencocokkan sub kegiatan

Kop berkas dibandingkan dengan Renaksi tahun yang dibuka: nama sesudah awalan "kode - " dibuang dan penanda matriks
(bintang) dibuang (`lib/shared/nama-resmi.ts`). Kode menjadi penguat: `.1.10.0001` = akhiran `X.XX.01.1.10.0001` di
`rencana_aksi.kode`. Ketiga contoh cocok dengan Renaksi 2026 lewat kedua cara.

- Impor dibuka dari **dalam dokumen**: sub kegiatan dokumen itu yang jadi patokan. Kop berkas menyebut sub kegiatan
  lain → peringatan merah + harus dinyatakan sengaja; tidak pernah memindah dokumen ke sub kegiatan lain.
- Impor dari **daftar** (tombol baru "Impor berkas"): sub kegiatan dicari dari kop; ketemu satu → modal Buat RAB
  terisi; tidak ketemu atau lebih dari satu → pemakai memilih.

### 16.5 Pratinjau dan pagar

- Dua langkah seperti impor Renaksi: pilih berkas → pratinjau (sub kegiatan yang terbaca, jumlah rincian, total
  berkas vs total hasil baca, baris yang dilewati dan sebabnya) → **Masukkan ke form**.
- Mengganti isi dokumen yang sudah berisi ditanya dulu dan menyebut jumlah baris yang hilang dari layar.
- Selisih total berkas vs hasil baca ≠ 0 → ditampilkan merah; tombol Masukkan tetap ada (berkas bisa memang salah),
  tetapi selisihnya ikut tertulis di audit.
- Masukan tak tepercaya: ukuran ≤ 2 MB, ≤ 2.000 baris tabel, ≤ 40 lembar (L67), hasil ≤ 500 baris RAB
  (`BATAS_BARIS_RAB`); HTML dibaca sebagai teks (tanpa DOM, tanpa skrip, tanpa mengambil tautan).
- Route `POST /api/rencana-aksi/rab/impor` = **pembaca saja** (izin Ubah menu RAB, batas laju, audit `RA_RAB_IMPOR`);
  tidak menulis basis data.

### 16.6 Uji

`scripts/test-renaksi-rab-impor.mts [folder contoh]`: kisi HTML buatan (rowspan/colspan, entitas, angka bertitik dan
berkoma) + kalibrasi tiga berkas pemilik bila foldernya diberikan — jumlah rincian 28/15/3, total persis, tiap akun
= jumlah anaknya. Bolak-balik unduhan PRIMA menunggu Tahap 2. Uji mutasi untuk tiap pagar.

### 16.7 Yang perlu diputuskan pemilik

| No | Pertanyaan | Saran |
|---|---|---|
| K9 | Akun tingkat berapa yang jadi **Kelompok**? | Ruas 4 (jenis: Belanja Gaji dan Tunjangan ASN, Belanja Barang, Belanja Jasa). Contoh BLUD jadi 6 kelompok / 28 rincian; ruas 6 membuat 28 kelompok berisi satu rincian. Bisa dipilih ulang di pratinjau. |
| K10 | Contoh **PDF** | Mohon satu berkas PDF dari e-budgeting yang sama; tanpa itu pembaca PDF tidak bisa dikalibrasi. |
| K11 | Teks "indikator - komponen" (ruas 7) | Komponennya masuk kolom keterangan; indikatornya dibuang (sudah ada di Renaksi). |
| K12 | Urutan kerja | Impor (bagian Tahap 3) dikerjakan lebih dulu dari unduhan (Tahap 2)? Bolak-balik unduhan baru bisa diuji sesudah Tahap 2 ada. |

### 16.8 Versi `.xlsx` dari pemilik (8 Desember 2026)

Pemilik menyimpan ulang ketiga contoh sebagai Excel sungguhan (`1.xlsx`, `2.xlsx`, `3.xlsx`, salinan di
`docs/referensi/rab/`). Dibaca exceljs tanpa masalah dan hasilnya **identik** dengan versi HTML: 112/62/8 baris
berkode, 28/15/3 rincian, volume × harga = jumlah di semuanya, tiap induk = jumlah anaknya, total 77.145.537.000 /
59.126.735.000 / 3.000.000.000. Satu lembar, 22 sel gabungan (kop dan judul kolom dua baris), tanpa rumus; kode
rekening tetap teks, volume/harga/jumlah angka.

Akibatnya untuk rancangan: pembaca `.xlsx` cukup untuk berkas ini, dan pembaca HTML turun dari "wajib" menjadi
"kemudahan" (melewati langkah Simpan Sebagai, dan menghindari Excel yang di setelan tertentu membaca kode seperti
`5.1.2` sebagai tanggal). Saran: tetap dibuat, karena penyusunnya satu dan pembaca HTML-nya kecil. Keputusan K9, K11,
K12 **tidak berubah** — ketiganya soal isi, bukan bentuk berkas. K10 (contoh PDF) tetap dibutuhkan selama PDF wajib
terbaca.

### 16.9 Contoh PDF dan jawaban pemilik (8 Desember 2026, sore)

**PDF.** Pemilik menyertakan `1.pdf`, `2.pdf`, `3.pdf` (7, 4, 2 halaman, A4 mendatar; salinan di `docs/referensi/rab/`).
Ketiganya PDF digital — teksnya terbaca, bukan hasil pindai.

- Pembaca PDF umum yang sudah ada (`readGrid`) **tidak cukup**: kode rekening dicetak sebaris sendiri, 6–7 poin di
  atas uraiannya, jadi satu baris tabel pecah jadi dua; uraian panjang turun sampai empat baris; dan batas kolom
  hasil histogram berubah antarberkas (7 kolom di `3.pdf`, 13 di `1.pdf`).
- Yang dibutuhkan perakit khusus berjangkar **kode rekening**: tiap kode di tepi kiri (selalu x yang sama) membuka
  satu rekaman; semua teks sampai kode berikutnya miliknya; kolom ditentukan dari letak judul kolom (angka rata kanan
  memakai tepi kanannya). Rekaman yang menyeberang halaman terbaca apa adanya — kepala tabel tidak diulang.
- Angka di PDF memakai **koma** sebagai pemisah ribuan (`3,000,000,000`), di HTML/Excel titik atau polos. Pembaca
  angka wajib menerima keduanya.
- Purwarupa (di luar repo) atas ketiga PDF: 112/62/8 rekaman, kedalaman kode sama persis dengan Excel, total akar
  77.145.537.000 / 59.126.735.000 / 3.000.000.000. Rincian yang `volume × harga = jumlah`: 27/28, 14/15, 2/3 — satu
  yang meleset di tiap berkas adalah rincian **terakhir**, yang ikut menelan baris total di bawahnya. Sebabnya
  diketahui (ekor belum dipotong di purwarupa) dan itu jadi butir uji pertama pembaca aslinya.

**K9 — Kelompok.** Pemilik bertanya kenapa ruas 4 dan mengingatkan Belanja Modal. Contoh berkas BLUD (28 rincian):

| Kelompok menurut | Jumlah kelompok | Hasilnya |
|---|---|---|
| Ruas 3 | 4 | Belanja Pegawai menumpuk 25 rincian; tiga lainnya satu-satu |
| Ruas 4 | 6 | Gaji dan Tunjangan ASN 21 · Tambahan Penghasilan ASN 3 · Pegawai BLUD 1 · Barang dan Jasa BLUD 1 · Modal Peralatan dan Mesin BLUD 1 · Modal Aset Lainnya BLUD 1 |
| Ruas 5 | 18 | 8 kelompok hanya berisi satu rincian, sisanya dua |
| Ruas 6 | 28 | semua kelompok berisi tepat satu rincian |
| **Komponen** (teks ruas 7 sesudah " - ") | 7 | Gaji dan Tunjangan ASN (PNS) · (PPPK) · Tambahan Penghasilan ASN (PNS) · Belanja Pegawai BLUD · Barang dan Jasa BLUD · Modal Peralatan dan Mesin BLUD · Modal Aset Lainnya BLUD |

Ruas 4 dipilih sebagai jalan tengah: ruas 3 terlalu kasar, ruas 5–6 memecah sampai tiap kelompok berisi satu baris.
Sesudah membaca teks ruas 7, **komponen** ternyata pilihan yang lebih baik lagi: itu pengelompokan yang ditulis
perencana sendiri di e-budgeting, memisahkan PNS dari PPPK, dan sejenis dengan kelompok di RAB kantor ("Media
Promosi Kesehatan"). **Usul yang diperbarui: bawaan = komponen; ruas 3/4/5 bisa dipilih di pratinjau; komponen
kosong → jatuh ke ruas 4.** Belanja Modal (5.2.2, 5.2.6) menjadi kelompok sendiri di semua pilihan, dan kode
rekeningnya ikut tersimpan di tiap rincian. Rincian satu komponen dikumpulkan (di berkas urutannya menurut kode, PNS
dan PPPK berselang-seling).

**K11 — teks indikator.** Pemilik bertanya kenapa dibuang. Alasan awal: di contoh BLUD bagian indikatornya sama persis
di ke-28 baris dan sama dengan indikator di kop, jadi menulisnya 28 kali tidak menambah keterangan. Tetapi contoh
Obat punya **dua** indikator di kop — di berkas seperti itu teksnya memberi tahu rincian ini untuk indikator mana.
**Usul yang diperbarui: tidak ada yang dibuang.** Komponen menjadi nama kelompok dan indikatornya ditulis sekali di
kolom keterangan baris kelompok itu. Bila pengelompokan dipilih menurut ruas, komponen masuk keterangan rincian dan
indikator ikut hanya bila berkasnya memuat lebih dari satu indikator.

**K12 — urutan** ("sesuai saran"): (1) penggabungan bentrok + balapan + Finalisasi + pagar batal babak Perubahan
(mengokohkan yang sudah terpasang; satu migrasi), (2) impor Excel/HTML/PDF, (3) unduhan Excel/PDF dan Drive, lalu uji
bolak-balik unduhan.

**K13** disetujui (pembatalan babak Perubahan ditolak bila ada RAB Perubahan). **K14** disetujui (Finalisasi ikut).

## 17. Bentrok simpan digabung + balapan (rancangan, belum dieksekusi)

Permintaan pemilik 8 Desember: penggabungan saat dua orang menyimpan dokumen yang sama **perlu**, dan balapan dari
segala skenario harus dijaga dan diuji.

### 17.1 Kenapa Tahap 1 belum bisa menggabung

Menggabung butuh tahu "baris ini di layar saya = baris itu di server". Baris RAB sekarang **tidak punya identitas**:
Simpan menghapus lalu menulis ulang semuanya, dan `id` barisnya berganti tiap simpan. Tanpa identitas, dua orang
yang menyisipkan baris di tempat berbeda tidak bisa dibedakan dari satu orang yang mengubah banyak baris.

### 17.2 Rancangan penggabungan

- **Identitas baris**: kolom baru `renaksi_rab_baris.uid` (`CHAR(12)`, acak, dibuat saat baris lahir — di layar untuk
  baris baru, di server untuk yang datang tanpa `uid`). Dipertahankan lewat semua simpanan. Migrasi baru
  `migration-renaksi-rab-uid.sql` (**wajib sebelum kodenya dipasang**; baris lama diisi saat migrasi). Unik per dokumen.
- **Tiga sisi** (pola `gabungBentrok` Realisasi E-Anggaran, aturan MURNI `lib/renaksi/rab-gabung.ts`): *asal* = isi saat
  dokumen dimuat, *saya* = isi layar, *mereka* = isi terbaru dari server.

| Keadaan satu baris (per `uid`) | Hasil |
|---|---|
| Hanya saya yang mengubah | punya saya |
| Hanya mereka yang mengubah | punya mereka |
| Dua-duanya mengubah, kolom berbeda | digabung per kolom |
| Dua-duanya mengubah kolom yang sama, isinya sama | dipakai |
| Dua-duanya mengubah kolom yang sama, isinya beda | **ditanyakan**: "Pakai punya saya / Pakai yang tersimpan" |
| Saya mengubah, mereka menghapus (atau sebaliknya) | **ditanyakan**: pertahankan atau buang |
| Baris baru dari saya / dari mereka | dua-duanya dipertahankan |

- Urutan: urutan *mereka* yang jadi rangka; baris baru saya disisipkan sesudah baris yang dulu mendahuluinya (atau di
  ujung bila baris itu sudah tidak ada). Pemindahan baris yang bertabrakan = urutan mereka menang, disebut di ringkasan.
- Koefisien satu baris diperlakukan satu kolom utuh (per faktor melahirkan "240 orang × 5 kali" yang tidak diketik siapa pun).
- Kop (judul, sumber, pagu, catatan) digabung per isian dengan aturan yang sama.
- **Tidak menyimpan otomatis** (L78): hasil gabungan masuk ke layar, angka kunci diambil dari muatan terbaru itu
  (L77), ringkasannya disebut ("3 baris dari Anda, 5 baris dari {nama}, 1 ditanyakan"), lalu pemakai menekan Simpan.
  Tanda "belum tersimpan" menyala karena memang belum.
- Nama dan jam penyimpan terakhir disebut di dialog. Angka kunci `0` atau penyimpan = diri sendiri tidak menuduh
  "orang lain" (tab kedua milik sendiri).
- Dokumen yang ternyata sudah **dihapus** orang lain: ketikan tidak dibuang; ditawarkan "Buat lagi sebagai dokumen
  baru" (lewat jalur Buat yang ada) atau kembali ke daftar.
- Dokumen yang sudah **FINAL** oleh orang lain: tidak ada penggabungan; layar menjadi hanya baca dan menyebut siapa.

### 17.3 Peta balapan

Semua jalur tulis RAB dan semua jalur tulis Renaksi yang menyentuh nama/keberadaan sub kegiatan memegang
`kunciTahunRenaksi` sebagai perintah pertama, jadi mereka **antre satu-satu per tahun**; dokumennya dikunci
`FOR UPDATE` dan angka kuncinya dibandingkan di bawah kunci. Urutan kunci selalu tahun → dokumen, tanpa jalur
sebaliknya, jadi tidak ada kebuntuan.

| No | Dua kejadian berbarengan | Hasil yang dijamin | Keadaan sekarang |
|---|---|---|---|
| R1 | Simpan × Simpan, dokumen sama | satu menang, satunya 409 → digabung (§17.2) | dijaga; diuji berurutan saja |
| R2 | Simpan × Hapus dokumen | hapus dulu → simpan 404; simpan dulu → hapus 409 | dijaga; diuji berurutan |
| R3 | Buat × Buat, sub kegiatan + jenis + judul sama | yang kedua "judul kembar" | dijaga oleh kunci tahun saja (tanpa indeks unik); belum diuji berbarengan |
| R4 | Simpan RAB × ganti nama sub kegiatan/kegiatan/program | nama baru bertahan, simpanan tetap masuk | dijaga; diuji berurutan |
| R5 | Buat RAB × hapus indikator terakhir sub kegiatannya | salah satu ditolak (`SUB_TIDAK_ADA` atau `MASIH_PUNYA_RAB`), tidak pernah lahir yatim | dijaga; **belum diuji** |
| R6 | Buat RAB × Impor Renaksi yang membuang sub kegiatannya | impor ditolak, atau Buat ditolak | dijaga; **belum diuji** |
| R7 | Buat RAB Perubahan × batalkan babak Perubahan | **celah**: pembatalan tidak melihat dokumen RAB Perubahan, jadi dokumennya tertinggal tanpa babak | perlu keputusan (K13) |
| R8 | Finalisasi × Simpan (begitu Finalisasi ada) | simpanan basi ditolak `RAB_FINAL`, tidak pernah mengubah dokumen final | dirancang bersama Finalisasi |
| R9 | Klik Simpan dua kali cepat (satu orang) | hanya satu permintaan terkirim | dijaga: tombol dimatikan sebelum permintaan pertama berangkat (React membilas state klik seketika); **belum diuji di peramban** |
| R10 | Klik "Buat dan isi" atau Enter dua kali cepat | hanya satu dokumen lahir | dijaga dengan cara yang sama; **belum diuji di peramban** |
| R11 | Jawaban muat dokumen datang terlambat (buka A lalu cepat buka B) | jawaban A dibuang | dijaga (`AbortController` + `key`) |
| R12 | Pagu Renaksi berubah selagi editor terbuka | hanya tampilan pembanding yang basi; data tidak rusak | dimuat ulang saat kembali ke daftar; di editor belum |
| R13 | Izin dicabut / modul dibekukan / sesi berakhir selagi mengetik | Simpan ditolak dengan sebabnya, ketikan tetap di layar | dijaga server; pesan di layar belum dibedakan |
| R14 | Duplikasi Tahun × Buat RAB di tahun tujuan | antre di kunci tahun tujuan | dijaga; RAB belum ikut disalin (Tahap 3) |

### 17.4 Uji

`scripts/test-renaksi-rab-balapan.mts` (kotak pasir 2068): tiap baris R1–R8 diputar **berbarengan sungguhan** dan
deterministik — koneksi uji memegang kunci tahun, jalur yang diuji dibuktikan menunggu lewat
`performance_schema.data_lock_waits` (dihitung per transaksi penunggu), lalu dilepas dalam dua urutan. Mutan "tanpa
kunci tahun" wajib jebol. `scripts/test-renaksi-rab-gabung.mts`: tabel §17.2 baris demi baris + dokumen acak (hasil
gabungan dua sisi yang tidak bertabrakan = sama dari arah mana pun). Layar: dua tab di peramban.

### 17.5 Yang perlu diputuskan

| No | Pertanyaan | Saran |
|---|---|---|
| K13 | Membatalkan babak Perubahan saat sudah ada dokumen RAB Perubahan | **Ditolak** dengan menyebut jumlah dokumennya ("hapus dulu RAB Perubahan-nya") — sama dengan aturan pembatalan sekarang yang menolak bila pagu Perubahan sudah diisi. |
| K14 | Finalisasi ikut dikerjakan di tahap ini? | Ya: balapan R8 dan "dokumen sudah final oleh orang lain" paling masuk akal dirancang dan diuji bersama penggabungan. |

## 18. Catatan pelaksanaan: dokumen bertingkat, penggabungan, Finalisasi, balapan (8 Desember 2026)

Migrasi baru `migration-renaksi-rab-uid-tingkat.sql` — **wajib dijalankan sebelum kodenya dipasang, sesudah**
`migration-renaksi-rab.sql` (terdaftar di `MIGRASI_WAJIB`): kolom `renaksi_rab_baris.uid` + `tingkat` dan indeks unik
`(rab_id, uid)`.

**Dokumen bertingkat (keputusan pemilik: "dua-duanya").** Satu model untuk RAB kantor dua tingkat dan Rincian
Anggaran Belanja e-budgeting yang berlapis: baris KELOMPOK punya `tingkat` (1–8), rincian milik kelompok terdekat di
atasnya, kelompok bertingkat t anak kelompok terdekat di atasnya yang tingkatnya lebih kecil. `kelompokkanRab`
memulangkan nomor (`A`, `A.1`, `A.1.2`), induk, rincian langsung, dan jumlah yang memuat seluruh kelompok di bawahnya.
Tingkat yang melompat **dirapikan, bukan ditolak** (`rapikanTingkat`, dipanggil server sebelum menulis): menghapus atau
menggeser satu kelompok menggeser batas kelompok di bawahnya, dan menolak Simpan karena itu hanya menyusahkan. Dokumen
lama tidak berubah — semua kelompoknya tingkat 1. Batas baris naik ke 2.000. Di editor: tombol keluarkan / jadikan
anak pada baris kelompok, isi menjorok mengikuti tingkat. **Sakelar tampilan Ringkas / Lengkap belum ada**: ia baru
berguna begitu dokumen berlapis masuk lewat impor, dan ikut dikerjakan bersama impor dan unduhan.

**Identitas baris.** `uid` 12 huruf (a–z, 0–9), dibuat layar untuk baris baru (`getRandomValues` — `randomUUID` tidak
ada di peramban tanpa HTTPS), diberi server untuk baris yang datang tanpa identitas atau kembar (`pastikanUid`),
bertahan lintas simpanan, dan **tidak ikut** `sidikRab` (identitas bukan isi).

**Penggabungan** (`lib/renaksi/rab-gabung.ts`, murni) berjalan seperti §17.2, dengan tiga hal yang baru jelas saat
ditulis:
- Urutan: rangkanya dari pihak yang **mengubah** urutan; kalau dua-duanya, versi tersimpan yang menang dan itu disebut
  di ringkasan. Baris baru di ekor daftar tetap di ekor; selebihnya menempel sesudah baris yang mendahuluinya.
- Tingkat dibandingkan **apa adanya**, baru hasil akhirnya dirapikan. Versi pertama merapikan ketiga sisi dulu, dan uji
  dokumen acak menangkapnya: menghapus satu kelompok membuat kelompok di bawahnya — yang tidak disentuh siapa pun —
  terbaca "diubah", lalu ditanyakan atau malah dihidupkan lagi.
- Dialog bentrok tanpa pilihan bawaan: tombolnya mati sampai tiap tempat dipilih (ada "Semua punya saya" / "Semua yang
  tersimpan").

Yang menulis isi dokumen tetap satu pintu (`kirim` di editor): Simpan, dan "Buat lagi" untuk dokumen yang sudah dihapus
orang lain — yang terakhir memang menulis, dan dialognya mengatakan begitu.

**Finalisasi.** Menu izin `rab-final` (bawaan Ubah, bisa dipersempit) + tugas "Penyusun & Pengesah RAB"; Renaksi kini
8 menu. `finalkanRab` menolak: angka kunci basi, dokumen tanpa rincian, rincian yang jumlahnya belum bisa dihitung,
total melebihi pagu dokumen, dan dokumen yatim. Total di bawah pagu boleh; dialognya menyebut sisanya. Tombolnya mati
selama ada perubahan belum tersimpan — yang difinalkan harus isi yang sudah tersimpan. `updated_at` tidak digeser
(finalisasi bukan suntingan), versi naik satu sehingga tab lama tidak bisa menulis. Buka kembali: `DELETE …/rab/final`,
lantai `PERAN_PEMBATAL_FINAL` + izin Ubah Finalisasi + alasan ≥ 10 huruf, terdaftar di `WEWENANG_KHUSUS`. Dokumen final
tidak bisa dihapus; dibuka kembali dulu. Ganti nama sub kegiatan tetap menjalar ke dokumen final — nama adalah
identitasnya, bukan isinya. Audit `RA_RAB_FINAL` / `RA_RAB_BUKA`.

**K13.** Membatalkan babak Perubahan ditolak selama ada dokumen RAB Perubahan (`RAB_PERUBAHAN_ADA`).

**Peta balapan §17.3 sesudah tahap ini.** R1–R8 diuji berbarengan sungguhan dalam dua urutan
(`test-renaksi-rab-balapan.mts`): tiap pasangan dibuktikan antre di kunci tahun, lalu hasilnya diperiksa. R9–R10 (klik
ganda) tetap hanya dijaga React, belum diuji di peramban. R12 (pagu Renaksi berubah selagi editor terbuka) dan R13
(pesan saat izin dicabut / sesi berakhir) belum disentuh.

**Uji.** `test-renaksi-rab.mts` (114; bagian B kotak pasir 2069) · `test-renaksi-rab-gabung.mts` (40; 300 dokumen acak:
dua pihak mengubah baris berbeda → nol pertanyaan, isi sama dari arah mana pun, tidak ada yang hilang) ·
`test-renaksi-rab-balapan.mts` (23; kotak pasir 2068). 48 uji mutasi tertangkap. Di peramban (kotak pasir 2044, akun
dummy): pohon A / A.1 / A.2 / B dengan jumlah naik ke induk, tombol tingkat, gabung tanpa tabrakan, gabung dengan
dialog, Finalkan, Buka kembali, tema terang, 375 px.

## 19. Catatan pelaksanaan: impor berkas, tampilan Ringkas / Lengkap, sisa peta balapan (8 Desember 2026)

Nol migrasi. Satu route baru (`POST /api/rencana-aksi/rab/impor`) — **pembaca saja**.

**Impor berkas.** Tiga pembaca, satu penyusun (§16.2):

| Berkas | Dikenali dari | Pembaca | Gaya angka |
|---|---|---|---|
| Excel `.xlsx` | byte awal `PK` | exceljs lewat `sheetToGrid` (pembaca sel bersama), lembar yang paling menyerupai tabel rincian | angka mesin |
| Ekspor e-budgeting ber-akhiran `.xls` | isinya tabel HTML | `kisiDariHtml` (rowspan/colspan per tabel, tag dibuang) | Indonesia |
| PDF digital | `%PDF-` | pdfjs, tiap kode rekening di tepi kiri membuka satu rekaman | Inggris |

Jenis ditentukan dari **isi**, bukan akhiran nama. `.xls` biner lama dan PDF hasil pindai ditolak dengan jalan keluarnya
(simpan sebagai `.xlsx`; unggah PDF asli). Batas: 5 MB, 60 halaman PDF, kisi 3.000 × 60.

Ketiganya bermuara di `susunRabDariKisi` (`lib/renaksi/rab-impor.ts`, murni) yang mengenali dua bentuk:
- **e-budgeting** (ada kolom Kode Rekening): tingkat kelompok = kedalaman kode, rincian = baris bervolume atau berharga,
  rekening rincian = akun enam ruas terdekat di atasnya (disimpan sebagai teks), baris "indikator - komponen" dipecah —
  komponennya jadi nama kelompok, indikatornya masuk keterangan kelompok, kolom Alamat masuk keterangan rincian. Tidak
  ada yang dibuang.
- **umum** (RAB kantor): kelompok = baris tanpa volume dan harga, tingkat dari nomornya (`A` = 1, `A.1` = 2), koefisien
  "240 orang x 3 kali" dibaca dan menghitung volume.

Angka berkas yang tidak cocok **disebut, tidak dibetulkan diam-diam**: volume × harga ≠ jumlah, jumlah kelompok ≠ isinya,
total berkas ≠ hasil baca. Sub kegiatan di kop dicocokkan dengan dokumen (`cocokSubKegiatan`: kode dan bintang penanda
dibuang dulu) — sama / berbeda / berkas tidak menyebutnya; berbeda = tombol Masukkan mati sampai dicentang "tetap
masukkan".

Modalnya **berhenti di form** (L78): isi berkas mengganti isi layar (ditanya dulu bila layar berisi), tiap baris diberi
`uid` baru, sasaran dan angka kunci tidak disentuh, yang menulis tetap tombol Simpan. Route-nya tidak mengimpor lapis
data RAB sama sekali; izinnya Ubah menu `rab`; audit `RA_RAB_IMPOR`.

**Yang berbeda dari rancangan §16.**
- Impor selalu membawa **seluruh tingkat**. "Ringkas" bukan pilihan saat impor, melainkan pilihan tampilan — membuang
  tingkat saat masuk berarti unduhan tidak bisa lagi menyamai berkas asalnya.
- Impor hanya dari **dalam editor** (dokumen dibuat dulu). "Impor jadi dokumen baru" dari daftar: lihat §23.1.
- PDF yang dibaca hanya bentuk e-budgeting (berjangkar kode rekening). PDF RAB kantor bentuk umum belum.

**Tampilan Ringkas / Lengkap.** `lipatRab(baris, tampilan)` di `lib/renaksi/rab.ts` — melipat **tanpa mengubah isi**:
"kelompok terdekat" menampilkan hanya kelompok yang langsung memegang rincian (dinomori ulang A, B, C; jumlahnya rincian
langsungnya), "tingkat N" menampilkan kelompok sampai tingkat N dengan jumlah termasuk anak kelompoknya. Pilihan hanya
muncul bila dokumen punya lebih dari satu tingkat, tidak diingat, dan di tampilan ringkas susunan dikunci (tombol
tambah, hapus, naik-turun, Impor, dan Enter mati) — susunan diubah di Lengkap. Unduhan belum mengikuti sakelar ini
karena unduhannya sendiri belum ada.

**Sisa peta balapan §17.3.**
- **R9–R10 (klik ganda) — §18 keliru menyebutnya "dijaga React".** Dicoba di peramban: tiga tekanan Simpan beruntun
  mengirim **tiga** PUT; yang kedua dan ketiga pulang 409 atas simpanan sendiri lalu masuk jalur gabung. Tombol yang
  dimatikan lewat state baru berlaku sesudah render berikutnya. Kini `simpan` dijaga ref (`sedangKirim`), dipasang
  sebelum kirim dan dilepas di `finally`; percobaan yang sama mengirim satu PUT.
- **R12 (pagu Renaksi berubah selagi editor terbuka):** pagu dimuat ulang saat dokumen dibuka, sesudah tiap simpan, dan
  saat tab kembali dilihat (paling sering 30 detik sekali).
- **Simpanan dari tab sendiri** tidak lagi disebut "orang lain": "dari simpanan Anda di tab atau perangkat lain".
- **R13:** sesi berakhir (401) punya kalimat sendiri dan isian di layar tidak dibuang. Izin dicabut selagi editor
  terbuka masih menampilkan kalimat server apa adanya.

**Uji.** `npx tsx scripts/test-renaksi-rab-impor.mts [folder-contoh]` (68): angka tiga gaya, HTML, penyusun dua bentuk,
Excel / HTML / PDF **buatan uji** yang wajib terbaca identik, tampilan ringkas (300 dokumen acak), sambungan route dan
layar. Bagian K (kalibrasi) hanya jalan bila folder contoh ada — bawaan `docs/referensi/rab`, **tidak ikut repo**:
kesembilan berkas pemilik terbaca (28 / 15 / 3 rincian; total 77.145.537.000 / 59.126.735.000 / 3.000.000.000; nol
peringatan) dan tiap dokumen identik di tiga bentuknya. 37 uji mutasi: 36 tertangkap, satu lolos (baris total PDF menelan
tanda tangan — berkas pemilik kebetulan tidak punya teks di kolom itu) lalu ditutup dengan PDF buatan uji.

Di peramban (kotak pasir 2044, akun dummy, berkas uji disisipkan ke `input[type=file]`): impor berkas berlapis lima
tingkat → form, sub kegiatan berbeda + selisih total, tanya sebelum mengganti isi layar, Ringkas ⇄ Lengkap, tiga klik
Simpan, bentrok dari tab sendiri, pagu disegarkan sesudah simpan, dokumen dihapus dari luar → "Buat lagi", akun yang
izinnya hanya Lihat (semua isian mati; PUT, impor, final, hapus dijawab 403 `MENU_BACA_SAJA`), tema terang, 375 px.

**Belum.** Unduhan Excel / PDF + salinan Drive (dan sakelar Ringkas / Lengkap di unduhan) — dikerjakan di §20. Impor
jadi dokumen baru dari daftar, saran harga dari RAB lain, tanda kode rekening di luar Master Akun.

## 20. Catatan pelaksanaan Tahap 2: unduhan Excel / PDF, Rekap RAB, salinan Drive (8 Desember 2026)

Nol migrasi, nol route baru (dua mode GET di route RAB: `?semua=1` dan `?direktur=1`, keduanya di balik izin Lihat menu
RAB).

**Tiga hal yang di §8 "belum dibuktikan".** (b) kepala dua tingkat dan (c) baris kelompok berlatar sudah didukung
penulis bersama. (a) baris identitas belum — jadi yang diperluas penulis bersamanya, bukan RAB yang membuat gaya kedua:
`DokTabel.identitas` (`lib/shared/tabel-dokumen.ts`, digambar `identitasExcel` / `identitasPdf` di `gaya-dokumen.ts`).
Baris identitas duduk di antara garis kop dan kepala tabel, dan menggeser kepala ke bawah sebanyak jumlahnya + satu baris
jeda. Dokumen tanpa `identitas` tidak berubah: kepala tetap di baris 7.

**Susunan** (`lib/renaksi/rab-cetak.ts`, murni — satu `susunRab` untuk Excel, PDF, dan salinan Drive):

```
RENCANA ANGGARAN BIAYA KEGIATAN · RSJD … · TAHUN ANGGARAN 2027 [- PERUBAHAN] · [DRAF - belum difinalkan]
Program : …   Kegiatan : …   Sub Kegiatan : kode - nama   [Rangkaian : …]   [Sumber Dana : …]   [Pagu Anggaran : Rp …]
NO · URAIAN KEGIATAN · [KOEFISIEN] · RINCIAN (VOLUME · SATUAN · HARGA SATUAN) · JUMLAH · TOTAL · [REKENING BELANJA] · [KETERANGAN]
```

- Kelompok membawa jumlahnya di kolom TOTAL, rincian di kolom JUMLAH, baris penutup `JUMLAH` menjumlah seluruh dokumen.
  Kelompok bernomor `A`, `A.1`; rincian bernomor urut di dalam kelompoknya.
- Judul kolomnya **URAIAN KEGIATAN**, bukan "KEGIATAN" seperti §8: pembaca impor mengenali kolom dari kata "Uraian",
  dan "Kegiatan" sendirian bertabrakan dengan baris kop "Kegiatan : …" (alasan alias itu dibuang di §19).
- Kolom Koefisien, Rekening Belanja, dan Keterangan hanya ditawarkan dan dicetak bila memang ada isinya.
- Tampilan Ringkas memakai `lipatRab` yang sama dengan layar. Bintang penanda matriks dibuang dari nama.
- Kertas A4 atau F4. Tegak; **mendatar sendiri bila kolomnya lebih dari delapan** (§8 menulis "tegak" saja — sepuluh
  kolom di kertas tegak tidak terbaca).

**Rumus hidup** dipasang `pasangRumus` (`lib/renaksi/rab-ekspor.ts`) di atas angka yang sudah ditulis: jumlah rincian
`=ROUND(volume × harga, 0)`, jumlah kelompok dan baris penutup `=SUM` kolom JUMLAH pada rentang isinya (bukan "SUM atas
total kelompok" seperti §8 — rincian yang berdiri sebelum kelompok pertama akan terlewat). Rincian yang belum punya
volume atau harga ditulis kosong, tanpa rumus, dan disebut di catatan bawah tabel.

**Tanda tangan.** Bawaan tanpa. Bila dicentang: Direktur tahun itu dari Master Pejabat PK, lewat `direkturPk(tahun)` —
unit akar Master Unit, tahun itu saja, satu baris. Belum diisi → layar menyebutnya dan tanda tangan tidak dicetak.

**Berkas.** Excel per dokumen = lembar `RAB` (+ `Rekap per rekening` bila ada rincian berekening). PDF = tabel yang sama
(+ halaman rekap rekening). **Rekap RAB {tahun}** = lembar `Rekap` (tiap sub kegiatan: pagu Renaksi · pagu dokumen ·
total RAB · sisa, lalu dokumennya; RAB Murni dibanding pagu Murni, RAB Perubahan dibanding pagu berlaku; baris JUMLAH
hanya babak Murni) + satu lembar per dokumen.

**Unduhan bisa dimasukkan lagi.** Excel unduhan terbaca balik identik lewat "Impor berkas" — tingkat, koefisien,
rekening, keterangan, dan rincian yang belum lengkap. Untuk itu pembaca impor diperluas:
- kolom **Total** terpisah dari Jumlah (jumlah kelompok dan baris penutup dibaca dari Total, lalu diperiksa);
- kolom **Rekening Belanja** ("kode - nama", kode saja, atau nama saja);
- kop **satu sel** "Sub Kegiatan : kode - nama" (dulu hanya label dan nilai di sel terpisah);
- di berkas yang menomori kelompok dengan huruf dan **semua** rincian dengan angka, baris bernomor angka tanpa volume dan
  harga = rincian yang belum lengkap. Berkas kantor "A → 1 → rincian tak bernomor" tidak berubah bacaannya.
- Koefisien ditulis ke berkas **tanpa pemisah ribuan** ("1250 orang × 2,5 kali"): "1.250" terbaca 1,25 saat diimpor.

PDF unduhan PRIMA tidak untuk diimpor; pembaca menolaknya dengan kalimat.

**Salinan Drive** (penyedia Renaksi, mesin "Laporan modul di Drive"):

```
08 Laporan Modul / Rencana Aksi / 2027 /
   Rekap RAB 2027.xlsx                                       renaksi:2027:rab-rekap
   RAB / 1.02.02.2.01.0001 Nama Sub Kegiatan - Judul (draf).xlsx   renaksi:2027:rab:{id}
```

- Penyusunnya penyusun tombol Unduh dengan setelan bawaan. Draf ikut, bertanda "(draf)"; RAB Perubahan bertanda
  "(perubahan)". Difinalkan → nama berganti (mesin yang mengganti nama berkasnya).
- Jejak dokumen = angka kunci + waktu ubah + status + **nama entitas + kode sub kegiatan**: ganti nama sub kegiatan
  menjalar ke dokumen tanpa menaikkan angka kuncinya. Jejak Rekap = jejak Renaksi tahun itu + jejak semua dokumen.
- `VERSI_PENYUSUN` Renaksi **tidak** dinaikkan: berkas lama (Cetak, Matriks) tidak berubah bentuk, dan berkas baru belum
  punya catatan sehingga terkirim sendiri.
- "Buka di Drive": di editor, di tiap baris dokumen pada daftar, dan di samping tombol Rekap. Tautannya ikut izin menu
  RAB. Jalur Simpan RAB tidak menyentuh Drive.

**Yang berbeda dari rancangan §8–§9, dengan sebabnya.**
- Centang tanda tangan **tidak disimpan per dokumen** (butuh kolom baru; tahap ini nol migrasi). Akibatnya salinan Drive
  selalu tanpa tanda tangan, Lengkap, A4. Tanda tangan dipilih saat mengunduh.
- Tidak ada layar pratinjau tersendiri: editornya sudah menampilkan isi yang sama, dan PDF-nya bisa dibuka langsung.
- Yang diunduh **isi tersimpan**. Selama ada perubahan belum tersimpan tombol Unduh mati dan menyebut sebabnya — supaya
  unduhan dan salinan Drive tidak pernah berbeda isi.
- Unduhan tidak dicatat di jejak audit; unduhan Renaksi yang lain juga tidak.

**Uji.** `npx tsx --env-file=.env.local scripts/test-renaksi-rab-cetak.mts` (73; bagian F kotak pasir 2067): penyusun,
berkas Excel sungguhan (5.014 rumus pada 120 dokumen acak × tiap tampilan dihitung ulang; 40 dokumen acak unduh → impor
→ identik), PDF sungguhan dibaca teksnya, pembaca impor, sambungan, Direktur PK, penyedia Drive (hanya menyusun, tidak
ke Google). 43 uji mutasi tertangkap. `test-drive-laporan` (104) dan `test-pusat-kendali-tahap5a` (39) disesuaikan: pagar
tautan dan kunci layar RAB.

Di peramban (kotak pasir 2044, akun dummy; unduhan disadap, tidak benar-benar disimpan): tombol Unduh mati saat dokumen
kosong dan saat belum tersimpan lalu hidup sesudah Simpan; modal unduh (kolom tambahan hanya yang berisi, kertas, tanda
tangan — "Direktur 2044 belum diisi"); Excel, PDF, dan Rekap RAB terbentuk dengan nama yang benar; tautan "Buka di Drive"
di daftar, baris dokumen, dan editor (catatan Drive tiruan); akun yang hanya boleh Lihat tetap bisa mengunduh, dan
Direktur terbaca empat isian saja sementara daftar pejabat PK tetap 403; tema terang, 375 px. Yang **tidak** dicoba:
kiriman sungguhan ke Google Drive (penyedianya hanya diuji menyusun berkas), dan membuka berkasnya di Microsoft Excel.

**Belum.** Saran harga, tanda kode rekening di luar Master Akun, dan sisa Tahap 3 lain — dikerjakan di §21. Tahap 4
(RIMA, LKJIP tabel tertaut, pita di RKO).

## 21. Catatan pelaksanaan sisa Tahap 3: alat bantu editor, Duplikasi Tahun ikut RAB, istilah SSK (8 Desember 2026)

Nol migrasi, nol route baru (dua mode GET di route RAB, satu isian baru di body Duplikasi).

**Istilah (permintaan pemilik).** "Judul rangkaian" diganti **Sub sub kegiatan (SSK)** di semua teks yang dibaca
pemakai: form Buat RAB, kop editor, pencarian daftar, baris identitas unduhan ("Sub Sub Kegiatan : …"), kepala kolom
Rekap RAB, dialog bentrok, dan pesan dokumen kembar. Kolom basis datanya tetap `judul` — mengganti nama kolom berarti
migrasi untuk hal yang tidak terlihat pemakai. Dokumen tanpa SSK tetap disebut "RAB utama".

**Tempel dari Excel** (`barisDariTempel`, `lib/renaksi/rab-impor.ts`). Menempel banyak sel di kolom uraian menyisipkan
baris sesudah baris itu (baris kosong digantikan); menempel satu sel tetap tempel biasa. Bila judul kolomnya ikut
tersalin, dibaca penyusun impor; kalau tidak, urutannya yang dipegang: `[No] · Uraian · [Koefisien] · Volume · Satuan ·
Harga · [Jumlah]`. Baris tanpa angka = kelompok (tingkat dari nomor A / A.1), baris JUMLAH dilewati, sel ber-Alt+Enter
tetap satu baris. Angka dibaca gaya Indonesia. Hanya di tampilan Lengkap, dan berhenti di form.

**Saran uraian dan pembanding harga** (`lib/renaksi/rab-saran.ts`, murni). Acuannya rincian berharga dari dokumen RAB
**lain**, tahun ini dan tahun lalu, satu per uraian (yang terbaru menang), dimuat **sekali** saat dokumen dibuka
(`GET rab?acuan=id`) lalu dicari di peramban — mengetik tidak menembak server. Memilih saran mengisi uraian, satuan, dan
harga. Rincian yang harganya berbeda dari harga terakhir uraian yang sama diberi tanda kecil "terakhir Rp …"; hanya
pengingat.

**Kode rekening di luar Master Akun** diberi tanda kecil, tidak ditolak (`GET rab?kode=…` → `rekeningDiLuarMaster`).
Tiap kode ditanyakan sekali, sesudah ketikan berhenti. Master Akun yang masih kosong = tidak ada yang ditandai; tanpa
pembanding semua kode akan tertuduh.

**Salin dari RAB lain** (`RabSalinModal`). Memilih dokumen lain (tahun ini atau tahun lalu) mengganti isi layar dengan
isinya, ditanya dulu bila layar berisi. Pagu, SSK, dan angka kunci dokumen ini tidak disentuh.

**Alt+↑ / Alt+↓** memindah baris dari papan ketik.

**Duplikasi Tahun ikut RAB** (`salinRabTahun`, `lib/data/renaksi-rab-kait.ts`). Centang baru "Ikut salin dokumen RAB",
bawaan tidak. Dijalankan di transaksi Duplikasi yang sama, sesudah kunci tahun tujuan dan sesudah baris Renaksi
tersalin:
- salinannya **draf**, jenis **Murni**, pagu dokumen **dikosongkan**, angka kunci 0 — termasuk yang asalnya final;
- dari Murni dan Perubahan untuk sub kegiatan + SSK yang sama, yang disalin **Perubahan** (rencana terakhirnya);
- dokumen yang sub kegiatannya tidak ada di tahun tujuan tidak disalin dan dilaporkan "dilewati";
- butuh izin Ubah menu RAB di samping izin Pengaturan (yang ditulis memang dokumen RAB).

**Sengaja tidak dikerjakan, dengan sebabnya.**
- "Salin jadi draf baru" dan "Impor jadi dokumen baru" langsung dari daftar (dikerjakan kemudian, §23.1, TANPA jalur tulis kedua): semula dinilai butuh jalur tulis kedua (buat
  lalu isi dalam satu langkah). Hasil yang sama didapat dengan Buat RAB lalu Salin dari RAB lain / Impor berkas, dan
  yang menulis tetap satu tombol Simpan.
- "Urutkan nomor": nomor kelompok dan rincian memang dihitung saat digambar, tidak disimpan — tidak ada yang diurutkan.

**Uji.** `npx tsx --env-file=.env.local scripts/test-renaksi-rab-bantu.mts` (bagian D kotak pasir 2064–2066): saran dan
pembanding harga, tempel dari Excel, sambungan layar dan route, istilah SSK, acuan harga, kode di luar Master, Duplikasi
ikut RAB.

**Belum.** Tahap 4 (RIMA, LKJIP tabel tertaut, pita di RKO) — dikerjakan di §22. Duplikasi ikut RAB belum punya uji
balapan tersendiri: ia menumpang transaksi Duplikasi yang kuncinya sudah diuji (R14).

## 22. Catatan pelaksanaan Tahap 4: RAB di modul lain (8 Desember 2026)

Nol migrasi, nol route baru. Ketiganya **hanya membaca**; tidak ada yang mengirim rincian RAB menjadi baris RKO atau DPA
(§11: itu jalur tulis kedua).

**LKJIP — sumber tabel tertaut "Renaksi · RAB Sub Kegiatan"** (`lib/lkjip/sumber/renaksi-rab.ts`). Satu tabel = satu
dokumen RAB.
- Ditarik lewat GET menu RAB yang sudah ada, jadi pagar modul Rencana Aksi dan izin Lihat menu RAB berlaku sendiri;
  tanpa izin, kalimatnya menyebut "Butuh akses Rencana Aksi (menu RAB)".
- Setelannya **bukan id dokumen**: tahun + label "Sub Kegiatan — SSK" + versi (Berlaku = RAB Perubahan bila ada, kalau
  tidak Murni) + tampilan. Dokumen dipilih ulang tiap Perbarui, jadi dokumen yang dibuat lagi atau RAB Perubahan yang
  terbit belakangan ikut terbawa. Daftar dokumen baru diketahui sesudah menarik (pola Pihak Pertama PK).
- Tampilan: Lengkap · Ringkas (kelompok terdekat + rincian) · Kelompok teratas saja. Jumlah kelompok dan jumlah rincian
  menempati satu kolom "Jumlah (Rp)"; baris JUMLAH = total dokumen.
- Kunci baris = `uid` baris RAB, yang bertahan lintas simpanan — baris yang disembunyikan dan isian tangan di LKJIP
  tetap menempel sesudah dokumennya disimpan ulang.
- "Sudah ada RAB Perubahan" masuk `info` (lencana biru), bukan catatan: ia tidak mengubah angka. "Masih draf" masuk
  **catatan** di bawah tabel — semula ikut `info`, tetapi lencana `info` di editor selalu berbunyi "Ada versi lebih
  baru", jadi RAB draf tampil dengan label yang salah (ketahuan saat dicoba di layar). Status draf/final juga tertulis
  di baris "Tertaut: …", dan perubahannya (draf → final) terbaca sebagai "Data modul berubah".
- Satu templat baru: "Rencana Anggaran Biaya (RAB)".

**E-Anggaran — pita pagu di layar RKO.** Tiap sub kegiatan di pita mendapat satu baris keterangan: "RAB: 2 dokumen
(1 final), Rp … · RAB Perubahan: 1 dokumen, Rp …". Datanya `ringkasRabPerSub`, menumpang balasan
`GET /api/kinerja/pagu-renaksi` yang sudah ada (di balik sakelar dan akses E-Anggaran). **Hanya keterangan** — tidak
masuk pembanding pagu, tidak menahan Simpan RKO.
- Akun yang **menu RAB-nya ditutup** (`petaIzinRenaksi(...).rab === 'TIDAK'`) menerima `rab: []`. Bawaan menu itu
  Ubah, jadi Tutup selalu disengaja — tanpa pagar ini pita RKO jadi jalan lain untuk melihat jumlah dan total RAB
  (ketahuan saat dicoba dengan akun yang ditutup). Akun yang sekadar tidak memegang modul Rencana Aksi tetap melihat
  keterangannya, sama seperti pagu Renaksi di pita yang memang ditampilkan untuk semua pemegang E-Anggaran.
- "Rp" dan angkanya disambung spasi tak-putus: di layar sempit "Rp" tertinggal di ujung baris.

**RIMA — "Tugasku".** Penyedia Rencana Aksi kini punya kabar: jumlah sub kegiatan tahun berjalan yang dokumen RAB-nya
melebihi pagu Renaksi, beserta total kelebihannya. Aturannya `rabMelebihiPagu` (`lib/renaksi/rab.ts`) — `ringkasSub`
yang sama dengan daftar RAB, RAB Murni lawan pagu Murni dan RAB Perubahan lawan pagu berlaku. Izin menu RAB diperiksa
**sebelum** data dibaca; menu yang ditutup = tidak ada kabar.

**Yang berbeda dari §11.** RIMA tidak diberi niat tanya baru ("sub kegiatan mana yang RAB-nya melebihi pagu"): itu
butuh data latih dan jangkar NLU baru. Yang dipasang kabarnya di "Tugasku", lewat kait `inbox` yang sudah ada.

**Uji.** `npx tsx --env-file=.env.local scripts/test-renaksi-rab-sambung.mts` (34; bagian D kotak pasir 2063): sumber
LKJIP dengan penarik tiruan lalu ujung-ke-ujung ke lapis data, aturan melebihi pagu, kalimat pita, sambungan route dan
layar. 31 uji mutasi: 30 tertangkap, satu lolos (dokumen tanpa baris tidak ada di data uji) lalu ditutup.
`test-lkjip-angka-modul` dan `test-lkjip-tabel-dari-modul` disesuaikan (urutan pemilih sumber; butir E14 di berkas kedua
ternyata sudah usang sejak 17 November dan ikut dibetulkan).

Di peramban (kotak pasir 2044, akun dummy): di LKJIP, "Hubungkan ke Modul" → templat RAB → pilih dokumen → Tarik Ulang →
pratinjau (kelompok A / B, rincian, JUMLAH) → Masukkan ke Tabel → tersimpan sebagai tabel tertaut berkunci `rab:<uid>`;
`GET /api/kinerja/pagu-renaksi` membawa `rab`; `GET /api/rima/summary` tetap menjawab.

Putaran kedua di peramban (kotak pasir 2044 dilengkapi tiga baris RKO, dua dokumen RAB Murni, lalu satu RAB Perubahan):
- **Pita RKO**: baris keterangan muncul hanya di sub kegiatan yang punya RAB ("RAB: 2 dokumen (1 final), Rp 3.580.000",
  lalu "… · RAB Perubahan: 1 dokumen, Rp 3.500.000"), terbaca di tema gelap dan terang, tidak melebarkan pita di 375 px.
- **Perbarui tabel LKJIP**: sesudah RAB diubah (harga naik, satu baris dihapus, satu ditambah) lencana "Data modul
  berubah" muncul sendiri dan dialognya menyebut "4 sel berubah · 1 baris baru (Poster) · 1 baris hilang (Banner)".
- **Versi**: begitu RAB Perubahan terbit, tabel bersetelan Berlaku pindah ke dokumen Perubahan lewat Perbarui; tabel
  bersetelan Murni tetap dan mendapat lencana "Ada versi lebih baru".
- **Unduhan LKJIP**: Word memuat kedua tabel dengan angka dan rata kolom yang benar, keterangan tautan tidak ikut
  tercetak; PDF (LibreOffice) 6 halaman, teks tabel di dalam margin. Kolom tabel bawaan sama lebar, jadi uraian yang
  panjang patah dua baris sampai lebarnya diatur di editor — berlaku untuk semua tabel tertaut, bukan khas RAB.
- **Akun tanpa izin**: menu RAB ditutup → GET RAB 403 `MENU_TERTUTUP`, Perbarui di LKJIP berbunyi "Butuh akses Rencana
  Aksi (menu RAB) …", pengingat otomatis diam, pita RKO tanpa keterangan RAB. Tanpa akses modul Rencana Aksi sama
  sekali → LKJIP sama tertahannya.

Yang **tetap tidak** dilihat di peramban: kabar RIMA berisi — RIMA selalu membaca tahun berjalan, dan 2026 tidak punya
dokumen RAB (aturannya diuji di bagian B dan D suite).

**Belum.** Niat tanya RIMA khusus RAB; "Salin ke LKJIP" langsung dari editor RAB (sekarang lewat "Hubungkan ke Modul" di
LKJIP).

---

## 23. Catatan pelaksanaan: RAB langsung berisi dari daftar, impor PDF bentuk umum (8 Desember 2026)

Dua hal yang di §19 dan §21 masih tercatat "belum". Nol migrasi, nol route baru, nol fungsi tulis baru.

### 23.1 Membuat RAB yang langsung berisi

Dulu: Buat RAB → dokumen kosong → masuk editor → baru Impor atau Salin dari RAB lain. Sekarang form **Buat RAB** jadi
satu pintu untuk tiga cara, dan tiga tempat membukanya:

| Dibuka dari | Yang sudah terisi |
|---|---|
| Tombol **Buat RAB** di baris sub kegiatan | sub kegiatannya (tidak ditawarkan diganti) |
| Tombol **Impor berkas** di atas daftar | langsung membuka pemilih berkas; sub kegiatan dicari dari kop berkas |
| Tombol **Salin** di baris dokumen | sub kegiatan, SSK, sumber dana, dan isi dokumen sumbernya |

Di form itu ada bagian **Isi awal**: kosong, dari berkas, atau dari RAB lain (`RabImporModal` dan `RabSalinModal` yang
sama dengan editor, dibuka di atas form).

**Yang di §21 disebut "butuh jalur tulis kedua" ternyata tidak perlu.** Urutannya: isi dibaca dulu → dokumen dibuat
kosong lewat `POST /api/rencana-aksi/rab` yang sudah ada → editor terbuka dengan isi itu **di layar**, bertanda belum
tersimpan → yang menulis baris tetap tombol Simpan (L78). Editor menerimanya lewat `isiAwal`, dipasang sekali, hanya
ke dokumen draf yang masih kosong dan belum pernah disimpan; pembanding "belum tersimpan" tetap isi server. "Buat
sekaligus simpan" sengaja tidak dipilih: hasil impor hampir selalu perlu dibetulkan, dan peringatannya harus terbaca
sebelum masuk basis data.

Aturan kecilnya fungsi murni, supaya layar dan uji memakai yang sama:
- `sskSudahDipakai` (`rab.ts`) — cermin `assertJudulBelumAda` di server; tombol Buat mati selama SSK-nya kembar.
- `jenisTujuanSalin` (`rab.ts`) — menyalin RAB Murni saat anggaran perubahan sudah berjalan bawaannya menuju RAB
  **Perubahan** (pemakaian utamanya), kecuali SSK itu sudah punya RAB Perubahan; sebelum anggaran perubahan dimulai
  selalu Murni.
- `subDariKop` (`rab-impor.ts`) — sub kegiatan dari kop berkas hanya dipakai bila namanya menunjuk **tepat satu** sub
  kegiatan, dan ditandai "periksa lagi". Nama yang sama di dua kegiatan tidak ditebak.

Keputusan pemilik (bawaan yang disarankan, tidak dibantah): **pagu dokumen tidak ikut disalin** — dikosongkan, dengan
tautan "Pakai pagu Renaksi"; dan **dokumen kosong yang ditinggalkan ditanya**. Dokumen yang dibuat di sesi ini dan
belum pernah disimpan masih kosong di daftar, jadi tombol "Daftar RAB" menanyakan tiga jalan: tetap di sini, keluar dan
biarkan kosong, atau keluar dan buang dokumennya (jalur Hapus yang ada, dengan angka kuncinya). Dokumen lama tetap
lewat pertanyaan "belum tersimpan" yang biasa. Pintu keluar lain (Menu, Keluar, ganti tahun) tidak menawarkan
pembuangan — dokumennya tinggal kosong di daftar dan bisa dihapus dari sana.

Ketahuan saat dicoba di layar: modal impor yang dibuka dari form tergambar **di bawah** form. Keduanya portal ke wadah
yang sama, dan portal anak terpasang lebih dulu dari induknya, jadi urutan DOM tidak bisa diandalkan — modal impor dan
salin dinaikkan ke `z-[60]`.

### 23.2 Impor PDF bentuk umum

Pembaca PDF lama hanya mengenal bentuk e-budgeting (tiap kode rekening di tepi kiri membuka satu rekaman). PDF lain
ditolak — termasuk PDF unduhan RAB PRIMA sendiri. Tiga PDF contoh dari pemilik semuanya bentuk e-budgeting dan tetap
dibaca pembaca lama (112, 62, 8 baris — tidak berubah).

`lib/renaksi/rab-pdf-umum.ts` (MURNI, tanpa pdfjs) membaca PDF yang tidak berjangkar kode. PDF tidak menyimpan tabel,
hanya teks berkoordinat; yang dipakai tiga hal yang bisa dibaca dari situ:
- **Judul kolom** menentukan ada kolom apa. Judul yang bertumpuk di satu kolom ("HARGA" di atas "SATUAN (Rp)") adalah
  satu judul; judul gabungan ("RINCIAN") dan baris nomor kolom bukan kolom.
- **Celah kosong di badan tabel** menentukan batas kolom: celah **pertama** sesudah judul kolom kiri, bukan yang
  terlebar — kolom teks yang isinya pendek meninggalkan ruang kosong lebar di dalam kolomnya sendiri.
- **Garis yang bernomor atau berangka** membuka baris baru; garis tanpa keduanya adalah lanjutan sel di atasnya.

Judul kolom yang diulang di tiap halaman dan kepala/kaki halaman dibuang (kaki halaman hanya dicari di tepi halaman,
supaya dua baris kembar di tengah halaman tidak ikut terbuang); tabel berakhir di baris penutup JUMLAH; gaya angka
(1.500.000 atau 1,500,000) dikenali dari berkasnya. Hasilnya kisi biasa yang disusun `susunRabDariKisi` — tidak ada
penyusun kedua.

**Batas yang disengaja.** Judul kelompok tanpa nomor tidak bisa dibedakan pasti dari baris lanjutan uraian. Yang
berjarak jelas dari garis di atasnya dianggap kelompok; sisanya lanjutan. Di tabel **tanpa kolom nomor**, lanjutan
yang jaraknya tidak jelas dihitung dan disebut di pratinjau ("n baris tanpa nomor dan tanpa angka disambung …"). Di
tabel bernomor tidak — di sana garis tanpa nomor memang lanjutan, dan menyebutnya tiap kali hanya melatih orang
mengabaikan peringatan. PDF hasil pindai tetap ditolak.

### 23.3 Tiga cacat lama yang ketahuan

1. **Semua impor PDF gagal di aplikasi yang berjalan.** pdfjs memuat `pdf.worker.mjs` lewat jalur relatif terhadap
   berkasnya sendiri; sesudah dibundel berkas itu pindah ke `.next/server/chunks` dan worker-nya tidak ikut, jadi
   `getDocument` gagal "Setting up fake worker failed". Kena impor PDF RAB (sejak §19) **dan** impor matriks Renaksi
   dari PDF. Dibuktikan di hasil build produksi: tanpa perbaikan, PDF e-budgeting contoh pun dijawab "Berkas ini
   tidak bisa dibaca"; dengan `serverExternalPackages: ['pdfjs-dist']` di `next.config.ts` keduanya terbaca. Lolos
   dari semua uji karena tsx memuat pdfjs langsung dari `node_modules` — sama seperti kasus `unzipper` (L56).
2. **PDF unduhan RAB mematahkan angka dan judul di tengah.** jsPDF memecah kata yang lebih lebar dari selnya per
   huruf: total 14 digit tercetak "20.792.910.01" lalu "3" di bawahnya, nomor kelompok tingkat 4 jadi "A.1.1" / ".1",
   dan judul "VOLUME" jadi "VOLUM" / "E" di PDF tegak delapan kolom. `lebarPdfPas` (`lib/shared/tabel-dokumen.ts`)
   menghitung lebar kolom nomor, kolom angka, dan kata judul dari isinya, dan mengambil selisihnya dari kolom uraian
   (tidak di bawah 30 mm). Dipakai PDF RAB saja; modul lain tidak disentuh, lembar Excel tidak berubah.
3. Uji `test-renaksi-rab-cetak` C4 menegaskan PDF unduhan sendiri **ditolak** saat diimpor — perilaku yang sekarang
   dibuang; ujinya dibalik.

### 23.4 Uji

- `npx tsx scripts/test-renaksi-rab-pdf-umum.mts` (32): aturan dengan butir buatan; PDF unduhan PRIMA → impor →
  identik pada dokumen tetap, 16 ragam kolom × kertas, 40 dokumen acak, dan dokumen 140 baris 8 halaman; PDF tiruan
  tabel Word tanpa kolom nomor dan berangka gaya Inggris.
- `npx tsx scripts/test-renaksi-rab-buat-berisi.mts` (25): aturan form, lebar kolom PDF, dan sambungan layar — yang
  dijaga terutama bahwa daftar RAB tidak pernah memanggil Simpan.
- 42 uji mutasi: 41 tertangkap langsung; satu lolos (cabang sel rata tengah di tabel rapat belum punya uji) lalu
  ditutup. Satu batas jarak kepala tabel ternyata tidak mengubah perilaku apa pun dan dibuang dari kode.

Di peramban (kotak pasir 2044, akun dummy): Salin → form → editor berisi dan bertanda belum tersimpan → Simpan; dialog
tiga jalan saat keluar dari dokumen baru, termasuk membuang dokumen kosong; Impor berkas dari daftar dengan PDF unduhan
PRIMA → sub kegiatan terpilih dari kop → dokumen tersimpan 3 rincian; salin RAB Murni sesudah anggaran perubahan
dimulai langsung menuju RAB Perubahan; tema terang dan lebar 375 px. Impor PDF juga dicoba terhadap server hasil
build produksi.

**Belum.** PDF buatan pihak lain yang sungguhan belum pernah dicoba — pemilik tidak punya contohnya; patokannya PDF
unduhan PRIMA dan PDF tiruan. Menyimpan pilihan tanda tangan per dokumen. Niat tanya RIMA khusus RAB.
