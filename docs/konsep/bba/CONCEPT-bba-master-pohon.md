# Master BBA: pohon Barang, sub kelompok KIB, Impor & Kosongkan

Dikerjakan 9 Des 2026 atas permintaan pemilik (8–9 Des). Migrasi: `migration-bba-sub-kelompok.sql` — **wajib dijalankan sebelum kodenya dipasang**.

## 1. Masalah

Master dipakai Penawaran dan Rencana, dan mengisinya membingungkan:

- **Dua daftar kembar.** Tab Kategori berisi ratusan "jenis kategori" (sebenarnya rekening belanja: "Belanja Modal Alat Kedokteran Umum"). Tab Barang, sesudah isi massal 1 Des, berisi nama yang sama tanpa kata "Belanja Modal". Barang yang sebenarnya (CT Scan, laptop) tidak punya tempat yang jelas.
- **Tiga istilah berlapis** — Kategori, Jenis Kategori, Kelompok KIB — dan form barang punya tiga isian untuk itu.
- **Alkes & Aldok berdiri sejajar** dengan Peralatan dan Mesin, padahal KIB resmi hanya A–F dan alat kedokteran bagian KIB B.
- **Tebakan kelompok mendahulukan kata.** Rekening gedung yang namanya memuat "rumah sakit" ditebak Alkes, lalu barangnya masuk golongan B saat ditempatkan.
- Master hampir tidak tersambung ke Buku Aset: tidak ada cara menyaring "mana alkes, mana kendaraan".

## 2. Istilah sesudahnya

| Dulu | Sekarang | Contoh |
|---|---|---|
| Kategori | Jenis belanja | Modal · Barang dan Jasa · Pegawai |
| Jenis Kategori | Rekening belanja | 5.2.02.07.01 Belanja Modal Alat Kedokteran Umum |
| Kelompok KIB | Golongan KIB + **sub kelompok** | B · Peralatan dan Mesin › Alkes & Aldok |
| Barang | Barang | CT Scan |

Nama tabel dan kolom tidak berubah (`bba_kategori_induk`, `bba_kategori_aset`, `kelompok_kib`); yang berganti hanya kata di layar.

## 3. Golongan KIB dan sub kelompok

`bba_kelompok_kib` jadi dua tingkat: `induk_id` (terisi = sub), `golongan` (A–F, hanya tingkat atas), `ruas`.

- **Yang tersimpan tetap satu teks.** Rekening, barang, rencana, dan surat penawaran menyimpan `kelompok_kib` = nama yang paling rinci (sub bila ada). Golongan dan sub-nya diturunkan dari Master lewat `lib/bba/kelompok.ts` (`jalurKelompok`, `labelKelompok`). Tidak ada kolom baru di empat tabel itu, jadi unduhan dan salinan Drive tidak berubah bentuk.
- **Sub tidak diketik per barang.** Kode rekening belanja modal sudah memuatnya: `5.2.<kelompok>.<rincian>`. `ruas` sebuah kelompok menyatakan ruas mana yang jatuh kepadanya — `2` = seluruh kelompok 2, `2.07` = rincian 07 di kelompok 2; aturan `kelompok.rincian` menang atas aturan `kelompok`. Master Akun BLUD menulis kode dalam empat bentuk (`5.2.02.07…`, `5.2.02.99.99.07…`, `5.2.02.99.99.9999.07…`, `5.2.0.2.9.9.07…`); `ruasKodeModal` membaca keempatnya. Bentuk ber-`9999` sempat terlewat dan dibetulkan sesudah commit pertama (uji A1b).
- **Bawaan** (cermin `SUSUNAN_KELOMPOK_KIB`): A Tanah (1), B Peralatan dan Mesin (2), C Gedung dan Bangunan (3), D Jalan/Irigasi/Jaringan (4), E Aset Tetap Lainnya (5), F KDP, Aset Tak Berwujud (6 dan 5.08, bukan KIB). Sub di bawah B: Alat Besar 2.01, Kendaraan 2.02, Alat Bengkel & Ukur 2.03, Alat Kantor & Rumah Tangga 2.05, Studio & Komunikasi 2.06, Alkes & Aldok 2.07, Komputer 2.10.
- **Aset Tetap Lainnya jadi bawaan** (KIB E resmi; dulu buatan sendiri yang bisa terhapus). Alkes & Aldok dipindah jadi sub Peralatan dan Mesin.
- **Tebakan: kode dulu.** `tebakKelompok`: kode menentukan golongan; sub dari ruas; kata kunci alkes hanya memilih sub di dalam Peralatan dan Mesin, atau bila kodenya bukan kode belanja modal. Server memakai Kelompok KIB dari Master (`daftarKelompokKib`), jadi aturan ruas yang disunting langsung berlaku.
- **Ganti nama menjalar.** `ubahKelompokKib` memasang nama baru di rekening, barang, rencana, dan surat penawaran dalam satu transaksi; angka kunci dan `updated_at` rencana tidak disentuh (label saja). Golongan resmi tidak bisa dijadikan sub; kelompok yang masih punya sub tidak bisa dihapus.
- **Golongan awal saat ditempatkan** dihitung server dari induk kelompoknya (`golongan_saran` di antrean Buku Aset) — sub buatan sendiri tidak dikenal kata kunci lama.

