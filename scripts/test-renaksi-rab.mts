// scripts/test-renaksi-rab.mts — RAB sub kegiatan Rencana Aksi, Tahap 1 (docs/konsep/renaksi/CONCEPT-renaksi-rab.md).
// Jalankan: npx tsx --env-file=.env.local scripts/test-renaksi-rab.mts   (bagian B: MySQL kotak pasir 2069)
//
// A aturan murni (lib/renaksi/rab.ts). B lapis data + kait di jalur tulis Renaksi yang sudah ada (ganti nama,
// hapus indikator terakhir, impor). C sambungan route & layar, dicocokkan ke sumbernya per badan fungsi.

import { readFileSync } from 'node:fs'
import { sql, queryOne } from '../lib/data/db'
import {
  AMBANG_TURUN_RAB, BATAS_BARIS_RAB, alasanTolakRab, bacaRupiah, bakukanBaris, bandingPaguDokumen, barisBaru, bebanDokumen,
  hurufKelompok, jumlahRincian, kelompokkanRab, kunciSubRab, peringatanRab, ringkasSub, sidikRab, subMelebihiPagu, totalRab,
  tulisKoefisien, tulisRupiah, volumeBaris, volumeDariKoefisien, type BarisRab, type KopRab, type RingkasDokumen,
} from '../lib/renaksi/rab'
import { RabError, bacaRab, buatRab, daftarRab, hapusRab, saranRekening, simpanRab } from '../lib/data/renaksi-rab'
import { RaMasihPunyaRabError, RaRabJadiYatimError } from '../lib/data/renaksi-rab-kait'
import { upsertRencanaAksi, getRencanaAksiById, deleteRencanaAksi, ubahPaguPerubahan } from '../lib/data/rencana-aksi'
import { commitImportRenaksi, type CommitRow } from '../lib/renaksi/import-data'
import { MENU_RENAKSI, bolehEdit, izinMenu } from '../lib/renaksi/peran'

const T = 2069
let lulus = 0
const gagal: string[] = []
const ok = (n: string, s: unknown, k = '') => {
  if (s) { lulus++; console.log(`  ok  ${n}`) } else { gagal.push(n); console.log(`FAIL  ${n}${k ? ' — ' + k : ''}`) }
}
const tangkap = async (fn: () => Promise<unknown>) => { try { return await fn() } catch (e) { return e } }
const kodeGalat = async (fn: () => Promise<unknown>) => { const e = await tangkap(fn); return e instanceof RabError ? e.kode : `bukan RabError: ${String(e)}` }
const baca = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
const kode = (p: string) => baca(p).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^[ \t]*\/\/.*$/gm, '')
/** Badan fungsi: `{` pertama sesudah daftar parameternya, sampai pasangannya. */
function badan(src: string, penanda: string): string {
  const i = src.indexOf(penanda)
  if (i < 0) return ''
  let dalam = 0, j = i + penanda.length - 1
  for (; j < src.length; j++) {
    if (src[j] === '(') dalam++
    else if (src[j] === ')' && --dalam === 0) break
  }
  const buka = src.indexOf(' {', j) + 1
  dalam = 0
  for (let k = buka; k > 0 && k < src.length; k++) {
    if (src[k] === '{') dalam++
    else if (src[k] === '}' && --dalam === 0) return src.slice(buka, k + 1)
  }
  return ''
}
const urut = (teks: string, ...potongan: string[]) => {
  let posisi = -1
  for (const p of potongan) { posisi = teks.indexOf(p, posisi + 1); if (posisi < 0) return false }
  return true
}

const rincian = (uraian: string, isi: Partial<BarisRab> = {}): BarisRab => ({ ...barisBaru('RINCIAN'), uraian, ...isi })
const kelompok = (uraian: string): BarisRab => ({ ...barisBaru('KELOMPOK'), uraian })
const KOP: KopRab = { judul: '', sumber: '', pagu: null, catatan: null }

