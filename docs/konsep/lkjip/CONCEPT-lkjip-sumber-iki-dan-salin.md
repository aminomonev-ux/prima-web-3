# LKJIP — sumber tabel dari IKI dan tombol Salin ke LKJIP di PK & IKI

2026-12-17. **Konsep saja — belum dikerjakan.** Menjawab usulan brainstorming butir 1 dan 2.
Lanjutan `CONCEPT-lkjip-tabel-dari-modul.md` (Salin ke LKJIP) dan `lib/lkjip/sumber/index.ts`
(daftar sumber tabel tertaut). Nol migrasi.

---

## 1. Sumber LKJIP dari IKI (`sumber: 'iki'`)

### 1.1 Masalah

LKJIP sudah bisa menarik tabel & angka dari E-Anggaran (Rekap, Laporan, Detail), Renaksi (Cetak,
RAB), BLUD Realisasi, dan PK FINAL. **IKI belum punya sumber** — untuk tabel capaian kinerja
individu orang harus menyalin manual, padahal angkanya sudah ada di modul IKI per pegawai.

### 1.2 Usulan

Berkas baru `lib/lkjip/sumber/iki.ts` mengikuti pola `sumber/pk.ts` (satu tabel = satu dokumen
yang dipilih ulang tiap Perbarui lewat setelan, bukan id mati):

| Setelan | Isi |
|---|---|
| `tahun` | tahun dokumen IKI |
| `nip`, `jabatan` | pemilik dokumen |
| `jenis` | `MURNI` / `PERUBAHAN` |
| `status` | `FINAL` (bawaan) / `DRAFT` |
| `varian` | `STANDAR` / `DIREKTUR` (dipilih dari dokumennya) |

- Tarik lewat route baca yang sudah ada (`GET /api/iki/[id]`, daftar dari `GET /api/iki?tahun=`),
  sehingga **hak akses mengikuti layar IKI**: pengguna yang tidak boleh membuka dokumen itu
  mendapat galat tarik yang sama seperti sumber PK.
- Kolom: No · RHK Atasan (`rhk_intervensi`) · RHK · Aspek / Cara hitung (`aspek_b`) · Indikator ·
  Target Tahunan · TW I–TW IV (`target_tw`). Kolom uraian & target aksi pegawai tidak ditarik
  bawaan; tersedia sebagai kolom opsional bila diminta.
- Bila dokumen DRAFT yang ditarik, `catatan` menyebut "Dokumen IKI masih DRAFT — angkanya bisa
  berubah"; dokumen FINAL tanpa catatan.
- `URUTAN_SUMBER` menambah `'iki'`; label "IKI · Indikator Kinerja Individu".

### 1.3 Batas

- **Varian CUSTOM tidak didukung** di tahap ini: isinya tabel bebas yang baru bermakna lewat
  peran kolom. Bila perlu, sumber membaca `itemDariTabel` (lihat `docs/konsep/iki/CONCEPT-iki-custom.md`)
  memakai peran tersimpan — tahap tersendiri.
- Angka **capaian/realisasi** tidak diambil (IKI hanya menyimpan target). Itu bahan konsep
  capaian TW (butir 11), bukan sumber LKJIP.

### 1.4 Berkas & uji

| Berkas | Perubahan |
|---|---|
| `lib/lkjip/sumber/iki.ts` | baru — setelan, tarik, kolom, kolomBawaan |
| `lib/lkjip/sumber/index.ts` | satu entri `'iki'` + `URUTAN_SUMBER` |
| `lib/lkjip/schemas.ts` | id sumber baru ikut daftar |

Uji baru `scripts/test-lkjip-sumber-iki.mts`: setelan baku, tarik dokumen STANDAR/DIREKTUR,
kolom & bawaan, dokumen DRAFT memberi catatan, penolakan hak akses diteruskan sebagai pesan.

---

## 2. Tombol Salin ke LKJIP di layar PK dan IKI

### 2.1 Masalah

Tombol **Salin ke LKJIP** baru ada di empat tabel E-Anggaran dan Cetak Renaksi. Dari PK dan IKI
tabelnya harus diketik ulang di LKJIP.

### 2.2 Usulan

- Tambah penyusun salinan di `lib/lkjip/salinan-modul.ts`:
  - `salinanPk(setelan)`: tabel lampiran atau anggaran dokumen PK yang sedang dibuka (identitas
    dokumen sama dengan `sumber/pk.ts`: tahun, pihak `unit_pertama`, versi, tampilan). Penempel
    menarik ulang lewat sumber `pk` yang sudah ada, jadi angka di LKJIP tetap tertaut.
  - `salinanIki(setelan)`: memakai sumber `iki` (§1) dan dokumen IKI yang sedang dibuka.
- Letak tombol (`<SalinKeLkjip salinan={…} />`):
  - **PK**: halaman dokumen/pratinjau Form (tampilan sasaran & anggaran), sama seperti Cetak
    E-Anggaran. Dokumen DRAFT boleh disalin; catatan salinan menyebut status dokumen.
  - **IKI**: layar cetak/unduh IKI, bukan editor (editor penuh isian). Varian CUSTOM tidak punya
    tabel sumber — tombol tidak muncul.
- Tombol memakai komponen yang sama (`components/lkjip/SalinKeLkjip.tsx`) → Ctrl+V di LKJIP
  tetap menawarkan **Tempel tertaut / Tempel biasa**, dan angka ditarik ulang dengan hak akses
  penempel (pola lama, tidak ada papan klip yang dipercaya).

### 2.3 Batas

- Tidak menempel langsung ke dokumen LKJIP — tetap lewat editor LKJIP dan tombol Simpan (L78).
- Dokumen PK yang belum FINAL atau IKI DRAFT: bila penempel tidak berhak membacanya saat Perbarui,
  bloknya melapor gagal seperti sumber lain.

### 2.4 Berkas & uji

| Berkas | Perubahan |
|---|---|
| `lib/lkjip/salinan-modul.ts` | `salinanPk`, `salinanIki` |
| layar dokumen PK (`app/(dashboard)/perjanjian-kinerja/...`) | tombol Salin ke LKJIP |
| layar cetak IKI (`app/(dashboard)/iki/...`) | tombol Salin ke LKJIP |
| `scripts/test-lkjip-tabel-dari-modul.mts` | pemeriksaan salinan PK & IKI + tempel tertaut |

### 2.5 Keputusan yang diminta

1. IKI varian CUSTOM ikut jadi sumber (butuh pengaturan peran kolom) atau ditunda? Usulan: tunda.
2. Sumber IKI menawarkan kolom Uraian & Target Aksi sebagai kolom opsional? Usulan: ya, tidak
   masuk pemetaan bawaan.