## 4. Layar Master

Tab: **Barang** (bawaan) · **Rekening** · Ruangan · Pengaturan.

- **Barang** — yang diisi sehari-hari. Form: nama, satuan, dan SATU isian rekening. Jenis belanja, golongan KIB, dan sub kelompok tampil sendiri mengikuti rekeningnya. Rekening yang belum ada di Master bisa diambil dari Master Akun / Kode Besar BLUD di tempat itu juga (langsung masuk Master).
- Daftarnya **pohon**: Jenis belanja › Golongan › Sub › Rekening › Barang (`susunPohon`, tidak ada yang disimpan untuk pohon ini). Begitu Master lebih dari 30 barang, yang belum dipakai dilipat; mencari selalu menjangkau semuanya.
- **Rekening** — daftar rujukan: rekening per jenis belanja, dan penyunting Golongan KIB & sub kelompok (tambah sub, ganti nama, ruas, induk).
- **Form Rencana & Penawaran**: label mengikuti istilah baru; kelompok ditulis lengkap ("B · PERALATAN DAN MESIN › ALKES & ALDOK"). Di form surat penawaran, rekening surat yang masih kosong mengikuti barang pertama yang dipilih (isian tangan tidak ditimpa) dan keterangan rekening tampil di tiap barang.

## 5. Unduh dan Impor Master

Satu bentuk berkas untuk keduanya: kolom **Jenis Belanja · Kode Rekening · Nama Rekening · Kelompok KIB · Barang · Satuan**, satu baris satu barang; baris tanpa Barang = rekening saja; Kelompok KIB kosong = ditebak dari kode.

- Impor **hanya menambah**. Rekening dikenali lewat jenis belanja + kode (atau + nama bila tanpa kode), barang lewat namanya; yang sudah ada dilewati apa adanya. Satu baris bermasalah = tidak ada yang ditulis.
- Pratinjau dulu (tidak menulis), lalu Simpan mengunggah berkas yang sama dan server membacanya ulang. Antre di kunci `bba_master`.
- Kolom dikenali dari judulnya (`bacaMasterGrid`); kop dan baris hiasan dilewati.

## 6. Kosongkan Master

Tombol di Master, khusus Admin dan Super Admin (`bolehBatalkanFinal`, route dan data layer).

