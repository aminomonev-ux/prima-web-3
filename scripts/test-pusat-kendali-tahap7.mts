// scripts/test-pusat-kendali-tahap7.mts — regresi Pusat Kendali Tahap 7: Penjaga fase 1
//
//   npx tsx --env-file=.env.local scripts/test-pusat-kendali-tahap7.mts
//
// Konsep: docs/konsep/sistem/CONCEPT-pusat-kendali.md §5.1–5.3, §6, §8, §9 Tahap 7.
// Bagian D memakai MySQL sungguhan: baris audit uji ber-username `uji.tk7.*`, titik penjaga disimpan lalu dipulihkan,
// dugaan & audit uji dihapus di akhir. Tanpa DB / tanpa migration-penjaga-insiden.sql: GAGAL.

import { fileURLToPath } from 'node:url'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { GOLONGAN_PANTAU, JENIS_PANTAU, GOLONGAN_PANTAU_DAFTAR, jenisGolongan } from '../lib/security/pantau-audit'
import { JENIS_AUDIT } from '../lib/security/jenis-audit'
import {
  nilaiPantau, tingkatDugaan, masihTenang, perluLonceng, kalimatInsiden, alasanTolakUbah, bedaAtur, diJamKerja,
  PENJAGA_BAWAAN, ATURAN_PENJAGA, KODE_ATURAN, masihBawaan, peranTujuan, lahirSuperAdmin, barisSakelar,
  longgarAtur, detailAturUbah, isiLonggar, KODE_BISA_DIATUR,
  type BarisPantau, type PenjagaAtur, type InsidenRingkas,
} from '../lib/admin/penjaga-aturan'
import { JADWAL_CRON, JAM_KERJA_BAWAAN } from '../lib/admin/jadwal-cron'
import { MIGRASI_WAJIB } from '../lib/admin/migrasi-wajib'

let lulus = 0
const gagal: string[] = []
function cek(nama: string, syarat: boolean, rincian = '') { if (syarat) lulus++; else gagal.push(rincian ? `${nama} — ${rincian}` : nama) }
const akar = fileURLToPath(new URL('..', import.meta.url))
const baca = (p: string) => readFileSync(join(akar, p), 'utf8')
const kode = (p: string) => baca(p).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^[ \t]*\/\/.*$/gm, '')

// ─── A. Golongan pantau (§5.1) ───────────────────────────────────────────────
{
  const kunci = Object.keys(GOLONGAN_PANTAU).sort()
  cek('A1 golongan pantau = semua jenis audit', JSON.stringify(kunci) === JSON.stringify([...JENIS_AUDIT].sort()))
  for (const g of GOLONGAN_PANTAU_DAFTAR) cek(`A2 golongan ${g} berisi`, jenisGolongan(g).length > 0)
  cek('A3 JENIS_PANTAU tanpa null', JENIS_PANTAU.every((j) => GOLONGAN_PANTAU[j] !== null))
  const harap: Record<string, string> = {
    LOGIN_FAILED: 'LOGIN_GAGAL', ACCOUNT_LOCKED: 'LOGIN_GAGAL', LOGIN_BLOCKED: 'LOGIN_GAGAL',
    FILE_DOWNLOAD_DENIED: 'BERKAS_DITOLAK', FILE_DOWNLOAD: 'UNDUHAN', BLUD_EXPORT_XLSX: 'UNDUHAN', USULAN_EXPORT: 'UNDUHAN',
    ROLE_CHANGE: 'WEWENANG', ACCESS_GRANT: 'WEWENANG', PROMOTION_BOOTSTRAP_SUPER_ADMIN: 'WEWENANG',
    CONFIG_UPDATE: 'SAKELAR', PEMELIHARAAN_KELUAR: 'SAKELAR', RIMA_QUERY_ABUSE: 'PENYALAHGUNAAN', BRUTE_FORCE: 'PENYALAHGUNAAN',
  }
  for (const [j, g] of Object.entries(harap)) cek(`A4 ${j} → ${g}`, (GOLONGAN_PANTAU as Record<string, string | null>)[j] === g)
  cek('A5 perubahan data biasa tidak dipantau', GOLONGAN_PANTAU.BLUD_SAVE_DPA === null && GOLONGAN_PANTAU.LOGIN_SUCCESS === null)
  cek('A6 ubah ambang Penjaga dipantau (A8), penanganan dugaan tidak', GOLONGAN_PANTAU.PENJAGA_ATURAN_UBAH === 'PENJAGA' && GOLONGAN_PANTAU.PENJAGA_INSIDEN_UBAH === null)
}

// ─── B. Aturan murni (§6.2–6.3) ──────────────────────────────────────────────
let idN = 1000
function b(p: Partial<BarisPantau> & { event_type: string; waktu: string }): BarisPantau {
  return { id: ++idN, user_id: null, username: null, target_user_id: null, detail: null, ...p }
}
const jk = JAM_KERJA_BAWAAN
const atur: PenjagaAtur = structuredClone(PENJAGA_BAWAAN)
const peranWewenang = new Set(['SUPER_ADMIN', 'ADMIN'])
const nilai = (baris: BarisPantau[], titik = 0, a: PenjagaAtur = atur) => nilaiPantau({ baris, titik, atur: a, jamKerja: jk, peranWewenang })
const kodeDari = (d: { kode: string }[]) => d.map((x) => x.kode).sort().join(',')
// 2026-12-03 = Kamis
const jam = (hhmmss: string, tgl = '2026-12-03') => `${tgl} ${hhmmss}`

