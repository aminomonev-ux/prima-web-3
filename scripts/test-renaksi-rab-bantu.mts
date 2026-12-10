// scripts/test-renaksi-rab-bantu.mts — alat bantu editor RAB & Duplikasi Tahun ikut RAB (konsep RAB §21).
// Jalankan: npx tsx --env-file=.env.local scripts/test-renaksi-rab-bantu.mts   (bagian D: MySQL kotak pasir 2065 → 2066)
//
// A saran uraian & pembanding harga (murni). B tempel dari Excel. C sambungan layar & route, termasuk istilah
// "Sub sub kegiatan (SSK)". D lapis data: acuan harga, kode di luar Master Akun, Duplikasi Tahun ikut RAB.

import { readFileSync } from 'node:fs'
import { sql, queryOne } from '../lib/data/db'
import { bakukanIsi, sidikRab, type BarisRab } from '../lib/renaksi/rab'
import { cariSaranUraian, hargaBerbeda, kunciKodeRekening, kunciUraian, petaAcuan, susunAcuan, type AcuanHarga } from '../lib/renaksi/rab-saran'
import { barisDariTempel } from '../lib/renaksi/rab-impor'
import { RabError, acuanHarga, bacaRab, buatRab, daftarRab, finalkanRab, rekeningDiLuarMaster, simpanRab } from '../lib/data/renaksi-rab'
import { duplicateYear, ubahPaguPerubahan, upsertRencanaAksi } from '../lib/data/rencana-aksi'
import { DuplikasiTahunSchema } from '../lib/data/rencana-aksi-schemas'

const T = 2065, T2 = 2066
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
const KOP0 = { judul: '', sumber: '', pagu: null, catatan: null }
const k = (uraian: string, tingkat = 1): BarisRab =>
  ({ uid: '', tipe: 'KELOMPOK', tingkat, uraian, rekening_kode: null, rekening_nama: null, koefisien: null, volume: null, satuan: null, harga_satuan: null, keterangan: null })
const r = (uraian: string, volume: number | null, harga: number | null, lain: Partial<BarisRab> = {}): BarisRab =>
  ({ uid: '', tipe: 'RINCIAN', tingkat: 1, uraian, rekening_kode: null, rekening_nama: null, koefisien: null, volume, satuan: 'buah', harga_satuan: harga, keterangan: null, ...lain })

