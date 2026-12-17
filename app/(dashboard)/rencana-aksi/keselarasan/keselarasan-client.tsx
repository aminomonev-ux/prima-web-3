'use client';
// Halaman baca-saja Keselarasan Renaksi · IKI · PK dengan tab E-Anggaran & Unduh Excel (butir 17/22).
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, FileSpreadsheet, RefreshCw, Loader2 } from 'lucide-react';
import PrimaButton from '@/components/ui/PrimaButton';
import ThemeToggle from '@/components/ui/ThemeToggle';
import UserBadge from '@/components/ui/UserBadge';
import type { DataKeselarasan } from '@/lib/data/keselarasan-server';

type Tab = 'iki' | 'pk' | 'ea';
type Saring = 'semua' | 'belum' | 'beda';

interface Props { tahun: number; username: string; role: string; themePreference: 'dark' | 'light' }

const fmtRp = (n: number) => 'Rp ' + Math.round(n).toLocaleString('id-ID');

export default function KeselarasanClient({ tahun: tahunAwal, username, role, themePreference }: Props) {
  const router = useRouter();
  const [tahun, setTahun] = useState(tahunAwal);
  const [data, setData] = useState<DataKeselarasan | null>(null);
  const [memuat, setMemuat] = useState(false);
  const [galat, setGalat] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('iki');
  const [saring, setSaring] = useState<Saring>('semua');

  const muat = useCallback(async (thn: number) => {
    setMemuat(true);
    setGalat(null);
    try {
      const res = await fetch(`/api/rencana-aksi/keselarasan?tahun=${thn}`);
      let json: { ok?: boolean; error?: string } & Partial<DataKeselarasan> = {};
      try { json = await res.json(); } catch { /* balasan bukan JSON */ }
      if (!res.ok || !json.ok) { setGalat(json.error ?? 'Gagal memuat data.'); setData(null); return; }
      setData(json as DataKeselarasan);
    } catch { setGalat('Gagal terhubung ke server.'); setData(null); }
    finally { setMemuat(false); }
  }, []);

  // eslint-disable-next-line react-hooks/set-state-in-effect -- pola muat-awal dari server
  useEffect(() => { void muat(tahun); }, [tahun, muat]);

  const baris = useMemo(() => {
    const semua = data?.baris ?? [];
    if (saring === 'belum') {
      if (tab === 'iki') return semua.filter(b => b.iki.dipakaiDraft + b.iki.dipakaiFinal === 0);
      if (tab === 'pk') return semua.filter(b => b.pk.master + b.pk.lampiranDraft + b.pk.lampiranFinal === 0);
      return semua.filter(b => (b.eanggaran?.pagu ?? 0) <= 0 && (b.eanggaran?.realKeu ?? 0) <= 0);
    }
    if (saring === 'beda') {
      if (tab === 'iki') return semua.filter(b => b.iki.beda);
      if (tab === 'pk') return semua.filter(b => b.pk.beda);
      return semua;
    }
    return semua;
  }, [data, tab, saring]);

  const r = data?.ringkasan;
  const tanpaAkses = data && (
    (tab === 'iki' && !data.akses.iki) || (tab === 'pk' && !data.akses.pk) || (tab === 'ea' && !data.akses.eanggaran)
  );

  return (
    <div style={{ minHeight: '100vh', background: 'var(--background)', color: 'var(--foreground)', padding: '0 0 48px' }}>
      <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '14px 22px', borderBottom: '1px solid var(--border)', background: 'var(--card)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button type="button" onClick={() => router.push('/rencana-aksi')} data-tooltip="Kembali ke Rencana Aksi" data-tooltip-pos="below"
            style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 32, height: 32, borderRadius: 8, border: '1px solid var(--border)', background: 'transparent', color: 'var(--foreground)', cursor: 'pointer' }}>
            <ArrowLeft size={15} />
          </button>
          <div>
            <h1 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>Keselarasan Renaksi · IKI · PK</h1>
            <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--muted-foreground)' }}>Baca-saja · Renaksi {tahun}</p>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
            Tahun
            <input type="number" value={tahun} min={2020} max={2100} onChange={e => { const n = Number(e.target.value); if (Number.isInteger(n) && n >= 2020 && n <= 2100) setTahun(n); }}
              style={{ width: 80, padding: '6px 8px', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--background)', color: 'var(--foreground)' }} />
          </label>
          <PrimaButton variant="ghost" size="sm" iconLeft={<RefreshCw size={14} />} onClick={() => void muat(tahun)} disabled={memuat}>Muat ulang</PrimaButton>
          <PrimaButton variant="success" size="sm" iconLeft={<FileSpreadsheet size={14} />} onClick={() => { const a = document.createElement('a'); a.href = `/api/rencana-aksi/keselarasan/excel?tahun=${tahun}`; a.download = `keselarasan-${tahun}.xlsx`; a.click(); }} disabled={!data}>Unduh Excel</PrimaButton>
          <ThemeToggle initialTheme={themePreference} />
          <UserBadge username={username} role={role} isLight={themePreference === 'light'} />
        </div>
      </header>

      <main style={{ maxWidth: 1240, margin: '0 auto', padding: '20px 22px' }}>
        {galat && <div style={{ padding: '10px 14px', borderRadius: 10, border: '1px solid var(--border)', background: 'var(--card)', marginBottom: 14, fontSize: 13 }}>{galat}</div>}
        {memuat && !data && <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: 'var(--muted-foreground)' }}><Loader2 size={16} className="prima-dock-putar" /> Memuat…</div>}

        {r && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10, marginBottom: 18 }}>
            <Kartu label="Indikator Renaksi" nilai={r.indikator} />
            <Kartu label="Dipakai IKI" nilai={r.dipakaiIki} onClick={() => { setTab('iki'); setSaring('semua'); }} />
            <Kartu label="Ada di PK" nilai={r.diPk} onClick={() => { setTab('pk'); setSaring('semua'); }} />
            <Kartu label={`Belum ke IKI${data?.akses.iki ? '' : ' (tanpa akses)'}`} nilai={r.belumIki} onClick={() => { setTab('iki'); setSaring('belum'); }} />
            <Kartu label={`Belum ke PK${data?.akses.pk ? '' : ' (tanpa akses)'}`} nilai={r.belumPk} onClick={() => { setTab('pk'); setSaring('belum'); }} />
            <Kartu label="Angka berbeda" nilai={r.beda} onClick={() => { setTab('iki'); setSaring('beda'); }} />
            <Kartu label={`Belum di E-Anggaran${data?.akses.eanggaran ? '' : ' (tanpa akses)'}`} nilai={r.belumEanggaran} onClick={() => { setTab('ea'); setSaring('belum'); }} />
          </div>
        )}

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>
          <div style={{ display: 'flex', gap: 6 }}>
            {(['iki', 'pk', 'ea'] as const).map(t => (
              <button key={t} type="button" onClick={() => setTab(t)}
                style={{ padding: '7px 13px', borderRadius: 8, fontSize: 12.5, fontWeight: 700, cursor: 'pointer', border: '1px solid var(--border)', background: tab === t ? 'var(--primary)' : 'var(--card)', color: tab === t ? 'var(--primary-foreground)' : 'var(--foreground)' }}>
                {t === 'iki' ? 'IKI' : t === 'pk' ? 'PK' : 'E-Anggaran'}
              </button>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            {(['semua', 'belum', 'beda'] as const).map(s => (
              <button key={s} type="button" onClick={() => setSaring(s)}
                style={{ padding: '6px 11px', borderRadius: 99, fontSize: 12, fontWeight: 600, cursor: 'pointer', border: '1px solid var(--border)', background: saring === s ? 'var(--accent)' : 'var(--card)', color: 'var(--foreground)' }}>
                {s === 'semua' ? 'Semua' : s === 'belum' ? 'Belum dipakai' : 'Angka berbeda'}
              </button>
            ))}
          </div>
        </div>

        {(data?.catatan ?? []).map((c, i) => (
          <p key={i} style={{ margin: '0 0 8px', fontSize: 12, color: 'var(--muted-foreground)' }}>{c}</p>
        ))}

        {tanpaAkses ? (
          <div style={{ padding: 22, borderRadius: 12, border: '1px solid var(--border)', background: 'var(--card)', fontSize: 13 }}>
            Anda tidak punya akses ke modul {tab === 'iki' ? 'IKI' : tab === 'pk' ? 'PK' : 'E-Anggaran'}.
          </div>
        ) : (
          <div style={{ overflowX: 'auto', border: '1px solid var(--border)', borderRadius: 12, background: 'var(--card)' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
              <thead>
                <tr style={{ textAlign: 'left', borderBottom: '1px solid var(--border)' }}>
                  <th style={th}>Tingkat</th><th style={th}>Entitas</th><th style={th}>Indikator</th><th style={th}>Target</th>
                  {tab === 'iki' && <><th style={th}>IKI DRAFT</th><th style={th}>IKI FINAL</th><th style={th}>Dokumen</th><th style={th}>Beda</th></>}
                  {tab === 'pk' && <><th style={th}>Master</th><th style={th}>Lampiran DRAFT</th><th style={th}>Lampiran FINAL</th><th style={th}>Beda</th></>}
                  {tab === 'ea' && <><th style={th}>Pagu</th><th style={th}>Realisasi</th><th style={th}>%</th><th style={th}>Tertaut</th></>}
                </tr>
              </thead>
              <tbody>
                {baris.map(b => (
                  <tr key={b.id} style={{ borderBottom: '1px solid var(--border)' }}>
                    <td style={td}>{b.level}</td><td style={td}>{b.entitas}</td><td style={td}>{b.indikator}</td><td style={td}>{b.target}</td>
                    {tab === 'iki' && <><td style={tdAngka}>{b.iki.dipakaiDraft}</td><td style={tdAngka}>{b.iki.dipakaiFinal}</td><td style={tdAngka}>{b.iki.dokumenDraft + b.iki.dokumenFinal}</td><td style={td}>{b.iki.beda ? 'Berbeda' : '—'}</td></>}
                    {tab === 'pk' && <><td style={tdAngka}>{b.pk.master}</td><td style={tdAngka}>{b.pk.lampiranDraft}</td><td style={tdAngka}>{b.pk.lampiranFinal}</td><td style={td}>{b.pk.beda ? 'Berbeda' : '—'}</td></>}
                    {tab === 'ea' && <><td style={tdAngka}>{b.eanggaran ? fmtRp(b.eanggaran.pagu) : '—'}</td><td style={tdAngka}>{b.eanggaran ? fmtRp(b.eanggaran.realKeu) : '—'}</td><td style={tdAngka}>{b.eanggaran?.persen == null ? '—' : `${b.eanggaran.persen.toLocaleString('id-ID')}%`}</td><td style={td}>{b.eanggaran?.tertaut ? 'Ya' : 'Belum'}</td></>}
                  </tr>
                ))}
                {baris.length === 0 && (
                  <tr><td colSpan={8} style={{ ...td, textAlign: 'center', color: 'var(--muted-foreground)', padding: 18 }}>Tidak ada baris untuk saringan ini.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </main>
    </div>
  );
}

function Kartu({ label, nilai, onClick }: { label: string; nilai: number; onClick?: () => void }) {
  return (
    <button type="button" onClick={onClick} disabled={!onClick}
      style={{ textAlign: 'left', padding: '12px 14px', borderRadius: 10, border: '1px solid var(--border)', background: 'var(--card)', color: 'var(--foreground)', cursor: onClick ? 'pointer' : 'default' }}>
      <div style={{ fontSize: 11, color: 'var(--muted-foreground)', marginBottom: 4 }}>{label}</div>
      <div style={{ fontSize: 20, fontWeight: 800 }}>{nilai}</div>
    </button>
  );
}

const th: React.CSSProperties = { padding: '10px 12px', fontWeight: 700, fontSize: 11.5, whiteSpace: 'nowrap' };
const td: React.CSSProperties = { padding: '9px 12px', verticalAlign: 'top' };
const tdAngka: React.CSSProperties = { ...td, fontFamily: 'var(--font-geist-mono)', whiteSpace: 'nowrap' };