{
  const gagal5 = [0, 1, 2, 3, 4].map((i) => b({ event_type: 'LOGIN_FAILED', user_id: 7, username: 'budi', waktu: jam(`10:0${i}:00`) }))
  const d = nilai(gagal5)
  cek('B1 A1a menyala pada 5 gagal dalam 15 menit', kodeDari(d) === 'A1a' && d[0].ids.length === 5 && d[0].user_id === 7, kodeDari(d))
  cek('B1b 4 gagal tidak menyala', nilai(gagal5.slice(0, 4)).length === 0)
  const jarang = [0, 1, 2, 3, 4].map((i) => b({ event_type: 'LOGIN_FAILED', user_id: 7, username: 'budi', waktu: jam(`1${i}:00:00`) }))
  cek('B1c 5 gagal tersebar 4 jam tidak menyala', nilai(jarang).length === 0)
  // Konteks lama: 3 baris sebelum titik + 2 baru → menyala, ids memuat konteks
  const titik = gagal5[2].id
  const dk = nilai(gagal5, titik)
  cek('B2 konteks lama ikut dihitung', dk.length === 1 && dk[0].ids.length === 5)
  cek('B2b tanpa baris baru tidak menyala ulang', nilai(gagal5, gagal5[4].id).length === 0)
  // Username tanpa user_id (LOGIN_BLOCKED per-username) tetap dikelompokkan, tak peka huruf
  const nama = [0, 1, 2, 3, 4].map((i) => b({ event_type: 'LOGIN_BLOCKED', username: i % 2 ? 'Tamu' : 'tamu', waktu: jam(`10:1${i}:00`) }))
  const dn = nilai(nama)
  cek('B3 akun tanpa id dikelompokkan lewat nama', dn.length === 1 && dn[0].kode === 'A1a' && dn[0].user_id === null && dn[0].username?.toLowerCase() === 'tamu')
  // A1b: 5 akun berbeda masing-masing sekali
  const sebar = [1, 2, 3, 4, 5].map((u) => b({ event_type: 'LOGIN_FAILED', user_id: u, username: `u${u}`, waktu: jam(`11:0${u}:00`) }))
  const d1b = nilai(sebar)
  cek('B4 A1b menyala pada 5 akun berbeda', kodeDari(d1b) === 'A1b' && d1b[0].user_id === null && d1b[0].rinci.includes('5 akun'), kodeDari(d1b))
  cek('B4b 4 akun berbeda tidak menyala', nilai(sebar.slice(0, 4)).length === 0)
  // Baris tanpa akun sama sekali (burst IP) tidak menyalakan apa pun
  cek('B4c baris tanpa akun diabaikan', nilai([0, 1, 2, 3, 4, 5].map(() => b({ event_type: 'LOGIN_BLOCKED', waktu: jam('11:30:00') }))).length === 0)
}

{
  const tolak = [0, 1, 2].map((i) => b({ event_type: 'FILE_DOWNLOAD_DENIED', user_id: 9, username: 'sari', waktu: jam(`09:0${i}:00`) }))
  cek('B5 A2 tiga kali ditolak', kodeDari(nilai(tolak)) === 'A2')
  cek('B5b A2 tingkat Tinggi', ATURAN_PENJAGA.A2.tingkat === 'TINGGI')
  const unduh = Array.from({ length: 40 }, (_, i) => b({ event_type: i % 2 ? 'BLUD_EXPORT_XLSX' : 'FILE_DOWNLOAD', user_id: 9, username: 'sari', waktu: jam(`09:${String(10 + Math.floor(i / 2)).padStart(2, '0')}:00`) }))
  cek('B6 A3 empat puluh unduhan campur jenis', kodeDari(nilai(unduh)) === 'A3')
  cek('B6b unduhan tanpa pelaku diabaikan', nilai(unduh.map((x) => ({ ...x, user_id: null }))).length === 0)
}

