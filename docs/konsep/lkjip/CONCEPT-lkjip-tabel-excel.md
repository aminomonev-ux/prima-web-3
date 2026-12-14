# Konsep — Tabel LKJIP ala Excel + Kepala Tabel di Modal

Status: **Tahap A selesai** (2026-10-18, §13) · **Tahap W selesai** (2026-10-19, §14) · **Tahap B & C selesai dikerjakan** (2026-10-20, belum di-commit, §15).
Susulan 2026-10-18: §12 **ala Word**. W1–W2 masuk Tahap A, sisanya Tahap W dan Tahap C.
Kelanjutan `docs/konsep/lkjip/CONCEPT-lkjip-tabel-tertaut.md` — aturan kunci tabel tertaut di sana tetap berlaku.

## 1. Yang diminta

> *"modal bisa seperti gambar tadi tidak ? tahu mau ditempatkan di kolom mana baris mana biar
> nanti sama persis seperti gambar ?"*
>
> *"ketika saya blok ingin hapus baris atau kolom kok tidak ada tombol delete atau tidak bisa
> tekan delete ya ? dan juga lebar kolom tabel tidak bisa di geser, saya ingin seperti excel"*
>
> *"final konsep dan ditambahi lagi agar seperti excel"*
>
> *"selain itu yang bisa ditambahkan agar bisa seperti word ?"* (→ §12)

Gambar acuan pemakai (dibuat manual di editor, belum bisa dari modal):

```
        A                 B                  C
  ┌──────────────────────────────────┬──────────────┐
1 │             Uraian               │              │
  ├─────────────────┬────────────────┤  Realisasi   │
2 │  target fisik   │ realisasi fisik│              │
  └─────────────────┴────────────────┴──────────────┘
```

## 2. Keadaan sekarang (dibaca dari kode, 2026-10-15)

| Sudah ada | Belum ada / cacat |
|---|---|
| Gabung/pisah, rata H/V, tebal, ukuran huruf, garis, format angka, desimal, latar | Blok dengan **seret** — hanya klik lalu Shift+klik (`onCellDown`) |
| Urungkan/ulangi 60 langkah | Tombol **Delete** — `onKeyDown` hanya mengurus Ctrl+Z/Y/C |
| Salin/tempel antarsel + tempel TSV dari Excel | Hapus baris/kolom **sekaligus** — hanya × satu per satu |
| Bilah rumus `fx`, klik sel untuk menyisip rujukan | Lebar kolom: pegangan 7 px tersembunyi di tepi kanan sel nama kolom saja |
| Header 0–3 baris | Panah/Tab/Enter berpindah sel, langsung mengetik menimpa isi |
| Lebar kolom tersimpan & ikut ke Word | Judul kolom di modal masuk ke baris nama kolom yang **tidak tercetak** saat Header ≥ 1 baris |

Temuan yang ikut ketahuan saat membaca. Semuanya **belum dicoba di layar/Word** dan dibuktikan dari kode saja:

- **T1. Rumus salah membaca angka gaya Indonesia.** `cellNumber` → `parseNumber` membuang semua
  karakter selain `0-9 . -`. Akibatnya "1.250.000" terbaca **1,25** dan "7,5" terbaca **75**,
  jadi `=A1+B1` di atas angka ketikan biasa salah tanpa galat. Penawarnya sudah ada: `angkaTeksId`
  (dibuat untuk grafik), tinggal belum dipakai rumus.
- **T2. Hasil rumus tanpa format ditulis gaya Inggris** (`String(n)` → "1250000.5"), dan begitu
  pula yang masuk ke Word.
- **T3. Tabel ≥ 5 kolom dengan lebar bawaan lebih lebar dari kertas.** Bidang tulis A4 di
  `docgen.ts` = 11.907 − 1.418 − 1.701 = **8.788 dxa (± 15,5 cm)**. Kolom bawaan 140 px × 15 =
  2.100 dxa, jadi 5 kolom = 10.500 dxa (masuk ke margin) dan 8 kolom = 16.800 dxa (± 29,6 cm, keluar dari kertas).
  `colWidths` selalu ikut tersimpan, jadi cabang "bagi rata 9.000" hampir tak pernah dipakai.
- **T4. Rumus kolom di modal tidak ikut saat kolom dipindah.** `geser` hanya menukar urutan,
  ekspresi `=C-D` tetap. Sesudah C dipindah, rumusnya menunjuk kolom lain tanpa galat. Saat
  dihapus, galat memang muncul, tapi rumusnya tidak disesuaikan.
- **T5. Rumus sel tidak ikut bergeser** saat baris/kolom dihapus (`delRow`/`delCol` cuma `filter`).
- **T6. Tempel dari Excel yang lebih lebar dari tabel** membuang kolom kelebihannya diam-diam
  (`pasteRange`: `if (c >= ncol) continue`).
- **T7. Esc saat menyunting sel tidak membatalkan** — sel cuma ditinggalkan, ketikannya tetap.

## 3. Keputusan pokok

| # | Keputusan | Alasan |
|---|---|---|
| E1 | **Kepala tabel selalu berupa sel.** Pilihan "Header: kolom" (0) hilang dari menu; tabel lama ber-0 tetap tercetak sama, dan begitu kepalanya disentuh, ia diubah jadi 1 baris kepala berisi nama kolom | Penyebab kebingungan "judul saya tidak tercetak": ada dua tempat judul (baris nama kolom vs baris kepala), dan yang tercetak bergantung pada pilihan yang tidak terlihat. Keluaran Word 0 vs 1 baris identik (kepala tebal, rata tengah, latar kepala) |
| E2 | **Nama kolom jadi urusan mesin**, diisi otomatis = teks "sel milik kolom" (§4.2) | Grafik memakai nama kolom untuk memilih seri (`tableKolom`), jadi isinya harus judul yang sebenarnya, bukan "Kolom 3" |
| E3 | **"Kepala: N baris" menyisip/membuang baris di ATAS badan**, tidak lagi "meminjam" N baris pertama | Satu aturan dengan tabel tertaut (`gantiBarisKepala` sudah begitu). Membuang baris kepala yang berisi teks ditanyakan dulu |
| E4 | **Satu judul, satu tempat.** Kolom "Judul kolom" di modal = sel milik kolom di kisi kepala, bukan isian kedua | Dua isian untuk satu hal = salah satunya basi |
| E5 | **Satu aturan untuk editor & modal** — gabung, pilih blok, sisip/hapus, geser rujukan: fungsi murni di `lib/lkjip/tabel.ts` + satu hook pilihan sel | L78: dua salinan aturan berbeda pendapat |
| E6 | **Rumus ikut bergeser** saat baris/kolom disisip/dihapus/dipindah, sama seperti Excel. Rujukan ke yang dihapus jadi `#REF!` | T4, T5 |
| E7 | **Word tidak pernah menerima `#ERR`/`#REF!`.** Sel galat dicetak "—", di editor merah, dan Periksa Tabel/Finalisasi menyebut selnya | Sama dengan aturan kolom rumus tertaut (§5.1 konsep tertaut) |
| E8 | **Tabel tertaut tetap terkunci badannya.** Fitur baru menghormati `terkunci(r,c)`; kepala bebas | Konsep tertaut K2/K6 |
| E9 | **Nol tabel/kolom/migrasi/endpoint.** Field sel baru (Tahap B) didaftarkan di `CellSchema`, `normalizeCell`, `extractRange` | Zod membuang kunci tak dikenal: field yang lupa didaftar hilang diam-diam saat Simpan (jebakan yang sama dengan `tautan`) |

## 4. Bagian A — Kepala tabel di modal (Hubungkan ke Modul / Atur Bentuk)

### 4.1 Tampilan

Bagian "2. Kolom tabel" dibuka dengan kisi kepala, dan daftar kolom yang sudah ada tetap di bawahnya:

```
Kepala tabel:  [ 2 baris ▾ ]    [Gabung] [Pisah] [Rapikan ↓]

        A                 B                  C
  ┌──────────────────────────────────┬──────────────┐
1 │             Uraian               │              │
  ├─────────────────┬────────────────┤  Realisasi   │
2 │  target fisik   │ realisasi fisik│              │
  └─────────────────┴────────────────┴──────────────┘

A  [target fisik    ]  [Isi dari… Target Fisik ▾]  ↑ ↓ ×
B  [realisasi fisik ]  [Isi dari… Realisasi    ▾]  ↑ ↓ ×
C  [Realisasi       ]  [Isi dari… Real Keu     ▾]  ↑ ↓ ×
```

- Kisi = baris kepala saja (1–3) × kolom tabel, lebar kolomnya sebanding dengan lebar asli.
- Memilih: klik, seret, Shift+klik (hook pilihan yang sama dengan editor, §5.1).
- Mengetik: dobel-klik / langsung mengetik di sel terpilih; Enter selesai, Esc batal.
- Gabung/Pisah memakai `mergeCells`/`unmergeAt` yang sama dengan editor.
- Pratinjau di bawah tetap menampilkan kepala + badan persis seperti tercetak.

