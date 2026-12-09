// scripts/test-renaksi-rab-buat-berisi.mts — membuat RAB yang langsung berisi dari daftar (konsep RAB §23):
// form Buat RAB sebagai satu pintu untuk Kosong / Berkas / Salin, isi awal di editor, dan dokumen kosong yang ditinggalkan.
// Jalankan: npx tsx scripts/test-renaksi-rab-buat-berisi.mts
//
// A aturan murni. B PDF unduhan: angka & judul kolom tidak patah. C sambungan layar — yang dijaga terutama bahwa
// TIDAK ada jalur tulis kedua: dokumen dibuat lewat jalur Buat yang ada, isinya ditulis tombol Simpan editor.

import { readFileSync } from 'node:fs'
import { bakukanIsi, jenisTujuanSalin, sskSudahDipakai, type BarisRab } from '../lib/renaksi/rab'
import { subDariKop, type KopBerkas } from '../lib/renaksi/rab-impor'
import { OPSI_CETAK_BAWAAN, susunRab, type DokCetakRab } from '../lib/renaksi/rab-cetak'
import { buatPdfRab } from '../lib/renaksi/rab-ekspor'
import { lebarPdf, lebarPdfPas } from '../lib/shared/tabel-dokumen'
import { bacaBerkasRab } from '../lib/renaksi/rab-baca-berkas'

let lulus = 0
const gagal: string[] = []
const ok = (n: string, s: unknown, k = '') => {
  if (s) { lulus++; console.log(`  ok  ${n}`) } else { gagal.push(n); console.log(`FAIL  ${n}${k ? ' — ' + k : ''}`) }
}
const baca = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
const kode = (p: string) => baca(p).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^[ \t]*\/\/.*$/gm, '').replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
const badan = (teks: string, awal: string, akhir: string) => { const i = teks.indexOf(awal); const j = teks.indexOf(akhir, i + awal.length); return i < 0 || j < 0 ? '' : teks.slice(i, j) }

// ── A. Aturan murni ───────────────────────────────────────────────────────────
console.log('A. Aturan')
{
  const dok = [{ judul: '' }, { judul: 'Promosi Kesehatan Jiwa' }]
  ok('A1 SSK sudah dipakai: huruf besar-kecil dan spasi tepi tidak membedakan; SSK kosong = RAB utama',
    sskSudahDipakai(dok, ' promosi kesehatan JIWA ') && sskSudahDipakai(dok, '  ') && !sskSudahDipakai(dok, 'Promosi') && !sskSudahDipakai([], ''))

  ok('A2 salin dari RAB Murni saat anggaran perubahan berjalan: tujuan bawaannya RAB Perubahan SSK itu',
    jenisTujuanSalin({ jenis: 'MURNI', judul: 'Saksi Ahli' }, true, []) === 'PERUBAHAN' && jenisTujuanSalin({ jenis: 'MURNI', judul: 'Saksi Ahli' }, true, [{ judul: 'Lain' }]) === 'PERUBAHAN')
  ok('A3 SSK itu sudah punya RAB Perubahan: tujuannya tetap Murni (SSK-nya yang harus diganti), bukan menabrak dokumen Perubahan itu',
    jenisTujuanSalin({ jenis: 'MURNI', judul: 'Saksi Ahli' }, true, [{ judul: 'saksi ahli' }]) === 'MURNI')
  ok('A4 sebelum anggaran perubahan dimulai selalu Murni — termasuk bila sumbernya dokumen Perubahan lama',
    jenisTujuanSalin({ jenis: 'MURNI', judul: 'x' }, false, []) === 'MURNI' && jenisTujuanSalin({ jenis: 'PERUBAHAN', judul: 'x' }, false, []) === 'MURNI')
  ok('A5 sumber RAB Perubahan: versi tujuan sama dengan sumbernya', jenisTujuanSalin({ jenis: 'PERUBAHAN', judul: 'x' }, true, [{ judul: 'x' }]) === 'PERUBAHAN')

  const kop = (sub: string): KopBerkas => ({ program: 'P', kegiatan: 'K', sub_kegiatan: sub, kodeSub: '', indikator: '' })
  const sub = [{ kunci: 'a', sub_kegiatan: 'Promosi Kesehatan Jiwa Masyarakat ***' }, { kunci: 'b', sub_kegiatan: 'Pelayanan BLUD' }, { kunci: 'c', sub_kegiatan: 'Pelayanan BLUD' }]
  ok('A6 sub kegiatan dari kop berkas: penanda bintang & huruf besar-kecil tidak membedakan', subDariKop(kop('promosi kesehatan jiwa masyarakat'), sub)?.kunci === 'a')
  ok('A7 nama yang menunjuk DUA sub kegiatan tidak ditebak; kop kosong atau tak terbaca = tidak dipilih',
    subDariKop(kop('Pelayanan BLUD'), sub) === null && subDariKop(kop(''), sub) === null && subDariKop(null, sub) === null && subDariKop(kop('Tidak Ada'), sub) === null)
}

