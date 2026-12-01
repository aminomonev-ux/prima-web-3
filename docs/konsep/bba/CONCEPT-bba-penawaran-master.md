# Konsep FINAL: Penawaran Rekanan sebagai master + Drive aman dua arah + arsip lampiran per folder

> Status: **DISETUJUI pemilik 2026-11-30, dieksekusi bertahap** — Tahap A–H selesai (lihat §8); yang tersisa hanya pembuktian di kantor (daftar centang §8.1). Lanjutan `CONCEPT-bba-penawaran-matriks.md`,
> `CONCEPT-bba-drive-balik.md`, `CONCEPT-bba-drive-dua-arah.md`, `docs/konsep/sistem/CONCEPT-drive-terpusat.md`.
> Contoh bentuk dari pemilik: `Matriks_Inventarisasi_Penawaran_RSJD dr AMINO.xlsx` (4 lembar: Matriks Inventarisasi,
> Ringkasan & Dashboard, Petunjuk Pengisian; berkas tidak di-commit).

## 0. Keputusan pemilik (2026-11-30)

| # | Keputusan |
|---|---|
| P1 | Penawaran = **master** surat rekanan yang dipakai lintas tahun → **berkas Excel sendiri**, satu untuk semua tahun, surat kedaluwarsa tetap ada (ditandai). |
| P2 | Pengaman berkas Penawaran **sama persis** dengan Excel Rencana: tidak ada penimpaan diam-diam, gabung tiga arah, lencana per baris, dan semua celah §4 ditutup untuk keduanya. |
| P3 | PIC dan Kontak dipisah. |
| P4 | Satu surat boleh ≤ 10 lampiran (dokumen/foto), tombol **Tambah lampiran**. "Ambil dari penawaran" menyalin lampiran **dokumen pertama** ke referensi rencana. |
| P5 | Penjaga berkas KIB: **Timpa dengan versi PRIMA** boleh untuk **semua pemegang izin Buku Aset**. |
| P6 | Kunci lembar (U4) dikerjakan walau perilakunya di Google Sheets baru bisa dipastikan di kantor. |
| P7 | Lampiran semua modul (BBA dulu, lalu Usulan, LKJIP), termasuk berkas lama, dirapikan **satu folder per catatan** di Drive terpusat. |
| P8 | Folder Penawaran per **nama rekanan**, surat-suratnya subfolder di dalamnya (§5.2). |
| P9 | Berkas yang dipakai dua catatan: aslinya di satu folder, catatan lain mendapat **pintasan**. |

## 1. Berkas Excel di Drive sesudah konsep ini

