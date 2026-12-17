# LKJIP — peningkatan tabel dari modul: bentuk laporan PDF, sunting tanpa lepas, tebal & warna baris

2026-12-15. **Konsep saja — belum dikerjakan.** Perbaikan 17-12-2026: `ringkas` blok tautan dari modul (mis. "Program/Kegiatan dengan Anggaran") kini dipotong ke 500 karakter saat disimpan (`TeksRingkasSchema` di `lib/lkjip/schemas.ts`), dan batas masukan setelan/ringkas naik ke 250.000 karakter (`BATAS_MASUKAN_TAUTAN` di `lib/lkjip/tautan.ts`) — sebelumnya ringkasan >500 ditolak "Payload blok tidak valid: Too big: expected string to have <=500 characters". Filter baris di `SetelanSumber` dibatasi total 500 nama (`BATAS_FILTER_BARIS` di `lib/lkjip/sumber/umum.ts`, sama dengan batas 500 baris tabel) dan disamakan di `setelanKinerjaRekap`/`setelanRenaksiCetak`; nilai grafik manual memakai titik ribuan & koma desimal (`bacaNilaiGrafik`/`tulisNilaiGrafik` di `lib/lkjip/grafik.ts`). Uji `scripts/test-lkjip-ringkas-panjang.mts`, `scripts/test-lkjip-grafik.mts`, `scripts/test-lkjip-tabel-dari-modul.mts`. Nol migrasi, nol endpoint. Rujukan bentuk tabel:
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
| 16 Realisasi Kinerja 3 Tahun | Tujuan/Sasaran · Indikator · per tahun (Target · Realisasi · Capaian %) | Renaksi beberapa tahun yang dipilih | **Perluas multi-tahun** (§6); manual tetap bisa |
| 17 Tingkat Kemajuan | No · Tujuan/Sasaran · Indikator · Capaian · Target Akhir · Tingkat Kemajuan | Renaksi + target tahun berikutnya; Tingkat Kemajuan manual/otomatis | Templat baru |
| 18 Perbandingan Instansi Sejenis | Sasaran · Indikator · 3 instansi × (Target · Realisasi · Capaian) | Data luar — manual | Templat manual ber-Isian tangan |
| 19 Analisis Penyebab | No · Tujuan/Sasaran · Indikator · Target · Realisasi · % Capaian · Kategori · Analisis · Solusi | Renaksi + 3 **Isian tangan** | Templat baru; cek bungkus teks panjang di Word |
| 20 Efisiensi Sumber Daya | No · Tujuan/Sasaran · Indikator (Target · Realisasi · % Capaian) · Anggaran (Rp) · Realisasi (Rp) · % Capaian · Tingkat Efisiensi | Renaksi + sumber kedua E-Anggaran Rekap; Tingkat Efisiensi = kolom rumus | **Hampir jadi** (§3); perlu aturan indikator semua level |
| 21 Program/Kegiatan Menunjang | Kiri: Tujuan/Sasaran · Indikator · % Capaian. Kanan: Program/Kegiatan · Indikator Kinerja · % Capaian · Menunjang/Tidak Menunjang | Kiri & kanan dari Renaksi (induk–anak, sampai Sub Kegiatan); Menunjang = Isian tangan | **Selesai — mode "dua lajur induk–anak"** (§4) |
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
- **Keputusan pemilik (2026-12-15): cocok lewat NAMA saja.** Kode Nomenklatur tidak dipakai karena
  di Renaksi dan E-Anggaran kadang tidak konsisten. Perbaikan ke depan cukup lewat **penanda
  indikator di E-Anggaran** (§10) — itu yang akan meringankan penghubungan di LKJIP.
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
  **Keputusan pemilik (2026-12-15): sampai Sub Kegiatan, dan orangnya bisa memilih semua, beberapa,
  atau salah satu** — sama seperti fokus Renaksi (centang per entitas; kosong = semua).
- Hubungan induk–anak sudah tersedia di pohon Renaksi (`buildHierarchyRows` + `induk_indikator_id`,
  cadangan induk pertama — sama dengan aturan `buildCetakRows`).

Usulan wujudnya:

- Mode tampilan baru **"dua lajur"** pada tabel tertaut: sumber utama tetap Renaksi, satu setelan
  "level kiri" (Tujuan/Sasaran), "level kanan" sampai Sub Kegiatan, pilihan entitas kanan (semua /
  centang beberapa / satu; kosong = semua — pola `fProgram`/`fKegiatan`/`fSubKegiatan`), dan rentang
  kolom tempat pergantian blok. Baris kiri menjadi **baris induk** (`BarisSumber` baru berisi daftar
  anak / `anakDari`), `bangunBadan` mengulang baris kanan sebanyak anak dan menggabungkan sel kiri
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

