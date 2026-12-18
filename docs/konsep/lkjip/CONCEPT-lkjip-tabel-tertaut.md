# Konsep — Tabel LKJIP yang Tertaut ke Modul (E-Anggaran & Renaksi)

Status: **Tahap 1 & 2 dikerjakan** (2026-10-14). Catatan pelaksanaan di §17 (Tahap 1) dan §18 (Tahap 2).

## 1. Kebutuhan

Bab III LKJIP hampir selalu memuat dua tabel yang angkanya sudah ada di PRIMA:

- **Capaian kinerja** — target vs realisasi indikator (modul Renaksi).
- **Realisasi anggaran** — pagu vs realisasi (modul E-Anggaran).

Sekarang keduanya diketik ulang di blok Tabel LKJIP, dan angka yang diketik ulang lambat laun
berbeda dengan sumbernya. Yang diminta: blok Tabel bisa **mengambil** tabel dari menu Cetak
E-Anggaran dan menu Cetak Renaksi, dengan **bentuk yang diatur sendiri** (jumlah kolom, judul,
gabungan sel judul, kolom mana diisi dari kolom sumber mana).

## 2. Keputusan yang sudah disepakati

| # | Keputusan | Alasan singkat |
|---|---|---|
| K1 | **Salinan bertaut**, bukan tautan hidup dan bukan salin-sekali | Dokumen diam sampai orangnya menekan **Perbarui**; bentuk tidak hilang saat diperbarui |
| K2 | Sel yang diisi dari sumber **dikunci**; bebas sepenuhnya lewat **Lepas Tautan** | Angka ketikan tangan di atas data sumber = dua sumber kebenaran |
| K3 | Keterangan "Sumber: … ditarik …" **hanya di editor**, tidak tercetak di Word | Keputusan pemilik |
| K4 | Sumber Renaksi = **tabel menu Cetak Renaksi**; Target (Data Entry) / Realisasi bisa dipilih | Keputusan pemilik |
| K5 | **Kolom rumus** ikut (mis. Sisa = Pagu − Realisasi); Word menerima ANGKA, bukan rumus | Keputusan pemilik |
| K6 | Gabung sel di **badan** tabel diganti aturan per kolom **"gabung otomatis"**; kepala tabel tetap bebas digabung | Gabungan per nomor baris rusak begitu jumlah baris berubah (§6.3) |

## 3. Yang disimpan di blok

Tidak ada tabel/kolom/migrasi baru: semuanya masuk `lkjip_block.payload` (JSON) blok TABEL yang
sudah ada. Bentuk tabelnya tetap bentuk lama (`kolom`, `headerRows`, `rows`, sel ber-`cs`/`rs`/`nf`),
jadi **`docgen.ts` tidak berubah** — Word membaca sel seperti biasa. Yang ditambahkan satu field:

```ts
tautan?: {
  sumber:  'kinerja-rekap' | 'renaksi-cetak'
  setelan: SetelanKinerjaRekap | SetelanRenaksiCetak   // Zod per sumber
  /** Sejajar dengan `kolom` tabel — pemetaan menempel pada KOLOM, bukan posisi. */
  kolom: Array<{
    isi:
      | { jenis: 'sumber'; kunci: string; kunciLain?: string[] }  // kolom sumber, mis. 'realKeu' (+ kolom gabungan, §6.5)
      | { jenis: 'nomor' }                        // nomor urut dihitung ulang
      | { jenis: 'rumus'; ekspresi: string }      // mis. '=C-D'
    gabungSama?: boolean                          // §6.3
    bertingkat?: boolean                          // §6.4
  }>
  /** Kunci baris badan, sejajar dengan baris sesudah `headerRows`. */
  kunciBaris: string[]
  sembunyi:   string[]          // kunci baris yang disembunyikan
  ditarikPada: string           // 'YYYY-MM-DD HH:MM' WIB
  ringkas:    string            // "E-Anggaran · Rekap s/d Desember 2026 · Versi Berlaku"
  catatan:    string[]          // catatan sumber saat ditarik (§9)
}
```

**Jebakan:** `TabelPayloadSchema` (Zod) membuang kunci yang tidak dikenalnya. Kalau `tautan`
lupa didaftarkan di skema, resepnya hilang diam-diam saat Simpan — tabelnya tampak benar,
tombol Perbarui lenyap begitu halaman dimuat ulang. Wajib diuji bolak-balik lewat skema.

## 4. Dua pintu, satu resep

1. **Ambil dari Modul** (tabel baru/kosong): pilih sumber → setelan → pratinjau → pilih kolom →
   kepala tabel dibuat satu baris dari judul kolom sumber, lalu bisa diubah/ditambah baris
   kepala dan digabung.
2. **Hubungkan ke Modul** (tabel yang sudah dibentuk sendiri, mis. 5 kolom dengan kepala 2
   baris yang digabung): kepala tabel milik pengguna **tidak disentuh**; tiap kolom diberi
   pilihan **"Isi dari…"**. Kalau tabelnya sudah berisi ketikan, badan tabel diganti — ditanya dulu.

Keduanya berujung pada `tautan` yang sama. Kolom tanpa "Isi dari" menahan tombol Masukkan
(kolom isian tangan baru ada di Tahap 2).

## 5. Isi kolom

| Jenis | Isi | Catatan |
|---|---|---|
| Kolom sumber | Nilai kolom sumber apa adanya | Format mengikuti jenis kolom sumber (Rp / % / angka / teks), boleh diganti |
| Nomor urut | 1, 2, 3 … dihitung ulang | Kolom "No" sumber berlubang begitu ada baris disembunyikan (1, 2, 4, 5) — ini jalan keluarnya |
| Rumus | Ekspresi per baris dengan huruf kolom LKJIP: `=C-D`, `=D/C`, `=ROUND(D/C,4)` | Lihat §5.1 |

### 5.1 Kolom rumus

- Ditulis dengan **huruf kolom tabel LKJIP tanpa nomor baris** (`=C-D`), berlaku untuk tiap
  baris badan. Fungsi yang tersedia = fungsi tabel LKJIP yang sudah ada (`SUM`, `ROUND`, `IF`,
  `ABS`, `MIN`, `MAX`, …) — evaluator `lib/lkjip/tabel.ts` dipakai ulang, tidak ditulis kedua.
- Dihitung **saat ditarik/diperbarui**, hasilnya disimpan sebagai **angka**. Word tidak pernah
  menerima rumus.
- Gagal hitung (bagi nol, kolom kosong) → **"—"**, bukan `#ERR`. `displayValue` sekarang
  menulis `#ERR`, dan itu akan tercetak di dokumen resmi.
- Hanya sebaris (tidak boleh menunjuk baris lain) — baris badan berganti tiap Perbarui.

### 5.2 Jebakan format persen

Sel tabel LKJIP memakai aturan Excel: nilai `0,5` berformat `pct` tampil **50%**. Sumber menyimpan
persen sebagai `55,07` (sudah dikali 100). Kolom sumber berjenis persen **dibagi 100 saat
ditarik**; tanpa itu tampil **5507%**. Kolom rumus `=D/C` otomatis cocok dengan aturan ini.

## 6. Badan tabel

### 6.1 Kunci baris

Tiap baris badan punya kunci yang bertahan lintas Perbarui — dipakai untuk baris tersembunyi,
ringkasan perubahan, dan (Tahap 2) isian tangan:

