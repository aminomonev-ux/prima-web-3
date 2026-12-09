'use client';
// Unduh, Impor, dan Kosongkan Master (docs/konsep/bba/CONCEPT-bba-master-pohon.md §5–§6). Impor: pratinjau dulu
// (server membaca, tidak menulis), lalu Simpan mengunggah berkas yang SAMA dan server membacanya ulang. Kosongkan
// khusus Admin; tombolnya di sini hanya cermin aturan server (L82).
import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Download, Upload, X } from 'lucide-react';
import PrimaButton from '@/components/ui/PrimaButton';
import DeleteIcon from '@/components/ui/DeleteIcon';
import { fetchJson } from '@/lib/shared/api';
import { ALASAN_KOSONGKAN_MIN, alasanTolakKosongkan, type RingkasKosongkan } from '@/lib/bba/master-data';
import type { RingkasImporMaster } from '@/lib/data/bba-master';

type Warna = { card: string; text: string; sub: string; border: string; rowOdd: string; input: string };
const MONO = "'JetBrains Mono', ui-monospace, monospace";
const angka = (n: number) => n.toLocaleString('id-ID');

async function unduhMaster(): Promise<{ ok: true; nama: string } | { ok: false; message: string }> {
  let res: Response;
  try { res = await fetch('/api/buku-besar-aset/master-data'); }
  catch { return { ok: false, message: 'Tidak bisa menghubungi server. Periksa jaringan, lalu coba lagi.' }; }
  if (!res.ok) {
    let message = `Server menjawab ${res.status}`;
    try { message = ((await res.json()) as { message?: string }).message || message; } catch { /* bukan JSON */ }
    return { ok: false, message };
  }
  const nama = /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') ?? '')?.[1] ?? 'Master-BBA.xlsx';
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement('a');
  a.href = url; a.download = nama;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return { ok: true, nama };
}

type Props = { c: Warna; bolehUbah: boolean; admin: boolean; onBerubah: () => void };

export default function MasterBerkas({ c, bolehUbah, admin, onBerubah }: Props) {
  const [mengunduh, setMengunduh] = useState(false);
  const [buka, setBuka] = useState<'' | 'impor' | 'kosongkan'>('');
  /** Naik tiap unduhan berhasil — dialog Kosongkan yang sedang terbuka tahu buktinya sudah ada. */
  const [unduhan, setUnduhan] = useState(0);

  async function unduh() {
    setMengunduh(true);
    try {
      const r = await unduhMaster();
      if (!r.ok) { toast.error(r.message); return; }
      setUnduhan(n => n + 1);
      toast.success(`Master terunduh: ${r.nama}`);
    } finally { setMengunduh(false); }
  }

  return (
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 14 }}>
      <PrimaButton variant="ghost" size="sm" iconLeft={<Download size={13} />} disabled={mengunduh} onClick={() => void unduh()}
        data-tooltip="Excel seluruh rekening dan barang — bentuknya sama dengan berkas Impor Master">{mengunduh ? 'Menyusun…' : 'Unduh Master'}</PrimaButton>
      {bolehUbah && <PrimaButton variant="purple" size="sm" iconLeft={<Upload size={13} />} onClick={() => setBuka('impor')}>Impor Master</PrimaButton>}
      {bolehUbah && admin && <PrimaButton variant="danger" size="sm" iconLeft={<DeleteIcon size={13} />} onClick={() => setBuka('kosongkan')}>Kosongkan Master</PrimaButton>}
      {buka === 'impor' && <ModalImpor c={c} onTutup={() => setBuka('')} onTersimpan={() => { setBuka(''); onBerubah(); }} />}
      {buka === 'kosongkan' && <DialogKosongkan c={c} unduhan={unduhan} mengunduh={mengunduh} onUnduh={() => void unduh()} onTutup={() => setBuka('')} onSelesai={() => { setBuka(''); onBerubah(); }} />}
    </div>
  );
}

