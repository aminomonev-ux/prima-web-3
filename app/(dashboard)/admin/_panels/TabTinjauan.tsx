'use client';
// app/(dashboard)/admin/_panels/TabTinjauan.tsx — Tinjauan Akses Berkala (P3 + P11).
// Konsep: docs/konsep/sistem/CONCEPT-pusat-akses-satu-pintu.md §12 P3 & P11 (Tahap 8).
//
// CLAUDE.md (AUTHZ-02/V5) sudah menuntut akses direview berkala. Tidak ada alatnya,
// tidak ada catatannya, dan karena itu tidak pernah terjadi — dan kalau SPI bertanya
// "kapan terakhir ditinjau", tidak ada jawaban sama sekali.
//
// Yang menentukan apakah tinjauan itu SELESAI bukan fiturnya, melainkan bentuknya:
//
//   1. **Satu tabel yang dibaca dari atas ke bawah.** Tinjauan yang menuntut membuka 40
//      halaman satu per satu tidak akan pernah selesai.
//   2. **Aksinya di baris yang sama.** "Sudah saya tinjau" tepat di sebelah barisnya.
//   3. **Penyaring "belum ditinjau"** yang membuat kunjungan kedua hanya menampilkan
//      yang belum — tanpa itu, tinjauan yang terpotong harus diulang dari awal.
//
// Mencabut akses TIDAK dikerjakan di sini. Ia perubahan wewenang: butuh alasan (P9),
// transaksi yang sama dengan pembersihan perkecualian menunya (L69), dan pemeriksaan
// bentrok dua admin — semuanya sudah berdiri di Pusat Akses. Baris ini menautkan ke
// sana, dan itu SATU klik lebih jauh yang menukar kelengkapan dengan satu aturan yang
// tidak punya dua salinan.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { CheckCircle2, FileSpreadsheet, RefreshCw, ArrowRight } from 'lucide-react';
import PrimaButton from '@/components/ui/PrimaButton';
import { fetchJson } from '@/lib/shared/api';
import { ROLE_LABELS } from '@/lib/constants';
import { tanggalHariIniWIB } from '@/lib/shared/waktu-wib';
import {
  MODUL_TINJAUAN, tinjauanKeAoa, type BarisTinjauan,
} from '@/lib/admin/tinjauan-baris';
import type { FolderDriveTinjauan, TandaPemegang } from '@/lib/admin/folder-drive-tinjauan';

const tgl = (v: string | null) => v
  ? new Date(v).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' })
  : null;

/** Lambang sel: yang DIBERIKAN tebal, yang datang dari peran redup. */
const LAMBANG = { grant: '✓', peran: '·', semua: '·' } as const;

