// scripts/tunggu-siap.js — menunggu sebuah layanan menjawab sebelum pekerjaannya dimulai.
//
// Server PRIMA laptop yang mati tiap malam. Jadwal yang terlewat dikejar Task Scheduler pada DETIK laptop
// menyala (`-StartWhenAvailable`), sedangkan MySQL baru hidup beberapa menit kemudian — 7 Des 2026: backup
// kejaran jalan 06.21, MySQL hidup 06.33, backup gagal dan tidak dicoba lagi sampai jadwal berikutnya.
// MURNI: jam dan tidur disuntikkan supaya bisa diuji tanpa menunggu sungguhan.

const GALAT_SAMBUNGAN = /^(ECONNREFUSED|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|ECONNRESET|EHOSTUNREACH|ENETUNREACH|EPIPE|PROTOCOL_CONNECTION_LOST)$/;

/**
 * Galat "layanannya belum hidup" — layak ditunggu. Sandi salah / basis data tidak dikenal BUKAN: menunggunya
 * sepuluh menit hanya menunda pesan yang sama. `AggregateError` (localhost dua alamat) membawa kodenya di `errors`.
 */
function galatSambungan(e) {
  if (!e) return false;
  if (GALAT_SAMBUNGAN.test(String(e.code))) return true;
  return Array.isArray(e.errors) && e.errors.some((x) => GALAT_SAMBUNGAN.test(String(x && x.code)));
}

/** Pesan galat yang tidak pernah kosong: `AggregateError` ECONNREFUSED ber-`message` '' (log 7 Des: "drive_health:" tanpa sebab). */
function pesanGalat(e) {
  const p = String((e && e.message) || '').replace(/\s+/g, ' ').trim();
  return p || String((e && e.code) || (e && e.name) || e || 'galat tak dikenal');
}

/**
 * Coba `coba()` berulang sampai berhasil atau `batasMs` habis.
 * - berhasil → { siap: true, percobaan, lamaMs }
 * - galat yang tidak layak ditunggu → { siap: false, bukanSambungan: true, galat } pada percobaan itu juga
 * - batas habis → { siap: false, galat } (percobaan berikutnya akan melewati batas → tidak dijalankan)
 * `batasMs` 0 = satu percobaan saja.
 */
async function tungguSiap({ coba, batasMs, selangMs, bolehTunggu = galatSambungan, tidur, kini = Date.now, saatMenunggu }) {
  const jeda = tidur || ((ms) => new Promise((r) => setTimeout(r, ms)));
  const mulai = kini();
  for (let ke = 1; ; ke++) {
    try {
      await coba();
      return { siap: true, percobaan: ke, lamaMs: kini() - mulai };
    } catch (e) {
      if (!bolehTunggu(e)) return { siap: false, bukanSambungan: true, percobaan: ke, lamaMs: kini() - mulai, galat: e };
      if (kini() - mulai + selangMs > batasMs) return { siap: false, percobaan: ke, lamaMs: kini() - mulai, galat: e };
      if (ke === 1 && saatMenunggu) saatMenunggu(e);
      await jeda(selangMs);
    }
  }
}

module.exports = { tungguSiap, galatSambungan, pesanGalat };
