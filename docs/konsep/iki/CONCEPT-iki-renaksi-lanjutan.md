# IKI ↔ Renaksi — lanjutan: salin Murni→Perubahan, impor, cakupan, capaian TW

2026-12-17. **Status: dikerjakan 2026-12-17** — butir 9: `lib/iki/cocokkan-impor.ts` + centang "Tautkan ke Renaksi" di `ImportIkiModal.tsx`; butir 10: `lib/iki/cakupan.ts` + `GET /api/iki/cakupan-renaksi` + `CakupanRenaksi.tsx` di beranda IKI; butir 11: `lib/iki/capaian.ts` + `GET /api/iki/capaian-renaksi` + kalimat capaian di kartu RHK editor; uji `test-ide-9-10-11.mts`. Menjawab usulan brainstorming butir 7, 8, 9, 10,
dan 11. **Butir 7 sudah dikerjakan 2026-12-17** (`duplicateDokumen` membawa `renaksi_id` yang
masih sah untuk salinan tahun sama; uji di `test-iki-banding-renaksi.mts` C7). Lanjutan `CONCEPT-renaksi-terhubung.md` Tahap E dan
`CONCEPT-renaksi-tautan-lanjutan.md` §4. Butir 8 (IKI CUSTOM) ada di
`docs/konsep/renaksi/CONCEPT-renaksi-banding-pk-draft-iki-custom.md`.

---

## 7. Salin Murni → Perubahan tahun yang sama memutus `renaksi_id`

### Masalah

`duplicateDokumen` (`lib/data/iki.ts`) selalu menulis `renaksi_id = NULL` dan
`atasan_rhk_id = NULL` pada salinan, dengan alasan "id milik tahun lama, pasti basi". Alasan itu
benar untuk salin **lintas tahun**, tetapi tidak untuk **salin Murni → Perubahan tahun yang
sama**: `rencana_aksi` tahun itu tidak berubah, id baris Renaksi masih sah. Akibatnya dokumen
Perubahan lahir tanpa lencana "Renaksi", tanpa spanduk pembanding, dan saringan "Isi dari
Renaksi" kehilangan konteks — padahal sumbernya sama.

### Usulan

- Di `duplicateDokumen`: bila `tahunTarget === src.tahun` dan varian non-CUSTOM, baca dulu
  `renaksi_id` yang disebut RHK sumber dan **cek keberadaannya** di `rencana_aksi` tahun itu
  (satu kueri `SELECT id FROM rencana_aksi WHERE tahun = ? AND id IN (...)`; L68). Yang ada
  disalin, yang tidak ada menjadi `NULL`. Tahun berbeda tetap `NULL` (perilaku sekarang).
- `atasan_rhk_id` tidak diubah: tetap jejak best-effort, dan `saveDokumen` sudah membuang id yang
  basi. (Bila aturan `renaksi_id` disalin, `atasan_rhk_id` boleh ikut disalin apa adanya dengan
  penyaringan yang sama terhadap `iki_rhk`.)
- Tidak ada layar baru. Sesudah salin, editor Perubahan langsung menampilkan lencana & spanduk
  seperti dokumen Murni.
- CUSTOM tidak punya baris RHK — tidak tersentuh.

### Batas

- Kartu yang di Murni sudah sengaja dilepas tautannya (`renaksi_id NULL`) tetap lepas di
  Perubahan.
- Salin tahun (lintas tahun) tetap `NULL`.

### Uji

Perluas `scripts/test-iki-banding-renaksi.mts`: salin Murni→Perubahan tahun 2099 ber-`renaksi_id`
→ tautan terbawa; id Renaksi yang sudah dihapus → jadi NULL; salin ke tahun lain tetap NULL.

---

## 9. Impor Excel IKI kehilangan tautan Renaksi

### Masalah

