'use client';
/* eslint-disable react-hooks/set-state-in-effect -- pola muat-awal lama, dipindah apa adanya dari admin-client.tsx */
// app/(dashboard)/admin/_panels/TabSecurityStatus.tsx
import { formatUkuran, type UkuranTabel } from '@/lib/admin/ukuran-tabel';
import { useState, useEffect, useCallback } from 'react';
import { Shield, RefreshCw } from 'lucide-react';
import PrimaButton from '@/components/ui/PrimaButton';
import { fetchJson } from '@/lib/shared/api';
import { APP_STATUS_LABELS, type AppStatus } from './_shared';
import { bacaKeadaan, LABEL_KEADAAN } from '@/lib/registry/apps';
import {
  susunStatusKeamanan, tingkatKeamanan, type BarisStatus, type FaktaHeader, type FaktaServer, type Nada, type TingkatKeamanan,
} from '@/lib/admin/status-keamanan';
import { barisMesin, type FaktaMesin } from '@/lib/admin/kesehatan-aturan';

// Checklist DIHITUNG dari setelan nyata (Pusat Kendali S1): dulu 10 baris `ok: true` ditulis tangan,
// termasuk "HTTPS / HSTS ✓" di server HTTP. Aturannya di lib/admin/status-keamanan.ts.
const WARNA_NADA: Record<Nada, { fg: string; bg: string; line: string; tanda: string }> = {
  ok:      { fg: 'var(--ap-ok-fg)',   bg: 'var(--ap-ok-bg)',   line: 'var(--ap-ok-line)',   tanda: '✓' },
  waspada: { fg: 'var(--ap-warn-fg)', bg: 'var(--ap-warn-bg)', line: 'var(--ap-warn-line)', tanda: '!' },
  bahaya:  { fg: 'var(--ap-bad-fg)',  bg: 'var(--ap-bad-bg)',  line: 'var(--ap-bad-line)',  tanda: '✗' },
  catatan: { fg: 'var(--ap-info)',    bg: 'var(--ap-info-bg)', line: 'var(--ap-info-line)', tanda: 'i' },
};
const NADA_TINGKAT: Record<TingkatKeamanan, Nada> = { 'AMAN': 'ok', 'PERLU PERHATIAN': 'waspada', 'BAHAYA': 'bahaya' };

/** Header dibaca dari jawaban halaman ini sendiri — bukti bahwa proxy & next.config memasangnya. */
async function bacaHeaderHalaman(): Promise<FaktaHeader | null> {
  try {
    const r = await fetch(window.location.pathname, { method: 'HEAD', cache: 'no-store', credentials: 'same-origin' });
    return {
      csp: Boolean(r.headers.get('content-security-policy')),
      xFrame: Boolean(r.headers.get('x-frame-options')),
      hsts: Boolean(r.headers.get('strict-transport-security')),
    };
  } catch { return null; }
}