// ── A. Saran uraian & pembanding harga ────────────────────────────────────────
console.log('A. Saran uraian & pembanding harga')
{
  const mentah: AcuanHarga[] = [
    { uraian: 'Kertas HVS  A4', satuan: 'rim', harga: 55000, tahun: 2065 },
    { uraian: 'kertas hvs a4', satuan: 'rim', harga: 50000, tahun: 2064 },
    { uraian: 'Kertas Folio', satuan: 'rim', harga: 60000, tahun: 2064 },
    { uraian: 'Snack rapat', satuan: null, harga: 15000, tahun: 2065 },
    { uraian: 'Map kertas', satuan: 'buah', harga: 2500, tahun: 2065 },
    { uraian: '', satuan: null, harga: 1, tahun: 2065 },
  ]
  const acuan = susunAcuan(mentah)
  ok('A1 satu acuan per uraian; yang pertama (terbaru) menang; huruf besar-kecil & spasi tidak membedakan; uraian kosong dibuang',
    acuan.length === 4 && acuan[0].uraian === 'Kertas HVS A4' && acuan[0].harga === 55000 && acuan[0].tahun === 2065, JSON.stringify(acuan))
  ok('A2 batas jumlah acuan dipegang', susunAcuan(mentah, 2).length === 2)
  const s = cariSaranUraian(acuan, 'kertas')
  ok('A3 saran: tiap kata ketikan harus ada; yang diawali ketikan didahulukan, lalu yang lebih pendek',
    s.map(a => a.uraian).join('|') === 'Kertas Folio|Kertas HVS A4|Map kertas', s.map(a => a.uraian).join('|'))
  ok('A4 dua kata: keduanya harus ada, urutannya bebas', cariSaranUraian(acuan, 'a4 kertas').map(a => a.uraian).join() === 'Kertas HVS A4'
    && cariSaranUraian(acuan, 'hvs kert').map(a => a.uraian).join() === 'Kertas HVS A4' && cariSaranUraian(acuan, 'kertas spidol').length === 0)
  ok('A5 ketikan di bawah dua huruf tidak memunculkan saran; ketikan yang sudah persis sama dengan satu-satunya hasil juga tidak',
    cariSaranUraian(acuan, 'k').length === 0 && cariSaranUraian(acuan, ' snack  RAPAT ').length === 0 && cariSaranUraian(acuan, 'snack').length === 1)
  ok('A6 saran dibatasi jumlahnya', cariSaranUraian(susunAcuan(Array.from({ length: 30 }, (_, i) => ({ uraian: `Barang ${i}`, satuan: null, harga: i, tahun: 2065 }))), 'barang').length === 8)
  const peta = petaAcuan(acuan)
  ok('A7 harga berbeda dari harga terakhir uraian yang sama → ditandai dengan acuannya; sama / belum diisi / uraian baru → tidak',
    hargaBerbeda(peta, { uraian: 'KERTAS hvs a4', harga_satuan: 60000 })?.harga === 55000 && hargaBerbeda(peta, { uraian: 'Kertas HVS A4', harga_satuan: 55000 }) === null
    && hargaBerbeda(peta, { uraian: 'Kertas HVS A4', harga_satuan: null }) === null && hargaBerbeda(peta, { uraian: 'Barang baru', harga_satuan: 1 }) === null)
  ok('A8 kunci uraian & kode rekening: spasi dan huruf besar-kecil tidak membedakan', kunciUraian('  Kertas   HVS ') === 'kertas hvs' && kunciKodeRekening(' 5.1.02 .01 ') === '5.1.02.01')
}

// ── B. Tempel dari Excel ──────────────────────────────────────────────────────
console.log('\nB. Tempel dari Excel')
{
  const t = barisDariTempel('Kertas HVS\t10\trim\t55.000\nPulpen\t2,5\tlusin\t30.000\t75.000\n')
  ok('B1 tanpa judul kolom: Uraian · Volume · Satuan · Harga (· Jumlah diabaikan); angka gaya Indonesia',
    t.length === 2 && t[0].uraian === 'Kertas HVS' && t[0].volume === 10 && t[0].satuan === 'rim' && t[0].harga_satuan === 55000
    && t[1].volume === 2.5 && t[1].harga_satuan === 30000 && t[1].tipe === 'RINCIAN', JSON.stringify(t))
  const bernomor = barisDariTempel('A\tMedia Promosi\t\t\t\nA.1\tCetak\t\t\t\n1\tLeaflet\t720\tlembar\t1.500\n2\tBanner\t1\tbuah\t45.000\nB\tKonsumsi\n1\tSnack\t40\tOK\t15.000')
  ok('B2 kolom nomor di depan dilewati; baris tanpa angka = kelompok, tingkatnya dari nomor (A = 1, A.1 = 2)',
    bernomor.map(b => `${b.tipe[0]}${b.tingkat}:${b.uraian}`).join(' ') === 'K1:Media Promosi K2:Cetak R1:Leaflet R1:Banner K1:Konsumsi R1:Snack', bernomor.map(b => `${b.tipe[0]}${b.tingkat}:${b.uraian}`).join(' '))
  const koef = barisDariTempel('Leaflet\t240 orang x 3 kali\t720\tlembar\t1.500\nSnack\t40 orang x 2 kali\tOK\t15.000')
  ok('B3 kolom koefisien terbaca dan menghitung volume; angka sesudahnya = volume (diabaikan) lalu harga',
    koef[0].koefisien?.length === 2 && koef[0].volume === 720 && koef[0].harga_satuan === 1500 && koef[0].satuan === 'lembar' && koef[1].volume === 80 && koef[1].harga_satuan === 15000, JSON.stringify(koef))
  const kepala = barisDariTempel('No\tUraian\tVolume\tSatuan\tHarga Satuan\tJumlah\n1\tKertas\t2\trim\t50000\t100000\n\tJumlah\t\t\t\t100000')
  ok('B4 bila judul kolomnya ikut tersalin, dibaca penyusun impor biasa (baris JUMLAH tidak jadi rincian)', kepala.length === 1 && kepala[0].uraian === 'Kertas' && kepala[0].harga_satuan === 50000)
  const kutip = barisDariTempel('"Kertas HVS\nukuran A4"\t10\trim\t55.000\nPulpen\t1\tbuah\t2.500')
  ok('B5 sel ber-Alt+Enter (terkutip) tetap satu baris, bukan dua uraian', kutip.length === 2 && kutip[0].uraian === 'Kertas HVS ukuran A4' && kutip[0].volume === 10, JSON.stringify(kutip.map(b => b.uraian)))
  ok('B6 baris JUMLAH/TOTAL dan baris kosong dilewati; tempelan kosong = tidak ada baris',
    barisDariTempel('Kertas\t1\trim\t5.000\n\n\tJumlah\t\t\t5.000\nTOTAL\t\t\t5.000').length === 1 && barisDariTempel('  \n\t\t').length === 0)
  const satu = barisDariTempel('Sewa gedung\t3\thari\nHonor\t1.500.000')
  ok('B7 hanya satu angka sesudah uraian = volume (urutan kolomnya yang dipegang); harga dibiarkan kosong', satu[0].volume === 3 && satu[0].satuan === 'hari' && satu[0].harga_satuan === null && satu[1].volume === 1_500_000)
  ok('B8 hasil tempel belum ber-uid (layar yang memberi) dan berbentuk baku', t.every(b => b.uid === '') && sidikRab(KOP0, t) === sidikRab(KOP0, bakukanIsi(t)))
}

