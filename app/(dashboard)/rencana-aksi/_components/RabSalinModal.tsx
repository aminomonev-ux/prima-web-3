'use client';
// app/(dashboard)/rencana-aksi/_components/RabSalinModal.tsx — "Salin dari RAB lain" (konsep §4.6, §21).
// BERHENTI DI FORM (L78): memulangkan baris dokumen lain lewat `onMasuk`; yang menyimpan tetap tombol Simpan editor.
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Search } from 'lucide-react';
import PrimaButton from '@/components/ui/PrimaButton';
import { confirmDialog } from '@/components/ui/ConfirmDialog';
import { tulisRupiah, type BarisRab } from '@/lib/renaksi/rab';
import type { DokumenRab } from '@/lib/data/renaksi-rab';
import { apiRabBaca, apiRabDaftar } from '../_lib/api';

const MONO = { fontFamily: '"JetBrains Mono", ui-monospace, monospace' } as const;
const namaDokumen = (d: DokumenRab) => `${d.sub_kegiatan}${d.judul ? ` — ${d.judul}` : ''}`;

export default function RabSalinModal({ tahun, kecualiId, barisDiLayar, onTutup, onMasuk }: {
  tahun: number;
  /** Dokumen yang sedang dibuka — tidak ditawarkan sebagai sumber. */
  kecualiId: number;
  barisDiLayar: number;
  onTutup: () => void;
  onMasuk: (baris: BarisRab[], nama: string) => void;
}) {
  const [daftar, setDaftar] = useState<DokumenRab[] | null>(null);
  const [cari, setCari] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const [galat, setGalat] = useState('');

  useEffect(() => {
    const ctrl = new AbortController();
    void (async () => {
      // Tahun lalu di luar rentang yang dilayani server dijawab galat — cukup dianggap tidak ada.
      const [ini, lalu] = await Promise.all([
        apiRabDaftar(tahun, ctrl.signal).catch(() => [] as DokumenRab[]),
        apiRabDaftar(tahun - 1, ctrl.signal).catch(() => [] as DokumenRab[]),
      ]);
      if (!ctrl.signal.aborted) setDaftar([...ini, ...lalu].filter(d => d.id !== kecualiId && d.rincian > 0));
    })();
    return () => ctrl.abort();
  }, [tahun, kecualiId]);

  const tampil = useMemo(() => {
    const kata = cari.toLowerCase().split(/\s+/).filter(Boolean);
    return (daftar ?? []).filter(d => { const t = `${d.sub_kegiatan} ${d.judul} ${d.tahun}`.toLowerCase(); return kata.every(k => t.includes(k)); }).slice(0, 60);
  }, [daftar, cari]);

  const pilih = async (d: DokumenRab) => {
    if (sibuk) return;
    if (barisDiLayar > 0 && !(await confirmDialog({
      title: 'Ganti isi di layar dengan isi dokumen itu?',
      message: `${barisDiLayar} baris yang sekarang ada di layar akan diganti ${d.rincian} rincian dari "${namaDokumen(d)}" (${d.tahun}). Belum ada yang disimpan sampai Anda menekan Simpan.`,
      variant: 'warning', confirmLabel: 'Ganti isi layar',
    }))) return;
    setSibuk(true); setGalat('');
    try {
      const isi = await apiRabBaca(d.tahun, d.id);
      onMasuk(isi.baris, `${namaDokumen(d)} (${d.tahun})`);
    } catch (e) {
      setGalat((e as Error).message || 'Dokumen itu gagal dimuat.');
    } finally {
      setSibuk(false);
    }
  };

  const wadah = typeof document === 'undefined' ? null : document.querySelector('.ra-scope') ?? document.body;
  if (!wadah) return null;
  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-[#0f172a]/70" onClick={sibuk ? undefined : onTutup} />
      <div className="relative flex max-h-full w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-2xl" role="dialog" aria-label="Salin dari RAB lain">
        <div className="h-1.5 w-full shrink-0 bg-gradient-to-r from-[#7C5CFC] to-[#378ADD]" />
        <div className="shrink-0 space-y-2.5 px-5 pt-4">
          <div>
            <h3 className="text-base font-bold text-slate-800">Salin dari RAB lain</h3>
            <p className="mt-1 text-[12.5px] text-slate-500">
              Isi dokumen yang dipilih masuk ke layar ini: kelompok, rincian, volume, dan harganya. Pagu dokumen ini tidak ikut berubah,
              dan yang menyimpan tetap tombol Simpan.
            </p>
          </div>
          <label className="relative block">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input type="text" autoFocus aria-label="Cari dokumen RAB" placeholder="Cari sub kegiatan, SSK, atau tahun" value={cari} onChange={e => setCari(e.target.value)}
              className="w-full rounded-md border border-slate-200 bg-white py-1.5 pl-8 pr-2 text-[12.5px] text-slate-800 outline-none focus:border-[#EF9F27]" />
          </label>
          {galat && <div className="rounded-lg border border-[#E24B4A]/40 bg-[#E24B4A]/10 px-2.5 py-1.5 text-[12px] text-slate-800">{galat}</div>}
        </div>
        <div className="mt-2 flex-1 overflow-y-auto px-5 pb-2">
          {daftar === null && <div className="py-6 text-center text-[12.5px] text-slate-500">Memuat daftar dokumen…</div>}
          {daftar !== null && tampil.length === 0 && (
            <div className="py-6 text-center text-[12.5px] text-slate-500">
              {daftar.length ? 'Tidak ada dokumen yang cocok dengan pencarian.' : `Belum ada dokumen RAB lain yang berisi rincian di ${tahun} maupun ${tahun - 1}.`}
            </div>
          )}
          {tampil.map(d => (
            <button key={d.id} type="button" disabled={sibuk} onClick={() => void pilih(d)}
              className="flex w-full cursor-pointer items-center gap-3 border-t border-slate-100 px-1 py-2 text-left hover:bg-[#EF9F27]/10 disabled:cursor-default disabled:opacity-60">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[12.5px] font-semibold text-slate-800">{namaDokumen(d)}</span>
                <span className="block text-[11.5px] text-slate-500">
                  {d.tahun} · {d.jenis === 'PERUBAHAN' ? 'Perubahan' : 'Murni'} · {d.status === 'FINAL' ? 'Final' : 'Draf'} · {d.rincian} rincian
                </span>
              </span>
              <span className="shrink-0 text-[12.5px] font-bold tabular-nums text-slate-800" style={MONO}>{tulisRupiah(d.total) || '0'}</span>
            </button>
          ))}
        </div>
        <div className="flex shrink-0 items-center justify-end border-t border-slate-100 px-5 py-3">
          <PrimaButton variant="ghost" size="sm" disabled={sibuk} onClick={onTutup}>Batal</PrimaButton>
        </div>
      </div>
    </div>,
    wadah,
  );
}
