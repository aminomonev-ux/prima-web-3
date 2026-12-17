# Lencana angka "Data Modul Basi" di menu LKJIP

2026-12-17. **Status: dikerjakan 2026-12-17** — `GET /api/lkjip/basi/ringkas`, lencana angka di kartu menu LKJIP (`menu-client.tsx`), tombol "Data Modul Basi" di beranda LKJIP. Menjawab usulan brainstorming butir 23.
Lanjutan `CONCEPT-lkjip-basi-dan-templat.md` §4 (halaman Data Modul Basi) dan
`CONCEPT-lkjip-pengingat-modul.md`. Nol migrasi.

---

## 23. Masalah

Halaman Data Modul Basi (butir 4) hanya membantu kalau orang membukanya. Tidak ada tanda di
navigasi bahwa ada dokumen LKJIP yang tabelnya sudah usang. Pola angka di sidebar sudah ada
di E-Anggaran (spanduk Master/Rekening), jadi pengguna terbiasa.

## Usulan

- Lencana angka kecil di butir menu **LKJIP** (komponen shell/`Sidebar` yang sama dengan angka
  E-Anggaran): jumlah **dokumen** LKJIP yang punya minimal satu blok berstatus `berubah`.
  Angka 0 = lencana tidak tampil.
- Sumber angka: route baca `GET /api/lkjip/basi/ringkas?tahun=` (memakai mesin yang sama
  dengan halaman butir 4: `kumpulkanTabelTertaut` + `kumpulkanNarasiTertaut` + `periksaSemua`
  dengan `penarikBersama` per dokumen).
- **Disimpan singkat (cache)**: hasil per pengguna × tahun disimpan di memori proses ±15
  menit (`lib/lkjip/basi-cache.ts`); sesudah itu dihitung ulang saat menu dimuat. Cache
  dibersihkan setiap mutasi blok/dokumen/versi LKJIP sehingga lencana langsung segar sesudah
  Perbarui, tambah, atau hapus blok. Tanpa polling.
- Sumber angka memakai mesin yang sama dengan halaman butir 4: **semua** dokumen tahun itu yang
  punya blok tertaut/angka tertaut diperiksa (tanpa batas 15); blok `gagal` tidak dihitung. Bila
  pemeriksaan tidak bisa jalan (tanpa tahun, tanpa dokumen, galat) → angka tidak tampil (diam),
  bukan 0 yang menyesatkan.
- Tahun yang dipakai: tahun berjalan menurut WIB (`tanggalHariIniWIB`), sama dengan bawaan
  halaman butir 4; halaman itu juga menerima `?tahun=` untuk tautan langsung.

## Batas

- Angka dihitung dengan hak akses pengguna yang membuka; pengguna dengan akses LKJIP terbatas
  mendapat angka lebih kecil (bukan bocor).
- Pemeriksaan tetap membaca sumber tiap 15 menit per pengguna; jumlah pengguna LKJIP
  bersamaan kecil (intranet), dan `penarikBersama` menekan tarikan ganda. Bila nanti terasa
  berat, cache bisa dipindah ke Redis — tidak di tahap ini.
- Bukan pengingat real-time; perubahan sumber terlihat paling cepat sesudah cache habis.

## Berkas & uji

| Berkas | Perubahan |
|---|---|
| `app/api/lkjip/basi/ringkas/route.ts` | route baca angka ringkas + cache memori |
| `lib/lkjip/basi-cache.ts` | cache lencana + pembersih saat isi LKJIP berubah |
| komponen menu/sidebar LKJIP | lencana angka (pola angka E-Anggaran) |
| `scripts/test-lkjip-basi.mts` | uji cache, tahun URL/WIB, tanpa batas 15, pembersihan cache |

Nol migrasi.

## Keputusan yang diminta

1. Lencana menghitung **dokumen** basi (usulan) atau jumlah **blok** basi? Usulan: dokumen —
   angka kecil lebih mudah dibaca.
2. Cache 15 menit per pengguna per tahun boleh? Usulan: ya.