- **Keputusan pemilik (2026-12-15): tahun bisa dipilih.** Di LKJIP 2027 orangnya bisa
  menyandingkan 2026 dan 2027 (2 tahun) atau 3 tahun seperti Tabel 16; bila mau mengisi manual
  sendiri tetap bisa.
- Wujudnya: tabel punya **daftar tahun** (mis. `[2026, 2027]`). Tiap tahun yang dipilih menjadi satu
  **kelompok kolom** "Tahun 2026" / "Tahun 2027" berisi Target · Realisasi · Capaian (%), ditarik
  dari Renaksi tahun itu; kolom Identitas (Tujuan/Sasaran · Indikator) satu kali di kiri. Perbarui
  menarik tiap tahun yang terdaftar. Tahun yang datanya tidak ada (mis. Renaksi baru mulai 2026,
  jadi 2023–2025 kosong) tetap tampil kosong dan **bisa ditimpa manual** lewat `timpaan` (§5.2) atau
  kolom Isian tangan.
- Batas: tabel 12 kolom → 2 tahun = 2 + 6 = 8 kolom, 3 tahun = 11 kolom; lebih dari 3 tahun ditolak
  dengan kalimat batas kolom. Setelan tahun per kolom ikut skema `Tautan` (tidak memakai `sumberKedua`
  yang tahunnya satu).
- Tabel 18 (instansi sejenis) dan angka luar lain: templat manual ber-Isian tangan, tanpa tautan.
- Tabel 17 Target Akhir 2026 diambil dari Renaksi tahun 2026 — pakai mekanisme tahun yang dipilih
  yang sama (kolom dari tahun lain), atau diisi manual.

## 7. Bentuk rinci yang perlu disamakan dengan PDF

- **Nomor bertingkat**: Tabel 15/17/19/20/21 memakai nomor `1`, `1.1`, `2`, `2.1`, `2.2` mengikuti
  tingkat Tujuan/Sasaran (atau Program/Kegiatan). Usulan: jenis isi kolom baru `nomorTingkat`
  (nomor dihitung dari urutan baris + tingkat, bukan diketik) atau biarkan manual dulu.
- **Kategori & Tingkat Kemajuan diketik manual** (keputusan pemilik 2026-12-15): tidak ada aturan
  otomatis "≥ 91% = Sangat Tinggi" atau "≥ target = Tercapai"; keduanya kolom **Isian tangan**.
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

## 9. Keputusan pemilik (2026-12-15)

1. **Tabel 16 multi-tahun**: tahun bisa dipilih — di 2027 bisa menyandingkan 2026 dan 2027 seperti
   tabel 3 tahun; mengisi manual sendiri tetap boleh. → §6.
2. **Tabel 21 dua lajur**: baris kanan bisa sampai **Sub Kegiatan**, dan orangnya bisa memilih
   semua, beberapa, atau salah satu. → §4.
3. **Kategori & Tingkat Kemajuan**: **manual** (Isian tangan), bukan otomatis. → §7.
4. **Cocok anggaran–indikator**: **lewat nama saja**; Kode Nomenklatur tidak konsisten. Sebagai
   peringan, dibuat konsep penanda indikator di Master/Rekening E-Anggaran → §10.

Masih terbuka:

5. Nomor bertingkat (1, 1.1, 2, 2.1): otomatis atau manual dulu?
6. Sunting sel tertaut: diingat saat Perbarui (usul: ya, dengan penanda & tombol kembalikan ke
   angka sumber)?

## 10. Konsep bantu: penanda indikator Renaksi di E-Anggaran (Master/Rekening)

Usulan pemilik (2026-12-15): di E-Anggaran — Master/Rekening — tiap baris uraian SSK/rekening bisa
menunjukkan **indikator Renaksi mana yang didukungnya**. Dengan itu penghubungan anggaran ke indikator
di LKJIP tidak perlu menebak dari nama lagi (nama bisa beda ejaan; Kode Nomenklatur tidak konsisten).

### 10.1 Masalah yang diringankan

- Tabel 20, 21, dan aturan "program berindikator banyak hanya satu yang beranggaran" sekarang
  menyambung Renaksi ↔ E-Anggaran lewat nama entitas (program/kegiatan/sub kegiatan). Bila nama
  berbeda atau satu entitas punya beberapa indikator, sambungannya mahal dan rawan salah.