// ── B. PDF unduhan: tidak ada yang patah di tengah ────────────────────────────
console.log('\nB. Lebar kolom PDF')
const k = (uraian: string, tingkat = 1): BarisRab =>
  ({ uid: '', tipe: 'KELOMPOK', tingkat, uraian, rekening_kode: null, rekening_nama: null, koefisien: null, volume: null, satuan: null, harga_satuan: null, keterangan: null })
const r = (uraian: string, volume: number | null, harga: number | null, x: Partial<BarisRab> = {}): BarisRab =>
  ({ uid: '', tipe: 'RINCIAN', tingkat: 1, uraian, rekening_kode: null, rekening_nama: null, koefisien: null, volume, satuan: 'buah', harga_satuan: harga, keterangan: null, ...x })
const DOK: DokCetakRab = { id: 1, tahun: 2044, program: 'UJI PROGRAM', kegiatan: 'UJI Kegiatan', sub_kegiatan: 'UJI Sub Kegiatan', judul: 'Uji', jenis: 'MURNI', sumber: 'BLUD', pagu: null, status: 'DRAFT', catatan: null }
const BESAR = bakukanIsi([
  k('Belanja Modal'), k('Gedung', 2), k('Rawat Inap', 3), k('Lantai Dua', 4),
  r('Pembangunan ruang rawat inap', 1250.75, 16_500_000, { satuan: 'm2', koefisien: [{ n: 1250.75, s: 'm2' }], volume: null }),
  r('Pengawasan', 12, 85_000_000, { satuan: 'bulan' }),
  k('Belanja Barang'), r('Alat tulis', 3, 125_000),
])
{
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
  const teksPdf = async (buf: Buffer) => {
    const doc = await pdfjs.getDocument({ data: new Uint8Array(buf), verbosity: 0 }).promise
    const s: string[] = []
    for (let p = 1; p <= doc.numPages; p++) for (const it of (await (await doc.getPage(p)).getTextContent()).items as { str?: string }[]) if (it.str?.trim()) s.push(it.str.trim())
    return s
  }
  let patah = ''
  for (const koefisien of [true, false]) for (const kertas of ['A4', 'F4'] as const) {
    const pdf = await buatPdfRab(DOK, BESAR, { ...OPSI_CETAK_BAWAAN, koefisien, kertas }, '1.02.01')
    const buf = Buffer.from(pdf.output('arraybuffer'))
    const teks = await teksPdf(buf)
    // Total dokumen 21.657.750.000 (14 huruf) dan nomor kelompok tingkat 4 "A.1.1.1" harus tercetak sebagai SATU potong teks.
    const perlu = ['21.657.750.000', '20.637.375.000', 'A.1.1.1', 'VOLUME', 'SATUAN', 'KEGIATAN']
    const hilang = perlu.filter(p => !teks.some(t => t === p || t.split(/\s+/).includes(p)))
    if (hilang.length) patah ||= `${kertas}${koefisien ? ' +koefisien' : ''}: tidak utuh ${hilang.join(', ')}`
    const balik = await bacaBerkasRab(buf)
    if (balik.totalBaca !== 21_657_750_000 || balik.baris.find(b => b.uraian === 'Lantai Dua')?.tingkat !== 4) patah ||= `${kertas}: terbaca balik total ${balik.totalBaca}, tingkat ${balik.baris.find(b => b.uraian === 'Lantai Dua')?.tingkat}`
  }
  ok('B1 total belasan digit, nomor kelompok tingkat 4, dan judul kolom tercetak utuh di A4/F4 dengan & tanpa kolom koefisien — dan terbaca balik benar', !patah, patah)

  const { jsPDF } = await import('jspdf')
  const h = susunRab(DOK, BESAR, { ...OPSI_CETAK_BAWAAN, koefisien: true })
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
  const sebanding = lebarPdf(h.dok.kolom, 190), pas = lebarPdfPas(doc, h.dok, 7.5)
  const jumlah = (a: number[]) => Math.round(a.reduce((s, v) => s + v, 0) * 100) / 100
  const iUraian = h.dok.kolom.findIndex(x => x.jenis === 'uraian')
  ok('B2 lebar yang ditambahkan ke kolom angka/nomor diambil dari kolom uraian: jumlah lebar tetap = lebar halaman, uraian tidak di bawah 30 mm',
    jumlah(pas) === jumlah(sebanding) && pas[iUraian] < sebanding[iUraian] && pas[iUraian] >= 30 && pas[h.kol.total] > sebanding[h.kol.total] && pas[0] > sebanding[0], JSON.stringify([sebanding.map(Math.round), pas.map(Math.round)]))
  const kecil = susunRab(DOK, bakukanIsi([k('A'), r('a', 1, 10)]), OPSI_CETAK_BAWAAN)
  const docKecil = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' })
  const bulat = (a: number[]) => a.map(v => Math.round(v * 1000) / 1000).join(' ')
  ok('B3 dokumen yang semua isinya muat: lebar kolom tidak diubah dari pembagian sebanding', bulat(lebarPdfPas(docKecil, kecil.dok, 7.5)) === bulat(lebarPdf(kecil.dok.kolom, 277)),
    `${bulat(lebarPdfPas(docKecil, kecil.dok, 7.5))} ≠ ${bulat(lebarPdf(kecil.dok.kolom, 277))}`)
}

