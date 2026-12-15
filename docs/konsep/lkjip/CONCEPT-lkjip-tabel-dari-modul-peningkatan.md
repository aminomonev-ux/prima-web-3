# LKJIP — peningkatan tabel dari modul: bentuk laporan PDF, sunting tanpa lepas, tebal & warna baris

2026-12-15. **Konsep saja — belum dikerjakan.** Nol migrasi, nol endpoint. Rujukan bentuk tabel:
`docs/referensi/LKJIP Amino 2025_p27_merged.pdf` (Tabel 13–29, BAB III Akuntabilitas Kinerja).
Lanjutan `CONCEPT-lkjip-tabel-dari-modul.md` (§ salin/tempel dari modul) dan
`CONCEPT-lkjip-tabel-tertaut.md` (tabel tertaut, sumber kedua, isian tangan).

## 1. Permintaan pemilik

1. Tabel hasil ambil dari modul (`Ambil`/`Hubungkan`/`Tempel tertaut`) harus bisa dibentuk **sama
   persis** seperti tabel di PDF LKJIP: judul tabel, kepala bertingkat, gabung baris, kolom
   anggaran/realisasi/capaian, kolom program/kegiatan dua lajur.
2. Sel hasil tarikan **tidak bisa disunting** — harus `Lepas Tautan` dulu, dan tautannya hilang.
3. Bisa **menebalkan baris** dan memberi **warna baris**.
4. Kolom yang memang diketik orang (mis. "Kategori: Sangat Tinggi", "Menunjang/Tidak Menunjang",
   "Sumber Data", "Analisis", "Solusi") sudah bisa lewat **Isian tangan** — tidak perlu fitur baru,
   cukup disiapkan templatnya.
5. Anggaran di Renaksi diisi di sub kegiatan lalu melekat ke indikatornya. Saat disandingkan dengan
   E-Anggaran, hanya indikator yang memang beranggaran yang mendapat angka; indikator saudaranya
   ditulis "—".

## 2. Peta tabel PDF → sumber di PRIMA

| Tabel PDF | Kolom | Sumber | Status |
|---|---|---|---|
| 13 Skala Penilaian Capaian | No · Rentang Capaian · Kategori Capaian | Statis/manual (tabel kecil) | Tidak perlu tautan |
| 14 Capaian Kinerja Tahun X | Tujuan/Sasaran Strategis · Indikator Kinerja · Satuan · Target · Realisasi · Persentase · Target Akhir RPD | Renaksi level Tujuan + Sasaran (`target_tahunan`, `realisasiAkhirTahun`, `capaianTahunan`, `target_rpjmd`, `satuan`) | **Templat baru**; kepala kelompok "Tahun X" di atas Target s/d Persentase |
| 15 Perbandingan Target & Realisasi | No · Tujuan/Sasaran · Indikator Kinerja · Target · Realisasi · Capaian (%) · Kategori · Sumber Data | Renaksi (6 kolom) + 2 **Isian tangan** | Templat baru |
| 16 Realisasi Kinerja 3 Tahun | Tujuan/Sasaran · Indikator · per tahun (Target · Realisasi · Capaian %) | Renaksi beberapa tahun | **Belum didukung** (§6) |
| 17 Tingkat Kemajuan | No · Tujuan/Sasaran · Indikator · Capaian · Target Akhir · Tingkat Kemajuan | Renaksi + target tahun berikutnya; Tingkat Kemajuan manual/otomatis | Templat baru |
| 18 Perbandingan Instansi Sejenis | Sasaran · Indikator · 3 instansi × (Target · Realisasi · Capaian) | Data luar — manual | Templat manual ber-Isian tangan |
| 19 Analisis Penyebab | No · Tujuan/Sasaran · Indikator · Target · Realisasi · % Capaian · Kategori · Analisis · Solusi | Renaksi + 3 **Isian tangan** | Templat baru; cek bungkus teks panjang di Word |
| 20 Efisiensi Sumber Daya | No · Tujuan/Sasaran · Indikator (Target · Realisasi · % Capaian) · Anggaran (Rp) · Realisasi (Rp) · % Capaian · Tingkat Efisiensi | Renaksi + sumber kedua E-Anggaran Rekap; Tingkat Efisiensi = kolom rumus | **Hampir jadi** (§3); perlu aturan indikator semua level |
| 21 Program/Kegiatan Menunjang | Kiri: Tujuan/Sasaran · Indikator · % Capaian. Kanan: Program/Kegiatan · Indikator Kinerja · % Capaian · Menunjang/Tidak Menunjang | Kiri & kanan dari Renaksi (induk–anak); Menunjang = Isian tangan | **Mode baru "dua lajur induk–anak"** (§4) |
| 22–24 Program & Kegiatan dengan Anggaran | No · Program/Kegiatan · Anggaran (Rp) · Realisasi (Rp) · % Capaian | E-Anggaran Rekap (kedalaman Kegiatan/Subkegiatan) atau BLUD Realisasi | Sudah ada; tambah templat kedalaman kegiatan/BLUD |
| 25–28 Belanja per Jenis | No · Jenis Belanja · Anggaran · Realisasi · % | BLUD Realisasi / E-Anggaran Rekap | Sudah ada; tambah templat |
| 29 Kinerja Pendapatan per Bulan | Bulan · Target · Realisasi · % | E-Anggaran Laporan tampilan `bulanan` | Sumber sudah ada; tambah templat |