- **E-Anggaran Rekap**: jalur nama `program › kegiatan › subkegiatan › uraian SSK › canonical_id`.
  `BarisRekap` belum punya kunci → ditambah field `kunci` di `hitungRekap` (aditif, layar Cetak
  tidak terpengaruh). Nama program diperbaiki di SSK = baris lama hilang + baris baru muncul,
  dan ringkasan Perbarui menyebutnya.
- **Renaksi Cetak**: `id` indikator. `buildHierarchyRows` menjaga tiap `id` hanya muncul sekali
  (`used.has` di tiap tingkat). Komentar di `CetakPanel.tsx` yang menyebut `source.id` bisa
  kembar sudah usang, ditulis sebelum penjaga itu ada.

### 6.2 Sembunyikan baris

Diingat per kunci, bukan nomor urut. Baris baru dari sumber tampil (tidak tersembunyi) dan
ditandai di ringkasan Perbarui.

### 6.3 Gabung otomatis (pengganti gabung manual di badan)

Gabungan manual tersimpan sebagai "baris 1 s/d 3"; sesudah Perbarui yang menghapus satu
indikator, gabungan itu menaungi indikator milik sasaran lain — salah tanpa galat. Karena itu
selama tertaut, alat gabung sel **mati di badan tabel**, dan penggantinya centang per kolom
**"gabung otomatis baris yang isinya sama"**:

- Hanya menggabung baris **berurutan** yang isinya sama dan tidak kosong.
- Baris **kosong/"—" di kiri tidak memutus segmen** (2026-12-16, laporan Gabung sama "tidak ada bedanya"): dulu setiap sel kosong jadi segmen satu baris, sehingga kolom gabung di kanannya (mis. Program/Kegiatan) tidak pernah bisa bergabung saat kolom Tujuan/Sasaran di kirinya kosong untuk baris program. Sel kosong tetap tidak ikut digabung.
- Menambah kolom gabungan (`Gabung kolom`) otomatis menyalakan **Gabung sama**; pengguna tetap bisa mematikannya.
- Hanya **di dalam gabungan kolom di kirinya** (gaya pivot) — dua kegiatan bernama sama di
  bawah dua program berbeda tidak tergabung.
- Dihitung ulang tiap Perbarui, ditulis sebagai `rs` biasa → Word (`vMerge`) tidak berubah.

### 6.4 Uraian bertingkat

Rekap E-Anggaran punya tingkat (`indent`) dan baris tebal (`tebal`). Kolom berisi uraian bisa
diberi centang **"bertingkat"**: menjorok dengan spasi di depan (cara unduhan Rekap yang sudah
ada; tabel Word tidak punya indentasi per baris) + baris induk ditebalkan.

### 6.5 Kolom gabungan (beberapa kolom sumber dalam satu kolom)

Tiap baris sumber hanya mengisi kolom tingkatnya sendiri: di Renaksi Cetak, kolom `program`
terisi di baris program dan kosong di baris kegiatan (dan sebaliknya). Satu kolom yang cuma
memilih satu kolom sumber jadi bolong di separuh baris, padahal laporan LKJIP memakai **satu**
kolom "Program/Kegiatan".

Karena itu "Isi dari…" boleh ditambah lewat tombol **Gabung kolom** (maksimal 4 kolom sumber):

- Nilai yang dipakai = **nilai pertama yang terisi**, urut sesuai resep (`kunci` lalu `kunciLain`).
  Semua kosong → sel kosong, bukan "—" atau 0.
- Disimpan di resep sebagai `kunciLain` di isi kolom yang sama, jadi tidak ada jenis isi baru dan
  Word tetap menerima sel biasa.
- **Gabung sama** tetap bekerja sesudahnya: nama program yang sama di beberapa baris indikator
  ditarik jadi satu sel — persis bentuk tabel pada laporan.
- Berganti sumber membuang kunci tambahan yang tidak ada di katalog barunya (kunci utama yang
  hilang melepas tautan kolom itu, seperti sebelumnya). Kolom yang salah satu kuncinya hilang
  dilaporkan sebagai kolom hilang (§9.2), jadi Masukkan ditahan sampai dipilih lagi.
- Templat satu-klik **Program/Kegiatan · Indikator Kinerja · Target**: Renaksi Cetak, tampilan
  **Pohon, indikator program digabung** (lihat di bawah), level hanya Program + Kegiatan, kolom
  Program + Kegiatan (Gabung sama) · Indikator Kinerja · Target.
- **Tampilan "Pohon, indikator program digabung"** (dilaporkan 2026-12-14: dua baris PROGRAM yang sama
  hanya beda kegiatan). Pohon Renaksi menaruh kegiatan tepat di bawah indikator program yang
  dijabarkannya, jadi indikator kedua satu program terselang kegiatannya — nama program tampil dua
  kali dan Gabung sama tidak bisa menutupnya. Di tampilan ini `rapatkanProgram`
  (`lib/lkjip/sumber/renaksi-cetak.ts`) mengumpulkan baris indikator satu program di atas kegiatannya,
  jadi sel Program/Kegiatan menutup semua indikator program itu seperti contoh LKJIP.
  Urutan baris memang bergeser — tampilan ini untuk bentuk laporan, bukan cermin layar Cetak.
- **Nomor urut.** Kolom sumber `no` (ada di semua sumber) hanya penanda "baris ini bernomor": nomornya
  dihitung ULANG dari baris yang tampil, jadi menyembunyikan satu baris tidak membuat lompatan
  (dulu 6 lalu 8). Baris yang `no`-nya memang kosong (baris JUMLAH, kepala RAB) tetap kosong, dan
  Perbarui tidak menghitung kolom nomor sebagai "sel berubah".
- Fokus Renaksi di modal kini sampai **Sub Kegiatan** (`fKegiatan`/`fSubKegiatan`, lihat konsep cetak-filter §Fokus).

### 6.6 Sumber kedua (kolom dari modul lain)

Laporan LKJIP sering butuh satu tabel yang memuat indikator dari Renaksi DAN rupiah dari
E-Anggaran. Sampai 2026-12-15 satu tabel hanya boleh satu sumber.

- `Tautan.sumberKedua` = `{ sumber, setelan, cocok }`. Sumber kedua **hanya menyumbang kolom** — ia
tidak menambah atau membuang baris; baris tetap milik sumber utama.
- `cocok` dua pilihan: `{ jenis: 'program' }` (nama program kedua sumber) atau
  `{ jenis: 'kolom', kunci1, kunci2 }` (kolom yang dipilih orangnya, mis. Kode). Perbandingan
  mengabaikan huruf besar/kecil & spasi ganda (`kunciCocokBaris`).
- Nama entitas dibandingkan lewat `rapikanNamaEntitas` (`lib/shared/nama-resmi.ts`), jadi **bintang
  penanda matriks `***` dibuang**. Sebabnya ditemukan saat uji di aplikasi 2026-12-15: Renaksi
  menyimpan `PROGRAM PENUNJANG URUSAN PEMERINTAHAN DAERAH PROVINSI ***`, E-Anggaran menyimpan nama
  yang sama **tanpa** bintang, jadi pencocokan per nama program tidak pernah ketemu dan semua nilai
  sumber kedua tampil `—` pada data nyata.
