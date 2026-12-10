// scripts/test-renaksi-rab-gabung.mts — penggabungan tiga sisi saat Simpan RAB bentrok (konsep RAB §17.2).
// Jalankan: npx tsx scripts/test-renaksi-rab-gabung.mts   (murni, tanpa DB)
//
// A tabel §17.2 baris demi baris. B urutan. C kop. D dokumen acak: dua pihak yang mengubah tempat BERBEDA harus
// menghasilkan isi yang sama dari arah mana pun, tanpa satu pun pertanyaan. E sambungan layar.

import { readFileSync } from 'node:fs'
import { barisBaru, sidikRab, totalRab, type BarisRab, type KopRab } from '../lib/renaksi/rab'
import { gabungRab, kalimatGabung, type IsiRab } from '../lib/renaksi/rab-gabung'

let lulus = 0
const gagal: string[] = []
const ok = (n: string, s: unknown, k = '') => {
  if (s) { lulus++; console.log(`  ok  ${n}`) } else { gagal.push(n); console.log(`FAIL  ${n}${k ? ' — ' + k : ''}`) }
}
const KOP: KopRab = { judul: 'Promosi', sumber: 'BLUD', pagu: 1000, catatan: null }
const r = (uid: string, uraian: string, isi: Partial<BarisRab> = {}): BarisRab => ({ ...barisBaru('RINCIAN'), uid, uraian, volume: 1, harga_satuan: 100, ...isi })
const k = (uid: string, uraian: string, tingkat = 1): BarisRab => ({ ...barisBaru('KELOMPOK', tingkat), uid, uraian })
const isi = (baris: BarisRab[], kop: Partial<KopRab> = {}): IsiRab => ({ kop: { ...KOP, ...kop }, baris })
const ubah = (baris: BarisRab[], uid: string, t: Partial<BarisRab>) => baris.map(b => (b.uid === uid ? { ...b, ...t } : b))
const cari = (h: IsiRab, uid: string) => h.baris.find(b => b.uid === uid)
const urut = (h: IsiRab) => h.baris.map(b => b.uid).join(',')

const ASAL = [k('k1', 'Media'), r('a', 'Leaflet'), r('b', 'Banner'), k('k2', 'Konsumsi'), r('c', 'Snack'), r('d', 'Makan')]