- Pilihan: barang, rekening, atau keduanya. Jenis belanja dan golongan KIB tidak ikut. Master Akun dan Kode Besar BLUD tidak tersentuh.
- **Barang yang dipakai rencana atau register Buku Aset ditahan** dan disebut. Rencana yang sudah didanai wajib punya barang, jadi melepasnya merusak statusnya.
- **Barang yang hanya dipakai surat penawaran** dilepas dari suratnya lalu dihapus; nama barang di surat tetap, statusnya jadi "belum ditautkan" (keputusan pemilik: ditautkan ulang dengan tangan).
- **Rekening** dihapus; pemakainya tetap menyimpan nama dan kodenya sebagai teks, yang dilepas hanya id-nya.
- Penjaga: bukti Unduh Master dari isi yang sekarang (sidik isi Master per orang, pola §24.2 Buku Aset) · alasan ≥ 10 huruf · jumlah yang akan dihapus diketik.
- Audit `BBA_MASTER_KOSONGKAN`; impor `BBA_MASTER_IMPOR`.

## 7. Belum dikerjakan

- ~~**Sub kelompok di Buku Aset**~~ — dikerjakan 9 Des 2026 (§9), saringan golongan/sub di Rencana/Pengadaan menyusul di §9.7 (juga selesai).
- Berkas data Master untuk diimpor disiapkan terpisah atas permintaan pemilik.

## 8. Uji

`npx tsx --env-file=.env.local scripts/test-bba-master-pohon.mts` (41; bagian D MySQL kotak pasir 2058, data `UJIM`), 44 uji mutasi: 40 tertangkap, 4 ditutup sesudahnya. Kosongkan Master diuji di transaksi yang dibatalkan (`kosongkanMasterDi`) supaya Master di basis data uji tidak ikut terhapus. `test-bba-kategori` disesuaikan dengan aturan tebakan baru.


## 9. Konsep nomor 3 — sub kelompok sampai Buku Aset (dieksekusi 9 Des 2026)

Tujuan pemilik sejak awal: sub (Alkes & Aldok, Kendaraan, Komputer, …) dipakai untuk **menyaring** — mana yang alkes, mana yang mobil — dan terlihat sampai menu Buku Aset. Nomor 2 baru sampai Master, Rencana, dan Penawaran.

### 9.1 Yang sudah ada dan yang kurang

| Tempat | Sekarang | Yang kurang |
|---|---|---|
| Master, Rekening, Barang | Golongan + sub, teks `kelompok_kib` satu nama paling rinci | — |
| Rencana, Penawaran | Kelompok terisi dari rekening/barang | Saringan golongan/sub sudah ada di Rencana (§9.7); Penawaran belum |
| **Buku Aset — daftar** | Saringan golongan A–F saja | Chip sub + jumlah per sub; tabel tidak menyebut sub |
| **Buku Aset — kartu aset** | Golongan saja | Sub + dari mana sub itu dibaca |
| **Cetak → Format kerja PRIMA** | Kolom Golongan | Kolom "Sub Kelompok" |
| Lembar provinsi (KIB, KIR, Sensus, Rekap BMD, BI), berkas cadangan | Ikut templat provinsi | **Tidak diubah** |

### 9.2 Data kantor (kueri baca-saja, 9 Des 2026)

Register aktif: A 2 · B 9.356 · C 59 · D 22 · E 305. **Semua register berkode sampai rincian, dan tidak satu pun bertaut barang Master** (`barang_id` kosong semua).

Golongan B per rincian kode barang (`1.3.2.rr`) dan sub bawaan yang menampungnya:

| Rincian | Nama provinsi | Register | Sub bawaan |
|---|---|---:|---|
| 01 | Alat Besar | 19 | ALAT BESAR |
| 02 | Alat Angkutan | 109 | KENDARAAN — **isinya termasuk troli** ("Alat angkutan kereta rel tak bermotor. Trolley") |
| 03 | Alat Bengkel dan Alat Ukur | 91 | ALAT BENGKEL & UKUR |
| 04 | Alat Pertanian | 2 | — (lainnya) |
| 05 | Alat Kantor dan Rumah Tangga | 5.500 | ALAT KANTOR & RUMAH TANGGA |
| 06 | Alat Studio, Komunikasi | 158 | STUDIO & KOMUNIKASI |
| 07 | Alat Kedokteran dan Kesehatan | 2.587 | ALKES & ALDOK |
| 08 | Alat Laboratorium | 159 | — (lainnya), lihat §9.6 |
| 10 | Komputer | 721 | KOMPUTER |
| 15, 16, 19 | Keselamatan kerja, peraga, olah raga | 5 + 4 + 1 | — (lainnya) |

