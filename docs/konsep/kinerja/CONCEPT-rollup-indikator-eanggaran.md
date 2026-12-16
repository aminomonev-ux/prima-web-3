# Konsep — Rollup indikator Renaksi dari E-Anggaran sampai Sasaran/Tujuan dan LKJIP Tabel 20

Status: **SELESAI Tahap 1–4 (kode & uji); data pilot 2026 belum diisi** (2026-12-16). Ringkasan eksekusi: §8.
Dasar: `docs/konsep/renaksi/CONCEPT-renaksi-pagu-rko.md` (§6c), `docs/konsep/renaksi/CONCEPT-renaksi-pilih-indikator.md`,
`docs/konsep/lkjip/CONCEPT-lkjip-tabel-dari-modul-peningkatan.md` (§10–§12).

Konsep ini menyambungkan tiga hal yang sudah ada, tetapi belum tersambung angkanya:

1. E-Anggaran — baris Master `uraian_ssk` sudah punya `renaksi_indikator_id` (satu indikator per baris).
2. Renaksi — baris indikator sudah punya kolom `induk_indikator_id`, tetapi tautannya belum diisi.
3. LKJIP — Tabel 20 sudah menampilkan Tujuan/Sasaran dengan anggaran dan realisasi, tetapi angkanya
   diambil lewat pencocokan **nama program**, bukan lewat pohon indikator.

---

## 1. Hasil cek data (hanya membaca)

Data Renaksi tahun 2026:

| Level | Baris | `induk_indikator_id` terisi |
|---|---:|---:|
| tujuan | 2 | 0 |
| sasaran | 3 | 0 |
| program | 10 | 0 |
| kegiatan | 14 | 0 |
| sub-kegiatan | 18 | 0 |
| **Total** | **47** | **0** |

Akibatnya, rollup eksplisit ke Sasaran belum bisa berjalan dari data sekarang. Yang bisa berjalan tanpa
tautan hanya entitas yang punya **satu** indikator (anak otomatis ikut induknya). Contoh nyata:
`PROGRAM PENUNJANG URUSAN PEMERINTAHAN DAERAH PROVINSI` punya 3 indikator program — CRR Total,
Persentase ketercapaian pelayanan umum/kepegawaian/keuangan, dan Persentase tingkat ketercapaian
kinerja. Tanpa tautan, anggaran sub kegiatan di bawahnya tidak bisa dipastikan milik indikator program
yang mana. Kalau dibagi ke ketiganya, angkanya dobel. Aturan aman ini sudah ada di
`lib/renaksi/pagu.ts`: anak yang belum tertaut di entitas berindikator banyak masuk **"belum tertaut"**,
tidak dibagi.

Keadaan kode yang relevan sekarang:

- `rencana_aksi.induk_indikator_id` sudah ada (soft-FK ke `rencana_aksi.id`, satu tingkat di atas, tahun
  sama). Validasi `assertIndukIndikator` sudah memeriksa tahun, level, dan nama entitas induk.
- `kinerja_master.renaksi_indikator_id` sudah ada untuk tipe `uraian_ssk`; API Master sudah memeriksa
  id dan jalur. `indikatorUntukJalur` sekarang sengaja mengembalikan indikator Program, Kegiatan, dan
  Sub Kegiatan di bawah jalur — itulah sebabnya dropdown Master menampilkan 5 pilihan pada satu sub
  kegiatan (3 program + 1 kegiatan + 1 sub kegiatan).
- `lib/kinerja/rekap-indikator.ts` (`hitungRekapIndikator`) sudah menjumlah pagu dan realisasi per
  indikator Renaksi bertanda, tetapi **belum** menaikkan angka ke indikator induk, dan belum memuat
  indikator level Sasaran/Tujuan.
- `lib/data/kinerja-indikator.ts` (`daftarIndikatorRenaksi`) sekarang hanya mengambil level program,
  kegiatan, sub-kegiatan dan belum memilih `induk_indikator_id`, `sasaran`, `tujuan`.
- `lib/lkjip/sumber/renaksi-cetak.ts` sudah memberi kunci baris indikator `ra:<id>` (cocok dengan
  `kunciIndikatorRenaksi`).
- Sumber kedua `kinerja-rekap` sudah punya `kelompok: 'indikator'`, tetapi barisnya hanya indikator
  yang punya tanda langsung (bukan rollup) dan belum dipakai Tabel 20.
- Tabel 20 (`tabel-20-efisiensi-sumber-daya`) sekarang memakai sumber kedua `kinerja-rekap` mode
  hierarki program (`kedalaman: 'program'`, `cocok: { jenis: 'program' }`), lalu mencocokkan baris
  Tujuan/Sasaran ke program di bawahnya lewat nama (`programCocok`).

---

## 2. Konsep 1–6 (lengkap, termasuk sambungan ke Sasaran/Tujuan dan LKJIP)

### 1) Pilihan indikator di Master/Rekening hanya indikator Sub Kegiatan

- Dropdown indikator Renaksi di tab **Master Rekening** (baris `uraian_ssk`) dan **Rekening** hanya
  menampilkan indikator level **sub-kegiatan** yang sesuai jalur Program → Kegiatan → Sub Kegiatan.