// ── A. Tabel §17.2 ────────────────────────────────────────────────────────────
console.log('\nA. Satu baris, tujuh keadaan')
{
  const g1 = gabungRab(isi(ASAL), isi(ubah(ASAL, 'a', { harga_satuan: 150 })), isi(ASAL))
  ok('A1 hanya saya yang mengubah → punya saya, tanpa pertanyaan', g1.bentrok.length === 0 && cari(g1.isi, 'a')?.harga_satuan === 150)
  const g2 = gabungRab(isi(ASAL), isi(ASAL), isi(ubah(ASAL, 'a', { harga_satuan: 175 })))
  ok('A2 hanya mereka yang mengubah → punya mereka', g2.bentrok.length === 0 && cari(g2.isi, 'a')?.harga_satuan === 175)
  const g3 = gabungRab(isi(ASAL), isi(ubah(ASAL, 'a', { harga_satuan: 150 })), isi(ubah(ASAL, 'a', { satuan: 'rim' })))
  ok('A3 dua-duanya mengubah kolom BERBEDA di baris yang sama → digabung per kolom',
    g3.bentrok.length === 0 && cari(g3.isi, 'a')?.harga_satuan === 150 && cari(g3.isi, 'a')?.satuan === 'rim')
  const g4 = gabungRab(isi(ASAL), isi(ubah(ASAL, 'a', { harga_satuan: 150 })), isi(ubah(ASAL, 'a', { harga_satuan: 150 })))
  ok('A4 dua-duanya mengubah kolom yang sama jadi isi yang SAMA → dipakai, tanpa pertanyaan', g4.bentrok.length === 0 && cari(g4.isi, 'a')?.harga_satuan === 150)

  const S5 = isi(ubah(ASAL, 'a', { harga_satuan: 150 })), M5 = isi(ubah(ASAL, 'a', { harga_satuan: 175 }))
  const g5 = gabungRab(isi(ASAL), S5, M5)
  ok('A5 kolom yang sama diubah BERBEDA → ditanyakan, menyebut baris, kolom, dan kedua nilainya',
    g5.bentrok.length === 1 && g5.bentrok[0].kunci === 'a:harga_satuan' && g5.bentrok[0].jenis === 'kolom'
    && /Leaflet/.test(g5.bentrok[0].judul) && g5.bentrok[0].label === 'Harga satuan' && g5.bentrok[0].saya === 'Rp 150' && g5.bentrok[0].mereka === 'Rp 175', JSON.stringify(g5.bentrok))
  ok('A6 yang belum diputuskan memakai versi tersimpan; putusan "saya" memakai punya saya',
    cari(g5.isi, 'a')?.harga_satuan === 175 && cari(gabungRab(isi(ASAL), S5, M5, { 'a:harga_satuan': 'saya' }).isi, 'a')?.harga_satuan === 150
    && cari(gabungRab(isi(ASAL), S5, M5, { 'a:harga_satuan': 'mereka' }).isi, 'a')?.harga_satuan === 175)

  const tanpaB = ASAL.filter(b => b.uid !== 'b')
  const g7 = gabungRab(isi(ASAL), isi(ASAL), isi(tanpaB))
  ok('A7 mereka menghapus, saya tidak menyentuh → terhapus', g7.bentrok.length === 0 && !cari(g7.isi, 'b'))
  const g8 = gabungRab(isi(ASAL), isi(tanpaB), isi(ASAL))
  ok('A8 saya menghapus, mereka tidak menyentuh → terhapus', g8.bentrok.length === 0 && !cari(g8.isi, 'b'))
  const S9 = isi(ubah(ASAL, 'b', { volume: 9 }))
  const g9 = gabungRab(isi(ASAL), S9, isi(tanpaB))
  ok('A9 saya mengubah, mereka menghapus → ditanyakan; "saya" mempertahankan versi saya, "mereka" membiarkannya terhapus',
    g9.bentrok.length === 1 && g9.bentrok[0].jenis === 'dihapus-mereka' && g9.bentrok[0].kunci === 'b:hapus' && !cari(g9.isi, 'b')
    && cari(gabungRab(isi(ASAL), S9, isi(tanpaB), { 'b:hapus': 'saya' }).isi, 'b')?.volume === 9)
  const M10 = isi(ubah(ASAL, 'b', { volume: 7 }))
  const g10 = gabungRab(isi(ASAL), isi(tanpaB), M10)
  ok('A10 saya menghapus, mereka mengubah → ditanyakan; "saya" tetap menghapus, "mereka" mempertahankan versi tersimpan',
    g10.bentrok.length === 1 && g10.bentrok[0].jenis === 'dihapus-saya' && cari(g10.isi, 'b')?.volume === 7
    && !cari(gabungRab(isi(ASAL), isi(tanpaB), M10, { 'b:hapus': 'saya' }).isi, 'b'))
  const g11 = gabungRab(isi(ASAL), isi(tanpaB), isi(tanpaB))
  ok('A11 dua-duanya menghapus baris yang sama → terhapus, tanpa pertanyaan', g11.bentrok.length === 0 && !cari(g11.isi, 'b'))

  const g12 = gabungRab(isi(ASAL), isi([...ASAL.slice(0, 2), r('s1', 'Baru saya'), ...ASAL.slice(2)]), isi([...ASAL, r('m1', 'Baru mereka')]))
  ok('A12 baris baru dari saya dan dari mereka dua-duanya dipertahankan, di tempat masing-masing',
    g12.bentrok.length === 0 && urut(g12.isi) === 'k1,a,s1,b,k2,c,d,m1', urut(g12.isi))

  const Sk = isi(ubah(ASAL, 'c', { koefisien: [{ n: 40, s: 'orang' }, { n: 3, s: 'kali' }] })), Mk = isi(ubah(ASAL, 'c', { volume: 5 }))
  const g13 = gabungRab(isi(ASAL), Sk, Mk)
  ok('A13 saya memasang koefisien, mereka mengetik volume → koefisien menang dan volumenya dihitung ulang, bukan ditanyakan sebagai "volume"',
    g13.bentrok.length === 0 && cari(g13.isi, 'c')?.volume === 120 && cari(g13.isi, 'c')?.koefisien?.length === 2, JSON.stringify([g13.bentrok, cari(g13.isi, 'c')]))
  const g14 = gabungRab(isi(ASAL), isi(ubah(ASAL, 'c', { koefisien: [{ n: 2, s: 'x' }] })), isi(ubah(ASAL, 'c', { koefisien: [{ n: 3, s: 'x' }] })))
  ok('A14 koefisien satu baris diputuskan UTUH (bukan per faktor)', g14.bentrok.length === 1 && g14.bentrok[0].kunci === 'c:koefisien' && g14.bentrok[0].saya === '2 x' && g14.bentrok[0].mereka === '3 x')

  const g15 = gabungRab(isi(ASAL), isi(ASAL), isi(ASAL))
  ok('A15 tidak ada yang berubah → hasil sama dengan asal, hitungan nol', g15.bentrok.length === 0 && sidikRab(g15.isi.kop, g15.isi.baris) === sidikRab(KOP, ASAL) && g15.ringkas.dariSaya === 0 && g15.ringkas.dariMereka === 0)
  ok('A16 ringkasan menghitung baris yang membawa perubahan tiap pihak', g3.ringkas.dariSaya === 1 && g3.ringkas.dariMereka === 1 && g12.ringkas.dariSaya === 1 && g12.ringkas.dariMereka === 1)
  ok('A17 hasil selalu berbentuk baku: uid tiap baris tetap, tidak ada yang kembar', new Set(g12.isi.baris.map(b => b.uid)).size === g12.isi.baris.length && g12.isi.baris.every(b => b.uid))
}

