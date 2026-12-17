# Pembanding Renaksi untuk dokumen PK DRAFT dan IKI varian CUSTOM

2026-12-17. **Status: dikerjakan 2026-12-17** — `lib/iki/banding-renaksi-custom.ts` (banding + terapkan di tempat) + spanduk/dialog di editor IKI CUSTOM (`editor-client.tsx`); uji `test-iki-banding-renaksi-custom.mts`. Bagian PK DRAFT mengikuti butir 12 yang sudah selesai. Menjawab usulan brainstorming butir 3.
Lanjutan `CONCEPT-renaksi-terhubung.md` Tahap D (Master PK) dan Tahap E (IKI non-CUSTOM).
Rincian bagian PK DRAFT → Master & Penarikan ada di
`docs/konsep/pk/CONCEPT-pk-draft-selaras.md` (butir 12); berkas ini merinci IKI CUSTOM dan
menyebut bagian PK DRAFT yang sama.

---

## 3a. IKI varian CUSTOM belum ikut pembanding Renaksi

### Masalah

Tahap E memantau dokumen IKI DRAFT non-CUSTOM lewat `renaksi_id` per kartu
(`app/(dashboard)/iki/_lib/banding-renaksi.ts`, `bandingKartuRenaksi`). Untuk varian CUSTOM
editor mematikan pantauan (`pantauRenaksi = !readOnly && !isCustom`), padahal "Isi dari Renaksi"
juga tersedia di CUSTOM — lewat panel peran kolom dan `isiDariImpor` (`lib/iki/peran.ts`).
Begitu Renaksi berubah, tabel CUSTOM tidak memberi tahu apa pun.

Yang berbeda dari STANDAR: CUSTOM **tidak menyimpan `renaksi_id` per baris** — isinya sel bebas
`tabel_custom`. Jadi pasangan tidak bisa lewat id.

### Usulan

Pembanding MURNI baru `lib/iki/banding-renaksi-custom.ts`:

1. Baca isi tabel lewat pembaca yang sudah ada: `itemDariTabel({ rows, headerRows, kolomNomor,
   gaya, peran })` → daftar `ItemTabel` (baris, RHK atasan, RHK, indikator, cara hitung, target
   tahunan, TW).
2. Pasangkan tiap butir dengan baris Renaksi tahun itu memakai kunci yang sama dengan
   `bandingKartuRenaksi`:
   - kunci utama: `kunciNamaRenaksi(rhk)` + `rapikanIndikator(indikator).toLowerCase()`;
   - bila ada beberapa baris Renaksi berkunci sama, cocokkan juga entitas/induk (bila kolom
     entitas ada di peran/tabel) — bila tetap lebih dari satu, **tidak dibandingkan** (disebut
     "n butir tidak bisa dipasangkan", tidak menebak).
3. Bandingkan kolom yang sama dengan STANDAR: RHK, Indikator, Cara hitung, Target tahunan,
   Target TW I–IV. Uraian/Target Aksi tetap milik pegawai.
4. Layar: spanduk amber yang sama (`SpandukSelaras`) di atas tabel editor CUSTOM —
   "Rencana Aksi 2026 berubah: n baris isinya berbeda" + tombol Lihat & perbarui. Dialog
   bercentang: **Samakan dengan Renaksi** (menulis ulang sel lewat peran kolom) atau
   **biarkan** (tidak ada tautan untuk dilepas — pengingat berhenti sendiri begitu teksnya
   disunting tangan).
5. Penerap MURNI `terapkanBandingTabelCustom(tabel, banding, pilih)`: menulis lewat
   `isiDariImpor`-nya sendiri per butir, menghormati tata letak `mendatar` (1 baris per butir)
   dan `menurun` (blok 4 baris: sel target TW di baris TW yang cocok). **Berhenti di form**;
   Simpan tetap tombol halaman, versi/audit editor tetap berlaku.
6. Hanya DRAFT; FINAL diam (keputusan pemilik Tahap E).

### Batas

- Tidak ada kolom/tautan baru di DB — pasangan dihitung ulang tiap pantauan dari teks. Teks yang
  disunting tangan dianggap tidak cocok lagi (pengingat berhenti untuk butir itu).
- Butir tanpa kolom peran yang lengkap (mis. kolom Indikator belum ditandai) tidak dibandingkan;
  layar menyebut peran yang belum ditandai.
- Bila nanti diputuskan CUSTOM punya tautan per baris (peta `renaksi_id` di samping baris), itu
  konsep lain dan menghapus tebakan teks ini.

### Berkas & uji

| Berkas | Perubahan |
|---|---|
| `lib/iki/banding-renaksi-custom.ts` | baru — pembanding & penerap MURNI |
| `app/(dashboard)/iki/[id]/editor-client.tsx` | `pantauRenaksi` menyala untuk CUSTOM; spanduk + dialog |
| `app/api/iki/import-renaksi/route.ts` | tidak berubah (`pantau=1` sudah ada) |
| `scripts/test-iki-banding-renaksi-custom.mts` | uji murni: mendatar/menurun, senama ambigu, terapkan berhenti di form |

Nol migrasi.

---

## 3b. Dokumen PK DRAFT

Bagian PK dirinci di `docs/konsep/pk/CONCEPT-pk-draft-selaras.md`: dokumen PK DRAFT
mendapat pembanding lampiran terhadap Renaksi (dan Master PK) dengan aturan pasangan lewat
nama/isi seperti Master Sasaran — berhenti di form, FINAL diam. Ringkasnya sama dengan pola
Tahap D yang sudah ada; tidak ada pasangan lewat id karena `pk_dokumen_lampiran` tidak menyimpan
`renaksi_id`.

### Keputusan yang diminta

1. IKI CUSTOM: tautan baru per baris atau pembanding teks dulu? Usulan: teks dulu (nol migrasi).
2. Butir ambigu (dua baris Renaksi berkunci sama): diam atau tampilkan "tidak bisa dipasangkan"?
   Usulan: tampilkan sekali di dialog sebagai keterangan, bukan spanduk.
