// lib/renaksi/rab-saran.ts — saran uraian & pembanding harga dari RAB lain (MURNI, aman-klien). Konsep RAB §4.7, §21.
// PRIMA belum punya master standar harga: acuannya rincian RAB yang sudah tersimpan, tahun ini dan tahun lalu. Acuan
// dimuat SEKALI saat dokumen dibuka lalu dicari di peramban — mengetik tidak pernah menembak server.

/** Rincian terakhir sebuah uraian di dokumen lain. */
export interface AcuanHarga { uraian: string; satuan: string | null; harga: number; tahun: number }

export const BATAS_ACUAN = 1500;
export const BATAS_SARAN_URAIAN = 8;

/** Uraian untuk dibandingkan: huruf kecil, spasi dirapikan. */
export const kunciUraian = (s: string | null | undefined): string => (s ?? '').toLowerCase().replace(/\s+/g, ' ').trim();

/**
 * Baris mentah (sudah terurut TERBARU dulu) → satu acuan per uraian. Yang pertama terlihat = yang terbaru, jadi harga
 * tahun ini mengalahkan tahun lalu dan simpanan terakhir mengalahkan yang lama.
 */
export function susunAcuan(rows: readonly AcuanHarga[], batas = BATAS_ACUAN): AcuanHarga[] {
  const peta = new Map<string, AcuanHarga>();
  for (const r of rows) {
    const k = kunciUraian(r.uraian);
    if (!k || !Number.isFinite(r.harga) || peta.has(k)) continue;
    peta.set(k, { uraian: r.uraian.replace(/\s+/g, ' ').trim(), satuan: r.satuan?.trim() || null, harga: Math.round(r.harga), tahun: r.tahun });
    if (peta.size >= batas) break;
  }
  return [...peta.values()];
}

export const petaAcuan = (acuan: readonly AcuanHarga[]): Map<string, AcuanHarga> => new Map(acuan.map(a => [kunciUraian(a.uraian), a]));

/**
 * Saran saat mengetik uraian: tiap kata ketikan harus ada di uraiannya. Yang DIAWALI ketikan didahulukan, lalu yang
 * lebih pendek. Ketikan di bawah dua huruf, atau yang persis sama dengan satu-satunya hasil, tidak memunculkan apa pun.
 */
export function cariSaranUraian(acuan: readonly AcuanHarga[], ketikan: string, batas = BATAS_SARAN_URAIAN): AcuanHarga[] {
  const k = kunciUraian(ketikan);
  if (k.length < 2) return [];
  const kata = k.split(' ');
  const cocok = acuan.filter(a => { const u = kunciUraian(a.uraian); return kata.every(w => u.includes(w)); });
  if (cocok.length === 1 && kunciUraian(cocok[0].uraian) === k) return [];
  return cocok
    .map(a => ({ a, u: kunciUraian(a.uraian) }))
    .sort((x, y) => Number(y.u.startsWith(k)) - Number(x.u.startsWith(k)) || x.u.length - y.u.length || x.u.localeCompare(y.u, 'id'))
    .slice(0, batas).map(x => x.a);
}

/**
 * Harga rincian ini berbeda dari harga terakhir uraian yang sama di dokumen lain? Memulangkan acuannya (untuk ditulis
 * sebagai tanda kecil) — hanya penanda, tidak pernah menolak. Harga belum diisi = belum ada yang dibandingkan.
 */
export function hargaBerbeda(peta: ReadonlyMap<string, AcuanHarga>, b: { uraian: string; harga_satuan: number | null }): AcuanHarga | null {
  if (b.harga_satuan == null) return null;
  const a = peta.get(kunciUraian(b.uraian));
  return a && a.harga !== b.harga_satuan ? a : null;
}

/** Kode rekening untuk dicocokkan dengan Master Akun: tanpa spasi, huruf kecil. */
export const kunciKodeRekening = (s: string | null | undefined): string => (s ?? '').replace(/\s+/g, '').toLowerCase();