// ── B. Urutan & tingkat ───────────────────────────────────────────────────────
console.log('\nB. Urutan dan tingkat')
{
  const balik = [ASAL[0], ASAL[2], ASAL[1], ...ASAL.slice(3)]
  const g1 = gabungRab(isi(ASAL), isi(balik), isi(ubah(ASAL, 'd', { volume: 4 })))
  ok('B1 saya memindah baris, mereka tidak → urutan saya dipakai, isi mereka ikut', urut(g1.isi) === 'k1,b,a,k2,c,d' && cari(g1.isi, 'd')?.volume === 4 && !g1.ringkas.urutanMereka, urut(g1.isi))
  const g2 = gabungRab(isi(ASAL), isi(ubah(ASAL, 'd', { volume: 4 })), isi(balik))
  ok('B2 mereka memindah baris, saya tidak → urutan mereka dipakai, isi saya ikut', urut(g2.isi) === 'k1,b,a,k2,c,d' && cari(g2.isi, 'd')?.volume === 4 && !g2.ringkas.urutanMereka)
  const balik2 = [ASAL[0], ASAL[1], ASAL[2], ASAL[3], ASAL[5], ASAL[4]]
  const g3 = gabungRab(isi(ASAL), isi(balik), isi(balik2))
  ok('B3 dua-duanya memindah baris berbeda → urutan versi tersimpan menang dan itu disebut', urut(g3.isi) === 'k1,a,b,k2,d,c' && g3.ringkas.urutanMereka && /Urutan baris mengikuti versi tersimpan/.test(kalimatGabung(g3.ringkas, 'budi')))
  const g4 = gabungRab(isi(ASAL), isi([r('s0', 'Paling atas'), ...ASAL, r('s9', 'Paling bawah')]), isi(balik2))
  ok('B4 baris baru saya di ujung atas dan bawah tetap di ujungnya walau rangkanya urutan mereka', urut(g4.isi) === 's0,k1,a,b,k2,d,c,s9', urut(g4.isi))
  const g5 = gabungRab(isi(ASAL), isi([...ASAL.slice(0, 2), r('s1', 'x'), r('s2', 'y'), ...ASAL.slice(2)]), isi(ASAL.filter(b => b.uid !== 'a')))
  ok('B5 baris baru saya yang pendahulunya dihapus mereka menempel ke baris sebelumnya yang masih ada, berurutan', urut(g5.isi) === 'k1,s1,s2,b,k2,c,d', urut(g5.isi))

  const g6 = gabungRab(isi([k('p', 'Induk', 1), k('q', 'Anak', 2), r('x', 'isi')]), isi([k('p', 'Induk', 1), k('q', 'Anak', 2), r('x', 'isi', { volume: 3 })]), isi([k('q', 'Anak', 2), r('x', 'isi')]))
  ok('B6 mereka menghapus kelompok induk → tingkat anaknya dirapikan (tidak ada tingkat 2 tanpa induk)', g6.bentrok.length === 0 && urut(g6.isi) === 'q,x' && cari(g6.isi, 'q')?.tingkat === 1 && cari(g6.isi, 'x')?.volume === 3)
  const g7 = gabungRab(isi(ASAL), isi(ubah(ASAL, 'k2', { tingkat: 2 })), isi(ubah(ASAL, 'k2', { uraian: 'Konsumsi Rapat' })))
  ok('B7 saya menurunkan tingkat kelompok, mereka mengganti namanya → dua-duanya masuk', g7.bentrok.length === 0 && cari(g7.isi, 'k2')?.tingkat === 2 && cari(g7.isi, 'k2')?.uraian === 'Konsumsi Rapat')
}

