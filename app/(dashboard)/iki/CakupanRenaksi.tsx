'use client';
// Bagian "Dipakai di IKI" di beranda IKI (butir 10): indikator Renaksi tahun ini dan pemakainya.
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { BarisCakupan } from '@/lib/iki/cakupan';

export default function CakupanRenaksi({ tahun }: { tahun: string }) {
  const [baris, setBaris] = useState<BarisCakupan[]>([]);
  const [tautanYatim, setTautanYatim] = useState(0);
  const [hanyaBelum, setHanyaBelum] = useState(false);
  const [galat, setGalat] = useState<string | null>(null);

  const muat = useCallback(async (thn: string) => {
    setGalat(null);
    try {
      const res = await fetch(`/api/iki/cakupan-renaksi?tahun=${encodeURIComponent(thn)}`);
      let json: { ok?: boolean; message?: string; baris?: BarisCakupan[]; tautanYatim?: number } = {};
      try { json = await res.json(); } catch { /* bukan JSON */ }
      if (!res.ok || !json.ok) { setGalat(json.message ?? 'Gagal memuat cakupan.'); setBaris([]); return; }
      setBaris(json.baris ?? []);
      setTautanYatim(json.tautanYatim ?? 0);
    } catch { setGalat('Gagal terhubung ke server.'); }
  }, []);

  // eslint-disable-next-line react-hooks/set-state-in-effect -- pola muat-awal dari server
  useEffect(() => { void muat(tahun); }, [tahun, muat]);

  const tampil = useMemo(
    () => (hanyaBelum ? baris.filter(b => b.dipakaiDraft + b.dipakaiFinal === 0) : baris),
    [baris, hanyaBelum],
  );

  return (
    <div className="iki-card" style={{ padding: 14, marginTop: 16 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', marginBottom: 10 }}>
        <b style={{ fontSize: 13 }}>Dipakai di IKI · Renaksi {tahun}</b>
        <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, cursor: 'pointer' }}>
          <input type="checkbox" checked={hanyaBelum} onChange={e => setHanyaBelum(e.target.checked)} /> Belum dipakai
        </label>
      </div>
      {galat && <p style={{ margin: '0 0 8px', fontSize: 12 }}>{galat}</p>}
      {tautanYatim > 0 && <p style={{ margin: '0 0 8px', fontSize: 12 }}>{tautanYatim} tautan ke baris Renaksi yang sudah tidak ada.</p>}
      {tampil.length === 0 ? (
        <p style={{ margin: 0, fontSize: 12 }}>{baris.length === 0 ? 'Tidak ada indikator Renaksi untuk tahun ini.' : 'Semua indikator sudah dipakai di IKI.'}</p>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
            <thead>
              <tr style={{ textAlign: 'left' }}>
                <th style={th}>Tingkat</th><th style={th}>Entitas</th><th style={th}>Indikator</th><th style={th}>Target</th>
                <th style={th}>DRAFT</th><th style={th}>FINAL</th><th style={th}>Dokumen</th>
              </tr>
            </thead>
            <tbody>
              {tampil.map(b => (
                <tr key={b.renaksi_id}>
                  <td style={td}>{b.level}</td><td style={td}>{b.entitas}</td><td style={td}>{b.indikator}</td><td style={td}>{b.target_tahunan}</td>
                  <td style={td}>{b.dipakaiDraft}</td><td style={td}>{b.dipakaiFinal}</td>
                  <td style={td}>{b.dokumen.length ? b.dokumen.map(d => (
                    <a key={d.id} href={`/iki/${d.id}`} style={{ marginRight: 6, textDecoration: 'underline' }}>#{d.id} ({d.status})</a>
                  )) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

const th: React.CSSProperties = { padding: '6px 8px', fontWeight: 700, fontSize: 11, whiteSpace: 'nowrap' };
const td: React.CSSProperties = { padding: '5px 8px', verticalAlign: 'top' };