Dengan susunan bawaan, chip golongan B berbunyi: Alkes & Aldok 2.587 · Alat Kantor & RT 5.500 · Komputer 721 · Studio 158 · Kendaraan 109 · Bengkel & Ukur 91 · Alat Besar 19 · **Lainnya 171** (jumlahnya 9.356). Sesudah pemilik mengatur Master sesuai §9.3 butir 6: … · **Alat Angkutan 109** · **Alat Laboratorium 159** · **Lainnya 12**. Golongan C, D, E tidak punya sub bawaan.

### 9.3 Keputusan

1. **Sub register dibaca dari kode barang provinsi** (`kode_objek`, rincian ke-4 `1.3.g.rr`). Data membuktikannya: 100% register berkode lengkap, 0 bertaut barang.
2. **Kelompok barang Master hanya cadangan** untuk register yang kodenya tidak sampai rincian (barang diterima yang belum teregister). Kalau kode punya rincian, **kode yang memutuskan** — walau rinciannya tidak punya sub (masuk "Lainnya"), barang tidak dipakai.
3. **Sub dicari hanya di antara anak golongan register itu.** Golongan diambil dari kolom `golongan` register, BUKAN dari ruas. Sebab angka 6 beda arti: di kode belanja modal `5.2.06` = Aset Lainnya (tak berwujud), di kode barang `1.3.6` = KDP. Aturan ruas bawaan `ASET TAK BERWUJUD` = `6,5.08` — kalau dicocokkan mentah, semua register KIB F terbaca "Aset Tak Berwujud".
4. **Dihitung saat dibaca, tidak disimpan.** Nol kolom, nol migrasi. Mengganti nama/ruas sub di Master langsung berlaku tanpa menulis ulang 9.000-an register.
5. Lembar provinsi dan berkas cadangan tidak berubah (sub bukan isian, dan bentuknya ikut templat provinsi).
6. **Keputusan pemilik 9 Des 2026** (dikerjakan pemilik sendiri di Master → Rekening, tanpa coding):
   - **Sub baru ALAT LABORATORIUM** di bawah Peralatan dan Mesin, ruas `2.08` — TIDAK digabung ke Alkes. Isi rincian 08 di kantor (159 register, kueri per nama): sebagian besar laboratorium kedokteran/patologi/farmasi, tetapi juga alat ukur yang bukan alat medis (termometer ruangan, lux meter, sound level meter, manometer, hygrometer, TLD reader, electrostatic tester) dan beberapa kode yang tampak salah golong di data provinsi (alat peraga gunting rambut, "peralatan umum", penyedot timah). Menggabungkannya membuat saringan Alkes memuat barang non-medis; sub sendiri tetap jujur dan "Lainnya" tinggal 12 register.
   - **KENDARAAN diganti nama jadi ALAT ANGKUTAN** — sama dengan nama provinsi di KIB/Rekap BMD dan rekening "Belanja Modal Alat Angkutan"; isinya memang termasuk troli. Ganti nama menjalar ke rekening, barang, rencana, dan surat (`ubahKelompokKib`).
   - Susunan bawaan (`SUSUNAN_KELOMPOK_KIB` + migrasi + skema) SENGAJA tidak diubah: migrasinya sudah berjalan, dan mengubah bawaan butuh migrasi data baru hanya untuk dua baris yang bisa diatur pemilik di layar. Uji nomor 3 tetap memakai susunan bawaan.
   - Register yang kodenya tampak salah golong tetap mengikuti kodenya; pembetulannya di aplikasi provinsi lalu impor ulang (aturan §24 Buku Aset).

### 9.4 Layar dan unduhan (yang dibangun)