// ── C. Kop ────────────────────────────────────────────────────────────────────
console.log('\nC. Kop dokumen')
{
  const g1 = gabungRab(isi(ASAL), isi(ASAL, { pagu: 2000 }), isi(ASAL, { judul: 'Promosi Kesehatan' }))
  ok('C1 isian kop berbeda digabung per isian', g1.bentrok.length === 0 && g1.isi.kop.pagu === 2000 && g1.isi.kop.judul === 'Promosi Kesehatan')
  const g2 = gabungRab(isi(ASAL), isi(ASAL, { pagu: 2000 }), isi(ASAL, { pagu: 3000 }))
  ok('C2 isian kop yang sama diubah berbeda → ditanyakan dengan nilainya',
    g2.bentrok.length === 1 && g2.bentrok[0].kunci === 'kop:pagu' && g2.bentrok[0].jenis === 'kop' && g2.bentrok[0].saya === 'Rp 2.000' && g2.bentrok[0].mereka === 'Rp 3.000' && g2.isi.kop.pagu === 3000
    && gabungRab(isi(ASAL), isi(ASAL, { pagu: 2000 }), isi(ASAL, { pagu: 3000 }), { 'kop:pagu': 'saya' }).isi.kop.pagu === 2000)
  const g3 = gabungRab(isi(ASAL), isi(ASAL, { sumber: '' }), isi(ASAL))
  ok('C3 mengosongkan isian kop adalah perubahan yang ikut', g3.isi.kop.sumber === '' && g3.bentrok.length === 0)
}

// ── D. Dokumen acak ───────────────────────────────────────────────────────────
console.log('\nD. Dokumen acak')
{
  let benih = 20261208
  const acak = () => { benih = (benih * 1103515245 + 12345) & 0x7fffffff; return benih / 0x7fffffff }
  const pilih = <X,>(a: readonly X[]) => a[Math.floor(acak() * a.length)]
  let bedaArah = 0, adaTanya = 0, hilang = 0, totalSalah = 0, putaran = 0
  for (let n = 0; n < 300; n++) {
    const asal: BarisRab[] = []
    const banyak = 4 + Math.floor(acak() * 14)
    for (let i = 0; i < banyak; i++) asal.push(acak() < 0.25 ? k(`u${i}`, `Kel ${i}`, 1 + Math.floor(acak() * 2)) : r(`u${i}`, `Rinc ${i}`, { volume: 1 + Math.floor(acak() * 5), harga_satuan: 100 * (1 + Math.floor(acak() * 9)) }))
    // Dua pihak menyentuh uid yang BERBEDA: satu memegang indeks genap, satunya ganjil.
    const sentuh = (genap: boolean, tanda: string) => {
      let b = asal.map(x => ({ ...x }))
      const milik = b.filter((_, i) => (i % 2 === 0) === genap)
      for (let j = 0; j < 3 && milik.length; j++) {
        const t = pilih(milik)
        const aksi = acak()
        if (aksi < 0.5) b = ubah(b, t.uid, t.tipe === 'RINCIAN' ? { harga_satuan: (t.harga_satuan ?? 0) + 7 } : { uraian: `${t.uraian} ${tanda}` })
        else if (aksi < 0.7) b = b.filter(x => x.uid !== t.uid)
        else { const di = b.findIndex(x => x.uid === t.uid); if (di >= 0) b.splice(di + 1, 0, r(`${tanda}${n}x${j}`, `Baru ${tanda}`)) }
      }
      return b
    }
    const S = sentuh(true, 's'), M = sentuh(false, 'm')
    const ab = gabungRab(isi(asal), isi(S), isi(M)), ba = gabungRab(isi(asal), isi(M), isi(S))
    putaran++
    if (ab.bentrok.length || ba.bentrok.length) adaTanya++
    const peta = (h: IsiRab) => JSON.stringify([...h.baris].sort((x, y) => x.uid.localeCompare(y.uid)).map(x => ({ ...x, tingkat: 0 })))
    if (peta(ab.isi) !== peta(ba.isi)) bedaArah++
    // Tidak ada perubahan yang hilang: tiap baris baru & tiap suntingan tiap pihak ada di hasil.
    for (const pihak of [S, M]) for (const x of pihak) {
      const a0 = asal.find(y => y.uid === x.uid), h = cari(ab.isi, x.uid)
      const lain = pihak === S ? M : S
      if (!a0 && !h) hilang++
      else if (a0 && JSON.stringify(a0) !== JSON.stringify(x) && lain.some(y => y.uid === x.uid) && (!h || h.harga_satuan !== x.harga_satuan || h.uraian !== x.uraian)) hilang++
    }
    if (totalRab(ab.isi.baris) !== totalRab(ba.isi.baris)) totalSalah++
  }
  ok(`D1 ${putaran} dokumen acak, dua pihak mengubah baris BERBEDA: tidak satu pun pertanyaan`, adaTanya === 0, `bertanya ${adaTanya}`)
  ok('D2 isi hasilnya sama dari arah mana pun (saya↔mereka ditukar)', bedaArah === 0, `beda ${bedaArah}`)
  ok('D3 tidak ada baris baru atau suntingan yang hilang', hilang === 0, `hilang ${hilang}`)
  ok('D4 total rupiah hasilnya sama dari kedua arah', totalSalah === 0, `beda ${totalSalah}`)
}