### 4.2 Sel milik kolom (aturan penempatan judul)

> **Sel milik kolom X = sel teratas di kolom X yang lebarnya tepat satu kolom** (tidak tersembunyi gabungan;
> boleh tinggi beberapa baris).

| Keadaan kepala | Judul A | Judul B | Judul C |
|---|---|---|---|
| 2 baris, belum digabung | A1 | B1 | C1 |
| A1:B1 digabung ("Uraian") | **A2** | **B2** | C1 |
| + C1:C2 digabung | A2 | B2 | **C1** (setinggi 2 baris) |

Baris pertama adalah aturan pemakai ("belum digabung → baris paling atas"). Baris kedua dan ketiga adalah bagian "kalau digabung, sesuaikan". Hasil baris ketiga = gambar acuan.

Kolom yang seluruh selnya tertutup gabungan mendatar (mis. 1 baris kepala, A1:B1 digabung) tidak punya sel milik.
Isian judulnya di daftar dimatikan dengan keterangan *"digabung dengan B — ubah di kisi"*.

### 4.3 Gabung di kisi

- Judul kolom yang tertelan gabungan **turun ke sel milik barunya** kalau sel itu kosong.
  Contoh: A1 "target fisik" + B1 "realisasi fisik" digabung → keduanya turun ke A2/B2, dan A1:B1 kosong siap diketik "Uraian".
- Tidak ada tempat untuk turun (sudah baris terbawah, atau sel di bawahnya sudah berisi) →
  dialog tiga jalan (`pilihDialog`): **Tambah 1 baris kepala & gabung** · **Gabung saja** (hanya isi kiri-atas yang tersisa, sama seperti Excel) · Batal.
- Teks yang bukan judul kolom (mis. judul kelompok) mengikuti Excel: yang tersisa hanya kiri-atas.
  Kalau ada teks lain yang terbuang, ditanya dulu.

### 4.4 Pisah di kisi

Judul **tidak berpindah**. Di modal, penunjuk "judul kolom X ada di sel mana" bersifat lengket: ia hanya
dihitung ulang kalau selnya tertutup gabungan, melebar, atau barisnya dibuang. Kalau dihitung ulang
tiap saat, memisah A1:B1 membuat judul A melompat ke A1 yang berisi "Uraian".
Saat modal dibuka, penunjuknya diturunkan dari sel milik yang teksnya = nama kolom (E2 menjaga keduanya tetap sama).

### 4.5 Rapikan ↓

Satu tombol: tiap judul kolom digabung ke bawah, melewati sel kosong sampai baris kepala terakhir.
Contohnya C1 "Realisasi" + C2 kosong → C1:C2. Sel yang berisi teks tidak pernah tertelan.
Ini yang membuat kepala 2–3 baris rapi dengan satu klik, tanpa menggabung kolom satu per satu.

### 4.6 Kolom ditambah, dipindah, dihapus di daftar

- Sel kepala ikut kolomnya (sudah begitu lewat `asal`, `kepalaBaru`).
- Gabungan yang terpotong karena perpindahan **terlihat langsung di kisi**. Petunjuk teks "periksa lagi sesudahnya" yang ada sekarang tidak lagi diperlukan.
- Rumus kolom (`=C-D`) ikut huruf barunya (T4). Hapus kolom yang dirujuk menjadi `#REF!`, dan tombol Masukkan ditahan.
- Kolom baru: judulnya ditaruh di sel miliknya (§4.2).

### 4.7 Yang tetap

- `judulIkutSetelan` tetap jalan: judul yang masih sama dengan label lama sumber ikut berganti, dan kini menulis ke sel milik kolom.
- Tabel kosong yang dihubungkan: kepala bawaan 1 baris berisi judul kolom sumber.
- Templat boleh membawa kepala bertingkat (Tahap B, mis. "Capaian Kinerja": Target | Realisasi | Capaian dengan sub-kolom).

## 5. Bagian B — Editor tabel ala Excel

### 5.1 Memilih

- **Klik-seret** memblok. Shift+klik dan **Shift+panah** memperluas blok.
- **Bilah huruf kolom (A B C)** dan **nomor baris** bisa diklik untuk memilih seluruh kolom/baris; diseret untuk beberapa sekaligus. Sudut kiri-atas memilih semua; Ctrl+A juga.
- Blok yang menyentuh sebagian sel gabungan **diluaskan** sampai menutup gabungannya (cara Excel). Tanpa itu, Gabung/Hapus bisa memotong gabungan di tengah.
- Bilah huruf kolom **menggantikan baris nama kolom** (E1/E2). Baris itu dulu berisi isian, pilihan perataan, dan ×.

### 5.2 Bergerak & mengetik

| Tombol | Hasil |
|---|---|
| Panah | Pindah sel (melompati sel tersembunyi gabungan) |
| Tab / Shift+Tab | Ke kanan / ke kiri |
| Enter / Shift+Enter | Ke bawah / ke atas (sesudah menyunting: simpan lalu turun) |
| Langsung mengetik | Menimpa isi sel terpilih |
| F2 / dobel-klik | Menyunting tanpa menimpa |
| Esc | **Membatalkan** suntingan (T7) |
| Home / End, Ctrl+Home / Ctrl+End | Awal/akhir baris, awal/akhir tabel |
| Ctrl+panah | Lompat ke tepi data |

### 5.3 Menghapus

- **Delete / Backspace** mengosongkan isi seluruh blok. Formatnya tetap, sama seperti Excel.
- **Hapus format** (bilah alat & menu klik-kanan) mengembalikan sel ke polos.
- Blok berisi sel gabungan: isinya dikosongkan, gabungannya tetap.

### 5.4 Baris & kolom

- **Sisip** baris di atas/bawah, kolom di kiri/kanan. Jumlahnya **sebanyak yang dipilih** (blok 3 baris → sisip 3).
- **Hapus** baris/kolom yang dipilih sekaligus. Tersedia lewat tombol "Sisip ▾" dan "Hapus ▾" di bilah alat, menu klik-kanan,
  serta Ctrl+− dan Ctrl+Shift+= (pintasan Excel).
- × per baris dan × per kolom dihapus. Penggantinya pilih lalu Hapus.
- Gabungan **menyesuaikan**:
  - sisip di dalam gabungan → gabungan memanjang;
  - hapus sebagian baris/kolom gabungan → gabungan memendek;
  - baris asal gabungan dihapus → teksnya pindah ke asal yang baru. Ini lebih ramah dari Excel, yang membuangnya.
- Sisip/hapus di wilayah kepala mengubah jumlah baris kepala (maks 3).
- Batas tetap 12 kolom (`BATAS_KOLOM`) dan 500 baris.
- Rumus ikut bergeser (E6).

### 5.5 Lebar kolom

- Pegangan di **setiap garis** antar-huruf kolom. Saat diseret, muncul keterangan lebar dalam **cm** (ukuran kertas, bukan px).
- **Dobel-klik garis** = paskan ke isi terpanjang (cara Excel).
- **Garis batas kertas** putus-putus di editor pada 15,5 cm. Bila tabel melewatinya, muncul tombol **"Paskan ke lebar kertas"** yang menyusutkan semua kolom sebanding.
- **Word**: tabel yang lebih lebar dari bidang tulis disusutkan sebanding (T3). Usulan: otomatis di `docgen.ts`, supaya dokumen lama yang sudah terlanjur lebar ikut beres.

### 5.6 Salin, potong, tempel

- Ctrl+C selalu menyalin blok, termasuk satu sel (sekarang hanya blok > 1 sel).
- **Ctrl+X**: salin lalu langsung kosongkan blok (Excel menunggu sampai ditempel; ini lebih sederhana, dan Ctrl+Z tetap mengembalikannya).
- **Ctrl+Shift+V = tempel nilai saja**, tanpa format.
- Tempelan lebih lebar dari tabel → ditawari tambah kolom sampai batas 12, sisanya **disebut** (T6).
- Tahap C: tempel dari Excel **lengkap dengan gabungan & tebal** (membaca `text/html` clipboard).
- **Tempelan lebih kecil dari blok terpilih diulang penuh blok itu** (`ulangIsi`, cara Excel, 2026-12-14): satu "T" yang ditempel ke dua kolom terpilih mengisi **keduanya**. Hanya bila ukuran blok kelipatan tempelan dan tempelannya muat; lima kolom dari Excel ke lima kolom tetap lima kolom, tidak dipotong atau digandakan. Tempelan bergabungan tidak diulang, dan sel tunggal berisi kalimat tidak diulang jadi dinding teks. **Salinan dari PDF kehilangan tab**, jadi sederet angka tiba sebagai satu sel berjarak spasi ("75,24 75,46 75,68"); `pecahAngkaSpasi` memecahnya jadi satu baris bila yang dipilih lebih dari satu kolom — hasilnya satu angka per kolom, bukan satu angka per baris. Label di depan angkanya ikut jadi sel pertama ("UHH 75,24 75,46" → `UHH` | `75,24` | `75,46`); syaratnya minimal dua angka yang berderet di akhir dan kata di depannya tanpa angka, jadi "Sasaran 2026" tetap satu sel.