- E-Anggaran sudah punya `kinerja_master` (program · kegiatan · subkegiatan · uraian_ssk ·
  sumber_anggaran) dengan `asal = RENAKSI` dan jalur induk teks (`program_ref`, `kegiatan_ref`,
  `subkegiatan_ref`). Yang belum ada: **tautan ke baris indikator** (`rencana_aksi.id`).
- Anggaran resmi (pagu & realisasi) ada di E-Anggaran; Renaksi hanya pagu rencana. Bila tiap baris
  anggaran sudah bertanda indikator, E-Anggaran bisa menjumlah pagu/realisasi **per indikator** dan
  LKJIP tinggal membacanya — tidak perlu aturan "satu pemilik" untuk menebak.

### 10.2 Usulan data & alur

- Kolom baru nullable di `kinerja_master`: `renaksi_indikator_id INT NULL` (soft-FK ke
  `rencana_aksi.id`, tahun sama) untuk tipe `uraian_ssk` (tempat rincian belanja) — dan opsional
  `subkegiatan`; nilai juga bisa diturunkan ke `kinerja_rekening` lewat `uraian_ssk`-nya. Satu
  indikator per baris uraian SSK; bila satu uraian SSK menopang dua indikator, pecah barisnya atau
  sediakan penanda per rekening (diputuskan di §10.5).
- **Init Renaksi / Perbarui dari Renaksi** mengisi bawaan: entitas Renaksi yang hanya punya satu
  indikator → otomatis bertanda indikator itu; yang punya beberapa → dibiarkan kosong dan layar
  meminta orangnya memilih (tidak menebak indikator pertama).
- Tab **Master**: kolom/pilihan "Indikator Renaksi" per baris uraian SSK — daftar indikator yang
  ada di bawah jalur program/kegiatan/sub kegiatan baris itu (tahun sama). Tab **Rekening**: tampil
  indikator turunan dari uraian SSK-nya + tombol "Ubah" bila perlu.
- Pagar: id indikator harus ada di `rencana_aksi` tahun itu dan jalurnya cocok dengan baris Master
  (pola soft-FK L68); indikator dihapus/diubah → baris tampil "indikator tidak ditemukan", tidak
diam-diam pindah. Semua jalur tulis lama (Init, import Master, edit massal, pindah induk) wajib
  memperlakukan atau membersihkan penanda ini (L69): ganti nama tidak memutus (pakai id), pindah
  induk/hapus indikator melaporkan penanda yang kehilangan tujuan.
- Migrasi: `docs/migrations/migration-kinerja-indikator-renaksi.sql` + kolom di
  `docs/schema-mysql.sql`; audit perubahan penanda.

### 10.3 Manfaat di E-Anggaran

- E-Anggaran Rekap / Laporan bisa menambah tampilan/kelompok **per indikator** (pagu · realisasi ·
  % · sisa) — jumlah rekening/SSK yang bertanda indikator yang sama. Nol angka baru: jumlah dari
  baris yang sudah ada, hanya dikelompokkan lewat tanda.
- Penanda ikut ke ekspor Excel/PDF bila diminta; tab Rekening tetap sumber kerja.

### 10.4 Manfaat di LKJIP

- Sumber kedua `kinerja-rekap` mendapat setelan baru `kelompok: 'indikator'` (atau sumber
  `kinerja-indikator`): barisnya per indikator Renaksi, kolomnya `pagu`, `realKeu`, `pctKeu`.
  Pencocokan sumber kedua di tabel LKJIP cukup lewat **id indikator** — tidak lagi lewat nama
  program, dan indikator yang tidak punya anggaran bertanda otomatis "—" tanpa aturan satu pemilik.
- Aturan nama + satu pemilik (§3) tetap hidup sebagai cadangan untuk data lama yang belum bertanda;
  setelah penanda terisi, aturan itu jarang terpakai.
- Tabel 21 dua lajur dan Tabel 20 jadi lebih ringan: baris indikator Renaksi langsung cocok dengan
  baris anggaran per indikator.

### 10.5 Pertanyaan untuk konsep bantu ini

1. Penanda di **uraian SSK Master** (satu indikator untuk semua rekening di bawahnya) atau per
   **baris rekening** (`kinerja_rekening`)? Usul: di uraian SSK dulu, karena di situlah anggaran
   dirinci; penanda per rekening hanya bila satu uraian SSK memang menopang beberapa indikator.
2. Apakah penanda ikut ditampilkan di layar kerja E-Anggaran saja, atau juga di Cetak/Laporan dan
   Salin ke LKJIP?
3. Apakah perlu peringatan bila pagu Renaksi per indikator ≠ pagu E-Anggaran bertanda indikator
   yang sama?