// ── E. Sambungan layar ────────────────────────────────────────────────────────
console.log('\nE. Layar')
{
  const kode = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^[ \t]*\/\/.*$/gm, '')
  const ed = kode('app/(dashboard)/rencana-aksi/_components/RabEditor.tsx')
  const potong = (awal: string, akhir: string) => ed.slice(ed.indexOf(awal), ed.indexOf(akhir, ed.indexOf(awal)))
  const tg = potong('function terapkanGabung(', 'async function tawarkanBuatLagi(')
  ok('E1 hasil gabungan hanya mengisi layar: tidak ada panggilan simpan di dalamnya (L78)', tg.length > 50 && !/kirim\(|apiRab(Simpan|Buat)/.test(tg))
  ok('E2 angka kunci & pembanding "belum tersimpan" diambil dari muatan TERBARU (L77)',
    tg.includes('setVersion(terbaru.dokumen.version)') && tg.includes('setDasar(sidikRab(km, terbaru.baris))') && tg.includes('setAsal({ kop: km, baris: terbaru.baris })'))
  const gt = potong('async function gabungDenganTerbaru(', 'async function simpan(')
  ok('E3 bentrok: versi terbaru dibaca dari server dulu, baru digabung terhadap isi saat dimuat',
    gt.indexOf('await apiRabBaca(tahun, id)') >= 0 && gt.indexOf('await apiRabBaca(tahun, id)') < gt.indexOf('gabungRab(asal ?? mereka, saya, mereka)'))
  ok('E4 ada yang perlu diputuskan → ditanyakan; tidak ada → langsung diterapkan', gt.includes('if (g.bentrok.length) setTanya({ terbaru, saya, bentrok: g.bentrok });') && gt.includes('else terapkanGabung(g, terbaru);'))
  ok('E5 dokumen yang sudah difinalkan orang lain tidak digabung', gt.indexOf("terbaru.dokumen.status === 'FINAL'") >= 0 && gt.indexOf("terbaru.dokumen.status === 'FINAL'") < gt.indexOf('gabungRab('))
  ok('E6 dokumen yang sudah dihapus orang lain: ketikan tidak dibuang, ditawarkan dibuat lagi', gt.includes("e.kode === 'TIDAK_ADA') await tawarkanBuatLagi(bersih)") && ed.includes("} else if (kode === 'TIDAK_ADA') {"))
  ok('E7 sesudah Simpan berhasil, isi tersimpan menjadi "asal" penggabungan berikutnya', potong('async function simpan(', 'async function finalkan(').includes('setAsal({ kop, baris: bersih });'))
  const mb = potong('function ModalBentrok(', 'const kopDari')
  ok('E8 dialog bentrok: tanpa pilihan bawaan — tombolnya mati sampai tiap tempat dipilih',
    mb.includes('useState<Record<string, PihakRab>>({})') && mb.includes('const lengkap = bentrok.every(b => pilihan[b.kunci]);') && mb.includes('disabled={!lengkap}'))
  ok('E9 baris baru di layar langsung beridentitas', ed.includes("{ ...barisBaru(tipe, tipe === 'KELOMPOK' ? tingkat : 1), uid: uidBaris(), kid }"))
}

console.log(`\n${lulus} lulus, ${gagal.length} gagal`)
if (gagal.length) { for (const g of gagal) console.log('  GAGAL ' + g); process.exit(1) }
process.exit(0)