type Tolak = { message: string; code?: string; masalah?: string[] };
async function kirimBerkas(berkas: File, step: 'pratinjau' | 'simpan'): Promise<{ ok: true; isi: Record<string, unknown> } | { ok: false; isi: Tolak }> {
  const fd = new FormData();
  fd.append('file', berkas);
  try {
    const res = await fetch(`/api/buku-besar-aset/master-data?step=${step}`, { method: 'POST', body: fd });
    let isi: Record<string, unknown> = {};
    try { isi = await res.json(); } catch { isi = { message: `Server menjawab ${res.status}` }; }
    return res.ok && isi.ok ? { ok: true, isi } : { ok: false, isi: isi as Tolak };
  } catch {
    return { ok: false, isi: { message: 'Tidak bisa menghubungi server. Periksa jaringan, lalu coba lagi.' } };
  }
}

function Kerangka({ c, judul, lebar, sibuk, onTutup, kaki, children }: { c: Warna; judul: string; lebar: number; sibuk: boolean; onTutup: () => void; kaki: React.ReactNode; children: React.ReactNode }) {
  return (
    <div onClick={() => !sibuk && onTutup()} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 16 }}>
      <div onClick={e => e.stopPropagation()} role="dialog" aria-label={judul} style={{ background: c.card, color: c.text, border: `1px solid ${c.border}`, borderRadius: 14, width: `min(${lebar}px, 96vw)`, maxHeight: '90vh', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        <div style={{ display: 'flex', alignItems: 'center', padding: '12px 16px', borderBottom: `1px solid ${c.border}` }}>
          <div style={{ flex: 1, fontSize: 15, fontWeight: 700 }}>{judul}</div>
          <button type="button" aria-label="Tutup" onClick={onTutup} disabled={sibuk} style={{ background: 'none', border: 'none', color: c.text, cursor: 'pointer', padding: 4, display: 'flex' }}><X size={18} /></button>
        </div>
        <div style={{ padding: 16, overflow: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: 12, fontSize: 12.5 }}>{children}</div>
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', padding: '10px 16px', borderTop: `1px solid ${c.border}`, flexWrap: 'wrap' }}>{kaki}</div>
      </div>
    </div>
  );
}

