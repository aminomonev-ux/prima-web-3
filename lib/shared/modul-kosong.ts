// lib/shared/modul-kosong.ts — pengganti modul pilihan yang sengaja TIDAK dipasang (alias di next.config.ts).
// Pemakai sekarang: `@aws-sdk/client-s3`, dimuat `unzipper` (dibawa exceljs) di dalam `Open.s3_v3` — fungsi baca zip
// dari S3 yang tidak dipanggil siapa pun di PRIMA. Tanpa pengganti, pembungkus Next gagal "Module not found".
export {};
