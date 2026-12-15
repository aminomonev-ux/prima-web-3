# LKJIP — peningkatan tabel dari modul: sel tetap bisa disunting, tebal & warna baris, bentuk laporan PDF

2026-12-15. **Konsep saja — belum dikerjakan.** Nol migrasi, nol endpoint. Lanjutan
`CONCEPT-lkjip-tabel-dari-modul.md` (Salin/Tempel dari Modul) dan `CONCEPT-lkjip-tabel-tertaut.md`
(tabel tertaut & sumber kedua).

## 1. Permintaan pemilik

1. Tabel hasil ambil dari modul (Ambil/Hubungkan/Tempel tertaut) isinya **tidak bisa disunting** —
   sel badan terkunci, harus **Lepas Tautan** dulu (dan tautannya hilang) baru bisa diedit.
2. Bisa memberi **warna baris** dan **menebalkan baris**.
3. Bentuk tabel di LKJIP bisa seperti contoh laporan (PDF LKJIP Amino 2025, Tabel 14/15/19):
   kolom seperti **Kategori** ("Menunjang Sangat Baik" dll.) dan **Sumber Data** — kolom yang
   diketik manual. Fitur untuk kolom manual (**Isian tangan**, §18.1 dokumen tautan) sudah ada;
   yang belum adalah bentuk tabel siap pakai (templat) dan aturan suntingan di tabel tertaut.

## 2. Contoh yang dituju (dari PDF)

| Tabel PDF | Kolom | Sumber kolom |
|---|---|---|
| Tabel 14 — Capaian Kinerja | Tujuan/Sasaran Strategis · Indikator Kinerja · Satuan · Target Akhir · Target RPD · Realisasi · Persentase | Renaksi (utama) |
| Tabel 15 — Perbandingan Target & Realisasi | No · Tujuan/Sasaran · Indikator Kinerja · Target · Realisasi · Capaian (%) · **Kategori** · **Sumber Data** | Renaksi + 2 kolom isian tangan |
| Tabel 19 — Analisis Penyebab | No · Tujuan/Sasaran · Indikator Kinerja · Target · Realisasi · % Capaian · **Analisis Keberhasilan/Kegagalan** · **Solusi Yang Dilakukan** | Renaksi + 2 kolom isian tangan (teks panjang) |

Catatan: "Menunjang Sangat Baik" dan kawan-kawannya adalah isi kolom **Kategori** — teks bebas per
baris, bukan fitur baru. Cukup templat yang menyiapkan kolom "Isian tangan" untuk Kategori & Sumber
Data (dan Analisis/Solusi), lalu orangnya mengetik sendiri. Kolom gabungan Tujuan/Sasaran dan
kepala bertingkat sudah ada (`kunciLain`, `gabungSama`, `kelompok`).

## 3. Bagian A — Sel tabel tertaut bisa disunting tanpa Lepas Tautan

### 3.1 Keadaan sekarang

- `TabelEditor.tsx`: selama `tautan` ada, badan dikunci (`terkunci(r,c)` — hanya kolom isian tangan
  dan baris tangan yang boleh diketik). PESAN_BADAN menyuruh klik kanan → baris tangan / Atur Bentuk
  / Lepas Tautan.
- Kepala tabel tetap bebas. Format/gabung/tempel di badan juga mati (satu alasan: Perbarui menimpa
  badan dengan `bangunBadan`).
- Isian tangan (`IsiKolom` jenis `tangan`) sudah menahan ketikan per `kunciBaris` dan bertahan saat
  Perbarui — pola yang bisa dipakai ulang untuk suntingan sel biasa.

### 3.2 Usulan: `timpaan` (suntingan sel yang diingat per baris)

- Resep `Tautan` mendapat peta opsional `timpaan`:
  `Record<kunciBaris, Record<indeksKolom, { v?: string; nf?: TabelNumFmt; dec?: number }>>`.
  Kuncinya `kunciBaris` (sama dengan isian tangan, ikut baris saat Perbarui mengubah urutan) dan
  **indeks kolom**; Atur Bentuk yang menggeser/menghapus kolom wajib memetakan indeksnya (pola
  `petakanRumusKolom` T4 — jangan sampai timpaan mendarat di kolom lain).
- Sel badan dari sumber jadi bisa diketik/diisi **seperti sel biasa** selama tertaut. Kolom `nomor`
  dan `rumus` tetap dihitung (tidak bisa ditimpa). Suntingan format (tebal/miring/warna) ikut disimpan
  di `timpaan`.
- `bangunBadan` menerapkan `timpaan` SESUDAH nilai sumber → `—`/angka sumber tertimpa, dan Perbarui
  tidak menghapusnya. Sel yang ditimpa diberi penanda halus (mis. segitiga pojok ala Excel) + tooltip
  "disunting tangan — angka modul: 1.000". Klik kanan → **Kembalikan ke angka sumber** (per sel atau
  seluruh baris).
- `nilaiPerbarui`: sel yang ditimpa tidak dihitung "berubah" karena sumbernya bergeser (angka sumber
  tetap dibandingkan tanpa menimpa; ringkasan menyebut "N sel disunting tangan, tetap"). Baris yang
  hilang dari sumber → timpaannya yatim, disebut di dialog Perbarui lalu dibuang (pola
  `kalimatIsianYatim`).
- Sunting **bentuk** (sisip/hapus kolom, hapus baris) tetap lewat Atur Bentuk & klik kanan baris;
  yang dibuka di sini adalah isi sel, bukan mengubah kerangka.
