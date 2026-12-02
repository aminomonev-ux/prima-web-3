'use client'
// app/(dashboard)/blud/cetak/cetak-client.tsx
// Menu Cetak BLUD — toolbar (Menu/View/History) + 3 tombol export (Cetak/PDF/Excel)
// + render area. Port dari Aplikasi BLUD (GAS) — adapted ke MySQL + jsPDF + exceljs.
//
// View per menu:
//   DPA BLUD     → DPA + Penanggung Jawab (rekap)
//   Pergeseran   → Pergeseran DPA + Penanggung Jawab pasca-geser + Daftar Perpindahan
//   Master Akun  → Master akun (no version)
//
// Theme-aware via CSS [data-theme="light"] di blud-shell <style> + token inline.

import { useState, useEffect, useCallback } from 'react'
import { Printer, Calendar, History } from 'lucide-react'
import { toast } from 'sonner'
import PrimaButton from '@/components/ui/PrimaButton'
import DownloadButton from '@/components/ui/DownloadButton'
import type { DpaBaris, PergeseranBaris } from '@/types'
import { bacaJawabanDirektur, direkturUntukBerkas, kalimatTtdCetak, viewBertandaTangan, type InfoTtdCetak } from '@/lib/blud/ttd-cetak'
import { catatanVersi, type TutupPergeseran } from '@/lib/blud/tutup-pergeseran'
import type { MutasiInput } from '@/lib/blud/mutasi'
import { catatanBabak, keBabak } from '@/lib/blud/perubahan'
import type { PenandaPerubahan } from '@/lib/blud/sumber-pagu'
import { versiSebelumnya, acuanPergeseranPj, type KonteksPjMentah } from '@/lib/blud/rekap-pj'
import BukaDiDrive from '@/components/drive/BukaDiDrive'

// ── Types lokal (sinkron dengan lib/blud/cetak-data.ts) ──
type Menu = 'dpa' | 'pergeseran' | 'master-akun'
type ViewDpa = 'dpa' | 'dpaPerubahan' | 'penanggungJawab'
type ViewPergeseran = 'rekapPergeseran' | 'penanggungJawab' | 'daftarPerpindahan'
type ViewMasterAkun = 'masterAkun'
type View = ViewDpa | ViewPergeseran | ViewMasterAkun

interface VersiOption {
  versi: string
  jumlah_baris: number
  catatan?: string
  /** Pergeseran saja — babaknya diturunkan dari ACUAN, bukan tanggal simpannya (§9). */
  dpa_versi_tanggal?: string
}

/**
 * Label Master Penanggung Jawab — panel audit PJ menyebut label yang tidak ada di sini.
 * Best-effort: gagal → `null`, pemeriksaan "di luar master" dilewati, audit lain tetap jalan.
 */
/** GET daftar baris (DPA/Pergeseran) satu versi — best-effort, `null` kalau gagal/kosong. */
async function ambilVersi(url: string): Promise<{ versi: string; rows: Array<DpaBaris | PergeseranBaris> } | null> {
  try {
    const r = await fetch(url)
    if (!r.ok) return null
    const j = await r.json() as { ok?: boolean; data?: unknown; versi_tanggal?: string | null }
    return j.ok && Array.isArray(j.data) && j.data.length && j.versi_tanggal
      ? { versi: j.versi_tanggal, rows: j.data as Array<DpaBaris | PergeseranBaris> } : null
  } catch {
    return null
  }
}

/**
 * Pembanding Audit Rekap PJ (CONCEPT-blud-audit-pj-pintar §8): versi sebelum yang dicetak,
 * versi terakhir tahun lalu, DPA acuan (Pergeseran), dan label PJ yang dipakai Form PK.
 * Semuanya best-effort — yang gagal dilewati, audit lainnya tetap jalan.
 */
async function muatKonteksPj(
  menu: 'dpa' | 'pergeseran', tahun: number, versiDicetak: string,
  history: readonly { versi: string }[], rows: unknown,
): Promise<KonteksPjMentah> {
  const base = menu === 'dpa' ? '/api/blud/dpa' : '/api/blud/pergeseran'
  const sebelum = versiSebelumnya(history.map(h => h.versi), versiDicetak)
  const acuan = acuanPergeseranPj(menu, rows)
  const [lalu, tahunLalu, dpaAcuan, labelPk] = await Promise.all([
    sebelum ? ambilVersi(`${base}?tahun=${tahun}&tanggal=${sebelum}`) : Promise.resolve(null),
    ambilVersi(`${base}?tahun=${tahun - 1}`),
    acuan ? ambilVersi(`/api/blud/dpa?tahun=${tahun}&tanggal=${acuan}`) : Promise.resolve(null),
    (async () => {
      try {
        const r = await fetch('/api/blud/penanggung-jawab?mode=pk')
        if (!r.ok) return null
        const j = await r.json() as { ok?: boolean; data?: unknown }
        return j.ok && Array.isArray(j.data) ? (j.data as string[]) : null
      } catch { return null }
    })(),
  ])
  return {
    sebelum: lalu,
    tahunLalu: tahunLalu ? { tahun: tahun - 1, rows: tahunLalu.rows } : null,
    dpaAcuan: dpaAcuan ? { versi: dpaAcuan.versi, rows: dpaAcuan.rows as DpaBaris[] } : null,
    labelPk,
  }
}