Catatan bentuk yang sudah tersedia di tabel tertaut: judul tabel + nomor otomatis, kepala
bertingkat (`kelompok` pada templat), gabung sama (`gabungSama`), gabung kolom sumber (`kunciLain`),
kolom isian tangan per baris (`tangan`), kolom rumus, format rupiah/persen, nomor urut.
Yang belum ada: **nomor bertingkat ala matriks** (1, 1.1, 2, 2.1, 2.2 — lihat Tabel 15/17/19/20/21)
dan **header berulang tiap halaman** di Word untuk tabel panjang.

## 3. Anggaran & realisasi terhubung ke indikator (Tabel 20)

### 3.1 Prinsip

- Di Renaksi pagu diisi di **sub kegiatan** lalu digulung ke indikatornya (`anggaranRollup`,
  `paguBaris`, tautan `induk_indikator_id`). Satu entitas (program/sasaran/kegiatan) bisa punya
  beberapa baris indikator, tetapi hanya sebagian yang beranggaran.
- E-Anggaran Rekap menyumbang `pagu`, `realKeu`, `pctKeu` dari baris yang cocok. Dasar pagu dan
  realisasi harus dari **baris Rekap yang sama** (bukan anggaran Renaksi), supaya % capaian keuangan
  tidak berbeda dasar.
- **Aturan satu pemilik**: dalam satu kelompok indikator seentitas, bila hanya SATU baris yang
  anggarannya > 0 di Renaksi, hanya baris itu yang mendapat kolom angka sumber kedua (rp/angka/
  persen); baris saudaranya ditulis "—". Bila beberapa baris beranggaran, perilaku lama (masing-
  masing dapat nilai Rekap) tetap. Bila entitas memang tanpa anggaran, semua "—". Kolom teks sumber
  kedua tidak ikut disembunyikan.
- Tabel 20 membuktikan aturan ini di tingkat **Tujuan/Sasaran**: baris Tujuan tanpa anggaran
  ditulis "-", baris Sasaran yang punya anggaran memuat Rp dan % efisiensi, Sasaran lain tanpa
  anggaran "-".
- Tingkat Efisiensi = `100 − % capaian keuangan` (kolom rumus; kosong bila % kosong). Di PDF:
  97,50 → 2,50 dan 85,58 → 14,42.

### 3.2 Yang sudah ada dan yang belum

