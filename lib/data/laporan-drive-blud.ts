// lib/data/laporan-drive-blud.ts — penyedia laporan modul BLUD ke Drive (CONCEPT-drive-laporan-modul §3).
// Berkas = isi tombol Unduh Excel menu Cetak & Realisasi, lewat penyusun yang SAMA (L78):
//   DPA versi terakhir (Ringkas, ber-penanda impor-balik) · DPA Perubahan Lengkap (bila versi terakhir Perubahan) ·
//   Pergeseran versi terakhir · SPJ per bulan yang berisi (termasuk bulan berjalan — keputusan pemilik butir 3) ·
//   Rekap PJ DPA & Pergeseran (konteks audit = `muatKonteksPj` layar Cetak, dibaca dari DB lewat aturan yang sama) ·
//   Realisasi per PJ s.d. bulan berjalan (tahun lalu s.d. Desember) lewat `bacaPaguRealisasi` + `argEksporPj`.
import { createHash } from 'node:crypto';
import { sql, queryMany } from '@/lib/data/db';
import {
  getDpaLatestDate, getDpaByDate, getDpaVersion, getDpaHistory, getPergeseranLatestDate, getPergeseranByDate, getPergeseranMutasi,
  getPergeseranHistory,
} from '@/lib/blud/data';
import { getLabelPjDipakaiPk } from '@/lib/blud/penanggung-jawab-data';
import { bacaPaguRealisasi } from '@/lib/blud/pagu-realisasi';
import { versiSebelumnya, acuanPergeseranPj, type KonteksPjMentah } from '@/lib/blud/rekap-pj';
import { buatWorkbookRekapPj } from '@/lib/blud/export/rekap-pj-dokumen';
import { argEksporPj, buatWorkbookRealisasiPj } from '@/lib/blud/export/realisasi-pj';
import { tanggalHariIniWIB } from '@/lib/shared/waktu-wib';
import type { DpaBaris, PergeseranBaris } from '@/types';
import { getPerubahan } from '@/lib/blud/perubahan-data';
import { keBabak } from '@/lib/blud/perubahan';
import { getDirekturCetak } from '@/lib/blud/pejabat-data';
import { bacaJawabanDirektur, direkturUntukBerkas } from '@/lib/blud/ttd-cetak';
import { buatWorkbookDpa, buatWorkbookDpaPerubahan, buatWorkbookPergeseran } from '@/lib/blud/export/dpa-dokumen';
import { susunWorkbookSpj } from '@/lib/blud/export/spj-excel';
import { segmenTahun, tahunDisalin, type BerkasLaporan } from '@/lib/shared/laporan-drive';
import type { IsiLaporan, PenyediaLaporan } from '@/lib/data/laporan-drive';

const NAMA_BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

type Ringkas = { tahun: number; dpa: number; geser: number; spj: number[]; jejak: string };

/**
 * Satu jejak per TAHUN untuk semua berkas BLUD tahun itu: tiap Simpan DPA/Pergeseran menulis ulang barisnya (id baru),
 * transaksi & bukti setor ber-`version` (suntingan dalam detik yang sama tetap terlihat), GU/pejabat ber-`updated_at`,
 * Tutup Kas & penanda Perubahan dibaca isinya. Terlalu peka itu murah —
 * sidik isi berkas yang memutuskan unggah atau tidak; terlalu tumpul = berkas basi.
 */