### 5.7 Isi-seret (fill handle)

Kotak kecil di sudut kanan-bawah blok, seret ke bawah/kanan:

- Angka berpola (1, 2 → 3, 4 …), bulan (Jan, Feb …), triwulan (TW I … TW IV), dan teks berakhiran angka ("Sasaran 1" → "Sasaran 2").
- Selain itu disalin apa adanya.
- Rumus disalin dengan **rujukan relatif** (`=B2*C2` → `=B3*C3`). Rujukan `$B$2` tidak ikut bergeser, sehingga evaluator perlu mengenali `$`.

### 5.8 Format tambahan

- Pintasan Ctrl+B (tebal), Ctrl+I (**miring**, baru), dan Ctrl+U (**garis bawah**, baru).
- **Warna huruf** (palet kecil seperti Latar).
- **Kuas format**: salin format blok, lalu tempel ke blok berikutnya.
- Teks panjang di editor tampil **terbungkus seperti di Word**. Sekarang teks itu satu baris yang terpotong, sementara Word membungkusnya.
- **Alt+Enter** = baris baru di dalam sel → `<w:br/>` di Word.

### 5.9 Rumus & angka

- T1: rumus membaca angka gaya Indonesia lewat `angkaTeksId`.
- T2: hasil rumus tanpa format ditulis gaya Indonesia ("1.250.000,5").
- **Σ AutoSum**: menjumlahkan deret angka bersambung di atas sel terpilih (atau di kirinya).
- **Bilah status** di bawah tabel untuk blok terpilih: *Jumlah · Rata-rata · Banyak* (memakai `angkaSel`). Gunanya mencocokkan angka tanpa menulis rumus.

### 5.10 Menu klik-kanan

Semua aksi di satu tempat: Potong · Salin · Tempel · Tempel nilai · Sisip baris atas/bawah ·
Sisip kolom kiri/kanan · Hapus baris · Hapus kolom · Kosongkan · Gabung · Pisah · Hapus format.
Aksi yang tidak berlaku (tertaut, batas 12 kolom) tampil mati beserta alasannya, bukan disembunyikan.

### 5.11 Lain-lain

- Kepala tabel & bilah huruf **tetap terlihat** saat tabel panjang digulir.
- Semua aksi baru masuk riwayat urungkan (`pushHist`), satu aksi = satu langkah.

## 6. Tabel tertaut — perilaku tiap fitur

| Fitur | Kepala | Badan |
|---|---|---|
| Pilih, seret, salin, bilah status | ✓ | ✓ |
| Ketik, Delete, tempel, isi-seret | ✓ | Hanya kolom **isian tangan**. Rumus ditolak di sana (sudah begitu) |
| Format, gabung, hapus format | ✓ | ✗ — tertimpa tiap Perbarui (K6) |
| Sisip/hapus baris | ✓ (jumlah kepala berubah) | ✗ — mengikuti sumber |
| Sisip/hapus/pindah kolom | ✗ di editor → lewat **Atur Bentuk** | ✗ |
| Lebar kolom, paskan | ✓ | ✓ (tata letak saja, resep tidak berubah) |

Aksi yang ditolak di badan muncul sebagai toast satu kalimat yang menyebut jalan keluarnya: Atur Bentuk atau Lepas Tautan.

## 7. Berkas yang disentuh

| Berkas | Isi |
|---|---|
| `lib/lkjip/tabel.ts` | Fungsi murni baru: `selMilikKolom`, `luaskanPilihan`, `sisipBaris/hapusBaris/sisipKolom/hapusKolom` (gabungan menyesuaikan), `geserRujukan` (sel & kolom), `kosongkanBlok`, `rapikanKepala`, `isiSeret`; T1/T2; `$` di evaluator |
| `lib/lkjip/tautan.ts` | `kepalaBaru`/rumus kolom memakai `geserRujukan` (T4) |
| `app/(dashboard)/lkjip/[id]/` | `TabelEditor` dipisah dari `editor-client.tsx` (berkasnya sudah 1.811 baris) · hook `usePilihanSel` dipakai editor & kisi modal · `KisiKepala.tsx` di `TautanModal` |
| `lib/lkjip/docgen.ts` | Sel galat → "—", susut ke lebar kertas, Tahap B: miring/garis bawah/warna huruf + `<w:br/>` |
| `lib/lkjip/schemas.ts` | `CellSchema`: `i`, `u`, `fc` (Tahap B) |
| `lib/lkjip/kesegaran.ts` / Finalisasi | Menyebut sel galat (E7) |

## 8. Tahapan

| Tahap | Isi | Kenapa urutannya begini |
|---|---|---|
| **A** (yang diminta) | §4 kisi kepala di modal · E1–E3 · §5.1–5.5 · E6/E7 · T1–T7 · **W1–W2** (§12.1) | Inti permintaan + cacat yang bisa membuat angka di dokumen resmi salah atau tercetak berantakan |
| **W** (ala Word) | §12.2–12.4 | Yang dibaca atasan adalah Word-nya. Usulan: dikerjakan **sebelum B** |
| **B** (ala Excel tambahan) | §5.6–5.11, templat berkepala bertingkat | Mempercepat kerja, tidak mengubah benar/salahnya dokumen |
| **C** (nanti) | Tempel dari Excel lengkap dgn gabungan · Urutkan blok · Cari & ganti di tabel · **§12.5** nomor per BAB + rujukan silang | Paling mahal dan paling jarang dipakai; §12.5 menyentuh seluruh dokumen, bukan satu tabel |

## 9. Sengaja tidak dibuat

- **Tinggi baris manual**: Word menentukan tinggi baris dari isinya.
- **Bekukan kolom, filter, format bersyarat, banyak lembar, komentar sel**: tabel ini bagian dokumen Word, bukan lembar kerja.
- **Fungsi lanjut** (VLOOKUP, dsb.): angka antartabel/modul sudah lewat tabel tertaut.
- **Lebih dari 3 baris kepala**: belum pernah dibutuhkan, dan 3 sudah menampung kepala bertingkat dua lapis plus judul.
- **Fitur Word yang tidak dibawa** (§12.6): lacak perubahan & komentar, tabel bersarang, garis diagonal, garis ganda/putus-putus, teks mengalir di sekitar tabel, pisah/gabung tabel.

## 10. Uji

- `scripts/test-lkjip-tabel-excel.mts` (baru), fungsi murni dengan data yang sengaja sulit:
  - gabungan terpotong sisip/hapus di tepi dan di tengah;
  - rumus `A1:A10` saat baris 5 dihapus → `A1:A9`, rujukan ke yang dihapus → `#REF!`;
  - sel milik kolom untuk tiga keadaan di §4.2;
  - gabung yang menurunkan judul;
  - Rapikan tidak menelan sel berisi;
  - isi-seret deret + rumus relatif/absolut;
  - T1 ("1.250.000" + "7,5");
  - susut lebar di Word (dxa total ≤ 8.788);
  - bolak-balik `CellSchema` untuk field baru.
- Uji mutasi untuk tiap aturan di atas. Suite tertaut (152) & angka (62) harus tetap hijau.
- Di peramban (tahun kotak pasir):
  - susun gambar acuan **dari modal saja** → Masukkan → editor sama → unduh Word dan buka → sama;
  - seret-blok, Delete, hapus 3 baris sekaligus, seret lebar di tiap garis, tabel 8 kolom dipaskan;
  - tabel tertaut menolak sunting badan;
  - tema terang/gelap, 375 px.

## 11. Keputusan yang sudah diambil (bisa dibatalkan pemilik sebelum eksekusi)

1. Pilihan "Header: kolom" dihapus. Tabel lama tetap tercetak sama (E1).
2. Jumlah baris kepala menyisip/membuang baris, tidak meminjam baris data (E3).
3. Sel galat dicetak "—" di Word (E7).
4. Tabel yang lebih lebar dari kertas disusutkan otomatis di Word (§5.5).
5. Ctrl+X langsung mengosongkan, tidak menunggu ditempel (§5.6).
6. Baris asal gabungan yang dihapus: teksnya dipindah, bukan dibuang (§5.4).
7. Baris tabel tidak boleh terpotong antarhalaman, dan ini berlaku untuk **semua** tabel termasuk yang lama. Word yang diunduh ulang bisa bergeser sedikit (W2).
8. Gaya tabel dihitung saat tabel digambar, tidak ditulis ke sel. Karena itu tabel tertaut ikut bisa diberi gaya walau badannya terkunci (§12.3).

## 12. Ala Word (susulan 2026-10-18)

Dibaca dari `lib/lkjip/docgen.ts`. Yang **sudah ada** di Word dan tidak dibangun ulang:

- kepala tabel diulang di tiap halaman (`<w:tblHeader/>`, baris 260/264);
- Daftar Tabel otomatis (judul ber-`SEQ` + `TOC \c "Tabel"`);
- Word menyegarkan nomor saat dibuka (`updateFields`, baris 507);
- huruf tabel mengikuti dokumen, dan warna kepala diambil dari Pengaturan Dokumen.