- Sudah: templat `program-kegiatan-anggaran-kinerja` (Renaksi mode `gabung`, level Program +
  Kegiatan, sumber kedua Rekap S/D Program cocok nama program) dan aturan satu pemilik untuk
  kelompok **berdasarkan kolom `program`** di `bangunBadan` (`lib/lkjip/tautan.ts`).
- Belum: kelompok aturan satu pemilik masih memakai `sel.program` saja, jadi tidak aktif untuk level
  Sasaran/Tujuan (kolomnya `sasaran`) dan Kegiatan/Sub Kegiatan. Perlu generalisasi: kelompok =
  **baris indikator seentitas** (level sama + induk sama — dari `cocokPath`/programCocok, bukan
  `sel.program`).
- Belum: pencocokan nama Renaksi ↔ E-Anggaran bisa meleset (nama nomenklatur beda). Tambahkan opsi
  cocok lewat **Kode Nomenklatur**: Renaksi sudah menyimpan `kode`; E-Anggaran perlu kode setara
  (periksa ketersediaan di Rekap/SSK) atau tetap lewat kolom pilihan yang sudah ada.
- Rekap dengan `kedalaman: 'program'` hanya punya baris program; untuk baris Sasaran nilai dijumlah
  dari program di bawahnya (`programCocok`), untuk baris Kegiatan/Sub Kegiatan perlu Rekap kedalaman
  yang sesuai (`cocokPath`). Templat Tabel 20 memakai level Sasaran → cocokkan lewat nama program
  atau kedalaman yang cocok dengan level baris.

## 4. Tabel dua lajur induk–anak (Tabel 21)

Tabel 21 adalah satu tabel dengan **dua blok kolom**:

- **Kiri** = baris indikator Tujuan/Sasaran (dari Renaksi), sel-nya digabung vertikal sepanjang
  semua baris kanan yang menjadi anaknya.
- **Kanan** = baris turunan di bawah indikator kiri (Program lalu Kegiatan/Sub Kegiatan beserta
  indikatornya), satu baris per anak, ditambah kolom manual "Menunjang/Tidak Menunjang".
- Hubungan induk–anak sudah tersedia di pohon Renaksi (`buildHierarchyRows` + `induk_indikator_id`,
  cadangan induk pertama — sama dengan aturan `buildCetakRows`).

Usulan wujudnya:

- Mode tampilan baru **"dua lajur"** pada tabel tertaut: sumber utama tetap Renaksi, satu setelan
  "level kiri" (Tujuan/Sasaran) dan "level kanan" (Program/Kegiatan/Sub Kegiatan) + rentang kolom
  tempat pergantian blok. Baris kiri menjadi **baris induk** (`BarisSumber` baru berisi daftar anak
  / `anakDari`), `bangunBadan` mengulang baris kanan sebanyak anak dan menggabungkan sel kiri
  (`rs = banyak anak`) memakai mekanisme gabung yang sama (`gabungOtomatis` tidak dipakai untuk
  kolom kiri, pakai rowSpan eksplisit).
- Kolom kiri hanya menarik kolom sumber yang memang milik baris kiri; kolom kanan menarik kolom
  sumber baris anak (indikator, % capaian). Kolom `tangan` tetap per **kunci baris kanan** supaya
  isian "Menunjang" ikut anaknya saat Perbarui.
- Bila indikator kiri tidak punya anak dengan anggaran/data, baris kanan tetap tampil dengan "—"
  atau tidak ada baris (dipilih lewat opsi "tampilkan baris kosong").
- Alternatif tanpa mode baru (ditolak): membuat tabel kiri dan kanan terpisah lalu menempel —
  nomor, tinggi baris, dan gabungan vertikal tidak akan sejajar seperti PDF.

## 5. Sunting sel & gaya baris tanpa Lepas Tautan

### 5.1 Keadaan sekarang

