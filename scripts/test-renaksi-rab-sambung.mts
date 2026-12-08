// scripts/test-renaksi-rab-sambung.mts — RAB di modul lain (konsep RAB §11, §22): tabel tertaut LKJIP, pita di RKO
// E-Anggaran, kabar "RAB melebihi pagu" di RIMA.
// Jalankan: npx tsx --env-file=.env.local scripts/test-renaksi-rab-sambung.mts   (bagian D: MySQL kotak pasir 2063)
//
// A sumber LKJIP "Renaksi · RAB" (murni, dengan penarik tiruan). B aturan melebihi pagu & kalimat pita. C sambungan.
// D ujung-ke-ujung di basis data: penarik LKJIP dihubungkan ke lapis data yang dipanggil route-nya.

import { readFileSync } from 'node:fs'
import { sql, queryOne } from '../lib/data/db'
import { bakukanIsi, rabMelebihiPagu, totalRab, type BarisRab, type RingkasDokumen } from '../lib/renaksi/rab'
import type { BarisPagu } from '../lib/renaksi/pagu'
import {
  KOLOM_BAWAAN_RENAKSI_RAB, KOLOM_RENAKSI_RAB, barisTabelRab, labelDokumenRab, pilihDokumenRab, setelanRenaksiRab, tarikRenaksiRab,
} from '../lib/lkjip/sumber/renaksi-rab'
import { DAFTAR_SUMBER, URUTAN_SUMBER } from '../lib/lkjip/sumber'
import { DAFTAR_TEMPLAT } from '../lib/lkjip/sumber/templat'
import { GagalTarik, type AmbilJson } from '../lib/lkjip/sumber/umum'
import { kalimatRabSub, kunciSub } from '../lib/kinerja/pagu-renaksi'
import { bacaRab, buatRab, daftarRab, finalkanRab, ringkasRabPerSub, simpanRab, type RabPerSub } from '../lib/data/renaksi-rab'
import { ubahPaguPerubahan, upsertRencanaAksi } from '../lib/data/rencana-aksi'

const T = 2063
let lulus = 0
const gagal: string[] = []
const ok = (n: string, s: unknown, k = '') => {
  if (s) { lulus++; console.log(`  ok  ${n}`) } else { gagal.push(n); console.log(`FAIL  ${n}${k ? ' — ' + k : ''}`) }
}
const tangkap = async (fn: () => unknown) => { try { return await fn() } catch (e) { return e } }
const baca = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
const kode = (p: string) => baca(p).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^[ \t]*\/\/.*$/gm, '')
const urut = (teks: string, ...potongan: string[]) => {
  let posisi = -1
  for (const p of potongan) { posisi = teks.indexOf(p, posisi + 1); if (posisi < 0) return false }
  return true
}
const k = (uid: string, uraian: string, tingkat = 1, keterangan: string | null = null): BarisRab =>
  ({ uid, tipe: 'KELOMPOK', tingkat, uraian, rekening_kode: null, rekening_nama: null, koefisien: null, volume: null, satuan: null, harga_satuan: null, keterangan })
const r = (uid: string, uraian: string, volume: number | null, harga: number | null, lain: Partial<BarisRab> = {}): BarisRab =>
  ({ uid, tipe: 'RINCIAN', tingkat: 1, uraian, rekening_kode: null, rekening_nama: null, koefisien: null, volume, satuan: 'buah', harga_satuan: harga, keterangan: null, ...lain })

const ISI = bakukanIsi([
  r('lepas0000001', 'Lepas di atas', 2, 1000),
  k('kel000000001', 'Media Promosi'),
  r('rin000000001', 'Leaflet', null, 1500, { koefisien: [{ n: 240, s: 'orang' }, { n: 3, s: 'kali' }], satuan: 'lembar', rekening_kode: '5.1.02', rekening_nama: 'Belanja Cetak', keterangan: 'cetak warna' }),
  k('kel000000002', 'Sub kelompok', 2),
  r('rin000000002', 'Pulpen', 2.5, 2500),
  r('rin000000003', 'Belum lengkap', null, null, { satuan: null }),
  k('kel000000003', 'Konsumsi'),
  r('rin000000004', 'Snack', 40, 15000, { satuan: 'OK' }),
])
const TOTAL = totalRab(ISI)   // 2.000 + 1.080.000 + 6.250 + 600.000

