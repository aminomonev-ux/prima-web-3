# Banding rinci RHK atasan untuk dokumen IKI bawahan

2026-12-17. **Konsep saja — belum dikerjakan.** Menjawab usulan brainstorming butir 20.
Lanjutan `CONCEPT-iki-custom.md` §11.3 (kaskade dari atasan) dan pemakaian `atasan_stale`
di editor IKI. Nol migrasi.

---

## 20. Masalah

- Dokumen IKI menaut ke dokumen atasan (`atasan_dokumen_id`). Saat atasan menyimpan, server
  menandai `atasan_stale = updated_at dokumen atasan > updated_at dokumen ini`, dan editor
  menampilkan spanduk **"dokumen atasan berubah"** — tanpa rincian kartu mana yang berubah.
- Bawahan harus mencari sendiri: buka dokumen atasan, bandingkan kartu, salin manual (atau
  lewat "Isi dari Atasan" yang mengganti kartu terpilih).
- Varian CUSTOM mengambil RHK atasan lewat peran kolom (`rhkAtasanDariTabel`), dan nasibnya
  sama: tidak tahu bagian mana yang berubah.

## Usulan

### 20.1 Pembanding MURNI `lib/iki/banding-atasan.ts`

- `bandingAtasan(bawahanRhk, atasanRhk)`:
  - Pasangan utama **teks**: `kunciNamaRenaksi(rhk)` + `rapikanIndikator(indikator)` (aturan
    yang sama dengan pembanding Renaksi). `atasan_rhk_id` hanya petunjuk bila masih menunjuk
    baris atasan yang ada — id RHK atasan berganti tiap atasan menyimpan replace-all, jadi
    tidak bisa diandalkan.
  - Hanya pasangan tunggal; kembar/ambigu tidak dinilai dan disebut "n kartu tidak bisa
    dipasangkan".
  - Bandingkan: RHK, Indikator, Cara hitung (`aspek_b`), Target tahunan, Target TW I–IV.
    Kolom Uraian & Target Aksi milik bawahan tidak disentuh.
  - Keluaran: `berubah[]` (kolom lama → baru), `hilang[]` (kartu bawahan yang RHK-nya tidak ada
    lagi di atasan), `baruDiAtasan[]` (RHK atasan yang belum ada di bawahan — untuk grup
    bawahan yang tertaut ke RHK atasan itu).
- Untuk CUSTOM: `bandingAtasanCustom(tabelAtasan, tabelBawahan)` membaca `rhkAtasanDariTabel`
  atasan dan `itemDariTabel` bawahan, memakai kunci yang sama. Penerapnya menulis sel lewat
  peran kolom (sama dengan butir 3).

### 20.2 Layar (editor IKI DRAFT)

- Spanduk amber yang sudah ada tetap, kalimatnya menjadi: "Dokumen atasan berubah: n kartu
  isinya berbeda, m kartu tidak ada lagi di atasan" dengan tombol **Lihat & perbarui** — pola
  `SpandukSelaras` + dialog bercentang seperti Tahap E.
- Dialog:
  - **Samakan dengan atasan** (bawaan) — menimpa kolom pembanding kartu terpilih; Uraian &
    Target Aksi tetap.
  - **Tambah kartu baru dari atasan** — hanya untuk baris yang `rhk_intervensi`-nya cocok
    dengan grup bawahan yang ada (tidak membuat grup baru tanpa diminta).
  - **Biarkan** — tidak ada tautan yang dilepas; spanduk tetap sampai dokumen disimpan
    (`updated_at` bawahan jadi lebih baru → `atasan_stale` padam).
- **Berhenti di form** (L78): yang menulis tetap tombol Simpan halaman; versi/409/audit berlaku.
- Dipanggil saat spanduk tampil (data atasan diambil lewat route baca yang sudah ada,
  `GET /api/iki/import-atasan?dokumen_id=`, atau route detail atasan); gagal memuat = spanduk
  lama tanpa rincian tetap tampil.

## Batas

- Hanya DRAFT; FINAL diam.
- Atasan yang dokumennya tidak tertaut (`atasan_dokumen_id` kosong) tidak punya pembanding.
- Perubahan yang hanya menambah kartu atasan tidak memunculkan spanduk kalau tidak ada kartu
  bawahan yang tertaut ke RHK atasan itu; daftar "baru di atasan" tampil di dialog yang sama.
- Kartu bawahan yang sengaja dibuat berbeda akan selalu terbaca "berbeda" sampai teksnya
  disunting atau kartunya tidak lagi berpasangan — tidak ada status "sudah dibaca".

## Berkas & uji

| Berkas | Perubahan |
|---|---|
| `lib/iki/banding-atasan.ts` | baru — pembanding & penerap MURNI (STANDAR/DIREKTUR; CUSTOM tahap 2) |
| `app/(dashboard)/iki/[id]/editor-client.tsx` | spanduk + dialog |
| `scripts/test-iki-banding-atasan.mts` | uji murni: pasangan teks, `atasan_rhk_id` basi, kartu baru, CUSTOM |

Nol migrasi.

## Keputusan yang diminta

1. Kartu baru di atasan ditawarkan untuk ditambahkan ke bawahan, atau hanya diberitahukan?
   Usulan: ditawarkan dengan centang, hanya untuk RHK atasan yang cocok dengan grup bawahan
   yang ada.
2. Varian CUSTOM ikut di tahap pertama atau menyusul sesudah pembanding Renaksi CUSTOM
   (butir 3)? Usulan: menyusul, supaya tahap pertama memakai kartu RHK biasa.

## Status pelaksanaan (2026-12-17)

Tahap pertama selesai (STANDAR/DIREKTUR; CUSTOM menyusul sesuai keputusan): pembanding & penerap
murni `lib/iki/banding-atasan.ts`, `getRhkAtasan` ikut membaca target TW (satu kueri), editor IKI
DRAFT menampilkan spanduk amber berisi kalimat rincian + dialog centang (samakan kartu, tambah
kartu baru yang cocok grup bawahan) yang berhenti di form (L78); spanduk lama tetap jadi cadangan
bila rincian gagal dimuat. Uji `scripts/test-iki-banding-atasan.mts`.
