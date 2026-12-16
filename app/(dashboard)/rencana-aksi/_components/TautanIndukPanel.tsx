'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Link2, RefreshCw, Save } from 'lucide-react';
import PrimaButton from '@/components/ui/PrimaButton';
import { apiSimpanTautanInduk, apiTautanInduk } from '../_lib/api';
import {
  susunTautanInduk, LABEL_LEVEL_TAUTAN, type BarisTautanInduk,
} from '@/lib/renaksi/tautan-induk';

type Notif = { type: 'success' | 'info' | 'warning' | 'error'; message: string };

interface Props {
  tahun: number;
  bolehUbah: boolean;
  notify: (message: string, type?: Notif['type']) => void;
  onSaved?: () => void;
}

export default function TautanIndukPanel({ tahun, bolehUbah, notify, onSaved }: Props) {
  const [rows, setRows] = useState<BarisTautanInduk[]>([]);
  const [draft, setDraft] = useState<Record<number, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const muat = useCallback(async (signal?: AbortSignal) => {
    try {
      const data = await apiTautanInduk(tahun, signal);
      if (signal?.aborted) return;
      setRows(data);
      const susun = susunTautanInduk(data);
      const awal: Record<number, string> = {};
      for (const g of susun.grup) {
        for (const a of g.anak) {
          awal[a.id] = a.induk_indikator_id != null
            ? String(a.induk_indikator_id)
            : a.saran != null ? String(a.saran) : '';
        }
      }
      setDraft(awal);
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
      notify((e as Error).message || 'Gagal memuat tautan induk', 'error');
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [tahun, notify]);

  useEffect(() => {
    const c = new AbortController();
    queueMicrotask(() => {
      if (c.signal.aborted) return;
      setLoading(true);
      void muat(c.signal);
    });
    return () => c.abort();
  }, [muat]);

  const susun = useMemo(() => susunTautanInduk(rows), [rows]);
  const olehId = useMemo(() => new Map(rows.map(r => [r.id, r])), [rows]);
  const perubahan = useMemo(() => rows
    .filter(r => r.level !== 'tujuan')
    .map(r => {
      const nilai = draft[r.id] ?? '';
      const next = nilai ? Number(nilai) : null;
      return { row: r, next };
    })
    .filter(x => x.next !== (x.row.induk_indikator_id ?? null)), [rows, draft]);

  async function simpan() {
    if (!bolehUbah || saving || perubahan.length === 0) return;
    setSaving(true);
    setLoading(true);
    try {
      const res = await apiSimpanTautanInduk(tahun, perubahan.map(x => ({
        id: x.row.id, induk_indikator_id: x.next,
      })));
      notify(`Tautan induk tersimpan: ${res.diubah} baris berubah${res.dilewati ? `, ${res.dilewati} tidak berubah` : ''}.`, 'success');
      await muat();
      onSaved?.();
    } catch (e) {
      notify((e as Error).message || 'Gagal menyimpan tautan induk', 'error');
    } finally {
      setSaving(false);
    }
  }

  const kartu = [
    { label: 'Indikator anak', nilai: susun.ringkasan.total },
    { label: 'Sudah tertaut', nilai: susun.ringkasan.tertaut },
    { label: 'Belum tertaut', nilai: susun.ringkasan.kosong },
    { label: 'Entitas perlu keputusan', nilai: susun.ringkasan.perluKeputusan },
  ];
  const badgeTingkat = 'inline-flex shrink-0 items-center rounded-full bg-violet-50 px-2 py-0.5 text-[10px] font-bold text-violet-700';

  return (
    <div className="flex-1 overflow-y-auto p-4 md:p-6">
      <div className="mx-auto max-w-6xl space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-800">
              <Link2 className="h-4 w-4 shrink-0 text-[#7C5CFC]" /> Tautan Induk Indikator — {tahun}
            </h2>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-500">
              Indikator anak hanya bisa tertaut ke indikator satu tingkat di atas pada entitas yang sama.
              Bila calon induk lebih dari satu, pilih sendiri — tidak ada pembagian otomatis.
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <PrimaButton variant="ghost" iconLeft={<RefreshCw size={14} />} onClick={() => { setLoading(true); void muat(); }} disabled={loading || saving}>
              Muat ulang
            </PrimaButton>
            <PrimaButton variant="purple" iconLeft={<Save size={14} />} onClick={() => void simpan()}
              disabled={!bolehUbah || saving || loading || perubahan.length === 0}
              data-tooltip={!bolehUbah ? 'Izin Data Entry Anda hanya melihat' : perubahan.length === 0 ? 'Belum ada perubahan' : undefined}>
              {saving ? 'Menyimpan…' : `Simpan${perubahan.length ? ` (${perubahan.length})` : ''}`}
            </PrimaButton>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {kartu.map(k => (
            <div key={k.label} className="rounded-xl border border-slate-200 bg-white px-4 py-3">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{k.label}</div>
              <div className="mt-1 text-xl font-extrabold text-slate-800">{loading ? '…' : k.nilai}</div>
            </div>
          ))}
        </div>

        {loading ? (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">Memuat tautan induk…</div>
        ) : susun.grup.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
            Belum ada indikator anak untuk tahun {tahun}.
          </div>
        ) : (
          <div className="space-y-3">
            {susun.grup.map(g => (
              <section key={g.kunci} className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                <div className="border-b border-slate-200 px-4 py-3.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={badgeTingkat}>
                      {LABEL_LEVEL_TAUTAN[g.levelAnak]} → {LABEL_LEVEL_TAUTAN[g.levelInduk]}
                    </span>
                    <h3 className="min-w-0 text-sm font-bold leading-snug text-slate-800">{g.namaEntitas}</h3>
                    {g.perluKeputusan && (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700">
                        <AlertTriangle size={11} /> Perlu dipilih
                      </span>
                    )}
                  </div>
                  {g.namaInduk && (
                    <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500">
                      <span className="font-semibold text-slate-600">Induk:</span> {g.namaInduk}
                    </p>
                  )}
                </div>

                {g.calon.length === 0 && (
                  <div className="mx-4 mt-3 rounded-lg bg-rose-50 px-3 py-2 text-[11px] font-medium text-rose-700">
                    Belum ada indikator {LABEL_LEVEL_TAUTAN[g.levelInduk]} di entitas ini.
                  </div>
                )}

                <div className="overflow-x-auto">
                  <table className="w-full min-w-[720px] border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 text-left text-[10px] font-bold uppercase tracking-wide text-slate-500">
                        <th className="w-[37%] px-4 py-2.5">Indikator {LABEL_LEVEL_TAUTAN[g.levelAnak]}</th>
                        <th className="w-[39%] px-4 py-2.5">Indikator Induk ({LABEL_LEVEL_TAUTAN[g.levelInduk]})</th>
                        <th className="w-[24%] px-4 py-2.5">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {g.anak.map(a => {
                        const milik = a.induk_indikator_id;
                        const calonAda = milik != null && g.calon.some(c => c.id === milik);
                        const rowLama = milik != null && !calonAda ? olehId.get(milik) : undefined;
                        const nilai = draft[a.id] ?? '';
                        const belum = milik == null;
                        return (
                          <tr key={a.id} className="border-t border-slate-100 align-middle">
                            <td className="px-4 py-3 font-medium leading-relaxed text-slate-800">{a.indikator}</td>
                            <td className="px-4 py-3">
                              <select
                                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-[#7C5CFC] focus:outline-none focus:ring-2 focus:ring-[#7C5CFC]/15"
                                value={nilai}
                                disabled={!bolehUbah || g.calon.length === 0}
                                onChange={e => setDraft(d => ({ ...d, [a.id]: e.target.value }))}
                              >
                                <option value="">— Pilih indikator {LABEL_LEVEL_TAUTAN[g.levelInduk]} —</option>
                                {g.calon.map(c => <option key={c.id} value={c.id}>{c.indikator}</option>)}
                                {milik != null && !calonAda && (
                                  <option value={milik}>{rowLama?.indikator ?? 'Indikator'} (tautan tidak sah)</option>
                                )}
                              </select>
                            </td>
                            <td className="px-4 py-3 text-[11px]">
                              {!belum ? (
                                <div>
                                  <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${calonAda ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>
                                    <span className={`h-1.5 w-1.5 rounded-full ${calonAda ? 'bg-emerald-500' : 'bg-rose-500'}`} />
                                    {calonAda ? 'Tertaut' : 'Tautan tidak sah'}
                                  </span>
                                  {!calonAda && <div className="mt-1 text-[10px] text-rose-600">Pilih ulang indikator induk</div>}
                                </div>
                              ) : nilai ? (
                                <div>
                                  <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2 py-0.5 text-[10px] font-bold text-sky-700">
                                    <span className="h-1.5 w-1.5 rounded-full bg-sky-500" />
                                    {g.calon.length === 1 ? 'Disarankan otomatis' : 'Sudah dipilih'}
                                  </span>
                                  <div className="mt-1 text-[10px] text-slate-500">
                                    {g.calon.length === 1 ? 'Satu-satunya calon' : 'Belum disimpan'}
                                  </div>
                                </div>
                              ) : g.calon.length > 1 ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700">
                                  <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                                  Belum dipilih
                                </span>
                              ) : (
                                <span className="text-slate-500">Belum tertaut</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>
            ))}
          </div>
        )}

        {!bolehUbah && (
          <p className="text-[11px] font-semibold text-amber-700">
            Izin Data Entry Anda hanya melihat — tautan induk tidak bisa diubah dari akun ini.
          </p>
        )}
      </div>
    </div>
  );
}