{
  // A4 — Kamis 22:00 di luar jam kerja; Kamis 10:00 di dalam
  const malam = b({ event_type: 'ROLE_CHANGE', user_id: 1, username: 'admin', target_user_id: 5, detail: 'user id=5: PROGRAM → KEUANGAN', waktu: jam('22:00:00') })
  const d = nilai([malam])
  cek('B7 A4 di luar jam kerja', kodeDari(d) === 'A4' && d[0].rinci.includes('di luar jam kerja'), kodeDari(d))
  const siang = b({ event_type: 'ROLE_CHANGE', user_id: 1, username: 'admin', target_user_id: 5, detail: 'user id=5: PROGRAM → KEUANGAN', waktu: jam('10:00:00') })
  cek('B7b di jam kerja ke peran biasa: diam', nilai([siang]).length === 0)
  const khusus = b({ event_type: 'ROLE_CHANGE', user_id: 1, username: 'admin', target_user_id: 5, detail: 'user id=5: PROGRAM → ADMIN · alasan: x', waktu: jam('10:00:00') })
  const dk = nilai([khusus])
  cek('B7c membuka wewenang khusus', kodeDari(dk) === 'A4' && dk[0].rinci.includes('wewenang khusus'))
  const buat = b({ event_type: 'USER_CREATE', user_id: 1, username: 'admin', target_user_id: 6, detail: 'Buat akun x role=ADMIN', waktu: jam('10:00:00') })
  cek('B7d akun baru berperan khusus', kodeDari(nilai([buat])) === 'A4')
  const diriSendiri = b({ event_type: 'PASSWORD_RESET', user_id: 5, username: 'budi', target_user_id: 5, waktu: jam('23:00:00') })
  cek('B7e reset sandi sendiri di malam hari bukan perubahan wewenang', nilai([diriSendiri]).length === 0)
  const tanpaSasaran = b({ event_type: 'ACCESS_GRANT', user_id: 1, username: 'admin', waktu: jam('23:00:00') })
  cek('B7f tanpa sasaran diam', nilai([tanpaSasaran]).length === 0)
  const ulang = [0, 1, 2].map((i) => b({ event_type: 'ACCESS_GRANT', user_id: 1, username: 'admin', target_user_id: 8, waktu: jam(`10:1${i}:00`) }))
  const du = nilai(ulang)
  cek('B7g satu orang diubah berulang', kodeDari(du) === 'A4' && du[0].rinci.includes('diubah berulang') && du[0].ids.length === 3)
  cek('B7h dua kali diam (ambang 3)', nilai(ulang.slice(0, 2)).length === 0)
  const sabtu = b({ event_type: 'ACCESS_REVOKE', user_id: 1, username: 'admin', target_user_id: 8, waktu: '2026-12-05 10:00:00' })
  cek('B7i Sabtu = di luar jam kerja', kodeDari(nilai([sabtu])) === 'A4')
}

{
  const sk = [0, 1, 2, 3].map((i) => b({ event_type: 'CONFIG_UPDATE', user_id: 1, username: 'sa', detail: `BLUD: app_status_blud = ${i % 2 ? 'aktif' : 'maintenance'}`, waktu: jam(`10:2${i}:00`) }))
  cek('B8 A5 sakelar bolak-balik', kodeDari(nilai(sk)) === 'A5')
  const lain = sk.map((x) => ({ ...x, detail: 'Jam kerja Pusat Kendali: a → b' }))
  cek('B8b CONFIG_UPDATE bukan sakelar diam', nilai(lain).length === 0)
  cek('B8c pesan keluar otomatis = sakelar', barisSakelar(b({ event_type: 'PEMELIHARAAN_KELUAR', waktu: jam('10:00:00') })))
  const ab = [0, 1].map((i) => b({ event_type: 'RIMA_QUERY_ABUSE', user_id: 3, username: 'x', waktu: jam(`10:3${i}:00`) }))
  cek('B9 A6 penyalahgunaan', kodeDari(nilai(ab)) === 'A6')
}

{
  const boot = b({ event_type: 'PROMOTION_BOOTSTRAP_SUPER_ADMIN', user_id: 4, username: 'baru', waktu: jam('10:00:00') })
  const d = nilai([boot])
  cek('B10 A7 bootstrap Super Admin selalu', kodeDari(d) === 'A7' && d[0].user_id === 4)
  const keSa = b({ event_type: 'ROLE_CHANGE', user_id: 1, username: 'sa', target_user_id: 4, detail: 'user id=4: ADMIN → SUPER_ADMIN', waktu: jam('23:00:00') })
  const d2 = nilai([keSa])
  cek('B10b ROLE_CHANGE ke SA = A7, bukan A4 juga', kodeDari(d2) === 'A7', kodeDari(d2))
  cek('B10c peranTujuan membaca panah', peranTujuan(keSa) === 'SUPER_ADMIN' && lahirSuperAdmin(keSa))
  const mati: PenjagaAtur = structuredClone(PENJAGA_BAWAAN)
  for (const k of ['A1a', 'A1b', 'A2', 'A3', 'A4', 'A5', 'A6'] as const) mati.aturan[k].aktif = false
  cek('B10d A7 tetap menyala walau semua aturan lain mati', kodeDari(nilai([boot], 0, mati)) === 'A7')
  const g5 = [0, 1, 2, 3, 4].map((i) => b({ event_type: 'LOGIN_FAILED', user_id: 7, username: 'budi', waktu: jam(`10:0${i}:00`) }))
  cek('B11 aturan dimatikan tidak menyala', nilai(g5, 0, mati).length === 0)
  const atur2 = structuredClone(PENJAGA_BAWAAN); atur2.aturan.A1a.ambang = 6
  cek('B11b ambang dinaikkan → diam', nilai(g5, 0, atur2).length === 0)
}

