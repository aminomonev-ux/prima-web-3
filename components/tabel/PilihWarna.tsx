'use client';
// Pemilih warna isi dokumen (huruf/latar) — SATU komponen untuk editor tabel (LKJIP & IKI) dan narasi LKJIP.
// Kisi tema + warna standar + terakhir dipakai + "Warna lain…" (pemilih peramban & kode hex), seperti Word.
// Popover lewat portal `position: fixed`: bilah alat tabel hidup di dalam wadah ber-overflow.
// Tombol & kotak warna mencegah mousedown supaya pilihan teks/sel di editor tidak hilang.
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Baseline, ChevronDown, PaintBucket } from 'lucide-react';
import { WARNA_STANDAR, bacaWarnaTerakhir, kisiTema, normalHex, simpanWarnaTerakhir, tambahTerakhir, type WarnaPalet } from '@/lib/shared/palet-warna';

type Props = {
  jenis: 'huruf' | 'latar';
  /** Warna sekarang ('RRGGBB'), null = otomatis/tanpa. */
  nilai: string | null;
  onPilih: (hex: string | null) => void;
  disabled?: boolean;
  tooltip: string;
  /** Kelas tombol pemicu milik bilah alat pemakai (bentuk & tema tombolnya). */
  kelasTombol?: string;
};

const KISI = kisiTema();
const LEBAR_POP = 236;
const PERKIRAAN_TINGGI = 360;