export function TabSecurityStatus() {
  const [stats,  setStats]  = useState<{users:Record<string,number>;sessions:Record<string,number>}|null>(null);
  const [appSt,  setAppSt]  = useState<AppStatus>({});
  const [loading,setLoad]   = useState(false);
  const [fakta,  setFakta]  = useState<FaktaServer|null>(null);
  const [header, setHeader] = useState<FaktaHeader|null>(null);
  const [mesin,  setMesin]  = useState<FaktaMesin|null>(null);
  const [tabel,  setTabel]  = useState<UkuranTabel[]|null>(null);

  const load = useCallback(async()=>{
    setLoad(true);
    try {
      const [ss,as,hd] = await Promise.all([
        fetchJson('/api/admin/system-status'),
        fetchJson<AppStatus>('/api/admin/app-status'),
        bacaHeaderHalaman(),
      ]);
      if (ss.ok) {
        const s = ss as { users?: Record<string,number>; sessions?: Record<string,number>; fakta?: FaktaServer; mesin?: FaktaMesin; tabel?: UkuranTabel[]|null };
        if (s.users && s.sessions) setStats({ users: s.users, sessions: s.sessions });
        if (s.fakta) setFakta(s.fakta);
        setMesin(s.mesin ?? null);
        setTabel(s.tabel ?? null);
      }
      setHeader(hd);
      if (as.ok && as.data) setAppSt(as.data);
    } finally { setLoad(false); }
  },[]);

  useEffect(()=>{ load(); },[load]);

  const onlineCount  = Object.values(appSt).filter(v=>v==='online').length;
  const totalApps    = Object.keys(APP_STATUS_LABELS).length;
  const cek: BarisStatus[] = fakta ? susunStatusKeamanan(fakta, header) : [];
  const passedChecks = cek.filter(c=>c.nada==='ok'||c.nada==='catatan').length;
  const secLevel: TingkatKeamanan | null = fakta ? tingkatKeamanan(cek) : null;
  const warna    = WARNA_NADA[secLevel ? NADA_TINGKAT[secLevel] : 'catatan'];
  const secColor = warna.fg;

  return (
    <div>
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:16}}>
        <div className="ap-section-title" style={{margin:0}}>STATUS KEAMANAN</div>
        <PrimaButton variant="ghost" size="sm" iconLeft={<RefreshCw size={12}/>} onClick={load} disabled={loading}>MUAT ULANG</PrimaButton>
      </div>

      {/* Security Level Banner */}
      <div style={{background:warna.bg,
        border:`1px solid ${warna.line}`,borderRadius:10,padding:'16px 24px',marginBottom:16,
        display:'flex',alignItems:'center',justifyContent:'space-between',flexWrap:'wrap',gap:12}}>
        <div style={{display:'flex',alignItems:'center',gap:16}}>
          <div style={{width:56,height:56,borderRadius:'50%',border:`3px solid ${secColor}`,
            display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',
            background:warna.bg}}>
            <Shield size={22} color={secColor}/>
          </div>
          <div>
            <div style={{fontSize:11,color:'var(--ap-dim)',letterSpacing:2,marginBottom:2}}>TINGKAT KEAMANAN</div>
            <div style={{fontSize:22,fontWeight:800,color:secColor,letterSpacing:3,fontFamily:"var(--font-jakarta),sans-serif"}}>{secLevel ?? 'MEMUAT…'}</div>
          </div>
        </div>
        <div style={{display:'flex',gap:24,flexWrap:'wrap'}}>
          {[['LOLOS PERIKSA',fakta?`${passedChecks}/${cek.length}`:'-','var(--ap-ok-fg)'],
            ['PENGGUNA AKTIF',stats?.users?.aktif??'-','var(--ap-aksen)'],
            ['SESI AKTIF',stats?.sessions?.aktif??'-','var(--ap-aksen)'],
            ['MODUL AKTIF',`${onlineCount}/${totalApps}`,'var(--ap-ok-fg)'],
          ].map(([l,v,c])=>(
            <div key={l as string} style={{textAlign:'center'}}>
              <div style={{fontSize:9,color:'var(--ap-dim)',letterSpacing:1.5,marginBottom:3}}>{l as string}</div>
              <div style={{fontSize:20,fontWeight:400,color:c as string,fontFamily:"'JetBrains Mono',monospace"}}>{v as string}</div>
            </div>
          ))}
        </div>
      </div>

      <div style={{display:'grid',gridTemplateColumns:'1fr 1fr 1fr',gap:12}}>
        {/* Kolom kiri: checklist + mesin bertumpuk, supaya kartu mesin tidak terdorong ke bawah kolom kanan yang tinggi. */}
        <div style={{gridColumn:'span 2',display:'flex',flexDirection:'column',gap:12,minWidth:0}}>
        {/* Security Checklist */}
        <div className="ap-card">
          <div className="ap-card-title">DAFTAR PERIKSA KEAMANAN</div>
          <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:'2px 16px'}}>
            {cek.map(({kunci,label,nada,nilai,catatan})=>{
              const w = WARNA_NADA[nada];
              return (
              <div key={kunci} style={{padding:'7px 0',borderBottom:'1px solid var(--ap-line-tipis)'}}>
                <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:8}}>
                  <div style={{display:'flex',alignItems:'center',gap:8}}>
                    <span style={{width:16,height:16,borderRadius:4,background:w.bg,border:`1px solid ${w.line}`,
                      display:'flex',alignItems:'center',justifyContent:'center',fontSize:9,
                      color:w.fg,flexShrink:0,fontWeight:700}}>{w.tanda}</span>
                    <span style={{fontSize:11,color:'var(--ap-fg2)'}}>{label}</span>
                  </div>
                  <span style={{fontSize:10,color:nada==='ok'?'var(--ap-dim)':w.fg,fontFamily:"'JetBrains Mono',monospace",textAlign:'right'}}>{nilai}</span>
                </div>
                {catatan && nada!=='ok' && <div style={{fontSize:10,color:'var(--ap-dim)',margin:'3px 0 0 24px'}}>{catatan}</div>}
              </div>
              );
            })}
            {!fakta && <div style={{fontSize:11,color:'var(--ap-dim)',padding:'8px 0'}}>{loading?'Memuat…':'Status tidak terbaca. Tekan Muat ulang.'}</div>}
          </div>
        </div>

        {/* K2/K3/K5 — kesehatan mesin. Sengaja kartu terpisah: tidak ikut menurunkan TINGKAT KEAMANAN. */}
        <div className="ap-card">
          <div className="ap-card-title">MESIN & PEMASANGAN</div>
          {mesin ? barisMesin(mesin).map(({kunci,label,nada,nilai,catatan})=>{
            const w = WARNA_NADA[nada];
            return (
              <div key={kunci} style={{padding:'7px 0',borderBottom:'1px solid var(--ap-line-tipis)'}}>
                <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:8,flexWrap:'wrap'}}>
                  <div style={{display:'flex',alignItems:'center',gap:8}}>
                    <span style={{width:16,height:16,borderRadius:4,background:w.bg,border:`1px solid ${w.line}`,
                      display:'flex',alignItems:'center',justifyContent:'center',fontSize:9,
                      color:w.fg,flexShrink:0,fontWeight:700}}>{w.tanda}</span>
                    <span style={{fontSize:11,color:'var(--ap-fg2)'}}>{label}</span>
                  </div>
                  <span style={{fontSize:10,color:nada==='ok'?'var(--ap-dim)':w.fg,fontFamily:"'JetBrains Mono',monospace",textAlign:'right'}}>{nilai}</span>
                </div>
                {catatan && nada!=='ok' && <div style={{fontSize:10,color:'var(--ap-dim)',margin:'3px 0 0 24px',overflowWrap:'anywhere'}}>{catatan}</div>}
              </div>
            );
          }) : <div style={{fontSize:11,color:'var(--ap-dim)',padding:'8px 0'}}>{loading?'Memuat…':'Tidak terbaca. Tekan Muat ulang.'}</div>}
        </div>
        </div>

        {/* Right column */}
        <div style={{display:'flex',flexDirection:'column',gap:12}}>
          <div className="ap-card">
            <div className="ap-card-title">STATUS APLIKASI</div>
            {Object.entries(APP_STATUS_LABELS).map(([key,label])=>(
              <div key={key} style={{display:'flex',justifyContent:'space-between',alignItems:'center',padding:'5px 0',borderBottom:'1px solid var(--ap-line-tipis)'}}>
                <span style={{fontSize:11,color:'var(--ap-fg2)'}}>{label}</span>
                <span className={`ap-badge ${appSt[key]==='online'||!appSt[key]?'badge-green':'badge-yellow'}`} style={{fontSize:9}}>
                  {LABEL_KEADAAN[bacaKeadaan(appSt[key])]}
                </span>
              </div>
            ))}
          </div>
          <div className="ap-card">
            <div className="ap-card-title">STATISTIK SESI</div>
            {[['Total',stats?.sessions?.total??'-','cyan'],['Aktif',stats?.sessions?.aktif??'-','green'],
              ['Diam >30 menit',stats?.sessions?.idle??'-','yellow'],['Terkunci',stats?.users?.locked??'-','red'],
              ['Menunggu',stats?.users?.menunggu??'-','yellow'],
            ].map(([k,v,c])=>(
              <div key={k as string} style={{display:'flex',justifyContent:'space-between',padding:'5px 0',borderBottom:'1px solid var(--ap-line-tipis)',fontSize:11}}>
                <span style={{color:'var(--ap-dim)'}}>{k as string}</span>
                <span className={c as string} style={{fontFamily:"'JetBrains Mono',monospace",fontWeight:700}}>{v as string}</span>
              </div>
            ))}
          </div>
          {/* R2 — baca saja. Jumlah baris InnoDB adalah perkiraan; ukurannya yang dipakai mengurutkan. */}
          <div className="ap-card">
            <div className="ap-card-title">10 TABEL TERBESAR</div>
            {tabel ? tabel.map((t)=>(
              <div key={t.nama} style={{display:'flex',justifyContent:'space-between',gap:8,padding:'5px 0',borderBottom:'1px solid var(--ap-line-tipis)',fontSize:11}}>
                <span style={{color:'var(--ap-fg2)',fontFamily:"'JetBrains Mono',monospace",overflowWrap:'anywhere'}}>{t.nama}</span>
                <span style={{color:'var(--ap-dim)',fontFamily:"'JetBrains Mono',monospace",whiteSpace:'nowrap'}}>
                  {formatUkuran(t.data+t.indeks)} · ±{t.baris.toLocaleString('id-ID')} baris
                </span>
              </div>
            )) : <div style={{fontSize:11,color:'var(--ap-dim)',padding:'8px 0'}}>{loading?'Memuat…':'Tidak terbaca.'}</div>}
            <div style={{fontSize:10,color:'var(--ap-dim)',marginTop:6}}>Ukuran mencakup data dan indeks. Jumlah baris adalah perkiraan MySQL, bukan hitungan pasti.</div>
          </div>
        </div>
      </div>
    </div>
  );
}