## 11. Tampilkan sebagian anak: induk dihitung dari anak yang tampil

Keputusan pemilik (2026-12-15): bila induk punya **2 anak** dan yang tampil hanya **satu**, induk
dihitung dari **satu anak itu** — nominal induk harus sama dengan anak yang tampil. Aturan lama yang
menahan jumlah induk dari seluruh anak (termasuk yang tidak tampil) dibatalkan.

### 11.1 Aturan

- **Pilihan/fokus membatasi baris TAMPIL sekaligus lingkup HITUNG.** Angka induk
  (program/kegiatan/sasaran/tujuan/grand total) = jumlah anak yang lolos saringan.
- Saringan yang lebih dalam dari kedalaman tampil tetap memotong hitungan: mis. Kedalaman Program +
  fokus Kegiatan 1 → baris Program 1 memakai angka Kegiatan 1 saja, bukan total semua kegiatan.
- Saringan di tingkat program memilih seluruh cabang program itu; semua kegiatan di bawah program
  terpilih tetap ikut dihitung.
- Sumber kedua Tabel 20 memakai baris hasil yang sudah tersaring; tidak ada baris penuh tersembunyi
  yang diselipkan ke pencocokan. Tabel 21 dua lajur ikut aturan yang sama untuk baris anak yang
  dipilih.
- Berlaku sama di semua sumber dan templat: E-Anggaran Rekap, Renaksi Cetak (layar, PDF, Excel,
  LKJIP), Tabel 20, Tabel 21 dua lajur, dan Tabel 22–24.
- Menyembunyikan baris lewat `sembunyi` (klik kanan → Sembunyikan baris) tetap hanya menyembunyikan
  tampilan di tabel tertaut; angka induk dihitung ulang lewat saringan/fokus setelan sumber.

### 11.2 Pelaksanaan

- **Renaksi Cetak**: `cetakRollupBase(allRows, f)` memakai `applyFocus(allRows, f)` sehingga rollup
  mengikuti baris fokus; `buildCetakRows`, `dokGabungan`, dan `tarikRenaksiCetak` memakai sumber yang
  sama. Memilih satu kegiatan membuat anggaran program = kegiatan itu.
- **E-Anggaran Rekap**: `saringItemRekap` memilih item SSK (tingkat terdalam menang: sub > kegiatan >
  program); `tarikKinerjaRekap` menyaring baris realisasi ke canonical_id terpilih lalu menjalankan
  `hitungRekap` pada bahan tersaring. Daftar pilihan (`pilihan`) tetap dari bahan penuh. `semuaBaris`
  dihapus.
- **Tabel tertaut**: `bangunBadan` mencocokkan sumber kedua memakai `hasil.baris` (baris tampil) saja,
  jadi induk Tujuan/Sasaran di Tabel 20 = jumlah program yang tampil di sumber kedua.
- Regresi: `test-lkjip-tabel-tertaut` H13–H20, `test-lkjip-tahap123` B6 & E17–E19, `test-renaksi-cetak-kolom`
  M1–M7.

## 12. Status pelaksanaan (2026-12-15)

