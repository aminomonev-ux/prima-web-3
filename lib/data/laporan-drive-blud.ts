// lib/data/laporan-drive-blud.ts — penyedia laporan modul BLUD ke Drive (CONCEPT-drive-laporan-modul §3).
// Berkas = isi tombol Unduh Excel menu Cetak & Realisasi, lewat penyusun yang SAMA (L78):
//   DPA versi terakhir (Ringkas, ber-penanda impor-balik) · DPA Perubahan Lengkap (bila versi terakhir Perubahan) ·
//   Pergeseran versi terakhir · SPJ per bulan yang berisi (termasuk bulan berjalan — keputusan pemilik butir 3).
// Rekap PJ & Realisasi per PJ belum: unduhannya memakai konteks/rekap yang disusun di layar (menyusul).
import { createHash } from 'node:crypto';
import { sql, queryMany } from '@/lib/data/db';
import { getDpaLatestDate, getDpaByDate, getDpaVersion, getPergeseranLatestDate, getPergeseranByDate, getPergeseranMutasi } from '@/lib/blud/data';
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

export const penyediaBlud: PenyediaLaporan = {
  async daftar(tahunIni) {
    const tahun = await ringkasTahun(tahunIni);
    // Babak versi DPA terakhir (Perubahan atau murni) menentukan ada-tidaknya berkas Lengkap.
    const lengkap = new Set<number>();
    await Promise.all(tahun.filter(t => t.dpa > 0).map(async t => {
      const [versi, penanda] = await Promise.all([getDpaLatestDate(t.tahun), getPerubahan(t.tahun)]);
      if (versi && keBabak(penanda, versi)) lengkap.add(t.tahun);
    }));
    const daftar: BerkasLaporan[] = [];
    for (const t of tahun) {
      const dasar = { modul: 'blud' as const, jenis: 'xlsx' as const, jejak: t.jejak, tahun: t.tahun, jalur: [segmenTahun('blud', t.tahun)] };
      if (t.dpa > 0) daftar.push({ ...dasar, kunci: `blud:${t.tahun}:dpa`, nama: `DPA BLUD ${t.tahun}.xlsx` });
      if (lengkap.has(t.tahun)) daftar.push({ ...dasar, kunci: `blud:${t.tahun}:dpa-perubahan`, nama: `DPA BLUD ${t.tahun} - Perubahan (Lengkap).xlsx` });
      if (t.geser > 0) daftar.push({ ...dasar, kunci: `blud:${t.tahun}:pergeseran`, nama: `Pergeseran DPA BLUD ${t.tahun}.xlsx` });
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
    throw new Error(`Berkas BLUD tidak dikenal: ${b.kunci}`);
  },
};