export function TabTinjauan({ onKeAkses }: { onKeAkses: (userId: number) => void }) {
  const [baris, setBaris]   = useState<BarisTinjauan[]>([]);
  const [bulan, setBulan]   = useState(6);
  const [sibuk, setSibuk]   = useState(false);
  const [belumSaja, setBelumSaja] = useState(true);
  const [folderDrive, setFolderDrive] = useState<FolderDriveTinjauan | null>(null);

  const muat = useCallback(async () => {
    setSibuk(true);
    const j = await fetchJson('/api/admin/tinjauan') as
      { ok: boolean; data?: BarisTinjauan[]; bulan?: number; folderDrive?: FolderDriveTinjauan; message?: string };
    setSibuk(false);
    if (!j.ok || !j.data) { toast.error(j.message ?? 'Gagal memuat daftar tinjauan.'); return; }
    setBaris(j.data);
    if (j.bulan) setBulan(j.bulan);
    setFolderDrive(j.folderDrive ?? null);
  }, []);

  /* eslint-disable-next-line react-hooks/set-state-in-effect -- pemuatan awal; pola yang dipakai seluruh panel di folder ini. */
  useEffect(() => { void muat(); }, [muat]);

  // Penyaringnya bekerja pada bendera dari SERVER (`kedaluwarsa`), bukan dari
  // membandingkan tanggal dengan jam peramban: penyaring yang meleset satu hari membuat
  // baris yang harus ditinjau menghilang tanpa gejala apa pun.
  const tampil = useMemo(
    () => belumSaja ? baris.filter(b => b.kedaluwarsa) : baris,
    [baris, belumSaja],
  );
  const belum = baris.filter(b => b.kedaluwarsa).length;

  async function tandai(b: BarisTinjauan) {
    setSibuk(true);
    const j = await fetchJson('/api/admin/tinjauan', {
      method: 'POST', body: JSON.stringify({ user_id: b.id }),
    }) as { ok: boolean; message?: string };
    setSibuk(false);
    if (!j.ok) { toast.error(j.message ?? 'Gagal menandai.'); return; }
    toast.success(`${b.username} ditandai sudah ditinjau.`);
    await muat();
  }

  async function unduh() {
    setSibuk(true);
    try {
      // Pengekspor menerima baris yang SUDAH DIHITUNG layar — `tampil`, bukan hasil
      // pembacaan ulang. Aturan yang sudah mahal dipelajari di rekap E-Anggaran:
      // dokumen yang diunduh wajib memuat angka yang persis sama dengan yang di layar.
      // Di sini taruhannya lebih besar lagi — berkasnya dilampirkan ke auditor.
      const [{ loadExcelJs, downloadWorkbook }, { tulisTabelExcel }] = await Promise.all([
        import('@/lib/shared/excel-export'),
        import('@/lib/shared/tabel-dokumen'),
      ]);
      const ExcelJS = await loadExcelJs();
      const wb = new ExcelJS.Workbook();
      const [kepala, ...isi] = tinjauanKeAoa(tampil);
      const lebar = [18, 24, 16, 11, 13, ...MODUL_TINJAUAN.map(() => 15), 10, 34, 22, 14, 16];
      const stempel = tanggalHariIniWIB();
      // Gaya resmi bersama — daftar kerja, tanpa tanda tangan.
      tulisTabelExcel(wb.addWorksheet('Tinjauan Akses'), {
        kop: { judul: 'TINJAUAN AKSES BERKALA', subjudul: 'ADMIN PANEL PRIMA', periode: `PER ${stempel}`, modul: 'ADMIN PANEL' },
        kolom: kepala.map((j, i) => ({ judul: String(j ?? ''), lebar: lebar[i] })),
        baris: isi.map(sel => ({ sel })),
        mendatar: true,
      });
      await downloadWorkbook(wb, `Tinjauan-Akses-${stempel}.xlsx`);
      toast.success('Berkas tinjauan diunduh.');
    } catch (e) {
      console.error('[Tinjauan export]', e);
      toast.error('Gagal menyusun berkas Excel.');
    } finally {
      setSibuk(false);
    }
  }

  return (
    <div>
      <div className="ap-pm-kepala">
        <div className="ap-section-title" style={{ margin: 0, border: 'none', padding: 0 }}>TINJAUAN AKSES</div>
        <div className="ap-row" style={{ gap: 10 }}>
          <label className="ap-pa-arsip">
            <input type="checkbox" checked={belumSaja} onChange={e => setBelumSaja(e.target.checked)}/>
            Belum ditinjau {bulan} bulan terakhir ({belum})
          </label>
          <PrimaButton size="sm" variant="ghost" disabled={sibuk}
            iconLeft={<RefreshCw size={12}/>} onClick={() => void muat()}>MUAT ULANG</PrimaButton>
          <PrimaButton size="sm" variant="success" disabled={sibuk || tampil.length === 0}
            iconLeft={<FileSpreadsheet size={13}/>} onClick={() => void unduh()}>EXCEL</PrimaButton>
        </div>
      </div>

      {/* Dibungkus SATU <span>. `.ap-pa-catatan` itu flex row — dibuat untuk ikon + satu
          baris — jadi prosa ber-<b> di dalamnya dipecah jadi kolom-kolom terpisah dan
          kalimatnya berantakan. Ketahuan dari tangkapan layar, bukan dari kodenya. */}
      <div className="ap-pa-catatan" style={{ marginBottom: 12 }}>
        <span>
          Baris ini menjawab satu pertanyaan auditor: <b>kapan wewenang orang ini terakhir
          diperiksa, dan oleh siapa</b>. Tanda <b>✓</b> berarti akses yang <b>diberikan</b> per
          orang; itulah yang perlu diputuskan setiap tinjauan. Tanda <b>·</b> berarti akses dari
          perannya, yang ikut berubah sendiri kalau perannya berubah.
        </span>
      </div>

      {tampil.length === 0 ? (
        <div className="ap-pm-bersih">
          <CheckCircle2 size={15}/>
          <span>{belumSaja ? `Semua akun sudah ditinjau dalam ${bulan} bulan terakhir.` : 'Tidak ada akun.'}</span>
        </div>
      ) : (
        <div className="ap-table-wrap">
          <table className="ap-table ap-tj">
            <thead><tr>
              <th>ORANG</th><th>PERAN</th>
              {MODUL_TINJAUAN.map(m => <th key={m.kunci} className="ap-tj-modul">{m.label}</th>)}
              <th>DIBERI</th><th>MENU KHUSUS</th><th>DITINJAU</th><th>AKSI</th>
            </tr></thead>
            <tbody>
              {tampil.map(b => (
                <tr key={b.id}>
                  <td>
                    <div className="ap-tj-nama">{b.username}</div>
                    <div className="ap-tj-sub">{b.nama ?? '—'} · {b.status}</div>
                  </td>
                  <td style={{ whiteSpace: 'nowrap' }}>{ROLE_LABELS[b.peran] ?? b.peran}</td>
                  {b.akses.map((a, i) => (
                    <td key={MODUL_TINJAUAN[i].kunci} className={`ap-tj-sel${a === 'grant' ? ' beri' : ''}`}>
                      {a ? LAMBANG[a] : ''}
                    </td>
                  ))}
                  <td className="mono" style={{ fontWeight: 700 }}>{b.jumlahGrant}</td>
                  {/* W2 — perkecualian menu & akses berjangka diberikan per orang, jadi ikut ditinjau. */}
                  <td className="ap-tj-khusus">
                    {b.menuKhusus.length === 0 && b.berjangka.length === 0 ? <span className="ap-tj-sub">—</span> : null}
                    {b.menuKhusus.map(t => <div key={t}>{t}</div>)}
                    {b.berjangka.map(t => <div key={t} className="ap-tj-sub">⏱ {t}</div>)}
                  </td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    {tgl(b.ditinjauPada)
                      ? <>
                          <div>{tgl(b.ditinjauPada)}</div>
                          <div className="ap-tj-sub">oleh {b.ditinjauOleh ?? '—'}</div>
                        </>
                      : <span className="ap-badge badge-yellow">BELUM PERNAH</span>}
                  </td>
                  <td>
                    <div className="ap-row" style={{ gap: 6, flexWrap: 'nowrap' }}>
                      <PrimaButton size="sm" variant="success" disabled={sibuk}
                        iconLeft={<CheckCircle2 size={12}/>} onClick={() => void tandai(b)}>
                        SUDAH DITINJAU
                      </PrimaButton>
                      {/* Mengubahnya dikerjakan di Pusat Akses — satu klik lebih jauh,
                          ditukar dengan aturan alasan & pembersihan izin menu yang tidak
                          punya dua salinan. */}
                      <PrimaButton size="sm" variant="ghost" disabled={sibuk}
                        iconRight={<ArrowRight size={12}/>} onClick={() => onKeAkses(b.id)}>
                        ATUR
                      </PrimaButton>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {folderDrive && <BagianFolderDrive data={folderDrive} />}
    </div>
  );
}

const LABEL_TANDA: Record<Exclude<TandaPemegang, null>, { teks: string; kelas: string }> = {
  'akun-drive': { teks: 'AKUN DRIVE PRIMA', kelas: 'badge-gray' },
  asing:        { teks: 'BUKAN AKUN PRIMA', kelas: 'badge-yellow' },
  nonaktif:     { teks: 'AKUN TIDAK AKTIF', kelas: 'badge-red' },
  diarsipkan:   { teks: 'AKUN DIARSIPKAN', kelas: 'badge-red' },
};

/**
 * W5 — siapa memegang folder laporan di Drive. Hanya dibaca dari Uji Drive terakhir: berkas di Drive tidak
 * tunduk pada hak akses PRIMA, jadi yang bisa dikerjakan di sini hanya melihat. Mencabutnya di Drive.
 */
function BagianFolderDrive({ data }: { data: FolderDriveTinjauan }) {
  return (
    <div className="ap-tj-drive">
      <div className="ap-section-title" style={{ margin: 0, border: 'none', padding: 0 }}>FOLDER DRIVE</div>
      <div className="ap-pa-catatan">
        <span>
          {data.waktu
            ? <>Dari Uji Drive <b>{data.waktu}</b>. </>
            : <>Drive belum pernah diuji. </>}
          Berbagi folder diatur di Google Drive, bukan di PRIMA, jadi mencabutnya juga di sana. Jalankan Uji lagi
          di tab Drive &amp; Backup supaya daftar ini terbaru.
        </span>
      </div>
      {!data.adaData ? (
        <div className="ap-tj-sub">
          {data.waktu ? 'Uji terakhir dibuat sebelum email pemegang folder ikut dicatat. ' : ''}
          Jalankan Uji di tab Drive &amp; Backup untuk mengisi daftar ini.
        </div>
      ) : (
        <>
          <div className="ap-tj-sub">
            {data.folder.length} folder terbaca
            {data.takTerbaca > 0 && ` · ${data.takTerbaca} folder tidak bisa dibaca izinnya, periksa langsung di Drive`}
            {` · ${data.jumlahAsing} email bukan akun PRIMA · ${data.jumlahNonaktif} akun tidak aktif atau diarsipkan`}
          </div>
          <div className="ap-table-wrap">
            <table className="ap-table">
              <thead><tr><th>FOLDER</th><th>PEMEGANG</th></tr></thead>
              <tbody>
                {data.folder.map(f => (
                  <tr key={f.folderId}>
                    <td style={{ minWidth: 200 }}>{f.nama}</td>
                    <td>
                      {f.pemegang.length === 0 ? <span className="ap-tj-sub">—</span> : f.pemegang.map(p => (
                        <div key={p.email} className="ap-tj-pemegang">
                          <span className="mono">{p.email}</span>
                          {p.akun && <span className="ap-tj-sub">{p.akun.username}</span>}
                          {p.tanda && <span className={`ap-badge ${LABEL_TANDA[p.tanda].kelas}`}>{LABEL_TANDA[p.tanda].teks}</span>}
                        </div>
                      ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
