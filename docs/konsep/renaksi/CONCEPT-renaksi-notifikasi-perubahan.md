# Notifikasi in-app saat perubahan Renaksi berdampak ke modul lain

2026-12-17. **Status: inti MURNI dikerjakan 2026-12-17** — `lib/renaksi/notif-dampak.ts` (ringkasan dampak, dedup harian, penerima peran dikenal) + uji; pemanggilan sesudah commit di route tulis Renaksi dan label layar notifikasi belum. Menjawab usulan brainstorming butir 24.
Lanjutan `CONCEPT-renaksi-terhubung.md` Tahap F, butir 15 dan 16
(`CONCEPT-renaksi-pemakai-lanjutan.md`), dan `lib/services/notifications.ts` (`addNotif`,
`addNotifBulk`, `buildNotifRecipients`). Nol migrasi.

---

## 24. Masalah

Semua pemberitahuan perubahan Renaksi bersifat **tarik** (spanduk muncul saat modul dibuka):
E-Anggaran, PK, IKI, LKJIP. Pengguna yang tidak membuka modul itu tidak tahu. Untuk pemilik
modul yang jarang membuka (mis. PK Form), perubahan nama program/kegiatan di Renaksi atau
penghapusan baris bisa terlewat lama.

Aplikasi sudah punya notifikasi in-app (`addNotif` / `addNotifBulk`, tabel `notifications`),
dipakai Usulan, BLUD, akses. Belum ada notifikasi dari modul Renaksi.

## Usulan

- Sesudah transaksi tulis Renaksi ter-commit, **hanya bila ada dampak** (hasil
  `pemakaiNamaRenaksi` / `pemakaiIdRenaksi` dari butir 15/16 berjumlah > 0):
  - Ganti nama entitas (Data Entry atau impor mode `ganti`): satu notifikasi.
  - Hapus baris/indikator: satu notifikasi (sebut kartu IKI yang masih menaut).
  - Simpan biasa tanpa ganti nama/hapus: **tidak** mengirim apa pun.
- Isi notifikasi singkat, tanpa angka rinci yang bisa basi:
  "Rencana Aksi 2026 berubah: <nama lama> → <nama baru>. Masih dipakai di E-Anggaran, PK, IKI.
  Buka modulnya untuk memperbarui." Dengan tautan ke modul terkait bila notifikasi mendukung
  tautan (cek `addNotif` — saat ini destinasi ada di kolom jenis/ref; bila perlu, pakai
  `link`/`ref` yang sudah ada, bukan kolom baru).
- **Penerima**: pengguna yang punya akses ke modul terdampak (E-Anggaran/PK/IKI/LKJIP sesuai
  daftar `dipakai`), lewat `buildNotifRecipients`/daftar penerima modul yang sudah ada; bukan
  pembuat perubahan sendiri (kecuali ia juga pemegang modul lain — tetap satu notifikasi).
  Bila daftar penerima tidak bisa ditentukan (mis. peran tidak dikenal), **jangan** kirim ke
  semua orang; lewati dan catat di log.
- **Anti-banjir**: gabungkan per (tahun, jenis perubahan, hari) — satu notifikasi ringkasan per
  hari per penerima ("3 perubahan Rencana Aksi 2026 hari ini berdampak ke modul Anda"), atau
  kirim langsung bila belum ada notifikasi jenis ini hari itu. Dedup dicek di memori/label
  notifikasi yang sudah ada; tidak menambah tabel.
- Pengiriman **di luar transaksi** (sesudah commit), dibungkus `try/catch` — gagal kirim
  tidak menggagalkan simpanan/hapus (pola Tahap F).
- Jenis notifikasi baru: satu nilai di daftar jenis `notifications` (bukan
  `AuditEventType`). Tidak menambah audit baru; audit Renaksi yang sudah ada tetap.

## Batas

- Hanya keterangan; tidak memperbarui modul lain.
- Bukan email/push — hanya lonceng notifikasi in-app.
- Perubahan yang terjadi lewat SQL/manual di luar aplikasi tidak memicu notifikasi.
- Bila jumlah penerima besar (mis. semua pegawai), `addNotifBulk` dipakai — tetapi karena
  notifikasi hanya untuk pemegang akses modul, penerimanya terbatas.

## Berkas & uji

| Berkas | Perubahan |
|---|---|
| `lib/data/renaksi-pemakai.ts` / helper notifikasi baru | penerima + dedup |
| route tulis Renaksi (`POST /api/rencana-aksi`, impor, hapus, salin tahun) | panggil pengirim sesudah commit bila `dipakai` berisi |
| layar notifikasi (bila perlu label jenis baru) | label jenis `RENAKSI_BERUBAH` |
| `scripts/test-renaksi-notifikasi.mts` | uji: tanpa dampak = tidak kirim, dengan dampak = penerima benar, gagal kirim tidak menggagalkan simpan |

Nol migrasi (tabel `notifications` sudah ada; kolom/tipe baru hanya di kode).

## Keputusan yang diminta

1. Penerima: semua pemegang akses modul terdampak (usulan) atau dibatasi peran tertentu
   (mis. Admin/Kabag)? Usulan: semua pemegang akses baca modul terdampak.
2. Kirim per kejadian atau ringkasan harian? Usulan: ringkasan harian — satu notifikasi per
   penerima per hari.
