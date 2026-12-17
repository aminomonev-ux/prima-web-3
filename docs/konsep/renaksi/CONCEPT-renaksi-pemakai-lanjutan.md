# Catatan pemakai Renaksi — lanjutan: lampiran PK DRAFT & pintu tulis lain

2026-12-17. **Konsep saja — belum dikerjakan.** Menjawab usulan brainstorming butir 15 dan 16.
**Butir 15 & 16 sudah dikerjakan 2026-12-17**: `pemakaiNamaRenaksi` menghitung lampiran PK DRAFT;
`pemakaiIdRenaksi` + toast di Data Entry (hapus), impor mode ganti, dan catatan salin tahun.
Uji: `npx tsx --env-file=.env.local scripts/test-renaksi-pemakai.mts`.
Lanjutan `CONCEPT-renaksi-terhubung.md` Tahap F (`lib/data/renaksi-pemakai.ts`,
`lib/renaksi/pemakai.ts`, toast di `POST /api/rencana-aksi`).

---

## 15. Balasan Tahap F belum menghitung lampiran PK DRAFT

### Masalah

`pemakaiNamaRenaksi` menghitung E-Anggaran Master, PK Master Program, dan kartu IKI DRAFT yang
memakai nama lama. **Dokumen PK DRAFT** yang lampirannya menyalin nama program/kegiatan/sub
kegiatan tidak dihitung — padahal dokumen itu masih bisa disunting dan akan tertinggal namanya.
(PK FINAL tetap tidak dihitung; dokumen FINAL diam.)

### Usulan

- Tambah satu hitungan di `pemakaiNamaRenaksi` untuk `pk_dokumen_lampiran` + `pk_dokumen`
  berstatus `DRAFT`, tahun sama, nama lama masih dipakai di kolom sesuai tingkat (pola sama
  dengan Master Program):
  - program: `program` = nama lama;
  - kegiatan: `kegiatan` = nama lama dan `program` = induk lama;
  - sub kegiatan: `subkegiatan` = nama lama + kegiatan/program induk lama.
  - Normalisasi sama: `TRIM(REGEXP_REPLACE(…, '[[:space:]*]+$', ''))` dan perbandingan huruf
    tidak peka (`<=>`/kolasi), seperti kueri yang sudah ada.
- Kembalikan sebagai baris tersendiri `{ modul: 'PK', tempat: 'dokumen DRAFT (n lampiran)', jumlah }`
  — jangan dicampur dengan `Master Program` supaya kalimat toast tetap menunjukkan tempat
  perbaikannya. Label di `lib/renaksi/pemakai.ts` menyebut "dokumen PK DRAFT".
- Hanya membaca, sesudah transaksi ganti nama ter-commit (sama dengan Tahap F); gagal membaca
  tetap tidak menggagalkan simpanan.
- Teks `pemakaiNamaRenaksi` sudah menyaring `level` program/kegiatan/sub-kegiatan → tidak ada
  perubahan untuk level lain.

### Batas

- Lampiran PK tidak menyimpan `renaksi_id`; hitungan hanya lewat nama. Baris yang ejaannya sudah
  berbeda dari Renaksi tidak terhitung.
- Hanya DRAFT; dokumen yang baru dibuat sesudah ganti nama tidak terhitung (namanya sudah baru).

### Uji

Perluas `scripts/test-renaksi-pemakai.mts`: buat dokumen PK DRAFT dengan lampiran bernama lama
(tahun uji 2099) → hitungan bertambah; FINAL dan tahun lain tidak dihitung; ganti nama kegiatan
hanya menghitung baris dengan induk lama.

---

## 16. Catatan pemakai Renaksi belum jalan di pintu tulis lain

### Masalah

Toast "nama lama masih dipakai di …" hanya muncul di `POST /api/rencana-aksi` (Data Entry,
`upsertRencanaAksi` yang mengisi jejak ganti nama di luar transaksi). Pintu tulis Renaksi lain
tidak memberi catatan apa pun kepada pemakai yang bersangkutan:

| Pintu | Yang terjadi | Akibat |
|---|---|---|
| **Impor Excel mode `ganti`** (`lib/renaksi/import-data.ts`) | baris level dihapus lalu ditulis ulang; `rencanaGantiNamaImpor` mencatat ganti nama tetapi balasan impor tidak membawa `dipakai` | modul lain baru tahu lewat spanduknya sendiri; pengguna Renaksi tidak diberi tahu |
| **Hapus baris / hapus indikator** (`deleteRencanaAksi`) | baris hilang; kartu IKI yang menunjuk `renaksi_id` menjadi "hilang" (baru terlihat saat dokumen IKI dibuka); Master E-Anggaran/PK tidak berubah | tidak ada ringkasan dampak saat menghapus |
| **Salin tahun** (`salinTahun` Renaksi) | tahun baru disalin; modul lain belum menarik tahun baru | tidak ada pengingat bahwa modul lain perlu ditarik ulang |

### Usulan

Prinsip tetap: **hanya keterangan, tidak menulis ke modul lain** (Tahap F).

1. **Fungsi bersama** `lib/data/renaksi-pemakai.ts`:
   - pisahkan penghitung nama (`pemakaiNamaRenaksi`) dan tambahkan
     `pemakaiIdRenaksi(tahun, ids)` untuk baris yang dihapus: hitung `iki_rhk.renaksi_id` di
     dokumen DRAFT/FINAL, `rencana_aksi.induk_indikator_id` yang masih menunjuk id itu (anak
     yatim), dan sisa tautan lain yang menyimpan id Renaksi (bila ada).
   - `lib/renaksi/pemakai.ts`: penyusun kalimat MURNI `kalimatPemakai(daftar, jenis)` —
     satu bentuk untuk ganti nama/hapus/salin.
2. **Impor mode `ganti`** (`commitImportRenaksi` / route impor): sesudah commit, bila
   `rencanaGantiNamaImpor` menghasilkan catatan ganti nama, panggil `pemakaiNamaRenaksi` untuk
   tiap catatan dan kembalikan di balasan (`dipakai`), lalu layar menampilkan toast/keterangan
   yang sama dengan Data Entry. Bila mode `ganti` menghapus baris tanpa ganti nama (mis. nama
   entitas hilang), hitung `pemakaiIdRenaksi` atas id yang terhapus dan sebut
   "n kartu IKI masih menaut ke baris yang dihapus — buka dokumen IKI untuk melepas tautannya".
3. **Hapus baris** (`DELETE /api/rencana-aksi`): sebelum/sesudah hapus dalam transaksi, kumpulkan
   id yang akan hilang; sesudah commit hitung `pemakaiIdRenaksi` dan kembalikan di balasan;
   `confirmDialog` atau toast menyebut dampaknya. Penolakan `MASIH_DITUNJUK` yang sudah ada
   tetap berlaku untuk tautan indikator induk; ini melengkapi tautan lintas modul yang tidak
   bisa ditolak.
4. **Salin tahun Renaksi**: balasan salin menyebut "Modul lain (E-Anggaran, PK, IKI) belum
   menarik data tahun {tahunBaru}; tarik lewat menu masing-masing" — kalimat tetap, tanpa
   memeriksa modul (tidak menebak apa yang sudah ditarik).
5. Semua pembacaan sesudah commit; gagal baca tidak menggagalkan operasi.

### Batas

- Tidak ada pencegahan hapus karena tautan luar (keputusan: modul lain memperbaiki lewat
  spanduk/tanda masing-masing). Kalimat hanya memberi tahu.
- Hitungan memakai SQL yang sama dengan Tahap F; tidak ada tabel catatan baru.

### Berkas & uji

| Berkas | Perubahan |
|---|---|
| `lib/data/renaksi-pemakai.ts` | `pemakaiIdRenaksi`, hitungan PK DRAFT (butir 15) |
| `lib/renaksi/pemakai.ts` | `kalimatPemakai` |
| route impor Renaksi, `DELETE /api/rencana-aksi`, route salin tahun | ikut memulangkan `dipakai` |
| layar Data Entry Renaksi | toast/keterangan impor, hapus, salin tahun |
| `scripts/test-renaksi-pemakai.mts` | perluasan untuk impor ganti, hapus, salin tahun |

Nol migrasi.

### Keputusan yang diminta

1. Hapus baris yang masih ditunjuk kartu IKI DRAFT: cukup diberitahukan sesudah terhapus, atau
   minta konfirmasi tambahan di dialog hapus? Usulan: cukup diberitahukan (kartu IKI punya
   spanduk "tidak ada lagi di Renaksi" untuk melepas tautannya).
