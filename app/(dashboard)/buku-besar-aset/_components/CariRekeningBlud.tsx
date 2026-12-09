'use client';
// Pencarian gabungan Master Akun + Kode Besar BLUD (CONCEPT-bba-master-kategori §3.1) — dipakai tab Rekening dan
// form Master Barang. Hanya memulangkan pilihannya; yang menulis tetap pemanggilnya.
import { useEffect, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import { fetchJson } from '@/lib/shared/api';
import { BATAS_CARI_REKENING, type RekeningBludItem } from '@/lib/bba/kategori';

const MONO = "'JetBrains Mono', ui-monospace, monospace";
type Warna = { card: string; text: string; sub: string; border: string };

export default function CariRekeningBlud({ c, inp, onPilih, placeholder }: { c: Warna; inp: React.CSSProperties; onPilih: (r: RekeningBludItem) => void; placeholder?: string }) {
  const [q, setQ] = useState('');
  const [hasil, setHasil] = useState<RekeningBludItem[]>([]);
  const [terpotong, setTerpotong] = useState(false);
  const [terbuka, setTerbuka] = useState(false);
  const giliran = useRef(0);

  useEffect(() => {
    const kata = q.trim();
    if (kata.length < 2) return;
    const ke = ++giliran.current;
    const t = setTimeout(async () => {
      const d = await fetchJson<unknown>(`/api/buku-besar-aset/kategori?rekening=${encodeURIComponent(kata)}`);
      // Jawaban terlambat (ketikan sudah berganti) dibuang.
      if (ke !== giliran.current) return;
      const isi = d.ok ? (d as unknown as { data: RekeningBludItem[]; terpotong?: boolean }) : null;
      setHasil(isi?.data ?? []);
      setTerpotong(!!isi?.terpotong);
      setTerbuka(true);
    }, 300);
    return () => clearTimeout(t);
  }, [q]);

  return (
    <div style={{ position: 'relative' }}>
      <Search size={14} style={{ position: 'absolute', left: 10, top: 10, color: c.sub }} />
      <input value={q} onChange={e => { setQ(e.target.value); if (e.target.value.trim().length < 2) setTerbuka(false); }} onFocus={() => hasil.length && setTerbuka(true)}
        onBlur={() => setTimeout(() => setTerbuka(false), 150)}
        placeholder={placeholder ?? 'Cari dari Master Akun / Kode Besar BLUD (kode atau uraian)…'} style={{ ...inp, width: '100%', paddingLeft: 30 }} aria-label="Cari rekening BLUD" />
      {terbuka && (
        <div role="listbox" style={{ position: 'absolute', zIndex: 20, left: 0, right: 0, top: '100%', marginTop: 4, maxHeight: 260, overflowY: 'auto', background: c.card, border: `1px solid ${c.border}`, borderRadius: 6, boxShadow: '0 8px 24px rgba(0,0,0,.25)' }}>
          {hasil.length === 0 && <div style={{ padding: 10, fontSize: 12.5, color: c.sub }}>Tidak ada rekening yang cocok di Master Akun maupun Kode Besar BLUD.</div>}
          {hasil.map(r => (
            <button key={r.kode} type="button" role="option" aria-selected={false} onMouseDown={e => e.preventDefault()}
              onClick={() => { onPilih(r); setTerbuka(false); setQ(''); }}
              style={{ display: 'block', width: '100%', textAlign: 'left', background: 'none', border: 0, borderBottom: `1px solid ${c.border}`, padding: '7px 10px', cursor: 'pointer', color: c.text, fontSize: 12.5 }}>
              <span style={{ fontFamily: MONO, fontSize: 11.5 }}>{r.kode}</span> — {r.uraian}
              <span style={{ fontSize: 10, color: c.sub, marginLeft: 6 }}>{r.sumber === 'MASTER_AKUN' ? 'Master Akun' : 'Kode Besar'}</span>
            </button>
          ))}
          {terpotong && (
            <div style={{ padding: '8px 10px', fontSize: 12, color: c.sub, position: 'sticky', bottom: 0, background: c.card, borderTop: `1px solid ${c.border}` }}>
              Hasil terlalu banyak — ditampilkan {BATAS_CARI_REKENING} pertama per sumber. Tambah kata kunci, mis. &quot;modal alat&quot; atau awal kode &quot;5.2.0.2&quot;.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
