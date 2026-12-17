# Halaman "Keselarasan Renaksi ↔ IKI ↔ PK"

2026-12-17. **Status: dikerjakan 2026-12-17** — `lib/renaksi/keselarasan.ts` (`susunKeselarasan`), `lib/data/keselarasan-server.ts`, `GET /api/rencana-aksi/keselarasan`, halaman `/rencana-aksi/keselarasan` (`keselarasan-client.tsx`). Menjawab usulan brainstorming butir 17.
Merangkum pembanding yang sudah ada: `CONCEPT-renaksi-terhubung.md` Tahap C/D/E,
`docs/konsep/iki/CONCEPT-iki-renaksi-lanjutan.md` §10 (cakupan), `docs/konsep/pk/CONCEPT-pk-draft-selaras.md`.
Nol migrasi.

---

## 17. Masalah

Status keselarasan antara Renaksi, IKI, dan PK tersebar:

- Renaksi: toast pemakai nama + spanduk di Master E-Anggaran/PK, spanduk di dokumen IKI DRAFT
  (Tahap E), spanduk di Master PK (Tahap D);
- IKI: kartu berlencana "Renaksi" per dokumen;
- PK: kotak "Asal di Rencana Aksi" di form lampiran (tampilan).

Tidak ada satu layar yang menjawab pertanyaan pimpinan/operator: "untuk tahun ini, indikator
Renaksi mana yang sudah turun ke IKI dan PK, mana yang belum, dan di mana yang berbeda angka?"
Orangnya harus membuka modul satu per satu.

## Usulan

Halaman baca-saja satu tahun di modul Renaksi (atau menu tersendiri — lihat keputusan 1),
mis. `/rencana-aksi/keselarasan?tahun=2026` (nama menu: **Keselarasan Renaksi · IKI · PK**)
dengan tiga bagian yang memakai pembanding yang **sudah ada**, bukan aturan baru:

1. **Cakupan IKI** — `cakupanRenaksiIki(renaksiRows, rhkRows)` (butir 10): per indikator
   Renaksi, jumlah kartu IKI di dokumen DRAFT/FINAL + dokumen yang memakai. Saring "belum
   dipakai di IKI".
2. **Cakupan PK** — baris Master PK yang ber-asal/berpasangan dengan Renaksi (aturannya sama
   dengan `lib/pk/selaras-renaksi.ts`: Master Program lewat `bandingRenaksi`, Master Sasaran
   lewat `susunSasaranRenaksi`) dan lampiran PK DRAFT yang berpasangan (butir 12). Per indikator
   Renaksi: ada di Master? ada di dokumen PK? DRAFT/FINAL? Saring "belum ada di PK".
3. **Perbedaan angka** — mengambil hasil pembanding yang sama: indikator/target/satuan Renaksi
   vs kartu IKI bertaut (`bandingKartuRenaksi`) dan vs Master/lampiran PK
   (`selarasSasaranPk` / `banding-lampiran`). Hanya baris yang **berbeda** yang ditampilkan,
   dengan tautan ke dokumen/layar perbaikannya. Tidak ada tombol terapkan di halaman ini.

Ringkasan atas: "Indikator Renaksi 2026: 47 · dipakai IKI: 12 · di PK: 20 · belum ke IKI: 35 ·
belum ke PK: 27 · angka berbeda: 4". Tiap angka bisa diklik untuk menyaring baris.

### Hak akses

Halaman menggabungkan tiga modul. Agar tidak membocorkan isi modul yang tidak boleh dibaca:

- Route `GET /api/rencana-aksi/keselarasan?tahun=` memeriksa hak **baca Renaksi** (sama dengan
  layar Renaksi).
- Bagian IKI hanya diisi bila pengguna punya izin baca IKI; bagian PK hanya bila punya izin baca
  PK. Bagian yang tidak boleh dibaca ditampilkan sebagai kartu "Anda tidak punya akses ke modul
  IKI/PK" (bukan angka nol — nol berarti data tidak ada).
- Daftar tautan "buka dokumen" tetap melewati pagar halaman masing-masing.

### Fungsi MURNI

`lib/renaksi/keselarasan.ts`:

- `susunKeselarasan({ renaksi, iki, pkMaster, pkDraft })` → baris per indikator Renaksi:
  `{ id, level, entitas, indikator, target, iki: { draft, final, dokumen }, pk: { master,
  lampiranDraft, final }, beda: 'iki' | 'pk' | null }`.
- Semua masukan sudah berupa daftar baris yang dibaca route (tidak membaca DB sendiri), supaya
  mudah diuji dan aturan pembanding tetap satu sumber (`bandingKartuRenaksi`, `susunSasaranRenaksi`,
  `cakupanRenaksiIki`).

### Beban

Satu tahun Renaksi puluhan baris indikator; IKI bisa ratusan kartu, PK puluhan baris. Semua
dibaca sekali per halaman dan dihitung di memori. Tanpa polling; tombol "Muat ulang" biasa.

## Batas

- Hanya tahun yang dipilih; tidak ada perbandingan antar tahun.
- IKI CUSTOM tidak punya `renaksi_id` → tidak ikut terhitung (sama dengan Tahap E).
- PK dihitung lewat Master + lampiran DRAFT berpasangan nama; ejaan berbeda tidak berpasangan
  dan tampil sebagai "belum ada", bukan "berbeda".
- Halaman tidak memperbaiki apa pun; semua perbaikan lewat spanduk/tombol di modul masing-masing
  (L78 — berhenti di form).

## Berkas & uji

| Berkas | Perubahan |
|---|---|
| `lib/renaksi/keselarasan.ts` | baru — penyusun MURNI |
| `app/api/rencana-aksi/keselarasan/route.ts` | route baca baru, izin per modul |
| `app/(dashboard)/rencana-aksi/keselarasan/page.tsx` + klien | halaman, saringan, kartu ringkasan |
| `scripts/test-renaksi-keselarasan.mts` | uji murni: pemakaian ganda, senama di induk lain, bagian tanpa akses |
| menu (registry akses) | bila jadi menu sendiri: satu entri baru, hak baca Renaksi |

## Keputusan yang diminta

1. Halaman jadi **menu tersendiri** atau **tab di dalam Renaksi**? Usulan: tab di dalam modul
   Renaksi dulu (tidak menambah entri menu & hak akses baru).
2. Angka perbedaan target: ditampilkan per indikator di bagian 3 (usulan) atau cukup lewat
   tautan ke spanduk modul? Usulan: tampil di sini karena tujuannya satu layar.
3. Nama "dipakai IKI" menghitung dokumen DRAFT atau hanya FINAL? Usulan: keduanya, dipisah
   angka DRAFT/FINAL seperti di cakupan §10.