- **Buku Aset**: begitu golongan dipilih dan golongan itu punya sub, muncul baris chip di bawah chip golongan: `Semua · <sub> (n) … · Lainnya (n)`, urut seperti di Master. Angka = register yang lolos saringan lain (cari, tahun, kondisi, ruangan, gedung, tanda). Ganti golongan melepas pilihan sub. Golongan tanpa sub: baris chip tidak muncul.
- **Tabel kelompok**: sel golongan menulis `B · Alkes & Aldok` (tanpa sub: `B` saja seperti sekarang).
- **Kartu aset**: di bawah baris "KIB B · Peralatan dan Mesin", tambah "Sub kelompok: ALKES & ALDOK — dari kode barang 1.3.2.07" atau "— dari barang Master". Tanpa sub: tidak ditulis.
- **Cetak → Format kerja PRIMA**: kolom "Sub Kelompok" tepat sesudah "Golongan". Tidak ada tombol unduh baru dan tidak ada parameter `sub` di unduhan — saringan otomatis Excel yang sudah terpasang dipakai untuk menyaring.

### 9.5 Langkah coding — WAJIB diikuti persis

Urutan di bawah ini satu commit. Nama fungsi, berkas, dan bentuk data ditulis apa adanya; jangan diganti nama, jangan dipindah berkas.

**Langkah 1 — aturan murni** `lib/bba/kelompok.ts` (berkas ini tidak boleh mengimpor apa pun dari `lib/data`):

```ts
export type SumberSub = 'KODE' | 'BARANG'
export interface SubAset { sub: KelompokKibItem | null; sumber: SumberSub | null }

/** Sub kelompok sebuah register (konsep §9.3). Golongan dari register, BUKAN dari ruas — 1.3.6 = KDP, 5.2.06 = tak berwujud. */
export function subAset(
  daftar: readonly KelompokKibItem[],
  a: { golongan: Golongan; kode_objek: string | null; barang_kelompok?: string | null },
): SubAset
```

Isinya, berurutan:
1. `induk` = kelompok tanpa `induk_id` yang `golongan === a.golongan`. Tidak ada → `{ sub: null, sumber: null }`.
2. `anak = subMilik(daftar, induk.id)`. Kosong → `{ null, null }`.
3. `r = ruasKodeAset(a.kode_objek)`. Bila `r && r.rr && r.g === GOLONGAN.indexOf(a.golongan) + 1`: cari di `anak` yang `polaRuas(k.ruas).includes(`${r.g}.${r.rr}`)`. Ketemu → `{ sub: k, sumber: 'KODE' }`; **tidak ketemu → `{ sub: null, sumber: 'KODE' }` dan BERHENTI** (barang tidak dipakai).
4. Selain itu, bila `a.barang_kelompok`: cari di `anak` yang namanya sama (abaikan besar-kecil, `trim`). Ketemu → `{ sub: k, sumber: 'BARANG' }`.
5. Selain itu → `{ null, null }`.

Ruas berbentuk `g` saja (tanpa rincian) pada sebuah sub TIDAK dipakai untuk mencocokkan register. `subMilik` dan `polaRuas` yang sudah ada dipakai — jangan menulis pembanding ruas kedua.

**Langkah 2 — pengelompokan** `lib/bba/aset.ts`:
- `KelompokAset` tambah `sub_nama: string | null`.
- `kelompokkan(rows, batas = '', subDari?: (a: AsetRingan) => string | null)`: bila `subDari` diberikan, hasilnya ikut **kunci** kelompok (disambung di ujung `kunci`) dan disimpan di `sub_nama`. Tanpa `subDari` perilakunya persis seperti sekarang (pemanggil lain tidak disentuh).

**Langkah 3 — skema** `lib/data/bba-aset-schemas.ts`, `AsetDaftarSchema`: tambah `sub: z.coerce.number().int().min(0).optional()` dengan komentar `0 = tanpa sub (Lainnya)`. `sub` tanpa `golongan` → tolak lewat `.refine` dengan pesan "Pilih golongan dulu".