{
  const d = { kode: 'A1a' as const, user_id: 7, username: 'budi', ids: [1, 2], jendela_mulai: jam('10:00:00'), jendela_akhir: jam('10:05:00'), rinci: '' }
  const lain = (kode: InsidenRingkas['kode'], status: InsidenRingkas['status'], akhir: string): InsidenRingkas => ({
    id: 1, kode, status, tingkat: 'SEDANG', user_id: 7, username: 'budi', jendela_mulai: akhir, jendela_akhir: akhir, ditangani_pada: null,
  })
  cek('B12 tanpa aturan lain: tingkat dasar', tingkatDugaan(d, []) === 'SEDANG')
  cek('B12b aturan lain terbuka berdekatan: naik satu', tingkatDugaan(d, [lain('A3', 'BARU', jam('10:30:00'))]) === 'TINGGI')
  cek('B12c aturan lain sudah ditutup: tidak naik', tingkatDugaan(d, [lain('A3', 'SELESAI', jam('10:30:00'))]) === 'SEDANG')
  cek('B12d aturan lain jauh di luar selang: tidak naik', tingkatDugaan(d, [lain('A3', 'BARU', jam('15:00:00'))]) === 'SEDANG')
  cek('B12e aturan yang sama tidak menaikkan', tingkatDugaan(d, [lain('A1a', 'BARU', jam('10:30:00'))]) === 'SEDANG')
  cek('B12f A1b (tanpa akun) tidak naik', tingkatDugaan({ ...d, kode: 'A1b', user_id: null }, [lain('A3', 'BARU', jam('10:30:00'))]) === 'TINGGI')
  const tutup = (status: InsidenRingkas['status'], pada: string) => [{ status, ditangani_pada: pada }]
  cek('B13 masa tenang menahan', masihTenang('A1a', tutup('SELESAI', jam('09:00:00')), jam('20:00:00'), PENJAGA_BAWAAN))
  cek('B13b masa tenang lewat', !masihTenang('A1a', tutup('SELESAI', jam('09:00:00')), '2026-12-04 10:00:00', PENJAGA_BAWAAN))
  cek('B13c A3 diabaikan ditahan 7 hari', masihTenang('A3', tutup('DIABAIKAN', jam('09:00:00')), '2026-12-09 10:00:00', PENJAGA_BAWAAN))
  cek('B13d A3 selesai ikut masa tenang biasa', !masihTenang('A3', tutup('SELESAI', jam('09:00:00')), '2026-12-05 10:00:00', PENJAGA_BAWAAN))
  cek('B13e A7 tidak pernah ditenangkan', !masihTenang('A7', tutup('SELESAI', jam('09:00:00')), jam('09:30:00'), PENJAGA_BAWAAN))
  cek('B13f dugaan terbuka tidak menenangkan', !masihTenang('A1a', tutup('BARU', jam('09:00:00')), jam('09:30:00'), PENJAGA_BAWAAN))
  cek('B14 lonceng: Tinggi baru', perluLonceng('A2', 'TINGGI', null))
  cek('B14b lonceng: Sedang diam', !perluLonceng('A1a', 'SEDANG', null))
  cek('B14c lonceng: naik ke Tinggi', perluLonceng('A1a', 'TINGGI', 'SEDANG'))
  cek('B14d lonceng: tetap Tinggi diam', !perluLonceng('A2', 'TINGGI', 'TINGGI'))
  cek('B14e lonceng: A3 kabar saja walau naik', !perluLonceng('A3', 'TINGGI', 'SEDANG'))
  const k = kalimatInsiden('A1a', { jumlah: 7, username: 'budi', jendela_mulai: '2026-12-03 21:04:00' })
  cek('B15 kalimat tiga angka', k.includes('7 peristiwa') && k.includes('akun budi') && k.includes('03 Des 21.04'), k)
  cek('B15b kalimat ≤ 255', kalimatInsiden('A4', { jumlah: 1, username: 'x'.repeat(50), jendela_mulai: jam('10:00:00'), rinci: 'y'.repeat(400) }).length <= 255)
  cek('B16 abaikan tanpa alasan ditolak', alasanTolakUbah('BARU', 'DIABAIKAN', 'pendek') !== null)
  cek('B16b abaikan dengan alasan', alasanTolakUbah('BARU', 'DIABAIKAN', 'akun uji coba kantor') === null)
  cek('B16c dugaan tertutup tidak dibuka lagi', alasanTolakUbah('SELESAI', 'BARU', '') !== null && alasanTolakUbah('DIABAIKAN', 'DIPERIKSA', '') !== null)
  cek('B16d DIPERIKSA tidak kembali BARU', alasanTolakUbah('DIPERIKSA', 'BARU', '') !== null)
  const ubah = structuredClone(PENJAGA_BAWAAN); ubah.aturan.A2.ambang = 9; ubah.aturan.A6.aktif = false; ubah.masaTenangJam = 48
  const beda = bedaAtur(PENJAGA_BAWAAN, ubah)
  cek('B17 beda pengaturan lama → baru', beda.length === 3 && beda.some((x) => x === 'A2 ambang 3 → 9') && beda.some((x) => x.includes('A6 DIMATIKAN')), beda.join('; '))
  cek('B17b bawaan terdeteksi', masihBawaan(PENJAGA_BAWAAN) && !masihBawaan(ubah))
  cek('B18 jam kerja: Kamis 07:00 masuk', diJamKerja(jam('07:00:00'), jk))
  cek('B18b Kamis 06:59 & 17:00 di luar', !diJamKerja(jam('06:59:59'), jk) && !diJamKerja(jam('17:00:00'), jk))
  cek('B18c Minggu di luar', !diJamKerja('2026-12-06 10:00:00', jk))
  cek('B19 A7 & A8 tak bisa diatur', ATURAN_PENJAGA.A7.tetap === true && ATURAN_PENJAGA.A8.tetap === true && KODE_ATURAN.length === 9
    && !(KODE_BISA_DIATUR as string[]).includes('A8') && !('A8' in PENJAGA_BAWAAN.aturan))
}