- Skema: `TautanSchema` menerima `timpaan` (batas ukuran, indeks < jumlah kolom) — nol kolom DB,
  ikut payload blok. Word/PDF tidak tahu apa-apa: yang tersimpan memang sel biasa.

## 4. Bagian B — Tebal & warna baris

- Hari ini: **tebal & warna latar per sel** sudah ada di toolbar (`b`, `bg` lewat `PilihWarna`) dan
  sudah dicetak Word (`selBergaya`), tetapi hanya untuk sel yang bisa dipilih — di badan tertaut
  mati. "Tebalkan baris induk" hanya menebalkan baris sumber ber-`tebal` (`tebalInduk`).
- Usulan: aksi **baris** di klik kanan / menu pilih baris:
  - **Tebalkan baris** — semua sel baris itu `b: true` (atau mati).
  - **Warnai baris** — palet `PilihWarna` yang sudah ada; seluruh sel baris mendapat `bg` (warna
    huruf otomatis mengikuti `latarGelap` seperti sekarang).
- Untuk tabel tertaut, gaya baris disimpan di resep `gayaBaris: Record<kunciBaris,
  { b?: true; bg?: string }>` supaya **tidak hilang saat Perbarui**; baris tangan & baris baru yang
  kunci barisnya sama ikut mendapatkannya. `bangunBadan` menerapkan `gayaBaris` ke sel sesudah
  sumber (jadi Word membaca sel yang sudah berwarna). Untuk tabel biasa (tanpa tautan) cukup format
  sel biasa seperti sekarang.
- Kepala tabel tetap diatur manual (per sel) seperti sekarang.
- Warna hanya dari palet/ token DESIGN-SYSTEM (`PilihWarna`), tanpa hex baru.

## 5. Bagian C — Templat bentuk laporan PDF

Templat tetap satu klik dan cuma **mengisi modal** (L78; pratinjau & Masukkan tetap di tangan
orangnya). Usulan tambahan:

- **Capaian Kinerja (Tabel 15)** — Renaksi mode `gabung`, level Sasaran/Program: No · Tujuan/Sasaran
  (gabung sama) · Indikator Kinerja · Target Tahunan · Realisasi Akhir Tahun · Capaian (%) ·
  **Kategori** (Isian tangan) · **Sumber Data** (Isian tangan). "Kategori" & "Sumber Data" kosong
  diisi orangnya per baris — ketikannya ikut baris saat Perbarui.
- **Analisis Penyebab (Tabel 19)** — No · Tujuan/Sasaran · Indikator Kinerja · Target · Realisasi ·
  % Capaian · **Analisis Keberhasilan/Kegagalan** · **Solusi Yang Dilakukan** (dua kolom isian tangan).
  Butuh sel teks panjang: cek tinggi baris otomatis & pembungkusan teks di Word/PDF.
- **Capaian Kinerja Organisasi (Tabel 14)** — varian kolom Satuan + Target Akhir + Target RPD (dari
  kolom Renaksi yang ada; nama kolom di modal diketik manual untuk "Target RPD").
- Batas 12 kolom tetap; dua kolom tangan di Tabel 19 masih muat (8 kolom).

## 6. Batas & yang sengaja tidak dibuat

- Bukan tautan hidup: angka tetap disimpan di sel; suntingan tidak mengubah modul sumber.
- Tidak ada mode "baris kanan mengikuti baris kiri" (dua kolom indikator) di konsep ini — itu
  usulan terpisah yang belum diputuskan pemilik.
- Lepas Tautan tetap ada dan tetap satu arah (editan jadi sel biasa).

## 7. Berkas yang akan disentuh (usulan)

| Berkas | Perubahan |
|---|---|
| `lib/lkjip/tautan.ts` | `timpaan` + `gayaBaris` di `Tautan`, terapkan di `bangunBadan`, kecualikan di `nilaiPerbarui`, petakan indeks kolom |
| `lib/lkjip/schemas.ts` | `TautanSchema` menerima `timpaan`, `gayaBaris` (Zod membuang kunci tak dikenal) |
| `components/tabel/TabelEditor.tsx` | buka kunci isi sel badan tertaut (kecuali nomor/rumus), simpan ke `timpaan`, aksi baris tebal/warna, menu "Kembalikan ke angka sumber" |
| `app/(dashboard)/lkjip/[id]/TautanModal.tsx` | petakan `timpaan`/`gayaBaris` saat ganti/geser/hapus kolom; jangan buang saat Atur Bentuk |
| `lib/lkjip/sumber/templat.ts` | templat Tabel 15 & 19 (kolom `tangan`) |
| `scripts/test-lkjip-dua-sumber.mts` atau baru `test-lkjip-sunting-tertaut.mts` | uji suntingan bertahan saat Perbarui, pemetaan kolom, baris yatim, gaya baris ikut Word |
| `docs/konsep/lkjip/CONCEPT-lkjip-tabel-tertaut.md`, `CLAUDE.md` | catatan pelaksanaan |

## 8. Keputusan yang perlu dikonfirmasi sebelum dikerjakan

1. Suntingan sel tertaut **diingat** saat Perbarui (usul: ya, dengan penanda & tombol kembalikan ke
   angka sumber), atau hanya berlaku sampai Perbarui berikutnya?
2. Warna & tebal **per baris** (usul) atau per tingkat (mis. semua baris Program sekaligus)?
3. Templat Tabel 15/19 memakai isian tangan (usul) — setuju kolom Kategori/Sumber Data/Analisis
   diketik manual per baris?
