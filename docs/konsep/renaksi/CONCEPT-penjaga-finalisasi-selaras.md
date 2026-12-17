# Penjaga sebelum Finalisasi: dokumen belum selaras dengan sumbernya

2026-12-17. **Konsep saja — belum dikerjakan.** Menjawab usulan brainstorming butir 18.
**Sebagian dikerjakan 2026-12-17**: IKI (dialog peringatan + audit `IKI_FINALIZE`); LKJIP
ternyata sudah memeriksa data modul basi di panel Kesiapan (`jalankanKesiapan` di editor);
bagian PK selesai 2026-12-17 menyusul butir 12 (`lib/pk/banding-lampiran.ts`): dialog Finalisasi
menyebut baris/target berbeda dari Renaksi & Master, audit `PK_DOKUMEN_FINALIZE` mencatat
`n baris berbeda dari Renaksi, m dari Master`.

> **Status pelaksanaan:** IKI, PK, dan LKJIP (sudah ada di `jalankanKesiapan`) selesai. Bagian
> LKJIP butir 18.3 tidak perlu kode baru.
Lanjutan butir 3 (IKI CUSTOM), 12 (PK DRAFT), 4 (LKJIP data basi). Nol migrasi.

---

## 18. Masalah

Pembanding sumber (Renaksi, Master PK, data modul LKJIP) hanya tampil sebagai spanduk saat
dokumen dibuka dalam status DRAFT:

- **IKI**: `handleFinalize` (`app/(dashboard)/iki/[id]/editor-client.tsx`) hanya membawa
  `targetWarnings` ke dialog konfirmasi. Bila `bandingRa` masih berisi perbedaan, finalisasi
  tetap jalan tanpa menyebutnya.
- **PK**: `handleFinalize` (`app/(dashboard)/perjanjian-kinerja/form/form-client.tsx`) hanya
  bertanya "finalisasi akan generate Word dan mengunci dokumen". Bila lampiran masih berbeda
  dari Renaksi/Master (butir 12), tidak ada peringatan.
- **LKJIP**: `periksaKesiapan` (`lib/lkjip/kesiapan.ts`) memeriksa bagian kosong, tabel tanpa
  judul, sel rumus galat, rujukan putus, grafik basi — **tidak** memeriksa hasil
  `periksaSemua` (data modul berubah). Dokumen bisa difinalisasi dengan tabel yang angkanya
  sudah usang.

Dokumen FINAL terkunci; sesudah finalisasi perbedaan itu tidak bisa dibetulkan lagi tanpa
membuka kunci.

## Usulan

Semua peringatan **lunak** (tidak memblokir) — kadang perbedaan memang disengaja — tetapi
disebut jelas di dialog sebelum dokumen dikunci. Memakai pembanding yang sudah ada; tidak ada
aturan baru.

### 18.1 IKI

- Di `handleFinalize`, sesudah auto-save: hitung `bandingKartuRenaksi(doc.rhk, renaksiKini.rows)`
  (atau pembanding CUSTOM butir 3 bila varian CUSTOM). Bila ada perubahan/hilang, tambahkan ke
  pesan dialog: "n kartu isinya berbeda dari Rencana Aksi 2026, m kartu barisnya sudah tidak
  ada" + daftar judul kartu (maks. 5).
- Tombol dialog tetap satu (`confirmDialog` danger, "Lanjutkan"); kalau bisa, tombol kedua
  "Batal, perbaiki dulu" — `confirmDialog` yang ada hanya punya OK/Batal, jadi Batal = kembali ke
  editor.
- Server `POST /api/iki/[id]/finalize`: menghitung ulang jumlah kartu berbeda dari dokumen
  tersimpan + Renaksi tahun itu (baca saja, di luar transaksi kunci), lalu menuliskannya di
  detail audit `IKI_FINALIZE` ("n kartu berbeda dari Renaksi"). Tidak menolak.
- Dokumen tanpa Renaksi/tanpa kartu bertaut: hitungan nol.

### 18.2 PK

- `handleFinalize`: panggil pembanding lampiran (butir 12, `lib/pk/banding-lampiran.ts`) atas
  isi layar; bila ada baris berbeda dari Renaksi/Master atau target berbeda, sebut di pesan
  dialog (jumlah + daftar singkat).
- Server `POST /api/perjanjian-kinerja/dokumen/[id]/finalize`: hitung ulang dari dokumen
  tersimpan + Renaksi/Master, catat di audit `PK_FINALIZE` ("n baris berbeda"). Tidak menolak.
  (Pembanding murni dipanggil di dalam route; tidak menambah endpoint.)

### 18.3 LKJIP

- Panel Finalisasi LKJIP memakai hasil `periksaSemua` yang sudah dimuat saat dokumen dibuka
  (tidak menarik ulang saat finalisasi) dan menambahkan temuan baru: "n blok data modulnya sudah
  berubah — Perbarui dulu sebelum finalisasi" dengan daftar blok (pola `TemuanKesiapan` di
  `lib/lkjip/kesiapan.ts`, kode `data-modul-basi`).
- Bila hasil pemeriksaan belum ada (dokumen baru dibuka di layar yang sama), panel menawarkan
  tombol "Periksa data modul" — tidak memeriksa otomatis yang berat.
- Route finalisasi LKJIP tidak menarik sumber (tidak bisa menjamin hak akses modul sumber di
  dalam route finalisasi tanpa meniru layar); cukup peringatan di layar.
- Blok yang gagal ditarik (mis. tidak punya akses modul sumber) tidak dihitung, sama dengan
  diamnya lencana blok.

## Batas

- Peringatan hanya muncul bila pengguna yang membuka punya akses ke modul sumber. Itu disengaja:
  tarikan memakai haknya, dan tidak boleh membocorkan angka modul yang tidak boleh dibaca.
- Bukan pagar (tidak menolak finalisasi). Bila nanti diputuskan memblokir, cukup ubah route
  finalisasi IKI/PK menjadi 409 saat hitungan > 0 — keputusan terbuka di bawah.
- PK FINAL tetap tidak dipantau sesudah finalisasi (keputusan Tahap D); ini hanya gerbang saat
  mengunci.

## Berkas & uji

| Berkas | Perubahan |
|---|---|
| `app/(dashboard)/iki/[id]/editor-client.tsx` + `app/api/iki/[id]/finalize/route.ts` | peringatan di dialog + audit |
| `app/(dashboard)/perjanjian-kinerja/form/form-client.tsx` + `app/api/perjanjian-kinerja/dokumen/[id]/finalize/route.ts` | idem |
| panel Finalisasi LKJIP (`app/(dashboard)/lkjip/[id]/...`) | temuan `data-modul-basi` dari hasil `periksaSemua` |
| `scripts/test-gerbang-finalisasi.mts` | uji murni: jumlah temuan, tanpa akses = nol, audit menyebut angka |

## Keputusan yang diminta

1. Bila masih berbeda, finalisasi tetap boleh (peringatan saja) atau wajib sama dulu? Usulan:
   tetap boleh dengan peringatan — perbedaan bisa disengaja dan tidak boleh memblokir.
2. IKI CUSTOM ikut gerbang sejak awal (butuh pembanding butir 3) atau STANDAR/DIREKTUR dulu?
   Usulan: ikut bila butir 3 sudah dikerjakan; kalau belum, CUSTOM dilewati.