- `TabelEditor.tsx`: selama `tautan` ada, badan dikunci (`terkunci(r,c)` — hanya kolom isian tangan
  dan baris tangan yang boleh diketik); format/gabung/tempel badan mati; PESAN_BADAN menyuruh
  Lepas Tautan. Kepala tabel tetap bebas.
- Format sel (`b`, `bg`, `i`, `u`, `fc`, `fs`, `bd`, dll.) sudah ada di `TabelCell` dan dipakai
  Word (`selBergaya`); `tebalInduk` hanya menebalkan baris sumber ber-`tebal`.

### 5.2 `timpaan` — suntingan sel diingat per baris

- Resep `Tautan` mendapat peta opsional:
  `timpaan: Record<kunciBaris, Record<indeksKolom, { v?: string; nf?: TabelNumFmt; dec?: number }>>`.
  Kunci baris sama dengan isian tangan (`kunciBaris` ikut baris saat Perbarui); indeks kolom ikut
  dipetakan saat kolom digeser/dihapus di Atur Bentuk (pola `petakanRumusKolom` T4).
- Sel badan yang tertaut bisa diketik seperti sel biasa; kolom `nomor` dan `rumus` tetap dihitung
  (tidak bisa ditimpa). Format sel ikut disimpan di `timpaan`.
- `bangunBadan` menerapkan `timpaan` sesudah nilai sumber, jadi Perbarui tidak menghapusnya. Sel
  yang ditimpa diberi penanda kecil + "disunting tangan — angka modul: …"; klik kanan →
  **Kembalikan ke angka sumber** (per sel / seluruh baris).
- `nilaiPerbarui`: sel yang ditimpa tidak dihitung "berubah"; ringkasan menyebut "N sel disunting
  tangan, tetap". Baris yang hilang dari sumber → timpaan yatim, disebut lalu dibuang (pola
  `kalimatIsianYatim`).
- Bentuk tabel (sisip/hapus kolom, hapus baris) tetap lewat Atur Bentuk & menu baris.
- Skema: `TautanSchema` menerima `timpaan` (batas ukuran & indeks < jumlah kolom); nol kolom DB,
  ikut payload blok. Word menerima sel biasa.

### 5.3 `gayaBaris` — tebal & warna baris

- Aksi baris (klik kanan / pilih baris): **Tebalkan baris** dan **Warnai baris** (palet
  `PilihWarna` yang ada; warna huruf otomatis ikut `latarGelap`).
- Tabel tertaut menyimpan `gayaBaris: Record<kunciBaris, { b?: true; bg?: string }>` di resep;
  `bangunBadan` menerapkannya ke semua sel baris sesudah nilai sumber, jadi bertahan saat Perbarui
  dan ikut tercetak di Word. Baris tangan dan baris baru dengan kunci sama ikut mendapatkannya.
- Tabel biasa: cukup format sel per sel seperti sekarang (tanpa resep).
- Kepala tabel tetap diatur manual per sel. Warna hanya dari palet token DESIGN-SYSTEM.

## 6. Multi-tahun (Tabel 16) dan data luar (Tabel 18)

- Satu tabel sekarang = satu sumber utama + satu sumber kedua, keduanya satu tahun setelan.
  Tabel 16 butuh kolom per tahun (2023/2024/2025 × Target/Realisasi/Capaian). Renaksi saat ini
  mulai tahun 2026 (`TAHUN_RENAKSI_MIN`), jadi data 2023–2025 memang tidak ada di modul.
- Usulan: **kolom tahun manual** dulu (Isian tangan) untuk tahun tanpa data modul, atau perluas
  sumber kedua menjadi beberapa tarikan per tahun (`kolomSumber` dengan setelan tahun sendiri per
  kolom). Pilihannya diputuskan pemilik (§9).
- Tabel 18 (instansi sejenis) dan angka luar lain: templat manual ber-Isian tangan, tanpa tautan.
- Tabel 17 Target Akhir 2026 diambil dari Renaksi tahun 2026 — perlu tarikan tahun lain atau
  diisi manual.