- Mode "kolom pilihan" memakai pasangan bawaan dari `pasanganCocokBawaan`: kolom teks pertama yang
  ada di kedua katalog (Program ↔ Uraian), **bukan nomor baris**. Dulu bawaannya `no` di kedua sisi,
  jadi mencocokkan "no" 1 dengan "no" 1 menaruh rupiah milik baris lain tanpa satu pun tanda di layar
  (ditemukan 2026-12-15 saat uji). Ganti sumber membuang kunci pencocok yang tidak ada di katalog
  barunya (`cocokSetelahGantiSumber`); kunci basi yang lolos tetap dilaporkan lewat
  `kunciCocokHilang` dan **menahan tombol Masukkan** — pola yang sama dengan `kolomHilang`, sebab
  tanpa itu semua nilainya "—" tanpa sebab yang terbaca.
- Mode "nama program" **mengikuti pohon Renaksi** (2026-12-15, dilaporkan: realisasi kosong di tabel
  Tujuan/Sasaran). Baris Tujuan/Sasaran tidak menyimpan nama program, jadi tiap baris Renaksi membawa
  `BarisSumber.programCocok` — program yang dicakup baris itu (program = dirinya; Tujuan/Sasaran =
  program di bawahnya dalam fokus aktif; Kegiatan/Sub Kegiatan = kosong). Satu baris cocok = nilainya
  apa adanya; beberapa baris cocok = rupiah/angka DIJUMLAH, persen diturunkan ulang dari jumlah
  mentahnya (`nilaiKedua` + `hitungAngka`, kolom `TURUNAN_REKAP`), kolom teks "—". Baris Kegiatan/Sub
  Kegiatan sengaja **tidak** mewarisi angka program: Rekap S/D Program tidak punya angka tingkat itu.
- Pencocokan mode "nama" **mengikuti tingkat baris** (2026-12-15). Tiap baris Renaksi membawa
  `BarisSumber.cocokPath` = jalur nama dari program sampai tingkat baris itu (`[program]`,
  `[program, kegiatan]`, `[program, kegiatan, sub kegiatan]`). E-Anggaran Rekap dengan kedalaman
  S/D Kegiatan/Subkegiatan ikut menaruh `indent` + `label`, jadi jalur tiap barisnya didaftarkan
  sebagai **akhiran** jalur (`petaJalur2` di `bangunBadan`): akhiran dipakai supaya baris akar Rekap
  (baris JUMLAH / nama instansi, indent 0) tidak menggeser kedalaman. Baris kegiatan Renaksi cocok
  dengan baris kegiatan Rekap bernama sama di bawah program yang sama; baris sub kegiatan cocok dengan
  baris sub kegiatan Rekap (bintang `**` di uraian Rekap ikut dibuang `normalCocok`). Tanpa jalur
  (sumber kedua tanpa indentasi), perilaku lama — daftar `programCocok` per nama program — tetap
  dipakai.
- Kolomnya ber-jenis isi `sumber2` + `kunci`; nilainya diambil dari baris yang cocok. Tidak ketemu →
  `—` (bukan 0). Kunci yang tidak ada di katalog sumber kedua masuk `kolomHilang`, jadi Masukkan
  ditahan sampai kolomnya dipilih lagi.
- **Angka di baris Tujuan** (2026-12-16, permintaan pemilik): baris Tujuan biasanya milik Dinas, sedangkan Renaksi RS berhenti di Sasaran, jadi angka sumber kedua (anggaran, realisasi, persen, sisa) **disembunyikan ("—") secara bawaan di baris Tujuan** — Sasaran/Program/Kegiatan/Sub tetap tampil. Ada centang **"Tampilkan anggaran & realisasi di baris Tujuan"** di bagian 1b Sumber kedua (`Tautan.tampilkanAngkaTujuan`, tersimpan di Zod); opsi ini berlaku umum untuk semua sumber & semua kolom angka sumber kedua, bukan hanya Tabel 20. Untuk mode `cocok.jenis='indikator'` (rollup), baris Tujuan ikut disembunyikan bila opsi mati dan ikut menampilkan angka inklusif bila dicentang.
- **Program berindikator banyak** (2026-12-15, dilaporkan pemilik): di Renaksi anggaran diisi di sub
  kegiatan lalu digulung ke indikatornya, jadi satu program bisa punya 2 indikator yang hanya SATU
  beranggaran. Sebelumnya semua baris indikator program itu mendapat rupiah Rekap yang sama — pagu
  program terbaca dobel. Kini `bangunBadan` mengelompokkan baris sumber utama per nama program: bila
  ada >1 baris dan hanya SATU yang `sel.anggaran`-nya > 0, hanya baris itu yang mendapat kolom angka
  sumber kedua (rp/angka/persen); saudaranya ditulis `—`. Kolom teks sumber kedua tetap diisi, dan
  aturan ini tidak berlaku bila sumber utama tidak punya kolom `anggaran` (sumber lain tidak berubah).
- **Templat satu klik** `program-kegiatan-anggaran-kinerja` (*Program/Kegiatan · Indikator · Target ·
  Anggaran & Realisasi*): Renaksi mode `gabung` level Program+Kegiatan + sumber kedua E-Anggaran Rekap
  `{ sdBulan: 12, versi: 'berlaku', kedalaman: 'program' }` cocok nama program; kolom Anggaran (Rp) =
  `d:pagu`, Realisasi (Rp) = `d:realKeu`, % Capaian = `d:pctKeu`. Ketiganya dari baris Rekap yang SAMA
  — kolom Anggaran Renaksi (`s:anggaran`) sengaja tidak dipakai karena pagu & %-nya jadi tidak sepadan.
  `TemplatTabel.sumberKedua` diisi `terapkanTemplat` (`TautanModal`): setelannya dinormalkan dengan tahun
  dokumen, `setKedua(k2)` + `setHasil2(null)`, lalu `tarik(t.sumber, s, k2)`.
- Perbarui DAN Periksa menarik kedua sumber (`nilaiPerbarui(payload, hasil, { hasil, cocok })`);
  tanpa itu kolom sumber kedua akan dilaporkan berubah terus atau tampak `—`. Dialog Perbarui juga
  menyebut kedua sumbernya (`hasil.ringkas · hasil2.ringkas`), sebab sebagian sel yang berubah bisa
  datang dari sumber kedua.
- Regresi: `npx tsx scripts/test-lkjip-dua-sumber.mts` (35 — semula 13, ditambah A6 bintang `***`,
  F1–F4 pasangan bawaan mode kolom/kunci basi, G1–G5 penjumlahan cabang pohon Tujuan/Sasaran, H1–H5
  pencocokan per tingkat lewat `cocokPath` termasuk baris sub kegiatan, I1–I2 templat anggaran-kinerja,
  J1–J5 aturan program berindikator banyak; angka 12/14/18/23/28 di catatan lama sudah usang).
- Regresi: `npx tsx scripts/test-lkjip-kolom-gabungan.mts` (17 — termasuk F1–F2 kolom kosong di kiri tidak memutus gabungan) dan `scripts/test-lkjip-nomor-urut.mts` (24). Tes opsi angka Tujuan ada di `scripts/test-rollup-indikator.mts` D6–D8.

## 7. Perbarui

1. Tarik ulang dengan resep yang sama.
2. Bandingkan per kunci baris dengan isi sekarang → **ringkasan dulu**, belum mengubah apa pun:
   *"6 angka berubah · 1 baris baru (Program …) · 1 baris hilang (…)"*, plus kolom yang
   sumbernya tidak ada lagi (§9.2) dan baris tersembunyi yang hilang dari sumber.
3. **Terapkan** / Batal. Nol perubahan → "Tidak ada yang berubah", tanpa dialog
   (pola `bedaSinkron` Pergeseran: bandingkan dulu baru bertanya).