### 12.1 Dua cacat cetak (masuk Tahap A)

Dibuktikan dari kode saja, **belum dicoba di Word**:

- **W1. Judul tabel bisa tertinggal sendirian di dasar halaman.**
  - Penyebab: gaya `Caption` (baris 407–408) tidak memakai `keepNext`, padahal gaya Heading memakainya (baris 392). Akibatnya "Tabel 7 Capaian …" bisa jatuh di halaman 12 sementara tabelnya mulai di halaman 13.
  - Perbaikan: tambahkan `keepNext` ke gaya `Caption`, satu baris. Gambar dan Grafik ikut beres.
- **W2. Satu baris tabel bisa terbelah dua halaman.**
  - Penyebab: `cantSplit` hanya dipasang di baris kepala (baris 260). Baris badan berteks panjang bisa terbagi: separuh di halaman ini, separuh di halaman berikutnya.
  - Perbaikan: `cantSplit` dipasang di semua baris. Keputusan #7.

### 12.2 Tata letak di kertas

- **Halaman melintang per tabel.**
  - Aturan: centang "Cetak melintang" di tabel itu. Word membuatkan tabel itu section melintang sendiri, lalu halaman sesudahnya kembali tegak.
  - Lebar bidang tulis: 16.839 − 1.701 − 1.418 = **13.720 dxa (± 24,2 cm)**, dibanding 15,5 cm di halaman tegak.
  - Penawar T3 yang sesungguhnya: menyusutkan 8 kolom ke 15,5 cm menghasilkan kolom ± 1,9 cm. Di halaman melintang lebarnya ± 3 cm.
  - Di editor, garis batas kertas ikut pindah ke 24,2 cm, dan "Paskan ke lebar kertas" memakai lebar itu.
  - Bagian paling mudah salah adalah **nomor halaman**. Sekarang `start=1` menempel di `sectPr` penutup isi. Begitu ada section di tengah, `start=1` wajib pindah ke section isi yang **pertama**, dan section berikutnya tanpa `start`. Kalau tidak, nomor halaman mulai lagi dari 1 sesudah tabel melintang.
- **Posisi tabel**: tengah (sekarang selalu begitu, `<w:jc w:val="center"/>`), kiri, atau selebar kertas.
- **Ratakan lebar kolom terpilih** (*Distribute Columns* di Word): kolom yang dipilih dibuat sama lebar dengan jumlah lebar yang tetap.
- **Jaga tabel kecil tetap utuh**: centang per tabel. Caranya cara Word sendiri, yaitu `keepNext` di semua baris kecuali baris terakhir. Bawaannya mati.

### 12.3 Gaya & isi

- **Gaya tabel siap pakai.** Field payload `gaya`, beberapa centang yang bisa digabung:
  - baris berselang (latar muda selang-seling);
  - baris terakhir = JUMLAH (tebal + garis atas tebal);
  - garis mendatar saja (tanpa garis tegak, gaya laporan modern).

  Dihitung saat menggambar oleh **satu** fungsi murni `gayaSel(r, c)` yang dipakai editor dan `docgen.ts`. Format sel sendiri menang atas gaya. Karena tidak ditulis ke sel, gaya **tidak tertimpa Perbarui**. Ini satu-satunya jalan merapikan tabel tertaut, yang badannya terkunci untuk format (§6).
- **Baris "Sumber:" di bawah tabel.**
  - Contoh: "Sumber: Bagian Keuangan, 2026" ditulis kecil miring rata kiri di bawah tabel, lazim di LKJIP.
  - Isinya diketik pemakai. Keterangan tautan tetap tidak dicetak otomatis, sesuai keputusan pemilik di konsep tertaut.
  - Supaya tidak lepas dari tabel, baris terakhir tabel diberi `keepNext`.
- **Teks tegak di sel**, untuk kepala kolom sempit seperti "TW I" atau "Satuan". Field sel `rot` → `<w:textDirection w:val="btLr"/>`; di editor memakai `writing-mode`. Tinggi baris otomatis di Word **perlu dibuktikan**.
- **Kolom No. otomatis.**
  - Satu kolom ditandai `kolomNomor`. Nomornya diurut ulang sendiri saat baris disisip, dihapus, atau diurutkan.
  - Yang dilewati: baris kepala, dan baris yang sel No.-nya bagian gabungan mendatar (baris judul kelompok).
  - `kolomNomor` ikut bergeser saat kolom disisip atau dihapus, sama seperti `align`/`colWidths`.
  - Tabel tertaut sudah punya Nomor urut sendiri, jadi tidak berlaku di sana.

### 12.4 Cara kerja ala Word di editor

- **Tab di sel terakhir menambah baris baru** (cara Word). Tidak berlaku di badan tabel tertaut.
- **Nomor tabel tampil di editor** ("Tabel 7 · Capaian …"). Sekarang editor tidak menyebut nomor sama sekali; pemilih tabel di blok grafik cuma menulis `Tabel ${i + 1}` sebagai cadangan judul.
  - Nomor dihitung satu fungsi bersama di `numbering.ts`. Fungsi yang sama mengisi angka cache field `SEQ`, yang sekarang selalu `'1'` (baris 207).
  - Gunanya: penampil yang tidak menyegarkan field tidak menulis "Tabel 1" di semua tabel. Contohnya pratinjau Drive/ponsel, tapi ini **belum dicoba**.
- **Salin ke Word/Excel lengkap dengan gabungan.** Ctrl+C mengisi papan klip dengan TSV (seperti sekarang) **dan** `text/html` `<table>` ber-`colspan`/`rowspan`/tebal/latar. Kebalikan dari tempel HTML di Tahap C, dan jauh lebih murah.

### 12.5 Tahap C — menyentuh seluruh dokumen

- **Nomor per BAB ("Tabel 3.1")**, opsi di Pengaturan Dokumen (`style_config`, wajib didaftarkan di skemanya).
  - Di Word: awalan BAB ditulis dari pohon, lalu `SEQ Tabel \s 1` yang mulai ulang di tiap Heading 1. Perilaku `\s` pada heading tanpa penomoran daftar Word **perlu dibuktikan**.
  - Gambar dan Grafik ikut, sebab fungsi judulnya satu.
- **Rujukan silang di narasi** ("lihat Tabel 3.1"). Node atom seperti `angkaTaut`: `<span data-rujuk="…">`, teksnya dihitung ulang dari nomor tabel.
  - Tabel yang dihapus → "Tabel ?", dan disebut oleh Periksa/Finalisasi.
  - Wajib ikut `sanitizeNarasiHtml`.
  - Wajib ikut pemetaan blok saat **Pulihkan versi**. Itu cacat yang pernah memutus grafik dari tabelnya (`petakanRujukanGrafik`), dan rujukan silang akan kena dengan cara yang persis sama.

### 12.6 Fitur Word yang tidak dibawa

- **Lacak perubahan & komentar**: riwayat versi dokumen sudah ada, dan komentar sel sudah dikecualikan di §9.
- **Tabel bersarang, garis diagonal, garis ganda/putus-putus, teks mengalir di sekitar tabel**: jarang di dokumen pemerintah, dan semuanya harus bisa digambar juga di editor.
- **Pisah/gabung tabel**: kepala sudah diulang di tiap halaman, jadi tabel panjang tidak perlu dipecah.

### 12.7 Berkas & uji tambahan

| Berkas | Isi |
|---|---|
| `lib/lkjip/docgen.ts` | W1/W2 · section melintang + nomor halaman bersambung · posisi · `gayaSel` · baris Sumber · `textDirection` · cache `SEQ` |
| `lib/lkjip/tabel.ts` | `gayaSel`, `nomorUlang` (kolom No.), `ratakanLebar` |
| `lib/lkjip/numbering.ts` | nomor Tabel/Gambar/Grafik, satu fungsi untuk editor & Word |
| `lib/lkjip/schemas.ts` | `TabelPayloadSchema`: `melintang`, `posisi`, `gaya`, `sumber`, `utuh`, `kolomNomor` · `CellSchema`: `rot` (Zod membuang kunci tak dikenal) |

Uji (`test-lkjip-tabel-excel.mts`), memeriksa XML Word yang dibangun sungguhan:

- `Caption` ber-`keepNext`; semua baris ber-`cantSplit`;
- dokumen dengan tabel melintang di tengah: `start=1` hanya di section isi pertama, dan `pgSz` tertukar + `orient="landscape"`;
- format sel menang atas `gayaSel`; gaya bertahan sesudah Perbarui;
- kolom No. melewati baris judul kelompok;
- nomor tabel editor = cache `SEQ` di Word.

Di peramban dan Word, dokumen dengan satu tabel melintang di tengah BAB III dibuka di Word. Yang diperiksa: nomor halaman bersambung, Daftar Tabel benar, dan judul tidak terpisah dari tabelnya.

## 13. Pelaksanaan Tahap A (2026-10-18)

