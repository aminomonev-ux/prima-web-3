// lib/blud/pagu-realisasi.ts — isi layar Realisasi (pagu efektif + terserap + s.d. bulan + belanja di luar versi pagu).
// SATU penyusun untuk `GET /api/blud/realisasi/pagu` DAN salinan Drive "Realisasi per PJ" (laporan modul, L78):
// berkas Drive wajib memuat angka yang sama persis dengan layar yang diunduh orang.
import {
  getPaguEfektif, getPaguSumber, getTerserap, getSerapanPeriode, gulungKeAtas, getRekeningLama,
} from '@/lib/blud/pagu'
import { hitungDiLuarPagu, BATAS_CONTOH_DI_LUAR_PAGU, type DiLuarPagu } from '@/lib/blud/di-luar-pagu'

/** `bulan` = s.d. bulan itu; `null` = setahun (kolom bulan berisi null). */
export async function bacaPaguRealisasi(tahun: number, bulan: number | null) {
  const [baris, sumber, terserap] = await Promise.all([
    getPaguEfektif(tahun),
    getPaguSumber(tahun),
    getTerserap(tahun),
  ])
  const periode = bulan ? await getSerapanPeriode(tahun, bulan) : null

  // Semua angka serapan digulung ke induk — alokasi hanya menempel di baris
  // terbawah, jadi tanpa ini baris induk tampil nol.
  const setahun = gulungKeAtas(baris, terserap)
  const ambil = (k: 'bulan_ini' | 'bulan_lalu') =>
    periode ? gulungKeAtas(baris, new Map([...periode].map(([key, v]) => [key, v[k]]))) : null
  const bulanIni = ambil('bulan_ini')
  const bulanLalu = ambil('bulan_lalu')

  const data = baris.map((b) => {
    const dipakai = setahun.get(b.anggaran_key) ?? 0
    const ini = bulanIni?.get(b.anggaran_key) ?? 0
    const lalu = bulanLalu?.get(b.anggaran_key) ?? 0
    const sd = bulanIni ? ini + lalu : null
    // Sisa & persen mengikuti bulan yang diminta — layar Realisasi adalah
    // laporan, jadi seluruh kolomnya harus menunjuk titik waktu yang sama.
    // Tanpa `bulan` (pemilih rekening di Buku Kas) jatuh ke serapan setahun:
    // di sana yang ditanya justru "boleh belanja berapa lagi sekarang".
    const acuan = sd ?? dipakai
    return {
      ...b,
      terserap: dipakai,
      bulan_ini: bulanIni ? ini : null,
      bulan_lalu: bulanLalu ? lalu : null,
      sd_bulan: sd,
      sisa: b.pagu - acuan,
      persen: b.pagu > 0 ? (acuan / b.pagu) * 100 : 0,
    }
  })

  // Belanja yang rekeningnya sudah dibuang versi pagu ini tidak punya baris di `data` —
  // disebut terpisah, pada titik waktu yang SAMA dengan kolom s.d. di atas.
  const nilaiAcuan = periode
    ? new Map([...periode].map(([key, v]) => [key, v.bulan_ini + v.bulan_lalu]))
    : terserap
  const luar = baris.length ? hitungDiLuarPagu(baris, nilaiAcuan) : { nilai: 0, kunci: [] }
  const contoh = luar.kunci.slice(0, BATAS_CONTOH_DI_LUAR_PAGU)
  const nama = await getRekeningLama(tahun, contoh.map(k => k.anggaran_key))
  const di_luar_pagu: DiLuarPagu = {
    nilai: luar.nilai,
    rekening: luar.kunci.length,
    contoh: contoh.map(k => ({ ...k, kode: nama.get(k.anggaran_key)?.kode ?? '', uraian: nama.get(k.anggaran_key)?.uraian ?? '' })),
  }
  return { data, pagu_sumber: sumber, di_luar_pagu }
}