// ── A. Sumber LKJIP ───────────────────────────────────────────────────────────
console.log('A. Tabel tertaut LKJIP — Renaksi · RAB')
type Dok = Parameters<typeof labelDokumenRab>[0] & { tahun?: number }
const dok = (x: Partial<Dok>): Dok => ({ id: 1, kegiatan: 'KEG A', sub_kegiatan: 'Sub Satu *****', judul: '', jenis: 'MURNI', status: 'DRAFT', pagu: null, ...x });
{
  const s0 = setelanRenaksiRab({ tahun: 1, dokumen: 9, versi: 'x', tampilan: 'y' }, 2027)
  ok('A1 setelan rusak dinormalkan: tahun dokumen, belum memilih dokumen, versi Berlaku, tampilan Lengkap',
    JSON.stringify(s0) === JSON.stringify({ tahun: 2027, dokumen: '', versi: 'berlaku', tampilan: 'lengkap' })
    && setelanRenaksiRab({ tahun: 2030, dokumen: 'X', versi: 'murni', tampilan: 'kelompok' }, 2027).tampilan === 'kelompok')
  const semua = [dok({ id: 1 }), dok({ id: 2, jenis: 'PERUBAHAN' }), dok({ id: 3, judul: 'Saksi Ahli' }), dok({ id: 4, kegiatan: 'KEG B', judul: 'Saksi Ahli' }), dok({ id: 5, sub_kegiatan: 'Sub Dua' })]
  ok('A2 label dokumen = "Sub Kegiatan — SSK" tanpa bintang penanda; yang senama di kegiatan lain dibedakan nama kegiatannya',
    semua.map(d => labelDokumenRab(d, semua)).join(' | ') === 'Sub Satu | Sub Satu | Sub Satu — Saksi Ahli (KEG A) | Sub Satu — Saksi Ahli (KEG B) | Sub Dua', semua.map(d => labelDokumenRab(d, semua)).join(' | '))
  ok('A3 versi Berlaku = RAB Perubahan bila ada, kalau tidak Murni; versi Murni selalu Murni; label tak dikenal = tidak ada',
    pilihDokumenRab(semua, 'Sub Satu', 'berlaku')?.id === 2 && pilihDokumenRab(semua, 'Sub Satu', 'murni')?.id === 1 && pilihDokumenRab(semua, 'Sub Dua', 'berlaku')?.id === 5
    && pilihDokumenRab(semua, 'Sub Satu — Saksi Ahli (KEG B)', 'berlaku')?.id === 4 && pilihDokumenRab(semua, 'Tidak Ada', 'berlaku') === null)

  const lengkap = barisTabelRab(ISI, 'lengkap')
  ok('A4 lengkap: tiap baris berkunci uid (bertahan lintas Perbarui), kelompok bernomor A / A.1 / B dan tebal, rincian bernomor urut',
    lengkap.map(b => `${b.kunci.slice(4)}:${b.sel.no}`).join(' ') === 'lepas0000001:1 kel000000001:A rin000000001:1 kel000000002:A.1 rin000000002:1 rin000000003:2 kel000000003:B rin000000004:1 JUMLAH:'
    && lengkap[1].tebal === true && lengkap[2].tebal !== true, lengkap.map(b => `${b.kunci.slice(4)}:${b.sel.no}`).join(' '))
  ok('A5 jumlah kelompok (termasuk anak kelompoknya) dan jumlah rincian di kolom yang sama; baris JUMLAH = total dokumen',
    lengkap[1].sel.jumlah === 1_086_250 && lengkap[3].sel.jumlah === 6250 && lengkap[2].sel.jumlah === 1_080_000 && lengkap[5].sel.jumlah === null
    && lengkap.at(-1)!.kunci === 'rab:JUMLAH' && lengkap.at(-1)!.sel.jumlah === TOTAL && TOTAL === 1_688_250)
  ok('A6 isi rincian: koefisien, volume hasil hitungnya, satuan, harga, rekening, keterangan; menjorok mengikuti kelompoknya',
    lengkap[2].sel.koefisien === '240 orang × 3 kali' && lengkap[2].sel.volume === 720 && lengkap[2].sel.satuan === 'lembar' && lengkap[2].sel.harga === 1500
    && lengkap[2].sel.rekening === '5.1.02 - Belanja Cetak' && lengkap[2].sel.keterangan === 'cetak warna' && lengkap[2].indent === 1 && lengkap[4].indent === 2 && lengkap[0].indent === 0)
  const ringkas = barisTabelRab(ISI, 'ringkas')
  ok('A7 ringkas: hanya kelompok yang langsung memegang rincian, dinomori ulang, jumlahnya rincian langsungnya; total tetap',
    ringkas.filter(b => b.tebal && b.kunci !== 'rab:JUMLAH').map(b => `${b.sel.no}:${b.sel.uraian}:${b.sel.jumlah}`).join(' | ') === 'A:Media Promosi:1080000 | B:Sub kelompok:6250 | C:Konsumsi:600000'
    && ringkas.filter(b => !b.tebal).length === 5 && ringkas.at(-1)!.sel.jumlah === TOTAL, ringkas.filter(b => b.tebal).map(b => `${b.sel.no}:${b.sel.uraian}:${b.sel.jumlah}`).join(' | '))
  const kel = barisTabelRab(ISI, 'kelompok')
  ok('A8 kelompok teratas saja: tanpa rincian, rincian yang berdiri sebelum kelompok pertama tetap terhitung ("Tanpa kelompok"); jumlah barisnya = total',
    kel.map(b => `${b.sel.uraian}:${b.sel.jumlah}`).join(' | ') === `Tanpa kelompok:2000 | Media Promosi:1086250 | Konsumsi:600000 | JUMLAH:${TOTAL}`
    && kel.slice(0, -1).reduce((a, b) => a + Number(b.sel.jumlah), 0) === TOTAL, kel.map(b => `${b.sel.uraian}:${b.sel.jumlah}`).join(' | '))
  ok('A9 dokumen tanpa rincian lepas tidak memunculkan baris "Tanpa kelompok"', !barisTabelRab(ISI.slice(1), 'kelompok').some(b => b.kunci === 'rab:TANPA-KELOMPOK'))

  // Penarik tiruan: bentuk balasan = balasan route RAB.
  const daftar = [{ ...dok({ id: 7, pagu: 2_000_000 }), tahun: T }, { ...dok({ id: 8, jenis: 'PERUBAHAN', status: 'FINAL' }), tahun: T }]
  const dipanggil: string[] = []
  const ambil = (balasan: Record<string, unknown>): AmbilJson => async url => { dipanggil.push(url); return (balasan[url] ?? { ok: false, status: 404, message: 'tidak ada' }) as never }
  const jawab = { [`/api/rencana-aksi/rab?tahun=${T}`]: { ok: true, data: daftar }, [`/api/rencana-aksi/rab?tahun=${T}&id=7`]: { ok: true, dokumen: daftar[0], baris: ISI }, [`/api/rencana-aksi/rab?tahun=${T}&id=8`]: { ok: true, dokumen: daftar[1], baris: ISI.slice(0, 1) } }
  const belum = await tarikRenaksiRab(setelanRenaksiRab({ tahun: T }, T), ambil(jawab))
  ok('A10 belum memilih dokumen: tidak ada baris, daftar dokumen tersedia untuk dipilih, dan isi dokumen belum ditarik',
    belum.baris.length === 0 && belum.pilihan?.dokumen.join() === 'Sub Satu' && /Pilih dokumen RAB dulu/.test(belum.catatan[0]) && dipanggil.length === 1)
  const murni = await tarikRenaksiRab(setelanRenaksiRab({ tahun: T, dokumen: 'Sub Satu', versi: 'murni' }, T), ambil(jawab))
  ok('A11 versi Murni: isi dokumen Murni ditarik; catatan menyebut pagu dokumen & rincian yang belum lengkap',
    murni.baris.length === 9 && murni.baris.at(-1)!.sel.jumlah === TOTAL && murni.catatan.some(c => /Pagu dokumen Rp 2\.000\.000; total RAB Rp 1\.688\.250/.test(c)) && murni.catatan.some(c => /^1 rincian belum punya/.test(c)))
  ok('A12 `info` (lencana "Ada versi lebih baru") hanya untuk "sudah ada RAB Perubahan"; kabar draf masuk catatan',
    murni.info?.length === 1 && /sudah punya RAB Perubahan/.test(murni.info[0]) && murni.catatan.filter(c => /masih draf/.test(c)).length === 1
    && !murni.catatan.some(c => /Perubahan/.test(c)), JSON.stringify([murni.info, murni.catatan]))
  const berlaku = await tarikRenaksiRab(setelanRenaksiRab({ tahun: T, dokumen: 'Sub Satu' }, T), ambil(jawab))
  ok('A13 versi Berlaku menarik RAB Perubahan; dokumen final tanpa kabar & tanpa catatan draf; ringkasan menyebut versi & statusnya',
    berlaku.baris.length === 2 && berlaku.info === undefined && !berlaku.catatan.some(c => /draf/.test(c)) && /Sub Satu 2063 · Perubahan · final/.test(berlaku.ringkas), berlaku.ringkas)
  const eAkses = await tangkap(() => tarikRenaksiRab(setelanRenaksiRab({ tahun: T }, T), async () => ({ ok: false, status: 403, message: 'x' }) as never))
  const eHilang = await tangkap(() => tarikRenaksiRab(setelanRenaksiRab({ tahun: T, dokumen: 'Sudah Dihapus' }, T), ambil(jawab)))
  ok('A14 tanpa izin menu RAB: kalimatnya menyebut modulnya; dokumen yang tidak ada lagi: kalimat, bukan tabel kosong diam-diam',
    eAkses instanceof GagalTarik && /Butuh akses Rencana Aksi \(menu RAB\)/.test(eAkses.message) && eHilang instanceof GagalTarik && /tidak ditemukan lagi/.test(eHilang.message))
  const kosongTahun = await tarikRenaksiRab(setelanRenaksiRab({ tahun: T }, T), async () => ({ ok: true, data: [] }) as never)
  ok('A15 tahun tanpa dokumen RAB: dijelaskan', kosongTahun.baris.length === 0 && /Belum ada dokumen RAB tahun 2063/.test(kosongTahun.catatan[0]))

  ok('A16 terdaftar: pemilih sumber, registry, skema simpan, dan templat — kolom bawaan & kolom templat ada di katalognya',
    URUTAN_SUMBER.includes('renaksi-rab') && DAFTAR_SUMBER['renaksi-rab'].modul === 'Rencana Aksi' && kode('lib/lkjip/schemas.ts').includes("'kinerja-detail', 'renaksi-rab'] as const")
    && KOLOM_BAWAAN_RENAKSI_RAB.every(x => KOLOM_RENAKSI_RAB.some(c => c.kunci === x))
    && DAFTAR_TEMPLAT.filter(t => t.sumber === 'renaksi-rab').length === 1
    && DAFTAR_TEMPLAT.find(t => t.sumber === 'renaksi-rab')!.kolom.every(c => c.taut.isi.jenis !== 'sumber' || KOLOM_RENAKSI_RAB.some(x => x.kunci === (c.taut.isi as { kunci: string }).kunci)))
}