4. Grafik yang mengambil data dari tabel ini (`GRAFIK.source = 'tabel'`) diberi tanda
   **"perlu digambar ulang"** — gambarnya PNG, tidak ikut berubah sendiri.
5. Dokumen **FINAL**: Perbarui tidak ditawarkan (server sudah menolak tulis lewat `LkjipFinalError`).

## 8. Lepas Tautan

Menghapus `tautan`; isi sel (termasuk hasil kolom rumus) tetap sebagai teks/angka biasa, dan
tabel kembali jadi tabel bebas seperti sekarang (rumus sel, gabung sel di mana saja). Satu arah,
ditanya lewat `confirmDialog`. Riwayat Versi LKJIP tetap bisa mengembalikan keadaan sebelumnya.

## 9. Sumber Tahap 1

### 9.1 E-Anggaran · Rekap Semua Sumber

- **Setelan** = setelan Cetak → Rekap: tahun (bawaan tahun dokumen LKJIP, boleh diganti untuk
  pembanding tahun lalu), s/d bulan, versi (Berlaku / Murni), kedalaman (Program … Rekening).
- **Kolom** (13): No · Uraian · Anggaran (Rp) · Target s/d Bln (%) · Realisasi Fisik (Rp) ·
  Realisasi Fisik (%) · Deviasi Fisik (%) · Tingkat Capaian Fisik (%) · Target Keu (Rp) ·
  Bulan Ini (Rp) · Realisasi Keu s/d Bln (Rp) · Realisasi Keu (%) · Deviasi Keu (%).
- **Angka = angka layar Cetak**: memakai `hitungRekap` yang sama. Pemuatannya (`fetchRealisasiAll`
  di `kinerja-client.tsx`: 8 sumber, resolusi versi murni lewat `versi-list`, `recalcAllRealisasi`)
  **dipindah ke satu fungsi di `lib/kinerja/`** yang dipakai layar Cetak DAN LKJIP — dua salinan
  resep pemuatan = dua jawaban (L78/L88). Urusan giliran muat (`giliranMuatRef`) tetap di layar.
- **Catatan ikut ditarik**: sumber dinol-kan, "belum ada realisasi", rekening yatim, baris kembar
  — tampil di pratinjau dan di bilah sumber editor. Rp 0 tanpa keterangan dibaca "belum dipakai".

### 9.2 Renaksi · Cetak

- **Setelan** = setelan Cetak Renaksi untuk BARIS: mode hirarki/daftar, level yang tampil,
  fokus tujuan/sasaran/program. Memakai `buildCetakRows` + `applyFocus` yang sama.
- **Kolom**, dikelompokkan di pilihan "Isi dari…":
  - *Identitas*: No, Tujuan, Sasaran, Program, Kegiatan, Sub Kegiatan, Sasaran (Outcome),
    Indikator, Jenis, Satuan.
  - *Target (Data Entry)*: Target RPJMD, Target Tahunan, Target TW I–IV.
  - *Realisasi*: Realisasi TW I–IV, Realisasi Akhir Tahun, **Capaian (%)**.
  - *Anggaran*: Anggaran (Rp) (`anggaranRollup`).

  Sakelar Target / Realisasi / Keduanya di menu Cetak berubah wujud jadi pengelompokan ini —
  lebih luwes (mis. Target Tahunan + Realisasi Akhir + Capaian, tanpa kolom triwulan).
- **Capaian (%)** = `hitungCapaianPct(target_tahunan, realisasiAkhirTahun, jenis)` — persis
  rumus layar Cetak Renaksi (`CetakPanel.tsx`), Progres Negatif sudah dibalik.
- **Kolom yang hilang ditandai**: kolom yang menunjuk kunci sumber yang tidak ada lagi diberi
  tanda "sumber kolom tidak ada", tidak dikosongkan seolah nol.
- **Temuan sampingan — SUDAH DIPERBAIKI (2026-10-14)**: layar Cetak Renaksi menampilkan kolom
  **Capaian**, tetapi PDF/Excel gabungannya tidak. Kini kolom Capaian ada di `cetakHeader`
  (`capaianTahunan` + `tulisPersen` dipakai layar, PDF, Excel), dan kesamaan judul kolom layar
  vs spesifikasi dijaga `scripts/test-renaksi-cetak-kolom.mts`. Adaptor LKJIP tinggal memakai
  `cetakHeader` apa adanya.

## 10. Akses, sakelar, audit

- **Nol endpoint baru.** Penarikan berjalan di editor lewat endpoint modul sumber yang sudah ada
  (`GET /api/kinerja/realisasi`, `GET /api/kinerja/ssk/versi-list`, `GET /api/rencana-aksi`).
  Akibatnya pagar modul sumber berlaku dengan sendirinya: akses E-Anggaran/Renaksi (bukan cukup
  akses LKJIP — kalau tidak, LKJIP jadi pintu belakang), sakelar maintenance, rate limit.
- Tanpa akses modul sumber: sumbernya tidak ditawarkan; tabel yang sudah tertaut tetap tampil
  & tetap tercetak dari tarikan terakhir, Perbarui ditolak dengan kalimat yang menyebut
  modulnya ("butuh akses E-Anggaran").
- Membuka dokumen & unduh Word **tidak** butuh akses modul sumber — `generate` tetap
  "murni unduh".
- Tulis tetap lewat `PATCH /api/lkjip/block` (pagar FINAL + rate limit yang sudah ada); detail
  audit `LKJIP_BLOCK_UPDATE` menyebut sumbernya bila blok tertaut.

## 11. Batas

- Blok tabel: **12 kolom × 500 baris** (`TabelPayloadSchema`). Rekap kedalaman "Termasuk
  Rekening Belanja" bisa melewati 500 → ditolak dengan saran memilih kedalaman lebih dangkal,
  **tidak dipotong diam-diam**.
- Tahun: bawaan tahun dokumen; boleh tahun lain (pembanding), disebut di ringkasan sumber.

## 12. Sengaja tidak dibuat (Tahap 1)

- Tautan hidup (angka dibaca tiap dibuka) — K1.
- Menyunting angka hasil tarikan — K2 (pakai Lepas Tautan).
- Gabung manual di badan selama tertaut — K6.
- Kolom isian tangan, Periksa kesegaran, templat satu klik → Tahap 2.
- Angka sebaris di narasi, sumber PK/BLUD → Tahap 3.

## 13. Berkas yang disentuh (Tahap 1)

| Berkas | Perubahan |
|---|---|
| `lib/lkjip/tautan.ts` (BARU, murni) | Tipe & Zod resep, `bangunBadan` (pemetaan, persen ÷100, nomor, rumus, sembunyi, gabung otomatis, bertingkat), `bandingPerbarui` |
| `lib/lkjip/sumber/*.ts` (BARU) | Daftar sumber + adaptor `kinerja-rekap` & `renaksi-cetak` (katalog kolom, setelan, tarik) |
| `lib/kinerja/muat-rekap.ts` (BARU) | Pemuatan bahan Rekap dipindah dari `kinerja-client.tsx` |
| `lib/kinerja/rekap.ts` | `BarisRekap.kunci` (aditif) |
| `lib/lkjip/schemas.ts` | `TabelPayloadSchema` menerima `tautan` |
| `app/(dashboard)/lkjip/[id]/editor-client.tsx` | Tombol Ambil/Hubungkan, bilah sumber + Perbarui/Atur Bentuk/Lepas Tautan, kunci sel, gabung badan mati, penanda grafik |
| komponen modal (BARU) | Ambil dari Modul / Atur Bentuk / ringkasan Perbarui |
| `app/(dashboard)/kinerja/kinerja-client.tsx` | Memakai `muat-rekap.ts` |
| `app/api/lkjip/block/route.ts` | Detail audit menyebut sumber |
## 14. Pertanyaan terbuka

