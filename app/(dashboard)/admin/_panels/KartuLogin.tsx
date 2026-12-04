'use client';
/* eslint-disable react-hooks/set-state-in-effect -- pola muat-awal panel Admin */
// app/(dashboard)/admin/_panels/KartuLogin.tsx — kartu login 24 jam di atas tab Insiden (bekas tab Monitor, §3/§6.4).
// Daftar log 200 baris Monitor tidak ikut: Jejak Audit sudah menyaring per modul & tanggal, dan sandi salah beruntun
// kini dikenali aturan A1a/A1b, bukan dibaca mata dari daftar.
import { useCallback, useEffect, useState } from 'react';
import { fetchJson } from '@/lib/shared/api';
import { type ChartSlot } from './_shared';

export function KartuLogin({ segarkan }: { segarkan: number }) {
  const [chart, setChart] = useState<ChartSlot[]>([]);
  const [totals, setTotals] = useState<Record<string, number>>({});
  const [loading, setLoad] = useState(false);

  const load = useCallback(async () => {
    setLoad(true);
    try {
      const r = await fetchJson('/api/admin/attack-monitor');
      if (r.ok) {
        const a = r as { chart?: ChartSlot[]; totals?: Record<string, number> };
        setChart(a.chart ?? []); setTotals(a.totals ?? {});
      }
    } finally { setLoad(false); }
  }, []);

  useEffect(() => { void load(); }, [load, segarkan]);

  const maxVal = Math.max(...chart.flatMap((s) => [s.login, s.failed, s.blocked]), 1);
  const STATS = [
    { label: 'AKUN DIKUNCI', val: totals.total_locked ?? 0, color: 'red', sub: '5× sandi salah' },
    { label: 'LOGIN GAGAL', val: totals.total_failed ?? 0, color: 'yellow', sub: 'Kata sandi salah' },
    { label: 'LOGIN DITAHAN', val: totals.total_blocked ?? 0, color: 'yellow', sub: 'Batas laju / akun nonaktif' },
    { label: 'LOGIN BERHASIL', val: totals.total_login ?? 0, color: 'green', sub: 'Berhasil masuk' },
    { label: 'SEMUA PERISTIWA', val: totals.total_all ?? 0, color: 'cyan', sub: '24 jam terakhir' },
  ];

  return (
    <>
      <div className="ap-grid5">
        {STATS.map(({ label, val, color, sub }) => (
          <div key={label} className="ap-kpi">
            <div className="ap-kpi-label">{label}</div>
            <div className={`ap-kpi-value ${color}`}>{val}</div>
            <div className="ap-kpi-sub">{sub}</div>
          </div>
        ))}
      </div>

      <div className="ap-card" style={{ marginBottom: 16 }}>
        <div className="ap-card-title">AKTIVITAS LOGIN PER JAM, 12 JAM TERAKHIR</div>
        {loading && chart.length === 0 ? (
          <div style={{ textAlign: 'center', padding: 24, color: 'var(--ap-dim)' }}>MEMUAT…</div>
        ) : chart.length === 0 ? (
          <div style={{ textAlign: 'center', padding: 24, color: 'var(--ap-dim)' }}>Belum ada data</div>
        ) : (
          <>
            <div style={{ display: 'flex', gap: 14, marginBottom: 10, flexWrap: 'wrap' }}>
              {[['var(--ap-ok-fg)', 'BERHASIL'], ['var(--ap-bad-fg)', 'GAGAL'], ['var(--ap-warn-fg)', 'DITAHAN / DIKUNCI']].map(([c, l]) => (
                <div key={l} style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 10, color: 'var(--ap-dim)' }}>
                  <div style={{ width: 10, height: 10, background: c, borderRadius: 2 }} />
                  {l}
                </div>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 3, alignItems: 'flex-end', height: 110, padding: '0 2px' }}>
              {chart.map((slot, i) => (
                <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
                  <div style={{ display: 'flex', gap: 1, alignItems: 'flex-end', width: '100%', height: 90 }}>
                    {[{ v: slot.login, c: 'var(--ap-ok-fg)' }, { v: slot.failed, c: 'var(--ap-bad-fg)' }, { v: slot.blocked, c: 'var(--ap-warn-fg)' }].map((b, bi) => (
                      <div key={bi} style={{ flex: 1, height: `${(b.v / maxVal) * 86 + 2}px`, background: b.c, borderRadius: '2px 2px 0 0', minHeight: 2, opacity: .85 }} />
                    ))}
                  </div>
                  <div style={{ fontSize: 8, color: 'var(--ap-dim)', whiteSpace: 'nowrap' }}>{slot.label}</div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </>
  );
}