// ── C. Sambungan layar ────────────────────────────────────────────────────────
console.log('\nC. Sambungan')
{
  const panel = kode('app/(dashboard)/rencana-aksi/_components/RabPanel.tsx')
  const editor = kode('app/(dashboard)/rencana-aksi/_components/RabEditor.tsx')
  const impor = kode('app/(dashboard)/rencana-aksi/_components/RabImporModal.tsx')
  const salinModal = kode('app/(dashboard)/rencana-aksi/_components/RabSalinModal.tsx')
  const modalBuat = badan(panel, 'function ModalBuat(', 'export default function RabPanel(')

  ok('C1 TIDAK ada jalur tulis kedua: daftar RAB hanya memanggil Buat & Hapus yang sudah ada — tidak pernah Simpan',
    !panel.includes('apiRabSimpan') && (panel.match(/apiRabBuat\(/g) ?? []).length === 1 && modalBuat.includes('await apiRabBuat({') && !/fetch\(/.test(panel))
  ok('C2 tiga pintu, satu form: Buat RAB (baris sub kegiatan), Impor berkas (atas daftar), Salin (baris dokumen) sama-sama membuka ModalBuat',
    (panel.match(/setRencana\(\{/g) ?? []).length === 3 && (panel.match(/<ModalBuat /g) ?? []).length === 1 && panel.includes('bukaImpor: true') && panel.includes('subTetap: true'))
  ok('C3 dokumen dibuat SESUDAH isinya terbaca: modal impor & salin di form hanya mengisi isi awal, tidak membuat apa pun',
    modalBuat.includes('onMasuk={(baris, paguBerkas, nama, kop) => {') && modalBuat.includes('setIsi({ baris, nama });') && !impor.includes('apiRabBuat') && !salinModal.includes('apiRabBuat') && !impor.includes('apiRabSimpan') && !salinModal.includes('apiRabSimpan'))
  ok('C4 Salin: pagu dokumen sumbernya TIDAK ikut (form tidak punya isian pagu awal); SSK & sumber dana dibawa sebagai isian yang bisa diubah',
    !/interface RencanaBuat \{[^}]*pagu/.test(panel) && panel.includes('judul: d.judul, sumber: d.sumber, isi: { baris: isi.baris,') && modalBuat.includes("const [pagu, setPagu] = useState('');"))
  ok('C5 versi tujuan salin & SSK kembar lewat aturan murni; tombol Buat mati selama sub kegiatan belum dipilih, SSK kembar, atau perubahan belum dimulai',
    panel.includes('jenis: jenisTujuanSalin(d, perubahanAktif, perubahanSub),') && modalBuat.includes('const kembar = !!sub && sskSudahDipakai(sub.dokumen, judul);')
    && modalBuat.includes('disabled={sibuk || !sub || kembar || tertutup}') && modalBuat.includes('if (sibuk || !sub || kembar || tertutup) return;'))
  ok('C6 sub kegiatan dari kop berkas hanya dipakai bila belum dipilih, dan ditandai supaya diperiksa lagi',
    modalBuat.includes('const dariBerkas = sub ? null : subDariKop(kop, daftarSub);') && modalBuat.includes('if (dariBerkas) { setSubKunci(dariBerkas.kunci); setDariKop(true); }') && modalBuat.includes('Dipilih dari nama sub kegiatan di berkas.'))
  ok('C7 dokumen baru dibuka dengan isi awalnya dan ditandai baru dibuat; versi di daftar ikut pindah bila dokumennya dibuat di versi lain',
    panel.includes("jenis: jenisBaru, baru: true, isiAwal: isi });") && panel.includes('if (jenisBaru !== jenis) setPilihJenis(jenisBaru);') && panel.includes('isiAwal={buka.isiAwal ?? null} baruDibuat={buka.baru}'))

  const muat = badan(editor, 'const isi = await apiRabBaca(tahun, id, ctrl.signal);', '}, [tahun, id, muatKe, isiAwal]);')
  ok('C8 editor memasang isi awal SEKALI, hanya ke dokumen draf yang masih kosong & belum pernah disimpan; pembanding "belum tersimpan" tetap isi server',
    muat.includes("if (isiAwal && !isiAwalDipakai.current && isi.dokumen.version === 0 && isi.baris.length === 0 && isi.dokumen.status === 'DRAFT') {")
    && muat.includes('isiAwalDipakai.current = true;') && muat.includes('setBaris(isiAwal.baris.map(b => ({ ...b, uid: uidBaris(), kid: kidBaru() })));')
    && muat.indexOf('setDasar(sidikRab(k, isi.baris));') < muat.indexOf('if (isiAwal &&') && !muat.slice(muat.indexOf('if (isiAwal &&')).includes('setDasar('))
  ok('C9 isi awal tidak pernah menulis: yang mengirim baris ke server tetap SATU pintu `kirim` (Simpan)',
    (editor.match(/apiRabSimpan\(/g) ?? []).length === 1 && !muat.includes('apiRabSimpan') && !muat.includes('kirim('))
  const kembali = badan(editor, 'const kembali = async () => {', 'if (gagal) {')
  ok('C10 dokumen yang dibuat di sesi ini dan belum pernah disimpan: saat ditinggalkan ditanya tiga jalan; buang = jalur Hapus yang ada dengan angka kuncinya',
    kembali.includes('if (baruDibuat && dokumen && version === 0 && bolehUbah && !final && !sedangKirim.current) {') && kembali.includes('await pilihDialog({')
    && kembali.includes("confirmLabel: 'Keluar dan buang dokumennya'") && kembali.includes("altLabel: 'Keluar, biarkan kosong'") && kembali.includes("cancelLabel: 'Tetap di sini'")
    && kembali.includes('if (pilihan === null) return;') && kembali.includes("if (pilihan === 'utama') {") && kembali.includes('await apiRabHapus(tahun, id, version);'))
  ok('C11 dokumen lama (atau yang sudah pernah disimpan) tetap lewat pertanyaan "belum tersimpan" yang biasa',
    kembali.trimEnd().endsWith("if (await bolehTinggalkanHalaman('Tinggalkan dokumen ini?')) onKembali();\n  };"))
  ok('C12 modal impor & salin digambar di atas form Buat RAB (portal anak terpasang lebih dulu, jadi urutan DOM tidak bisa diandalkan)',
    impor.includes('fixed inset-0 z-[60]') && salinModal.includes('fixed inset-0 z-[60]') && modalBuat.includes('fixed inset-0 z-50'))
  ok('C13 modal impor tanpa sub kegiatan tujuan: tidak membandingkan, hanya menyebut nama di berkas; tombolnya tidak dikunci centang "tetap masukkan"',
    impor.includes("const cocok = hasil && subKegiatan != null ? cocokSubKegiatan(hasil.kop, subKegiatan) : 'tak-terbaca';") && impor.includes('{subKegiatan == null && (hasil.kop?.sub_kegiatan')
    && impor.includes('onMasuk(hasil.baris, isiPagu ? hasil.totalBerkas ?? hasil.totalBaca : null, hasil.nama, hasil.kop);'))

  const nx = kode('next.config.ts')
  ok('C14 pdfjs tidak ikut dibundel: tanpa ini SEMUA impor PDF gagal di aplikasi yang berjalan (worker-nya tidak ikut ke .next) walau uji tsx lulus',
    /serverExternalPackages:\s*\[[^\]]*'pdfjs-dist'/.test(nx))
  const ekspor = kode('lib/renaksi/rab-ekspor.ts')
  ok('C15 PDF RAB memakai lebar kolom yang dihitung dari isinya', ekspor.includes('gambarTabelPdf(doc, autoTable, h.dok, { huruf, lebarKolom: lebarPdfPas(doc, h.dok, huruf) });'))
}

console.log(`\n${lulus} lulus, ${gagal.length} gagal`)
if (gagal.length) { for (const g of gagal) console.log('  ✗ ' + g); process.exit(1) }
process.exit(0)
