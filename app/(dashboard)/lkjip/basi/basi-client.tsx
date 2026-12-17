'use client';
// Halaman Data Modul Basi (butir 4): baca-saja, pemeriksaan di server lewat /api/lkjip/basi.
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, RefreshCw, Loader2, AlertTriangle } from 'lucide-react';
import PrimaButton from '@/components/ui/PrimaButton';
import ThemeToggle from '@/components/ui/ThemeToggle';
import UserBadge from '@/components/ui/UserBadge';
import type { BarisBasi } from '@/lib/lkjip/kesegaran';

interface Props { username: string; role: string; themePreference: 'dark' | 'light' }

export default function BasiClient({ username, role, themePreference }: Props) {
  const router = useRouter();
  const [tahun, setTahun] = useState(() => new Date().getFullYear());
  const [status, setStatus] = useState<'semua' | 'DRAFT' | 'FINAL'>('semua');
  const [baris, setBaris] = useState<BarisBasi[]>([]);
  const [jumlahDokumen, setJumlahDokumen] = useState(0);
  const [catatan, setCatatan] = useState<string[]>([]);
  const [galat, setGalat] = useState<string | null>(null);
  const [memuat, setMemuat] = useState(false);

  const muat = useCallback(async (thn: number, st: typeof status) => {
    setMemuat(true);
    setGalat(null);
    try {
      const res = await fetch(`/api/lkjip/basi?tahun=${thn}&status=${st}`);
      let json: { ok?: boolean; msg?: string; baris?: BarisBasi[]; jumlahDokumen?: number; lainBelumDiperiksa?: number } = {};
      try { json = await res.json(); } catch { /* bukan JSON */ }
      if (!res.ok || !json.ok) { setGalat(json.msg ?? 'Gagal memeriksa data modul.'); setBaris([]); setJumlahDokumen(0); return; }
      setBaris(json.baris ?? []);
      setJumlahDokumen(json.jumlahDokumen ?? 0);
      const c: string[] = [];
      if (json.lainBelumDiperiksa) c.push(`${json.lainBelumDiperiksa} dokumen lain belum diperiksa — batas 15 dokumen terbaru.`);
      setCatatan(c);
    } catch { setGalat('Gagal terhubung ke server.'); }
    finally { setMemuat(false); }
  }, []);

  // eslint-disable-next-line react-hooks/set-state-in-effect -- pola muat-awal dari server
  useEffect(() => { void muat(tahun, status); }, [tahun, status, muat]);

  return (
    <div style={{ minHeight: '100vh', background: 'var(--background)', color: 'var(--foreground)', paddingBottom: 48 }}>
      <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '14px 22px', borderBottom: '1px solid var(--border)', background: 'var(--card)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button type="button" onClick={() => router.push('/lkjip')} data-tooltip="Kembali ke E-LKJIP" data-tooltip-pos="below"
            style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 32, height: 32, borderRadius: 8, border: '1px solid var(--border)', background: 'transparent', color: 'var(--foreground)', cursor: 'pointer' }}>
            <ArrowLeft size={15} />
          </button>
          <div>
            <h1 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>Data Modul Basi</h1>
            <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--muted-foreground)' }}>Blok tertaut yang angkanya berubah di modul sumber</p>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
            Tahun
            <input type="number" value={tahun} min={2020} max={2100} onChange={e => { const n = Number(e.target.value); if (Number.isInteger(n) && n >= 2020 && n <= 2100) setTahun(n); }}
              style={{ width: 80, padding: '6px 8px', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--background)', color: 'var(--foreground)' }} />
          </label>
          <select value={status} onChange={e => setStatus(e.target.value as typeof status)}
            style={{ padding: '6px 8px', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--background)', color: 'var(--foreground)', fontSize: 12 }}>
            <option value="semua">Semua status</option>
            <option value="DRAFT">DRAFT</option>
            <option value="FINAL">FINAL</option>
          </select>
          <PrimaButton variant="ghost" size="sm" iconLeft={<RefreshCw size={14} />} onClick={() => void muat(tahun, status)} disabled={memuat}>Periksa ulang</PrimaButton>
          <ThemeToggle initialTheme={themePreference} />
          <UserBadge username={username} role={role} isLight={themePreference === 'light'} />
        </div>
      </header>

      <main style={{ maxWidth: 1120, margin: '0 auto', padding: '20px 22px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14, fontSize: 13 }}>
          <span style={{ fontWeight: 800, fontSize: 18 }}>{jumlahDokumen} dokumen</span>
          <span style={{ color: 'var(--muted-foreground)' }}>· {baris.length} blok basi</span>
          {memuat && <Loader2 size={15} className="prima-dock-putar" />}
        </div>
        {galat && <div style={{ padding: '10px 14px', borderRadius: 10, border: '1px solid var(--border)', background: 'var(--card)', marginBottom: 12, fontSize: 13 }}>{galat}</div>}
        {catatan.map((c, i) => <p key={i} style={{ margin: '0 0 8px', fontSize: 12, color: 'var(--muted-foreground)' }}>{c}</p>)}
        <p style={{ margin: '0 0 14px', fontSize: 12, color: 'var(--muted-foreground)' }}>Perbarui tetap dilakukan di dalam dokumen — halaman ini tidak mengubah apa pun.</p>

        {baris.length === 0 && !memuat ? (
          <div style={{ padding: 22, borderRadius: 12, border: '1px solid var(--border)', background: 'var(--card)', fontSize: 13 }}>
            Tidak ada blok tertaut yang basi untuk saringan ini.
          </div>
        ) : (
          <div style={{ overflowX: 'auto', border: '1px solid var(--border)', borderRadius: 12, background: 'var(--card)' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
              <thead>
                <tr style={{ textAlign: 'left', borderBottom: '1px solid var(--border)' }}>
                  <th style={th}>Dokumen</th><th style={th}>Status</th><th style={th}>Letak</th><th style={th}>Blok</th><th style={th}>Sumber</th>
                </tr>
              </thead>
              <tbody>
                {baris.map(b => (
                  <tr key={`${b.dokumenId}-${b.blockId}`} style={{ borderBottom: '1px solid var(--border)' }}>
                    <td style={td}>
                      <a href={`/lkjip/${b.dokumenId}`} style={{ color: 'var(--foreground)', fontWeight: 700, textDecoration: 'underline' }}>{b.judulDokumen}</a>
                    </td>
                    <td style={td}>{b.status}</td>
                    <td style={td}>{b.letak || '—'}</td>
                    <td style={td}><AlertTriangle size={13} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 5 }} />{b.judulBlok}</td>
                    <td style={td}>{b.ringkas}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>
    </div>
  );
}

const th: React.CSSProperties = { padding: '10px 12px', fontWeight: 700, fontSize: 11.5, whiteSpace: 'nowrap' };
const td: React.CSSProperties = { padding: '9px 12px', verticalAlign: 'top' };