- Jika sub kegiatan tidak punya indikator sama sekali, tampilkan pesan yang jelas dan **opsi cadangan
  berlabel level** (misalnya indikator Kegiatan/Program terdekat) supaya baris tetap bisa disimpan
  selama masa peralihan.
- Data lama yang masih bertanda indikator Program/Kegiatan (tag level atas) tetap muncul saat edit
  dengan label levelnya, tidak hilang dan tidak dipaksa pindah. Validasi server (L68): tanda baru hanya
  boleh indikator sub-kegiatan yang jalurnya cocok; tag lama yang tidak diubah tetap diterima.

### 2) Satu baris Master menyimpan satu tanda indikator; anggaran menempel satu kali

- Baris Master `uraian_ssk` menyimpan satu `renaksi_indikator_id` (indikator Sub Kegiatan yang
  dipilih). Semua rekening/RKO/SSK di bawah uraian SSK itu ikut ke indikator tersebut lewat
  `penandaUntukUraianSsk` yang sudah ada.
- Pagu dan realisasi keuangan menempel **satu kali** di baris Master itu. Tidak ada angka yang disalin
  ke tabel lain. Rollup terjadi saat baca (Rekap/Cetak/LKJIP), bukan disimpan berulang.

### 3) Rollup mengikuti tautan eksplisit: Sub Kegiatan → Kegiatan → Program → Sasaran → Tujuan

- Saat rekap/cetak, angka indikator **induk** = angka langsung milik indikator itu + seluruh angka
  indikator anak yang tertaut kepadanya. Berlaku untuk **anggaran (pagu)** dan **realisasi keuangan**
  (akumulasi s/d bulan terpilih), serta persentase yang diturunkan dari jumlah mentahnya.
- Indikator yang dipilih pengguna di E-Anggaran ikut menentukan angka indikator Kegiatan, Program,
  Sasaran, dan Tujuan di atasnya.
- Realisasi memakai bahan E-Anggaran Rekap yang sama (`muatBahanRekap` + `hitungRekap`), jadi angka
  anggaran/realisasi per indikator berasal dari item SSK yang sama dengan Rekap Semua, bukan sumber
  hitung kedua.
- Angka indikator induk bersifat **inklusif** (sudah termasuk anak). Karena itu total Tujuan/Sasaran
  adalah angka indikator level itu sendiri, bukan penjumlahan baris semua level.

### 4) Syarat tautan dan aturan "belum tertaut"

Tautan `induk_indikator_id` harus lengkap, terutama:

- setiap indikator **Kegiatan** → salah satu indikator **Program** di bawah program yang sama;
- setiap indikator **Program** → salah satu indikator **Sasaran** di bawah sasaran yang sama;
- setiap indikator **Sasaran** → salah satu indikator **Tujuan** (bila angka Tujuan juga ingin
  di-rollup);
- Sub Kegiatan → Kegiatan mengikuti aturan yang sama.

Aturan yang dipakai (sama dengan `susunPaguRenaksi` di `lib/renaksi/pagu.ts`):

| Keadaan anak | Perlakuan |
|---|---|
| `induk_indikator_id` menunjuk indikator yang sah (satu tingkat di atas, tahun & entitas sama) | seluruh angkanya naik ke indikator induk itu |
| belum tertaut / tautan usang, dan entitas induk punya **tepat satu** indikator | otomatis naik ke indikator itu (tidak ambigu) |
| belum tertaut / tautan usang, dan entitas induk punya **lebih dari satu** indikator | **tidak dibagi**. Angka tetap masuk total entitas dan disebut "Rp X belum tertaut ke indikator" |
| sudah tertaut ke indikator Program/Kegiatan (tag lama di E-Anggaran) | angka tetap di indikator itu, lalu naik ke semua induknya sampai Sasaran/Tujuan |

Tautan yang salah (beda tahun, beda level, beda entitas) tidak dipakai untuk rollup dan dilaporkan
sebagai tautan tidak sah. Tidak ada tebakan dan tidak ada pembagian rata.

### 5) Total keseluruhan tetap sama dengan Rekap Semua

- Total dasar = seluruh item SSK E-Anggaran pada tahun, bulan, versi, dan saringan yang sama dengan
  Rekap Semua (termasuk item yang belum bertanda indikator).
- Angka indikator induk inklusif. **Jangan** menjumlahkan baris induk dengan baris anak saat mencetak
  total; total diambil dari angka Rekap Semua / total entitas teratas, bukan dari penjumlahan semua
  baris tampil.
- Selisih yang belum terpetakan ditampilkan eksplisit di catatan: "belum bertanda indikator" (item SSK
  tanpa penanda di Master) dan "belum tertaut" (anak yang tidak bisa ditentukan induk indikatornya).
  Dengan keadaan bersih (semua item bertanda Sub Kegiatan dan semua tautan lengkap), jumlah indikator
  Sub Kegiatan = jumlah indikator Sasaran = total Rekap Semua.
- Data lama yang masih bertanda indikator Program/Kegiatan tetap dihitung ke indikator itu dan semua
  induknya sampai Sasaran, jadi tidak hilang dan tidak dihitung dua kali.

### 6) LKJIP Tabel 20 dan tabel sasaran lain memakai hasil rollup yang sama