Berkas:

- `lib/lkjip/tabel.ts`: T1/T2, `#REF!`, dan semua aturan ala Excel (fungsi murni).
- `TabelEditor.tsx`: dipisah dari `editor-client.tsx`.
- `usePilihanSel.ts`: satu hook pilihan untuk editor dan kisi modal.
- `KisiKepala.tsx`: kisi kepala di modal.
- `TautanModal.tsx`: kolom + kisi kepala + letak judul dalam satu state.
- `docgen.ts`: W1, W2, T3, E7.
- `kesegaran.ts`: `kumpulkanSelGalat` untuk Finalisasi.

Nol tabel, kolom, migrasi, maupun endpoint.

### Yang berubah dari konsep saat dikerjakan

- **W1 tidak lewat gaya `Caption`.** Judul gambar dan grafik ada di BAWAH gambarnya, jadi `keepNext` di gaya akan mengikat judul itu ke paragraf sesudahnya.
  - Judul **tabel** diberi `keepNext` sendiri.
  - Untuk gambar dan grafik, yang diikat paragraf **gambarnya**, ke judul di bawahnya.
- **Papan ketik ditangkap textarea tersembunyi** berisi TSV blok terpilih. Alasannya dua:
  - Ctrl+C bawaan peramban langsung menyalin tanpa izin clipboard. Server kantor diakses lewat http, dan `navigator.clipboard` tidak tersedia di sana.
  - Ctrl+V tiba di `onPaste`.
- **Mengetik juga dimulai dari event `input`**, bukan hanya `keydown`. Ditemukan saat diuji: teks yang masuk tanpa `keydown` diabaikan. Contohnya IME, papan ketik ponsel, dan alat bantu.
- **Ketikan di sel berformat angka disimpan sebagai angka mesin** (`nilaiKetikan`). Ini cacat sepupu T1: "1.250.000" di sel Rupiah dulu tampil "Rp 1".
- **Kolom rumus tabel tertaut** tidak lagi mem-parse teks tampil (`nilaiRumus`). Kalau tetap mem-parse, T2 akan membuat `Number("1.250.000,5")` = NaN, dan semua kolom rumus tertaut berubah jadi "—".
- **Tukar kolom di modal** (`tukarKolomSel`) hanya memisah gabungan yang menyentuh SATU dari dua kolom yang ditukar; gabungan yang menutup keduanya tetap utuh. Tanpa itu gabungannya ikut tertukar setengah.

### Uji

- `npx tsx scripts/test-lkjip-tabel-excel.mts`: **90 pemeriksaan**, **34 uji mutasi tertangkap**.
  - Satu mutasi sempat LOLOS. Pemeriksaan G17 menerima galat apa pun, padahal `#REF!` tanpa pagar khususnya tetap ditolak sebagai "tanda # tidak dikenal". Kini G17 memeriksa kalimat "sudah dihapus".
- Suite tertaut (156), angka (62), dan bab-wajib (57) tetap hijau.
  - Pemeriksaan K1–K9/L12 dan E14 dipindah ke `TabelEditor.tsx` dan bentuk modal baru, dengan maksud yang sama.
- Peramban, dokumen kotak pasir 2099 (dibersihkan sesudahnya):
  - mengetik/Tab/Enter, sisip baris di bawah, rumus `=SUM` "1.250.000" + "7,5" = **1.250.007,5**;
  - Ctrl+− menghapus baris, dan rumusnya ikut jadi `=SUM(B2:B2)`;
  - Esc, seret-blok + Delete, Ctrl+Z;
  - seret lebar memunculkan peringatan 18,7 cm, "Paskan ke lebar kertas", dobel-klik paskan isi;
  - "Kepala: 2 baris" menyisip di atas badan.
  - Di modal, kisi kepala menyusun gambar acuan: gabung menurunkan judul, Rapikan ↓, Pisah lengket. Lalu Masukkan → editor → Word.
  - Word dibangkitkan dari isi tersimpan dan XML-nya dibaca: `keepNext`, `tblHeader` 2 baris, `cantSplit`, `gridSpan`/`vMerge`.
  - Tema terang dicek.

### Dibuka di Microsoft Word sungguhan (2026-10-18, susulan)

Dokumen kotak pasir dibangkitkan, dibuka lewat Word 16 (COM), diekspor ke PDF, dan halamannya dirender ke gambar.

- Tabel didorong turun satu paragraf demi satu paragraf di 45 posisi:

  | Keadaan | Judul terpisah | Baris terbelah | Kepala tertinggal sendirian |
  |---|---|---|---|
  | Dengan perbaikan | 0 | 0 | 0 |
  | Tanpa ikatan kepala (W2 tetap) | 0 | 0 | 13 |
  | Tanpa W1/W2 | 4 | 309 | 4 |

- **Temuan: kepala tabel tertinggal sendirian di dasar halaman.** Ini akibat samping W2: baris data yang tak muat pindah utuh ke halaman berikut, kepalanya tertinggal. Perbaikannya: paragraf kepala diberi `keepNext`.
- **Temuan lama: teks sel menempel ke garis kiri.** `styles.xml` tak punya gaya "Normal Table". Kini `tblCellMar` 108 dxa (bawaan Word).
  - Akibatnya: pada tabel yang disusutkan ke lebar kertas, kolomnya jadi sempit (8 kolom ≈ 1,9 cm), dan angka panjang terpotong ke baris kedua. Jalan keluarnya halaman melintang (Tahap W).
- Tabel 8 kolom bawaan muat di bidang tulis (439,2 ≤ 439,4 pt). Sel galat tercetak "—".
- Tarik data E-Anggaran 2026 sungguhan (hanya dibaca) dengan kepala bertingkat yang disusun di kisi modal berhasil sampai ke editor.
- **375 px:** halaman tidak melebar. Tapi editor LKJIP memang tidak punya tata letak ponsel (`.lk-ed-grid` = `320px 1fr` tanpa media query), jadi panel isinya tinggal 55 px. Ini sudah begitu sebelum Tahap A.

## 14. Pelaksanaan Tahap W (2026-10-19)

Semua butir §12.2–12.4 dikerjakan. Nol tabel, kolom, migrasi, dan endpoint: pengaturannya kunci payload blok TABEL dan didaftarkan di `TabelPayloadSchema` (Zod membuang kunci yang tak dikenal).

| Fitur | Bentuk |
|---|---|
| Kertas melintang per tabel | `melintang` → `kelompokSection` + `sectBreakRapat` di `docgen.ts`. `start=1` hanya di section isi pertama. Footer melintang sendiri (`footer2.xml`, rId5, tab kanan 13.720). Judul bagian yang langsung diikuti tabel melintang ikut melintang. Kalau isi dibuka tabel melintang, daftar tetap tegak. |
| Posisi tabel | `posisi` tengah/kiri/penuh. Penuh → `lebarKolomWord(…, rentang)` tepat selebar bidang tulis. Kiri → judul ikut rata kiri. |
| Ratakan lebar kolom | `ratakanLebar` (jumlah lebar tetap) |
| Jaga tetap utuh | `utuh` → `keepNext` di semua baris kecuali yang terakhir |
| Gaya tabel | `gaya { selang, jumlah, mendatar }` → `gayaSel` + `selBergaya`. Format sel menang, gaya tidak ditulis ke sel, jadi bertahan sesudah Perbarui. |
| Baris Sumber | `sumber` → `teksSumber` ("Sumber:" tidak digandakan); baris terakhir tabel diikat ke situ |
| Teks tegak | sel `rot` → `textDirection btLr` + tinggi baris minimum (`tinggiBarisTegak`) |
| Kolom No. otomatis | `kolomNomor` → `nomorUlang`, diturunkan saat digambar. Ikut sisip/hapus kolom lewat `BentukTabel`. Tidak berlaku di tabel tertaut. |
| Tab di sel terakhir | `sisipBarisBaru` (satu aturan dengan "+ Baris") |
| Nomor tabel di editor | `nomorObjek` di `numbering.ts` — fungsi yang sama mengisi cache field `SEQ` |
| Salin ke Word/Excel | `blokKeHtml`; `onCopy` menulis `text/plain` + `text/html` |

### Yang berubah dari konsep saat dikerjakan

- **Baris JUMLAH tidak diberi nomor.** Konsep hanya menyebut judul kelompok. Tanpa ini baris "JUMLAH" bernomor.
- **Baris baru masuk di ATAS baris JUMLAH** (Tab dan "+ Baris") bila gaya jumlah dipakai.
  - Ditemukan di layar: baris kosong yang baru jadi baris "jumlah", dan JUMLAH ikut bernomor.
  - Rentang di baris JUMLAH yang berakhir tepat di baris data terakhir ikut dipanjangkan (`=SUM(C3:C7)` → `C3:C8`), seperti tabel Excel. Tanpa itu totalnya diam-diam kurang. Rumus lain tetap memakai aturan geser biasa.
