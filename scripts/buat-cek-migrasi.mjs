// Menyusun docs/panduan/cek-migrasi-server.sql: satu query baca-saja yang menyebut migrasi mana
// yang belum dijalankan di sebuah database. Penanda tiap migrasi = tabel/kolom/indeks/tipe yang
// seharusnya ada sesudahnya, disaring terhadap docs/schema-mysql.sql (penanda yang dibatalkan
// migrasi berikutnya — kolom dibuang, tabel diganti nama — tidak ikut). Migrasi yang cuma
// mengubah data diperiksa lewat CEK_DATA di bawah (sisa baris yang belum dibereskan).
// Jalankan ulang tiap ada migrasi baru: node scripts/buat-cek-migrasi.mjs
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseSchema, parseIndexes, normTipe, tipeDariDefinisi, definisiLogis } from './check-schema.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const DIR = join(ROOT, 'docs/migrations')
const KELUARAN = join(ROOT, 'docs/panduan/cek-migrasi-server.sql')
const schemaSql = readFileSync(join(ROOT, 'docs/schema-mysql.sql'), 'utf8')
const { tables, tipe } = parseSchema(schemaSql)
const idxSchema = parseIndexes(schemaSql)
const adaIdx = (t, i) => idxSchema.has(`${t}.${i}`)
// NULL / NOT NULL tiap kolom menurut skema acuan — migrasi sesudahnya bisa mengubahnya (realisasi Renaksi).
const nullAcuan = new Map()
for (const m of schemaSql.matchAll(/CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?`?(\w+)`?\s*\(([\s\S]*?)\n\)\s*ENGINE/gi)) {
  for (const d of definisiLogis(m[2])) {
    const c = /^`?(\w+)`?\s/.exec(d)
    if (c) nullAcuan.set(`${m[1].toLowerCase()}.${c[1].toLowerCase()}`, /\bNOT NULL\b|PRIMARY KEY/i.test(d) ? 'NO' : 'YES')
  }
}