`app/(dashboard)/iki/ImportIkiModal.tsx` menulis `renaksi_id: null` untuk semua RHK hasil impor.
Dokumen hasil impor Excel berisi RHK yang sebenarnya sama dengan Renaksi, tetapi tidak tertaut:
tidak ikut spanduk pembanding, tidak ikut hitungan pemakai nama Renaksi (Tahap F), dan tidak
muncul di cakupan (§10).

### Usulan

- Fungsi MURNI baru `cocokkanImporKeRenaksi(groups, renaksiRows)` (di
  `app/(dashboard)/iki/_lib/cocokkan-impor.ts` atau `lib/iki/cocokkan-impor.ts`):
  - kunci = `kunciNamaRenaksi(rhk)` + `rapikanIndikator(indikator).toLowerCase()` — aturan yang
    sama dengan `bandingKartuRenaksi`, supaya cocok/tidaknya konsisten;
  - hanya pasangan **tunggal**: satu RHK impor cocok tepat satu baris Renaksi dan satu baris
    Renaksi dipakai tepat satu RHK impor. Lebih dari satu = tidak ditautkan (tidak menebak);
  - untuk varian STANDAR dicocokkan juga `rhk_intervensi` → RHK atasan (bila atasan tertaut)
    atau RHK entitas; varian DIREKTUR tanpa kolom itu cukup RHK + indikator.
- Di modal impor, sesudah dokumen diparse dan sebelum Simpan: ambil
  `GET /api/iki/import-renaksi?tahun=…&pantau=1` (route baca yang sudah ada), tampilkan ringkasan
  "n dari m RHK cocok dengan Rencana Aksi 2026" + centang **"Tautkan ke Renaksi"** (bawaan
  menyala). Baris yang cocok ditulis `renaksi_id` pada payload `PUT /api/iki/[id]` — server
  sudah memeriksa keberadaan id (L68 `saveDokumen`), tidak perlu endpoint baru.
- Impor varian CUSTOM tidak ditawari (tidak ada RHK).

### Batas

- Ejaan berbeda jauh (singkatan, tanda baca) tidak cocok; orangnya tetap bisa membetulkan lewat
  "Isi dari Renaksi"/editor.
- Tautan hanya ditawarkan untuk baris yang **sudah ada di Renaksi tahun dokumen**; dokumen yang
  diimpor untuk tahun berbeda dari berkas Renaksi tidak cocok.

### Uji

Uji murni `cocokkanImporKeRenaksi`: pasangan tunggal, kembar ditolak, ejaan dinormalisasi,
DIREKTUR tanpa kolom atasan.

---

## 10. Laporan cakupan indikator Renaksi yang belum masuk IKI

### Masalah

Tidak ada satu tempat yang menjawab: "indikator Renaksi mana yang belum dipakai di IKI?" Tiap
kartu IKI menyimpan `renaksi_id`, tetapi arah sebaliknya tidak pernah dilaporkan. Akibatnya
indikator yang belum diturunkan ke pegawai tidak ketahuan sampai ada yang memeriksa manual.

### Usulan

- Fungsi MURNI `cakupanRenaksiIki(renaksiRows, rhkRows)` (`lib/iki/cakupan.ts`): per baris
  indikator Renaksi tahun itu, hitung:
  - `dipakaiDraft`: jumlah kartu di dokumen `DRAFT` dengan `renaksi_id` itu,
  - `dipakaiFinal`: jumlah kartu di dokumen `FINAL`,
  - `dokumenDraft` / `dokumenFinal`: jumlah dokumen berbeda yang memakainya.
- Tampilan: bagian baru **"Dipakai di IKI"** di beranda IKI (`app/(dashboard)/iki/…`), satu
  tabel per tahun: indikator Renaksi (level · entitas · indikator · target) + jumlah pemakai +
  saring **"Belum dipakai"**. Baca-saja; tautan ke dokumen IKI yang memakainya bila ada.
