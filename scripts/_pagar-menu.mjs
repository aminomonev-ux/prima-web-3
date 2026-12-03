// scripts/_pagar-menu.mjs — pemindai route GENERIK izin per menu (Pusat Kendali §13.1 no. 2). STATIS, nol DB.
//
// Tiap handler POST/PUT/PATCH/DELETE di folder API modul ber-izin menu WAJIB memanggil salah satu penanda pagar
// menunya, atau terdaftar sebagai pengecualian BERALASAN. Dipakai uji tahap 4 (dan tahap 5 per modul): modul baru
// cukup menambah satu entri `PAGAR_MENU`, bukan menulis pemindai sendiri (pola `test-bba-peran` C3 yang digeneralkan).
import fs from 'node:fs'
import path from 'node:path'
import { potongHandler, RE_EKSPOR_LAIN } from './_potong-handler.mjs'

const TULIS = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])
const buangKomentar = (t) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^[ \t]*\/\/.*$/gm, '')

/**
 * Per modul (`kunci` registry): penanda pagar + pengecualian `'<route relatif> <METODE>'` → alasan.
 * Route relatif terhadap `dirApi`, tanpa `/route.ts` (akar = '.').
 */
export const PAGAR_MENU = {
  rencana_aksi: { dir: 'app/api/rencana-aksi', penanda: ['tolakKecualiEdit('], kecuali: {} },
  usulan_aset: {
    dir: 'app/api/usulan', penanda: ['tolakKecualiEdit('],
    kecuali: { 'export POST': 'unduhan Excel (baca saja) — POST karena daftar id di badan; tetap dicakup pagar peran & sub-bidang di route' },
  },
  new_econtrolling: { dir: 'app/api/kinerja', penanda: ['tolakKecualiEdit('], kecuali: {} },
  lkjip: { dir: 'app/api/lkjip', penanda: ['tolakKecualiEdit('], kecuali: {} },
  iki: {
    dir: 'app/api/iki', penanda: ['tolakKecualiEdit('],
    kecuali: { 'export-log POST': 'hanya mencatat audit unduhan (berkasnya disusun di peramban) — menu Unduh baca saja; tolakKecualiLihat dipasang' },
  },
  buku_besar_aset: {
    dir: 'app/api/buku-besar-aset', penanda: ['tolakKecualiEdit('],
    kecuali: { 'import-usulan POST': "pagar lewat guardImport() di berkas yang sama = tolakKecualiEdit(…, 'rencana') (test-bba-peran C4)" },
  },
}

function cariRoute(dir) {
  const out = []
  if (!fs.existsSync(dir)) return out
  ;(function jelajah(d) {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name)
      if (e.isDirectory()) jelajah(p)
      else if (e.name === 'route.ts') out.push(p)
    }
  })(dir)
  return out.sort()
}

/**
 * Hasil: `handler` = semua handler tulis `{ id, badan }`, `salah` = tanpa pagar & tanpa pengecualian,
 * `kecualiBasi` = pengecualian yang handlernya sudah tidak ada (daftar yang membusuk menyembunyikan route baru).
 */
export function periksaPagarMenu(kunci, akar = '.') {
  const m = PAGAR_MENU[kunci]
  if (!m) throw new Error(`Modul ${kunci} belum terdaftar di PAGAR_MENU`)
  const handler = []
  const salah = []
  for (const f of cariRoute(path.join(akar, m.dir))) {
    const isi = buangKomentar(fs.readFileSync(f, 'utf8'))
    const rel = path.relative(path.join(akar, m.dir), path.dirname(f)).replace(/\\/g, '/') || '.'
    if (RE_EKSPOR_LAIN.test(isi)) salah.push(`${rel}: bentuk ekspor handler tak dikenali pemotong`)
    for (const h of potongHandler(isi)) {
      if (!TULIS.has(h.nama)) continue
      const id = `${rel} ${h.nama}`
      handler.push({ id, badan: h.badan })
      const berpagar = m.penanda.some((p) => h.badan.includes(p))
      if (!berpagar && !(id in m.kecuali)) salah.push(`${id}: tanpa pagar menu`)
    }
  }
  const ada = new Set(handler.map((h) => h.id))
  const kecualiBasi = Object.keys(m.kecuali).filter((id) => !ada.has(id))
  return { handler, salah, kecualiBasi }
}
