// Uji regresi notifikasi dampak Renaksi (butir 24) terhadap DB sungguhan.
// npx tsx --env-file=.env.local scripts/test-renaksi-notif.mts
// Memakai tahun kotak pasir 2096 + akun uji uji.notif.*; semua dibersihkan di finally.
import { sql } from '../lib/data/db'
import { notifGantiNamaRenaksi, notifHapusRenaksi } from '../lib/data/renaksi-notif'
import { kunciDedupNotif } from '../lib/renaksi/notif-dampak'
import { tanggalHariIniWIB } from '../lib/shared/waktu-wib'

const TH = 2096
const KUNCI = kunciDedupNotif(TH, tanggalHariIniWIB())
const KREATOR = 'uji.notif.a'
const PENERIMA = 'uji.notif.b'
const NAMA_LAMA = 'PROG UJI NOTIF'
const NAMA_BARU = 'PROG UJI NOTIF BARU'
const INDIKATOR = 'IND-NOTIF-UJI'

let lulus = 0
const gagal: string[] = []
function cek(nama: string, syarat: boolean, rincian = '') {
  if (syarat) { lulus++; console.log(`  ok   ${nama}`) }
  else { gagal.push(nama); console.log(`  GAGAL ${nama}${rincian ? ' — ' + rincian : ''}`) }
}
const notifs = async () => await sql`
  SELECT recipient, pesan FROM notifications
  WHERE type = 'RENAKSI_BERUBAH' AND no_usulan = ${KUNCI}
` as { recipient: string; pesan: string }[]

async function bersih() {
  await sql`DELETE FROM notifications WHERE no_usulan = ${KUNCI}`
  await sql`DELETE FROM iki_rhk WHERE dokumen_id IN (SELECT id FROM iki_dokumen WHERE nama = 'UJI NOTIF RENAKSI')`
  await sql`DELETE FROM iki_dokumen WHERE nama = 'UJI NOTIF RENAKSI'`
  await sql`DELETE FROM kinerja_master WHERE tahun = ${String(TH)} AND nama LIKE 'PROG UJI NOTIF%'`
  await sql`DELETE FROM pk_program WHERE tahun = ${String(TH)} AND program LIKE 'PROG UJI NOTIF%'`
  await sql`DELETE FROM rencana_aksi WHERE tahun = ${TH} AND indikator = ${INDIKATOR}`
  await sql`DELETE FROM users WHERE username IN (${KREATOR}, ${PENERIMA})`
}

async function main() {
  await bersih()
  await sql`INSERT INTO users (username, password_hash, role, status) VALUES
    (${KREATOR}, 'x', 'ADMIN', 'AKTIF'), (${PENERIMA}, 'x', 'ADMIN', 'AKTIF')`
  const ra = await sql`INSERT INTO rencana_aksi (tahun, level, program, indikator)
    VALUES (${TH}, 'program', ${NAMA_LAMA}, ${INDIKATOR})` as unknown as Array<{ insertId: number }>
  const raId = Number(ra[0]?.insertId ?? 0)

  await sql`INSERT INTO kinerja_master (tahun, tipe, nama, asal)
    VALUES (${String(TH)}, 'program', ${NAMA_LAMA}, 'RENAKSI')`
  await sql`INSERT INTO pk_program (program, tahun, level, asal)
    VALUES (${NAMA_LAMA}, ${String(TH)}, 'program', 'RENAKSI')`
  const iki = await sql`INSERT INTO iki_dokumen (tahun, nama, nip, jabatan)
    VALUES (${String(TH)}, 'UJI NOTIF RENAKSI', '0', 'Uji')` as unknown as Array<{ insertId: number }>
  await sql`INSERT INTO iki_rhk (dokumen_id, no_urut, rhk, indikator, renaksi_id)
    VALUES (${Number(iki[0]?.insertId)}, 1, 'Uji', 'Uji', ${raId})`

  console.log('\n── Ganti nama Renaksi ──')
  const ganti = {
    level: 'program' as const, dari: NAMA_LAMA, ke: NAMA_BARU,
    induk: null, indukProgram: null, indukBaru: null, indukProgramBaru: null,
  }
  await notifGantiNamaRenaksi(TH, [ganti], KREATOR)
  const r1 = await notifs()
  cek('Ganti nama yang dipakai E-Anggaran/PK membuat notifikasi', r1.length > 0, `n=${r1.length}`)
  cek('Pesan menyebut modul terdampak', r1.some(r => r.pesan.includes('E-Anggaran') && r.pesan.includes('PK')), r1[0]?.pesan ?? '')
  cek('Penerima lain mendapat notifikasi', r1.some(r => r.recipient === PENERIMA), JSON.stringify(r1.map(r => r.recipient)))
  cek('Pembuat tidak menerima notifikasi dirinya sendiri', !r1.some(r => r.recipient === KREATOR), KREATOR)

  const jumlahAwal = r1.length
  await notifGantiNamaRenaksi(TH, [ganti], KREATOR)
  cek('Dedup harian: panggilan kedua tidak menambah baris', (await notifs()).length === jumlahAwal, `${jumlahAwal} -> ${(await notifs()).length}`)

  await sql`DELETE FROM notifications WHERE no_usulan = ${KUNCI}`
  await notifGantiNamaRenaksi(TH, [{ ...ganti, dari: 'PROG TANPA PEMAKAI', ke: 'PROG TANPA PEMAKAI BARU' }], KREATOR)
  cek('Ganti nama tanpa pemakai tidak mengirim notifikasi', (await notifs()).length === 0, `n=${(await notifs()).length}`)

  console.log('\n── Hapus Renaksi ──')
  await sql`UPDATE kinerja_master SET renaksi_indikator_id = ${raId}
    WHERE tahun = ${String(TH)} AND nama = ${NAMA_LAMA}`
  await notifHapusRenaksi(TH, [raId], KREATOR)
  const r2 = await notifs()
  cek('Hapus baris yang dipakai E-Anggaran/IKI membuat notifikasi', r2.length > 0, `n=${r2.length}`)
  cek('Pesan hapus menyebut E-Anggaran dan IKI', r2.some(r => r.pesan.includes('E-Anggaran') && r.pesan.includes('IKI')), r2[0]?.pesan ?? '')
  cek('Hapus: penerima lain dapat, pembuat tidak', r2.some(r => r.recipient === PENERIMA) && !r2.some(r => r.recipient === KREATOR))

  await sql`DELETE FROM notifications WHERE no_usulan = ${KUNCI}`
  await notifHapusRenaksi(TH, [999999999], KREATOR)
  cek('Hapus id tanpa pemakai tidak mengirim notifikasi', (await notifs()).length === 0, `n=${(await notifs()).length}`)
}

try {
  await main()
} catch (e) {
  gagal.push(`lemparan: ${(e as Error).message}`)
  console.log(' GAGAL', e)
} finally {
  await bersih().catch(e => console.log(' GAGAL bersihkan:', e))
}

console.log(`\n${lulus} lulus, ${gagal.length} gagal${gagal.length ? ': ' + gagal.join(', ') : ''}`)
process.exit(gagal.length ? 1 : 0)