async function muatMasterPj(): Promise<string[] | null> {
  try {
    const r = await fetch('/api/blud/penanggung-jawab')
    if (!r.ok) return null
    const j = await r.json() as { ok?: boolean; data?: Array<{ label?: string }> }
    return j.ok && Array.isArray(j.data) ? j.data.map(d => String(d.label ?? '')).filter(Boolean) : null
  } catch {
    return null
  }
}

/** Penanda DPA Perubahan tahun itu — dibaca SEGAR tiap Cetak (dokumen tidak boleh basi). */
async function muatPenanda(tahun: number, signal?: AbortSignal): Promise<PenandaPerubahan[]> {
  try {
    const r = await fetch(`/api/blud/dpa?mode=babak&tahun=${tahun}`, { signal })
    if (!r.ok) return []
    const j = await r.json() as { ok?: boolean; penanda?: PenandaPerubahan[] }
    return j.ok && Array.isArray(j.penanda) ? j.penanda : []
  } catch {
    return []
  }
}

const MENU_LABELS: Record<Menu, string> = {
  'dpa':         'DPA BLUD',
  'pergeseran':  'Pergeseran DPA',
  'master-akun': 'Master Akun',
}

const VIEW_OPTIONS: Record<Menu, Array<{ value: View; label: string }>> = {
  'dpa': [
    { value: 'dpa',              label: 'DPA BLUD' },
    // Hanya ditawarkan di tahun yang punya Perubahan — lihat `opsiView`.
    { value: 'dpaPerubahan',     label: 'DPA PERUBAHAN (Lengkap)' },
    { value: 'penanggungJawab',  label: 'PENANGGUNG JAWAB' },
  ],
  'pergeseran': [
    { value: 'rekapPergeseran',  label: 'Rekap Pergeseran' },
    // Nominalnya pagu PASCA-geser, bukan angka DPA — lihat renderCetakHtml.
    { value: 'penanggungJawab',  label: 'PENANGGUNG JAWAB (Pasca-Geser)' },
    // Kolom Bertambah/Berkurang memuat hasilnya; view ini memuat ceritanya.
    { value: 'daftarPerpindahan', label: 'Daftar Perpindahan' },
  ],
  'master-akun': [
    { value: 'masterAkun',       label: 'Master Akun' },
  ],
}

/** Berkas laporan modul BLUD di Drive untuk view Cetak yang terbuka (`lib/data/laporan-drive-blud.ts`); null = tak disalin. */
function kunciDriveCetak(menu: Menu, view: View, tahun: number): string | null {
  const jenis = menu === 'dpa'
    ? ({ dpa: 'dpa', dpaPerubahan: 'dpa-perubahan', penanggungJawab: 'rekap-pj-dpa' } as Partial<Record<View, string>>)[view]
    : menu === 'pergeseran'
      ? ({ rekapPergeseran: 'pergeseran', penanggungJawab: 'rekap-pj-pergeseran' } as Partial<Record<View, string>>)[view]
      : undefined
  return jenis ? `blud:${tahun}:${jenis}` : null
}