- Tabel yang menampilkan Tujuan/Sasaran dengan kolom anggaran & realisasi (terutama **Tabel 20 ·
  Efisiensi Sumber Daya**) membaca hasil rollup indikator yang sama dengan E-Anggaran.
- Pencocokan baris tidak lagi lewat nama program, tetapi lewat **id indikator Renaksi**:
  - sumber utama `renaksi-cetak` sudah memakai kunci baris `ra:<id>`;
  - sumber kedua `kinerja-rekap` mode rollup mengeluarkan baris per indikator Renaksi dengan kunci
    yang sama `ra:<id>` dan kolom `pagu`, `realKeu`, `pctKeu`, `sisa` (inklusif);
  - resep tabel memakai `cocok: { jenis: 'indikator' }` yang sudah ada di `lib/lkjip/tautan.ts`.
- Dengan begitu tidak ada dua jalur hitung. Angka Sasaran di LKJIP = angka Sasaran hasil rollup
  E-Anggaran. Aturan lama "satu pemilik rupiah di antara beberapa indikator" (`tanpaRupiah`) tidak
  dipakai pada mode rollup ini, sebab tiap baris adalah indikator yang berbeda dan angkanya sudah
  inklusif menurut pohonnya.
- Dokumen LKJIP lama yang masih memakai mode nama program tetap berjalan seperti sekarang sampai
  penulisnya memperbarui resep ke mode indikator. Tidak ada peralihan diam-diam.
- Untuk saringan/fokus: rollup mengikuti baris yang tampil (§11 konsep LKJIP) — sasaran/tujuan =
  jumlah cabang yang lolos saringan.

---

## 3. Rincian teknis

### 3.1 Sumber angka E-Anggaran

```
item SSK (pagu, realKeu, realKeuBulanIni s/d bulan)
   │  penandaUntukUraianSsk(master uraian_ssk, daftar indikator)
   ▼
anggaran langsung per indikator (rencana_aksi.id)
   │  + rollup induk_indikator_id (tahun sama)
   ▼
angka inklusif setiap indikator: sub-kegiatan → kegiatan → program → sasaran → tujuan
   │
   ├─► Cetak/Laporan E-Anggaran mode Per Indikator Renaksi
   └─► sumber kedua LKJIP `kinerja-rekap` mode rollup → Tabel 20 / tabel sasaran
```

- Bahan item dan realisasi tetap dari `muatBahanRekap` / `hitungRekap`; jangan membuat pembaca
  realisasi kedua.
- Pemetaan item ke indikator tetap lewat `penandaUntukUraianSsk` (Master `uraian_ssk` + jalur).
- Fungsi rollup dibuat murni (tanpa DB) dan menerima:
  - seluruh baris `rencana_aksi` tahun itu: `id`, `level`, `program`, `kegiatan`, `sub_kegiatan`,
    `tujuan`, `sasaran`, `indikator`, `induk_indikator_id`;
  - angka langsung per indikator: `{ id, pagu, realKeu }` (hasil pengelompokan item SSK).
- Keluaran: untuk tiap indikator `{ id, pagu, realKeu, pctKeu, sisa }` inklusif, plus daftar entitas yang
  punya `belumTertaut` per level, plus total `belumBertanda` (item tanpa penanda), dan total Rekap Semua.
- Kunci entitas & induk memakai aturan yang sama dengan `lib/renaksi/pagu.ts`
  (`kunciEntitas`, `kunciInduk`, urutan naik kegiatan → program → sasaran → tujuan). Sebaiknya aturan
  kunci itu diekspor dari satu modul bersama agar pagu Renaksi dan E-Anggaran tidak punya dua definisi
  induk yang bisa berbeda. Uji paritas: untuk masukan angka yang sama, hasil rollup harus sama dengan
  `susunPaguRenaksi`.
- Pembaca data indikator untuk rollup harus memuat **semua level** (`tujuan`, `sasaran`, `program`,
  `kegiatan`, `sub-kegiatan`) dan kolom `induk_indikator_id`. Ini ditambahkan sebagai pembaca/parameter
  baru; `daftarIndikatorRenaksi` yang dipakai validasi jalur Master tetap dibatasi seperti sekarang.

### 3.2 Algoritma rollup (sama untuk anggaran dan realisasi)

1. Kelompokkan baris per level dan per entitas (nama jalur persis, tanpa normalisasi baru).
2. Angka langsung tiap indikator = jumlah item SSK bertanda indikator itu (pagu, realKeu).
3. Naik berurutan: `kegiatan` → `program` → `sasaran` → `tujuan`.
4. Untuk tiap entitas induk pada level itu:
   - kumpulkan anak langsung (level satu di bawah) pada entitas yang sama;
   - anak yang `induk_indikator_id`-nya salah satu indikator entitas ini → jumlahkan ke indikator itu;
   - anak belum tertaut & entitas berindikator satu → jumlahkan ke indikator tunggal itu;
   - selain itu → masukkan ke `belumTertaut` entitas, **jangan** dibagi;
   - total entitas = jumlah seluruh anak langsung (termasuk yang belum tertaut), dipakai sebagai angka
     entitas dan bahan naik ke level berikutnya.