| Berkas (folder `07 Laporan Buku Besar Aset`) | Kunci status | Isi | Dibawa balik ke PRIMA |
|---|---|---|---|
| `BBA {tahun} — Rencana s.d. Pengadaan.xlsx` (subfolder tahun) | `rencana:{tahun}` | Ringkasan · Rencana · Pengadaan · Penerimaan (**lembar Penawaran dibuang**) | Ya (sudah) |
| `BBA — Penawaran Rekanan.xlsx` | `penawaran` | §2 | **Ya (baru, mesin yang sama)** |
| `BBA — Buku Aset (KIB).xlsx` | `kib` | format provinsi | Tidak — dijaga, tidak ditimpa (§4 #1) |

Tahun berkas Rencana kembali = tahun yang punya rencana saja. Siasat "tahun depan bila ada penawaran" (`961f2af`)
**dicabut**, karena penawaran kini punya berkas sendiri. Kolom referensi di lembar Rencana tetap menyebut surat
sumbernya (jejak `penawaran_item_id`).

## 2. Bentuk "BBA — Penawaran Rekanan.xlsx" (mengikuti berkas Matriks pemilik)

**Lembar 1 · Matriks Inventarisasi** — kop & judul seperti berkas pemilik, satu baris per barang, kepala dua tingkat:

| I. Identitas Surat & Rekanan | II. Detail Barang / Jasa & Spesifikasi | III. Informasi Harga & Syarat Komersial | IV. Tindak Lanjut |
|---|---|---|---|
| No · Tgl Surat · No. Surat Rekanan · Jenis Surat · Nama Rekanan / Vendor · **PIC** · **Kontak** | Kategori Belanja · Jenis Kategori / Kode Rekening · Nama Barang · Merk · Tipe / Spesifikasi · Satuan | Harga Penawaran (Rp) · Status Pajak · Link E-Katalog / Ref. · Garansi · Masa Berlaku SPH · Berlaku s.d. | Syarat & Pengecualian · Status Tindak Lanjut · **Lampiran** (jumlah + nama) · Dipakai di rencana |

Baris JUMLAH (hanya barang berharga) seperti berkas pemilik. Kolom Jangkar tersembunyi seperti Excel Rencana.

**Lembar 2 · Ringkasan & Dashboard** — total surat, surat dengan harga, total nilai, rekap per kategori (dari Master
Kategori PRIMA), rekap per status tindak lanjut. Angka ditulis PRIMA, bukan dibaca balik.

**Lembar 3 · Lampiran** — satu baris per berkas: surat (tgl · rekanan · nomor), nama berkas, jenis (Dokumen/Foto),
tanggal unggah, tautan buka, dan **tautan folder Drive surat** (§5).

**Lembar 4 · Petunjuk Pengisian** — kolom yang boleh diketik di Drive, lampiran ditambah lewat PRIMA, cara baris baru.

Satu penyusun untuk tombol **Unduh Excel** di menu Penawaran, kartu di Cetak, dan salinan Drive (L78). Kolom HANYA di
`KOLOM_LAPORAN.penawaran` (+ Jangkar); tambah kolom = penulis & pembaca ikut.

## 3. Data baru (migrasi `migration-bba-penawaran-master.sql`, WAJIB sebelum kodenya dipasang)

- `bba_penawaran.pic_nama` VARCHAR(160) NULL + `kontak` VARCHAR(255) NULL. Isi awal dipecah dari `pic_kontak` dengan SATU
  aturan `pisahPicKontak` (murni) yang punya cermin SQL di berkas migrasi (pola `pisahTargetSatuan`, dijaga uji): kontak
  dimulai di nomor telepon pertama (`+62`/`0…`, ≥ 7 angka), alamat email, atau kata `Telp/HP/WA/email`; sisanya di depan
  (tanpa `:`/`(`) = nama. Yang tak terpecah tetap utuh di nama. Contoh nyata:
  "Moch. Soleh (+62 812-1021-5628)" → Moch. Soleh | +62 812-1021-5628; "Giovana Nopa Prancisca" → nama saja;
  "Telp : 081293268098 email : …" → nama kosong | seluruhnya kontak. `pic_kontak` tidak di-DROP, tidak ditulis lagi.
- Tabel `bba_penawaran_lampiran` (id, penawaran_id FK CASCADE, file_id, nama, jenis DOKUMEN/FOTO dari MIME, urutan,
  created_by, created_at), ≤ 10 per surat, `file_id` wajib ber-context `buku_besar_aset` (L68). Isi awal: `bba_penawaran.
  file_id` lama → lampiran urutan 1. Hapus lampiran = lepas catatan, berkas Drive tetap (pola bukti dukung).
- Impor Matriks menerima kolom gabungan "PIC & Kontak" (berkas pemilik) MAUPUN dua kolom terpisah (unduhan PRIMA).

## 4. Celah keamanan Drive — semuanya untuk Rencana DAN Penawaran

Dasar yang sudah ada (tidak dibongkar, kini juga berlaku untuk `penawaran`): md5 isi dibandingkan tiap putaran cron,
berkas yang diubah di luar PRIMA **ditahan**, potret kiriman + gabung tiga arah per sel, benturan wajib dipilih manusia,
revisi sela yang tertimpa tetap ditinjau, satu pengirim/peninjau (kunci `bba_drive:kirim`), lencana "Diubah di Drive"
per baris + kotak Pakai/Tetap (U2), pelepasan tahanan otomatis yang ketat.

| # | Celah | Penutup |
|---|---|---|
| 1 | Berkas KIB disunting di Drive → tertimpa diam-diam | Deteksi md5 yang sama untuk `kib`. Ditahan + spanduk di Buku Aset & Cetak ("diubah oleh X, jam …"). Pilihan: **Unduh versi Drive** (revisi itu) atau **Timpa dengan versi PRIMA** (semua pemegang EDIT Buku Aset, audit). Isinya tidak dibawa balik — sumber KIB = impor provinsi; spanduk mengingatkan membetulkannya di sistem provinsi. |
| 2 | Selama ditahan, Drive membeku → orang di Drive menyunting angka basi | **U1 berkas gabungan**: cron tetap menulis; sel yang tidak diubah penyunting Drive = nilai PRIMA terbaru, sel usulannya tetap nilainya berlatar kuning + catatan, benturan berlatar merah + "di PRIMA: …". Potret menyimpan **asal lama** untuk sel menunggu (syarat mutlak, uji mutasi). |
| 3 | Kolom hitungan / Jangkar diketik atau tergeser | **U4 kunci lembar**: hanya sel isian terbuka; lembar Ringkasan, Lampiran, Petunjuk terkunci penuh. Bila Sheets tidak menghormatinya, aturan "diabaikan + disebut" tetap berlaku. |
| 4 | Penawaran disunting berbeda di dua berkas tahun | **Hilang dengan sendirinya** — satu berkas Penawaran (§1). |
| 5 | Salinan diunduh, disunting offline, dikirim lewat WA | **U5 Unggah laporan yang disunting** (Cetak + menu Penawaran): sel tersembunyi tiap unduhan/kiriman menyimpan penanda berkas (`rencana:{tahun}` / `penawaran`) + nomor potret + sidik → asal tepat; tanpa penanda = potret paling cocok, disebut di pratinjau. Mesin tinjauan & jalur simpan yang sama. |
| 6 | **Peralihan**: berkas Rencana yang sedang ditahan dengan suntingan di lembar Penawaran lama | Pembaca tetap mengenali lembar Penawaran di berkas tahunan versi lama, jadi suntingan yang menunggu tidak hilang. Lembar yang **tidak ada** di berkas baru ≠ "semua surat dihapus" (uji khusus). |
| 7 | Satu barang penawaran sudah disalin ke referensi rencana, lalu harganya diubah di Drive | Sesuai rancangan: referensi = **salinan**, tidak ikut berubah. Panel item menyebut "penawaran sumber sudah berubah" (bacaan saja). |

U3 (terapkan otomatis tanpa ditinjau) tetap **tidak** dipakai.

## 5. Arsip lampiran per folder di Drive terpusat

### 5.1 Cara kerja
- Unggah tetap seperti sekarang (catatan sering belum tersimpan saat berkas diunggah). Jalur Simpan tidak pernah
  menyentuh Drive.
- Cron **rapikan arsip** tiap 6 menit (kunci `drive_arsip:rapikan`, NOWAIT): membaca tautan berkas di DB lewat
  **penyedia per modul** (memulangkan berkas → jalur folder + peran pemilik/pintasan), membuat folder yang belum ada,
  memindahkan berkas (addParents/removeParents), membuat pintasan untuk pemakai kedua. ≤ 200 langkah per putaran;
  berkas lama ikut bertahap.
- Folder diingat lewat **kunci catatan**, bukan nama: tabel `drive_folder_catatan` (kunci UNIK, folder_id, nama,
  induk_id) + kolom `drive_arsip.folder_id` (berkas yang sudah di tempatnya tidak ditanyakan ulang ke Google).
  Nama berubah = folder diganti nama, bukan folder kembar. Migrasi `migration-drive-arsip-folder.sql`.
- Tidak pernah menghapus berkas. Lampiran yang dilepas tetap di folder catatannya.
- Tombol **Buka folder Drive** di panel surat, modal item, kartu aset, item usulan (hanya bagi yang punya akses folder
  induk — induk tetap Restricted). Admin Panel → Drive & Backup: "Arsip lampiran: N rapi · M menunggu · gagal …".
- Modul BARU yang menyimpan berkas WAJIB mendaftarkan penyedianya (sama dengan aturan `daftarLampiran`).

### 5.2 Susunan folder (revisi usulan pemilik)
Usulan pemilik: folder per nama rekanan; kalau nanti ada surat lain dari rekanan yang sama, dibuat subfolder bertanggal.
Revisinya: **setiap surat selalu subfolder**, termasuk surat pertama. Kalau surat pertama ditaruh langsung di folder
rekanan, begitu surat kedua datang isinya harus dipindah dan susunannya tidak seragam.

```
04 Buku Besar Aset/
  Penawaran/
    PT Global Medik Persada/                     ← satu folder per rekanan (nama dirapikan; "PT." = "PT")
      2026-10-30 610-SPH-GMP-X-2026/             ← satu subfolder per surat: tanggal + nomor
      2027-02-14 tanpa nomor/                     ← surat tanpa nomor
    PT Aneka Medika Indonesia/
      2026-10-27 QH-260809-X-DIR-EK-SS/
  Rencana 2027/
    BBA-000012 CT Scan/                          ← bukti dukung, bukti penerimaan, referensi (+ pintasan surat penawaran)
  Buku Aset/
    B Peralatan dan Mesin/1.3.2.05.01.03 000123 Laptop/
05 Lampiran Usulan/
  2027/USL-0045 Instalasi Gizi/
02 LKJIP/
  2026 LKJIP RSJD Amino/Gambar/ · Arsip versi/
```

- Folder rekanan dikunci lewat `kunciRekanan` (aturan yang sudah dipakai saran rekanan): ejaan "PT. Global Medik
  Persada" dan "PT Global Medik Persada" masuk satu folder.
- Dua surat dengan tanggal + nomor sama → akhiran ` (2)` (kuncinya id surat, jadi tetap stabil).
- Nama rekanan surat diganti → subfolder surat pindah ke folder rekanan baru; folder rekanan yang kosong dibiarkan.
- Karakter `/ \ : * ? " < > |` di nomor surat diganti `-`.

## 6. Urutan eksekusi (tiap tahap: uji + mutasi, commit, push)

| Tahap | Isi | Migrasi |
|---|---|---|
| A | Berkas Penawaran terpisah + pengaman dasar (md5, tahan, potret, tinjauan, U2 dari berkas Penawaran), lembar Penawaran dibuang dari berkas tahunan, siasat tahun depan dicabut, peralihan §4 #6 | — |
| B | PIC/Kontak + lampiran ganda (layar, Zod, impor, Excel, Ambil dari penawaran) | `migration-bba-penawaran-master.sql` |
| C | Penjaga KIB (§4 #1) | — |
| D | U4 kunci lembar (ketiga berkas) | — |
| E | U1 berkas gabungan (Rencana + Penawaran) | — |
| F | U5 unggah laporan yang disunting | — |
| G | Arsip per folder: BBA (Penawaran, Rencana, Buku Aset) | `migration-drive-arsip-folder.sql` |
| H | Arsip per folder: Usulan, LKJIP | — |

## 7. Uji yang wajib

- Berkas Penawaran: suntingan Drive ditahan & tidak ditimpa; gabung tiga arah dengan PRIMA; revisi sela; dua peninjau →
  sibuk; baris baru dari Drive; lencana U2 di panel surat — Drive tiruan berrevisi + MySQL kotak pasir.
- Peralihan: potret lama berlembar Penawaran vs berkas baru tanpa lembar itu → nol "surat dihapus"; berkas tertahan versi
  lama tetap bisa diterapkan.
- KIB: md5 beda → ditahan; Timpa → terkirim + audit; tanpa izin Buku Aset → 403.
- U1: sel menunggu bertahan 3 kiriman gabungan berturut-turut; benturan tetap benturan; balapan web × Drive deterministik;
  uji mutasi "asal sel menunggu tidak maju".
- `pisahPicKontak` = cermin SQL pada semua contoh berkas pemilik.
- Rapikan arsip: idempoten (putaran kedua nol langkah), ganti nama rekanan memindah subfolder, pintasan untuk pemakai
  kedua, batas langkah per putaran, berkas yang hilang di Drive (404) dicatat tanpa menghentikan putaran.
- Sekali di kantor (dua orang sungguhan): U1 terlihat di Sheets? U4 dihormati Sheets? — langkahnya di §8.1.

## 8. Catatan pelaksanaan

**Tahap A (2026-11-30).** `tulisBukuPenawaran` + `sidikPenawaran` (`lib/bba/laporan-excel.ts`), kunci status `penawaran`
(`jenisBerkas`, `LEMBAR_BERKAS` = lembar `tulis` & `kenal` per jenis), unduhan `GET /api/buku-besar-aset/unduh?berkas=penawaran`,
kartu Cetak, tombol Unduh di menu Penawaran. Lembar Matriks memakai NAMA "Matriks Inventarisasi"; pembaca juga mengenali
"Penawaran" (nama lembar di buku tahunan lama). Ditemukan saat membaca kode: `segarkanMenunggu` menghitung setiap lembar yang
tidak ada sebagai peringatan — buku tahunan tanpa lembar Penawaran tidak akan pernah lepas otomatis; kini hanya lembar `tulis`
yang wajib (uji drive-menunggu D7). Lembar PIC/Kontak terpisah & Lampiran menyusul di Tahap B.
Regresi: `test-bba-laporan` (41), `test-bba-drive-balik` (71, termasuk E1b/E2/E5b/E11–E14b berkas Penawaran, E19 lembar
"Rencana" selundupan, E20–E21 peralihan buku tahunan lama), `test-bba-drive-menunggu` (35); 8 uji mutasi tertangkap.

**Tahap B (2026-11-30).** Migrasi `migration-bba-penawaran-master.sql`. Kolasi eksplisit di langkah pemindah berkas lama:
`drive_arsip` dan `bba_penawaran` di laptop pengembang lahir dengan kolasi bawaan berbeda (`utf8mb4_0900_ai_ci` vs
`utf8mb4_unicode_ci`) — tanpa `COLLATE` langkah itu gugur "Illegal mix of collations". Contoh `(021) 5551234` menunjukkan
aturannya: kurung hanya dilepas bila MEMBUNGKUS seluruh kontak. Ditemukan saat dicoba di peramban: server dev yang sudah jalan
sebelum perubahan lib tetap memakai kode lama (menulis `pic_kontak`) — dimulai ulang. Templat impor Matriks kini berkolom PIC &
Kontak; berkas lama berkolom "PIC & Kontak" tetap terbaca dan dipecah. Tombol hapus barang di panel memakai `DeleteButton`
(dulu `<Trash2>` polos, dilarang DESIGN-SYSTEM).

**Tahap C (2026-11-30).** `dijagaDariLuar` (`lib/bba/laporan-excel.ts`) = berkas yang dibawa balik + `kib`: deteksi md5, tahanan, dan
deteksi suntingan yang tertimpa (riwayat revisi) kini juga untuk KIB — sebelumnya hanya berkas berpotret. Spanduk jenis `kib`:
**Unduh versi Drive** (`GET /api/buku-besar-aset/drive-kib`, LIHAT Buku Aset) dan **Timpa dengan versi PRIMA** (`POST`, EDIT Buku Aset —
semua pemegangnya, keputusan P5) yang memakai pelepas tahanan yang sama dengan Abaikan (`abaikanDriveBalik`), lalu langsung mengirim.
Regresi: `test-bba-drive-balik` E23–E28, `test-bba-peran` C3 (route baru berpagar `'aset'`); 3 uji mutasi tertangkap.

**Tahap D (2026-11-30).** `kunciLembarLaporan` (`lib/bba/drive-balik.ts`) dipanggil ketiga penulis berkas Drive (buku tahunan, Penawaran,
KIB) tepat sebelum `writeBuffer`, jadi Unduh & salinan Drive terkunci sama. Proteksi tanpa sandi (`OPSI_KUNCI_LEMBAR`: sisip baris boleh,
hapus baris/kolom tidak, saring boleh, urut tidak). Yang terbuka hanya sel isian (`bolehUbah`) di baris berjangkar; kolom berperan baru
dibuka untuk baris di bawah tabel. KIB terkunci penuh (tidak dibawa balik). **Jebakan exceljs**: gaya kolom ikut menimpa SEMUA sel yang
sudah ada di kolom itu — tanpa penilaian ulang tiap sel, JUMLAH & kepala ikut terbuka (tertangkap uji K3–K5). Dibuktikan di Microsoft
Excel (COM): Uraian baris data & baris baru bisa diketik, Nilai/JUMLAH/kepala/Ringkasan ditolak, sisip baris jalan, hapus baris tidak.
Google Sheets belum dicoba — kalau Sheets mengabaikan proteksinya, aturan "diabaikan + disebut" tetap menjaga. Satu mutan setara (daftar
lembar penerima baris baru — Pengadaan memang tanpa kolom berperan baru) → pemeriksaan mubazir dibuang.
Regresi: `test-bba-laporan` (50, bagian K + C9); 4 uji mutasi tertangkap.

**Susulan form surat (2026-11-30, permintaan pemilik).** Barang Master **wajib** sebelum Simpan surat: `barisTanpaBarang` +
`PETUNJUK_BARANG_MASTER` dipakai layar (Simpan menandai baris merah + toast, menggulir ke baris pertama tanpa membuka daftar —
daftar yang terbuka menutupi catatannya) DAN route POST/PATCH (400 `BARANG_WAJIB`, L82). Impor Matriks & Drive balik sengaja
tidak ikut dipagari: berkas pemilik memang membawa barang yang belum ada di Master. Pemilih barang pindah ke `CariPilih` (portal):
daftar lama `position: absolute` di dalam pembungkus tabel `overflow-x: auto` — yang memaksa `overflow-y` ikut auto — sehingga
hasil cari baru terlihat sesudah digulir. Kaki daftar menyebut "dikelola di menu Master → Barang". Regresi: `test-bba-penawaran`
E19–E23; 5 uji mutasi tertangkap. Dicoba di peramban (dev, akun superadmin, data uji).

**Tahap E (2026-11-30) — U1 berkas gabungan.** `lib/bba/drive-gabungan.ts` (MURNI) + jalur kirim `kirimLaporanKeDrive`. Berkas yang
ditahan dikirim GABUNGAN bila `bolehGabungan`: ringkasan cron untuk revisi tahanan itu ada, tanpa baris baru, catatan, peringatan,
ringkasan tidak terpotong, dan semua sel menunggu di lembar yang masih ditulis — selebihnya dibekukan seperti dulu (yang tidak
bisa dipertahankan hilang saat ditimpa). Isi = PRIMA terbaru; sel menunggu (`selGabungan` = `bedaDrive` isi penuh + aturan
`nilaiMenunggu`, jadi sel yang sudah dipakai/ditolak di web ditulis biasa) diberi nilai Drive, latar krem (usul) / merah muda
(benturan), dan catatan sel yang menyebut penyunting + nilai PRIMA. **Potret kiriman gabungan menyimpan ASAL LAMA sel menunggu**
(`potretGabungan`) — uji mutasi "asal maju" tertangkap A4/B4. Sesudah kirim, tahanan TETAP tapi menunjuk berkas gabungan
(`tahanSesudahGabungan`), jadi suntingan berikutnya di atasnya terdeteksi biasa dan asalnya = berkas gabungan. Sidik gabungan =
isi PRIMA + sel menunggu, tanpa revisi (memuat revisi = kirim ulang tanpa henti). Gabungan pertama baru jalan putaran cron
SESUDAH suntingan terdeteksi (ringkasan disusun `segarkanMenunggu` sesudah pengirim). Spanduk menyebut "salinan otomatis tetap
berjalan" + jam gabungan terakhir (`gabungan_pada`). Nol migrasi. Regresi: `test-bba-drive-gabungan` (28, bagian B MySQL kotak
pasir 2062 + Drive tiruan: sel menunggu bertahan 3 kiriman berturut-turut, suntingan kedua di berkas gabungan, Simpan web di sela
ringkasan & kiriman, baris baru = dibekukan, Abaikan); 8 uji mutasi — 7 tertangkap, 1 setara (gaya bersama, lihat komentar
`tandaiSelGabungan`). `test-bba-laporan` C1/C6/C7 menyesuaikan kutipan `tulis: g => …`. Yang belum: dilihat di Google Sheets
sungguhan (warna & catatan sel) — di kantor.

**Tahap F (2026-11-30) — U5 unggah laporan yang disunting.** Tombol **Unggah Excel yang disunting** di Cetak (kartu Rencana s.d.
Pengadaan & Penawaran) dan menu Penawaran; route `POST /api/buku-besar-aset/unggah-laporan?step=pratinjau|terapkan` (EDIT Rencana
ATAU Pengadaan, magic-number xlsx, ≤ 9,5 MB; Terapkan mengunggah berkas yang SAMA, sidik beda = 409). Penanda
`PRIMA-BBA <kunci> <sidik potret>` di sel tersembunyi baris 1 kolom Jangkar lembar utama (`lib/bba/unggah-laporan.ts`), ditulis
Unduh DAN kiriman Drive (gabungan pun — sidik = potret YANG DISIMPAN). Unduhan kini menyimpan potret sendiri (`unduh:<kunci>`,
retensi terpisah dari potret Drive, unduhan berisi sama tidak menambah baris; unduhan tersaring kategori = potret tersaring).
Asal = potret bersidik sama; tanpa penanda / terpangkas = paling mirip, disebut kuning di pratinjau dan perubahan sel TIDAK
dicentang sendiri. Penanda menentukan berkasnya (Excel Penawaran yang diunggah dari kartu Rencana tetap dibaca sebagai Penawaran).
Badan Terapkan kini SATU (`terapkanPilihan`) untuk Drive & unggahan; unggahan tidak menyentuh status Drive. **Ditemukan saat
dicoba di peramban**: skema peta `z.record(enum, …)` — di Zod 4 record berkunci enum menuntut SEMUA kunci, jadi `peta: {}` yang
dikirim modal saat dibuka ditolak "Data tidak valid". Route tinjauan Drive (sejak `d58ed63`) kena cacat yang sama — uji-ujinya
memanggil data layer langsung sehingga tidak pernah melihatnya. Kini `PetaKoreksiSchema` (`z.partialRecord`, `lib/bba/drive-balik.ts`)
dipakai kedua route. Nol migrasi. Regresi: `test-bba-unggah-laporan` (23, bagian B MySQL kotak pasir 2061), `test-bba-drive-gabungan`
B4b; 6 uji mutasi tertangkap. `test-bba-peran` C3 mendaftar route baru; `test-bba-drive-menunggu` C3 & `test-bba-laporan` C1/C6
menyesuaikan kutipan.

**Tahap G (2026-11-30) — arsip per folder: BBA.** Migrasi `migration-drive-arsip-folder.sql` (WAJIB sebelum kodenya dipasang):
`drive_folder_catatan` (kunci catatan → folder), `drive_pintasan`, dan `drive_arsip.folder_kunci/rapikan_galat/rapikan_pada`
(`folder_id` sudah ada sejak manifest). Aturan murni `lib/shared/arsip-folder.ts` (nama aman, nama kembar " (2)" urut id, pemilik =
klaim pertama, sisanya pintasan), penyedia `lib/data/arsip-folder-bba.ts` (urut prioritas: lampiran surat penawaran → bukti &
referensi rencana → foto riwayat aset), mesin `lib/data/arsip-folder.ts` + cron `/api/cron/drive-arsip` tiap 6 menit (kunci NOWAIT,
hanya mode folder induk, ≤ 200 tulisan **dan ≤ 90 detik** per putaran — `cron.ps1` kantor memutus sesudah 120 detik; batas waktu
ini tambahan dari konsep). Nama rekanan folder = ejaan surat TERTUA (stabil), bukan ejaan yang dirapikan ulang tiap putaran.
Berkas lama tanpa baris manifest dicatat dulu (`bulkInsert` ber-`abaikanKembar` — opsi baru, pemakai lama tak tersentuh).
**Dua jalan keluar yang tidak ada di konsep**: (1) token `drive.file` mungkin ditolak (403) melepas berkas dari folder buatan
tangan → dibuatkan pintasan di folder catatannya + dicatat, asli tetap; (2) folder catatan yang dihapus orang di Drive → dibuat
ulang saat perlu diubah, bukan semua berkasnya jadi gagal. Status Admin Panel → Drive & Backup "Arsip lampiran per catatan" dari DB
saja. Tombol **Buka folder Drive** (panel surat, modal item rencana, kartu aset; route `GET /api/buku-besar-aset/folder-drive`) hanya
bagi akun yang surel PRIMA-nya ada di daftar akses Google folder arsip — daftar itu dibaca cron dari folder "04 Buku Besar Aset"
buatan aplikasi (izin folder induk terwariskan; folder induk buatan tangan tak terbaca token `drive.file`). Audit `DRIVE_ARSIP_RAPIKAN`
(retensi singkat). Regresi: `test-arsip-folder` (26; bagian B MySQL + Drive tiruan berinduk), 8 uji mutasi tertangkap — 2 awalnya
LOLOS karena putaran kedua hanya diperiksa nol TULISAN; kini nol bacaan juga dan berkas bergalat tidak dicoba ulang.
Belum dicoba di Google Drive sungguhan (tidak ada sambungan dari sini) — perilaku 403 & pewarisan izin dipastikan di kantor.

**Tahap H (2026-11-30) — arsip per folder: Usulan & LKJIP.** Penyedia `lib/data/arsip-folder-usulan-lkjip.ts`, terdaftar di
`PENYEDIA_ARSIP` sesudah BBA. Usulan: berkas item dari `usulan_items.file_url` — HANYA bentuk proxy `/api/upload/download?id=…`
(tautan toko/Drive langsung bukan berkas PRIMA, tidak disentuh) → `05 Lampiran Usulan/<tahun>/<no usulan> <sub bidang>/`.
LKJIP: berkas blok lewat `berkasBlok` (gambar tambahan & grafik ikut) → `02 LKJIP/<tahun> <judul>/Gambar/`, arsip Word & PDF tiap
Simpan Versi → `…/Arsip versi/` (tujuan `lkjip_arsip`, folder yang sama). Gambar yang hanya hidup di foto riwayat versi lama
tidak diklaim (dibiarkan di tempatnya). Tombol **Buka folder Drive** di kepala Detail Usulan (`GET /api/usulan/[id]/folder-drive`,
sakelar Usulan, aturan akses Google yang sama); komponen tautannya kini bersama (`components/drive/BukaFolderDrive.tsx`). LKJIP
sengaja belum diberi tombol — editornya tidak punya tempat yang wajar, dan pemakainya bekerja dari Unduh Word/PDF. Nol migrasi
tambahan. Regresi: `test-arsip-folder` (31; A7–A8, B16–B18), 4 uji mutasi tertangkap.

**Pemasangan server kantor (2026-12-01).** Migrasi lewat `docs/migrations/cek-migrasi-2026-12-01.sql` (hanya membaca: per
objek, per migrasi + tindakan, isi PIC/lampiran migrasi penawaran-master) — server kantor kurang `migration-bba-penawaran-master.sql`
dan `migration-drive-arsip-folder.sql`. Tugas `drive-arsip` dipasang **tiap 6 menit**, bukan 10: tidak selalu berangkat di detik
yang sama dengan `bba-drive` (5 menit), aman karena kunci NOWAIT terpisah + `IgnoreNew`; `cron.ps1 -Endpoint drive-arsip` = OK.
Sesudahnya (hari yang sama) `bba-drive` dipercepat ke **tiap 2 menit** (Drive paling lambat ± 4 menit, dulu ± 7) — `drive-arsip` 6 menit
kini selalu berangkat bersama `bba-drive`; tetap aman (kunci terpisah, berkas yang disentuh berbeda), alasan "tidak bersamaan" gugur.

**Susulan 2026-12-01 — izin, jenis surat, tampilan.**
- **Penawaran = bagian izin BBA sendiri** (`penawaran` di `lib/bba/peran.ts`, diatur di Admin Panel; bawaan SUPER_ADMIN/ADMIN/PROGRAM
  ubah, lainnya lihat). Dulu ikut EDIT Rencana ATAU Pengadaan. `migration-bba-izin-penawaran.sql` (data saja) menyalin izin Ubah
  Rencana/Pengadaan dari Admin Panel jadi Ubah Penawaran. Lembar Penawaran di tinjauan Drive & Unggah Excel = izin Penawaran.
- **Jenis surat wajib dipilih** di form surat dan di kepala Impor "satu surat" (bawaan kosong; route 400 `JENIS_WAJIB`,
  `PETUNJUK_JENIS_SURAT`). Sebabnya: jenis kosong di `jenisBerharga` = data lama yang dulu selalu berharga — bawaan "SPH" membuat
  surat tanpa harga ditolak, dan bawaan kosong tanpa kewajiban membuat surat baru diam-diam terkena syarat harga. Berkas Matriks
  berkolom Jenis Surat & Drive balik tetap boleh tanpa jenis.
- **Jenis baru "Penawaran Produk"** = seperti SPH tapi harga boleh kosong/0 (tidak di `JENIS_BERHARGA`); `cocokJenisSurat` mengenali
  "produk" sesudah presentasi/demo/profil.
- Rincian barang (spesifikasi, link e-Katalog, garansi) selalu tampil — dulu di balik tombol panah, link e-Katalog terlewat diisi.
  Saringan daftar Penawaran punya tombol Terapkan & Atur ulang.

### 8.1 Uji di kantor (Drive & Google Sheets sungguhan, dua orang) — centang hasilnya di sini

Semua uji otomatis memakai Drive tiruan. Pakai tahun kotak pasir (mis. 2099) dengan beberapa rencana dummy; berkas "BBA 2099 — …"
di Drive dihapus manual sesudahnya. **A** menyunting di Drive, **B** di PRIMA.

- [ ] **U1 berkas gabungan.** A mengubah sel X dan Y di Sheets → ≤ 5 menit B melihat spanduk "Tinjau perubahan Drive" (jangan
  ditinjau dulu) → B mengubah Y (benturan) dan Z (sel yang tidak disentuh A) → ≤ 5 menit A membuka ulang: Z = nilai PRIMA tanpa
  warna, X **krem** + catatan "Diubah di Drive …", Y **merah** + catatan "BENTURAN — …". Dicatat per tempat buka: Google Sheets ·
  pratinjau Drive · Excel desktop. Lalu B meninjau & menerapkan → berkas kembali bersih. (Baris baru / sel di luar isian →
  berkas sengaja dibekukan, bukan galat.)
- [ ] **U4 kunci lembar di Sheets.** Mengetik di kolom hitungan / JUMLAH / kepala → ditolak? Hapus baris → ditolak? Sisip baris
  dan ketik di sel isian → boleh? Kalau Sheets mengabaikan kunci: sel terkunci yang diubah diabaikan saat dibawa balik dan
  disebut di tinjauan — catat, lalu putuskan apakah lembar PETUNJUK perlu diubah.
- [ ] **U5 penanda lewat Sheets.** B mengunduh Excel dari Cetak → A mengunggahnya ke Sheets sebagai berkas biasa, mengubah satu
  harga, File → Download → .xlsx → B **Unggah Excel yang disunting**. Pilihan tercentang otomatis = penanda bertahan; "potret
  paling mirip" tanpa centang = Sheets membuangnya (unggahan tetap jalan, pilih manual).
- [ ] **Arsip per catatan (Tahap G–H).** Kartu Admin "Arsip lampiran per catatan" tanpa galat; **Buka folder Drive** di rencana,
  surat penawaran, dan Detail Usulan (Usulan belum pernah dicoba di peramban) → isinya berkas catatan itu saja; akun tanpa
  akses folder induk ditolak; ganti nama rekanan → folder ikut berganti nama di putaran berikutnya; galat 403/404 hanya untuk
  berkas buatan akun lain.