**Langkah 4 — data** `lib/data/bba-aset.ts`:
- `SaringanAset` tambah `sub?: number`.
- `DaftarAset` tambah `perSub: { id: number; nama: string; jumlah: number }[] | null` — `null` bila tanpa golongan atau golongan tanpa sub; id `0` = "Lainnya" (ditaruh paling akhir, hanya bila jumlahnya > 0).
- `daftarAset`: kueri baris utama ditambah `LEFT JOIN bba_barang bg ON bg.id = a.barang_id` dan kolom `bg.kelompok_kib AS barang_kelompok` (JANGAN mengubah `KOLOM_RINGAN` — dipakai kueri lain tanpa join itu). `daftarKelompokKib()` ikut di `Promise.all` yang sama. Sesudah baris dipetakan dan bila `f.golongan`: hitung `subAset` sekali per register (simpan di `Map<id, SubAset>`), hitung `perSub` dari SEMUA baris itu, **lalu** saring dengan `f.sub` (0 = `sub === null`). Sesudahnya baru `kelompokkan(baris, batas, a => peta.get(a.id)?.sub?.nama ?? null)`. `ringkas` dihitung dari kelompok yang sudah tersaring (seperti sekarang). `perGolongan` dan `tanda` tidak berubah.
- `f.sub` yang bukan anak golongan terpilih → lempar galat biasa yang diterjemahkan route jadi 400 "Sub kelompok tidak dikenal" (jangan diam-diam menampilkan semua).
- `detailAset`: tambah `g.kelompok_kib AS barang_kelompok` (join `g` sudah ada) dan `daftarKelompokKib()`; `DetailAset.aset` tambah `sub_nama: string | null; sub_sumber: SumberSub | null` dari `subAset`.
- `asetAktifLengkap`: tambah `g.kelompok_kib AS barang_kelompok` (join `g` sudah ada) ke hasil (`AsetKerja.barang_kelompok?: string | null`).

**Langkah 5 — route** `app/api/buku-besar-aset/aset/route.ts`: tidak ada pagar baru (izin LIHAT yang sama); hanya meneruskan `sub` dan menerjemahkan galat sub tak dikenal jadi 400.

**Langkah 6 — layar** `app/(dashboard)/buku-besar-aset/aset/aset-client.tsx`:
- state `sub` (`number | ''`), ikut `kunci` dan `URLSearchParams` (`p.set('sub', …)`).
- `setGolongan` dibungkus supaya ikut `setSub('')`.
- Baris chip sub di bawah chip golongan, gaya chip SAMA PERSIS dengan chip golongan (salin bentuknya, jangan membuat warna baru). Hanya tampil bila `data.perSub`.
- Sel golongan tabel: `{k.golongan}{k.sub_nama ? ` · ${k.sub_nama}` : ''}`.
- `KartuAset.tsx`: satu baris di bawah judul golongan, dari `sub_nama`/`sub_sumber`.

**Langkah 7 — Excel** `lib/bba/lembar-excel.ts` + `app/api/buku-besar-aset/aset/excel/route.ts`:
- `tulisLembarKerja(wb, rows, batas, daftarKelompok: readonly KelompokKibItem[])`; route `KERJA` memuat `daftarKelompokKib()`.
- Kolom `['Sub Kelompok', 22, a => subAset(…).sub?.nama ?? '']` tepat sesudah `'Golongan'`.
- **`JENIS_KERJA` memakai indeks angka (`i === 1 ? 'kode' : i === 3 ? 'uraian' : i === 11 ? 'rupiah'`) — menyisipkan kolom MENGGESER indeks itu.** Pindahkan jenis kolom ke dalam tupel `KOLOM_KERJA` (elemen kelima, seperti `KOLOM` di `cadangan-excel.ts`) lalu buang `JENIS_KERJA`. Jangan sekadar menambah 1 pada angkanya.
- `cadangan-excel.ts`, `laporan-excel.ts`, dan semua lembar provinsi TIDAK disentuh.