5. Angka inklusif indikator = angka langsung + sumbangan anak yang tertaut.
6. `pctKeu = round(realKeu / pagu × 100, 2)` dari jumlah mentah; `sisa = pagu − realKeu`.
7. Total Rekap Semua dihitung dari seluruh item SSK sebelum pengelompokan; jangan dari penjumlahan
   baris yang tampil.

### 3.3 Contoh nyata (program 3 indikator)

`PROGRAM PENUNJANG URUSAN PEMERINTAHAN DAERAH PROVINSI` punya 3 indikator program (CRR Total,
pelayanan umum/kepegawaian/keuangan, tingkat ketercapaian kinerja). Anggaran sub kegiatan
`Penyediaan Gaji dan Tunjangan ASN` bertanda indikator sub kegiatan `Jumlah Orang yang Menerima Gaji
dan Tunjangan ASN`.

- Selama indikator Kegiatan dan ketiga indikator Program belum ditautkan:
  - angka sub kegiatan tetap muncul di indikator sub kegiatan;
  - di entitas Kegiatan/Program angka itu masuk total entitas dan disebut "belum tertaut", tidak masuk
    ke salah satu dari 3 indikator Program;
  - total Rekap Semua tetap memuat angka itu.
- Setelah indikator Kegiatan ditautkan ke salah satu indikator Program, dan indikator Program
  ditautkan ke salah satu indikator Sasaran:
  - angka naik ke indikator Kegiatan → indikator Program terpilih → indikator Sasaran terpilih →
    (bila ditautkan) indikator Tujuan;
  - indikator Program yang tidak dipilih tidak mendapat angka itu;
  - total Sasaran = total Rekap Semua untuk cabang yang tampil.

### 3.4 Bentuk perubahan yang direncanakan (belum dikerjakan)

| Bagian | Perubahan yang direncanakan |
|---|---|
| `lib/renaksi/rollup-indikator.ts` (baru, murni) | fungsi rollup angka per indikator (pagu/realKeu), `belumTertaut`, total entitas |
| `lib/kinerja/rekap-indikator.ts` | memakai rollup; baris indikator jadi inklusif; total tetap Rekap Semua; simpan `belumTertaut`/`tanpaPenanda` untuk catatan |
| `lib/data/kinerja-indikator.ts` + endpoint indikator Renaksi | pembaca semua level + `induk_indikator_id` untuk rollup; validasi Master tetap memakai daftar level yang ada |
| `app/(dashboard)/kinerja/_tabs/MasterTab.tsx`, `RekeningTab.tsx` | dropdown hanya sub-kegiatan; fallback berlabel level; tag lama tetap tampil |
| `app/api/kinerja/master/route.ts` | tolak tanda baru non-sub-kegiatan; izinkan tag lama yang tidak diubah saat edit |
| `lib/lkjip/sumber/kinerja-rekap.ts` | setelan baru `kelompok: 'indikator'` + `gulung: true` (nama final saat eksekusi): baris semua indikator kunci `ra:<id>` dengan angka inklusif |
| `lib/lkjip/sumber/templat.ts` | Tabel 20 memakai sumber kedua mode rollup + `cocok: { jenis: 'indikator' }` |
| LKJIP tabel sasaran lain | pakai resep yang sama bila menampilkan anggaran/realisasi per sasaran |
| `lib/lkjip/tautan.ts` | tidak perlu pencocok baru; pastikan `tanpaRupiah` tidak menyembunyikan angka mode rollup |

Tidak perlu migrasi DB untuk fitur ini: kolom `induk_indikator_id` dan `renaksi_indikator_id` sudah ada.
Bila kelak dibuat kolom/penanda audit baru, ikuti aturan migrasi wajib dan `docs/schema-mysql.sql`.

---

## 4. Cara melengkapi `induk_indikator_id` yang masih kosong

### 4.1 Target tautan

Untuk setiap tahun yang ingin di-rollup:

1. Semua indikator **kegiatan** → pilih satu indikator **program** di entitas program yang sama.
2. Semua indikator **program** → pilih satu indikator **sasaran** di entitas sasaran yang sama.
3. Semua indikator **sasaran** → pilih satu indikator **tujuan** di entitas tujuan yang sama.
4. (Sub kegiatan → kegiatan) lakukan dengan aturan yang sama; untuk data 2026 jumlah baris sub kegiatan
   18 dan semuanya masih kosong.

Satu indikator anak hanya boleh punya satu induk (kolom satu nilai). Bila entitas induk hanya punya
satu indikator, sistem boleh mengisi otomatis; bila lebih dari satu, manusia harus memilih.

### 4.2 Jalur pengisian yang disediakan

1. **Data Entry Renaksi (sudah ada)** — pilih indikator induk saat menambah/mengubah baris indikator.
   Validasi yang sudah ada (`assertIndukIndikator`) dipakai ulang, jangan ditulis ulang.
2. **Layar/tab "Tautan Induk" di Renaksi (baru, Tahap 1)** — satu tempat untuk melihat dan mengisi
   tautan yang kosong:
   - daftar per entitas: indikator anak (level di bawah) dan calon indikator induk (level di atas,
     entitas sama, tahun sama);
   - bila calon induk hanya satu → disarankan/terisi otomatis; bila lebih dari satu → dropdown wajib
     pilih, tidak ada pilihan bawaan ke indikator pertama;
   - simpan borongan per entitas dalam satu transaksi per tahun (kunci `kunciTahunRenaksi`, pola yang
     sudah dipakai), validasi tiap baris dengan aturan yang sama, catat audit;
   - tampilkan ringkasan: berapa baris tertaut, berapa yang masih kosong, dan berapa entitas yang
     berindikator banyak (perlu keputusan manusia).