1. ~~Kolom Capaian Cetak Renaksi di PDF/Excel~~ — diputuskan & sudah diperbaiki (§9.2).
2. Kolom isian tangan tetap Tahap 2?

## 15. Rencana uji

- `scripts/test-lkjip-tabel-tertaut.mts` — perilaku `tautan.ts` sungguhan: pemetaan 13 → 5 kolom,
  persen ÷100, nomor urut sesudah sembunyi, rumus & "—" saat bagi nol, gabung otomatis gaya pivot
  (termasuk nama kembar di induk berbeda), kunci kembar Renaksi, ringkasan Perbarui, bolak-balik
  `TabelPayloadSchema` (resep tidak hilang), angka adaptor = angka `hitungRekap`/layar Cetak.
- Pembanding pemuatan Rekap lama vs `muat-rekap.ts` (hasil identik).
- Uji mutasi untuk tiap aturan di atas.
- Peramban di kotak pasir 2099 (data 2026 hanya dibaca): Ambil, Hubungkan ke tabel berkepala
  gabung, Perbarui sesudah data sumber diubah, Lepas Tautan, unduh Word, FINAL, akun tanpa akses
  E-Anggaran, tema terang, 375 px.

## 16. Tahapan

- **Tahap 1** — §4–§11 untuk dua sumber.
- **Tahap 2** ✅ — kolom isian tangan per baris (diingat per kunci; yang kehilangan barisnya
  disebut di ringkasan Perbarui), Periksa kesegaran semua tabel tertaut, templat satu klik
  ("Tabel Pengukuran Kinerja", "Realisasi Anggaran per Program"), sumber Laporan per sumber dana.
  Catatan pelaksanaan §18.
- **Tahap 3** — angka sebaris di narasi ("Realisasi anggaran sebesar Rp X (Y%)"), sumber PK & BLUD.

## 17. Catatan pelaksanaan Tahap 1

Yang berbeda dari rancangan di atas, dan sebabnya:

- **Dua pintu jadi satu tombol "Hubungkan ke Modul".** Tabel kosong (judul "Kolom N", tanpa isi)
  langsung dapat kolom bawaan sumbernya; tabel yang sudah dibentuk mempertahankan judul & kepalanya,
  isinya ditebak dari judul yang sama persis dengan judul kolom sumber, sisanya dipilih. Memilih
  isi kolom berjudul bawaan mengganti judulnya dengan judul sumber.
- **Kolom diatur di modal (Atur Bentuk), bukan di kisi.** Selama tertaut, +Baris/+Kolom/hapus
  kolom/hapus baris badan dan alat format/gabung/tempel di badan dimatikan (Salin tetap boleh).
  Mengubah "Header: N baris" menyisip/membuang baris KOSONG di atas badan — tidak lagi "meminjam"
  baris badan jadi kepala, karena kunci tiap baris badan harus tetap sejajar.
- **Hubungkan, Perbarui, Lepas langsung disimpan** (lewat simpan blok biasa) — ketiganya sudah
  ditanyakan; riwayat urungkan dikosongkan sesudahnya (memulihkan baris tanpa resepnya = tak sejajar).
- **Perbarui yang tidak mengubah apa pun tidak menulis** (pola Simpan identik BLUD). Kolom Nomor
  urut tidak dihitung di ringkasan — ia bergeser sendiri begitu ada baris hilang.
- **Kunci baris Renaksi = `id` saja** — `buildHierarchyRows` sudah menjamin tiap id sekali.
- **Penanda grafik basi lewat `tabelSidik`** (kolom payload GRAFIK, bawaan `''`): grafik yang
  mengambil data tabel menyimpan sidik datanya saat Simpan; editor menandai bila data tabelnya
  berubah sesudahnya. Grafik lama tanpa sidik tidak ditandai.
- **Temuan saat diuji**: pemformat angka tabel LKJIP (`formatNumber`, dipakai editor & Word)
  memakai `toFixed` langsung — 2,675 tampil "2,67". Kini dibulatkan `bulatkanDesimal` dulu.
- **Pemuat Rekap E-Anggaran** pindah ke `lib/kinerja/muat-rekap.ts`; pembanding lama-vs-baru di
  uji membuktikan hasilnya identik. Sumber yang ditolak kini dilaporkan (`gagal`) — layar Cetak
  tetap mendiamkannya seperti dulu, LKJIP memakainya untuk kalimat "Butuh akses E-Anggaran".
- **Ikut dikerjakan (keputusan pemilik)**: Capaian Progres Negatif yang realisasinya belum diisi
  ditulis "—", bukan 200% — `capaianTahunan`/`capaianRpjmd`/`capaianTriwulan` di
  `rencana-aksi/_lib/types.ts`, dipakai layar Indikator, Cetak (layar/PDF/Excel), unduhan per
  indikator, dan dialog ubah jenis. ~~Batasnya: realisasi triwulan `NOT NULL DEFAULT 0`~~ — ditutup di
  §18.5: kolomnya kini boleh NULL, jadi nol sungguhan di level mana pun tercatat 200%.

Regresi: `npx tsx scripts/test-lkjip-tabel-tertaut.mts` + `npx tsx scripts/test-renaksi-cetak-kolom.mts`.

## 18. Catatan pelaksanaan Tahap 2

### 18.1 Kolom isian tangan
- Pilihan "Isi dari…" keempat: **Isian tangan (diketik sendiri)** — mis. "Keterangan", "Analisis".
  Disimpan di resep sebagai peta `nilai: { [kunci baris]: teks }`, jadi ketikan **ikut barisnya**
  saat Perbarui mengubah urutan atau menambah baris; sel di kolom itu satu-satunya sel badan yang
  bisa diketik (sel lain tetap terkunci, K2).
- Peta dibaca dari badan tabel SAAT Simpan/Perbarui/Atur Bentuk (`ambilIsianTangan`), bukan dari
  simpanan terakhir — ketikan yang belum disimpan tidak hilang oleh Perbarui. Baris yang
  disembunyikan tidak ada di badan, jadi isiannya dibiarkan di peta; menampilkannya lagi
  memunculkan ketikannya lagi.
- **Rumus ditolak** di kolom tangan (toast): rumus sel menunjuk nomor baris, dan nomor baris bergeser
  tiap Perbarui. Penggantinya isi "Rumus". **Gabung sama tidak berlaku** di kolom tangan — sel yang
  tertutup gabungan kehilangan ketikannya. Format angka tidak ditawarkan (isiannya teks).
- Baris yang **hilang dari sumber** (bukan sekadar disembunyikan) membuat isiannya yatim: dialog
  Perbarui menyebutnya beserta teksnya ("Program C: "Tercapai"") sebelum dibuang dari resep.
- Atur Bentuk yang menghapus kolom tangan atau mengganti isinya **bertanya dulu** berapa isian ikut
  hilang; memilih tangan lagi di kolom yang sama mengembalikan isiannya selama modal masih terbuka.

