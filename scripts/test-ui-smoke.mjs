// Uji asap UI di Chrome sungguhan (CDP, tanpa dependensi tambahan).
// Prasyarat: server dev/prod hidup + akun berakses LKJIP, Renaksi, IKI, PK.
// UI_SMOKE_USERNAME=... UI_SMOKE_PASSWORD=... node scripts/test-ui-smoke.mjs
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const BASE = process.env.UI_SMOKE_BASE ?? 'http://127.0.0.1:3000'
const USERNAME = process.env.UI_SMOKE_USERNAME
const PASSWORD = process.env.UI_SMOKE_PASSWORD
if (!USERNAME || !PASSWORD) {
  console.error('Set UI_SMOKE_USERNAME dan UI_SMOKE_PASSWORD dulu.')
  process.exit(1)
}

const CHROME = process.env.UI_SMOKE_CHROME ?? [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
].find(p => existsSync(p))
if (!CHROME) { console.error('Chrome tidak ditemukan. Set UI_SMOKE_CHROME.'); process.exit(1) }

let lulus = 0
const gagal = []
const cek = (nama, syarat, rincian = '') => {
  if (syarat) { lulus++; console.log(`  ok   ${nama}`) }
  else { gagal.push(nama); console.log(`  GAGAL ${nama}${rincian ? ' — ' + rincian : ''}`) }
}

const profil = mkdtempSync(join(tmpdir(), 'prima-ui-smoke-'))
const folderUnduh = join(profil, 'unduhan')
mkdirSync(folderUnduh)
const chrome = spawn(CHROME, [
  '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
  '--remote-debugging-port=0', `--user-data-dir=${profil}`, 'about:blank',
], { stdio: 'ignore' })

const tidur = (ms) => new Promise(r => setTimeout(r, ms))
async function tunggu(fn, batas = 20000) {
  const akhir = Date.now() + batas
  while (Date.now() < akhir) { const v = await Promise.resolve().then(fn).catch(() => null); if (v) return v; await tidur(150) }
  return null
}

let ws
try {
  const portFile = join(profil, 'DevToolsActivePort')
  const port = await tunggu(() => existsSync(portFile) && readFileSync(portFile, 'utf8').split(/\r?\n/)[0])
  if (!port) throw new Error('Chrome DevTools tidak siap')

  // Login lewat API memakai akun uji; cookie dipasang ke peramban.
  const login = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: USERNAME, password: PASSWORD }),
  })
  const loginJson = await login.json().catch(() => ({}))
  if (!login.ok || !loginJson.ok) throw new Error(`Login gagal: ${loginJson.message ?? login.status}`)
  const cookie = (login.headers.getSetCookie?.() ?? []).find(c => c.startsWith('prima_session='))
  if (!cookie) throw new Error('Cookie sesi tidak diterima')
  const cookiePair = cookie.split(';')[0]

  const target = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json()
  ws = new WebSocket(target.webSocketDebuggerUrl)
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej })
  let seq = 0
  const pending = new Map()
  const respons = []
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data)
    if (msg.id && pending.has(msg.id)) {
      const { res, rej } = pending.get(msg.id); pending.delete(msg.id)
      if (msg.error) rej(new Error(msg.error.message)); else res(msg.result)
    } else if (msg.method === 'Network.responseReceived') {
      respons.push({ url: msg.params.response.url, status: msg.params.response.status })
    }
  }
  const send = (method, params = {}) => new Promise((res, rej) => {
    const id = ++seq; pending.set(id, { res, rej }); ws.send(JSON.stringify({ id, method, params }))
  })
  const evalJs = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.text ?? 'evaluate gagal')
    return r.result?.value
  }
  await send('Page.enable')
  await send('Runtime.enable')
  await send('Network.enable')
  await send('Network.setCookie', { name: 'prima_session', value: cookiePair.slice('prima_session='.length), url: BASE })
  await send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: folderUnduh })
  const buka = async (path) => {
    await send('Page.navigate', { url: BASE + path })
    await tunggu(async () => (await evalJs('document.readyState')) === 'complete' && (await evalJs('location.pathname')) === path.split('?')[0], 25000)
    await tidur(800)
  }

  console.log('\n── Data Modul Basi ──')
  await buka('/lkjip/basi?tahun=2040')
  const judul = await evalJs('document.querySelector("h1")?.textContent ?? ""')
  const tahunInput = await evalJs('document.querySelector("input[type=number]")?.value ?? ""')
  cek('Halaman Data Modul Basi terbuka', judul === 'Data Modul Basi', judul)
  cek('Tahun dari ?tahun=2040 dipakai', tahunInput === '2040', tahunInput)
  await evalJs('document.querySelector(\'button[data-tooltip="Kembali ke E-LKJIP"]\')?.click()')
  const balikBasi = await tunggu(async () => (await evalJs('location.pathname')) === '/lkjip', 10000)
  cek('Tombol kembali Data Modul Basi menuju /lkjip', !!balikBasi, await evalJs('location.pathname'))

  console.log('\n── Keselarasan Renaksi ──')
  await buka('/rencana-aksi/keselarasan?tahun=2026')
  await tunggu(async () => await evalJs('!![...document.querySelectorAll("button")].find(b => b.textContent.includes("Unduh Excel") && !b.disabled)'), 20000)
  const adaTombol = await evalJs('!![...document.querySelectorAll("button")].find(b => b.textContent.includes("Unduh Excel") && !b.disabled)')
  cek('Tombol Unduh Excel aktif', !!adaTombol)
  await evalJs('[...document.querySelectorAll("button")].find(b => b.textContent.includes("Unduh Excel"))?.click()')
  const berkas = await tunggu(() => {
    const f = readdirSync(folderUnduh).find(n => n.endsWith('.xlsx'))
    return f && statSync(join(folderUnduh, f)).size > 1000 ? f : null
  }, 20000)
  cek('Unduh Excel menghasilkan berkas keselarasan-2026.xlsx', berkas === 'keselarasan-2026.xlsx', String(berkas))
  cek('Halaman tetap di Keselarasan sesudah unduh', (await evalJs('location.pathname')) === '/rencana-aksi/keselarasan')
  await evalJs('document.querySelector(\'button[data-tooltip="Kembali ke Rencana Aksi"]\')?.click()')
  const balikKes = await tunggu(async () => (await evalJs('location.pathname')) === '/rencana-aksi', 10000)
  cek('Tombol kembali Keselarasan menuju /rencana-aksi', !!balikKes, await evalJs('location.pathname'))
} catch (e) {
  gagal.push(`lemparan: ${e.message}`)
  console.log(' GAGAL', e.message)
} finally {
  try { ws?.close() } catch { /* abaikan */ }
  chrome.kill()
  await tidur(500)
  try { rmSync(profil, { recursive: true, force: true }) } catch { /* abaikan */ }
}

console.log(`\n${lulus} lulus, ${gagal.length} gagal${gagal.length ? ': ' + gagal.join(', ') : ''}`)
process.exit(gagal.length ? 1 : 0)