// ── A. Aturan murni ───────────────────────────────────────────────────────────
console.log('\nA. Aturan murni')
{
  ok('A1 koefisien 240 orang × 3 kali = 720', volumeDariKoefisien([{ n: 240, s: 'orang' }, { n: 3, s: 'kali' }]) === 720)
  ok('A2 faktor nol tidak ikut dikalikan; semua kosong = bukan koefisien',
    volumeDariKoefisien([{ n: 5, s: 'org' }, { n: 0, s: '' }]) === 5 && volumeDariKoefisien([{ n: 0, s: '' }]) === null && volumeDariKoefisien(null) === null)
  ok('A3 koefisien menang atas volume ketikan', volumeBaris({ koefisien: [{ n: 2, s: '' }, { n: 2.5, s: '' }], volume: 99 }) === 5)
  ok('A4 jumlah = volume × harga, rupiah bulat (2,675 × 1.000 = 2.680, bukan 2.670)',
    jumlahRincian(rincian('x', { volume: 2.675, harga_satuan: 1000 })) === 2680)
  ok('A5 volume atau harga belum diisi → null, bukan 0; nol sungguhan tetap 0',
    jumlahRincian(rincian('x', { volume: 3 })) === null && jumlahRincian(rincian('x', { harga_satuan: 5 })) === null
    && jumlahRincian(rincian('x', { volume: 0, harga_satuan: 5 })) === 0)
  ok('A6 baris kelompok tidak punya jumlah walau membawa angka', jumlahRincian({ ...kelompok('K'), volume: 2, harga_satuan: 5 }) === null)

  const b = bakukanBaris({ tipe: 'RINCIAN', uraian: '  Snack   rapat ', rekening_kode: ' ', rekening_nama: null, koefisien: [{ n: 10, s: ' org ' }, { n: 0, s: 'x' }], volume: 777, satuan: ' OK ', harga_satuan: 15000.4, keterangan: '' })
  ok('A7 bentuk baku: teks dirapikan, kosong jadi null, volume = hasil koefisien (isian klien diabaikan)',
    b.uraian === 'Snack rapat' && b.rekening_kode === null && b.volume === 10 && b.satuan === 'OK' && b.harga_satuan === 15000
    && b.keterangan === null && JSON.stringify(b.koefisien) === '[{"n":10,"s":"org"}]', JSON.stringify(b))
  const bk = bakukanBaris({ ...rincian('K', { volume: 2, harga_satuan: 5, rekening_kode: '5.1', koefisien: [{ n: 2, s: '' }] }), tipe: 'KELOMPOK' })
  ok('A8 bentuk baku kelompok membuang angka & rekening', bk.volume === null && bk.harga_satuan === null && bk.rekening_kode === null && bk.koefisien === null)

  const isi = [kelompok('A'), rincian('a1', { volume: 2, harga_satuan: 100 })]
  ok('A9 sidik: spasi berlebih tidak dianggap perubahan',
    sidikRab(KOP, isi) === sidikRab({ ...KOP, judul: '  ' }, [kelompok(' A '), rincian('a1 ', { volume: 2, harga_satuan: 100 })]))
  ok('A10 sidik berubah bila harga, urutan, atau pagu dokumen berubah',
    sidikRab(KOP, isi) !== sidikRab(KOP, [isi[0], { ...isi[1], harga_satuan: 101 }])
    && sidikRab(KOP, isi) !== sidikRab(KOP, [isi[1], isi[0]]) && sidikRab(KOP, isi) !== sidikRab({ ...KOP, pagu: 1 }, isi))

  const pohon = [rincian('lepas', { volume: 1, harga_satuan: 7 }), kelompok('A'), rincian('a1', { volume: 2, harga_satuan: 100 }), rincian('a2', { volume: 1, harga_satuan: 50 }), kelompok('B'), kelompok('C'), rincian('c1', { volume: 1, harga_satuan: 1 })]
  const kel = kelompokkanRab(pohon)
  ok('A11 rincian milik kelompok terdekat di atasnya; yang mendahului kelompok pertama berindeks -1',
    kel.length === 4 && kel[0].indeks === -1 && kel[0].nomor === -1 && kel[0].total === 7
    && kel[1].indeks === 1 && kel[1].nomor === 0 && JSON.stringify(kel[1].rincian) === '[2,3]' && kel[1].total === 250
    && kel[2].rincian.length === 0 && kel[3].nomor === 2 && kel[3].total === 1, JSON.stringify(kel))
  ok('A12 total dokumen = jumlah semua rincian', totalRab(pohon) === 258)
  ok('A13 huruf kelompok A…Z, AA, AB', hurufKelompok(0) === 'A' && hurufKelompok(25) === 'Z' && hurufKelompok(26) === 'AA' && hurufKelompok(27) === 'AB')
  ok('A14 koefisien ditulis "240 orang × 3 kali"', tulisKoefisien([{ n: 240, s: 'orang' }, { n: 3, s: 'kali' }]) === '240 orang × 3 kali')

  ok('A15 ditolak: uraian kosong, angka negatif, lebih dari batas baris, pagu negatif',
    /uraian belum diisi/.test(alasanTolakRab(KOP, [rincian(' ')]) ?? '')
    && /volume tidak boleh negatif/.test(alasanTolakRab(KOP, [rincian('x', { volume: -1 })]) ?? '')
    && /harga satuan tidak boleh negatif/.test(alasanTolakRab(KOP, [rincian('x', { harga_satuan: -1 })]) ?? '')
    && /Paling banyak/.test(alasanTolakRab(KOP, Array.from({ length: BATAS_BARIS_RAB + 1 }, (_, i) => rincian(`r${i}`))) ?? '')
    && /Pagu dokumen/.test(alasanTolakRab({ ...KOP, pagu: -5 }, []) ?? ''))
  ok('A16 dokumen kosong & rincian tanpa angka boleh disimpan sebagai draf', alasanTolakRab(KOP, []) === null && alasanTolakRab(KOP, [kelompok('A'), rincian('x')]) === null)

  const ingat = peringatanRab([rincian('lepas', { volume: 1, harga_satuan: 1 }), kelompok('A'), rincian('Sama', { volume: 0, harga_satuan: 5 }), rincian('sama', { volume: 1 }), kelompok('Kosong')])
  const pesan = (i: number) => ingat.filter(p => p.indeks === i).map(p => p.pesan).join(' | ')
  ok('A17 peringatan sebaris: di luar kelompok, volume nol, harga kosong, uraian kembar, kelompok kosong',
    /belum masuk kelompok/.test(pesan(0)) && /Volume nol/.test(pesan(2)) && /Harga satuan belum diisi/.test(pesan(3))
    && /Uraian sama dengan baris 3/.test(pesan(3)) && /belum punya rincian/.test(pesan(4)) && pesan(1) === '', JSON.stringify(ingat))

  ok('A18 banding pagu dokumen: tanpa pagu, pas, sisa, lebih',
    bandingPaguDokumen(5, null).keadaan === 'tanpa-pagu' && bandingPaguDokumen(5, 5).keadaan === 'pas'
    && bandingPaguDokumen(3, 5).keadaan === 'kurang' && bandingPaguDokumen(3, 5).selisih === 2
    && bandingPaguDokumen(9, 5).keadaan === 'lebih' && bandingPaguDokumen(9, 5).selisih === -4)

  const dok = (id: number, isiDok: Partial<RingkasDokumen>): RingkasDokumen => ({ id, program: 'P', kegiatan: 'K', sub_kegiatan: 'S', jenis: 'MURNI', sumber: '', pagu: null, total: 0, ...isiDok })
  ok('A19 beban dokumen = pagu dokumennya, atau totalnya bila sudah lebih besar / belum berpagu',
    bebanDokumen({ pagu: 100, total: 40 }) === 100 && bebanDokumen({ pagu: 100, total: 140 }) === 140 && bebanDokumen({ pagu: null, total: 30 }) === 30)
  const pagu = { total: 1000, perSumber: [{ sumber: 'APBD', nilai: 600 }, { sumber: 'BLUD', nilai: 400 }] }
  const aman = ringkasSub('k', [dok(1, { sumber: 'APBD', pagu: 600, total: 100 }), dok(2, { sumber: 'blud', pagu: 400, total: 400 })], pagu)
  ok('A20 jumlah dokumen pas dengan pagu Renaksi = tidak melebihi', !subMelebihiPagu(aman) && aman.beban === 1000 && aman.totalRab === 500 && aman.paguRenaksi === 1000)
  const jebol = ringkasSub('k', [dok(1, { sumber: 'APBD', pagu: 500, total: 700 }), dok(2, { pagu: 200, total: 0 })], pagu)
  ok('A21 per sumber: dokumen bersumber dibanding pagu sumbernya; dokumen tanpa sumber hanya ikut total',
    jebol.lebihTotal === 0 && jebol.lebihSumber.length === 1 && jebol.lebihSumber[0].beban === 700 && jebol.lebihSumber[0].pagu === 600 && subMelebihiPagu(jebol), JSON.stringify(jebol))
  ok('A21b sumber dicocokkan tanpa membedakan huruf besar-kecil ("blud" = "BLUD")',
    ringkasSub('k', [dok(1, { sumber: 'blud', total: 500 })], pagu).lebihSumber.length === 1)
  const lama = ringkasSub('k', [dok(1, { total: 500 })], { total: 1000, perSumber: [{ sumber: '', nilai: 100 }, { sumber: 'BLUD', nilai: 900 }] })
  ok('A21c dokumen tanpa sumber tidak dibandingkan dengan pagu "tanpa sumber" Renaksi — hanya dengan totalnya', lama.lebihSumber.length === 0 && lama.lebihTotal === 0)
  const total = ringkasSub('k', [dok(1, { pagu: 900, total: 0 }), dok(2, { total: 250 })], pagu)
  ok('A22 total melebihi pagu Renaksi walau tak satu pun dokumennya bersumber', total.lebihTotal === 150 && total.lebihSumber.length === 0 && subMelebihiPagu(total))
  ok('A23 sub kegiatan tanpa pagu tidak pernah "melebihi"', !subMelebihiPagu(ringkasSub('k', [dok(1, { total: 999 })], null)))
  ok('A24 kunci sub membedakan program, kegiatan, sub', kunciSubRab('A', 'B', 'C') !== kunciSubRab('A B', '', 'C') && kunciSubRab('A', null, 'C') === kunciSubRab('A', '', 'C'))

  ok('A25 baca rupiah: titik = ribuan, koma = sen; "1.00" adalah "1.000" yang sedang dihapus satu angkanya',
    bacaRupiah('15.000') === 15000 && bacaRupiah('Rp 15.000,00') === 15000 && bacaRupiah('15000') === 15000 && bacaRupiah('1.00') === 100
    && bacaRupiah('1.500,5') === 1501 && bacaRupiah('15,000') === 15000 && bacaRupiah('') === null && bacaRupiah('abc') === null
    && tulisRupiah(1250000) === '1.250.000' && tulisRupiah(null) === '')
  ok('A26 menu RAB: bawaan Ubah untuk semua peran, bisa dipersempit, bukan pintu modul',
    (MENU_RENAKSI as readonly string[]).includes('rab') && bolehEdit('PROGRAM', 'rab') && izinMenu('PROGRAM', 'rab', 'LIHAT') === 'LIHAT' && izinMenu('PROGRAM', 'rab', 'TIDAK') === 'TIDAK')
}