async function ringkasTahun(tahunIni: number): Promise<Ringkas[]> {
  const rows = await queryMany<{ tahun: number; t: string; n: number; a: string | null; b: string | Date | null }>(sql`
    SELECT tahun_anggaran AS tahun, 'dpa' AS t, COUNT(*) AS n, MAX(id) AS a, MAX(updated_at) AS b FROM dpa_blud GROUP BY tahun_anggaran
    UNION ALL SELECT tahun_anggaran, 'geser', COUNT(*), MAX(id), MAX(updated_at) FROM pergeseran_dpa GROUP BY tahun_anggaran
    UNION ALL SELECT tahun_anggaran, 'mutasi', COUNT(*), MAX(id), NULL FROM pergeseran_mutasi GROUP BY tahun_anggaran
    UNION ALL SELECT tahun_anggaran, CONCAT('tx', bulan), COUNT(*), CONCAT(MAX(id), '/', SUM(version)), MAX(updated_at) FROM blud_realisasi_tx GROUP BY tahun_anggaran, bulan
    UNION ALL SELECT tahun_anggaran, CONCAT('setor', bulan), COUNT(*), CONCAT(MAX(id), '/', SUM(version)), MAX(updated_at) FROM blud_bukti_setor GROUP BY tahun_anggaran, bulan
    UNION ALL SELECT tahun_anggaran, CONCAT('gu', bulan), COUNT(*), MAX(id), MAX(updated_at) FROM blud_gu_periode GROUP BY tahun_anggaran, bulan
    UNION ALL SELECT tahun_anggaran, 'pejabat', COUNT(*), MAX(id), MAX(updated_at) FROM blud_pejabat GROUP BY tahun_anggaran
    UNION ALL SELECT tahun_anggaran, 'tutup', COUNT(*), NULL, MAX(ditutup_pada) FROM blud_pergeseran_tutup GROUP BY tahun_anggaran
    UNION ALL SELECT tahun_anggaran, 'perubahan', COUNT(*), NULL, MD5(GROUP_CONCAT(CONCAT_WS('|', versi_mulai, versi_dasar, catatan) ORDER BY versi_mulai)) FROM blud_dpa_perubahan GROUP BY tahun_anggaran
    UNION ALL SELECT tahun_anggaran, 'periode', COUNT(*), NULL,
      MD5(GROUP_CONCAT(CONCAT_WS('|', bulan, status, saldo_awal_kas, saldo_awal_bank, kas_fisik, bank_koran, no_surat) ORDER BY bulan)) FROM blud_periode GROUP BY tahun_anggaran`);
  const per = new Map<number, typeof rows>();
  for (const r of rows) {
    const t = Number(r.tahun);
    if (!tahunDisalin(t, tahunIni)) continue;
    per.set(t, [...(per.get(t) ?? []), r]);
  }
  return [...per].sort((a, b) => a[0] - b[0]).map(([tahun, rs]) => {
    const baris = rs.map(r => `${r.t}:${r.n}:${r.a ?? ''}:${r.b instanceof Date ? r.b.getTime() : r.b ?? ''}`).sort();
    const bulanBerisi = new Set(rs.filter(r => /^(tx|setor|gu)\d+$/.test(r.t) && Number(r.n) > 0).map(r => Number(r.t.replace(/\D/g, ''))));
    return {
      tahun,
      dpa: Number(rs.find(r => r.t === 'dpa')?.n ?? 0),
      geser: Number(rs.find(r => r.t === 'geser')?.n ?? 0),
      spj: [...bulanBerisi].filter(b => b >= 1 && b <= 12).sort((a, b) => a - b),
      jejak: createHash('md5').update(baris.join('\n')).digest('hex'),
    };
  });
}

async function direktur(tahun: number) {
  return direkturUntukBerkas(bacaJawabanDirektur(200, { ok: true, data: await getDirekturCetak(tahun) }));
}

async function bahanDpa(tahun: number) {
  const versi = await getDpaLatestDate(tahun);
  if (!versi) throw new Error(`DPA ${tahun} belum punya versi.`);
  const [rows, simpananKe, penanda, ttd] = await Promise.all([getDpaByDate(tahun, versi), getDpaVersion(tahun, versi), getPerubahan(tahun), direktur(tahun)]);
  return { versi, rows, simpananKe, perubahanKe: keBabak(penanda, versi), direktur: ttd };
}

/** Realisasi per PJ: tahun berjalan s.d. bulan ini, tahun lalu s.d. Desember, tahun depan belum ada realisasinya. */
export function bulanRealisasi(tahun: number, tahunIni: number, bulanIni = Number(tanggalHariIniWIB().slice(5, 7))): number | null {
  return tahun < tahunIni ? 12 : tahun === tahunIni ? bulanIni : null;
}

/**
 * Pembanding Audit Rekap PJ — cermin `muatKonteksPj` layar Cetak, dari DB: versi sebelum yang dicetak, versi terakhir
 * tahun lalu, DPA acuan (Pergeseran), label PJ Form PK. Best-effort seperti di layar: yang gagal dilewati.
 */