## 7. Bentuk rinci yang perlu disamakan dengan PDF

- **Nomor bertingkat**: Tabel 15/17/19/20/21 memakai nomor `1`, `1.1`, `2`, `2.1`, `2.2` mengikuti
  tingkat Tujuan/Sasaran (atau Program/Kegiatan). Usulan: jenis isi kolom baru `nomorTingkat`
  (nomor dihitung dari urutan baris + tingkat, bukan diketik) atau biarkan manual dulu.
- **Kepala berulang di Word** untuk tabel yang pecah antar halaman: pastikan baris kepala memakai
  properti header berulang.
- **Teks panjang** (Tabel 19 Analisis/Solusi, Tabel 21 nama program): bungkus teks dan tinggi baris
  otomatis; uji di Word.
- **Satuan** dan **Target Akhir RPD** sudah ada di kolom Renaksi (`satuan`, `target_rpjmd`).
- **Judul tabel** "Tabel 14 …" memakai mekanisme judul+nomor tabel LKJIP yang sudah ada.

## 8. Berkas yang akan disentuh (usulan)

| Berkas | Perubahan |
|---|---|
| `lib/lkjip/tautan.ts` | `timpaan` + `gayaBaris` di `Tautan`; terapkan di `bangunBadan`; aturan satu pemilik digeneralisasi per entitas/level; mode dua lajur induk–anak; `nilaiPerbarui` |
| `lib/lkjip/schemas.ts` | `TautanSchema` menerima `timpaan`, `gayaBaris`, setelan mode dua lajur |
| `components/tabel/TabelEditor.tsx` | buka kunci isi sel badan tertaut (kecuali nomor/rumus), simpan ke `timpaan`; aksi baris tebal/warna; menu "Kembalikan ke angka sumber"; render gabungan induk–anak |
| `app/(dashboard)/lkjip/[id]/TautanModal.tsx` | petakan `timpaan`/`gayaBaris` saat kolom digeser/dihapus; isian mode dua lajur |
| `lib/lkjip/sumber/renaksi-cetak.ts` | `anakDari`/relasi induk–anak untuk mode dua lajur; nomor tingkat; target tahun lain |
| `lib/lkjip/sumber/templat.ts` | templat Tabel 14, 15, 17, 19, 20, 21, 22–29; kolom Isian tangan untuk Kategori/Sumber Data/Analisis/Solusi/Menunjang |
| `scripts/test-lkjip-dua-sumber.mts`, `scripts/test-lkjip-tabel-tertaut.mts` (atau baru `test-lkjip-sunting-tertaut.mts`) | uji aturan satu pemilik semua level, suntingan bertahan saat Perbarui, pemetaan kolom, baris yatim, gaya baris ikut Word, mode dua lajur |
| `docs/konsep/lkjip/CONCEPT-lkjip-tabel-tertaut.md`, `CLAUDE.md` | catatan pelaksanaan |

## 9. Keputusan yang perlu dikonfirmasi sebelum dikerjakan

1. Tabel 16 (multi-tahun): cukup manual dulu, atau perlu tarik beberapa tahun dari Renaksi?
2. Tabel 21 dua lajur: baris kanan diambil otomatis dari anak pohon Renaksi (Program/Kegiatan),
   atau perlu sampai Sub Kegiatan? Nama program di kolom kanan digabung atau diulang tiap baris?
3. Kategori & Tingkat Kemajuan: otomatis dari nilai (mis. ≥ 91% = Sangat Tinggi; realisasi ≥ target
   = Tercapai) atau tetap diketik manual?
4. Anggaran–indikator: cukup cocok lewat nama, atau perlu cocok lewat Kode Nomenklatur?
5. Nomor bertingkat (1, 1.1, 2, 2.1): otomatis atau manual dulu?
6. Sunting sel tertaut: diingat saat Perbarui (usul: ya, dengan penanda & tombol kembalikan ke
   angka sumber)?