**Langkah 8 — uji** `scripts/test-bba-sub-aset.mts` (baru):
- A (murni): kode 07 → ALKES (`KODE`); kode 08 → `null` `KODE` walau barang berkelompok ALKES; kode tanpa rincian + barang ALKES → ALKES `BARANG`; barang berkelompok sub golongan lain → `null`; **register F berkode `1.3.6.01…` → `null`, tidak pernah ASET TAK BERWUJUD**; sub buatan sendiri tanpa ruas hanya lewat barang; sub berganti nama ikut; `kelompokkan` tanpa `subDari` = hasil lama (dibandingkan JSON).
- B (Excel): kepala format kerja memuat "Sub Kelompok" sesudah "Golongan"; kolom Harga tetap berformat rupiah dan Kode Barang tetap jenis kode sesudah penyisipan; B20 `test-bba-kondisi` tetap hijau.
- C (statis): `daftarAset` menyaring sub SESUDAH menghitung `perSub`; `KOLOM_RINGAN` tidak memuat `bg.`; `lib/bba/kelompok.ts` tanpa impor `lib/data`.
- D (MySQL kotak pasir, kode barang berawalan `UJIS.`, dibersihkan di awal & akhir, data asli tidak disentuh): 4 register B (07, 07, 10, 08) + 1 F → `perSub` Alkes 2 · Komputer 1 · Lainnya 1; `sub=<alkes>` memulangkan 2; `sub=0` memulangkan 1; `sub` tanpa golongan 400; `sub` milik golongan lain 400; jumlah `perSub` = `ringkas.jumlah` tanpa saringan sub.
- Uji mutasi minimal: buang syarat `r.g === golongan`; buang "berhenti" di langkah 1.3; saring sebelum menghitung `perSub`; kembalikan `JENIS_KERJA` berindeks lama.

**Langkah 9 — dokumen**: §9 ini diberi tanda "dieksekusi" + angka uji; butir CLAUDE.md "Master BBA: pohon Barang…" ditambah satu kalimat: sub register = `subAset` (kode barang dulu, barang cadangan, golongan dari register); regresi `test-bba-sub-aset`.

**Hasil 9 Des 2026** — dikerjakan persis urutan di atas, tanpa menyimpang. `scripts/test-bba-sub-aset.mts` 30 uji (A–D; D = MySQL kotak pasir, kode `UJIS.`, bersih di awal & akhir) **0 gagal**. Uji mutasi: 4 diperiksa, **4 tertangkap** (syarat `r.g === golongan` dibuang; "berhenti" sesudah kode tidak menemukan sub dibuang; saring sub sebelum menghitung `perSub`; jenis kolom kembali berindeks angka lama). Regresi: `test-bba-master-pohon` 41 · `test-bba-kategori` 65 · `test-bba-kondisi` 60 · `test-bba-aset` 47 — semua lulus; `tsc` bersih, ESLint 0 peringatan, `npm run build` keluar 0. Diperiksa di peramban (akun uji sementara, dihapus sesudahnya): chip sub muncul di bawah chip golongan (`Semua sub 5 · KENDARAAN 0 · ALKES & ALDOK 1 · KOMPUTER 0 · Lainnya 4`), sel golongan berbunyi `B · ALKES & ALDOK`, dan kartu aset menulis `Sub kelompok: ALKES & ALDOK — dari kode barang 1.3.2.07.01.01.001`.

### 9.6 JANGAN