- **Tahap 1 selesai**: aturan satu pemilik digeneralisasi ke semua level lewat `kunciEntitasIndikator` (tingkat + jalur induk; entitas tanpa anggaran → semua sel angka "—"; kolom teks sumber kedua tidak ikut disembunyikan). Templat Tabel 20 `tabel-20-efisiensi-sumber-daya` ditambah; Tabel 14–17/19, anggaran kegiatan/sub kegiatan ikut ditambahkan.
- **Tahap 2 selesai**: `timpaan` dan `gayaBaris` ada di `Tautan` dan `TautanSchema`; `bangunBadan` menerapkannya sesudah nilai sumber; `nilaiPerbarui` mempertahankannya, membuang yang yatim, dan menghitung `disunting`; editor membuka isi sel sumber/sumber2 (nomor, nomor bertingkat, rumus tetap terkunci), format/desimal masuk timpaan, tebal & latar baris lewat `gayaBaris`, menu "Kembalikan ke angka sumber"; modal memetakan timpaan saat kolom digeser/dihapus.
- **Tahap 3 selesai**: `nomorTingkat` memakai jalur entitas (`jejak` Tujuan/Sasaran/Program/Kegiatan/Sub Kegiatan di `BarisSumber`), jadi templat flat tetap menghasilkan `1, 1.1, 2, 2.1`; baris flat Renaksi dikelompokkan mengikuti pohon (anak di bawah induknya). Setelan Sumber Renaksi punya pilihan jumlah tahun 1/2/3 (`multiTahun`), kolom ber-prefix `y<n>:`, `Tabel 16` membangun ulang kolom & kepala kelompok mengikuti pilihan tahun (2 tahun = 8 kolom, 3 tahun = 11 kolom) lewat `kolomUntuk`/`kelompokUntuk`; header Word berulang sudah ada di `docgen.ts`. Tabel 18 tetap manual (templat tertaut selalu punya sumber; tabel manual dibuat lewat tabel biasa). Uji layar Tabel 16 (2 & 3 tahun) dan Tabel 20 (nomor 1/1.1/2/2.1/2.2) dilakukan di peramban.
- **Keputusan yang diambil agen** (menunggu pemilik bila ingin lain): nomor bertingkat otomatis dipakai templat (bukan manual); suntingan sel diingat (`timpaan`) dan user tetap bisa mengembalikannya; tahun multi dipilih sebagai jendela 2 atau 3 tahun berurutan (termasuk tahun dokumen) alih-alih pilihan bebas per tahun.
- **Tahap 4 selesai**: mode `dua-lajur` pada sumber Renaksi Cetak (baris kiri Tujuan/Sasaran dengan `anak` Program/Kegiatan/Sub Kegiatan; fokus `fProgram`/`fKegiatan`/`fSubKegiatan` menyaring anak sekaligus memangkas sasaran/indikator leluhur yang tidak menaungi baris terpilih, dan angka rollup mengikuti anak yang dipilih — §11). Setelan `duaLajur` (`kiri`, `kanan`, `batasKolom`, `tampilKosong`) disimpan di `Tautan.setelan` lewat `setelanRenaksiCetak`; mode ini mengabaikan multi-tahun. `bangunBadan` mengulang baris kanan, menggabungkan sel kiri dengan `rowSpan`/`h` (baris tangan di antara anak ikut dihitung saat Perbarui, baris tangan sesudah anak terakhir tetap di luar gabungan), mengisi "—" untuk induk tanpa anak, dan menempelkan isian tangan/timpaan/gaya pada kunci anak. Templat `tabel-21-program-kegiatan-menunjang` (8 kolom, 4 kiri + 4 kanan + Menunjang/Tidak Menunjang) dan kontrol setelan di modal Tautan ditambahkan; sembunyikan/sisip baris tangan ikut merapikan `rowSpan` kiri. Uji layar peramban Tabel 20/21 (fokus kegiatan, isian Menunjang, sembunyi/sisip baris, Perbarui) dilakukan 2026-12-15.
- **Tahap 5 selesai (2026-12-16)**: penanda indikator Renaksi di E-Anggaran — kolom `kinerja_master.renaksi_indikator_id` (migrasi `docs/migrations/migration-kinerja-indikator-renaksi.sql`), validasi id+jalur di API Master (L68), isi bawaan hanya untuk entitas berindikator tunggal (Init/Perbarui/Lengkapi), pilihan di tab Master, tampilan turunan + tombol Ubah di tab Rekening, dan sumber kedua `kinerja-rekap` dengan `kelompok: 'indikator'` + `cocok: { jenis: 'indikator' }` (baris per indikator, `pagu`/`realKeu`/`pctKeu`/`sisa`). Layar Cetak → Rekap dan tab Laporan punya mode **Per Indikator Renaksi** dengan ekspor Excel/PDF, tombol **Salin ke LKJIP** (tabel tertaut `kinerja-rekap` kelompok indikator), dan **Buka di Drive** lewat kunci `kinerja:<tahun>:rekap-indikator` / `rekap-indikator-murni`; dokumen LKJIP per indikator lewat sumber `kinerja-rekap` kelompok indikator. Uji: `scripts/test-kinerja-indikator-renaksi.mts`, `scripts/test-kinerja-rekap-indikator.mts`, `scripts/test-drive-laporan.mts`.
- **Susulan 2026-12-16**: templat Excel penanda (unduh daftar Uraian SSK + indikator berjalan lewat `GET /api/kinerja/master/isi-indikator/import?tahun=`), pesan tegas bila baris header tidak dikenali, pratinjau dampak sebelum **Perbarui Semua** (dengan snapshot tetap dibuat sesudah konfirmasi), dan pembanding snapshot vs isi sekarang sebelum **Pulihkan** versi (`GET /api/lkjip/[id]/versi/[versiId]/banding`). Regresi: `test-kinerja-penanda-import`, `test-lkjip-banding-versi`, `test-lkjip-angka-modul` G12, `test-lkjip-versi-tertaut` B17a/B17b.
- Regresi Tahap 1–4: `npx tsx scripts/test-lkjip-tahap123.mts`.