// ── C. Sambungan ──────────────────────────────────────────────────────────────
console.log('\nC. Sambungan')
{
  const ed = kode('app/(dashboard)/rencana-aksi/_components/RabEditor.tsx')
  ok('C1 tempel: hanya bila yang ditempel banyak sel, dan hanya di tampilan Lengkap — satu sel tetap tempel biasa',
    ed.includes("if (mati || ringkas || !/[\\t\\n]/.test(teks.replace(/[\\r\\n]+$/, ''))) return;") && urut(ed, 'e.preventDefault();', 'aksi.tempel(b.kid, teks);'))
  const tempel = ed.slice(ed.indexOf('tempel: (kid, teks) => {'), ed.indexOf('bukaKoefisien: kid => setKoefisienKid(kid),'))
  ok('C2 tempel berhenti di form: baris diberi uid di luar pembaru state, baris kosong digantikan, batas baris dipegang — tanpa jalur tulis',
    urut(tempel, 'barisDariTempel(teks).map(b => ({ ...b, uid: uidBaris(), kid: kidBaru() }))', 'setBaris(prev => {', 'const kosong = !adaIsi(prev[i]);', 'BATAS_BARIS_RAB - prev.length')
    && !/kirim\(|apiRab|setVersion|setDasar/.test(tempel))
  ok('C3 Alt+panah memindah baris dari papan ketik (tidak di tampilan ringkas)', urut(ed, 'if (mati || ringkas) return;', "if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {", "aksi.geser(b.kid, e.key === 'ArrowUp' ? -1 : 1);"))
  ok('C4 saran uraian dicari di peramban dari acuan yang dimuat SEKALI per dokumen — mengetik tidak menembak server',
    ed.includes('const saran = letak ? cariSaranUraian(acuan, nilai) : [];') && urut(ed, 'apiRabAcuan(tahun, id, ctrl.signal)', '}, [tahun, id]);') && ed.split('apiRabAcuan(').length === 2)
  ok('C5 memilih saran mengisi uraian, satuan, dan harga', ed.includes('onPilih={a => aksi.ubah(b.kid, { uraian: a.uraian, satuan: a.satuan, harga_satuan: a.harga })}'))
  ok('C6 tanda harga & tanda kode dioper per baris sebagai nilai (bukan Set/Map mentah) supaya memo baris tetap berguna',
    ed.includes("hargaLain={b.tipe === 'RINCIAN' ? hargaBerbeda(petaHarga, b) : null}") && ed.includes('rekeningAsing={!!b.rekening_kode && kodeAsing.has(kunciKodeRekening(b.rekening_kode))}'))
  ok('C7 kode rekening dicek sesudah ketikan berhenti, tiap kode sekali saja', urut(ed, '!kodeDicek.current.has(kunciKodeRekening(k))', 'window.setTimeout(() => {', 'await apiRabKodeAsing(baru)', '}, 700);'))
  const salin = ed.slice(ed.indexOf('<RabSalinModal'), ed.indexOf('{tanya && ('))
  ok('C8 Salin dari RAB lain berhenti di form: hanya isi layar yang berganti, pagu & angka kunci tidak disentuh',
    salin.includes('setBaris(dariLain.map(b => ({ ...b, uid: uidBaris(), kid: kidBaru() })));') && !/setKop|setVersion|setAsal|setDasar|kirim\(/.test(salin))
  const sm = kode('app/(dashboard)/rencana-aksi/_components/RabSalinModal.tsx')
  ok('C9 modal Salin: dokumen yang sedang dibuka tidak ditawarkan, mengganti isi layar ditanya dulu, tanpa jalur tulis',
    sm.includes('.filter(d => d.id !== kecualiId && d.rincian > 0)') && urut(sm, 'if (barisDiLayar > 0 && !(await confirmDialog({', 'await apiRabBaca(d.tahun, d.id)', 'onMasuk(isi.baris,')
    && !/apiRab(Simpan|Buat|Final|Hapus)/.test(sm))

  const rt = kode('app/api/rencana-aksi/rab/route.ts')
  const get = rt.slice(rt.indexOf('export async function GET('), rt.indexOf('export async function POST('))
  ok('C10 GET acuan harga & cek kode di balik izin Lihat menu RAB', urut(get, "tolakKecualiLihat(g.session, 'rab')", "sp.get('kode')", 'rekeningDiLuarMaster(kode)') && urut(get, "tolakKecualiLihat(g.session, 'rab')", "sp.get('acuan')", 'acuanHarga(tahun.data,'))
  const dup = kode('app/api/rencana-aksi/duplikasi/route.ts')
  ok('C11 Duplikasi ikut RAB butuh izin Ubah menu RAB juga, diperiksa sebelum apa pun ditulis',
    urut(dup, "tolakKecualiEdit(g.session, 'pengaturan')", "if (ikut_rab) { const tolakRab = await tolakKecualiEdit(g.session, 'rab'); if (tolakRab) return tolakRab; }", 'await duplicateYear('))
  ok('C12 ikut_rab bawaan TIDAK; yang dikirim layar hanya bila dicentang',
    DuplikasiTahunSchema.safeParse({ dari_tahun: 2026, ke_tahun: 2027 }).data?.ikut_rab === undefined
    && kode('app/(dashboard)/rencana-aksi/_lib/api.ts').includes('...(ikutRab ? { ikut_rab: true } : {})') && kode('app/(dashboard)/rencana-aksi/_components/Header.tsx').includes('setDupRab(false);'))
  const dy = kode('lib/data/rencana-aksi.ts')
  const badanDup = dy.slice(dy.indexOf('export async function duplicateYear('))
  ok('C13 RAB disalin di transaksi yang SAMA, sesudah kunci tahun tujuan dan sesudah baris Renaksi tersalin',
    urut(badanDup, "acquireBludLock(tx, 'RA_DUPLIKASI'", 'await kunciTahunRenaksi(tx, toTahun);', 'INSERT INTO rencana_aksi', 'if (opsi.ikutRab && inserted > 0) rab = await salinRabTahun(tx, fromTahun, toTahun, userId);'))

  // Istilah: "Judul rangkaian" → "Sub sub kegiatan (SSK)" (permintaan pemilik 8 Des).
  const berkasLayar = ['app/(dashboard)/rencana-aksi/_components/RabEditor.tsx', 'app/(dashboard)/rencana-aksi/_components/RabPanel.tsx', 'app/(dashboard)/rencana-aksi/_components/RabSalinModal.tsx',
    'app/(dashboard)/rencana-aksi/_components/RabUnduhModal.tsx', 'app/(dashboard)/rencana-aksi/_components/RabImporModal.tsx', 'lib/renaksi/rab.ts', 'lib/renaksi/rab-gabung.ts', 'lib/renaksi/rab-cetak.ts', 'lib/data/renaksi-rab.ts']
  const sisa = berkasLayar.filter(f => /[Jj]udul rangkaian|label: 'Rangkaian'|berjudul|tanpa judul|Beri judul/.test(kode(f)))
  ok('C14 tidak ada lagi "Judul rangkaian" / "Rangkaian" di teks layar, unduhan, dan pesan galat', sisa.length === 0, sisa.join(', '))
  ok('C15 form Buat dan editor berlabel "Sub sub kegiatan (SSK)"; unduhan menulis baris "Sub Sub Kegiatan"',
    kode(berkasLayar[0]).includes('>Sub sub kegiatan (SSK)</span>') && kode(berkasLayar[1]).includes('>Sub sub kegiatan (SSK)</span>') && kode('lib/renaksi/rab-cetak.ts').includes("{ label: 'Sub Sub Kegiatan', nilai: d.judul }"))
}

// ── D. Lapis data (MySQL kotak pasir) ─────────────────────────────────────────
console.log(`\nD. Lapis data (kotak pasir ${T} → ${T2})`)
const bersih = async () => {
  for (const t of [T, T2, T - 1]) {
    await sql`DELETE FROM renaksi_rab WHERE tahun = ${t}`
    await sql`DELETE FROM rencana_aksi WHERE tahun = ${t}`
    await sql`DELETE FROM renaksi_pagu_perubahan WHERE tahun = ${t}`
    await sql`DELETE FROM renaksi_ganti_nama WHERE tahun = ${t}`
    await sql`DELETE FROM blud_locks WHERE entity IN ('RA_TAHUN', 'RA_DUPLIKASI') AND key_id = ${String(t)}`
  }
}
let adaDb = true
try { await bersih() } catch (e) { adaDb = false; ok('D0 MySQL kotak pasir tersambung (jalankan dengan --env-file=.env.local)', false, String(e)) }
if (adaDb) {
  const uid = Number((await queryOne<{ id: number }>(sql`SELECT id FROM users LIMIT 1`))!.id)
  const dasar = { jenis: 'Akumulatif' as const, satuan: '%', target_rpjmd: 100, target_tahunan: 100, q1_target: 25, q2_target: 25, q3_target: 25, q4_target: 25 }
  const subBaru = (tahun: number, nama: string, ind: string) => upsertRencanaAksi({ ...dasar, tahun, level: 'sub-kegiatan', program: 'PROG BANTU', kegiatan: 'KEG BANTU', sub_kegiatan: nama, indikator: ind }, uid)
  const identitas = (tahun: number, sub = 'SUB SATU') => ({ tahun, program: 'PROG BANTU', kegiatan: 'KEG BANTU', sub_kegiatan: sub, jenis: 'MURNI' as const, judul: '', sumber: '', pagu: null as number | null })
  const isiA = bakukanIsi([k('Alat Tulis'), r('Kertas HVS A4', 10, 55000, { satuan: 'rim' }), k('Cetak', 2), r('Leaflet', null, 1500, { koefisien: [{ n: 240, s: 'orang' }, { n: 3, s: 'kali' }], satuan: 'lembar', rekening_kode: '5.1.02.01', rekening_nama: 'Belanja Cetak' })])
  try {
    await upsertRencanaAksi({ ...dasar, tahun: T, level: 'program', program: 'PROG BANTU', indikator: 'IND P' }, uid)
    await upsertRencanaAksi({ ...dasar, tahun: T, level: 'kegiatan', program: 'PROG BANTU', kegiatan: 'KEG BANTU', indikator: 'IND K' }, uid)
    await subBaru(T, 'SUB SATU', 'IND S1'); await subBaru(T, 'SUB DUA', 'IND S2')
    await upsertRencanaAksi({ ...dasar, tahun: T - 1, level: 'program', program: 'PROG BANTU', indikator: 'IND P' }, uid)
    await upsertRencanaAksi({ ...dasar, tahun: T - 1, level: 'kegiatan', program: 'PROG BANTU', kegiatan: 'KEG BANTU', indikator: 'IND K' }, uid)
    await subBaru(T - 1, 'SUB SATU', 'IND S1')

    const idLalu = await buatRab(identitas(T - 1), uid)
    await simpanRab({ id: idLalu, tahun: T - 1, expected_version: 0, judul: '', sumber: '', pagu: null, catatan: null, baris: [k('A'), r('Kertas HVS A4', 5, 50000), r('Spidol', 2, 8000)] }, uid)
    const id1 = await buatRab(identitas(T), uid)
    await simpanRab({ id: id1, tahun: T, expected_version: 0, judul: '', sumber: 'BLUD', pagu: 9_000_000, catatan: 'catatan uji', baris: isiA }, uid)
    const id2 = await buatRab({ ...identitas(T, 'SUB DUA'), judul: 'Promosi' }, uid)
    await simpanRab({ id: id2, tahun: T, expected_version: 0, judul: 'Promosi', sumber: '', pagu: 1_000_000, catatan: null, baris: [k('B'), r('Kertas HVS A4', 1, 60000), r('Banner', 1, 45000)] }, uid)

    const eKembar = await tangkap(() => buatRab(identitas(T), uid))
    const eKembar2 = await tangkap(() => buatRab({ ...identitas(T, 'SUB DUA'), judul: 'Promosi' }, uid))
    ok('D1 pesan dokumen kembar memakai istilah "sub sub kegiatan"', eKembar instanceof RabError && /tanpa sub sub kegiatan/.test(eKembar.message) && eKembar2 instanceof RabError && /untuk sub sub kegiatan "Promosi"/.test(eKembar2.message),
      `${(eKembar as Error).message} | ${(eKembar2 as Error).message}`)

    const acu = await acuanHarga(T, id1)
    const harga = (u: string) => acu.find(a => kunciUraian(a.uraian) === kunciUraian(u))
    ok('D2 acuan harga: dari dokumen LAIN tahun ini & tahun lalu; tahun ini menang; dokumen yang dibuka tidak jadi pembanding dirinya',
      harga('Kertas HVS A4')?.harga === 60000 && harga('Kertas HVS A4')?.tahun === T && harga('Spidol')?.tahun === T - 1 && harga('Banner')?.harga === 45000 && !harga('Leaflet'), JSON.stringify(acu))
    ok('D3 acuan dari sudut dokumen lain memuat rincian dokumen pertama', (await acuanHarga(T, id2)).some(a => a.uraian === 'Leaflet' && a.harga === 1500))

    const [adaMaster] = await sql`SELECT kode FROM master_akun WHERE kode <> '' ORDER BY id LIMIT 1` as { kode: string }[]
    const asing = await rekeningDiLuarMaster([adaMaster?.kode ?? '', ' UJI.9.9.9 ', 'uji.9.9.9', ''].filter(x => x !== ''))
    ok('D4 kode di luar Master Akun dilaporkan sekali (spasi & huruf besar-kecil tidak membedakan); kode yang ada tidak; Master kosong = tidak ada yang dituduh',
      adaMaster ? asing.length === 1 && kunciKodeRekening(asing[0]) === 'uji.9.9.9' : asing.length === 0, JSON.stringify(asing))
    ok('D5 tanpa kode yang ditanyakan tidak ada kueri hasil', (await rekeningDiLuarMaster([])).length === 0 && (await rekeningDiLuarMaster(['  '])).length === 0)

    // Duplikasi: dokumen Murni + Perubahan untuk SSK yang sama, satu difinalkan, satu yatim.
    await ubahPaguPerubahan(T, 'mulai', uid)
    const idP = await buatRab({ ...identitas(T), jenis: 'PERUBAHAN' }, uid)
    const isiP = bakukanIsi([k('Alat Tulis'), r('Kertas HVS A4', 12, 57000, { satuan: 'rim' })])
    await simpanRab({ id: idP, tahun: T, expected_version: 0, judul: '', sumber: '', pagu: 7_000_000, catatan: null, baris: isiP }, uid)
    await finalkanRab(T, id2, 1, uid)
    await sql`INSERT INTO renaksi_rab (tahun, program, kegiatan, sub_kegiatan, judul, jenis) VALUES (${T}, 'PROG BANTU', 'KEG BANTU', 'SUB SUDAH HILANG', '', 'MURNI')`

    const tanpa = await duplicateYear(T, T2, uid)
    ok('D6 Duplikasi tanpa pilihan: RAB TIDAK ikut (bawaan)', tanpa.inserted === 4 && tanpa.rab === null && (await daftarRab(T2)).length === 0)
    await sql`DELETE FROM rencana_aksi WHERE tahun = ${T2}`

    const dgn = await duplicateYear(T, T2, uid, { ikutRab: true })
    const baru = await daftarRab(T2)
    ok('D7 Duplikasi ikut RAB: satu salinan per sub kegiatan + SSK; dokumen yatim tidak ikut dan dilaporkan dilewati',
      dgn.rab?.dokumen === 2 && dgn.rab.dilewati === 2 && baru.length === 2 && baru.map(d => `${d.sub_kegiatan}|${d.judul}`).sort().join(' ; ') === 'SUB DUA|Promosi ; SUB SATU|', JSON.stringify([dgn.rab, baru.map(d => [d.sub_kegiatan, d.judul])]))
    ok('D8 salinannya DRAF, jenis MURNI, pagu dokumen DIKOSONGKAN, angka kunci 0 — termasuk yang asalnya FINAL',
      baru.every(d => d.status === 'DRAFT' && d.jenis === 'MURNI' && d.pagu === null && d.version === 0 && d.final_pada === null && !d.yatim))
    const sSatu = await bacaRab(T2, baru.find(d => d.sub_kegiatan === 'SUB SATU')!.id)
    const sDua = await bacaRab(T2, baru.find(d => d.sub_kegiatan === 'SUB DUA')!.id)
    ok('D9 dari Murni dan Perubahan satu SSK, yang disalin PERUBAHAN (rencana terakhir); isinya identik baris demi baris',
      sidikRab(KOP0, sSatu!.baris) === sidikRab(KOP0, isiP) && sDua!.baris.length === 3 && sDua!.dokumen.total === 105_000, JSON.stringify(sSatu?.baris.map(b => [b.uraian, b.volume, b.harga_satuan])))
    ok('D10 dokumen asal tidak tersentuh', (await daftarRab(T)).length === 4 && (await bacaRab(T, id2))!.dokumen.status === 'FINAL' && (await bacaRab(T, id1))!.dokumen.pagu === 9_000_000)
    ok('D11 rincian salinan bisa langsung disimpan lagi (uid & tingkat ikut tersalin)',
      sSatu!.baris.every(b => /^[a-z0-9]{12}$/.test(b.uid)) && !((await tangkap(() => simpanRab({ id: sSatu!.dokumen.id, tahun: T2, expected_version: 0, judul: '', sumber: '', pagu: 1, catatan: null, baris: sSatu!.baris }, uid))) instanceof Error))
  } catch (e) {
    ok('D bagian basis data selesai tanpa galat tak terduga', false, e instanceof Error ? `${e.name}: ${e.message}\n${e.stack?.split('\n').slice(1, 4).join('\n')}` : String(e))
  } finally {
    await bersih()
    console.log(`  (kotak pasir ${T - 1}–${T2} dibersihkan)`)
  }
}

console.log(`\n${lulus} lulus, ${gagal.length} gagal`)
if (gagal.length) { for (const g of gagal) console.log('  ✗ ' + g) }
process.exit(gagal.length ? 1 : 0)
