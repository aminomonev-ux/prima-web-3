'use client';
// Unduh "BBA {tahun} — Rencana s.d. Pengadaan.xlsx" + status salinan Drive (docs/konsep/bba/CONCEPT-bba-revamp-alur.md §5B).
// Satu berkas lima lembar; `lembar` = lembar yang aktif saat dibuka (menu tempat tombolnya ditekan).
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { FileSpreadsheet, CloudUpload } from 'lucide-react';
import PrimaButton from '@/components/ui/PrimaButton';
import { fetchJson } from '@/lib/shared/api';
import type { LembarBuku } from '@/lib/bba/laporan-excel';
import { PALING_LAMBAT_DRIVE_MENIT } from '@/lib/bba/drive-kirim';
import type { SaringKategori } from '@/lib/bba/kategori';
import type { WarnaBba } from './BbaShell';

export const urlBukuRencana = (tahun: number, lembar: LembarBuku, saring: SaringKategori = {}) =>
  `/api/buku-besar-aset/unduh?${new URLSearchParams({ tahun: String(tahun), lembar, ...(saring.kategori ? { kategori: saring.kategori } : {}), ...(saring.jenis_kategori ? { jenis_kategori: saring.jenis_kategori } : {}), ...(saring.kelompok ? { kelompok: saring.kelompok } : {}) })}`;

// Berkas dikirim server dengan Content-Disposition attachment — halaman tidak berpindah.
export function TombolUnduhBuku({ tahun, lembar, saring }: { tahun: number; lembar: LembarBuku; saring?: SaringKategori }) {
  const tersaring = [saring?.kategori, saring?.jenis_kategori, saring?.kelompok].filter(Boolean).join(' › ');
  return (
    <PrimaButton variant="success" size="sm" iconLeft={<FileSpreadsheet size={14} />} disabled={tahun < 2020 || tahun > 2100}
      data-tooltip={`BBA ${tahun} — Rencana s.d. Pengadaan (5 lembar, terbuka di lembar ${lembar})${tersaring ? ` — hanya ${tersaring}` : ''}`}
      onClick={() => { window.location.href = urlBukuRencana(tahun, lembar, saring); }}>Unduh Excel</PrimaButton>
  );
}

export const URL_BUKU_PENAWARAN = '/api/buku-besar-aset/unduh?berkas=penawaran';

/** "BBA — Penawaran Rekanan.xlsx" — master lintas tahun, sama dengan salinan di Drive (CONCEPT-bba-penawaran-master §2). */
export function TombolUnduhPenawaran() {
  return (
    <PrimaButton variant="success" size="sm" iconLeft={<FileSpreadsheet size={14} />}
      data-tooltip="BBA — Penawaran Rekanan: Matriks Inventarisasi, Ringkasan & Dashboard, Petunjuk Pengisian — semua surat, tidak terikat tahun"
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- route unduhan API (Content-Disposition attachment), bukan halaman; halaman tidak berpindah
      onClick={() => { window.location.href = URL_BUKU_PENAWARAN; }}>Unduh Excel</PrimaButton>
  );
}

type Status = { diatur: boolean; terakhir: { pada: string; ok: boolean; pesan: string } | null; berkas: Array<{ kunci: string; terkirim_pada: string | null; galat: string | null; menunggu: boolean }> };

/** Tanda hidup salinan otomatis (pelajaran cadangan DB yang dulu berhenti 2 bulan tanpa ada yang sadar). */
export function StatusDriveBba({ c, bolehKirim }: { c: WarnaBba; bolehKirim: boolean }) {
  const [s, setS] = useState<Status | null>(null);
  const [sibuk, setSibuk] = useState(false);
  const muat = useCallback(async () => { const d = await fetchJson<unknown>('/api/buku-besar-aset/drive-kirim'); if (d.ok) setS(d as unknown as Status); }, []);
  useEffect(() => { void Promise.resolve().then(muat); }, [muat]);
  async function kirim() {
    setSibuk(true);
    try {
      const d = await fetchJson<unknown>('/api/buku-besar-aset/drive-kirim', { method: 'POST' }) as unknown as { ok: boolean; message?: string; dikirim?: string[]; gagal?: string[]; ditahan?: string[]; diperiksa?: string[] };
      const diperiksa = d.diperiksa?.length ? ` Diperiksa: ${d.diperiksa.map(n => n.replace(/\.xlsx$/, '')).join(', ')}.` : '';
      // Berkas yang diubah di luar PRIMA tidak ditimpa sampai ditinjau (spanduk di atas halaman).
      const tahan = d.ditahan?.length ? ` ${d.ditahan.length} berkas ditahan — ada perubahan di Drive yang menunggu ditinjau.` : '';
      if (!d.ok) toast.error(d.message || 'Gagal mengirim');
      else if (d.gagal?.length) toast.error(`${d.dikirim?.length ?? 0} terkirim, ${d.gagal.length} gagal: ${d.gagal[0]}${tahan}`);
      else if (tahan && !d.dikirim?.length) toast.warning(tahan.trim());
      else toast.success((d.dikirim?.length ? `${d.dikirim.length} berkas terkirim ke Drive: ${d.dikirim.map(n => n.replace(/\.xlsx$/, '')).join(', ')}.` : `Tidak ada yang berubah sejak kiriman terakhir.${diperiksa}`) + tahan);
      void muat();
    } finally { setSibuk(false); }
  }
  if (!s) return null;
  const menunggu = s.berkas.filter(b => b.menunggu).length;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', padding: '10px 12px', borderRadius: 10, border: `1px solid ${s.terakhir && !s.terakhir.ok ? '#E24B4A' : c.border}`, background: c.card, fontSize: 12.5, marginBottom: 12 }}>
      <CloudUpload size={16} color={c.sub} />
      <span style={{ flex: 1, minWidth: 220 }}>
        <b>Salinan otomatis ke Google Drive</b> — folder &ldquo;07 Laporan Buku Besar Aset&rdquo;, paling lambat ± {PALING_LAMBAT_DRIVE_MENIT} menit sesudah perubahan.{' '}
        {!s.diatur ? <span style={{ color: '#BA7517' }}>Folder induk Drive belum diatur (Admin Panel → Drive &amp; Backup).</span>
          : s.terakhir ? <span style={{ color: s.terakhir.ok ? c.sub : '#E24B4A' }}>Terakhir terkirim: {s.terakhir.pada.slice(0, 16)} · {s.terakhir.ok ? 'berhasil' : s.terakhir.pesan}</span>
          : <span style={{ color: c.sub }}>Belum pernah terkirim.</span>}
        {s.diatur && menunggu > 0 && <span style={{ color: c.sub }}> · {menunggu} berkas menunggu dikirim</span>}
      </span>
      {bolehKirim && s.diatur && <PrimaButton menulis variant="primary" size="sm" disabled={sibuk} onClick={() => void kirim()}>{sibuk ? 'Mengirim…' : 'Kirim ke Drive sekarang'}</PrimaButton>}
    </div>
  );
}
