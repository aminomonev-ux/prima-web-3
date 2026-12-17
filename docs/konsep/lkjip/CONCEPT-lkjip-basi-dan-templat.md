# LKJIP — halaman "Data Modul Basi" dan sisa perluasan templat tabel

2026-12-17. **Status: dikerjakan 2026-12-17** — `ringkasKesegaranDokumen` di `lib/lkjip/kesegaran.ts` + route `/api/lkjip/basi`, `/api/lkjip/basi/ringkas`, halaman `/lkjip/basi` (`basi-server.ts`, `basi-client.tsx`). Butir 6 sudah selesai (lihat §6.1). Menjawab usulan brainstorming butir 4 dan 6.
Lanjutan `CONCEPT-lkjip-pengingat-modul.md` (pengingat per dokumen), `CONCEPT-lkjip-tabel-dari-modul-peningkatan.md`
(§3, §6, §7).

---

## 4. Halaman "Data Modul Basi"

### 4.1 Masalah

Pengingat "data modul berubah" hanya tampil **di dalam satu dokumen LKJIP** saat dibuka
(`lib/lkjip/kesegaran.ts` → `periksaSemua`, `SELANG_PERIKSA_ULANG_MS`). Bila satu sumber berubah
(E-Anggaran, Renaksi, BLUD, PK), operator harus membuka dokumen LKJIP satu per satu untuk tahu
mana yang basi. Tidak ada daftar terpusat.

### 4.2 Usulan

Halaman baca-saja baru di modul LKJIP, mis. `/lkjip/basi` (menu "Data Modul Basi"), dengan:

- Penyaring **tahun** dan **status dokumen** (DRAFT / FINAL / semua; bawaan DRAFT+FINAL).
- Tiap baris = satu blok tertaut yang **akan berubah** bila Perbarui ditekan: judul dokumen LKJIP
  (tautan langsung ke dokumen, blok itu), letak bagian, judul blok, ringkas sumber, dan
  `kalimatKesegaran(...)` yang sama dengan lencana blok. Blok berstatus `gagal` tidak ditampilkan
  (sebab tersering: tidak punya akses modul sumber — sama dengan diamnya lencana blok).
- Ringkasan atas: "n dokumen · m blok basi". Dokumen FINAL ikut dihitung dan diberi label
  "FINAL" (datanya tetap basi walau dokumennya terkunci — orangnya bisa membuka kunci atau
  membuat salinan, konsep salin-draft LKJIP bila ada).
- Menekan Perbarui tetap terjadi **di dalam dokumen** (halaman ini tidak menulis apa pun).
- Sumber pemeriksaan sama: `kumpulkanTabelTertaut` + `kumpulkanNarasiTertaut` + `periksaSemua`
  dengan `penarikBersama` **per dokumen** supaya banyak tabel dari sumber yang sama tidak ditarik
  berulang.

Route baca baru `GET /api/lkjip/basi?tahun=&status=` memakai izin baca LKJIP (`lib/lkjip/izin-server.ts`).
Dokumen yang tidak boleh dibaca pengguna tidak masuk daftar (pemeriksaan jalan dengan hak
pengguna itu, sama dengan penarikan di layar).

### 4.3 Beban

Satu dokumen LKJIP bisa punya belasan tabel tertaut. Bila semua dokumen setahun dibuka sekaligus,
penarikan bisa berat. Usulan pagar:

- hanya dokumen yang **punya minimal satu blok tertaut/angka tertaut** yang diperiksa;
- urutan: dokumen yang baru diubah lebih dulu; jika dokumen > 15, kirim hasil bertahap atau
  batasi ke 15 dokumen terbaru dan sebut "n dokumen lain belum diperiksa";
- tanpa polling: diperiksa saat halaman dibuka, sama seperti dokumen.

### 4.4 Berkas & uji

| Berkas | Perubahan |
|---|---|
| `lib/lkjip/kesegaran.ts` | fungsi murni `ringkasKesegaranDokumen(daftarHasil, blok)` → baris siap tampil |
| `app/api/lkjip/basi/route.ts` | route baca baru |
| `app/(dashboard)/lkjip/basi/page.tsx` + klien | halaman & penyaring |
| `scripts/test-lkjip-basi.mts` | uji murni penggabungan hasil + route |

Nol migrasi, nol kolom, nol tulisan.

---

## 6. Sisa perluasan templat tabel LKJIP

### 6.1 Keadaan (diperbarui 2026-12-17)

Butir 6 (satu pemilik level Tujuan/Sasaran, Tabel 20, multi-tahun Tabel 16, header berulang
Word) ternyata **sudah dikerjakan** — lihat `CONCEPT-lkjip-tabel-dari-modul-peningkatan.md`
§12 (Tahap 1–4 selesai 2026-12-15):

| Butir 6 | Sudah ada |
|---|---|
| Aturan satu pemilik semua level | `kunciEntitasIndikator` di `lib/lkjip/tautan.ts`; Tahap 1 selesai |
| Tabel 20 Efisiensi Sumber Daya | templat `tabel-20-efisiensi-sumber-daya`; Tahap 1 selesai |
| Tabel 16 multi-tahun | setelan `multiTahun` 1/2/3 tahun, kolom ber-prefix `y<n>:`; Tahap 3 selesai |
| Header berulang Word & teks panjang | `docgen.ts` sudah mencetak header berulang; Tahap 3 selesai |

Jadi **tidak ada sisa rancangan baru** untuk butir 6. Yang tersisa hanya konfirmasi pemilik
atas tiga keputusan yang diambil agen (dicatat di §12 konsep peningkatan): nomor bertingkat
otomatis dipakai templat, suntingan sel tertimbang diingat (`timpaan`), dan tahun multi dipilih
sebagai jendela 2 atau 3 tahun berurutan. Bila pemilik ingin lain, perubahannya kecil dan
dicatat sebagai koreksi konsep peningkatan — bukan konsep baru.

### 6.2 Yang belum (pindah ke usulan lain)

- Penanda indikator Renaksi di E-Anggaran (§10 konsep peningkatan) juga **sudah selesai**
  (Tahap 5, 2026-12-16).
- Kebutuhan menampilkan angka E-Anggaran per indikator di halaman Keselarasan sekarang dicatat
di `docs/konsep/renaksi/CONCEPT-keselarasan-tambah-eanggaran.md` (butir 22).
- Templat Tabel 14, 15, 17, 18, 19, 21–29 tetap mengikuti konsep peningkatan, bukan berkas ini.