3. **Isi bawaan saat membuat/menyalin indikator** — bila entitas induk hanya punya satu indikator,
   `induk_indikator_id` langsung diisi. Bila lebih dari satu, biarkan kosong dan tampilkan sebagai
   "belum tertaut" (jangan menebak). Ini sejalan dengan aturan `idIndikatorTunggal`.
4. **Impor/CSV Renaksi (opsional)** — terima kolom `induk_indikator_id` atau kunci baris induk; validasi
   server tetap memakai `assertIndukIndikator`. Impor tanpa kolom itu membiarkan tautan kosong.
5. **Duplikasi Tahun (sudah ada)** — pemetaan ulang `induk_indikator_id` ke id tahun baru tetap dipakai;
   jangan putus. Tahun baru dengan tautan lengkap langsung bisa di-rollup.
6. **Laporan "belum tertaut"** — daftar per tahun/level/entitas yang masih kosong, dipakai sebagai
   daftar kerja pengisian dan sebagai catatan di Cetak/LKJIP.

### 4.3 Batasan validasi

- Induk harus tahun sama, level tepat satu di atas, dan nama entitas cocok dengan kolom induk baris
  anak (`program`/`kegiatan`/`sasaran`/`tujuan`). Aturan `assertIndukIndikator` yang sudah ada menjadi
  satu-satunya pagar.
- Nama program/kegiatan/sasaran di Renaksi dapat memuat bintang penanda; pembersih nama yang dipakai
  harus yang sudah ada di proyek, jangan membuat normalisasi kedua.
- Indikator induk yang masih punya anak tidak bisa dihapus (dialog "Lepas tautan & hapus" sudah ada);
  memindahkan baris anak ke entitas lain harus melepas/mengganti tautan yang tidak lagi cocok.
- Tidak ada pembagian otomatis ke beberapa induk. Anak yang belum tertaut tetap dihitung di total
  entitas, tetapi tidak masuk angka indikator mana pun.

### 4.4 Urutan pengisian data 2026 (pilot)

1. Isi tautan **program → sasaran** (10 baris indikator program; pilih salah satu dari indikator
   sasaran yang cocok).
2. Isi tautan **kegiatan → program** (14 baris indikator kegiatan).
3. Isi tautan **sasaran → tujuan** (3 baris indikator sasaran) bila angka Tujuan ikut ditampilkan.
4. Isi tautan **sub-kegiatan → kegiatan** (18 baris) bila angka per indikator sub kegiatan juga ingin
   digulung; untuk kebutuhan Sasaran, langkah 1–3 sudah membuat angka sub kegiatan naik lewat entitas
   masing-masing hanya jika rantai kegiatannya tertaut.
5. Periksa laporan: tidak ada lagi entitas berindikator banyak yang punya anak belum tertaut, dan
   jumlah angka indikator Sasaran = total Rekap Semua (catatan `belumBertanda` = 0).

### 4.5 Kueri cek (hanya membaca)

Ringkasan tautan per level:

```sql
SELECT level, COUNT(*) AS baris,
       SUM(induk_indikator_id IS NOT NULL) AS tertaut,
       SUM(induk_indikator_id IS NULL) AS belum_tertaut
FROM rencana_aksi
WHERE tahun = 2026
GROUP BY level;
```

Anak yang belum tertaut beserta jumlah calon induknya:

```sql
SELECT c.id, c.level, c.program, c.kegiatan, c.sub_kegiatan, c.tujuan, c.sasaran,
       c.indikator,
       (SELECT COUNT(*) FROM rencana_aksi p
        WHERE p.tahun = c.tahun
          AND p.level = CASE c.level
            WHEN 'sub-kegiatan' THEN 'kegiatan'
            WHEN 'kegiatan'     THEN 'program'
            WHEN 'program'      THEN 'sasaran'
            WHEN 'sasaran'      THEN 'tujuan'
          END
          AND (
            (c.level = 'sub-kegiatan' AND p.program = c.program AND p.kegiatan = c.kegiatan)
            OR (c.level = 'kegiatan' AND p.program = c.program)
            OR (c.level = 'program'  AND p.program = c.sasaran)
            OR (c.level = 'sasaran'  AND p.program = c.tujuan)
          )) AS calon_induk
FROM rencana_aksi c
WHERE c.tahun = 2026
  AND c.level <> 'tujuan'
  AND c.induk_indikator_id IS NULL
ORDER BY FIELD(c.level, 'sasaran', 'program', 'kegiatan', 'sub-kegiatan'), c.id;
```

Tautan yang menunjuk induk tidak sah (beda tahun/level/entitas):

```sql
SELECT a.id, a.level, a.program, a.kegiatan, a.tujuan, a.sasaran, a.indikator,
       a.induk_indikator_id, i.level AS level_induk, i.tahun AS tahun_induk
FROM rencana_aksi a
LEFT JOIN rencana_aksi i ON i.id = a.induk_indikator_id
WHERE a.tahun = 2026
  AND a.induk_indikator_id IS NOT NULL
  AND (i.id IS NULL OR i.tahun <> a.tahun);
```