export default function PilihWarna({ jenis, nilai, onPilih, disabled, tooltip, kelasTombol }: Props) {
  const [buka, setBuka] = useState(false);
  const [pos, setPos] = useState<{ left: number; y: number; atas: boolean } | null>(null);
  const [terakhir, setTerakhir] = useState<string[]>([]);
  const [sorot, setSorot] = useState<WarnaPalet | null>(null);
  const [ketik, setKetik] = useState('');
  const tombolRef = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const asliRef = useRef<HTMLInputElement>(null);
  const onPilihRef = useRef(onPilih);
  useEffect(() => { onPilihRef.current = onPilih; }, [onPilih]);

  const labelKosong = jenis === 'huruf' ? 'Otomatis' : 'Tanpa warna';

  function tutup() { setBuka(false); setSorot(null); setKetik(''); }
  function pakai(hex: string | null) {
    if (hex) {
      const baru = tambahTerakhir(bacaWarnaTerakhir(), hex);
      simpanWarnaTerakhir(baru);
      setTerakhir(baru);
    }
    onPilihRef.current(hex);
    tutup();
  }

  function bukaTutup() {
    if (buka) { tutup(); return; }
    const r = tombolRef.current?.getBoundingClientRect();
    if (!r) return;
    const ruangBawah = window.innerHeight - r.bottom, ruangAtas = r.top;
    const atas = ruangBawah < PERKIRAAN_TINGGI && ruangAtas > ruangBawah;
    // Ke atas dijangkarkan lewat `bottom`, jadi tinggi popover yang sebenarnya tidak perlu diukur.
    setPos({ left: Math.max(8, Math.min(r.left, window.innerWidth - LEBAR_POP - 8)), y: atas ? window.innerHeight - r.top + 4 : r.bottom + 4, atas });
    setTerakhir(bacaWarnaTerakhir());
    setBuka(true);
  }

  useEffect(() => {
    if (!buka) return;
    const luar = (e: MouseEvent) => {
      const t = e.target as Node;
      if (popRef.current?.contains(t) || tombolRef.current?.contains(t)) return;
      tutup();
    };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); tutup(); } };
    const geser = (e: Event) => { if (!popRef.current?.contains(e.target as Node)) tutup(); };
    document.addEventListener('mousedown', luar, true);
    document.addEventListener('keydown', esc, true);
    window.addEventListener('resize', tutup);
    window.addEventListener('scroll', geser, true);
    return () => {
      document.removeEventListener('mousedown', luar, true);
      document.removeEventListener('keydown', esc, true);
      window.removeEventListener('resize', tutup);
      window.removeEventListener('scroll', geser, true);
    };
  }, [buka]);

  // Pemilih peramban: `change` (sekali, saat ditutup), bukan `input` React (tiap geseran = satu langkah Undo).
  const gantiAsli = useEffectEvent((el: HTMLInputElement) => { const h = normalHex(el.value); if (h) pakai(h); });
  useEffect(() => {
    const el = asliRef.current;
    if (!buka || !el) return;
    const ganti = () => gantiAsli(el);
    el.addEventListener('change', ganti);
    return () => el.removeEventListener('change', ganti);
  }, [buka]);

  const hexKetik = normalHex(ketik);
  const Ikon = jenis === 'huruf' ? Baseline : PaintBucket;
  const kotak = (w: WarnaPalet, kunci: string) => (
    <button key={kunci} type="button" className={`pw-kotak${nilai === w.hex ? ' on' : ''}`} aria-label={w.nama} style={{ background: `#${w.hex}` }}
      onMouseDown={e => e.preventDefault()} onMouseEnter={() => setSorot(w)} onFocus={() => setSorot(w)} onClick={() => pakai(w.hex)} />
  );

  return (
    <>
      <style>{PW_CSS}</style>
      <span className="pw-tip" data-tooltip={buka ? undefined : tooltip} data-tooltip-pos="below">
        <button ref={tombolRef} type="button" className={`pw-pemicu ${kelasTombol ?? ''}`} aria-label={tooltip} aria-haspopup="dialog" aria-expanded={buka}
          disabled={disabled} onMouseDown={e => e.preventDefault()} onClick={bukaTutup}>
          <span className="pw-ikon"><Ikon size={14} /><i className={nilai ? undefined : 'kosong'} style={nilai ? { background: `#${nilai}` } : undefined} /></span>
          <ChevronDown size={10} />
        </button>
      </span>
      {buka && createPortal(
        <div ref={popRef} className="pw-pop" role="dialog" aria-label={tooltip}
          style={{ left: pos?.left ?? 8, top: pos?.atas ? undefined : pos?.y, bottom: pos?.atas ? pos.y : undefined, width: LEBAR_POP }}>
          <button type="button" className={`pw-otomatis${nilai ? '' : ' on'}`} onMouseDown={e => e.preventDefault()} onClick={() => pakai(null)}>
            <span className="pw-kotak kosong" />{labelKosong}
          </button>
          <div className="pw-judul">Warna tema</div>
          <div className="pw-kisi pw-tema">{KISI.map((baris, bi) => baris.map((w, ci) => kotak(w, `${bi}-${ci}`)))}</div>
          <div className="pw-judul">Warna standar</div>
          <div className="pw-kisi">{WARNA_STANDAR.map(w => kotak(w, w.hex))}</div>
          {terakhir.length > 0 && <>
            <div className="pw-judul">Terakhir dipakai</div>
            <div className="pw-kisi">{terakhir.map(h => kotak({ hex: h, nama: `#${h}` }, h))}</div>
          </>}
          <div className="pw-nama">{sorot ? <><b>{sorot.nama}</b> · #{sorot.hex}</> : nilai ? <>Sekarang: #{nilai}</> : <>Sekarang: {labelKosong.toLowerCase()}</>}</div>
          <div className="pw-lain">
            <button type="button" onClick={() => asliRef.current?.click()}>Warna lain…</button>
            <input ref={asliRef} type="color" className="pw-asli" aria-label="Pilih warna lain" defaultValue={`#${nilai ?? '000000'}`} />
            <input className="pw-hex" aria-label="Kode warna hex" placeholder="#RRGGBB" value={ketik} maxLength={7}
              onChange={e => setKetik(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && hexKetik) { e.preventDefault(); pakai(hexKetik); } }} />
            <button type="button" disabled={!hexKetik} onClick={() => hexKetik && pakai(hexKetik)}>OK</button>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}

const PW_CSS = `
  .pw-tip { display: inline-flex; }
  .pw-pemicu { display: inline-flex; align-items: center; gap: 1px; }
  .pw-ikon { display: inline-flex; flex-direction: column; align-items: center; gap: 1px; line-height: 0; }
  .pw-ikon i { display: block; width: 15px; height: 3px; border-radius: 1px; }
  .pw-ikon i.kosong { background: repeating-linear-gradient(45deg, #85B7EB 0 2px, transparent 2px 4px); }
  .pw-pop { position: fixed; z-index: 10050; background: #020F1C; border: 1px solid #0C447C; border-radius: 10px; padding: 8px; box-shadow: 0 14px 34px rgba(0,0,0,.45); color: #E6F1FB; font-size: 12px; }
  .pw-judul { font-size: 10.5px; letter-spacing: .04em; color: #85B7EB; margin: 8px 0 4px; }
  .pw-kisi { display: grid; grid-template-columns: repeat(10, 18px); gap: 4px; }
  .pw-tema { row-gap: 0; }
  .pw-tema .pw-kotak:nth-child(-n+10) { margin-bottom: 4px; }
  .pw-kotak { width: 18px; height: 18px; padding: 0; border: 1px solid rgba(255,255,255,.18); border-radius: 3px; cursor: pointer; }
  .pw-kotak:hover, .pw-kotak:focus-visible { outline: 2px solid #EF9F27; outline-offset: 1px; position: relative; z-index: 1; }
  .pw-kotak.on { outline: 2px solid #7C5CFC; outline-offset: 1px; }
  .pw-kotak.kosong { display: inline-block; background: linear-gradient(to top right, transparent 46%, #E24B4A 46% 54%, transparent 54%), #FFFFFF; cursor: inherit; }
  .pw-otomatis { display: flex; align-items: center; gap: 8px; width: 100%; background: none; border: 1px solid transparent; border-radius: 6px; color: inherit; padding: 4px 6px; cursor: pointer; font-size: 12px; text-align: left; }
  .pw-otomatis:hover, .pw-otomatis.on { border-color: #0C447C; background: rgba(255,255,255,.05); }
  .pw-nama { margin-top: 8px; min-height: 16px; font-size: 11px; color: #B5D4F4; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .pw-lain { display: flex; align-items: center; gap: 4px; margin-top: 6px; }
  .pw-lain button { height: 26px; padding: 0 8px; background: rgba(255,255,255,.05); border: 1px solid #0C447C; border-radius: 6px; color: #B5D4F4; cursor: pointer; font-size: 11.5px; white-space: nowrap; }
  .pw-lain button:hover:not(:disabled) { border-color: #185FA5; color: #E6F1FB; }
  .pw-lain button:disabled { color: rgba(181,212,244,.4); cursor: not-allowed; }
  .pw-asli { position: absolute; width: 1px; height: 1px; opacity: 0; pointer-events: none; }
  .pw-hex { flex: 1; min-width: 0; height: 26px; background: rgba(255,255,255,.05); border: 1px solid #0C447C; border-radius: 6px; color: #E6F1FB; font-size: 11.5px; padding: 0 6px; font-family: 'JetBrains Mono', monospace; }
  [data-theme="light"] .pw-pop { background: #FFFFFF; border-color: rgba(0,0,0,.12); color: #111827; box-shadow: 0 14px 34px rgba(0,0,0,.18); }
  [data-theme="light"] .pw-judul { color: #6B7280; }
  [data-theme="light"] .pw-nama { color: #374151; }
  [data-theme="light"] .pw-kotak { border-color: rgba(0,0,0,.15); }
  [data-theme="light"] .pw-otomatis:hover, [data-theme="light"] .pw-otomatis.on { border-color: rgba(0,0,0,.12); background: #F3F4F6; }
  [data-theme="light"] .pw-lain button, [data-theme="light"] .pw-hex { background: #FFFFFF; border-color: rgba(0,0,0,.15); color: #374151; }
  [data-theme="light"] .pw-lain button:disabled { color: #9CA3AF; }
  [data-theme="light"] .pw-ikon i.kosong { background: repeating-linear-gradient(45deg, #9CA3AF 0 2px, transparent 2px 4px); }
`;
