'use client';
// Pengaturan Buku Besar Aset — hapus permanen data Buku Aset (docs/konsep/bba/CONCEPT-bba-buku-aset.md §24.3).
// Khusus Admin. Yang dihapus dipilih lewat saringan atau centang; server menghitung ulang semuanya di bawah
// kunci dan menolak tanpa cadangan dari isi buku yang sekarang — tombol di sini hanya cerminnya (L82).
import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Download, X } from 'lucide-react';
import PrimaButton from '@/components/ui/PrimaButton';
import DeleteIcon from '@/components/ui/DeleteIcon';
import { fetchJson } from '@/lib/shared/api';
import type { InfoBeku } from '@/lib/security/beku';
import { GOLONGAN, NAMA_GOLONGAN, type Golongan } from '@/lib/bba/kib';
import { namaTampil } from '@/lib/bba/aset';
import { ALASAN_HAPUS_MIN, MAKS_ID_HAPUS, adaSaringan, akibatHapus, alasanTolakHapus, type RingkasHapus, type SaringanHapus } from '@/lib/bba/hapus-permanen';
import type { DaftarHapus } from '@/lib/data/bba-hapus-permanen';
import BbaShell, { type WarnaBba } from '../_components/BbaShell';
import type { PetaIzinLayar } from '../_components/BbaNav';
import { unduhCadangan } from '../_components/unduh-cadangan';

const MONO = "'JetBrains Mono', ui-monospace, monospace";
const rp = (n: number) => `Rp ${Math.round(n).toLocaleString('id-ID')}`;
const angka = (n: number) => n.toLocaleString('id-ID');

type Props = {
  username: string; role: string; themePreference: 'dark' | 'light'; beku: InfoBeku; izin: PetaIzinLayar;
  awal: DaftarHapus; cadanganAwal: boolean;
};
type Sasaran = { ids: number[] } | { saringan: SaringanHapus };

const kueri = (f: SaringanHapus) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(f)) if (v !== undefined && v !== '') p.set(k, String(v));
  return p.toString();
};