### 18.2 Periksa Tabel Tertaut (kesegaran)
- Tombol dock **Periksa Tabel** (hanya muncul bila dokumen punya tabel tertaut): semua tabel tertaut
  dibandingkan dengan sumbernya sekarang — "sama", "berbeda: 4 sel berubah · 1 baris baru", atau
  "Butuh akses …". Tabel dengan resep sumber yang sama ditarik **sekali**.
- **Hanya membaca.** Tiap baris punya tombol **Buka** (pindah ke bagiannya, tabel disorot); yang
  memperbarui tetap tombol Perbarui di tabel itu. Alasannya: editor tabel memegang isinya di state
  lokal yang hanya diisi saat dibuka — kalau panel dokumen menulis ke blok, editor yang sedang
  terbuka menimpanya lagi dengan isi lama pada Simpan berikutnya.
- Penilaiannya **satu fungsi** dengan tombol Perbarui (`nilaiPerbarui` di `tautan.ts`) — dua aturan
  "apa yang dianggap berubah" pasti berbeda pendapat suatu hari (L78).
- **Finalisasi memeriksa dulu**: dokumen FINAL tidak bisa diperbarui lagi, jadi tabel yang tertinggal
  dari sumbernya ditanyakan sebelum dikunci — *Lihat & perbarui dulu* (tombol utama, Enter) /
  *Tetap finalisasi* / Batal. Gagal memeriksa (jaringan) tidak menahan finalisasi.

### 18.3 Templat satu klik
Ditawarkan hanya untuk tabel baru (belum dibentuk), dan hanya **mengisi modal** — pratinjau &
Masukkan tetap di tangan orangnya (nol jalur tulis baru, L78):
- **Program/Kegiatan · Indikator Kinerja · Target** — Renaksi mode `gabung`, level Program + Kegiatan:
  No · Program/Kegiatan (gabung sama, gabungan kolom program+kegiatan) · Indikator Kinerja · Target.
- **Program/Kegiatan · Indikator · Target · Anggaran & Realisasi** — templat yang sama + sumber kedua
  E-Anggaran Rekap S/D Program (`pagu`, `realKeu`, `pctKeu`) — lihat §6.6.
- **Pengukuran Kinerja** — Renaksi, indikator level sasaran: No · Sasaran Strategis (gabung sama) ·
  Indikator Kinerja · Satuan · Target · Realisasi · Capaian (%).
- **Realisasi Anggaran per Program** — Rekap E-Anggaran s/d Desember, versi berlaku: Program ·
  Anggaran · Realisasi · Realisasi (%) · Sisa (`=B-C`). **Tanpa kolom No**: Rekap menaruh TOTAL di
  baris pertama, jadi nomor urut memberinya "1".
- **Realisasi Anggaran per Sumber Dana** — sumber baru §18.4.
Judul tabel yang masih kosong diisi "‹nama templat› Tahun ‹tahun dokumen›".

### 18.4 Sumber "E-Anggaran · Laporan per Sumber Dana"
`lib/lkjip/sumber/kinerja-laporan.ts`, dari `GET /api/kinerja/laporan` yang dipakai tab Laporan
(nol endpoint baru — akses & sakelar E-Anggaran berlaku sendiri). Dua tampilan:
- **Per sumber dana** — kolom No · Sumber Dana · Total Pagu · Real Keuangan · Serapan (%) · Sisa ·
  Target Fisik · Real Fisik · Capaian Fisik (%) · Versi SSK Acuan, plus baris **JUMLAH** di akhir
  (nomor kosong, tebal). JUMLAH dijumlah dalam rupiah lalu persennya diturunkan dengan rumus server
  (`round(x/pagu×10000)/100`, L89) — bukan rata-rata persen. **Capaian Fisik = real fisik ÷ PAGU**,
  bukan ÷ target fisik: itu rumus `pct_fisik` server, dan JUMLAH wajib memakai yang sama. Sumber dana
  tanpa pagu maupun realisasi tidak ditampilkan dan disebut di catatan.
- **Per bulan** — satu sumber dana, sejajar tabel "Detail Trend Bulanan": 12 bulan + JUMLAH; bulan
  tanpa realisasi kosong (bukan 0).
Kolom katalog bergantung tampilannya, jadi `SumberTabel.kolom`/`kolomBawaan` kini menerima setelan.

### 18.5 Ikut dikerjakan: nol sungguhan Progres Negatif (Renaksi)
`rencana_aksi.q1..q4_realisasi` kini **NULL = belum diisi, 0 = nol nyata** — arti yang sama dengan null
di `bulan_realisasi` (R3). Migrasi `migration-renaksi-realisasi-null.sql` (**wajib dijalankan sebelum
kodenya dipasang**) mengubah kolomnya dan mengisi NULL untuk 0 lama yang memang dibaca "belum diisi"
(kecuali triwulan yang bulan-bulannya terisi); `updated_at` dipertahankan. Akibatnya:
- Modal triwulan boleh dikosongkan (= belum diisi); Reset Realisasi menulis NULL; baris baru, impor,
  dan salin tahun lahir NULL; turunan bulanan memberi NULL untuk triwulan tanpa bulan terisi
  (target triwulan tetap angka, `deriveTargetQuarters`).
- `realisasiAkhirTahun` memakai triwulan TERAKHIR yang diisi (dulu "terakhir yang > 0") dan
  memulangkan null bila belum ada; Akumulatif menjumlah yang diisi saja.
- Tampilan: realisasi belum diisi ditulis "—" (layar Indikator, Data Entry, Cetak layar/PDF/Excel,
  unduhan per indikator, tabel LKJIP), nol tetap "0". Capaian jenis lain yang belum diisi tetap 0%.

### 18.6 Ikut dikerjakan: Pulihkan versi memutus grafik dari tabelnya
Ditemukan saat menguji Simpan Versi → Pulihkan pada dokumen bertabel tertaut. Resep `tautan` ikut
kembali utuh (payload disalin apa adanya), **tapi** GRAFIK yang mengambil data dari tabel menyimpan
`tabelBlockId` — id blok — dan Pulihkan menulis ulang semua blok dengan id baru, jadi grafik menunjuk
blok yang sudah tidak ada (cacat lama, bukan khas tabel tertaut). Kini foto menyimpan `id` blok dan
Pulihkan memetakan ulang rujukannya (`petakanRujukanGrafik`); foto lama tanpa id dipetakan lewat
letak tabel itu sekarang (bab + urutan); tidak ketemu → null (grafik minta dipilihkan tabel lagi).

Regresi Tahap 2: `test-lkjip-tabel-tertaut.mts` bagian L–O, `test-lkjip-versi-tertaut.mts` (DB 2099),
`test-renaksi-audit.mjs` (bagian "kosong ≠ nol", DB 2099), `test-renaksi-cetak-kolom.mts`,
`test-renaksi-desimal.mts`.

## 19. Tahap 3 — angka sebaris, sumber PK & BLUD (dikerjakan 2026-10-15)

Nol tabel, kolom, migrasi, dan endpoint baru — sama seperti Tahap 1–2: penarikan lewat GET modul
sumber yang sudah ada, jadi akses & sakelar modul sumber berlaku sendiri. Keputusan pemilik:
angka sebaris **tanpa rumus**, BLUD **Per Rekening + Per PJ**, PK **satu dokumen FINAL per tabel**
(tanpa penggabungan — "modul PK sudah final, tidak perlu ditambahkan apa pun").