// ── B. Lapis data (MySQL kotak pasir) ─────────────────────────────────────────
const bersih = async () => {
  await sql`DELETE FROM renaksi_rab WHERE tahun = ${T}`
  await sql`DELETE FROM rencana_aksi WHERE tahun = ${T}`
  await sql`DELETE FROM renaksi_pagu_perubahan WHERE tahun = ${T}`
  await sql`DELETE FROM renaksi_ganti_nama WHERE tahun = ${T}`
  // L92: hanya gembok uji yang persis.
  await sql`DELETE FROM blud_locks WHERE entity = 'RA_TAHUN' AND key_id = ${String(T)}`
}
const satu = async <R,>(q: PromiseLike<unknown>) => ((await q) as R[])[0]
const barisDb = async (id: number) => Number((await satu<{ n: number }>(sql`SELECT COUNT(*) AS n FROM renaksi_rab_baris WHERE rab_id = ${id}`)).n)
const dokDb = async (id: number) => satu<{ program: string; kegiatan: string; sub_kegiatan: string; version: number; ubah: string } | undefined>(
  sql`SELECT program, kegiatan, sub_kegiatan, version, CAST(updated_at AS CHAR) AS ubah FROM renaksi_rab WHERE id = ${id}`)

console.log(`\nB. Lapis data (kotak pasir ${T})`)
let adaDb = true
try { await bersih() } catch (e) { adaDb = false; ok('B0 MySQL kotak pasir tersambung (jalankan dengan --env-file=.env.local)', false, String(e)) }