export default function PengaturanClient({ username, role, themePreference, beku, izin, awal, cadanganAwal }: Props) {
  const [data, setData] = useState<DaftarHapus>(awal);
  const [saring, setSaring] = useState<SaringanHapus>({});
  const [cari, setCari] = useState('');
  /** Ketikan tahun dipegang terpisah: saringannya baru berganti saat tahunnya utuh (atau dikosongkan). */
  const [tahunTeks, setTahunTeks] = useState('');
  const [pilih, setPilih] = useState<Set<number>>(new Set());
  const [cadangan, setCadangan] = useState(cadanganAwal);
  const [mengunduh, setMengunduh] = useState(false);
  const [memuat, setMemuat] = useState(false);
  const [sasaran, setSasaran] = useState<Sasaran | null>(null);
  const giliran = useRef(0);

  async function muat(f: SaringanHapus) {
    const ke = ++giliran.current;
    setMemuat(true);
    try {
      const d = await fetchJson<unknown>(`/api/buku-besar-aset/aset/hapus-permanen?${kueri(f)}`);
      // Jawaban terlambat (saringan sudah berganti) dibuang.
      if (ke !== giliran.current) return;
      if (!d.ok) { toast.error(d.message || 'Gagal memuat daftar'); return; }
      const isi = d as unknown as DaftarHapus & { cadangan: boolean };
      setData(isi); setCadangan(isi.cadangan); setPilih(new Set());
    } finally { if (ke === giliran.current) setMemuat(false); }
  }

  function ubahSaring(baru: SaringanHapus) { setSaring(baru); void muat(baru); }
  useEffect(() => {
    const q = cari.trim() || undefined;
    if (q === saring.q) return;
    const t = setTimeout(() => ubahSaring({ ...saring, q }), 350);
    return () => clearTimeout(t);
  // Hanya ketikan yang memicu: saringan lain memuat sendiri lewat `ubahSaring`.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- lihat komentar di atas
  }, [cari]);

  async function ambilCadangan() {
    setMengunduh(true);
    try {
      const r = await unduhCadangan();
      if (!r.ok) { toast.error(r.message); return; }
      setCadangan(true);
      toast.success(`Cadangan terunduh: ${r.nama}`);
    } finally { setMengunduh(false); }
  }

  const semuaTampil = data.baris.length > 0 && data.baris.every(b => pilih.has(b.id));
  const bersaring = adaSaringan(saring);

  return (
    <BbaShell username={username} role={role} themePreference={themePreference} beku={beku} izin={izin} aktif="pengaturan" remah="Pengaturan">
      {c => {
        const inp: React.CSSProperties = { border: `1px solid ${c.border}`, borderRadius: 6, padding: '7px 10px', fontSize: 13, color: c.text, background: c.input, minWidth: 0, boxSizing: 'border-box' };
        const th: React.CSSProperties = { padding: '8px 10px', fontSize: 11.5, color: c.sub, textAlign: 'left', borderBottom: `1px solid ${c.border}`, whiteSpace: 'nowrap', fontWeight: 600 };
        const td: React.CSSProperties = { padding: '7px 10px', fontSize: 12.5, borderBottom: `1px solid ${c.border}`, verticalAlign: 'top' };
        return (
          <div style={{ maxWidth: 1100 }}>
            <h1 style={{ fontSize: 20, fontWeight: 700, margin: '0 0 6px' }}>Hapus data Buku Aset</h1>
            <div style={{ fontSize: 12.5, color: c.sub, lineHeight: 1.6, marginBottom: 14, maxWidth: 820 }}>
              Membuang register dari basis data beserta riwayatnya, untuk data yang cacat atau salah masuk. Ini berbeda dengan <b style={{ color: c.text }}>Hapus dengan SK</b> di
              kartu aset, yang menyimpan catatannya. Yang dihapus di sini tidak bisa dikembalikan dari PRIMA; jalan pulangnya hanya berkas cadangan.
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', border: `1px solid ${c.border}`, borderRadius: 10, padding: '10px 12px', marginBottom: 14, background: c.card }}>
              <div style={{ flex: '1 1 320px', fontSize: 12.5 }}>
                <b>Langkah 1. Unduh cadangan.</b>{' '}
                <span style={{ color: cadangan ? '#1D9E75' : '#BA7517' }}>
                  {cadangan ? 'Cadangan Anda masih cocok dengan isi buku sekarang.' : 'Belum ada cadangan dari isi buku yang sekarang.'}
                </span>
                <div style={{ color: c.sub }}>Lembar KIB di berkasnya bisa diimpor balik. Nama sehari-hari, ruangan, dan hasil cek ada di lembar Isian PRIMA dan harus diisi ulang dengan tangan.</div>
              </div>
              <PrimaButton variant={cadangan ? 'ghost' : 'success'} iconLeft={<Download size={14} />} onClick={() => void ambilCadangan()} disabled={mengunduh}>
                {mengunduh ? 'Menyusun cadangan…' : cadangan ? 'Unduh cadangan lagi' : 'Unduh cadangan Excel'}
              </PrimaButton>
            </div>

            <div style={{ fontSize: 12.5, fontWeight: 700, marginBottom: 8 }}>Langkah 2. Pilih yang dihapus.</div>
            <div className="bba-hp-saring">
              <select aria-label="Golongan" value={saring.golongan ?? ''} onChange={e => ubahSaring({ ...saring, golongan: (e.target.value || undefined) as Golongan | undefined })} style={inp}>
                <option value="">Semua golongan</option>
                {GOLONGAN.map(g => <option key={g} value={g}>KIB {g} · {NAMA_GOLONGAN[g]}</option>)}
              </select>
              <input aria-label="Tahun perolehan" inputMode="numeric" placeholder="Tahun perolehan" maxLength={4} value={tahunTeks} style={{ ...inp, fontFamily: MONO }}
                onChange={e => {
                  const teks = e.target.value.replace(/\D/g, '');
                  setTahunTeks(teks);
                  const t = Number(teks);
                  const tahun = teks.length === 4 && t >= 1800 && t <= 2200 ? t : undefined;
                  if (tahun !== saring.tahun) ubahSaring({ ...saring, tahun });
                }} />
              <select aria-label="Status" value={saring.status ?? ''} onChange={e => ubahSaring({ ...saring, status: (e.target.value || undefined) as SaringanHapus['status'] })} style={inp}>
                <option value="">Aktif dan sudah dihapus SK</option>
                <option value="AKTIF">Aktif saja</option>
                <option value="DIHAPUS">Sudah dihapus dengan SK</option>
              </select>
              <select aria-label="Asal catatan" value={saring.asal ?? ''} onChange={e => ubahSaring({ ...saring, asal: (e.target.value || undefined) as SaringanHapus['asal'] })} style={inp}>
                <option value="">Semua asal</option>
                <option value="BERKAS">Dari berkas KIB</option>
                <option value="PENERIMAAN">Dari barang diterima</option>
              </select>
              <select aria-label="Masuk lewat berkas" value={saring.berkas ?? ''} onChange={e => ubahSaring({ ...saring, berkas: e.target.value || undefined })} style={{ ...inp, gridColumn: 'span 2' }}>
                <option value="">Masuk lewat berkas mana saja</option>
                {data.berkas.map(b => <option key={b.catatan} value={b.catatan}>{b.catatan.replace(/^Impor KIB — /, '')} · {angka(b.jumlah)} register · {b.terakhir}</option>)}
              </select>
              <input aria-label="Cari" placeholder="Cari nama, kode barang, atau register…" value={cari} onChange={e => setCari(e.target.value)} maxLength={100} style={{ ...inp, gridColumn: 'span 2' }} />
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', margin: '12px 0' }}>
              <div style={{ flex: '1 1 260px', fontSize: 12.5 }}>
                <b style={{ fontFamily: MONO }}>{angka(data.jumlah)}</b> register cocok · <span style={{ fontFamily: MONO }}>{rp(data.nilai)}</span>
                {data.perGolongan.length > 0 && <span style={{ color: c.sub }}> · {data.perGolongan.map(g => `${g.golongan}: ${angka(g.jumlah)}`).join(' · ')}</span>}
                {memuat && <span style={{ color: c.sub }}> · memuat…</span>}
              </div>
              <PrimaButton variant="danger" size="sm" iconLeft={<DeleteIcon size={13} />} disabled={pilih.size === 0}
                data-tooltip={pilih.size > MAKS_ID_HAPUS ? `Paling banyak ${angka(MAKS_ID_HAPUS)} lewat centang — pakai saringan` : undefined}
                onClick={() => setSasaran({ ids: [...pilih].slice(0, MAKS_ID_HAPUS) })}>
                Hapus yang dicentang ({angka(pilih.size)})
              </PrimaButton>
              <PrimaButton variant="danger" size="sm" iconLeft={<DeleteIcon size={13} />} disabled={data.jumlah === 0} onClick={() => setSasaran({ saringan: saring })}>
                {bersaring ? `Hapus semua yang cocok (${angka(data.jumlah)})` : `Hapus seluruh Buku Aset (${angka(data.seluruh)})`}
              </PrimaButton>
            </div>

            <div style={{ background: c.card, border: `1px solid ${c.border}`, borderRadius: 10, overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 760 }}>
                <thead><tr>
                  <th style={{ ...th, width: 1 }}>
                    <input type="checkbox" aria-label="Centang semua yang tampil" checked={semuaTampil}
                      onChange={e => setPilih(e.target.checked ? new Set(data.baris.map(b => b.id)) : new Set())} />
                  </th>
                  <th style={th}>KIB</th><th style={th}>Nama</th><th style={th}>Kode barang · register</th><th style={th}>Tahun</th>
                  <th style={{ ...th, textAlign: 'right' }}>Harga</th><th style={th}>Ruangan</th><th style={th}>Keterangan</th>
                </tr></thead>
                <tbody>
                  {data.baris.length === 0 && <tr><td colSpan={8} style={{ ...td, textAlign: 'center', color: c.sub, padding: 24 }}>Tidak ada register yang cocok dengan saringan ini.</td></tr>}
                  {data.baris.map((b, i) => (
                    <tr key={b.id} style={{ background: i % 2 ? c.rowOdd : 'transparent' }}>
                      <td style={td}>
                        <input type="checkbox" aria-label={`Centang ${namaTampil(b)}`} checked={pilih.has(b.id)}
                          onChange={e => setPilih(s => { const n = new Set(s); if (e.target.checked) n.add(b.id); else n.delete(b.id); return n; })} />
                      </td>
                      <td style={td}>{b.golongan}</td>
                      <td style={td}>{namaTampil(b)}{b.nama && b.nama !== b.nama_resmi ? <div style={{ color: c.sub, fontSize: 11.5 }}>{b.nama_resmi}</div> : null}</td>
                      <td style={{ ...td, fontFamily: MONO, fontSize: 11.5 }}>{b.kode_barang ?? '—'}{b.register ? ` · ${b.register}` : ''}</td>
                      <td style={{ ...td, fontFamily: MONO }}>{b.tahun_perolehan ?? '—'}</td>
                      <td style={{ ...td, fontFamily: MONO, textAlign: 'right', whiteSpace: 'nowrap' }}>{rp(b.harga)}</td>
                      <td style={td}>{b.lokasi_nama ?? '—'}</td>
                      <td style={{ ...td, color: c.sub, fontSize: 11.5 }}>{[b.status === 'DIHAPUS' ? 'dihapus SK' : '', b.penerimaan_id != null ? 'dari barang diterima' : ''].filter(Boolean).join(' · ')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {data.terpotong && <div style={{ fontSize: 12, color: '#BA7517', marginTop: 8 }}>Menampilkan {angka(data.baris.length)} pertama dari {angka(data.jumlah)}. Persempit saringan untuk mencentang satu per satu, atau hapus semua yang cocok.</div>}

            {sasaran && <DialogHapus c={c} sasaran={sasaran} cadangan={cadangan} mengunduh={mengunduh} onCadangan={() => void ambilCadangan()}
              onCadanganBasi={() => setCadangan(false)} onTutup={() => setSasaran(null)}
              onSelesai={() => { setSasaran(null); void muat(saring); }} />}
            <style>{`
.bba-hp-saring { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
@media (max-width: 720px) { .bba-hp-saring { grid-template-columns: 1fr 1fr; } }
`}</style>
          </div>
        );
      }}
    </BbaShell>
  );
}

function DialogHapus({ c, sasaran, cadangan, mengunduh, onCadangan, onCadanganBasi, onTutup, onSelesai }: {
  c: WarnaBba; sasaran: Sasaran; cadangan: boolean; mengunduh: boolean;
  onCadangan: () => void; onCadanganBasi: () => void; onTutup: () => void; onSelesai: () => void;
}) {
  const [ringkas, setRingkas] = useState<RingkasHapus | null>(null);
  const [galat, setGalat] = useState('');
  const [alasan, setAlasan] = useState('');
  const [ketik, setKetik] = useState('');
  const [lepas, setLepas] = useState(false);
  const [sibuk, setSibuk] = useState(false);

  // Sasaran tetap selama dialog terbuka: pratinjau dimuat sekali.
  useEffect(() => {
    let batal = false;
    void fetchJson<unknown>('/api/buku-besar-aset/aset/hapus-permanen', { method: 'POST', body: JSON.stringify({ step: 'pratinjau', sasaran }) }).then(d => {
      if (batal) return;
      if (!d.ok) setGalat(d.message || 'Gagal memuat pratinjau');
      else setRingkas((d as unknown as { ringkas: RingkasHapus }).ringkas);
    });
    return () => { batal = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- sasaran tidak berganti selama dialog terbuka
  }, []);

  const jumlahDiketik = Number(ketik.replace(/\D/g, '') || 0);
  const tolak = useMemo(() => (ringkas ? alasanTolakHapus(ringkas, { alasan, jumlah_diketik: jumlahDiketik, lepas_tautan: lepas }) : null), [ringkas, alasan, jumlahDiketik, lepas]);
  const alasanMati = !ringkas ? 'Memuat pratinjau…' : !cadangan ? 'Unduh cadangan Excel dulu' : tolak?.pesan;

  async function hapus() {
    if (!ringkas) return;
    setSibuk(true);
    try {
      const d = await fetchJson<unknown>('/api/buku-besar-aset/aset/hapus-permanen', {
        method: 'POST', body: JSON.stringify({ step: 'hapus', sasaran, alasan: alasan.trim(), jumlah_diketik: jumlahDiketik, lepas_tautan: lepas }),
      });
      if (!d.ok) {
        const kode = (d as { code?: string }).code;
        toast.error(d.message || 'Gagal menghapus');
        if (kode === 'CADANGAN_WAJIB' || kode === 'CADANGAN_BASI') onCadanganBasi();
        // Isi buku berubah sejak pratinjau: angkanya dimuat ulang, yang diketik dikosongkan supaya dibaca lagi.
        const baru = (d as unknown as { ringkas?: RingkasHapus }).ringkas;
        if (baru) { setRingkas(baru); setKetik(''); }
        return;
      }
      const h = d as unknown as { dihapus: number; lepasSasaran: number; lepasGedung: number };
      toast.success(`${angka(h.dihapus)} register dihapus permanen${h.lepasSasaran + h.lepasGedung ? ` — ${angka(h.lepasSasaran + h.lepasGedung)} tautan dilepas` : ''}`);
      onSelesai();
    } finally { setSibuk(false); }
  }

  const inp: React.CSSProperties = { border: `1px solid ${c.border}`, borderRadius: 6, padding: '7px 10px', fontSize: 13, color: c.text, background: c.input, width: '100%', boxSizing: 'border-box' };
  return (
    <div onClick={() => !sibuk && onTutup()} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 16 }}>
      <div onClick={e => e.stopPropagation()} role="dialog" aria-label="Hapus permanen" style={{ background: c.card, color: c.text, border: `1px solid ${c.border}`, borderRadius: 14, width: 'min(640px, 96vw)', maxHeight: '90vh', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        <div style={{ display: 'flex', alignItems: 'center', padding: '12px 16px', borderBottom: `1px solid ${c.border}` }}>
          <div style={{ flex: 1, fontSize: 15, fontWeight: 700 }}>
            {ringkas ? `Hapus permanen ${angka(ringkas.jumlah)} register` : 'Hapus permanen'}
          </div>
          <button type="button" aria-label="Tutup" onClick={onTutup} disabled={sibuk} style={{ background: 'none', border: 'none', color: c.text, cursor: 'pointer', padding: 4, display: 'flex' }}><X size={18} /></button>
        </div>
        <div style={{ padding: 16, overflow: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: 12, fontSize: 12.5 }}>
          {galat && <div className="tp-galat">{galat}</div>}
          {!ringkas && !galat && <div style={{ color: c.sub }}>Menghitung yang akan dihapus…</div>}
          {ringkas && (<>
            <div>
              <b style={{ fontFamily: MONO }}>{angka(ringkas.jumlah)}</b> register · <span style={{ fontFamily: MONO }}>{rp(ringkas.nilai)}</span>
              <div style={{ color: c.sub }}>{ringkas.perGolongan.map(g => `KIB ${g.golongan}: ${angka(g.jumlah)}`).join(' · ')}</div>
            </div>
            <ul style={{ margin: 0, paddingLeft: 18, lineHeight: 1.6 }}>{akibatHapus(ringkas).map((a, i) => <li key={i}>{a}</li>)}</ul>
            {ringkas.dirujuk.length > 0 && (
              <div className="tp-ingat">
                <b>{angka(ringkas.dirujuk.length)} register masih dipakai</b>
                <ul style={{ margin: '4px 0 6px', paddingLeft: 18 }}>
                  {ringkas.dirujuk.slice(0, 8).map(d => (
                    <li key={d.id}>{d.label}: {[d.sasaran.length ? `sasaran rencana ${d.sasaran.join(', ')}` : '', d.gedung.length ? `gedung ruangan ${d.gedung.join(', ')}` : ''].filter(Boolean).join(' · ')}</li>
                  ))}
                  {ringkas.dirujuk.length > 8 && <li>dan {angka(ringkas.dirujuk.length - 8)} lainnya</li>}
                </ul>
                <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', cursor: 'pointer' }}>
                  <input type="checkbox" checked={lepas} onChange={e => setLepas(e.target.checked)} style={{ marginTop: 2 }} />
                  <span>Lepas tautan lalu hapus. Tanpa centang ini tidak ada yang dihapus; tutup dialog dan keluarkan register itu dari pilihan.</span>
                </label>
              </div>
            )}
            {!cadangan && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <span style={{ flex: '1 1 220px', color: '#BA7517' }}>Belum ada cadangan dari isi buku yang sekarang.</span>
                <PrimaButton variant="success" size="sm" iconLeft={<Download size={13} />} onClick={onCadangan} disabled={mengunduh}>{mengunduh ? 'Menyusun cadangan…' : 'Unduh cadangan Excel'}</PrimaButton>
              </div>
            )}
            <label style={{ display: 'grid', gap: 4 }}>
              <span>Alasan (paling sedikit {ALASAN_HAPUS_MIN} huruf)</span>
              <textarea value={alasan} onChange={e => setAlasan(e.target.value)} maxLength={500} rows={2} style={{ ...inp, resize: 'vertical', fontFamily: 'inherit' }} placeholder="mis. impor ganda dari berkas yang salah" />
            </label>
            <label style={{ display: 'grid', gap: 4 }}>
              <span>Ketik jumlah register yang akan dihapus: <b style={{ fontFamily: MONO }}>{angka(ringkas.jumlah)}</b></span>
              <input value={ketik} onChange={e => setKetik(e.target.value)} inputMode="numeric" maxLength={12} style={{ ...inp, fontFamily: MONO, maxWidth: 200 }} aria-label="Jumlah register yang akan dihapus" />
            </label>
          </>)}
        </div>
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', padding: '10px 16px', borderTop: `1px solid ${c.border}`, flexWrap: 'wrap' }}>
          <PrimaButton variant="ghost" onClick={onTutup} disabled={sibuk}>Batal</PrimaButton>
          <PrimaButton menulis variant="danger" iconLeft={<DeleteIcon size={14} />} onClick={() => void hapus()} disabled={sibuk || !!alasanMati} data-tooltip={alasanMati}>
            {sibuk ? 'Menghapus…' : 'Hapus permanen'}
          </PrimaButton>
        </div>
      </div>
    </div>
  );
}