---

## 5. LKJIP Tabel 20 dan tabel sasaran — rencana rinci

### 5.1 Keadaan sekarang

Tabel 20 di `lib/lkjip/sumber/templat.ts`:

- sumber utama `renaksi-cetak` mode flat, level Tujuan + Sasaran;
- sumber kedua `kinerja-rekap` mode hierarki, `kedalaman: 'program'`, `cocok: { jenis: 'program' }`;
- baris Tujuan/Sasaran mencocokkan program di bawahnya lewat `programCocok`, lalu rupiah dijumlahkan
  (`nilaiKedua`). Ada aturan `tanpaRupiah` untuk program berindikator banyak.

Masalahnya: jalur ini menghitung lewat nama program, bukan lewat pohon indikator. Kalau rollup
indikator juga dibuat, akan ada dua jalur hitung untuk angka yang sama.

### 5.2 Rencana

1. Tambah mode rollup pada sumber `kinerja-rekap` (setelan kelompok indikator yang sudah ada ditambah
   penanda gulung, misalnya `gulung: true`):
   - baris = semua indikator Renaksi tahun itu yang relevan (semua level, urut level & urutan Renaksi);
   - kunci baris = `ra:<id>` (sama dengan kunci baris `renaksi-cetak`);
   - kolom = `pagu`, `realKeu`, `pctKeu`, `sisa` inklusif hasil rollup; boleh ditambah kolom identitas
     (`level`, `indikator`, nama jalur) untuk tampilan;
   - catatan = daftar `belumTertaut`, jumlah item `belumBertanda`, dan total Rekap Semua;
   - saringan `fProgram`/`fKegiatan`/`fSubKegiatan` diterapkan sebelum rollup, sehingga angka induk
     mengikuti cabang yang tampil.
2. Ubah resep Tabel 20 ke sumber kedua mode rollup dengan `cocok: { jenis: 'indikator' }`; pencocokan
   `ra:<id>` sudah didukung `kunciCocokBaris`/`cocokUntuk` di `lib/lkjip/tautan.ts` — tidak perlu
   pencocok baru.
3. Pastikan baris utama Tujuan/Sasaran di `renaksi-cetak` memang satu baris per indikator dan
   kuncinya `ra:<id>` (sudah begitu di `lib/lkjip/sumber/renaksi-cetak.ts`). Baris yang tidak punya id
   indikator (mis. baris entitas tanpa indikator) tidak mendapat angka sumber kedua — tampil "—",
   bukan angka tebakan.
4. Matikan aturan `tanpaRupiah` untuk mode rollup: tiap baris adalah indikator sendiri dengan angka
   inklusif, bukan satu pagu bersama yang diulang. Jangan sampai angka sasaran atau indikator saudara
   disembunyikan.
5. Dokumen lama: resep yang sudah tersimpan dengan mode hierarki program tetap berjalan. Penulis atau
   template dapat memilih/Perbarui ke mode indikator setelah tautan tahun itu lengkap. Jangan
   memigrasikan otomatis tanpa persetujuan.
6. Tabel sasaran lain yang menampilkan anggaran/realisasi (mis. varian Tabel 20 dan kebutuhan Tabel 21
   bila nanti diberi kolom rupiah) memakai resep mode rollup yang sama. Tidak ada perhitungan nama
   program kedua di jalur yang sama.

---

## 6. Pentahapan eksekusi

Setiap tahap berhenti dan diuji sebelum tahap berikutnya. Tidak ada perubahan kode pada dokumen ini.

### Tahap 0 — Verifikasi dan pengukuran (baca saja)

- Jalankan kueri §4.5 pada data 2026; catat jumlah tautan kosong per level dan entitas berindikator
  banyak.
- Periksa berapa item SSK yang `uraian_ssk`-nya belum bertanda dan berapa yang tag-nya masih level
  Program/Kegiatan.
- Pastikan endpoint indikator Renaksi belum memuat `induk_indikator_id` dan level sasaran/tujuan
  (sudah diperiksa di konsep ini), lalu catat daftar pemanggil `hitungRekapIndikator` dan
  `daftarIndikatorRenaksi` sebagai dampak L69.
- Keluarkan: laporan singkat + daftar berkas yang akan disentuh.

### Tahap 1 — Melengkapi tautan induk Renaksi

- Tambah layar "Tautan Induk" (atau perluasan Data Entry) untuk mengisi tautan kosong per entitas,
  dengan calon induk hanya dari level satu di atas, tahun dan entitas yang sama.
- Isi otomatis hanya untuk entitas berindikator tunggal; entitas berindikator banyak wajib dipilih
  manusia. Simpan borongan per tahun dengan validasi `assertIndukIndikator`, kunci tahun, dan audit.
- Pastikan penambahan baris baru, impor, duplikasi tahun, pindah entitas, dan hapus indikator
  memperlakukan `induk_indikator_id` dengan benar (jangan memutus tautan diam-diam).