### 19.1 Angka sebaris di narasi
Kalimat seperti *"Realisasi anggaran sebesar **Rp 33.214.000.000 (87,25%)**"* yang angkanya diambil
dari modul dan bisa diperbarui, bukan diketik ulang.
- **Menyisipkan**: tombol **# Angka** di bilah alat narasi → `AngkaModal.tsx`: sumber + setelan
  (5 sumber, komponen setelan yang SAMA dengan modal tabel) → Tarik → pilih **kolom**, cari &
  pilih **baris** (nilai kolom terpilih tampil di samping tiap baris) → format & desimal →
  pratinjau → **Sisipkan** di posisi kursor. Modal berhenti di FORM (L78): yang menyimpan tetap
  tombol Simpan narasi.
- **Bentuk di naskah**: `<span data-angka="a3">Rp 33.214.000.000</span>` — node Tiptap `angkaTaut`
  (atom sebaris: tak bisa disunting sebagian, Backspace menghapus seluruhnya), chip ungu tipis di
  editor. Resep di `payload.angka[a3]` = `{ sumber, setelan, kunciBaris, kolom, format, desimal?,
  labelBaris, labelKolom, ringkas, ditarikPada }`. Teks di dalam span = satu-satunya "angka
  sekarang"; resep tidak menyimpan salinannya, jadi keduanya tidak bisa berbeda.
- **Penyaring**: `<span data-angka>` dibentuk ulang dari pola `[a-z0-9]{1,12}` (atribut lain dibuang);
  id tak sah jatuh ke aturan span biasa. **`angka` WAJIB terdaftar di `NarasiPayloadSchema`** (Zod
  membuang kunci tak dikenal) — maksimal 200 per blok, resep yang span-nya sudah dihapus dibuang
  saat Simpan (`resepTerpakai`).
- **Word**: teks angka biasa. `docgen.ts` tidak tahu soal resep. **Ditemukan saat merancang**: penutup
  `</span>` dulu memolos-kan warna, padahal angka di dalam teks berwarna menghasilkan span
  bersarang — teks SESUDAH angka kehilangan warnanya di Word. Kini tumpukan gaya span: penutup
  memulihkan gaya induknya (`narasiToXml` diekspor supaya bisa diuji).
- **Perbarui angka (n)**: satu tarikan per resep sumber (`kunciTarikan`) → `bandingAngka` →
  sama = tidak menulis (toast); berubah = dialog lama → baru → **Terapkan & simpan**; baris/kolom
  yang tak ada lagi di sumber **dibiarkan** & disebut "tidak ditemukan lagi" (bukan diganti 0);
  sumber yang gagal disebut kalimat modulnya.
- **Periksa & Finalisasi**: panel kini **Periksa Data Modul** (dock), memeriksa tabel DAN narasi
  ber-angka dengan SATU penarik bersama (`periksaSemua` → `penarikBersama`); Finalisasi menahan
  keduanya (`semuaTertaut`).
- **Ditemukan saat dicoba di peramban**: (a) kolom rupiah di kalimat bawaannya **"Rp …"**
  (`formatBawaanAngka`) — tabel sengaja tanpa "Rp" karena judul kolomnya sudah "(Rp)", kalimat tidak
  punya judul; (b) menyisipkan beberapa angka dari sumber yang sama berarti menyetel ulang sumber,
  tahun, dan menarik lagi tiap kali → modal kini dibuka di sumber & setelan **angka terakhir** narasi
  itu dan langsung menarik; (c) angka yang "tidak ditemukan lagi" tidak ikut distempel `ditarikPada`
  saat Perbarui (teksnya memang tidak ditarik ulang).
- **Catatan menguji**: perintah `focus()` Tiptap di Chrome desktop berjalan lewat
  `requestAnimationFrame`. Panel peramban yang tersembunyi menahan rAF, sehingga di situ ketikan
  sesudah Sisipkan tampak "hilang" atau mendahului angkanya — itu artefak panel, bukan cacat (dengan
  rAF berjalan ±16 ms, ketikan jatuh tepat sesudah angka). Skrip uji layar: ganti
  `window.requestAnimationFrame` dengan `setTimeout(…, 16)` dulu.
- **Sengaja tidak**: rumus di angka sebaris; mengenali angka yang ditempel dari blok lain (span tanpa
  resep di blok ini tetap teks biasa, tidak ikut Perbarui).

### 19.2 Sumber "PK · Perjanjian Kinerja" (`lib/lkjip/sumber/pk.ts`)
`GET /api/perjanjian-kinerja/dokumen` (ditelusuri per halaman; route membatasi 100) + `/dokumen/[id]`
— aturan PK berlaku apa adanya: akses menu PK, non-admin hanya melihat PK buatannya.
- **Setelan**: tahun · **Pihak Pertama** (daftarnya baru diketahui sesudah Tarik — `HasilTarik.pilihan`
  — dari PK FINAL yang bisa dilihat akun ini) · versi **Berlaku** (Perubahan FINAL terbaru, kalau tidak
  Murni) / **Murni** · tampilan **Sasaran, indikator & target** / **Anggaran**. Tanpa pihak bawaan:
  Direktur memang tidak bisa jadi Pihak Pertama (`selectable_as_pertama = 0`).
- **Hanya FINAL**: draf Perubahan yang lebih baru diabaikan; pihak yang cuma punya draf → "masih
  draf — finalkan dulu di modul PK"; tidak ada sama sekali → "Belum ada PK … yang FINAL".
- Dokumen **dipilih ulang tiap Perbarui** (bukan id mati) — PK Perubahan yang terbit belakangan ikut.
- **Kunci baris dari ISI** (tingkat + program/kegiatan/sub + uraian + indikator/sumber dana), baris
  kembar diberi `#2` — id lampiran berganti tiap PK disimpan (hapus-tulis-ulang).
- **Anggaran: JUMLAH = tingkat teratas yang ada saja** — dokumen yang memuat program DAN kegiatan
  akan terhitung dobel kalau semuanya dijumlah; catatannya menyebut itu.

### 19.3 Sumber "BLUD · Realisasi Anggaran" (`lib/lkjip/sumber/blud-realisasi.ts`)
`GET /api/blud/realisasi/pagu?tahun=&bulan=` — data layar Realisasi (akses menu Realisasi/Buku Kas +
sakelar Realisasi), angka sudah digulung server.
- **Setelan**: tahun · s/d bulan (bawaan Desember) · **Per rekening** (sampai tingkat n, bawaan 3;
  rekening yang pagu & realisasinya nol disembunyikan, bisa dimatikan) / **Per Penanggung Jawab**
  (`rekapPerPj`, rumus chip Per PJ di layar — "Belum ada PJ" + JUMLAH = total akar).
- Kolom: Kode Rekening · Uraian · Pagu · Realisasi s/d bulan · Sisa · Serapan (%) (per PJ: PJ ·
  Jumlah Rekening · …). Tingkat = rantai induk; induk yang tak ada di versi pagu = akar.
- JUMLAH per rekening **hanya bila ada lebih dari satu akar yang BERISI** — dengan satu akar
  (BELANJA DAERAH) baris akar sudah memuat semuanya. Ditemukan di data 2026: dua akar lain bernilai
  nol membuat JUMLAH muncul dan cuma mengulang angka BELANJA DAERAH.