// A8 — pelonggaran pemantau (§5.2): dimatikan, ambang naik, jendela turun, masa tenang/abaikan/selang naik.
{
  const ketat = structuredClone(PENJAGA_BAWAAN); ketat.aturan.A1a.ambang = 3; ketat.aturan.A2.jendelaMenit = 60; ketat.masaTenangJam = 12
  cek('B21 mengetatkan bukan pelonggaran', longgarAtur(PENJAGA_BAWAAN, ketat).length === 0)
  const lg = structuredClone(PENJAGA_BAWAAN)
  lg.aturan.A1a.ambang = 50; lg.aturan.A2.aktif = false; lg.aturan.A3.jendelaMenit = 5
  lg.masaTenangJam = 72; lg.abaikanA3Hari = 30; lg.selangLoncengJam = 24
  const isi = longgarAtur(PENJAGA_BAWAAN, lg)
  cek('B21b keenam bentuk pelonggaran dikenali', isi.length === 6 && isi.includes('A1a ambang 5 → 50') && isi.includes('A2 dimatikan')
    && isi.includes('A3 jendela 60 → 5 menit') && isi.some((x) => x.startsWith('masa tenang')) && isi.some((x) => x.startsWith('abaikan A3'))
    && isi.some((x) => x.startsWith('selang lonceng')), isi.join('; '))
  const nyala = structuredClone(PENJAGA_BAWAAN); nyala.aturan.A2.aktif = false
  cek('B21c menyalakan kembali bukan pelonggaran', longgarAtur(nyala, PENJAGA_BAWAAN).length === 0)
  const dLonggar = detailAturUbah(bedaAtur(PENJAGA_BAWAAN, lg), isi)
  const dKetat = detailAturUbah(bedaAtur(PENJAGA_BAWAAN, ketat), [])
  cek('B21d penanda hanya pada pelonggaran', isiLonggar({ event_type: 'PENJAGA_ATURAN_UBAH', detail: dLonggar })?.includes('A1a ambang 5 → 50') === true
    && isiLonggar({ event_type: 'PENJAGA_ATURAN_UBAH', detail: dKetat }) === null && dKetat.startsWith('Ambang Penjaga: '))
  cek('B21e penanda tak bisa dipalsukan jenis lain', isiLonggar({ event_type: 'CONFIG_UPDATE', detail: dLonggar }) === null)
  const ubahL = b({ event_type: 'PENJAGA_ATURAN_UBAH', user_id: 9, username: 'sa2', detail: dLonggar, waktu: jam('10:00:00') })
  const ubahK = b({ event_type: 'PENJAGA_ATURAN_UBAH', user_id: 9, username: 'sa2', detail: dKetat, waktu: jam('10:01:00') })
  const d = nilai([ubahL, ubahK])
  cek('B22 A8 menyala sekali per pelaku, baris mengetatkan tidak ikut', kodeDari(d) === 'A8' && d[0].user_id === 9 && d[0].ids.join() === String(ubahL.id), JSON.stringify(d))
  cek('B22b A8 tingkat Tinggi + lonceng', ATURAN_PENJAGA.A8.tingkat === 'TINGGI' && perluLonceng('A8', 'TINGGI', null))
  const mati = structuredClone(PENJAGA_BAWAAN); for (const k of KODE_BISA_DIATUR) mati.aturan[k].aktif = false
  cek('B22c A8 tetap menyala walau semua aturan lain mati', kodeDari(nilai([ubahL], 0, mati)) === 'A8')
  cek('B22d baris lama (≤ titik) tidak menyala ulang', nilai([ubahL], ubahL.id).length === 0)
  cek('B22e A8 tidak pernah ditenangkan', !masihTenang('A8', [{ status: 'SELESAI', ditangani_pada: jam('09:00:00') }], jam('09:30:00'), PENJAGA_BAWAAN))
  cek('B22f kalimat menyebut yang dilonggarkan', kalimatInsiden('A8', { jumlah: 1, username: 'sa2', jendela_mulai: jam('10:00:00'), rinci: d[0].rinci }).includes('A1a ambang 5 → 50'))
  const rute = kode('app/api/admin/insiden/route.ts')
  cek('B22g route PUT menulis detail lewat detailAturUbah(beda, longgarAtur(…))', rute.includes('detail: detailAturUbah(beda, longgarAtur(lama.penjaga, baru.penjaga))'))
}