- Isi data 2026 sebagai pilot sesuai urutan §4.4.
- **Bukti selesai**: laporan belum tertaut = 0 untuk entitas berindikator banyak yang punya anak, atau
  daftar sisa disetujui pemilik; tidak ada tautan lintas entitas/tahun.

### Tahap 2 — Batasi pilihan indikator Master/Rekening ke Sub Kegiatan

- Ubah `indikatorUntukJalur`/pemanggilnya untuk dropdown Master dan Rekening: hanya level
  sub-kegiatan + jalur cocok.
- Tambahkan fallback berlabel level bila sub kegiatan tidak punya indikator; tag lama level atas tetap
  muncul saat edit dan tidak ditolak selama tidak diubah.
- Tegakkan aturan yang sama di API Master (L68): tanda baru harus sub-kegiatan sesuai jalur; tag lama
  dipertahankan saat edit kolom lain.
- **Bukti selesai**: uji pemilihan, fallback, edit tag lama, validasi tolok id/jalur/level; layar
  Master dan Rekening menampilkan daftar yang sama.

### Tahap 3 — Rollup angka per indikator di E-Anggaran

- Buat fungsi murni rollup (pagu & realKeu) dengan aturan §3.2; uji paritas dengan `susunPaguRenaksi`.
- Tambahkan pembaca indikator semua level + `induk_indikator_id`; pakai di sumber data rollup.
- Ganti perhitungan mode per indikator Rekap/Cetak/Laporan agar baris indikator inklusif dan total
  sama dengan Rekap Semua; tampilkan `belumTertaut` dan `belumBertanda` di catatan.
- Tetap simpan angka langsung per indikator (opsional sebagai rincian) agar bisa diaudit, tetapi
  jangan dijumlahkan bersama angka induk saat total.
- **Bukti selesai**: uji unit rollup (kasus tertaut, tunggal, banyak-belum-tertaut, tautan usang, tag
  lama level atas), uji total = Rekap Semua pada data uji, dan uji layar/Cetak per indikator.

### Tahap 4 — LKJIP Tabel 20 dan tabel sasaran

- Tambah mode rollup sumber `kinerja-rekap` (baris `ra:<id>`, angka inklusif, saringan sebelum rollup,
  catatan bucket).
- Ubah template Tabel 20 ke `cocok: { jenis: 'indikator' }`; sesuaikan perlakuan `tanpaRupiah`.
- Pastikan tabel sasaran lain yang butuh anggaran/realisasi memakai resep yang sama.
- **Bukti selesai**: uji `test-lkjip-tabel-tertaut`/uji sumber: baris sasaran Tabel 20 cocok dengan
  rollup E-Anggaran, tidak ada dobel saat beberapa indikator di satu entitas, dokumen lama tetap
  berjalan, catatan belum tertaut/belum bertanda muncul.

### Tahap 5 — Regresi, rilis, dan pembersihan

- Jalankan uji terfokus yang menyentuh perubahan: aturan indikator Renaksi, rekap indikator, LKJIP
  tertaut, pagu Renaksi, serta uji baru rollup.
- Perbarui dokumen konsep terkait (status selesai, daftar berkas, hasil uji) dan daftar L69 untuk
  pemanggil yang terdampak.
- Rilis bertahap: aktifkan tampilan rollup/LKJIP mode indikator setelah data pilot lengkap; pertahankan
  mode lama sebagai cadangan sampai pemilik menyetujui penggantian.
- Tidak ada perubahan skema DB pada rencana ini; bila saat eksekusi ternyata perlu kolom/tabel baru,
  wajib migrasi terdaftar dan pembaruan `docs/schema-mysql.sql`.

---

## 8. Hasil eksekusi (2026-12-16)

Tahap 1–4 sudah dikerjakan; tidak ada migrasi/skema DB baru.

