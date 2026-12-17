# Sumber LKJIP "IKI · Rekap per Unit"

2026-12-17. **Konsep saja — belum dikerjakan.** Menjawab usulan brainstorming butir 21.
Melengkapi konsep butir 1 (`CONCEPT-lkjip-sumber-iki-dan-salin.md`: satu tabel = satu dokumen
IKI). Nol migrasi.

---

## 21. Masalah

Sumber IKI di butir 1 memilih **satu dokumen satu pegawai**. LKJIP sering membutuhkan tabel
semua pegawai satu unit/OPD sekaligus (capaian kinerja individu per unit). Memilih dokumen satu
per satu tidak realistis: 30 pegawai = 30 tabel.

## Usulan

### 21.1 Sumber baru `iki-rekap`

Entri baru di `lib/lkjip/sumber/index.ts` (bukan menumpuk setelan di sumber `iki` supaya
pilihannya sederhana):

| Setelan | Isi |
|---|---|
| `tahun` | tahun dokumen IKI |
| `opd` | saringan unit/OPD ('' = semua) |
| `varian` | `STANDAR` / `DIREKTUR` ('' = semua) |
| `jenis` | `MURNI` / `PERUBAHAN` / `''` (semua) |
| `status` | `FINAL` (bawaan) / `DRAFT` / `''` (semua) |

Kolom bawaan: No · Nama · NIP · Jabatan · RHK · Indikator · Target Tahunan · TW I–IV.
Kolom opsional: Cara hitung, RHK Atasan. Satu baris = satu kartu RHK; identitas pegawai
diulang per baris (pola tabel datar Renaksi), dengan opsi gabung sama (`gabungSama`) bila
diperlukan.

### 21.2 Route baca `GET /api/iki/rekap?tahun=&opd=&varian=&jenis=&status=`

- Mengembalikan baris rekap (dokumen + kartu RHK, tanpa triwulan terpisah bila tidak perlu) —
  satu panggilan, bukan N panggilan `GET /api/iki/[id]`.
- Hak: pengguna harus punya akses baca IKI; daftar dokumen mengikuti aturan yang sama dengan
  `GET /api/iki?tahun=` (termasuk pembatasan dokumen yang boleh dilihat). Cakupan IKI memang
  terbuka bagi pemegang akses IKI (keputusan `CONCEPT-iki.md`: NIP terbaca semua pemegang
  akses IKI), jadi tidak ada penyaring kepemilikan baru.
- Batas baris: maks. 1000 baris; bila lebih, `catatan` menyebut "hanya 1000 baris pertama —
  persempit OPD/varian". Varian CUSTOM dilewati dan disebutkan di catatan.

### 21.3 Tampilan

- Sumber muncul di modal Tautan LKJIP bersama sumber lain; label "IKI · Rekap per Unit".
- `Salin ke LKJIP` dari layar rekap IKI (bila layar rekap dibuat terpisah — lihat keputusan)
  memakai sumber ini; tanpa itu cukup Tempel dari Modul.

## Batas

- CUSTOM tidak ikut (tabel bebas, tidak punya baris RHK yang seragam).
- Angka capaian/realisasi tidak ada di IKI — hanya target (sama dengan butir 1).
- Dokumen DRAFT yang ditarik bisa berubah; catatan sumber menyebut status yang dipilih.

## Berkas & uji

| Berkas | Perubahan |
|---|---|
| `lib/lkjip/sumber/iki-rekap.ts` | baru — setelan, tarik, kolom |
| `lib/lkjip/sumber/index.ts` | entri `'iki-rekap'` + `URUTAN_SUMBER` |
| `app/api/iki/rekap/route.ts` | route baca rekap |
| `scripts/test-lkjip-sumber-iki-rekap.mts` | uji murni penyusunan baris + batas 1000 + CUSTOM dilewati |

Nol migrasi.

## Keputusan yang diminta

1. Kolom identitas pegawai (Nama, NIP, Jabatan) ikut kolom bawaan? Usulan: ya.
2. Status dokumen bawaan `FINAL` saja (bisa diubah), atau semua status tanpa pilihan?
   Usulan: setelan dengan bawaan `FINAL`.