- Route baca `GET /api/iki/cakupan-renaksi?tahun=` — hak cukup akses baca IKI, memakai aturan
  baca Renaksi yang sama dengan `GET /api/iki/import-renaksi` (route IKI sudah boleh membaca
  baris Renaksi tahun itu untuk "Isi dari Renaksi").
- Hanya menyebut indikator (level `tujuan`/`sasaran`/`program`/`kegiatan`/`sub-kegiatan` yang
  punya indikator); baris tanpa indikator dilewati.

### Batas

- CUSTOM tidak punya `renaksi_id` → tidak ikut dhitung (sama dengan Tahap E).
- `renaksi_id` yang menunjuk baris Renaksi yang sudah dihapus dilaporkan terpisah
  ("n tautan ke baris Renaksi yang sudah tidak ada") supaya tidak diam-diam hilang dari total.

### Uji

Uji murni `cakupanRenaksiIki` + bukti route dengan data kotak pasir 2099.

---

## 11. Capaian TW baca-saja di editor IKI

### Masalah

Kartu IKI berisi **target** tahunan & TW, tanpa angka capaian. Angka keuangan/resapan indikator
sudah ada di E-Anggaran lewat `rollupIndikator` (`lib/renaksi/rollup-indikator.ts`: pagu &
realisasi keuangan per indikator Renaksi, mengikuti tautan `induk_indikator_id`). Orang yang
mengisi IKI harus membuka E-Anggaran di jendela lain untuk melihat realisasinya.

### Usulan

- Di kartu RHK ber-`renaksi_id` (editor DRAFT non-CUSTOM), tampilkan **baca-saja** di samping
  target tahunan/TW: "Realisasi keuangan E-Anggaran: Rp … dari pagu Rp … (…%)". Label tegas
  menyebut **keuangan**, bukan capaian kinerja — IKI tetap tidak menyimpan realisasi kerja.
- Data lewat route baca baru `GET /api/iki/capaian-renaksi?tahun=&ids=` yang memanggil jalur
  rekap indikator E-Anggaran yang sudah ada (yang dipakai Cetak/Laporan "Per Indikator
  Renaksi": `hitungRekapIndikator` + `rollupIndikator`), lalu menyaring ke `ids` yang diminta.
  Bila data TW bulanan tersedia di rekap sumber yang sama, rincian per TW boleh ditampilkan di
  tooltip; bila tidak, cukup angka setahun.
- Kartu tanpa `renaksi_id` atau indikator yang belum tertaut di E-Anggaran: tidak menampilkan
  apa pun (tidak "0").
- Gagal memuat = diam (pola pengingat LKJIP) — editor tidak boleh terhambat.
- Tidak ikut tersimpan, tidak ikut cetak/Excel IKI (angka milik modul E-Anggaran; LKJIP menarik
  sendiri dari sumbernya).

### Batas

- Angka E-Anggaran bergantung pada penanda indikator di Master/Rekening; indikator tanpa
  anggaran akan tampil kosong walau Renaksinya punya pagu.
- Bukan realisasi kinerja fisik — bila nanti modul punya realisasi kinerja per TW, sumbernya
  ditambah di sini.

### Berkas & uji

| Berkas | Perubahan |
|---|---|
| `app/api/iki/capaian-renaksi/route.ts` | route baca baru (izin baca IKI + E-Anggaran) |
| `app/(dashboard)/iki/[id]/editor-client.tsx` | angka baca-saja di kartu ber-`renaksi_id` |
| `lib/iki/capaian.ts` | penyaring murni hasil rekap → per `renaksi_id` |
| `scripts/test-iki-capaian-renaksi.mts` | uji murni pemetaan id & kartu tanpa tautan |

Nol migrasi.

### Urutan yang disarankan

7 (kecil) → 9 (kecil–sedang) → 10 (kecil) → 8 (sedang, konsep terpisah) → 11 (sedang, butuh
angka E-Anggaran yang benar).