| Tahap | Hasil |
|---|---|
| 1 — Tautan Induk | `lib/renaksi/tautan-induk.ts` (murni, calon induk & saran hanya untuk calon tunggal), `daftarTautanInduk`/`simpanTautanInduk` di `lib/data/rencana-aksi.ts` (gembok tahun, transaksi, `assertIndukIndikator`, audit `RA_TAUTAN_INDUK`), route `GET/POST /api/rencana-aksi/tautan-induk`, layar **Renaksi → Data Entry → Tautan Induk** (`TautanIndukPanel.tsx`). Izin mengikuti menu Data Entry. Susulan 2026-12-16: `susunTautanInduk` mengunci grup per induk yang tercatat (program per sasaran, sasaran per tujuan) agar program bernama sama di dua sasaran tidak menyatukan calon induk; di data 2026, PROGRAM PENUNJANG URUSAN PEMERINTAHAN DAERAH PROVINSI punya baris program di Sasaran Pelayanan dan Pengelolaan Risiko, kini tampil sebagai dua kartu dengan calon induk masing-masing. |
| 2 — Master/Rekening | `indikatorSubKegiatanUntukJalur`, `opsiIndikatorMaster`, `indikatorSahUntukJalur` di `lib/kinerja/indikator-renaksi.ts`. Dropdown Master/Rekening hanya sub-kegiatan; cadangan berlabel level bila sub kegiatan belum punya indikator; tag lama level atas tetap tampil dan diterima selama tidak diubah. API Master POST/PUT dan `kinerja-master-ubah` memakai aturan yang sama; isi bawaan hanya dari sub-kegiatan tunggal. |
| 3 — Rollup E-Anggaran | `lib/renaksi/rollup-indikator.ts` (murni, kunci entitas/induk diekspor dari `lib/renaksi/pagu.ts`, paritas dengan `susunPaguRenaksi`). Susulan 2026-12-16: kunci entitas program memuat sasaran (`sasaran\u0000program`), `petakanAnakPerIndukRenaksi` memetakan kegiatan ke entitas program dari indikator tertaut (atau program pertama bila belum tertaut) dan tiap entitas anak dimiliki satu induk, sehingga program bernama sama di dua sasaran tidak dihitung ganda ke Sasaran/Tujuan (uji F1–F3). `daftarIndikatorRenaksiRollup` (semua level + `induk_indikator_id`; `daftarIndikatorRenaksi` tetap 3 level untuk validasi). `hitungRekapIndikator` kini inklusif, total = Rekap Semua, melaporkan `belumTertaut` & `tautanTidakSah`; Cetak/Laporan/Drive memakai daftar semua level. Tampilan Cetak/Laporan per Indikator (beserta Excel/PDF/Drive dan Salin ke LKJIP) menambah kolom **Tingkat** berisi Tujuan/Sasaran/Program/Kegiatan/Sub Kegiatan agar asal level tiap indikator rollup terbaca. Mode lama `kelompok:'indikator'` tanpa `gulung` tetap perilaku langsung. |
| 4 — LKJIP Tabel 20 | Sumber `kinerja-rekap` menerima `kelompok:'indikator'` + `gulung:true`: baris kunci `ra:<id>`, kolom `pagu/realKeu/pctKeu/sisa` inklusif, saringan `fProgram/fKegiatan/fSubKegiatan` diterapkan sebelum rollup, catatan memuat belum bertanda/belum tertaut/total Rekap Semua. Tabel 20 memakai resep ini dengan `cocok:{jenis:'indikator'}`; `tanpaRupiah` tidak berlaku untuk mode ini. Baris Tujuan disembunyikan angka sumber keduanya secara bawaan; centang `tampilkanAngkaTujuan` di bagian Sumber kedua membuka angka Tujuan. Dokumen lama tanpa `gulung` tetap berjalan. |

Uji terfokus yang lulus (2026-12-16):

- `npx tsx scripts/test-rollup-indikator.mts` — 27 lulus (rollup, paritas pagu, pilihan Master, rekap inklusif, sumber LKJIP rollup, tanpaRupiah, opsi angka Tujuan, Tautan Induk, rollup/pagu program kembar lintas sasaran).
- `npx tsx scripts/test-kinerja-rekap-indikator.mts` — 16 lulus.
- `npx tsx scripts/test-kinerja-indikator-renaksi.mts` — 12 lulus.
- `npx tsx scripts/test-lkjip-tahap123.mts` — 55 lulus.
- `npx tsx scripts/test-lkjip-dua-sumber.mts` — 35 lulus.
- `npx tsx scripts/test-lkjip-tabel-tertaut.mts` — 203 lulus.
- `npx tsx --env-file=.env.local scripts/test-kinerja-indikator-db.mts` — 15 lulus (termasuk simpan Tautan Induk di kotak pasir 2098).
- `npx tsc --noEmit` — bersih; `node scripts/_pagar-menu.mjs` — bersih.

Catatan operasional: data 2026 belum punya tautan (`induk_indikator_id` masih NULL semua; 45 baris anak belum tertaut dari 47 baris, 34 grup Tautan Induk, 14 perlu keputusan). Isi lewat **Renaksi → Data Entry → Tautan Induk** (mulai dari Program → Sasaran, lalu Kegiatan → Program, Sasaran → Tujuan, Sub Kegiatan → Kegiatan). Selama belum lengkap, angka induk hanya menerima anak yang tertaut/berindikator tunggal; sisanya tampil di catatan `belumTertaut` dan tetap masuk total Rekap Semua. Dokumen LKJIP lama tetap memakai resep tersimpan sampai penulisnya memakai Tabel 20 baru atau mencentang `Rollup angka` di sumber kedua.

---

## 7. Risiko dan pagar

| Risiko | Pagar |
|---|---|
| Angka dobel karena induk + anak dijumlahkan | total diambil dari Rekap Semua; angka induk inklusif; aturan cetak total tidak menjumlah semua baris |
| Angka dibagi ke beberapa indikator induk | anak belum tertaut di entitas berindikator banyak masuk `belumTertaut`, tidak dibagi |
| Tautan salah/using | validasi tahun, level, entitas, dan laporan tautan tidak sah; tautan salah tidak dipakai rollup |
| Dua jalur hitung E-Anggaran vs LKJIP | LKJIP mode baru memakai hasil rollup yang sama lewat `kinerja-rekap` dan kunci `ra:<id>` |
| Tag lama hilang | tag Program/Kegiatan tetap diterima, dihitung di indikator itu dan naik ke induknya |
| Dokumen LKJIP lama berubah tiba-tiba | resep lama tetap berjalan; peralihan ke mode indikator dipilih sadar |
| Data belum lengkap | rollup tetap jalan untuk bagian yang tertaut; sisa dilaporkan di catatan, tidak ditebak |