// Unduhan ribuan baris satu akun: penilaian harus tetap cepat (dua penunjuk, bukan kuadrat).
{
  const banyak = Array.from({ length: 6000 }, (_, i) => b({ event_type: 'FILE_DOWNLOAD', user_id: 2, username: 'p', waktu: `2026-12-03 ${String(8 + Math.floor(i / 1200)).padStart(2, '0')}:${String(Math.floor((i % 1200) / 20)).padStart(2, '0')}:${String(i % 20 * 3).padStart(2, '0')}` }))
  const t0 = Date.now()
  const d = nilai(banyak)
  cek('B20 6000 unduhan dinilai < 3 detik', Date.now() - t0 < 3000, `${Date.now() - t0} ms`)
  cek('B20b tetap satu dugaan per akun', d.length === 1 && d[0].kode === 'A3')
}

// ─── C. Sambungan (statis) ───────────────────────────────────────────────────
{
  const j = JADWAL_CRON.find((x) => x.endpoint === 'penjaga')
  cek('C1 JADWAL_CRON penjaga tiap 2 menit', !!j && j.tiapMenit === 2)
  const route = kode('app/api/cron/penjaga/route.ts')
  cek('C2 route cron: rahasia dulu, lalu denyut', route.indexOf('verifyCronSecret(') > -1 && route.indexOf('verifyCronSecret(') < route.indexOf("denganDenyut('penjaga'"))
  const panduan = baca('docs/panduan/PANDUAN-instalasi-prima.md')
  cek('C3 panduan §9.2 memasang penjaga 2 menit', /Pasang-CronPrima 'PRIMA - penjaga' 'penjaga' `\n\s+\(New-ScheduledTaskTrigger -Once .*-Minutes 2\)/.test(panduan))
  cek('C4 MIGRASI_WAJIB memuat penjaga', MIGRASI_WAJIB.some((m) => m.berkas === 'migration-penjaga-insiden.sql'
    && m.penanda.some((p) => p.tabel === 'penjaga_insiden' && !p.kolom && !p.indeks)
    && m.penanda.some((p) => p.indeks === 'idx_audit_log_event_waktu')))
  const skema = baca('docs/schema-mysql.sql')
  cek('C5 skema acuan: tabel + indeks', /CREATE TABLE IF NOT EXISTS penjaga_insiden/.test(skema) && /idx_audit_log_event_waktu ON audit_log \(event_type, created_at\)/.test(skema))
  const mig = baca('docs/migrations/migration-penjaga-insiden.sql')
  cek('C5b migrasi tanpa ADD COLUMN IF NOT EXISTS', !/ADD COLUMN IF NOT EXISTS/i.test(mig))
  const purge = kode('app/api/cron/purge-retention/route.ts')
  const tutupTx = purge.indexOf('});', purge.indexOf('withTransaction'))
  cek('C6 retensi insiden di luar transaksi purge', purge.includes('pangkasInsiden()') && purge.indexOf('pangkasInsiden()') > tutupTx)
  const data = kode('lib/admin/penjaga-data.ts')
  cek('C6b retensi 1 tahun', /DELETE FROM penjaga_insiden WHERE created_at < NOW\(\) - INTERVAL 1 YEAR/.test(data))
  cek('C7 satu putaran sekaligus (kunci penjaga/pemantau)', data.includes("acquireBludLock(tx, 'penjaga', 'pemantau')"))
  const jp = data.slice(data.indexOf('export async function jalankanPenjaga'))
  cek('C7b kunci diambil sebelum titik dibaca', jp.indexOf('acquireBludLock') < jp.indexOf('bacaTitik(tx)'))
  cek('C7c titik ditulis di transaksi yang sama', jp.indexOf('KUNCI_TITIK') < jp.indexOf('return r;'))
  cek('C7d lonceng sesudah commit', jp.indexOf('klaimLonceng') > jp.indexOf('return r;'))
  cek('C8 peran wewenang diambil dari WEWENANG_KHUSUS (W1)', /WEWENANG_KHUSUS\.flatMap\(\(w\) => w\.peran\)/.test(data))
  cek('C8b hanya jenis bergolongan dibaca', (data.match(/event_type IN \(\$\{\[\.\.\.JENIS_PANTAU\]\}\)/g) ?? []).length === 2)
  const pem = kode('app/api/auth/pemeliharaan/route.ts')
  cek('C9 lencana insiden khusus SA', /role === 'SUPER_ADMIN'[\s\S]{0,300}hitungInsidenBaru\(\)/.test(pem) && pem.includes('insiden_baru_tinggi'))
  const tt = kode('app/api/admin/tugas-terjadwal/route.ts')
  cek('C10 simpan jam kerja mempertahankan ambang Penjaga', /ubahAturPusatKendali\(\(l\) => \(\{ \.\.\.l, jamKerja/.test(tt))
  const ins = kode('app/api/admin/insiden/route.ts')
  cek('C11 ubah ambang dicatat PENJAGA_ATURAN_UBAH', /ubahAturPusatKendali\(\(l\) => \(\{ \.\.\.l, penjaga/.test(ins) && ins.includes("eventType: 'PENJAGA_ATURAN_UBAH'"))
  cek('C11b ubah status dicatat PENJAGA_INSIDEN_UBAH + 409', ins.includes("eventType: 'PENJAGA_INSIDEN_UBAH'") && ins.includes('status: 409'))
  cek('C11c route Insiden khusus SA', (ins.match(/await sesiSuperAdmin\(\)/g) ?? []).length === 3)
  const ub = kode('lib/admin/penjaga-data.ts')
  cek('C12 ubah status bersyarat status lama', /WHERE id = \$\{p\.id\} AND status = \$\{p\.dari\}/.test(ub))
  const admin = kode('app/(dashboard)/admin/admin-client.tsx')
  cek('C13 rel: Monitor diganti Insiden', !admin.includes("'attack-monitor'") && admin.includes("subs: [{ id: 'insiden', label: 'Insiden',"))
  cek('C13b RIMA menyebut Insiden', /'Sesi Aktif', 'Insiden', 'Jejak Audit'/.test(baca('lib/sentinel/module-menus.ts')))
  const dc = kode('lib/admin/denyut-cron.ts')
  cek('C14 penjaga ber-default (isian lama terbaca)', /penjaga: PenjagaAturSchema\.default\(PENJAGA_BAWAAN\)/.test(dc))
  cek('C14b ubah pengaturan di bawah kunci baris', /INSERT IGNORE INTO app_config[\s\S]{0,200}FOR UPDATE/.test(dc))
}

// ─── D. MySQL sungguhan ──────────────────────────────────────────────────────
{
  const { sql, pool, queryMany } = await import('../lib/data/db') as typeof import('../lib/data/db') & { pool?: { end(): Promise<void> } }
  const { jalankanPenjaga, ubahStatusInsiden, rincianInsiden, hitungInsidenBaru, InsidenBentrokError, KUNCI_TITIK } = await import('../lib/admin/penjaga-data')
  const { AturPusatKendaliSchema } = await import('../lib/admin/denyut-cron')
  const AWAL = 'uji.tk7.'
  let titikLama: string | null = null
  let auditAwalUji = Number.MAX_SAFE_INTEGER
  let mulaiUji: string | null = null
  let aturLama: string | null = null
  // Dugaan tanpa akun (A1b, atau aturan yang dirusak uji mutasi) tidak bernama `uji.tk7.*`: dikenali lewat rentang id
  // audit yang ditulis uji ini.
  const bersih = async () => {
    await sql`DELETE FROM penjaga_insiden WHERE username LIKE ${AWAL + '%'} OR audit_awal >= ${auditAwalUji}`
    await sql`DELETE FROM audit_log WHERE username LIKE ${AWAL + '%'}`
  }
  try {
    const t = await queryMany<{ value: string }>(sql`SELECT value FROM app_config WHERE \`key\` = ${KUNCI_TITIK}`)
    titikLama = t[0]?.value ?? null
    const a = await queryMany<{ value: string }>(sql`SELECT value FROM app_config WHERE \`key\` = 'pusat_kendali_atur'`)
    aturLama = a[0]?.value ?? null
    cek('D0 isian atur lama tetap terbaca', AturPusatKendaliSchema.safeParse({ jamKerja: JAM_KERJA_BAWAAN }).success)
    await bersih()
    // Bawaan, supaya ambang yang diatur di DB pengembangan tidak mengubah hasil uji.
    await sql`INSERT INTO app_config (\`key\`, value) VALUES ('pusat_kendali_atur', ${JSON.stringify({ jamKerja: JAM_KERJA_BAWAAN, penjaga: PENJAGA_BAWAAN })})
              ON DUPLICATE KEY UPDATE value = VALUES(value)`
    const mx = await queryMany<{ m: unknown }>(sql`SELECT COALESCE(MAX(id), 0) AS m FROM audit_log`)
    await sql`INSERT INTO app_config (\`key\`, value) VALUES (${KUNCI_TITIK}, ${String(Number(mx[0].m))}) ON DUPLICATE KEY UPDATE value = VALUES(value)`
    auditAwalUji = Number(mx[0].m) + 1
    mulaiUji = (await queryMany<{ t: string }>(sql`SELECT DATE_FORMAT(NOW() - INTERVAL 5 SECOND, '%Y-%m-%d %H:%i:%s') AS t`))[0].t
    const tulis = async (n: number, menitLalu: number) => {
      for (let i = 0; i < n; i++) {
        await sql`INSERT INTO audit_log (user_id, username, event_type, detail, created_at)
                  VALUES (NULL, ${AWAL + 'budi'}, 'LOGIN_FAILED', 'uji', NOW() - INTERVAL ${menitLalu} MINUTE)`
      }
    }
    await tulis(5, 3)
    const r1 = await jalankanPenjaga()
    const ins1 = await queryMany<{ id: number; kode: string; jumlah: number; status: string; tingkat: string }>(sql`
      SELECT id, kode, jumlah, status, tingkat FROM penjaga_insiden WHERE username = ${AWAL + 'budi'}`)
    cek('D1 dugaan tercatat satu baris', ins1.length === 1 && ins1[0].kode === 'A1a' && Number(ins1[0].jumlah) === 5 && ins1[0].status === 'BARU', JSON.stringify(ins1))
    cek('D1b putaran membaca baris baru', r1.dibaca >= 5 && r1.baru >= 1)
    const r2 = await jalankanPenjaga()
    const ins2 = await queryMany<{ jumlah: number }>(sql`SELECT jumlah FROM penjaga_insiden WHERE username = ${AWAL + 'budi'}`)
    cek('D2 putaran tanpa audit baru tidak menambah', ins2.length === 1 && Number(ins2[0].jumlah) === 5 && r2.dibaca === 0, `${JSON.stringify(ins2)} dibaca=${r2.dibaca}`)
    await tulis(2, 1)
    await jalankanPenjaga()
    const ins3 = await queryMany<{ jumlah: number }>(sql`SELECT jumlah FROM penjaga_insiden WHERE username = ${AWAL + 'budi'}`)
    cek('D3 sinyal berikutnya menambah hitungan, bukan baris', ins3.length === 1 && Number(ins3[0].jumlah) === 7, JSON.stringify(ins3))
    const hit = await hitungInsidenBaru()
    cek('D4 lencana menghitung dugaan BARU', !!hit && hit.baru >= 1)
    const rin = await rincianInsiden(Number(ins1[0].id))
    cek('D5 rincian lewat rentang id', !!rin && rin.baris.length === 7 && !rin.terpangkas && rin.baris.every((x) => x.username === AWAL + 'budi'))
    let bentrok = false
    try { await ubahStatusInsiden({ id: Number(ins1[0].id), dari: 'DIPERIKSA', ke: 'SELESAI', catatan: '', oleh: 'uji' }) } catch (e) { bentrok = e instanceof InsidenBentrokError }
    cek('D6 status basi = bentrok', bentrok)
    await ubahStatusInsiden({ id: Number(ins1[0].id), dari: 'BARU', ke: 'SELESAI', catatan: 'diuji', oleh: 'uji' })
    await tulis(5, 0)
    await jalankanPenjaga()
    const ins4 = await queryMany<{ status: string }>(sql`SELECT status FROM penjaga_insiden WHERE username = ${AWAL + 'budi'}`)
    cek('D7 masa tenang: sinyal baru tidak membuka dugaan', ins4.length === 1 && ins4[0].status === 'SELESAI', JSON.stringify(ins4))
    // A7 tidak pernah ditenangkan + lonceng dibatasi
    await sql`INSERT INTO audit_log (user_id, username, event_type, detail) VALUES (NULL, ${AWAL + 'sa'}, 'PROMOTION_BOOTSTRAP_SUPER_ADMIN', 'uji')`
    await jalankanPenjaga()
    const a7 = await queryMany<{ tingkat: string }>(sql`SELECT tingkat FROM penjaga_insiden WHERE username = ${AWAL + 'sa'} AND kode = 'A7'`)
    cek('D8 Super Admin baru tercatat Tinggi', a7.length === 1 && a7[0].tingkat === 'TINGGI')
    const titikKini = await queryMany<{ value: string }>(sql`SELECT value FROM app_config WHERE \`key\` = ${KUNCI_TITIK}`)
    const maxKini = await queryMany<{ m: unknown }>(sql`SELECT MAX(id) AS m FROM audit_log`)
    cek('D9 titik maju sampai audit terakhir', Number(titikKini[0]?.value) === Number(maxKini[0]?.m))
  } catch (e) {
    cek('D tanpa galat', false, e instanceof Error ? e.message : String(e))
  } finally {
    try {
      await bersih()
      if (titikLama === null) await sql`DELETE FROM app_config WHERE \`key\` = ${KUNCI_TITIK}`
      else await sql`UPDATE app_config SET value = ${titikLama} WHERE \`key\` = ${KUNCI_TITIK}`
      if (aturLama === null) await sql`DELETE FROM app_config WHERE \`key\` = 'pusat_kendali_atur'`
      else await sql`UPDATE app_config SET value = ${aturLama} WHERE \`key\` = 'pusat_kendali_atur'`
      // Lonceng yang lahir selama uji (termasuk dari aturan yang dirusak uji mutasi) — dikenali lewat waktunya.
      if (mulaiUji) {
        await sql`DELETE FROM notifications WHERE type = 'PENJAGA_INSIDEN' AND created_at >= ${mulaiUji}`
        await sql`DELETE FROM app_config WHERE \`key\` LIKE 'kabar_lonceng:penjaga:%' AND value >= ${mulaiUji}`
      }
    } catch (e) { console.error('pembersihan', e) }
    await pool?.end?.().catch(() => {})
  }
}

console.log(`\n${lulus} lulus, ${gagal.length} gagal`)
for (const g of gagal) console.log('  ✗', g)
process.exit(gagal.length ? 1 : 0)