- Jangan menambah kolom `sub`/`kelompok` di `bba_aset` atau tabel lain, dan jangan membuat migrasi.
- Jangan memakai `kelompokDariRuas`/`tebakKelompok` untuk register — keduanya untuk kode BELANJA dan akan menjadikan KIB F "tak berwujud".
- Jangan mendahulukan barang Master atas kode provinsi.
- Jangan menulis saringan sub di SQL (`LIKE '1.3.2.07%'`) — itu cermin kedua aturan `subAset` yang pasti suatu saat berbeda pendapat (ruas bisa `2.07, 2.08`, sub bisa berganti).
- Jangan mengubah lembar KIB/KIR/Sensus/Rekap BMD/BI, berkas cadangan, salinan Drive, atau `VERSI_PENYUSUN`.
- Jangan menambah saringan sub di Rencana/Pengadaan/Penawaran pada commit ini (Rencana & Pengadaan dikerjakan di §9.7).
- Jangan menyalakan basis data kantor dari laptop ini; uji hanya di kotak pasir lokal.

### 9.7 Sesudah nomor 3 — ~~dikerjakan 9 Des 2026~~ (commit terpisah)

**Saringan golongan/sub di Rencana dan Pengadaan.** Alasannya: Alkes tersebar di belasan rekening (Umum, ICU, Jiwa, Gigi, Bedah, Radiologi, …), sedangkan saringan sekarang hanya memilih satu rekening — "rencana alkes tahun ini" belum bisa dijawab sekali klik. Rencana sudah MENYIMPAN teks `kelompok_kib`, jadi tidak ada yang ditebak:
- `SaringKategori` (`lib/bba/kategori.ts`) tambah `kelompok?: string`; `cocokSaringKategori` mencocokkan nama kelompok tersimpan ATAU, bila yang dipilih golongan, semua sub-nya (lewat `jalurKelompok` dengan daftar Master — satu fungsi, dipakai layar dan Excel).
- Pemilihnya di saringan Rencana & Pengadaan yang sudah ada (`UnduhBuku.tsx`, `pengadaan-client.tsx`), pilihan dari Master (golongan, sub menjorok). Excel Daftar Rencana menerima `kelompok` dan nama berkasnya ikut ditandai seperti saringan kategori.
- Rencana tanpa kelompok (bukan Modal) tidak pernah lolos saringan kelompok.
- Uji: tambahan di `test-bba-kategori` (saring sub, saring golongan memuat sub-nya, ganti nama sub ikut) + uji mutasi.

**Hasil.** Aturannya satu: `namaKelompokSaring(daftar, kelompok)` mengembalikan daftar nama yang lolos (sub = dirinya, golongan = dirinya + semua sub, kosong = `null`, nama di luar Master = apa adanya). `cocokSaringKategori` memakainya untuk layar & Excel; daftar Rencana menyaring SQL lewat `b.kelompok_kib IN (…)` dengan nama dari fungsi yang sama — bukan aturan kedua. Pemilih bersama `_components/PilihKelompok.tsx` (`pilihanKelompokSaring`: golongan dulu, sub menjorok) dipasang di Rencana, Pengadaan, dan Cetak; `kelompok` ikut ke `BbaQuerySchema`, unduhan Buku Rencana, dan Excel Daftar Rencana (nama berkas ditandai). Uji: A25–A31, B9b–B9d; 4 mutan tertangkap.

**Susulan 10 Des 2026 — baris tanpa kelompok disebut, bukan dihilangkan.** Aturan §9.7 (rencana tanpa kelompok tidak lolos saringan apa pun) benar, tapi tanpa keterangan ia tampak seperti data yang hilang. Rencana menghitung `hitungTanpaKelompok` di server (saringan lain tetap berlaku, `kelompok_kib IS NULL`) dan hanya mengirim `tanpaKelompok` saat saringan kelompok aktif; Pengadaan menghitungnya dari baris yang sudah dimuat. Keduanya menampilkan spanduk “N rencana ‹tahun› belum punya kelompok KIB — tidak ikut saringan ini” beserta jalannya: Ubah item lalu pilih rekening Modal-nya, karena kelompok mengikuti rekening. Nama berkas Excel tidak berubah; unduhan tetap menyaring tanpa keterangan.

**Di luar rencana ini**: Alat Kantor & RT berisi 5.500 register — memecahnya lagi (mebel, elektronik) butuh ruas tingkat ketiga (`2.05.02`); belum diminta.
