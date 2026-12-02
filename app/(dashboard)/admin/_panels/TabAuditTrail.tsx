'use client';
/* eslint-disable react-hooks/set-state-in-effect -- pola muat-awal lama, dipindah apa adanya dari admin-client.tsx */
// app/(dashboard)/admin/_panels/TabAuditTrail.tsx
// Saringan jenis/modul dari daftar runtime `lib/security/jenis-audit.ts` (Pusat Kendali J1) —
// dulu 11 jenis diketik tangan dari 226 yang ada.
import { useState, useEffect, useCallback, useMemo } from 'react';
import { RefreshCw, ChevronLeft, ChevronRight } from 'lucide-react';
import PrimaButton from '@/components/ui/PrimaButton';
import { fetchJson } from '@/lib/shared/api';
import { fmtTs, type AuditRow } from './_shared';
import { JENIS_AUDIT, MODUL_AUDIT, jenisMilikModul, nadaJenisAudit, type ModulAudit } from '@/lib/security/jenis-audit';

const KELAS_NADA = { merah: 'badge-red', hijau: 'badge-green', abu: 'badge-gray', kuning: 'badge-yellow' } as const;

export function TabAuditTrail() {
  const [rows,   setRows]   = useState<AuditRow[]>([]);
  const [loading,setLoad]   = useState(false);
  const [event,  setEvent]  = useState('');
  const [modul,  setModul]  = useState<'' | ModulAudit>('');
  const [user,   setUser]   = useState('');
  const [cari,   setCari]   = useState('');
  const [dari,   setDari]   = useState('');
  const [sampai, setSampai] = useState('');
  const pilihanJenis = useMemo(() => [...(modul ? jenisMilikModul(modul) : JENIS_AUDIT)].sort(), [modul]);
  const [page,   setPage]   = useState(1);
  const [pages,  setPages]  = useState(1);
  const [total,  setTotal]  = useState(0);

  const load = useCallback(async(pg=1)=>{
    setLoad(true);
    try {
      const p = new URLSearchParams({page:String(pg),limit:'50'});
      if (event)  p.set('event',event);
      if (modul)  p.set('modul',modul);
      if (user)   p.set('username',user);
      if (cari)   p.set('q',cari);
      if (dari)   p.set('from',dari);
      if (sampai) p.set('to',sampai);
      const r = await fetchJson<AuditRow[]>(`/api/admin/audit-log?${p}`);
      if (r.ok && r.data) {
        const pg2 = (r as { pagination?: { page: number; totalPages: number; total: number } }).pagination;
        setRows(r.data);
        if (pg2) { setPage(pg2.page); setPages(pg2.totalPages); setTotal(pg2.total); }
      }
    } finally { setLoad(false); }
  },[event,modul,user,cari,dari,sampai]);

  useEffect(()=>{ load(1); },[load]);

  function eventBadge(ev:string) {
    return <span className={`ap-badge ${KELAS_NADA[nadaJenisAudit(ev)]}`}>{ev}</span>;
  }

  return (
    <div>
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:12,flexWrap:'wrap',gap:8}}>
        <div className="ap-section-title" style={{margin:0}}>JEJAK AUDIT: {total} ENTRI</div>
        <div className="ap-row">
          <select className="ap-select" value={modul} aria-label="Saring modul"
            onChange={e=>{ setModul(e.target.value as '' | ModulAudit); setEvent(''); }}>
            <option value="">Semua modul</option>
            {MODUL_AUDIT.map(m=><option key={m.kunci} value={m.kunci}>{m.label}</option>)}
          </select>
          <select className="ap-select" value={event} aria-label="Saring jenis peristiwa" onChange={e=>setEvent(e.target.value)}>
            <option value="">Semua jenis ({pilihanJenis.length})</option>
            {pilihanJenis.map(e=><option key={e} value={e}>{e}</option>)}
          </select>
          <input className="ap-input" style={{width:150}} type="date" aria-label="Dari tanggal" value={dari} max={sampai||undefined} onChange={e=>setDari(e.target.value)}/>
          <input className="ap-input" style={{width:150}} type="date" aria-label="Sampai tanggal" value={sampai} min={dari||undefined} onChange={e=>setSampai(e.target.value)}/>
          <input className="ap-input" style={{width:150}} placeholder="Saring username…" value={user} onChange={e=>setUser(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')load(1);}}/>
          <input className="ap-input" style={{width:170}} placeholder="Cari di detail…" value={cari} onChange={e=>setCari(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')load(1);}}/>
          <PrimaButton variant="ghost" size="sm" iconLeft={<RefreshCw size={12}/>} onClick={()=>load(1)} disabled={loading} aria-label="Muat ulang jejak audit"/>
        </div>
      </div>
      <div className="ap-table-wrap">
        <table className="ap-table">
          <thead><tr><th>WAKTU</th><th>EVENT</th><th>USERNAME</th><th>IP</th><th>DETAIL</th></tr></thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={5} style={{textAlign:'center',padding:24,color:'var(--ap-dim)'}}>MEMUAT…</td></tr>
            ) : rows.length === 0 ? (
              <tr><td colSpan={5} style={{textAlign:'center',padding:24,color:'var(--ap-dim)'}}>Tidak ada data</td></tr>
            ) : rows.map(r=>(
              <tr key={r.id}>
                <td style={{fontSize:11,color:'var(--ap-dim)',whiteSpace:'nowrap'}}>{fmtTs(r.created_at)}</td>
                <td>{eventBadge(r.event_type)}</td>
                <td style={{fontWeight:700,color:'var(--ap-fg)'}}>{r.username??'-'}</td>
                <td style={{fontSize:11,fontFamily:"'JetBrains Mono',monospace",color:'var(--ap-dim)'}}>{r.ip_address??'-'}</td>
                <td style={{fontSize:11,color:'var(--ap-fg2)'}}>{r.detail??'-'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {pages > 1 && (
        <div style={{display:'flex',justifyContent:'center',gap:8,marginTop:12}}>
          <button className="ap-btn ap-btn-cyan" disabled={page<=1} onClick={()=>load(page-1)}><ChevronLeft size={12}/></button>
          <span style={{fontSize:11,color:'var(--ap-dim)',alignSelf:'center'}}>Hal {page}/{pages}</span>
          <button className="ap-btn ap-btn-cyan" disabled={page>=pages} onClick={()=>load(page+1)}><ChevronRight size={12}/></button>
        </div>
      )}
    </div>
  );
}