// ── B. Melebihi pagu & kalimat pita ───────────────────────────────────────────
console.log('\nB. RAB melebihi pagu & pita RKO')
{
  const baris = (id: number, sub: string, pagu: { sumber: string; pagu: number | null; pagu_perubahan: number | null }[] | null): BarisPagu =>
    ({ id, level: 'sub-kegiatan', program: 'P', kegiatan: 'K', sub_kegiatan: sub, tujuan: null, sasaran: null, induk_indikator_id: null, anggaran_nominal: null, pagu_rincian: pagu }) as unknown as BarisPagu
  const rows = [baris(1, 'Sub A', [{ sumber: 'BLUD', pagu: 10_000_000, pagu_perubahan: 14_000_000 }]), baris(2, 'Sub B', [{ sumber: 'BLUD', pagu: 5_000_000, pagu_perubahan: null }]), baris(3, 'Sub C', null)]
  const d = (id: number, sub: string, total: number, lain: Partial<RingkasDokumen> = {}): RingkasDokumen => ({ id, program: 'P', kegiatan: 'K', sub_kegiatan: sub, jenis: 'MURNI', sumber: '', pagu: null, total, ...lain })
  const lebih = rabMelebihiPagu(rows, [d(1, 'Sub A', 7_000_000), d(2, 'Sub A', 5_000_000), d(3, 'Sub B', 5_000_000), d(4, 'Sub C', 99_000_000), d(5, 'Sub A', 13_000_000, { jenis: 'PERUBAHAN' })])
  ok('B1 jumlah semua dokumen satu sub kegiatan lawan pagunya: yang lebih dilaporkan dengan kelebihannya; yang pas dan yang belum berpagu tidak',
    lebih.length === 1 && lebih[0].sub_kegiatan === 'Sub A' && lebih[0].jenis === 'MURNI' && lebih[0].lebih === 2_000_000, JSON.stringify(lebih))
  ok('B2 RAB Perubahan dibanding pagu berlaku (bukan pagu Murni)',
    rabMelebihiPagu(rows, [d(5, 'Sub A', 13_000_000, { jenis: 'PERUBAHAN' })]).length === 0 && rabMelebihiPagu(rows, [d(5, 'Sub A', 15_000_000, { jenis: 'PERUBAHAN' })])[0]?.lebih === 1_000_000)
  ok('B3 dokumen yang jebol pagu dokumennya sendiri dihitung dengan totalnya (bukan pagunya yang lebih kecil)',
    rabMelebihiPagu(rows, [d(1, 'Sub B', 6_000_000, { pagu: 1_000_000 })])[0]?.lebih === 1_000_000 && rabMelebihiPagu(rows, []).length === 0)

  const rab: RabPerSub[] = [
    { program: 'P ***', kegiatan: 'K', sub_kegiatan: 'Sub A', jenis: 'MURNI', dokumen: 2, final: 1, total: 12_000_000 },
    { program: 'P', kegiatan: 'K', sub_kegiatan: 'Sub A', jenis: 'PERUBAHAN', dokumen: 1, final: 0, total: 13_000_000 },
    { program: 'P', kegiatan: 'K', sub_kegiatan: 'Sub B', jenis: 'MURNI', dokumen: 1, final: 0, total: 5_000_000 },
  ]
  ok('B4 kalimat pita: Murni dan Perubahan disebut terpisah, jumlah dokumen + yang final + total; nama dicocokkan seperti pembanding pagu (bintang tidak membedakan)',
    kalimatRabSub(rab, kunciSub('P', 'K', 'Sub A')) === 'RAB: 2 dokumen (1 final), Rp 12.000.000 · RAB Perubahan: 1 dokumen, Rp 13.000.000'
    && kalimatRabSub(rab, kunciSub('P', 'K', 'Sub B')) === 'RAB: 1 dokumen, Rp 5.000.000', kalimatRabSub(rab, kunciSub('P', 'K', 'Sub A')))
  ok('B5 sub kegiatan tanpa RAB, atau balasan lama tanpa `rab`: tidak ada kalimat', kalimatRabSub(rab, kunciSub('P', 'K', 'Sub Z')) === '' && kalimatRabSub(undefined, kunciSub('P', 'K', 'Sub A')) === '')
}

