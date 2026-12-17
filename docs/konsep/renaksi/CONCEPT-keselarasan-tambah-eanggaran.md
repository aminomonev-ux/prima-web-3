# Halaman Keselarasan: tambah E-Anggaran dan unduh Excel

2026-12-17. **Status: dikerjakan 2026-12-17** — masukan `eanggaran` + ringkasan belum beranggaran/tertaut di `susunKeselarasan`; tab E-Anggaran di `/rencana-aksi/keselarasan`; unduh Excel `GET /api/rencana-aksi/keselarasan/excel`. Menjawab usulan brainstorming butir 22.
Lanjutan `CONCEPT-keselarasan-renaksi-iki-pk.md` (butir 17). Nol migrasi.

---

## 22. Masalah

- Halaman Keselarasan (butir 17) baru mencakup Renaksi ↔ IKI ↔ PK. **E-Anggaran** adalah
  pemakai Renaksi terbesar — pagu & realisasi per indikator sudah digulung di
  `lib/renaksi/rollup-indikator.ts` dan dipakai layar Cetak/Laporan "Per Indikator Renaksi"
  (`hitungRekapIndikator`) — tetapi belum tampil di halaman ini.
- Hasil keselarasan hanya bisa dilihat di layar; untuk rapat/bahan telaah perlu unduhan Excel.

## Usulan

### 22.1 Bagian E-Anggaran

- Tambah bagian/tab **E-Anggaran** di halaman Keselarasan: per indikator Renaksi, angka
  **pagu**, **realisasi keuangan**, **% realisasi** (dari sumber yang sama dengan Cetak/Laporan
  Per Indikator: `rollupIndikator` + `hitungRekapIndikator` — tidak ada rumus baru), plus
  kolom "tertaut ke E-Anggaran" (indikator yang `kinerja_master.renaksi_indikator_id`-nya
  menunjuk id itu, lihat `CONCEPT-lkjip-tabel-dari-modul-peningkatan.md` §10).
- Saringan "belum beranggaran" / "belum tertaut ke E-Anggaran".
- Pilihan versi E-Anggaran: **berlaku** (bawaan) atau **Murni** (bila sumber sudah punya
  Perubahan) — aturan versi memakai helper yang sudah ada (`versiAktifKinerja`).
- Ringkasan atas yang sudah ada ditambah satu angka: "belum di E-Anggaran: n".

### 22.2 Hak akses

- Bagian E-Anggaran hanya diisi bila pengguna punya izin baca E-Anggaran; tanpa izin,
  ditampilkan kartu "Anda tidak punya akses ke E-Anggaran" — bukan nol (sama dengan bagian
  IKI/PK di butir 17).

### 22.3 Unduh Excel

- Tombol **Unduh Excel** di halaman Keselarasan; isinya mengikuti tab/saringan yang sedang
  tampil (baris yang tampil, kolom yang tampil) — satu lembar per tab yang terbuka atau satu
  lembar berisi tabel ringkasan + rincian; usulan: satu workbook dengan lembar `Ringkasan`,
  `IKI`, `PK`, `E-Anggaran`.
- Gaya unduhan mengikuti format seragam (`CONCEPT-format-unduhan-seragam.md`): kop, tanggal
  unduh, nama pengunduh. Tidak ada angka baru — hanya menulis baris yang sudah dihitung.

## Batas

- Halaman tetap baca-saja; tidak memperbaiki apa pun.
- Angka E-Anggaran mengikuti penanda indikator yang ada; indikator tanpa penanda tampil
  "belum tertaut", bukan ditebak dari nama.
- Bila E-Anggaran belum punya data (belum ada SSK/realisasi), angka nol dengan catatan
  "belum ada data E-Anggaran tahun ini".

## Berkas & uji

| Berkas | Perubahan |
|---|---|
| `lib/renaksi/keselarasan.ts` | masukan tambahan: baris rollup E-Anggaran |
| `app/api/renaksi/keselarasan/route.ts` | memuat rekap indikator bila boleh baca E-Anggaran |
| halaman Keselarasan | tab E-Anggaran + tombol Unduh Excel |
| `scripts/test-renaksi-keselarasan.mts` | perluasan: penanda indikator, versi murni/berlaku, tanpa akses |

Nol migrasi.

## Keputusan yang diminta

1. E-Anggaran jadi tab di halaman Keselarasan (usulan) atau halaman terpisah? Usulan: tab.
2. Unduhan Excel mengikuti saringan yang tampil? Usulan: ya.