async function konteksPj(sumber: 'dpa' | 'pergeseran', tahun: number, versi: string, rows: DpaBaris[] | PergeseranBaris[]): Promise<KonteksPjMentah> {
  const aman = async <T,>(f: () => Promise<T>): Promise<T | null> => { try { return await f(); } catch { return null; } };
  const ambil = async (t: number, v: string | null) => {
    if (!v) return null;
    const r = sumber === 'dpa' ? await getDpaByDate(t, v) : await getPergeseranByDate(t, v);
    return r.length ? { versi: v, rows: r as Array<DpaBaris | PergeseranBaris> } : null;
  };
  const riwayat = sumber === 'dpa' ? await getDpaHistory(tahun) : await getPergeseranHistory(tahun);
  const sebelum = versiSebelumnya(riwayat.map(h => h.versi_tanggal), versi);
  const acuan = acuanPergeseranPj(sumber, rows);
  const [lalu, tahunLalu, dpaAcuan, labelPk] = await Promise.all([
    aman(() => ambil(tahun, sebelum ?? null)),
    aman(async () => ambil(tahun - 1, sumber === 'dpa' ? await getDpaLatestDate(tahun - 1) : await getPergeseranLatestDate(tahun - 1))),
    aman(async () => { if (!acuan) return null; const r = await getDpaByDate(tahun, acuan); return r.length ? { versi: acuan, rows: r } : null; }),
    aman(() => getLabelPjDipakaiPk()),
  ]);
  return { sebelum: lalu, tahunLalu: tahunLalu ? { tahun: tahun - 1, rows: tahunLalu.rows } : null, dpaAcuan, labelPk };
}

/** Versi tanpa satu baris ber-PJ: penyusun Rekap PJ menolak — dicatat, tidak dicoba ulang sampai datanya berubah. */
const TANPA_PJ = /Belum ada baris ber-Penanggung Jawab/;