if (adaDb) {
  const user = await queryOne<{ id: number }>(sql`SELECT id FROM users LIMIT 1`)
  const uid = Number(user!.id)
  const dasar = { tahun: T, jenis: 'Akumulatif' as const, satuan: '%', target_rpjmd: 100, target_tahunan: 100, q1_target: 25, q2_target: 25, q3_target: 25, q4_target: 25 }
  const sub = (nama: string, ind: string, kegiatan = 'KEG RAB', program = 'PROG RAB') =>
    upsertRencanaAksi({ ...dasar, level: 'sub-kegiatan', program, kegiatan, sub_kegiatan: nama, indikator: ind }, uid)
  const identitas = { tahun: T, program: 'PROG RAB', kegiatan: 'KEG RAB', sub_kegiatan: 'SUB RAB', jenis: 'MURNI' as const, judul: '', sumber: '', pagu: null as number | null }
  const simpan = (id: number, v: number, baris: BarisRab[], lain: Partial<{ judul: string; sumber: string; pagu: number | null; catatan: string | null; force: boolean }> = {}) =>
    simpanRab({ id, tahun: T, expected_version: v, judul: '', sumber: '', pagu: 2_000_000, catatan: null, baris, ...lain }, uid)
  try {
    const idProg = await upsertRencanaAksi({ ...dasar, level: 'program', program: 'PROG RAB', indikator: 'IND PROG RAB' }, uid)
    const idKeg = await upsertRencanaAksi({ ...dasar, level: 'kegiatan', program: 'PROG RAB', kegiatan: 'KEG RAB', indikator: 'IND KEG RAB' }, uid)
    const idS1 = await sub('SUB RAB', 'IND SUB 1')
    const idS2 = await sub('SUB RAB', 'IND SUB 2')
    await sub('SUB LAIN', 'IND SUB LAIN')

    ok('B1 dokumen untuk sub kegiatan yang tidak ada di Renaksi ditolak', await kodeGalat(() => buatRab({ ...identitas, sub_kegiatan: 'TIDAK ADA' }, uid)) === 'SUB_TIDAK_ADA')
    const id = await buatRab(identitas, uid)
    const d0 = (await daftarRab(T)).find(d => d.id === id)
    ok('B2 dokumen baru: draf, versi 0, total 0, tidak yatim', id > 0 && d0?.status === 'DRAFT' && d0.version === 0 && d0.total === 0 && d0.yatim === false, JSON.stringify(d0))
    ok('B3 dokumen kedua tanpa judul di sub kegiatan & jenis yang sama ditolak', await kodeGalat(() => buatRab(identitas, uid)) === 'JUDUL_KEMBAR')
    const id2 = await buatRab({ ...identitas, judul: '  Promosi   Kesehatan ', sumber: 'BLUD', pagu: 5_000_000 }, uid)
    const d2 = (await bacaRab(T, id2))!.dokumen
    ok('B4 dokumen berjudul diterima; judul dirapikan, sumber & pagu tersimpan', d2.judul === 'Promosi Kesehatan' && d2.sumber === 'BLUD' && d2.pagu === 5_000_000)
    ok('B5 RAB Perubahan ditolak sebelum babak perubahan dimulai', await kodeGalat(() => buatRab({ ...identitas, jenis: 'PERUBAHAN' }, uid)) === 'PERUBAHAN_BELUM_MULAI')
    await ubahPaguPerubahan(T, 'mulai', uid)
    const idP = await buatRab({ ...identitas, jenis: 'PERUBAHAN' }, uid)
    ok('B6 sesudah babak dimulai, RAB Perubahan tanpa judul boleh berdampingan dengan yang Murni', idP > 0)

    const isi: BarisRab[] = [
      kelompok('Media Promosi'),
      rincian('Leaflet', { volume: 999, koefisien: [{ n: 240, s: 'orang' }, { n: 3, s: 'kali' }], satuan: 'lembar', harga_satuan: 1500, rekening_kode: '5.1.02.01.01.0026', rekening_nama: 'Belanja Cetak' }),
      rincian('Banner', { volume: 2.5, satuan: 'buah', harga_satuan: 150000 }),
      kelompok('Konsumsi'),
      rincian('Snack', { volume: 40, satuan: 'OK', harga_satuan: 15000 }),
      rincian('Belum dihargai', { volume: 3 }),
    ]
    const s1 = await simpan(id, 0, isi)
    ok('B7 simpan: total dihitung server (720×1.500 + 2,5×150.000 + 40×15.000), versi naik', s1.berubah && s1.version === 1 && s1.total === 1_080_000 + 375_000 + 600_000 && s1.barisBaru === 6, JSON.stringify(s1))
    const t1 = (await bacaRab(T, id))!
    ok('B8 volume ber-koefisien ditulis hasil kalinya, bukan kiriman klien; koefisien & rekening kembali utuh',
      t1.baris[1].volume === 720 && JSON.stringify(t1.baris[1].koefisien) === '[{"n":240,"s":"orang"},{"n":3,"s":"kali"}]'
      && t1.baris[1].rekening_kode === '5.1.02.01.01.0026' && t1.baris[2].volume === 2.5 && t1.baris[5].harga_satuan === null, JSON.stringify(t1.baris[1]))
    ok('B9 daftar membawa total, jumlah rincian, pagu dokumen', t1.dokumen.total === s1.total && t1.dokumen.rincian === 4 && t1.dokumen.pagu === 2_000_000)
    const jumlahDb = await satu<{ j: number | null }>(sql`SELECT jumlah AS j FROM renaksi_rab_baris WHERE rab_id = ${id} AND uraian = 'Belum dihargai'`)
    ok('B10 rincian tanpa harga tersimpan berjumlah NULL, bukan 0', jumlahDb.j === null)

    const sebelum = await dokDb(id)
    const s2 = await simpan(id, 1, t1.baris.map(b => ({ ...b, uraian: ` ${b.uraian} ` })), { judul: ' ' })
    const sesudah = await dokDb(id)
    ok('B11 isi sama tidak menulis apa pun: versi & stempel waktu tetap', !s2.berubah && s2.version === 1 && sesudah?.version === 1 && sesudah?.ubah === sebelum?.ubah)
    ok('B12 angka kunci basi ditolak', await kodeGalat(() => simpan(id, 0, [])) === 'VERSION_CONFLICT')
    ok('B13 isi tidak sah ditolak', await kodeGalat(() => simpan(id, 1, [rincian('x', { volume: -1 })])) === 'ISI_TIDAK_SAH')
    ok('B14 judul yang bentrok dengan dokumen lain sub kegiatan itu ditolak saat Simpan', await kodeGalat(() => simpan(id, 1, t1.baris, { judul: 'promosi kesehatan' })) === 'JUDUL_KEMBAR')

    const banyak = Array.from({ length: AMBANG_TURUN_RAB + 2 }, (_, i) => rincian(`Baris ${i + 1}`, { volume: 1, harga_satuan: 1000 }))
    const s3 = await simpan(id, 1, banyak)
    const eTurun = await tangkap(() => simpan(id, s3.version, banyak.slice(0, 3)))
    ok('B15 baris turun lebih dari separuh ditanyakan dulu, membawa jumlah lama & baru',
      eTurun instanceof RabError && eTurun.kode === 'BARIS_BERKURANG' && eTurun.data.existing === banyak.length && eTurun.data.incoming === 3, String(eTurun))
    ok('B16 penolakan itu terjadi SEBELUM hapus: baris tersimpan utuh', await barisDb(id) === banyak.length)
    ok('B17 larik kosong juga ditanyakan dulu', await kodeGalat(() => simpan(id, s3.version, [])) === 'BARIS_BERKURANG' && await barisDb(id) === banyak.length)
    ok('B18 turun tidak sampai separuh tidak ditanyakan', (await simpan(id, s3.version, banyak.slice(0, 7))).berubah && await barisDb(id) === 7)
    ok('B18b dokumen kecil (di bawah ambang) yang dikosongkan tetap ditanyakan dulu', await kodeGalat(() => simpan(id, s3.version + 1, [])) === 'BARIS_BERKURANG' && await barisDb(id) === 7)
    const s4 = await simpan(id, s3.version + 1, [], { force: true })
    ok('B19 dengan pernyataan sengaja (force) pengosongan diterima', s4.berubah && await barisDb(id) === 0 && s4.total === 0)
    const s5 = await simpan(id, s4.version, banyak.slice(0, 3))

    // Ganti nama di Data Entry menjalar ke dokumen RAB.
    const vS1 = (await getRencanaAksiById(idS1))!.version
    await upsertRencanaAksi({ ...dasar, id: idS1, expected_version: vS1, level: 'sub-kegiatan', program: 'PROG RAB', kegiatan: 'KEG RAB', sub_kegiatan: 'SUB RAB BARU', indikator: 'IND SUB 1' }, uid)
    const g1 = await dokDb(id); const g2 = await dokDb(id2); const gP = await dokDb(idP)
    ok('B20 ganti nama sub kegiatan menjalar ke SEMUA dokumennya (Murni & Perubahan)', g1?.sub_kegiatan === 'SUB RAB BARU' && g2?.sub_kegiatan === 'SUB RAB BARU' && gP?.sub_kegiatan === 'SUB RAB BARU', JSON.stringify([g1, g2, gP]))
    ok('B21 penjalaran tidak menaikkan versi dokumen dan tidak membuatnya yatim', g1?.version === s5.version && (await daftarRab(T)).every(d => !d.yatim))
    const vK = (await getRencanaAksiById(idKeg))!.version
    await upsertRencanaAksi({ ...dasar, id: idKeg, expected_version: vK, level: 'kegiatan', program: 'PROG RAB', kegiatan: 'KEG RAB BARU', indikator: 'IND KEG RAB' }, uid)
    const vP = (await getRencanaAksiById(idProg))!.version
    await upsertRencanaAksi({ ...dasar, id: idProg, expected_version: vP, level: 'program', program: 'PROG RAB BARU', indikator: 'IND PROG RAB' }, uid)
    const g3 = await dokDb(id)
    ok('B22 ganti nama kegiatan lalu program ikut tertulis di dokumen', g3?.kegiatan === 'KEG RAB BARU' && g3?.program === 'PROG RAB BARU' && (await daftarRab(T)).every(d => !d.yatim), JSON.stringify(g3))
    const s6 = await simpan(id, s5.version, banyak.slice(0, 3), { catatan: 'sesudah ganti nama' })
    ok('B23 tab yang terbuka sebelum ganti nama tetap bisa menyimpan, dan nama barunya bertahan', s6.berubah && (await dokDb(id))?.sub_kegiatan === 'SUB RAB BARU')

    // Hapus indikator: yang terakhir ditahan selama sub kegiatannya masih punya RAB.
    await deleteRencanaAksi((await getRencanaAksiById(idS2))!)
    ok('B24 indikator lain di sub kegiatan yang sama bebas dihapus', !(await getRencanaAksiById(idS2)))
    const eHapus = await tangkap(async () => deleteRencanaAksi((await getRencanaAksiById(idS1))!))
    ok('B25 indikator TERAKHIR sub kegiatan ber-RAB ditolak, menyebut jumlah dokumennya', eHapus instanceof RaMasihPunyaRabError && eHapus.jumlah === 3 && !!(await getRencanaAksiById(idS1)), String(eHapus))

    // Impor mode "ganti" yang membuang sub kegiatan ber-RAB.
    const barisImpor: CommitRow = {
      level: 'sub-kegiatan', kode: null, nama: 'SUB PENGGANTI', induk_tujuan: null, induk_sasaran: null, induk_program: 'PROG RAB BARU', induk_kegiatan: 'KEG RAB BARU',
      outcome: null, indikator: 'IND PENGGANTI', satuan: '%', jenis: 'Akumulatif', target_tahunan: 100, q: [25, 25, 25, 25], bulan: null, anggaran: null,
    }
    const eImpor = await tangkap(() => commitImportRenaksi(T, 'ganti', [barisImpor], uid))
    ok('B26 impor yang membuat dokumen RAB kehilangan sub kegiatannya ditolak', eImpor instanceof RaRabJadiYatimError && eImpor.dokumen.length === 3, String(eImpor))
    ok('B27 penolakan impor menggulung semuanya: sub kegiatan lama utuh, penggantinya tidak tertulis',
      !!(await getRencanaAksiById(idS1)) && Number((await satu<{ n: number }>(sql`SELECT COUNT(*) AS n FROM rencana_aksi WHERE tahun = ${T} AND sub_kegiatan = 'SUB PENGGANTI'`)).n) === 0)
    const hasilImpor = await tangkap(() => commitImportRenaksi(T, 'upsert', [barisImpor], uid))
    ok('B28 impor yang tidak membuang sub kegiatan ber-RAB tetap jalan', !(hasilImpor instanceof Error) && (hasilImpor as { ditambah: number }).ditambah === 1, JSON.stringify(hasilImpor))

    // Hapus dokumen.
    ok('B29 hapus dengan angka kunci basi ditolak', await kodeGalat(() => hapusRab(T, id, 0)) === 'VERSION_CONFLICT' && !!(await dokDb(id)))
    await sql`UPDATE renaksi_rab SET status = 'FINAL' WHERE id = ${id2}`
    ok('B30 dokumen FINAL tidak bisa disimpan maupun dihapus',
      await kodeGalat(() => simpan(id2, 0, [], { judul: 'Promosi Kesehatan', sumber: 'BLUD', pagu: 1 })) === 'RAB_FINAL' && await kodeGalat(() => hapusRab(T, id2, 0)) === 'RAB_FINAL')
    await sql`UPDATE renaksi_rab SET status = 'DRAFT' WHERE id = ${id2}`
    const h = await hapusRab(T, id, s6.version)
    ok('B31 hapus draf membuang dokumen beserta barisnya dan memulangkan labelnya', h.baris === 3 && h.label === 'SUB RAB BARU' && !(await dokDb(id)) && await barisDb(id) === 0, JSON.stringify(h))
    ok('B32 dokumen yang sudah dihapus dijawab TIDAK_ADA', await kodeGalat(() => hapusRab(T, id, s6.version)) === 'TIDAK_ADA' && await bacaRab(T, id) === null)
    await hapusRab(T, id2, 0); await hapusRab(T, idP, 0)
    await deleteRencanaAksi((await getRencanaAksiById(idS1))!)
    ok('B33 sesudah semua dokumennya dihapus, indikator terakhir boleh dihapus', !(await getRencanaAksiById(idS1)))

    // Yatim lewat jalur tak terduga (baris Renaksi lenyap di luar aplikasi) hanya ditandai.
    const idY = await sub('SUB YATIM', 'IND YATIM', 'KEG RAB BARU', 'PROG RAB BARU')
    const idDokY = await buatRab({ ...identitas, program: 'PROG RAB BARU', kegiatan: 'KEG RAB BARU', sub_kegiatan: 'SUB YATIM' }, uid)
    await sql`DELETE FROM rencana_aksi WHERE id = ${idY}`
    const yatim = (await daftarRab(T)).find(d => d.id === idDokY)
    ok('B34 dokumen yang sub kegiatannya lenyap ditandai yatim, tidak dihapus', !!yatim && yatim.yatim === true, JSON.stringify(yatim))

    const susulan = await tangkap(() => commitImportRenaksi(T, 'upsert', [{ ...barisImpor, nama: 'SUB SUSULAN', indikator: 'IND SUSULAN' }], uid))
    ok('B34b dokumen yang sudah yatim SEBELUM impor tidak menggagalkan impor berikutnya', !(susulan instanceof Error) && (susulan as { ditambah: number }).ditambah === 1, String(susulan))

    const saran = await saranRekening('5.')
    const persen = await saranRekening('%')
    ok('B35 saran rekening: paling banyak 20, dan "%" dicari sebagai huruf biasa (bukan pola LIKE)',
      saran.length <= 20 && persen.every(s => s.kode.includes('%') || s.uraian.includes('%')), `${saran.length}/${persen.length}`)
  } catch (e) {
    ok('B bagian basis data selesai tanpa galat tak terduga', false, e instanceof Error ? `${e.name}: ${e.message}` : String(e))
  } finally {
    await bersih()
    console.log(`  (kotak pasir ${T} dibersihkan)`)
  }
}