// ── C. Sambungan ──────────────────────────────────────────────────────────────
console.log('\nC. Sambungan')
{
  const rt = kode('app/api/kinerja/pagu-renaksi/route.ts')
  ok('C1 pita RKO: `rab` ditambahkan di balasan yang sudah ada — sesudah sakelar & akses E-Anggaran, tanpa route baru',
    urut(rt, 'await kinerjaMati(session.role)', 'hasAppAccess(session.userId, session.role, isKinerjaRole)', 'ringkasRabPerSub(tahun)', 'return NextResponse.json({ ok: true, ...bahan, rab });'))
  ok('C1b pita RKO: akun yang menu RAB-nya ditutup tidak menerima keterangan RAB (bukan pintu belakang)',
    urut(rt, "const rabTertutup = (await petaIzinRenaksi(session.userId, session.role)).rab === 'TIDAK';", 'rabTertutup ? [] : ringkasRabPerSub(tahun)'))
  const pita = kode('components/kinerja/PaguRenaksiPita.tsx')
  ok('C2 pita menulisnya sebagai keterangan saja — tidak masuk pembanding pagu', pita.includes("kalimatRabSub(bahan?.rab, b.kunci).replace(/Rp /g, 'Rp\\u00a0')") && pita.includes('Hanya keterangan, tidak ikut dibandingkan.')
    && !/rab/i.test(kode('lib/kinerja/pagu-renaksi.ts').slice(0, kode('lib/kinerja/pagu-renaksi.ts').indexOf('export function kalimatRabSub')).replace(/import type \{ RabPerSub \}[^\n]*/, '')))
  const rima = kode('lib/rima/rencana-aksi-provider.ts')
  const inbox = rima.slice(rima.indexOf('export async function rencanaAksiInboxCount('), rima.indexOf('export async function runRencanaAksiQuery('))
  ok('C3 RIMA: izin menu RAB diperiksa SEBELUM data dibaca; menu ditutup = tidak ada kabar',
    urut(inbox, "(await petaIzinRenaksi(userId, role)).rab === 'TIDAK') return kosong;", 'listRencanaAksi(tahun,', 'daftarRab(tahun)', 'rabMelebihiPagu(sub, dokumen)'))
  ok('C4 RIMA: tahun berjalan (WIB), aturan yang sama dengan daftar RAB, hanya membaca', inbox.includes('Number(tanggalHariIniWIB().slice(0, 4))') && !/INSERT|UPDATE |DELETE |withTransaction/.test(rima))
  const ss = kode('app/(dashboard)/lkjip/[id]/SetelanSumber.tsx')
  ok('C5 LKJIP: setelan RAB = dokumen (dipilih sesudah menarik), versi, tampilan — satu komponen pemilih untuk PK dan RAB',
    urut(ss, "sumberId === 'renaksi-rab' ?", '<PilihDariTarikan kunci="dokumen"', "onUbah('versi', e.target.value)", "onUbah('tampilan', e.target.value)")
    && ss.includes('<PilihDariTarikan kunci="pihak"') && !ss.includes('function PilihPihak('))
  const sb = kode('lib/lkjip/sumber/renaksi-rab.ts')
  ok('C6 LKJIP menarik lewat GET menu RAB yang ada (pagar modul & izin Lihat berlaku sendiri) — tanpa route baru, tanpa impor lapis data',
    sb.includes('await ambil(`/api/rencana-aksi/rab?tahun=${s.tahun}`)') && sb.includes('await ambil(`/api/rencana-aksi/rab?tahun=${s.tahun}&id=${dok.id}`)') && !/from '@\/lib\/data\/(db|renaksi-rab)'/.test(sb.replace(/import type[^\n]*/g, '')))
}