export const penyediaBlud: PenyediaLaporan = {
  async daftar(tahunIni) {
    const tahun = await ringkasTahun(tahunIni);
    // Babak versi DPA terakhir (Perubahan atau murni) menentukan ada-tidaknya berkas Lengkap.
    const lengkap = new Set<number>();
    await Promise.all(tahun.filter(t => t.dpa > 0).map(async t => {
      const [versi, penanda] = await Promise.all([getDpaLatestDate(t.tahun), getPerubahan(t.tahun)]);
      if (versi && keBabak(penanda, versi)) lengkap.add(t.tahun);
    }));
    const jejakTahun = new Map(tahun.map(t => [t.tahun, t.jejak]));
    // Label PJ Form PK dipakai catatan audit Rekap PJ (`konteksPj`): ganti label saja harus memperbarui berkasnya.
    // Gagal dibaca = tanda tetap '-' (best-effort seperti di layar Cetak), bukan menggagalkan seluruh daftar BLUD.
    const labelPk = await getLabelPjDipakaiPk().then(l => createHash('md5').update([...l].sort().join('\n')).digest('hex'), () => '-');
    const daftar: BerkasLaporan[] = [];
    for (const t of tahun) {
      const dasar = { modul: 'blud' as const, jenis: 'xlsx' as const, jejak: t.jejak, tahun: t.tahun, jalur: [segmenTahun('blud', t.tahun)] };
      if (t.dpa > 0) daftar.push({ ...dasar, kunci: `blud:${t.tahun}:dpa`, nama: `DPA BLUD ${t.tahun}.xlsx` });
      if (lengkap.has(t.tahun)) daftar.push({ ...dasar, kunci: `blud:${t.tahun}:dpa-perubahan`, nama: `DPA BLUD ${t.tahun} - Perubahan (Lengkap).xlsx` });
      if (t.geser > 0) daftar.push({ ...dasar, kunci: `blud:${t.tahun}:pergeseran`, nama: `Pergeseran DPA BLUD ${t.tahun}.xlsx` });
      // Catatan audit Rekap PJ membandingkan dengan versi terakhir TAHUN LALU dan label PK → jejak keduanya ikut
      // (panjangnya melebihi kolom — mesin meringkasnya lewat `jejakAman`).
      const jejakPj = `${t.jejak}:${jejakTahun.get(t.tahun - 1) ?? '-'}:${labelPk}`;
      if (t.dpa > 0) daftar.push({ ...dasar, kunci: `blud:${t.tahun}:rekap-pj-dpa`, jejak: jejakPj, nama: `Rekap PJ DPA BLUD ${t.tahun}.xlsx` });
      if (t.geser > 0) daftar.push({ ...dasar, kunci: `blud:${t.tahun}:rekap-pj-pergeseran`, jejak: jejakPj, nama: `Rekap PJ Pergeseran BLUD ${t.tahun}.xlsx` });
      // Bulan masuk jejak: awal bulan baru menggeser "s.d. bulan" walau tak ada data yang berubah.
      const bln = bulanRealisasi(t.tahun, tahunIni);
      if (bln && (t.dpa > 0 || t.geser > 0)) daftar.push({ ...dasar, kunci: `blud:${t.tahun}:realisasi-pj`, jejak: `${t.jejak}:${bln}`, param: bln, nama: `Realisasi per PJ BLUD ${t.tahun}.xlsx` });
      for (const b of t.spj) {
        daftar.push({
          ...dasar, kunci: `blud:${t.tahun}:spj:${b}`,
          jalur: [segmenTahun('blud', t.tahun), { kunci: `laporan:blud:${t.tahun}:spj`, nama: 'SPJ' }],
          nama: `SPJ BLUD ${t.tahun} - ${String(b).padStart(2, '0')} ${NAMA_BULAN[b - 1]}.xlsx`,
        });
      }
    }
    return daftar;
  },

  async tulis(b): Promise<IsiLaporan> {
    const [, tahunTeks, jenis, bulan] = b.kunci.split(':');
    const tahun = Number(tahunTeks);
    if (jenis === 'dpa') {
      const d = await bahanDpa(tahun);
      return {
        wb: await buatWorkbookDpa({ tahun, versi: d.versi, rows: d.rows, direktur: d.direktur, perubahanKe: d.perubahanKe, simpananKe: d.simpananKe }),
        catatan: 'Berkas DPA ini bisa diunduh, disunting, lalu dimasukkan kembali lewat tombol Impor di layar DPA PRIMA.',
      };
    }
    if (jenis === 'dpa-perubahan') {
      const d = await bahanDpa(tahun);
      return { wb: await buatWorkbookDpaPerubahan({ tahun, versi: d.versi, rows: d.rows, direktur: d.direktur, perubahanKe: d.perubahanKe }) };
    }
    if (jenis === 'pergeseran') {
      const versi = await getPergeseranLatestDate(tahun);
      if (!versi) throw new Error(`Pergeseran ${tahun} belum punya versi.`);
      const [rows, mutasi, penanda, ttd] = await Promise.all([getPergeseranByDate(tahun, versi), getPergeseranMutasi(tahun, versi), getPerubahan(tahun), direktur(tahun)]);
      const acuan = rows[0]?.dpa_versi_tanggal ?? '';
      return { wb: await buatWorkbookPergeseran({ tahun, versi, rows, direktur: ttd, mutasi, acuanPerubahanKe: acuan ? keBabak(penanda, acuan) : null }) };
    }
    if (jenis === 'spj') return { wb: await susunWorkbookSpj(tahun, Number(bulan)) };
    if (jenis === 'rekap-pj-dpa' || jenis === 'rekap-pj-pergeseran') {
      const sumber = jenis === 'rekap-pj-dpa' ? 'dpa' as const : 'pergeseran' as const;
      const versi = sumber === 'dpa' ? await getDpaLatestDate(tahun) : await getPergeseranLatestDate(tahun);
      if (!versi) throw new Error(`${sumber === 'dpa' ? 'DPA' : 'Pergeseran'} ${tahun} belum punya versi.`);
      const rows = sumber === 'dpa' ? await getDpaByDate(tahun, versi) : await getPergeseranByDate(tahun, versi);
      const [konteks, ttd] = await Promise.all([konteksPj(sumber, tahun, versi, rows), direktur(tahun)]);
      try {
        return { wb: await buatWorkbookRekapPj({ tahun, versi, sumber, rows, direktur: ttd, konteks }) };
      } catch (e) {
        if (e instanceof Error && TANPA_PJ.test(e.message)) return { lewat: e.message };
        throw e;
      }
    }
    if (jenis === 'realisasi-pj') {
      const bln = b.param;
      if (!bln) return { lewat: 'tahun depan belum punya realisasi' };
      const { data, pagu_sumber, di_luar_pagu } = await bacaPaguRealisasi(tahun, bln);
      if (!data.length) return { lewat: 'belum ada pagu untuk tahun ini' };
      return { wb: await buatWorkbookRealisasiPj(argEksporPj(tahun, bln, data, pagu_sumber, di_luar_pagu)) };
    }
    throw new Error(`Berkas BLUD tidak dikenal: ${b.kunci}`);
  },
};