// ── C. Sambungan route & layar ────────────────────────────────────────────────
console.log('\nC. Sambungan')
{
  const rt = kode('app/api/rencana-aksi/rab/route.ts')
  for (const m of ['POST', 'PUT', 'DELETE']) {
    ok(`C1 ${m}: penjaga modul → izin Ubah menu RAB → batas laju → isian`,
      urut(badan(rt, `export async function ${m}(`), 'await guard()', "tolakKecualiEdit(g.session, 'rab')", 'rencanaAksiRateLimit(', '.safeParse(await req.json()'))
  }
  ok('C2 GET (daftar, isi, saran rekening) butuh izin Lihat menu RAB', urut(badan(rt, 'export async function GET('), 'await guard()', "tolakKecualiLihat(g.session, 'rab')", "sp.get('rekening')"))
  ok('C3 audit Simpan hanya bila ada yang ditulis', urut(badan(rt, 'export async function PUT('), 'if (hasil.berubah) {', "eventType: 'RA_RAB_SIMPAN'"))

  const dl = kode('lib/data/renaksi-rab.ts')
  for (const f of ['buatRab', 'simpanRab', 'hapusRab']) {
    const b = badan(dl, `export async function ${f}(`)
    const tx = b.slice(b.indexOf('withTransaction('))
    ok(`C4 ${f}: kunci tahun Renaksi perintah PERTAMA transaksinya (L84)`, /^withTransaction\(async \(\{ tx(, conn)? \}\) => \{\s*await kunciTahunRenaksi\(tx, /.test(tx))
  }
  const sr = badan(dl, 'export async function simpanRab(')
  ok('C5 simpan: angka kunci → FINAL → isi sama → pagar baris berkurang → baru DELETE (L87)',
    urut(sr, 'await kunciDokumen(tx, input.tahun, input.id, input.expected_version)', "new RabError('RAB_FINAL'", 'if (sidikRab(kopLama, lama) === sidikRab(kop, baris)) {',
      'if ((kosong || menyusut) && !input.force) {', 'DELETE FROM renaksi_rab_baris WHERE rab_id', 'bulkInsert(', 'version = version + 1'))
  ok('C6 kunci dokumen FOR UPDATE, versi dibandingkan di bawah kunci', urut(badan(dl, 'async function kunciDokumen('), 'FOR UPDATE', 'Number(d.version) !== expected'))

  const ra = kode('lib/data/rencana-aksi.ts')
  ok('C7 ganti nama Renaksi menjalarkan nama ke dokumen RAB', badan(ra, 'export async function jalarkanGantiNama(').includes('await jalarkanNamaRab(tx, tahun, g)'))
  ok('C8 hapus indikator: pagar RAB sebelum DELETE, di bawah kunci tahun',
    urut(badan(ra, 'export async function deleteRencanaAksi('), 'await kunciTahunRenaksi(tx, Number(row.tahun))', 'await assertTidakPunyaRab(tx, row)', 'DELETE FROM rencana_aksi WHERE id'))
  const im = kode('lib/renaksi/import-data.ts')
  ok('C9 impor: potret yatim sebelum menulis, penolakan sesudah semua tulisan, transaksi yang sama',
    urut(badan(im, 'export async function commitImportRenaksi('), 'await kunciTahunRenaksi(tx, tahun)', 'await rabYatim(tx, tahun)', 'await tolakRabJadiYatim(tx, tahun, rabYatimSebelum)'))
  ok('C10 route Renaksi menerjemahkan dua penolakan itu, bukan 500',
    kode('app/api/rencana-aksi/route.ts').includes("code: 'MASIH_PUNYA_RAB'") && kode('app/api/rencana-aksi/import/route.ts').includes("code: 'RAB_JADI_YATIM'"))

  ok('C11 migrasi wajib terdaftar & skema acuan memuat kedua tabel',
    kode('lib/admin/migrasi-wajib.ts').includes("berkas: 'migration-renaksi-rab.sql'")
    && /CREATE TABLE IF NOT EXISTS renaksi_rab \(/.test(baca('docs/schema-mysql.sql')) && /CREATE TABLE IF NOT EXISTS renaksi_rab_baris \(/.test(baca('docs/schema-mysql.sql')))

  const ed = kode('app/(dashboard)/rencana-aksi/_components/RabEditor.tsx')
  const pn = kode('app/(dashboard)/rencana-aksi/_components/RabPanel.tsx')
  ok('C12 satu jalur tulis isi dokumen: apiRabSimpan dipanggil tepat sekali, di editor', ed.split('apiRabSimpan(').length - 1 === 1 && !pn.includes('apiRabSimpan'))
  ok('C13 "belum tersimpan" dihitung dari isi layar vs isi tersimpan, dan meninggalkan halaman ditanya',
    ed.includes('const kotor = dokumen !== null && sidikRab(kop, isi.filter(adaIsi)) !== dasar;') && ed.includes('useIngatkanBelumTersimpan(kotor ?'))
  ok('C14 baris berkurang: dialog lalu diulang dengan force; bentrok versi: tawaran muat ulang',
    urut(ed, "e.kode === 'BARIS_BERKURANG'", 'await confirmDialog(', 'await simpan(true)') && urut(ed, "e.kode === 'VERSION_CONFLICT'", 'setMuatKe('))
  ok('C15 daftar memakai pembanding pagu yang sama dengan aturan (ringkasSub + paguSubKegiatan per jenis)',
    pn.includes("paguSubKegiatan(subRows, jenis === 'MURNI' ? 'murni' : 'berlaku')") && pn.includes('ringkasSub(kunci, milik, s.pagu)'))
  ok('C16 tombol tulis ber-`menulis` (ikut izin menu & pembekuan); hapus hanya untuk draf yang boleh diubah',
    pn.includes('<PrimaButton variant="purple" size="sm" menulis iconLeft') && pn.includes("{bolehUbah && d.status === 'DRAFT' && <DeleteButton")
    && ed.includes('<PrimaButton variant="primary" menulis'))
}

console.log(`\n${lulus} lulus, ${gagal.length} gagal`)
if (gagal.length) { for (const g of gagal) console.log('  GAGAL ' + g); process.exit(1) }
process.exit(0)