- **Teks tegak butuh tinggi baris.** Terbukti di Word: baris bertinggi otomatis tidak meninggi, "TW I" pecah jadi "TW" / "I".
  - Tinggi minimum = perkiraan lebar teks Arial (`perkiraLebarTeks`) + 6 pt → `trHeight atLeast`.
  - Sel tegak yang menutup beberapa baris membagi kebutuhannya ke baris-baris itu.
- **Judul tabel rata kiri ikut rata kiri.**
- **Kursor sesudah Tab** pindah ke kolom pertama yang bisa diketik, bukan kolom No. otomatis yang menolak ketikan.
- **Urutan anak `tcPr`/`pPr` dirapikan** ke urutan skema OOXML (`vAlign` sesudah `tcBorders`/`shd`; `spacing` sebelum `jc`). Word selama ini tetap membukanya, tapi `textDirection` baru butuh tempat yang benar.
- `rakitDocx` dipisah dari `generateLkjipDocx`, supaya dokumen utuh bisa dibangkitkan di uji tanpa DB/Drive.
- Editor kini menggambar garis sel (`bd`: 0 = tanpa garis, tebal = 2 px). Dulu format garis tidak terlihat di editor sama sekali.

### Uji

- `npx tsx scripts/test-lkjip-tabel-word.mts` (72) memeriksa XML dari `rakitDocx` sungguhan. **63 uji mutasi tertangkap**. Tiga sempat lolos, semuanya karena data uji:
  - baris jumlah kebetulan bernomor genap;
  - sel tertutup gabungan tanpa teks;
  - tidak ada rentang yang berakhir di baris lain.
- Suite lama tetap hijau: tabel-excel 92, tertaut 156, angka 62, bab-wajib 57. K3 jadi 15 tombol format; K10 sekarang memeriksa garis kertas yang ikut orientasi.
- tsc, ESLint `--max-warnings 0`, Gate E, dan Gate J lolos.

### Dibuka di Microsoft Word sungguhan

Dokumen uji 15 halaman: tabel tegak bergaya, dua tabel melintang di BAB III (satu 40 baris), tabel garis mendatar selebar kertas, dan tabel rata kiri.

- Nomor halaman isi 1–2 tegak, 3–7 melintang, 8 tegak, 9 melintang, 10 tegak: bersambung. Romawi i–iv tetap.
- Daftar Tabel menyebut halaman yang benar: Tabel 1 → 2, Tabel 2 → 3, Tabel 3 → 9, Tabel 4/5 → 10.
- BAB III dan 3.1 ikut halaman melintang. Kepala tabel 40 baris diulang tiap halaman. Sumber menempel di baris terakhir. Nomor halaman melintang ada di tepi kanan 24,2 cm.
- Ekspor PDF sempat macet. Sebabnya otomasi COM yang dijalankan langsung di host PowerShell alat (instance pertama yang tertinggal), bukan dokumennya. Lima varian (dengan/tanpa teks tegak, melintang, utuh, Sumber, penyegaran field) lancar semua di proses Word tersendiri.

### Peramban (dokumen kotak pasir 2099, dihapus sesudahnya)

- Kepala blok bertulisan "Tabel 2"; teks tegak tampil tegak; kolom No. 1–5 dan JUMLAH tanpa nomor; berselang; garis atas JUMLAH tebal.
- Melintang menghapus peringatan lebar. Tab di baris data terakhir menyisip di atas JUMLAH.
- Simpan lalu muat ulang: semua pengaturan dan `rot` bertahan lewat skema server.
- Rute Word menjawab 200 (docx). Salin menghasilkan HTML ber-`rowspan`/`colspan`/latar + TSV.
- Tema terang terbaca; tema akun uji dikembalikan ke gelap.

### Belum dicoba / sengaja tidak

- ~~Salinan HTML belum ditempel ke Word/Excel sungguhan~~ · ~~375 px~~ · ~~spasi sel 1,5~~ — dicoba hari yang sama (§14.2).
- ~~Pratinjau Drive/ponsel (alasan cache `SEQ`) belum dicoba~~ — dicoba lewat Word tanpa pembaruan field (§14.3).
- ~~Penilai rumus belum mengenal rujukan absolut~~ — **dibereskan hari yang sama** (lihat §14.1).
- ~~Spasi baris di sel tabel ikut spasi dokumen (1,5)~~ — kini spasi tunggal (§14.2).

### 14.1 Rujukan absolut di rumus sel (susulan 2026-10-19)

Ditemukan saat menguji Tahap W: `=$B$3` dan `=SUM(B2:B4)+$B$3` jadi `#ERR`.

- **Sebabnya:** tokenizer `evalFormula` mengenal rujukan hanya sebagai huruf+angka, dan karakter lain dilewatinya diam-diam. `$B$3` terpecah jadi `B` dan `3`, lalu `B` tanpa nomor baris membuat rumusnya galat. Padahal penggeser rumus (`geserRujukanRumus`) sejak Tahap A sudah mempertahankan `$`.
- **Perbaikan:** `$B$3`, `B$3`, `$B3`, dan rentang `$B$2:$B$4` dikenali lalu `$`-nya dibuang saat menilai, jadi nilainya sama dengan `B3`.
  - `$` hanya bermakna saat rumus disalin-geser, dan itu belum ada (isi-seret = Tahap B).
  - Sisip/hapus baris tetap menggeser rujukan ber-`$`, sama dengan Excel.
- **`$` yang bukan bagian rujukan utuh kini galat**: `=$$B2` dulu terbaca 20, `=$5` dulu terbaca 5. Pembatasannya khusus `$`; karakter asing lain tetap seperti dulu, karena itu perubahan perilaku di luar tugas ini.
- **Rumus KOLOM tabel tertaut sengaja tetap menolak `$`**: rumus kolom berlaku per baris, dan hurufnya diganti otomatis saat kolom dipindah di modal (`petakanRumusKolom`), jadi `$` tidak punya arti di sana. Menerimanya berarti `petakanRumusKolom` ikut harus diubah. Yang diubah hanya kalimatnya: dari `Tanda "$" tidak dikenal` menjadi "tulis huruf kolomnya saja (mis. C-D, bukan $C-$D)".
- **Uji:** `test-lkjip-tabel-excel.mts` C9–C13 (suite jadi 97); **6 uji mutasi tertangkap**.

### 14.2 Tiga hal yang dicoba sesudahnya (2026-10-19)

**1. Spasi baris di sel tabel → spasi tunggal.** Sel dulu mewarisi spasi dokumen (bawaan 1,5).
- Kini semua paragraf sel memakai `SPASI_SEL` (`w:line="240"`), termasuk jalur kepala lama tanpa baris kepala.
- Di Word sungguhan, tabel 40 baris melintang turun dari 5 halaman (8–12) ke 3 halaman (8–10). Satu baris badan tegak 13,2 pt. Teks tegak tetap utuh.
- Ini mengubah tampilan **semua** tabel lama di unduhan Word berikutnya: lebih rapat, tanpa perubahan isi.

**2. Salin → tempel ke Word & Excel sungguhan.** Diuji lewat tombol Salin aplikasi (papan klip sistem berisi `HTML Format` + teks), lalu ditempel lewat COM.
- **Word:** gabungan, tebal, latar berselang/kuning, perataan, dan nomor otomatis ikut utuh.
- **Excel:** gabungan `A1:A2`/`C1:F1`, tebal, latar, dan perataan ikut; angka masuk sebagai angka.
- **Temuan 1 — angka gaya Indonesia jadi TEKS di Excel bersetelan Inggris.**
  - Dengan pemisah Inggris, "1.250.000" dan "79,01" masuk sebagai teks, sehingga SUM diam-diam tak menghitungnya. Di Excel komputer ini (pemisah Indonesia) keduanya sudah angka.
  - Perbaikan: sel angka membawa `x:num` (nilai mesin; persen = pecahan) + `mso-number-format`.
  - Diuji: `x:num` hanya dihormati bila namespace `xmlns:x` dinyatakan di `<html>`, bukan di `<table>`. Karena itu `blokKeHtml` membungkus dokumen `<html xmlns:x>` sendiri; Chrome membungkusnya lagi dan Excel tetap membacanya.
  - Hasil: di dua setelan bahasa, angka = angka dan `=SUM` = 3.750.000.
  - "Rp 2.000" dan "85,5%" yang diketik polos ikut dikenali.
- **Temuan 2 — kode "0101" jadi angka 101.** Ini dilakukan Excel sendiri, walau tanpa `x:num`. Sel yang bukan angka kini berformat Teks Excel (`mso-number-format:'\@'`); "0101" dan "5.1.02" tetap teks di dua setelan.
  - Kode berawalan nol dan deretan digit > 15 (NIP) sengaja tidak pernah dianggap angka.
- **Dicoba lalu dicabut — lebar kolom lewat `<col width>`.** Diukur: Word menyesuaikan lebar dengan isinya, dan Excel mempertahankan lebar kolom tujuan; keduanya mengabaikan `<col>`. Akibatnya kolom Rupiah panjang tampil "########" sampai batas kolomnya diklik dua kali. Itu perilaku Excel, bukan aplikasi.
- **Uji lewat Ctrl+C buatan alat peramban tidak memicu salin;** yang diuji tombol Salin (jalurnya `execCommand('copy')` → handler yang sama). Ctrl+C dari papan ketik sungguhan belum dicoba.