function ModalImpor({ c, onTutup, onTersimpan }: { c: Warna; onTutup: () => void; onTersimpan: () => void }) {
  const [berkas, setBerkas] = useState<File | null>(null);
  const [pratinjau, setPratinjau] = useState<{ terbaca: number; rencana: RingkasImporMaster } | null>(null);
  const [tolak, setTolak] = useState<Tolak | null>(null);
  const [sibuk, setSibuk] = useState<'' | 'baca' | 'simpan'>('');
  const pilih = useRef<HTMLInputElement>(null);

  async function baca(f: File) {
    setBerkas(f); setPratinjau(null); setTolak(null); setSibuk('baca');
    try {
      const r = await kirimBerkas(f, 'pratinjau');
      if (r.ok) setPratinjau(r.isi as unknown as { terbaca: number; rencana: RingkasImporMaster }); else setTolak(r.isi);
    } finally { setSibuk(''); }
  }
  async function simpan() {
    if (!berkas) return;
    setSibuk('simpan');
    try {
      const r = await kirimBerkas(berkas, 'simpan');
      if (!r.ok) { toast.error(r.isi.message || 'Gagal menyimpan'); setTolak(r.isi); setPratinjau(null); return; }
      const t = (r.isi as unknown as { tersimpan: RingkasImporMaster }).tersimpan;
      toast.success(`Impor selesai — ${angka(t.rekening)} rekening dan ${angka(t.barang)} barang ditambahkan`);
      onTersimpan();
    } finally { setSibuk(''); }
  }
  const p = pratinjau?.rencana;
  const adaBaru = !!p && p.rekening + p.barang > 0;
  return (
    <Kerangka c={c} judul="Impor Master" lebar={640} sibuk={sibuk === 'simpan'} onTutup={onTutup} kaki={<>
      <PrimaButton variant="ghost" onClick={onTutup} disabled={sibuk === 'simpan'}>Batal</PrimaButton>
      <PrimaButton menulis variant="primary" onClick={() => void simpan()} disabled={!adaBaru || !!sibuk}
        data-tooltip={pratinjau && !adaBaru ? 'Semua isi berkas sudah ada di Master — tidak ada yang perlu ditambahkan' : undefined}>{sibuk === 'simpan' ? 'Menyimpan…' : 'Tambahkan ke Master'}</PrimaButton>
    </>}>
      <div style={{ color: c.sub, lineHeight: 1.6 }}>
        Berkas Excel dengan kolom <b style={{ color: c.text }}>Jenis Belanja, Kode Rekening, Nama Rekening, Kelompok KIB, Barang, Satuan</b> — satu baris satu barang.
        Baris tanpa Barang berarti rekening saja; Kelompok KIB yang kosong ditebak dari kode rekening. Impor hanya <b style={{ color: c.text }}>menambah</b>:
        rekening dan barang yang sudah ada dilewati. Bentuk berkasnya sama dengan Unduh Master.
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <PrimaButton variant="purple" onClick={() => pilih.current?.click()} disabled={!!sibuk}><Upload size={14} style={{ marginRight: 5, verticalAlign: -2 }} />{berkas ? 'Ganti berkas' : 'Pilih berkas'}</PrimaButton>
        {berkas && <span style={{ fontFamily: MONO, fontSize: 12 }}>{berkas.name}</span>}
        {sibuk === 'baca' && <span style={{ color: c.sub }}>Membaca berkas…</span>}
        <input ref={pilih} type="file" accept=".xlsx" style={{ display: 'none' }} onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void baca(f); }} />
      </div>
      {tolak && (
        <div className="tp-galat">
          <b>{tolak.message}</b>
          {tolak.masalah?.length ? <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>{tolak.masalah.slice(0, 20).map((m, i) => <li key={i}>{m}</li>)}</ul> : null}
          <div style={{ marginTop: 6 }}>Tidak ada yang disimpan. Betulkan berkasnya, lalu pilih lagi.</div>
        </div>
      )}
      {pratinjau && p && (<>
        <div>
          Terbaca <b style={{ fontFamily: MONO }}>{angka(pratinjau.terbaca)}</b> baris. Akan ditambahkan <b style={{ fontFamily: MONO, color: '#1D9E75' }}>{angka(p.rekening)}</b> rekening
          dan <b style={{ fontFamily: MONO, color: '#1D9E75' }}>{angka(p.barang)}</b> barang.
          <span style={{ color: c.sub }}> Sudah ada dan dilewati: {angka(p.rekeningAda)} rekening, {angka(p.barangAda)} barang.</span>
        </div>
        {p.masalah.length > 0 && (
          <div className="tp-galat">
            <b>{p.masalah.length} baris bermasalah — impor tidak bisa dijalankan sampai dibetulkan</b>
            <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>{p.masalah.slice(0, 20).map((m, i) => <li key={i}>{m}</li>)}</ul>
          </div>
        )}
        {p.peringatan.length > 0 && <div className="tp-ingat"><ul style={{ margin: 0, paddingLeft: 18 }}>{p.peringatan.slice(0, 10).map((m, i) => <li key={i}>{m}</li>)}</ul></div>}
        {p.contohRekening.length > 0 && <details open><summary style={{ cursor: 'pointer' }}>Rekening baru{p.rekening > p.contohRekening.length ? ` (${p.contohRekening.length} pertama)` : ''}</summary>
          <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>{p.contohRekening.map((x, i) => <li key={i}>{x}</li>)}</ul></details>}
        {p.contohBarang.length > 0 && <details open><summary style={{ cursor: 'pointer' }}>Barang baru{p.barang > p.contohBarang.length ? ` (${p.contohBarang.length} pertama)` : ''}</summary>
          <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>{p.contohBarang.map((x, i) => <li key={i}>{x}</li>)}</ul></details>}
      </>)}
    </Kerangka>
  );
}