export default function CetakClient() {
  // ── State ──
  const [menu, setMenu] = useState<Menu>('dpa')
  const [view, setView] = useState<View>('dpa')
  const [tanggal, setTanggal] = useState<string>('')           // filter optional
  const [historyVersi, setHistoryVersi] = useState<string>('')  // dropdown history
  const [historyList, setHistoryList] = useState<VersiOption[]>([])
  const [loading, setLoading] = useState(false)
  const [renderedHtml, setRenderedHtml] = useState<string>('')  // tabel hasil Cetak
  const [renderedData, setRenderedData] = useState<unknown>(null) // baris rata untuk export lama
  // Cetak hanya pos yang benar-benar bergeser. Default MATI — cetak penuh tetap
  // perilaku bawaan; dokumen sebagian harus dipilih dengan sadar.
  const [hanyaBergeser, setHanyaBergeser] = useState(false)
  /**
   * Keterangan cakupan untuk berkas unduhan, dipotret SAAT Cetak — bukan dibaca
   * dari sakelar saat mengunduh. Sakelarnya bisa diubah sesudah tabel tercetak
   * tanpa menekan Cetak lagi; membacanya saat unduh akan memberi keterangan
   * yang tidak cocok dengan isi berkas.
   */
  const [catatanCakupan, setCatatanCakupan] = useState('')
  // Baris MENTAH dari API — `renderedData` sudah rata jadi array nilai, sehingga
  // tipe_baris/parent_id/anggaran_key hilang. Eksporter dokumen butuh ketiganya
  // untuk membangun rumus SUM (CONCEPT-export-import-dpa §2.3).
  const [rawRows, setRawRows] = useState<unknown>(null)
  const [rawVersi, setRawVersi] = useState<string | null>(null)
  // Catatan perpindahan — field SEJAJAR `data` di respons GET, bukan bagian dari
  // barisnya. Tanpa disimpan di sini, kolom Bertambah/Berkurang di berkas jatuh
  // ke turunan selisih dan berbeda dari yang tampil di layar Pergeseran.
  const [rawMutasi, setRawMutasi] = useState<MutasiInput[] | null>(null)
  // DPA: babak versi yang dicetak · Pergeseran: babak acuannya. Dipotret saat Cetak,
  // sama seperti `rawVersi` — kop berkas harus cocok dgn tabel yang tercetak.
  const [rawBabakKe, setRawBabakKe] = useState<number | null>(null)
  // DPA: angka kunci versi yang dicetak ("simpanan ke-n") — penanda unduhan untuk
  // impor-balik (konsep Perubahan §11.3). Dipotret bersama barisnya, bukan diambil saat unduh.
  const [rawSimpanan, setRawSimpanan] = useState<number | null>(null)
  // Pembanding Audit Rekap PJ — dipotret saat Cetak, dipakai panel DAN catatan unduhan.
  const [rawKonteksPj, setRawKonteksPj] = useState<KonteksPjMentah | null>(null)
  // Untuk lencana History & view Lengkap; kop berkas memakai bacaan segar di onCetak.
  const [penanda, setPenanda] = useState<PenandaPerubahan[]>([])
  // Judul + kepala tabel milik view yang menyusun barisnya — dioper ke eksporter
  // supaya daftar kolom punya satu sumber (lihat ExportPdfArgs.columns).
  const [renderedMeta, setRenderedMeta] = useState<{ title: string; columns: string[] } | null>(null)
  // Tahun Anggaran (CONCEPT-blud-tahun-anggaran §7) — scoping cetak per tahun.
  const CURRENT_YEAR = new Date().getFullYear()
  const [tahun, setTahun] = useState<number>(CURRENT_YEAR)
  const [tahunList, setTahunList] = useState<number[]>([])
  // Penanda tangan Direktur — dimuat SEKALI per tahun; yang tercetak = yang tampil di bawah
  // tombol unduh (CONCEPT-blud-pejabat-penanda-tangan §3.2).
  const [ttd, setTtd] = useState<{ tahun: number; info: InfoTtdCetak } | null>(null)
  const infoTtd = ttd?.tahun === tahun ? ttd.info : null

  // Reset view+state saat menu berubah — pakai handler (bukan effect)
  // untuk hindari cascading render (react-hooks/set-state-in-effect).
  const handleMenuChange = useCallback((newMenu: Menu) => {
    setMenu(newMenu)
    const firstView = VIEW_OPTIONS[newMenu][0]?.value
    if (firstView) setView(firstView)
    setRenderedHtml('')
    setRenderedData(null)
    setRawRows(null)
    setRawVersi(null)
    setRawBabakKe(null)
    setRawSimpanan(null)
    setHistoryVersi('')
    setTanggal('')
    setHistoryList([])
  }, [])

  useEffect(() => {
    const ctrl = new AbortController()
    ;(async () => {
      let info: InfoTtdCetak
      try {
        const r = await fetch(`/api/blud/pejabat?untuk=cetak&tahun=${tahun}`, { signal: ctrl.signal })
        let j = null
        try { j = await r.json() } catch { /* jawaban bukan JSON */ }
        info = bacaJawabanDirektur(r.status, j)
      } catch {
        if (ctrl.signal.aborted) return
        info = { keadaan: 'gagal', sebab: 'sambungan ke server terputus' }
      }
      setTtd({ tahun, info })
    })()
    return () => ctrl.abort()
  }, [tahun])

  // Load daftar tahun sekali di mount (union DPA+Pergeseran).
  useEffect(() => {
    (async () => {
      try {
        const r = await fetch('/api/blud/dpa?mode=tahun-list')
        const j = await r.json() as { ok?: boolean; data?: number[]; current?: number }
        if (!j.ok) return
        const list = Array.isArray(j.data) ? j.data : []
        setTahunList(list)
        const cur = Number(j.current) || CURRENT_YEAR
        setTahun(prev => (list.includes(prev) ? prev : list.includes(cur) ? cur : (list[0] ?? cur)))
      } catch { /* skip */ }
    })()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Load history dropdown saat menu = dpa atau pergeseran (dalam tahun terpilih).
  // setState dalam async callback (post-await) — tidak trigger set-state-in-effect.
  useEffect(() => {
    if (menu === 'master-akun') return
    const ctrl = new AbortController()
    ;(async () => {
      try {
        const base = menu === 'dpa' ? '/api/blud/dpa' : '/api/blud/pergeseran'
        const r = await fetch(`${base}?mode=history&tahun=${tahun}`, { signal: ctrl.signal })
        if (!r.ok) return
        const j = await r.json() as {
          ok: boolean
          data?: Array<{ versi_tanggal: string; jumlah_baris: number; dpa_versi_tanggal?: string }>
          // Cuma dikirim endpoint Pergeseran — DPA tidak punya penutupan.
          tutup?: TutupPergeseran[]
        }
        if (!j.ok || !j.data) return
        const tutup = j.tutup ?? []
        setHistoryList(j.data.map(d => ({
          versi: d.versi_tanggal,
          jumlah_baris: d.jumlah_baris,
          catatan: catatanVersi(tutup, d.versi_tanggal),
          dpa_versi_tanggal: d.dpa_versi_tanggal,
        })))
      } catch { /* abort */ }
    })()
    return () => ctrl.abort()
  }, [menu, tahun])

  useEffect(() => {
    if (menu === 'master-akun') return
    const ctrl = new AbortController()
    ;(async () => {
      const list = await muatPenanda(tahun, ctrl.signal)
      if (ctrl.signal.aborted) return
      setPenanda(list)
      // Tahun tanpa Perubahan tidak menawarkan view Lengkap; pilihan yang tertinggal
      // di sana membuat <select> menampilkan opsi lain dari yang sedang berlaku.
      if (!list.length) setView(v => (v === 'dpaPerubahan' ? 'dpa' : v))
    })()
    return () => ctrl.abort()
  }, [menu, tahun])

  const opsiView = VIEW_OPTIONS[menu].filter(v => v.value !== 'dpaPerubahan' || penanda.length > 0)
  const labelVersi = (v: VersiOption) => [
    v.catatan,
    catatanBabak(penanda, menu === 'pergeseran' ? v.dpa_versi_tanggal ?? '' : v.versi),
  ].filter(Boolean).join(' · ')

  // Saringan "yang bergeser" hanya masuk akal di Rekap Pergeseran. Rekap PJ
  // sengaja TIDAK ikut: panel auditnya mencocokkan total rekap terhadap pagu DPA
  // penuh, dan pencocokan itu mustahil pada daftar yang sebagian — panelnya akan
  // melaporkan "SELISIH KURANG" sebesar pos yang tidak dicetak, setiap kali.
  const bisaSaringBergeser = menu === 'pergeseran' && view === 'rekapPergeseran'

  // ── Action: Cetak (fetch raw data + render tabel client-side) ──
  const onCetak = useCallback(async () => {
    setLoading(true)
    setRenderedHtml('')
    setRenderedData(null)
    setRenderedMeta(null)
    setRawRows(null)
    setRawVersi(null)
    setRawMutasi(null)
    setRawBabakKe(null)
    setRawSimpanan(null)
    try {
      // Pilih endpoint per menu — reuse existing API
      let path = ''
      if (menu === 'dpa' || menu === 'pergeseran') {
        const base = menu === 'dpa' ? '/api/blud/dpa' : '/api/blud/pergeseran'
        const qs = new URLSearchParams({ tahun: String(tahun) })
        const tgl = tanggal || historyVersi
        if (tgl) qs.set('tanggal', tgl)
        path = `${base}?${qs.toString()}`
      } else { // master-akun
        path = '/api/blud/master-akun'
      }

      const [r, penandaSegar, masterPj] = await Promise.all([
        fetch(path),
        menu === 'master-akun' ? Promise.resolve([]) : muatPenanda(tahun),
        view === 'penanggungJawab' ? muatMasterPj() : Promise.resolve(null),
      ])
      if (!r.ok) { toast.error('Data tidak bisa dimuat — periksa sambungan, lalu coba lagi.'); return }
      const j = await r.json() as {
        ok: boolean; data?: unknown; versi_tanggal?: string | null; error?: string
        mutasi?: MutasiInput[]
        version?: number
      }
      if (!j.ok) { toast.error(j.error ?? 'Data tidak bisa dimuat. Coba lagi sebentar lagi.'); return }

      // DPA: babak versi yang dicetak. Pergeseran: babak ACUAN-nya — tanggal simpannya
      // tidak menentukan apa pun (§9).
      const versiDicetak = j.versi_tanggal ?? historyVersi ?? ''
      const acuan = menu === 'pergeseran' && Array.isArray(j.data)
        ? (j.data[0] as PergeseranBaris | undefined)?.dpa_versi_tanggal ?? '' : ''
      const babakKe = menu === 'dpa' ? keBabak(penandaSegar, versiDicetak)
        : menu === 'pergeseran' && acuan ? keBabak(penandaSegar, acuan)
        : null

      // Render HTML via cetak-data helper (client-side aggregation)
      const { renderCetakHtml, kalimatCakupan } = await import('@/lib/blud/cetak-data')
      const saring = bisaSaringBergeser && hanyaBergeser
      const mutasi = menu === 'pergeseran' ? j.mutasi ?? null : null
      const konteksPj = view === 'penanggungJawab' && menu !== 'master-akun' && versiDicetak
        ? await muatKonteksPj(menu, tahun, versiDicetak, historyList, j.data)
        : null
      const result = renderCetakHtml({
        menu, view, rows: j.data,
        versi: j.versi_tanggal ?? historyVersi ?? null, tanggal,
        hanyaBergeser: saring,
        mutasi,
        perubahanKe: menu === 'dpa' ? babakKe : null,
        acuanPerubahanKe: menu === 'pergeseran' ? babakKe : null,
        tahun, masterPj, konteksPj,
      })
      setRenderedHtml(result.html)
      setRenderedData(result.rows)
      setRenderedMeta({ title: result.meta.title, columns: result.meta.columns })
      // Kalimatnya milik `cetak-data` — di sanalah cakupannya dihitung, termasuk
      // berapa catatan perpindahan yang barisnya tidak ikut tercetak.
      setCatatanCakupan(result.meta.cakupan ? kalimatCakupan(result.meta.cakupan) : '')
      setRawRows(j.data ?? null)
      setRawVersi(j.versi_tanggal ?? historyVersi ?? tanggal ?? null)
      setRawMutasi(mutasi)
      setRawBabakKe(babakKe)
      setRawSimpanan(menu === 'dpa' && typeof j.version === 'number' ? j.version : null)
      setRawKonteksPj(konteksPj)
    } catch (e) {
      toast.error('Dokumen gagal disusun: ' + (e instanceof Error ? e.message : String(e)))
    } finally {
      setLoading(false)
    }
  }, [menu, view, tanggal, historyVersi, historyList, tahun, bisaSaringBergeser, hanyaBergeser])

  // Audit BLUD v1.2 (B-NEW-2): log export event ke audit trail (fire-and-forget).
  const logExport = useCallback(async (type: 'pdf' | 'xlsx') => {
    try {
      await fetch('/api/blud/export-log', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type, menu, view, versi: tanggal || historyVersi || null,
          rows: Array.isArray(renderedData) ? renderedData.length : undefined,
        }),
      })
    } catch { /* silent — jangan blok user export karena audit log fail */ }
  }, [menu, view, tanggal, historyVersi, renderedData])

  // ── Action: PDF ──
  // Direktur dari Pengaturan, dimuat di atas. Kosong/gagal → blok Direktur bergaris (diisi
  // tangan) seperti blok Dewan Pengawas — bukan alasan membatalkan unduhan.
  const direktur = direkturUntukBerkas(infoTtd)
  const ttdBelumSiap = useCallback(() => {
    if (!viewBertandaTangan(view, hanyaBergeser) || infoTtd) return false
    toast.warning('Penanda tangan masih dimuat — tunggu sebentar, lalu unduh lagi.')
    return true
  }, [view, hanyaBergeser, infoTtd])

  // DPA, Pergeseran (penuh), dan Rekap PJ turun sebagai DOKUMEN dari baris mentah (pohon,
  // tanda tangan); sisanya lewat eksporter generik (CONCEPT-blud-format-unduhan §7).
  const onPdf = useCallback(async () => {
    if (!renderedData) { toast.warning('Tekan Cetak dulu supaya datanya muncul.'); return }
    if (ttdBelumSiap()) return
    const ada = Array.isArray(rawRows) && rawRows.length > 0
    try {
      if (ada && (view === 'dpa' || view === 'penanggungJawab' || (view === 'rekapPergeseran' && !hanyaBergeser))) {
        const pdf = await import('@/lib/blud/export/pdf-dokumen')
        if (view === 'penanggungJawab') {
          await pdf.exportRekapPjPdf({
            tahun, versi: rawVersi, direktur, sumber: menu === 'pergeseran' ? 'pergeseran' : 'dpa',
            rows: rawRows as DpaBaris[] | PergeseranBaris[], konteks: rawKonteksPj,
          })
        } else if (view === 'dpa') {
          await pdf.exportDpaPdf({ tahun, versi: rawVersi, rows: rawRows as DpaBaris[], direktur, perubahanKe: rawBabakKe })
        } else {
          await pdf.exportPergeseranPdf({
            tahun, versi: rawVersi, rows: rawRows as PergeseranBaris[], direktur, mutasi: rawMutasi, acuanPerubahanKe: rawBabakKe,
          })
        }
        void logExport('pdf')
        return
      }
      const { exportToPdf } = await import('@/lib/blud/export/pdf')
      await exportToPdf({
        menu, view, tanggal, versi: historyVersi, rows: renderedData, catatan: catatanCakupan,
        columns: renderedMeta?.columns, title: renderedMeta?.title, tahun,
      })
      void logExport('pdf')
    } catch (e) {
      toast.error('Berkas PDF gagal dibuat: ' + (e instanceof Error ? e.message : String(e)))
    }
  }, [renderedData, renderedMeta, rawRows, rawVersi, rawMutasi, rawBabakKe, rawKonteksPj, tahun, menu, view, tanggal, historyVersi, hanyaBergeser, catatanCakupan, logExport, direktur, ttdBelumSiap])


  // ── Action: Excel ──
  // DPA & Pergeseran turun sebagai DOKUMEN (berumus, ada kolom Level + Jangkar), Rekap PJ
  // lewat penyusunnya sendiri; Master Akun & daftar tersaring lewat eksporter generik.
  const onExcel = useCallback(async () => {
    if (!renderedData) { toast.warning('Tekan Cetak dulu supaya datanya muncul.'); return }
    if (ttdBelumSiap()) return
    const dokumenDpa = menu === 'dpa' && view === 'dpa'
    const dokumenPerubahan = menu === 'dpa' && view === 'dpaPerubahan'
    // Saringan aktif → JANGAN lewat eksporter dokumen. Berkas itu membangun
    // rumus `SUM(anak)` dari posisi baris; begitu sebagian anak tidak ikut,
    // Excel menjumlah yang tersisa saja dan baris induk memuat angka BERBEDA
    // dari yang tercetak di layar — diam-diam, dan justru di berkas yang
    // beredar ke orang lain. Yang tersaring turun sebagai rekap nilai statis.
    const dokumenPergeseran = menu === 'pergeseran' && view === 'rekapPergeseran' && !hanyaBergeser
    try {
      if ((dokumenDpa || dokumenPerubahan || dokumenPergeseran) && Array.isArray(rawRows) && rawRows.length) {
        const { exportDpaDokumen, exportDpaPerubahanDokumen, exportPergeseranDokumen } =
          await import('@/lib/blud/export/dpa-dokumen')
        if (dokumenDpa) {
          // Ringkas: tata letak DPA murni, kop "DPA PERUBAHAN KE-n" kalau versinya Perubahan.
          await exportDpaDokumen({
            tahun, versi: rawVersi, rows: rawRows as DpaBaris[], direktur, perubahanKe: rawBabakKe, simpananKe: rawSimpanan,
          })
        } else if (dokumenPerubahan) {
          await exportDpaPerubahanDokumen({ tahun, versi: rawVersi, rows: rawRows as DpaBaris[], direktur, perubahanKe: rawBabakKe })
        } else {
          await exportPergeseranDokumen({
            tahun, versi: rawVersi, rows: rawRows as PergeseranBaris[], direktur,
            mutasi: rawMutasi, acuanPerubahanKe: rawBabakKe,
          })
        }
        void logExport('xlsx')
        return
      }
      // Rekap PJ: kelompok + subtotal + porsi + tanda PJ dobel (CONCEPT-blud-format-unduhan §6.2).
      if (view === 'penanggungJawab' && Array.isArray(rawRows) && rawRows.length) {
        const { exportRekapPjDokumen } = await import('@/lib/blud/export/rekap-pj-dokumen')
        await exportRekapPjDokumen({
          tahun, versi: rawVersi, direktur,
          sumber: menu === 'pergeseran' ? 'pergeseran' : 'dpa', rows: rawRows as DpaBaris[] | PergeseranBaris[],
          konteks: rawKonteksPj,
        })
        void logExport('xlsx')
        return
      }
      const { exportToExcel } = await import('@/lib/blud/export/excel')
      await exportToExcel({
        menu, view, tanggal, versi: historyVersi, rows: renderedData, catatan: catatanCakupan,
        columns: renderedMeta?.columns, title: renderedMeta?.title, tahun,
      })
      void logExport('xlsx')
    } catch (e) {
      toast.error('Berkas Excel gagal dibuat: ' + (e instanceof Error ? e.message : String(e)))
    }
  }, [renderedData, renderedMeta, rawRows, rawVersi, rawMutasi, rawBabakKe, rawSimpanan, rawKonteksPj, tahun, menu, view, tanggal, historyVersi, hanyaBergeser, catatanCakupan, logExport, direktur, ttdBelumSiap])

  const adaBaris = Array.isArray(renderedData) && renderedData.length > 0

  // ── Toolbar ──
  return (
    <div className="cetak-wrap" style={{ maxWidth: 1400, margin: '0 auto', padding: '4px 0' }}>
      <style>{`
        .cetak-card {
          background: rgba(4,44,83,.6); border: 1px solid rgba(255,255,255,.08);
          border-radius: 14px; padding: 18px 22px; margin-bottom: 16px;
        }
        [data-theme="light"] .cetak-card {
          background: #FAFAFA; border: 1px solid rgba(0,0,0,.06);
          box-shadow: 0 1px 3px rgba(0,0,0,.04);
        }
        .cetak-title { display: flex; align-items: center; gap: 10px; font-size: 16px; font-weight: 800; color: #E6F1FB; margin-bottom: 4px; }
        [data-theme="light"] .cetak-title { color: #0F0F12; }
        .cetak-divider { height: 1px; background: rgba(255,255,255,.06); margin: 14px 0; }
        [data-theme="light"] .cetak-divider { background: rgba(0,0,0,.06); }

        .cetak-row { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)) auto; gap: 12px; align-items: end; }
        .cetak-field-label { font-size: 10.5px; font-weight: 800; letter-spacing: .8px; text-transform: uppercase; color: #85B7EB; margin-bottom: 5px; }
        [data-theme="light"] .cetak-field-label { color: #6B7280; }
        .cetak-select {
          padding: 9px 12px; border-radius: 9px;
          background: rgba(2,15,28,.6); border: 1.5px solid #185FA5; color: #E6F1FB;
          font-size: 13px; font-weight: 600; cursor: pointer; outline: none;
          width: 100%; font-family: inherit;
        }
        .cetak-select:focus { border-color: #EF9F27; }
        [data-theme="light"] .cetak-select { background: #FFFFFF; border-color: rgba(139,92,246,.25); color: #0F0F12; }
        [data-theme="light"] .cetak-select:focus { border-color: #8B5CF6; box-shadow: 0 0 0 3px rgba(139,92,246,.15); }
        .cetak-select:disabled { opacity: .55; cursor: not-allowed; }
        /* Sakelar "Hanya yang bergeser". Warnanya WAJIB dinyatakan per tema:
           tanpa itu teksnya mewarisi warna redup dan lenyap di kanvas gelap. */
        .cetak-check {
          display: flex; align-items: center; gap: 7px; cursor: pointer;
          font-size: 12.5px; font-weight: 600; color: #E6F1FB; padding: 8px 0;
        }
        .cetak-check input { accent-color: #EF9F27; width: 15px; height: 15px; cursor: pointer; }
        [data-theme="light"] .cetak-check { color: #0F0F12; }
        [data-theme="light"] .cetak-check input { accent-color: #8B5CF6; }
        /* input date tidak kena baseline select global — calendar icon ikut tema */
        input.cetak-select[type="date"] { color-scheme: dark; }
        [data-theme="light"] input.cetak-select[type="date"] { color-scheme: light; }

        .cetak-btns { display: flex; gap: 8px; flex-wrap: wrap; }
        /* Siapa yang menandatangani unduhan — baris sendiri di bawah tombol (CONCEPT-blud-pejabat-penanda-tangan §3.2). */
        .cetak-ttd-info { grid-column: 1 / -1; font-size: 11.5px; color: #85B7EB; line-height: 1.5; }
        .cetak-ttd-info.tp-ingat { font-size: 12px; }
        [data-theme="light"] .cetak-ttd-info:not(.tp-ingat) { color: #5B7392; }

        /* Rendered table area — base color biar h4 title + audit panel strong (color:inherit) kebaca di dark */
        .cetak-render { margin-top: 6px; overflow-x: auto; color: #E6F1FB; }
        [data-theme="light"] .cetak-render { color: #0F0F12; }
        .cetak-render table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
        .cetak-render th { background: linear-gradient(135deg,rgba(24,85,187,.25),rgba(59,130,246,.15)); color: #E6F1FB; padding: 9px 10px; text-align: left; font-weight: 700; border: 1px solid rgba(255,255,255,.08); }
        .cetak-render td { padding: 7px 10px; color: #E6F1FB; border: 1px solid rgba(255,255,255,.05); }
        .cetak-render tr:hover td { background: rgba(255,255,255,.03); }
        [data-theme="light"] .cetak-render th { background: linear-gradient(135deg,rgba(139,92,246,.18),rgba(236,72,153,.12)); color: #5B21B6; border-color: rgba(139,92,246,.22); }
        [data-theme="light"] .cetak-render td { color: #374151; border-color: rgba(139,92,246,.08); }
        [data-theme="light"] .cetak-render tr:hover td { background: rgba(139,92,246,.04); }

        /* Panel Audit Rekap PJ (CONCEPT-blud-audit-pj-pintar §2.6) — warna per tema lewat
           kelas, bukan hex pastel sebaris yang tak terbaca di tema terang. */
        /* Panel hidup di dalam .cetak-render yang bisa digeser mendatar selebar tabel rekap.
           Tanpa batas lebar + sticky, angka di kanan butir jatuh di luar layar (dilaporkan). */
        .apj { margin-top: 18px; border: 1.5px solid #EF9F27; border-radius: 10px; overflow: hidden;
               position: sticky; left: 0; max-width: calc(100vw - 48px); box-sizing: border-box; }
        .apj.apj-ok { border-color: #1D9E75; }
        .apj.apj-lebih { border-color: #E24B4A; }
        .apj-kepala { display: flex; flex-wrap: wrap; gap: 4px 14px; align-items: baseline; padding: 12px 16px; font-size: 13px; background: rgba(239,159,39,.14); border-bottom: 1px solid rgba(239,159,39,.35); }
        .apj.apj-ok .apj-kepala { background: rgba(29,158,117,.14); border-bottom-color: rgba(29,158,117,.35); }
        .apj.apj-lebih .apj-kepala { background: rgba(226,75,74,.14); border-bottom-color: rgba(226,75,74,.35); }
        .apj-kepala span { font-weight: 700; }
        /* Garis antarsel dari border sel, bukan celah kisi berlatar: sel kosong di ujung
           baris (jumlah kartu ganjil) dulu tampil sebagai kotak abu. */
        .apj-kartu { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); }
        .apj-sel { padding: 10px 14px; background: rgba(2,15,28,.55); border-right: 1px solid rgba(127,127,127,.25); border-bottom: 1px solid rgba(127,127,127,.25); }
        [data-theme="light"] .apj-sel { background: #FFFFFF; }
        .apj-sel-label { font-size: 10px; font-weight: 700; letter-spacing: .6px; text-transform: uppercase; opacity: .8; }
        .apj-sel-nilai { font-size: 14px; font-weight: 800; margin-top: 3px; font-family: 'JetBrains Mono', Consolas, monospace; }
        .apj-netral-teks { color: #E6F1FB; } .apj-baik-teks { color: #6EE7B7; } .apj-awas-teks { color: #FAC775; } .apj-buruk-teks { color: #FCA5A5; }
        [data-theme="light"] .apj-netral-teks { color: #0F0F12; }
        [data-theme="light"] .apj-baik-teks { color: #0F5C44; }
        [data-theme="light"] .apj-awas-teks { color: #854F0B; }
        [data-theme="light"] .apj-buruk-teks { color: #B91C1C; }
        .apj-neraca { padding: 10px 16px; font-size: 12px; font-weight: 600; border-top: 1px solid rgba(127,127,127,.25); font-family: 'JetBrains Mono', Consolas, monospace; }
        .apj-blok { padding: 8px 16px 10px; border-top: 1px solid rgba(127,127,127,.25); }
        .apj-blok > summary { cursor: pointer; font-weight: 800; font-size: 12.5px; padding: 4px 0; }
        .apj-butir { margin: 6px 0; padding: 8px 12px; border-left: 3px solid #EF9F27; border-radius: 6px; background: rgba(239,159,39,.10); font-size: 12px; }
        .apj-butir.apj-lebih { border-left-color: #E24B4A; background: rgba(226,75,74,.10); }
        .apj-butir-atas { display: flex; justify-content: space-between; gap: 4px 12px; flex-wrap: wrap; }
        .apj-butir-atas strong { min-width: 0; overflow-wrap: anywhere; }
        .apj-nilai { font-family: 'JetBrains Mono', Consolas, monospace; font-weight: 800; white-space: nowrap; }
        .apj-ket { margin-top: 3px; opacity: .92; line-height: 1.5; }
        .apj-saran { font-weight: 700; color: #FAC775; }
        [data-theme="light"] .apj-saran { color: #854F0B; }
        .apj-buka { font-weight: 700; color: #FAC775; text-decoration: underline; }
        .apj-hilang { font-weight: 700; color: #FCA5A5; }
        [data-theme="light"] .apj-hilang { color: #B91C1C; }
        .apj-dpa { font-weight: 600; color: #85B7EB; }
        [data-theme="light"] .apj-dpa { color: #5B21B6; }
        .apj-banding { padding: 8px 16px 10px; font-size: 12px; font-weight: 600; border-top: 1px solid rgba(127,127,127,.25); }
        [data-theme="light"] .apj-buka { color: #5B21B6; }
        .apj-lengkap { padding: 12px 16px; font-weight: 600; font-size: 12.5px; color: #6EE7B7; border-top: 1px solid rgba(127,127,127,.25); }
        [data-theme="light"] .apj-lengkap { color: #0F5C44; }

        .cetak-empty {
          text-align: center; color: #85B7EB; font-size: 13px; padding: 60px 20px;
          background: rgba(2,15,28,.3); border: 1px dashed rgba(255,255,255,.1); border-radius: 12px;
          font-style: italic; opacity: .85;
        }
        [data-theme="light"] .cetak-empty { color: #6B7280; background: rgba(0,0,0,.02); border-color: rgba(0,0,0,.08); }
      `}</style>

      {/* ── Toolbar ── */}
      <div className="cetak-card">
        <div className="cetak-title">
          <Printer size={20} strokeWidth={2.4} color="#0891b2" /> Cetak Laporan BLUD
        </div>
        <div style={{ fontSize: 12, color: '#85B7EB', fontWeight: 500 }}>Pilih menu &amp; view, lalu klik Cetak untuk render tabel</div>

        <div className="cetak-divider" />

        <div className="cetak-row">
          <div>
            <div className="cetak-field-label">Menu</div>
            <select className="cetak-select" value={menu} onChange={e => handleMenuChange(e.target.value as Menu)}>
              {(Object.keys(MENU_LABELS) as Menu[]).map(m => (
                <option key={m} value={m}>{MENU_LABELS[m]}</option>
              ))}
            </select>
          </div>
          <div>
            <div className="cetak-field-label">View</div>
            <select className="cetak-select" value={view} onChange={e => setView(e.target.value as View)}>
              {opsiView.map(v => <option key={v.value} value={v.value}>{v.label}</option>)}
            </select>
          </div>
          {menu !== 'master-akun' && (
            <div>
              <div className="cetak-field-label">
                <Calendar size={11} style={{ display: 'inline', verticalAlign: '-1px' }} /> Tahun
              </div>
              <select className="cetak-select" value={tahun}
                onChange={e => { setTahun(Number(e.target.value)); setHistoryVersi(''); setTanggal('') }}>
                {(tahunList.includes(tahun) ? tahunList : [tahun, ...tahunList]).map(t => (
                  <option key={t} value={t}>Tahun {t}</option>
                ))}
              </select>
            </div>
          )}
          {menu !== 'master-akun' && (
            <div>
              <div className="cetak-field-label">
                <History size={11} style={{ display: 'inline', verticalAlign: '-1px' }} />{' '}
                History {menu === 'dpa' ? 'DPA' : 'Pergeseran'}
              </div>
              <select className="cetak-select" value={historyVersi} onChange={e => setHistoryVersi(e.target.value)}>
                <option value="">— Terbaru —</option>
                {historyList.map(v => {
                  const label = labelVersi(v)
                  return (
                    <option key={v.versi} value={v.versi}>
                      {v.versi} ({v.jumlah_baris} baris){label ? ` · ${label}` : ''}
                    </option>
                  )
                })}
              </select>
            </div>
          )}
          {bisaSaringBergeser && (
            <div>
              <div className="cetak-field-label">Cakupan</div>
              <label className="cetak-check">
                <input
                  type="checkbox"
                  checked={hanyaBergeser}
                  onChange={e => setHanyaBergeser(e.target.checked)}
                />
                Hanya yang bergeser
              </label>
            </div>
          )}
          {menu !== 'master-akun' && (
            <div>
              <div className="cetak-field-label">
                <Calendar size={11} style={{ display: 'inline', verticalAlign: '-1px' }} /> Tanggal
              </div>
              <input type="date" className="cetak-select" value={tanggal} onChange={e => setTanggal(e.target.value)} />
            </div>
          )}
          <div className="cetak-btns">
            <PrimaButton variant="primary" iconLeft={<Printer size={14} />}
              onClick={onCetak} disabled={loading}>
              {loading ? 'Memuat...' : 'Cetak'}
            </PrimaButton>
            {/* Tabel tanpa baris (versi murni di view Lengkap, saringan yang kosong) tidak punya
                apa pun untuk diunduh — tombol yang ujungnya "Data kosong" dimatikan sejak awal. */}
            <DownloadButton variant="pdf" label="PDF" onClick={onPdf} disabled={!adaBaris} />
            <DownloadButton variant="excel" label="Excel" onClick={onExcel} disabled={!adaBaris} />
            {/* Drive menyimpan versi TERAKHIR tiap jenis (konsep §3) — tanggal yang dipilih di sini tidak berpengaruh. */}
            <BukaDiDrive kunci={kunciDriveCetak(menu, view, tahun)} label="Drive (versi terakhir)" />
          </div>
          {viewBertandaTangan(view, hanyaBergeser) && (() => {
            const k = kalimatTtdCetak(infoTtd, tahun)
            return <div className={`cetak-ttd-info${k.peringatan ? ' tp-ingat' : ''}`} role="status">{k.teks}</div>
          })()}
        </div>
      </div>

      {/* ── Render area ── */}
      <div className="cetak-card">
        {renderedHtml
          ? <div className="cetak-render" dangerouslySetInnerHTML={{ __html: renderedHtml }} />
          : <div className="cetak-empty">Belum ada data. Pilih menu &amp; view, lalu klik <strong>Cetak</strong>.</div>
        }
      </div>
    </div>
  )
}