**3. Editor di 375 px.**
- Dulu kerangka 320 px menyisakan ± 55 px untuk isi. Kini (media query ≤ 760 px, di AKHIR CSS supaya menang atas aturan berkekhususan sama) kerangka naik ke atas (maks 34vh, bisa digulir) dan isi mendapat seluruh lebar layar. Halaman tidak melebar (`scrollWidth` 375).
- Ditemukan saat dilihat: judul dokumen di bilah atas terjepit sampai lebar 0 oleh tombol tema + lencana akun (266 px). Kini judul berbaris sendiri.
- Desktop tidak berubah (kisi `320px 1fr`).

Uji: `test-lkjip-tabel-word.mts` jadi 80 (F29 spasi, D4–D9 salin-ke-Excel, H12 ponsel); **14 uji mutasi tertangkap**. Satu sempat lolos karena data uji: sel tertutup gabungan berisi teks, jadi "bukan angka" lulus dengan sendirinya. Setelan pemisah Excel yang diubah untuk uji dikembalikan di blok `finally` (dicek: sistem=True, `,` `.`).

### 14.3 Temuan §14.2 dibereskan + uji yang tersisa (2026-10-19)

**Salinan ke Word/Excel kini membawa format yang dulu hilang** (`selSalinan` + `blokKeHtml`, aturannya sama dengan `buildTabelXml`):
- Kepala: tebal, rata & vertikal tengah, berlatar **warna kepala dokumen** (Pengaturan → `tableHeaderFill`, dioper editor → `TabelEditor`). Latar sel sendiri tetap menang.
- **Garis per sel**: tanpa ketentuan 0,5 pt, `0` = tanpa garis, `n` = n/8 pt (`w:sz`). Jadi garis atas tebal JUMLAH (1,5 pt), gaya garis mendatar, dan menu Garis ikut tersalin.
- Ukuran huruf sel ikut.
- **Teks tegak**: `mso-rotate:90` diputar Word DAN Excel. `layout-flow:vertical` (tulisan Word sendiri) justru membuat Excel **menumpuk huruf** ke bawah, jadi tidak dipakai.
  - Excel juga membungkus "TW I" jadi tiga potong di baris pendek. Ia mengabaikan tinggi `<tr>` (dicoba juga dgn `mso-height-source`), tapi meninggikan barisnya sendiri bila sel tegak `white-space:nowrap`.
  - Tinggi `<tr>` tetap dikirim karena Word menghormatinya.
- **Hasil rumus tanpa format** dulu kehilangan desimal di Excel ("57.755.803.079,01" → "…079"). Kini desimal format Excel = desimal yang tampil (`formatUmum`).
- **Lebar kolom**: empat cara dicoba di Excel (`<col width>`, gaya `mso-width-source`, `width` di `<table>`, lebar `<td>`) — semuanya diabaikan.
  - Penggantinya **petunjuk sekali per editor** sesudah Salin, hanya bila blok berisi angka lebih panjang dari "1.250.000" (`perluPetunjukLebar`). Teks tidak dihitung karena Excel membiarkannya meluber.

Semua dibuktikan dengan menempel ke Word & Excel sungguhan (gambar PDF hasil tempel dibandingkan), termasuk dari papan klip sistem yang diisi tombol Salin aplikasi.

**Tombol ikon bilah alat tabel bernama** (`aria-label`, 16 tombol) — sebelumnya hanya `data-tooltip`, yang tidak dibaca pembaca layar.

**FloatingDock di ponsel — temuan saat diukur, lebih parah dari dugaan.**
- Dock editor LKJIP selebar 514 px. Di layar 375 px, "Daftar" (x −57…−3) dan "Panduan" (378…432) jatuh **seluruhnya di luar layar** dan tak bisa ditekan.
- Diperbaiki sekali di komponen bersama (8 layar memakainya): isi dibungkus `.prima-dock-isi`.
- Di ≤ 560 px dock selebar layar dan isinya digeser mendatar. Tombol tidak menyusut, dan tepinya memudar lewat `mask` di pembungkus isi saja, supaya latar & garis dock tidak ikut memudar.
- Desktop tidak berubah: lebar & tinggi dock sama, lampu sorot tetap tepat di tombol aktif.

**Pratinjau tanpa pembaruan field (Drive/ponsel) — temuan.**
- Dibuktikan lewat Word yang membuka berkas tanpa `updateFields` (cara penampil yang tidak menghitung field). Nomor "Tabel 1/2/3/4" di keterangan sudah benar (cache `SEQ`).
- Masalahnya di halaman daftar: **Daftar Isi/Tabel/Gambar/Grafik hanya berisi "Klik kanan → Update Field…"**. Hal yang sama terlihat di Word bila pertanyaan pembaruan dijawab Tidak.
- Kini isi awal tiap field TOC = daftarnya sendiri **tanpa nomor halaman** (hanya Word yang bisa menghitungnya), plus satu baris catatan miring. Entri dibuat `entriDaftar`, yang memakai judul bagian & rumusan keterangan yang SAMA dengan isi (`teksJudulBagian`, `teksKeterangan` — dua salinan teks keterangan sebelumnya disatukan). Daftar kosong menulis "Belum ada tabel." dsb.
- Word yang memperbarui tetap mengganti seluruhnya dengan nomor halaman, dan catatannya hilang (dirender ulang dan dicek).

**Tetap belum bisa diuji dari sini:**
- **Ctrl+C dari papan ketik fisik.** Kendali layar tidak boleh mengoperasikan jendela Claude, dan peramban lain hanya bisa dilihat. Yang terbukti: keydown Ctrl+C tidak dicegah (`defaultPrevented` = false, peramban yang menjalankan salin); event `copy` di kisi menghasilkan TSV + HTML yang benar dan petunjuk lebar muncul; tombol Salin (jalur yang sama) mengisi papan klip sistem.
- **Pratinjau Google Drive sungguhan.** Butuh mengunggah ke Drive kantor; diganti uji Word tanpa pembaruan field.
- **Word di komputer kantor dan Excel yang benar-benar berbahasa Inggris.**

Uji: `test-lkjip-tabel-word.mts` 80 → **92** (D10–D15, F30–F32, H13–H15; F15/F16 kini mencari teks SESUDAH halaman daftar karena judul & keterangan juga tertulis di sana), **25 uji mutasi tertangkap**. Suite Excel 97, tertaut 156, angka 62, bab wajib 57, tooltip-tombol 26, keluar-belum-tersimpan 16 tetap hijau.

## 15. Pelaksanaan Tahap B & C (2026-10-20)

Nol tabel, kolom, migrasi, dan endpoint. Field sel baru `i` (miring), `u` (garis bawah), `fc` (warna huruf) terdaftar di `CellSchema`, `normalizeCell`, dan SATU daftar `KUNCI_FORMAT` (`formatSel`) yang dipakai salin, kuas, dan isi-seret. Pengaturan baru `style_config.nomorPerBab` terdaftar di `StyleConfigSchema` + `DEFAULT_STYLE`. Aturannya fungsi murni di `lib/lkjip/tabel.ts`; layar hanya keadaan.

### Tahap B — ala Excel tambahan

| Fitur | Isi |
| Potong (Ctrl+X) | `onCut`: salin TSV + HTML lalu kosongkan blok; Ctrl+Z mengembalikan |
| Tempel nilai (Ctrl+Shift+V) | keydown menandai waktu peristiwa (`e.timeStamp`), `paste` sesudahnya membaca nilai saja; format sel TUJUAN tetap, angka di sel berformat disimpan angka mesin (`tempelNilai` + `nilaiKetikan`). Dari tabel sendiri: hasil rumus, bukan rumusnya (`nilaiSaja`) |
| Papan klip internal | BERSAMA semua tabel di halaman (`papanInternal`), membawa rumus, format, dan GABUNGAN (`ambilBlok`) |
| Isi-seret | pegangan di pojok blok; ke bawah atau ke kanan. Deret: angka ≥ 2 contoh (ribuan tetap ribuan, tahun tanpa titik), bulan panjang/pendek (berputar), TW I–IV / Triwulan 1–4, teks berakhiran angka (nol depan dipertahankan). Selain itu disalin berulang; rumus bergeser relatif, `$` tetap (`geserRumusRelatif`). Melewati gabungan ditolak dengan alasan; sel terkunci/kolom No. dilewati |
| Format | Ctrl+B/I/U (patokan sel AKTIF, bukan dibalik per sel), warna huruf, kuas format (pola diulang menutup blok, format lama tujuan DIGANTI), Alt+Enter = baris baru di sel → `<w:br/>` di Word & `<br style="mso-data-placement:same-cell">` di salinan. Teks panjang kini terbungkus seperti di Word |
| Σ AutoSum (Alt+=) | sel kosong → `=SUM` deret angka bersambung di atasnya (berhenti di kepala, teks, sel kosong) atau di kirinya; blok angka penuh → jumlahnya di bawah tiap kolom / di kanan satu baris |
| Bilah status | Jumlah · Rata-rata dari sel ANGKA (`nilaiAngkaSel`, teks/kode/galat tidak), Banyak = sel berisi |
| Menu klik-kanan | 16 aksi; yang tak berlaku tampil mati dengan alasannya; hapus memakai `DeleteIcon` |
| Kepala tetap terlihat | wadah tabel bergulir sendiri (maks 70vh); huruf kolom & tiap baris kepala `sticky` dengan jarak atas yang diukur; latar PEKAT |
| Templat bertingkat | `kepalaBertingkat` + templat baru "Capaian Kinerja per Triwulan" (Realisasi › TW I–IV) dan "Realisasi Fisik & Keuangan per Program" (Fisik › Target/Realisasi, Keuangan › Rp/%) |