function DialogKosongkan({ c, unduhan, mengunduh, onUnduh, onTutup, onSelesai }: {
  c: Warna; unduhan: number; mengunduh: boolean; onUnduh: () => void; onTutup: () => void; onSelesai: () => void;
}) {
  const [pilih, setPilih] = useState({ barang: true, rekening: true });
  const [ringkas, setRingkas] = useState<RingkasKosongkan | null>(null);
  const [terunduh, setTerunduh] = useState(false);
  const [alasan, setAlasan] = useState('');
  const [ketik, setKetik] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const giliran = useRef(0);

  useEffect(() => {
    if (!pilih.barang && !pilih.rekening) return;
    const ke = ++giliran.current;
    void fetchJson<unknown>('/api/buku-besar-aset/master-data/kosongkan', { method: 'POST', body: JSON.stringify({ step: 'pratinjau', ...pilih }) }).then(d => {
      if (ke !== giliran.current) return;
      if (!d.ok) { toast.error(d.message || 'Gagal memuat pratinjau'); return; }
      const isi = d as unknown as { ringkas: RingkasKosongkan; unduhan: boolean };
      setRingkas(isi.ringkas); setTerunduh(isi.unduhan); setKetik('');
    });
  // `unduhan` naik sesudah Unduh Master berhasil: buktinya dibaca ulang dari server.
  }, [pilih, unduhan]);

  const kosong = !pilih.barang && !pilih.rekening;
  const jumlahDiketik = Number(ketik.replace(/\D/g, '') || 0);
  const tolak = useMemo(() => (ringkas && !kosong ? alasanTolakKosongkan(ringkas, { alasan, jumlah_diketik: jumlahDiketik }) : null), [ringkas, kosong, alasan, jumlahDiketik]);
  const alasanMati = kosong ? 'Centang barang, rekening, atau keduanya' : !ringkas ? 'Menghitung…' : !terunduh ? 'Unduh Master dulu' : tolak?.pesan;

  async function hapus() {
    setSibuk(true);
    try {
      const d = await fetchJson<unknown>('/api/buku-besar-aset/master-data/kosongkan', { method: 'POST', body: JSON.stringify({ step: 'hapus', ...pilih, alasan: alasan.trim(), jumlah_diketik: jumlahDiketik }) });
      if (!d.ok) {
        const kode = (d as { code?: string }).code;
        toast.error(d.message || 'Gagal mengosongkan');
        if (kode === 'CADANGAN_WAJIB' || kode === 'CADANGAN_BASI') setTerunduh(false);
        const baru = (d as unknown as { ringkas?: RingkasKosongkan }).ringkas;
        if (baru) { setRingkas(baru); setKetik(''); }
        return;
      }
      const r = (d as unknown as { ringkas: RingkasKosongkan }).ringkas;
      toast.success(`${angka(r.barang.dihapus)} barang dan ${angka(r.rekening.dihapus)} rekening dihapus dari Master`);
      onSelesai();
    } finally { setSibuk(false); }
  }

  const inp: React.CSSProperties = { border: `1px solid ${c.border}`, borderRadius: 6, padding: '7px 10px', fontSize: 13, color: c.text, background: c.input, width: '100%', boxSizing: 'border-box' };
  const ditahan = ringkas ? ringkas.barang.ditahan.length + ringkas.barang.ditahanLain : 0;
  return (
    <Kerangka c={c} judul="Kosongkan Master" lebar={600} sibuk={sibuk} onTutup={onTutup} kaki={<>
      <PrimaButton variant="ghost" onClick={onTutup} disabled={sibuk}>Batal</PrimaButton>
      <PrimaButton menulis variant="danger" iconLeft={<DeleteIcon size={14} />} onClick={() => void hapus()} disabled={sibuk || !!alasanMati} data-tooltip={alasanMati}>{sibuk ? 'Menghapus…' : 'Kosongkan'}</PrimaButton>
    </>}>
      <div style={{ color: c.sub, lineHeight: 1.6 }}>
        Untuk mengisi ulang Master dari awal. Jenis belanja dan golongan KIB tidak ikut terhapus; Master Akun dan Kode Besar di modul BLUD tidak tersentuh.
      </div>
      <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', cursor: 'pointer' }}>
        <input type="checkbox" checked={pilih.barang} disabled={sibuk} onChange={e => setPilih(p => ({ ...p, barang: e.target.checked }))} style={{ marginTop: 2 }} />
        <span><b>Barang</b> <span style={{ color: c.sub }}>— yang dipakai rencana atau register Buku Aset ditahan. Yang hanya dipakai surat penawaran dilepas dari suratnya (nama di surat tetap), lalu dihapus.</span></span>
      </label>
      <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', cursor: 'pointer' }}>
        <input type="checkbox" checked={pilih.rekening} disabled={sibuk} onChange={e => setPilih(p => ({ ...p, rekening: e.target.checked }))} style={{ marginTop: 2 }} />
        <span><b>Rekening belanja</b> <span style={{ color: c.sub }}>— rencana, barang, dan surat penawaran yang pernah memakainya tetap menyimpan nama dan kodenya sebagai teks.</span></span>
      </label>
      {ringkas && !kosong && (<>
        <div>
          Akan dihapus <b style={{ fontFamily: MONO }}>{angka(ringkas.barang.dihapus)}</b> barang dan <b style={{ fontFamily: MONO }}>{angka(ringkas.rekening.dihapus)}</b> rekening.
          {ringkas.barang.lepasPenawaran > 0 && <> <b style={{ fontFamily: MONO }}>{angka(ringkas.barang.lepasPenawaran)}</b> baris surat penawaran jadi “belum ditautkan” dan perlu ditautkan ulang.</>}
        </div>
        {ditahan > 0 && (
          <div className="tp-ingat">
            <b>{angka(ditahan)} barang ditahan karena masih dipakai</b>
            <ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>
              {ringkas.barang.ditahan.map((b, i) => <li key={i}>{b.nama}: {b.sebab}</li>)}
              {ringkas.barang.ditahanLain > 0 && <li>dan {angka(ringkas.barang.ditahanLain)} lainnya</li>}
            </ul>
          </div>
        )}
        {!terunduh && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span style={{ flex: '1 1 220px', color: '#BA7517' }}>Unduh Master dulu. Berkasnya bisa dimasukkan lagi lewat Impor Master.</span>
            <PrimaButton variant="success" size="sm" iconLeft={<Download size={13} />} onClick={onUnduh} disabled={mengunduh}>{mengunduh ? 'Menyusun…' : 'Unduh Master'}</PrimaButton>
          </div>
        )}
        <label style={{ display: 'grid', gap: 4 }}>
          <span>Alasan (paling sedikit {ALASAN_KOSONGKAN_MIN} huruf)</span>
          <textarea value={alasan} onChange={e => setAlasan(e.target.value)} maxLength={500} rows={2} style={{ ...inp, resize: 'vertical', fontFamily: 'inherit' }} placeholder="mis. Master diisi ulang dari data yang sudah dirapikan" />
        </label>
        <label style={{ display: 'grid', gap: 4 }}>
          <span>Ketik jumlah yang akan dihapus: <b style={{ fontFamily: MONO }}>{angka(ringkas.jumlah)}</b></span>
          <input value={ketik} onChange={e => setKetik(e.target.value)} inputMode="numeric" maxLength={12} style={{ ...inp, fontFamily: MONO, maxWidth: 200 }} aria-label="Jumlah yang akan dihapus" />
        </label>
      </>)}
    </Kerangka>
  );
}