- **Urutan pohon, bukan `urutan` DPA** (`urutPohon`) — ditemukan di data 2026: route memulangkan
  "BELANJA MODAL" tingkat 3 sesudah blok Belanja Operasi, jadi tabel bertingkat yang disaring per
  tingkat membuatnya tampak anak Operasi (padahal Operasi 50,87 M = Pegawai 9,93 M + Barang & Jasa
  40,94 M). Layar Realisasi tidak kena karena menampilkan seluruh baris apa adanya.
- Catatan: sumber pagu (`jenisSumberPagu` + tanggal versi) dan jumlah rekening yang tidak ikut.
- **Belanja di luar versi pagu** (susulan hari yang sama, keputusan pemilik): alokasi yang
  rekeningnya sudah dibuang versi pagu tidak punya baris, jadi JUMLAH tabel diam-diam lebih kecil
  dari kas yang keluar. Rancangan awal menolaknya ("butuh endpoint lain") — itu terlalu keras:
  merakitnya dari GET Buku Kas memang mungkin, tapi 12 tarikan per Perbarui + salinan kedua rumus
  Beranda. Yang dipasang: route pagu memulangkan `di_luar_pagu` (rumus Beranda yang sama,
  `lib/blud/di-luar-pagu.ts`, titik waktu = s/d bulan setelan) dan tarikan ini menambah SATU
  kalimat catatan — "Belanja Rp … s/d April dari n rekening yang sudah tidak ada di versi pagu ini
  TIDAK ikut dihitung di tabel: kode uraian (Rp …); …". Angkanya disebut, tidak dijumlahkan ke
  baris mana pun (sama dengan §9.1a konsep Beranda). Catatan hidup di editor, tidak di Word.
- **Judul kolom ikut setelan** (ditemukan saat menguji susulan di atas): label "Realisasi s/d
  Desember" diisikan ke judul kolom saat kolomnya dipilih, lalu tidak berganti ketika s/d bulan
  diubah — tabel s/d April terbit berjudul "s/d Desember". `judulIkutSetelan` (`tautan.ts`):
  judul yang masih SAMA PERSIS dengan label lama ikut label baru, judul yang sudah diketik
  dibiarkan; dipanggil tiap ubah setelan & ganti tampilan di modal tabel. Tabel yang terlanjur
  tersimpan dengan judul basi tidak dibetulkan sendiri (judulnya tak lagi sama dengan label
  setelannya, jadi terbaca sebagai ketikan) — ketik ulang judulnya.

### 19.4 Templat tambahan
*Realisasi Anggaran BLUD per Kelompok Belanja* (Per rekening **tingkat 3** — tingkat 2 cuma Belanja
Operasi/Modal; Pegawai · Barang & Jasa · Modal ada di tingkat 3) dan *Perjanjian Kinerja* (No ·
Sasaran digabung · Indikator · Target; Pihak Pertama dipilih sesudah menarik).

### 19.5 Bagian bersama
- `SetelanSumber.tsx`: isian sumber + setelan untuk modal tabel DAN modal angka — satu bentuk setelan
  per sumber (L78). `taut-css.ts`: gaya `.lk-taut-*` bersama (modal tabel dimuat terpisah; mengimpor
  gayanya dari situ akan ikut menyeret seluruh modal tabel).
- Daftar sumber skema (`SUMBER_TAUTAN` di `schemas.ts`) = `URUTAN_SUMBER` = kunci `DAFTAR_SUMBER` —
  dijaga uji, supaya sumber baru tidak bisa terdaftar di satu tempat saja.

### 19.6 Diverifikasi di aplikasi (2026-10-15)
Dokumen LKJIP kotak pasir 2099 (dihapus sesudahnya) + PK uji 2099 (2 FINAL Murni/Perubahan + 1 draf,
dihapus sesudahnya); BLUD 2026 hanya dibaca. Narasi "Pagu belanja BLUD tahun 2026 sebesar
**Rp 68.383.000.000**, serapannya **0,00%**." tersimpan dengan html bersih + 2 resep; Perbarui saat sama
= hanya toast; angka dibuat basi lewat API → dialog "Rp 60.000.000.000 → Rp 68.383.000.000" + angka
yang barisnya hilang dibiarkan → tersimpan; panel Periksa memuat tabel PK (sama) & narasi (berbeda);
Finalisasi ditahan ("1 dari 2 blok tertaut …"), dokumen tetap draf. Templat Perjanjian Kinerja: daftar
Pihak Pertama hanya yang FINAL, PK Perubahan 01 Agu terpakai (target 85 % / 45 menit), sasaran kembar
digabung. BLUD Per PJ 2026: semua "Belum ada PJ", JUMLAH = Rp 68.383.000.000. Word dari generator
sungguhan: angka jadi teks biasa, tanpa `data-angka`. Tema terang & 375 px (modal muat, tanpa gulir
samping). **Belum**: tata letak editor LKJIP di ponsel memang sudah sempit sebelum ini (panel kerangka
memakan seluruh lebar) — tidak disentuh.

Susulan "di luar versi pagu" diverifikasi pada DPA + Pergeseran + transaksi kotak pasir 2097 (dibuat
& dihapus `test-blud-di-luar-pagu.mts`): layar Realisasi s/d Oktober "Rp 18.000.000 … 2 rekening",
s/d April "Rp 19.000.000 … 3 rekening" (pengembalian rekening ketiga baru Mei), Per PJ ikut, tema
terang & 375 px (tanpa gulir samping); tabel LKJIP 2099 bersumber BLUD 2097 s/d April memuat
kalimatnya, tersimpan lolos skema; judul kolom berganti "s/d Desember" → "s/d April".
Regresi susulan: `npx tsx scripts/test-blud-di-luar-pagu.mts` (35) + `test-lkjip-angka-modul.mts`
(62) — **23 uji mutasi tertangkap**.

Regresi Tahap 3: `npx tsx scripts/test-lkjip-angka-modul.mts` (59) — **53 uji mutasi tertangkap**. Dua sempat bermasalah di putaran pertama: mutan "pola id longgar" TIDAK SAH (regex penyaring ternyata rusak saat ditulis lewat skrip shell — `\s` jadi `s`; ditulis ulang dengan lookbehind + uji spasi di sekitar `=` dan `x-data-angka`), dan "rekening nol tak disembunyikan" LOLOS karena data uji tak punya rekening nol di tingkat ≤ 3 (kini ada baris `NOL`).

## 20. Kenyamanan modal Tabel dari Modul (2026-12-18)

Lima penyempurnaan tampilan, tanpa perubahan skema/payload: (1) **pratinjau menempel di atas isi**
(`.lk-taut-pratinjau-bungkus`, di luar `.lk-taut-body`, bisa dilipat) menggantikan seksi 4 yang
dulu di dasar modal; (2) **navigasi seksi** (`lk-taut-nav`) + tiap seksi bisa dilipat lewat judulnya,
ringkasan jumlah kolom/baris ada di judul; (3) **peringatan perubahan belum dimasukkan** saat
Batal/X/Esc/klik latar (`confirmDialog` "Buang perubahan?"); (4) **pemilih kolom dengan kotak cari**
(`PilihCari`) untuk "Isi dari…" dan dua kolom pencocok sumber kedua — panah atas/bawah memindah
sorotan, Enter memilih, Esc menutup pemilih dulu; popup-nya dipasang ke `body` (`createPortal`,
position fixed) supaya tidak terpotong area gulir modal; (5) tombol **"Kembalikan ke
tautan tersimpan"** untuk membuang perubahan draf lalu menarik ulang data tautan tersimpan.
Baris JUMLAH/TOTAL dengan rumus antar baris belum dibuat (ditunda).