function bersihkan(sql) {
  let out = ''
  let kutip = null
  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i]
    if (kutip) {
      out += ch
      if (ch === kutip) kutip = null
      continue
    }
    if (ch === "'" || ch === '"' || ch === '`') { kutip = ch; out += ch; continue }
    if (ch === '-' && sql[i + 1] === '-') { while (i < sql.length && sql[i] !== '\n') i++; out += '\n'; continue }
    if (ch === '#') { while (i < sql.length && sql[i] !== '\n') i++; out += '\n'; continue }
    if (ch === '/' && sql[i + 1] === '*') { const j = sql.indexOf('*/', i + 2); i = j < 0 ? sql.length : j + 1; out += ' '; continue }
    out += ch
  }
  return out
}
function pecah(teks, pemisah) {
  const out = []
  let kini = '', dalam = 0, kutip = null
  for (const ch of teks) {
    if (kutip) { kini += ch; if (ch === kutip) kutip = null; continue }
    if (ch === "'" || ch === '"' || ch === '`') { kutip = ch; kini += ch; continue }
    if (ch === '(') dalam++
    if (ch === ')') dalam--
    if (ch === pemisah && dalam === 0) { if (kini.trim()) out.push(kini.trim()); kini = ''; continue }
    kini += ch
  }
  if (kini.trim()) out.push(kini.trim())
  return out
}
const nm = (s) => s.replace(/`/g, '').toLowerCase()
const ID = '`?(\\w+)`?'

function penanda(sql) {
  const p = []
  for (const st0 of pecah(bersihkan(sql), ';')) {
    const st = st0.replace(/\s+/g, ' ')
    let m
    if ((m = new RegExp(`^CREATE TABLE (?:IF NOT EXISTS )?${ID}`, 'i').exec(st))) { p.push({ k: 'T', t: nm(m[1]) }); continue }
    if ((m = new RegExp(`^CREATE (?:UNIQUE )?INDEX ${ID} ON ${ID}`, 'i').exec(st))) { p.push({ k: 'I', t: nm(m[2]), i: nm(m[1]) }); continue }
    if ((m = /^RENAME TABLE (.+)$/i.exec(st))) {
      for (const pr of m[1].split(',')) { const r = new RegExp(`${ID} TO ${ID}`, 'i').exec(pr.trim()); if (r) { p.push({ k: '!T', t: nm(r[1]) }, { k: 'T', t: nm(r[2]) }) } }
      continue
    }
    if ((m = new RegExp(`^DROP TABLE (?:IF EXISTS )?${ID}`, 'i').exec(st))) { p.push({ k: '!T', t: nm(m[1]) }); continue }
    if ((m = new RegExp(`^DROP INDEX ${ID} ON ${ID}`, 'i').exec(st))) { p.push({ k: '!I', t: nm(m[2]), i: nm(m[1]) }); continue }
    if ((m = new RegExp(`^ALTER TABLE ${ID} (.*)$`, 'i').exec(st))) {
      const t = nm(m[1])
      for (const kl of pecah(m[2], ',')) {
        let r
        if ((r = new RegExp(`^ADD (?:CONSTRAINT ${ID} )?(?:UNIQUE )?(?:INDEX|KEY) ${ID}`, 'i').exec(kl))) p.push({ k: 'I', t, i: nm(r[2]) })
        else if ((r = new RegExp(`^ADD CONSTRAINT ${ID} UNIQUE`, 'i').exec(kl))) p.push({ k: 'I', t, i: nm(r[1]) })
        else if ((r = new RegExp(`^ADD UNIQUE ${ID} ?\\(`, 'i').exec(kl))) p.push({ k: 'I', t, i: nm(r[1]) })
        else if (/^ADD (PRIMARY|CONSTRAINT|FOREIGN|FULLTEXT|SPATIAL|CHECK)/i.test(kl)) { /* lewati */ }
        else if ((r = new RegExp(`^ADD (?:COLUMN )?${ID} (.*)$`, 'i').exec(kl))) p.push({ k: 'C', t, c: nm(r[1]) })
        else if ((r = new RegExp(`^DROP (?:COLUMN )?${ID}$`, 'i').exec(kl)) && !/^DROP (PRIMARY|INDEX|KEY|FOREIGN|CONSTRAINT|CHECK)/i.test(kl)) p.push({ k: '!C', t, c: nm(r[1]) })
        else if ((r = new RegExp(`^DROP (?:INDEX|KEY) ${ID}`, 'i').exec(kl))) p.push({ k: '!I', t, i: nm(r[1]) })
        else if ((r = new RegExp(`^MODIFY (?:COLUMN )?(${ID} .*)$`, 'i').exec(kl))) p.push(tipeP(t, r[2], r[1]))
        else if ((r = new RegExp(`^CHANGE (?:COLUMN )?${ID} (${ID} .*)$`, 'i').exec(kl))) { p.push({ k: '!C?', t, c: nm(r[1]), baru: nm(r[3]) }); p.push(tipeP(t, r[3], r[2])) }
        else if ((r = new RegExp(`^RENAME COLUMN ${ID} TO ${ID}`, 'i').exec(kl))) p.push({ k: 'C', t, c: nm(r[2]) })
      }
    }
  }
  return p
}
function tipeP(t, c, def) {
  const ty = tipeDariDefinisi(def)
  const nul = /\bNOT NULL\b/i.test(def) ? 'NO' : /\bNULL\b/i.test(def) ? 'YES' : null
  return { k: 'CT', t, c: nm(c), ty: ty ? normTipe(ty) : null, nul }
}

// Saring terhadap keadaan akhir (schema-mysql.sql): penanda yang dibatalkan migrasi sesudahnya dibuang.
function sah(x) {
  const cols = tables[x.t]
  if (x.k === 'T') return !!cols
  if (x.k === '!T') return !cols
  if (x.k === 'C') return !!cols?.has(x.c)
  if (x.k === '!C') return !!cols && !cols.has(x.c)
  if (x.k === '!C?') return !!cols && x.c !== x.baru && !cols.has(x.c)
  if (x.k === 'I') return !!cols && adaIdx(x.t, x.i)
  if (x.k === '!I') return !!cols && !adaIdx(x.t, x.i)
  if (x.k === 'CT') {
    if (!cols?.has(x.c)) return false
    const acuan = tipe.get(`${x.t}.${x.c}`)
    if (x.ty && acuan && acuan !== x.ty) return false
    if (x.nul && nullAcuan.get(`${x.t}.${x.c}`) !== x.nul) x.nul = null
    return true
  }
  return false
}
const q = (s) => `'${s}'`
const IS = 'information_schema'
const W = (t) => `TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ${q(t)}`
function ekspr(x) {
  switch (x.k) {
    case 'T': return [`EXISTS(SELECT 1 FROM ${IS}.TABLES WHERE ${W(x.t)})`, `tabel ${x.t}`]
    case '!T': return [`NOT EXISTS(SELECT 1 FROM ${IS}.TABLES WHERE ${W(x.t)})`, `tabel lama ${x.t} masih ada`]
    case 'C': return [`EXISTS(SELECT 1 FROM ${IS}.COLUMNS WHERE ${W(x.t)} AND COLUMN_NAME = ${q(x.c)})`, `kolom ${x.t}.${x.c}`]
    case '!C': case '!C?': return [`NOT EXISTS(SELECT 1 FROM ${IS}.COLUMNS WHERE ${W(x.t)} AND COLUMN_NAME = ${q(x.c)})`, `kolom lama ${x.t}.${x.c} masih ada`]
    case 'I': return [`EXISTS(SELECT 1 FROM ${IS}.STATISTICS WHERE ${W(x.t)} AND INDEX_NAME = ${q(x.i)})`, `indeks ${x.t}.${x.i}`]
    case '!I': return [`NOT EXISTS(SELECT 1 FROM ${IS}.STATISTICS WHERE ${W(x.t)} AND INDEX_NAME = ${q(x.i)})`, `indeks lama ${x.t}.${x.i} masih ada`]
    case 'CT': {
      const syarat = [`COLUMN_NAME = ${q(x.c)}`]
      if (x.ty) syarat.push(`LOWER(COLUMN_TYPE) = ${q(x.ty.replace(/'/g, "''"))}`)
      if (x.nul) syarat.push(`IS_NULLABLE = ${q(x.nul)}`)
      const label = `${x.t}.${x.c} jadi ${x.ty ?? '?'}${x.nul === 'YES' ? ' NULL' : x.nul === 'NO' ? ' NOT NULL' : ''}`
      return [`EXISTS(SELECT 1 FROM ${IS}.COLUMNS WHERE ${W(x.t)} AND ${syarat.join(' AND ')})`, label]
    }
  }
}

const baris = []
const tanpa = []
for (const f of readdirSync(DIR).filter((x) => /^(migration-|\d{3}_).*\.sql$/.test(x)).sort()) {
  const semua = penanda(readFileSync(join(DIR, f), 'utf8'))
  const kunci = new Set()
  const p = semua.filter(sah).filter((x) => { const k = JSON.stringify(x); if (kunci.has(k)) return false; kunci.add(k); return true })
  if (!p.length) { tanpa.push(f); continue }
  const e = p.map(ekspr)
  baris.push(
    `SELECT ${q(f)} AS migrasi, ${p.length} AS syarat,\n` +
    `  (${e.map(([s]) => `(${s})`).join('\n + ')}) AS terpenuhi,\n` +
    `  CONCAT_WS('; ',\n    ${e.map(([s, l]) => `IF(${s}, NULL, ${q(l.replace(/'/g, "''"))})`).join(',\n    ')}) AS yang_kurang`,
  )
}

// Migrasi tanpa penanda struktur (isi data, atau ALTER di dalam PROCEDURE). [syarat, label] —
// syarat bernilai 1 bila sudah beres. TERGANTIKAN = keadaan akhirnya diperiksa migrasi lain.
const ada = (k) => `EXISTS(SELECT 1 FROM app_config WHERE \`key\` = '${k}')`
const kolom = (t, c) => ekspr({ k: 'C', t, c })
const CEK_DATA = {
  '016_normalize_bidang_reset_null.sql': [[`NOT EXISTS(SELECT 1 FROM usulan_items WHERE bidang_by = '' OR bidang_keputusan = '' OR bidang_catatan = '')`, 'usulan_items masih ada isian bidang berupa teks kosong']],
  '017_users_theme_preference.sql': [kolom('users', 'theme_preference')],
  'migration-023-kinerja-realisasi-relink.sql': [[`NOT EXISTS(SELECT 1 FROM kinerja_realisasi r JOIN kinerja_ssk s ON s.tahun = r.tahun AND s.sumber = r.sumber AND s.versi_tipe = 'MURNI' AND s.versi_seq = 0 AND COALESCE(s.uraian_ssk,'') = COALESCE(r.uraian_ssk,'') AND s.uraian = r.keterangan WHERE r.ssk_canonical_id = '' OR r.ssk_canonical_id IS NULL)`, 'realisasi yang bisa ditautkan ke SSK masih tanpa ssk_canonical_id']],
  'migration-026-kode-besar-level.sql': [kolom('kode_besar', 'level'), kolom('kode_besar', 'parent_kode')],
  'migration-028-retention-policy.sql': [kolom('users', 'deleted_at'), ekspr({ k: 'I', t: 'users', i: 'idx_users_deleted_at' })],
  'migration-blud-fix-tinyint.sql': 'TERGANTIKAN migration-drop-is-latest.sql (kolom is_latest sudah dibuang)',
  'migration-inventaris-modal.sql': 'TERGANTIKAN migration-rename-buku-besar-aset.sql (tabel jadi buku_besar_aset)',
  'migration-blud-flag-realisasi.sql': [[ada('app_status_blud_realisasi'), 'sakelar app_status_blud_realisasi'], [ada('app_status_blud'), 'sakelar app_status_blud']],
  'migration-hapus-sakelar-yatim.sql': [[`NOT EXISTS(SELECT 1 FROM app_config WHERE \`key\` IN ('app_status_jp_renbang','app_status_kinerja','app_status_probis'))`, 'sakelar yatim (jp_renbang/kinerja/probis) masih ada']],
  'migration-kinerja-uraian-ssk-no-sumber.sql': [[`NOT EXISTS(SELECT 1 FROM kinerja_master WHERE tipe = 'uraian_ssk' AND sumber IS NOT NULL)`, 'kinerja_master uraian_ssk masih bersumber']],
  'migration-lkjip-bab-wajib.sql': [[`NOT EXISTS(SELECT 1 FROM lkjip_section WHERE parent_id IS NULL AND locked = 0 AND UPPER(TRIM(judul)) IN ('PENDAHULUAN','PERENCANAAN KINERJA','AKUNTABILITAS KINERJA','PENUTUP'))`, 'BAB wajib LKJIP belum dikunci']],
  'migration-notif-recipient-peran.sql': [[`NOT EXISTS(SELECT 1 FROM notifications WHERE recipient IN ('SUPER_ADMIN','ADMIN','ADMIN_KASUBAG','ADMIN_KABAG') OR recipient LIKE 'BIDANG\\\\_%')`, 'notifikasi berpenerima peran bentuk lama']],
  'migration-pagu-blud-per-tahun.sql': [[`NOT EXISTS(SELECT 1 FROM app_config WHERE \`key\` = 'pagu_blud')`, 'kunci lama app_config pagu_blud masih ada']],
  'migration-rima-query-flag.sql': [[ada('app_status_rima_query'), 'sakelar app_status_rima_query']],
  'migration-seed-sakelar-lengkap.sql': ['global', 'dashboard', 'buku_besar_aset', 'lkjip', 'sentinel_bot'].map((m) => [ada(`app_status_${m}`), `sakelar app_status_${m}`]),
  'migration-uploaded-files-modul.sql': [[`NOT EXISTS(SELECT 1 FROM uploaded_files f WHERE f.context IS NULL AND (EXISTS(SELECT 1 FROM usulan_items i WHERE i.file_url LIKE CONCAT('%download?id=', f.file_id, '%') COLLATE utf8mb4_unicode_ci) OR EXISTS(SELECT 1 FROM lkjip_block b WHERE JSON_UNQUOTE(JSON_EXTRACT(b.payload, '$.fileId')) = f.file_id COLLATE utf8mb4_unicode_ci OR JSON_UNQUOTE(JSON_EXTRACT(b.payload, '$.imageFileId')) = f.file_id COLLATE utf8mb4_unicode_ci)))`, 'uploaded_files lampiran Usulan/LKJIP masih tanpa context']],
  'migration-usulan-total-nominal-backfill.sql': [[`NOT EXISTS(SELECT 1 FROM usulan_headers h WHERE ABS(h.total_nominal - (SELECT COALESCE(SUM(i.nominal_disetujui), 0) FROM usulan_items i WHERE i.usulan_id = h.id AND i.status = 'DISETUJUI')) > 0.5)`, 'total_nominal usulan belum sama dengan jumlah item disetujui']],
}
const belumDitangani = tanpa.filter((f) => !CEK_DATA[f])
if (belumDitangani.length) {
  console.error(`Migrasi tanpa penanda & tanpa CEK_DATA — tambahkan dulu:\n${belumDitangani.join('\n')}`)
  process.exit(1)
}
for (const f of tanpa) {
  const c = CEK_DATA[f]
  if (typeof c === 'string') {
    baris.push(`SELECT ${q(f)} AS migrasi, 0 AS syarat, 0 AS terpenuhi, ${q(c)} AS yang_kurang`)
    continue
  }
  baris.push(
    `SELECT ${q(f)} AS migrasi, ${c.length} AS syarat,\n` +
    `  (${c.map(([s]) => `(${s})`).join('\n + ')}) AS terpenuhi,\n` +
    `  CONCAT_WS('; ',\n    ${c.map(([s, l]) => `IF(${s}, NULL, ${q(l.replace(/'/g, "''"))})`).join(',\n    ')}) AS yang_kurang`,
  )
}

const kepala = `-- ═══ PRIMA — Cek migrasi yang belum dijalankan (BACA SAJA, tidak mengubah apa pun) ═══
-- Dibuat otomatis oleh: node scripts/buat-cek-migrasi.mjs — jangan disunting tangan.
-- Jalankan di database PRIMA server kantor (HeidiSQL/phpMyAdmin/mysql CLI, database aktif = DB PRIMA).
-- status: BELUM = belum dijalankan · SEBAGIAN = sebagian bagiannya belum ada · SUDAH · TERGANTIKAN
--   (migrasi lama yang hasilnya sudah diubah migrasi lain — tidak perlu dijalankan).
-- Migrasi yang cuma mengubah DATA dinilai dari sisa baris yang belum dibereskan.
-- Hasil diurutkan: yang perlu dijalankan di atas. Jalankan migrasinya sesuai urutan berkas.
`
const query = `${kepala}
SELECT migrasi,
       CASE WHEN syarat = 0 THEN 'TERGANTIKAN'
            WHEN terpenuhi = syarat THEN 'SUDAH'
            WHEN terpenuhi = 0 THEN 'BELUM'
            ELSE 'SEBAGIAN' END AS status,
       CONCAT(terpenuhi, '/', syarat) AS penanda,
       yang_kurang
FROM (
${baris.join('\nUNION ALL\n')}
) cek
ORDER BY FIELD(CASE WHEN syarat = 0 THEN 'TERGANTIKAN' WHEN terpenuhi = syarat THEN 'SUDAH' WHEN terpenuhi = 0 THEN 'BELUM' ELSE 'SEBAGIAN' END,
               'BELUM', 'SEBAGIAN', 'SUDAH', 'TERGANTIKAN'), migrasi;
`
writeFileSync(KELUARAN, query)
console.log(`${baris.length} migrasi → ${KELUARAN}`)