### Tahap C

- **Tempel dari Excel/Word/Google Sheets lengkap** (`htmlKeSel`): gabungan colspan/rowspan (sel sesudah rowspan bergeser ke kolom yang benar), tebal/miring/garis bawah/warna/latar/tengah vertikal/teks tegak — gaya Excel dibaca dari KELAS di `<style>`, Word dari `<b>/<i>/<u>` pembungkus seluruh isi & paragraf. Ukuran huruf sengaja tidak dibawa. Rata bawah tidak dibawa (bawaan Excel & Sheets, ditulis di tiap sel).
- **Urutkan** A→Z / Z→A menurut kolom sel aktif (satu sel = seluruh badan): angka < teks < kosong (kosong selalu di bawah, juga Z→A), bilangan alami tak peka huruf besar, kepala & baris JUMLAH tidak ikut, rumus ikut barisnya. Gabungan antarbaris ditolak. Tabel tertaut ditolak.
- **Cari & ganti** (Ctrl+F / Ctrl+H): tak peka huruf besar, juga cocok di TAMPILAN angka berformat; yang hanya cocok di tampilan / terkunci tidak diganti dan disebut.
- **Nomor per BAB + rujukan silang (§12.5)**: `nomorObjek(tree, perBab)` → "Tabel 3.1" (nomor mulai lagi tiap bagian teratas, sub-bagian ikut BAB-nya). Word: "Tabel 3." + `SEQ Tabel \* ARABIC \s 1`; tiap judul objek diberi bookmark `_RefLkjip<id blok>` yang menutup label + nomor saja. Narasi: tombol **Rujukan** menyisipkan atom `<span data-rujuk="id blok">` (penyaring: angka saja); teksnya disegarkan dari nomor SEKARANG tanpa memunculkan Simpan; di Word jadi field `REF _RefLkjip<id> \h` dengan teks awal nomor sekarang. Rujukan ke blok yang sudah dihapus → "Tabel ?" (merah di editor) dan disebut Finalisasi (`kumpulkanRujukanPutus`). **Pulihkan versi** memetakan `data-rujuk` ke id blok baru (`petakanRujukanNarasi`, lewat id foto atau letak blok untuk foto lama) — cacat yang dulu memutus grafik dari tabelnya.

### Yang berubah dari konsep saat dikerjakan

- **Excel 365 TIDAK menulis `x:num`** (papan klip asli ditangkap lewat COM): teks tampil satu-satunya bahan angka. Excel bersetelan Inggris menulis "1,250,000" / "57,755,803,079.01" di HTML **dan** TSV — dulu terbaca 1,25 dan 57,755. Penandanya `mso-displayed-decimal-separator:"\."` di `<style>` Excel → `angkaInggrisKeId` membalik pemisahnya. `x:num` (Excel lama) & `data-sheets-value` (Google Sheets) tetap dibaca bila ada; desimal mengikuti yang TAMPIL ("13%", bukan "12,50%").
- **TSV Word memecah sel berparagraf** jadi beberapa baris dan membuang sel gabungan — jadi tempel nilai (Ctrl+Shift+V) juga membaca HTML-nya bila ada.
- **TSV kini bergaya Excel**: sel berisi tab/baris baru/berawalan kutip dibungkus "…" (dulu baris baru diganti spasi).
- **Tempel ke sel yang tertutup gabungan dari luar blok** dulu menyimpan isinya tapi tak pernah tampil — kini gabungan yang menyentuh area tempel dilepas (`lepasGabunganDi`).
- **Menu klik-kanan memakai `kunci` + satu `pilihMenu`**, bukan fungsi di tiap butir: aturan React compiler menolak fungsi yang memegang ref kisi tersimpan di larik yang dibuat saat render. `RowMenu` pindah ke berkas sendiri (dipakai juga menu pohon dokumen), tingginya DIUKUR (16 butir = 584 px, perkiraan rumus 542 px membuat butir terakhir jatuh di bawah layar).
- **Ditemukan saat dicoba, cacat lama ikut dibereskan**: (a) modal Pengaturan Dokumen setinggi ± 1.180 px tanpa gulir — di layar laptop (768–950 px) judul dan tombol Simpan/Batal terpotong dan tak bisa ditekan → `.lk-modal` dibatasi tinggi layar & bisa digulir; (b) menu klik-kanan (z 300) tertutup FloatingDock (z 400) → 450; (c) huruf kolom tidak `sticky` karena `.lk-tabel th.lk-colhead { position: relative }` lebih spesifik → aturan sticky (0,2,2); (d) cadangan `navigator.clipboard.writeText` tombol Salin melempar *unhandled rejection* saat halaman tak fokus → ditangkap.

### Uji

- `npx tsx scripts/test-lkjip-tabel-bc.mts` (**131**), termasuk tiga papan klip ASLI di `scripts/fixtures/lkjip-papan-klip/` (Excel pemisah Indonesia, Excel pemisah Inggris, Word — disalin lewat COM, jalur pengguna & sisa byte papan klip dibuang). **64 uji mutasi tertangkap**. Putaran pertama 47/57: sisanya data uji yang tidak menguji klaimnya (kepala tabel berteks sehingga AutoSum berhenti sendiri, rowspan hanya di kolom terakhir, JUMLAH yang kebetulan sudah di urutan akhir, pemeriksaan CSS yang hanya mencocokkan awalan aturan) dan dua mutan tak sah (menghapus `if` membuat `else if` yatim) — semua dibetulkan lalu dijalankan ulang.
- `test-lkjip-versi-tertaut.mts` (DB 2099) ditambah B14/B15: rujukan narasi ikut id blok baru sesudah Pulihkan, juga foto lama tanpa id.
- Suite lama disesuaikan maksudnya sama (hitungan tombol 16 → 24, tombol format terkunci 15 → 18, `RowMenu` pindah berkas, Word lewat `runSel`).
- **Microsoft Word sungguhan** (COM, proses tersendiri): sesudah Word menghitung field-nya sendiri judul tertulis Tabel 2.1 / 3.1 / 3.2 / Gambar 3.1 / Tabel 3.3 (`\s 1` bekerja dengan Heading1 tanpa penomoran daftar Word); REF menampilkan "Tabel 3.2", "Tabel 3.3", "Gambar 3.1", "Tabel 2.1"; rujukan putus "Tabel ?"; Daftar Tabel benar; sel miring merah bergaris bawah + baris baru (`<br>`) benar. Dibuka TANPA pembaruan field: isinya sama persis (cache). Mode berurutan: Tabel 1–4, REF "Tabel 3".
- **Peramban** (dokumen kotak pasir 2099, dihapus sesudahnya): rujukan disisip → disimpan → bertahan muat ulang; ganti ke per BAB → narasi jadi "Tabel 3.2 / 3.1" tanpa tombol Simpan; isi-seret (Sasaran/Jan/1.250.000/rumus), bilah status, Tab menambah baris, Alt+=, urutkan, cari & ganti, Ctrl+B/I/U, kuas, menu klik-kanan (Salin→Tempel, Sisip), tempel HTML Excel-Inggris (gabungan, format, angka dibalik), Ctrl+Shift+V, Ctrl+X, Alt+Enter, kepala tetap terlihat di tabel 30 baris, Simpan Tabel (i/u/fc & baris baru lewat skema server), rute Word 200, tema terang, 375 px (menu 81–321 px, halaman tidak melebar).
- Seretan alat peramban tidak memicu `mouseenter` di sel antara, jadi seret-blok & isi-seret diuji lewat peristiwa tetikus di halaman (mousedown → mouseout/mouseover → mouseup) — tetikus sungguhan belum dicoba.

### Belum dicoba / sengaja tidak

- Tetikus & papan ketik FISIK (seret pegangan, Ctrl+Shift+V asli peramban) — dari sini hanya peristiwa buatan.
- Excel yang benar-benar berbahasa Inggris (yang diuji: Excel ini dengan pemisah diubah ke gaya Inggris lalu dikembalikan).
- Isi-seret ke atas/kiri (konsep hanya bawah/kanan).