// ── D. Lapis data (MySQL kotak pasir) ─────────────────────────────────────────
console.log(`\nD. Lapis data (kotak pasir ${T})`)
const bersih = async () => {
  await sql`DELETE FROM renaksi_rab WHERE tahun = ${T}`
  await sql`DELETE FROM rencana_aksi WHERE tahun = ${T}`
  await sql`DELETE FROM renaksi_pagu_perubahan WHERE tahun = ${T}`
  await sql`DELETE FROM renaksi_ganti_nama WHERE tahun = ${T}`
  await sql`DELETE FROM blud_locks WHERE entity = 'RA_TAHUN' AND key_id = ${String(T)}`
}
let adaDb = true
try { await bersih() } catch (e) { adaDb = false; ok('D0 MySQL kotak pasir tersambung (jalankan dengan --env-file=.env.local)', false, String(e)) }
if (adaDb) {
  const uid = Number((await queryOne<{ id: number }>(sql`SELECT id FROM users LIMIT 1`))!.id)
  const dasar = { tahun: T, jenis: 'Akumulatif' as const, satuan: '%', target_rpjmd: 100, target_tahunan: 100, q1_target: 25, q2_target: 25, q3_target: 25, q4_target: 25 }
  try {
    await upsertRencanaAksi({ ...dasar, level: 'program', program: 'PROG SAMBUNG', indikator: 'IND P' }, uid)
    await upsertRencanaAksi({ ...dasar, level: 'kegiatan', program: 'PROG SAMBUNG', kegiatan: 'KEG SAMBUNG', indikator: 'IND K' }, uid)
    await upsertRencanaAksi({ ...dasar, level: 'sub-kegiatan', program: 'PROG SAMBUNG', kegiatan: 'KEG SAMBUNG', sub_kegiatan: 'SUB SAMBUNG', indikator: 'IND S', pagu_rincian: [{ sumber: 'BLUD', pagu: 1_000_000, pagu_perubahan: null }] }, uid)
    const identitas = { tahun: T, program: 'PROG SAMBUNG', kegiatan: 'KEG SAMBUNG', sub_kegiatan: 'SUB SAMBUNG', jenis: 'MURNI' as const, judul: '', sumber: '', pagu: null as number | null }
    const id1 = await buatRab(identitas, uid)
    await simpanRab({ id: id1, tahun: T, expected_version: 0, judul: '', sumber: '', pagu: 2_000_000, catatan: null, baris: ISI }, uid)
    const id2 = await buatRab({ ...identitas, judul: 'SSK Dua' }, uid)
    await simpanRab({ id: id2, tahun: T, expected_version: 0, judul: 'SSK Dua', sumber: '', pagu: null, catatan: null, baris: [k('', 'A'), r('', 'a', 2, 1000)] }, uid)
    await finalkanRab(T, id2, 1, uid)
    // Dokumen yang baru dibuat dan belum berisi: tetap sebuah dokumen.
    await buatRab({ ...identitas, judul: 'SSK Kosong' }, uid)

    const per = await ringkasRabPerSub(T)
    ok('D1 ringkasan per sub kegiatan untuk pita RKO: jumlah dokumen, yang final, dan total semua dokumennya',
      per.length === 1 && per[0].sub_kegiatan === 'SUB SAMBUNG' && per[0].jenis === 'MURNI' && per[0].dokumen === 3 && per[0].final === 1 && per[0].total === TOTAL + 2000, JSON.stringify(per))
    await ubahPaguPerubahan(T, 'mulai', uid)
    const idP = await buatRab({ ...identitas, jenis: 'PERUBAHAN' }, uid)
    await simpanRab({ id: idP, tahun: T, expected_version: 0, judul: '', sumber: '', pagu: null, catatan: null, baris: [k('', 'A'), r('', 'perubahan', 3, 1000)] }, uid)
    const per2 = await ringkasRabPerSub(T)
    ok('D2 RAB Perubahan dijumlah terpisah dari Murni; dokumen tanpa baris tetap terhitung sebagai dokumen',
      per2.find(x => x.jenis === 'PERUBAHAN')?.total === 3000 && per2.find(x => x.jenis === 'MURNI')?.dokumen === 3
      && kalimatRabSub(per2, kunciSub('PROG SAMBUNG', 'KEG SAMBUNG', 'SUB SAMBUNG')) === `RAB: 3 dokumen (1 final), Rp ${(TOTAL + 2000).toLocaleString('id-ID')} · RAB Perubahan: 1 dokumen, Rp 3.000`)

    // Penarik LKJIP disambungkan ke lapis data yang dipanggil route GET-nya.
    const ambil: AmbilJson = async url => {
      const q = new URL(url, 'http://x').searchParams
      if (q.get('id')) { const isi = await bacaRab(Number(q.get('tahun')), Number(q.get('id'))); return (isi ? { ok: true, ...JSON.parse(JSON.stringify(isi)) } : { ok: false, status: 404, message: 'tidak ada' }) as never }
      return { ok: true, data: JSON.parse(JSON.stringify(await daftarRab(Number(q.get('tahun'))))) } as never
    }
    const awal = await tarikRenaksiRab(setelanRenaksiRab({ tahun: T }, T), ambil)
    ok('D3 ujung-ke-ujung: daftar dokumen setahun jadi pilihan (Murni & Perubahan berbagi satu label)', awal.pilihan?.dokumen.join(' | ') === 'SUB SAMBUNG | SUB SAMBUNG — SSK Dua | SUB SAMBUNG — SSK Kosong', awal.pilihan?.dokumen.join(' | '))
    const tabel = await tarikRenaksiRab(setelanRenaksiRab({ tahun: T, dokumen: 'SUB SAMBUNG', versi: 'murni' }, T), ambil)
    ok('D4 isi dokumen Murni tertarik utuh: kunci baris = uid tersimpan, JUMLAH = total dokumen di basis data',
      tabel.baris.length === 9 && tabel.baris[1].kunci === 'rab:kel000000001' && tabel.baris.at(-1)!.sel.jumlah === TOTAL && (await bacaRab(T, id1))!.dokumen.total === TOTAL)
    const berlaku = await tarikRenaksiRab(setelanRenaksiRab({ tahun: T, dokumen: 'SUB SAMBUNG' }, T), ambil)
    ok('D5 versi Berlaku beralih sendiri ke RAB Perubahan yang terbit belakangan', berlaku.baris.at(-1)!.sel.jumlah === 3000 && /Perubahan · draf/.test(berlaku.ringkas))
    // Simpan ulang dokumen: uid bertahan, jadi kunci baris tabel tertaut tidak berganti (baris tersembunyi & isian tangan tetap menempel).
    const sesudah = (await bacaRab(T, id1))!
    await simpanRab({ id: id1, tahun: T, expected_version: sesudah.dokumen.version, judul: '', sumber: '', pagu: 2_000_000, catatan: null, baris: sesudah.baris.map(b => (b.uraian === 'Snack' ? { ...b, harga_satuan: 20000 } : b)) }, uid)
    const tabel2 = await tarikRenaksiRab(setelanRenaksiRab({ tahun: T, dokumen: 'SUB SAMBUNG', versi: 'murni' }, T), ambil)
    ok('D6 sesudah dokumen disimpan ulang: kunci baris sama persis, hanya angkanya yang berubah',
      tabel2.baris.map(b => b.kunci).join() === tabel.baris.map(b => b.kunci).join() && tabel2.baris.at(-1)!.sel.jumlah === TOTAL + 200_000)
  } catch (e) {
    ok('D bagian basis data selesai tanpa galat tak terduga', false, e instanceof Error ? `${e.name}: ${e.message}\n${e.stack?.split('\n').slice(1, 4).join('\n')}` : String(e))
  } finally {
    await bersih()
    console.log(`  (kotak pasir ${T} dibersihkan)`)
  }
}

console.log(`\n${lulus} lulus, ${gagal.length} gagal`)
if (gagal.length) { for (const g of gagal) console.log('  ✗ ' + g) }
process.exit(gagal.length ? 1 : 0)
