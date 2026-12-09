'use client';
// Tab Rekening (docs/konsep/bba/CONCEPT-bba-master-pohon.md §4): jenis belanja → rekening belanja berkode BLUD, dan
// Golongan KIB beserta sub kelompoknya. Daftar ini RUJUKAN — yang diisi sehari-hari tab Barang, yang memilih
// rekeningnya dari sini. Tiap aksi menulis langsung (per baris), lalu daftar dimuat ulang dari server.

import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { ChevronDown, ChevronRight, Search } from 'lucide-react';
import PrimaButton from '@/components/ui/PrimaButton';
import DeleteButton from '@/components/ui/DeleteButton';
import EditButton from '@/components/ui/EditButton';
import Tip from '@/components/ui/Tip';
import { confirmDialog, promptDialog } from '@/components/ui/ConfirmDialog';
import { fetchJson } from '@/lib/shared/api';
import { PER_HALAMAN_DAFTAR, kataSaring, cocokSemuaKata, potongDaftar } from '@/lib/bba/daftar-tampil';
import { GAYA_DAFTAR_BERGULIR, TombolTampilLagi } from '../_components/TampilLagi';
import CariRekeningBlud from '../_components/CariRekeningBlud';
import { deteksiKelompokKib, type KelompokKibItem, type MasterKategoriData } from '@/lib/bba/kategori';
import { golonganAtas, subMilik, alasanTolakKelompok, labelKelompok } from '@/lib/bba/kelompok';

type Warna = { card: string; text: string; sub: string; border: string; rowOdd: string; input: string };
type Props = { c: Warna; data: MasterKategoriData; onData: (d: MasterKategoriData) => void; bolehUbah: boolean };
type IsianJenis = { kode: string; nama: string; kib: string };
/** `id` null = kelompok baru. */
type IsianKelompok = { id: number | null; nama: string; ruas: string; induk_id: number | null };

const MONO = "'JetBrains Mono', ui-monospace, monospace";
const isModal = (nama: string) => nama.trim().toLowerCase() === 'modal';
/** Grup berisi lebih dari ini mendapat kotak saring sendiri. */
const SARING_JENIS_MULAI = 15;

export default function KategoriPanel({ c, data, onData, bolehUbah }: Props) {
  const [buka, setBuka] = useState<Set<number>>(() => new Set(data.induk.slice(0, 1).map(i => i.id)));
  const [isian, setIsian] = useState<Record<number, IsianJenis>>({});
  const [ubah, setUbah] = useState<(IsianJenis & { id: number }) | null>(null);
  const [kelompok, setKelompok] = useState<IsianKelompok | null>(null);
  const [sibuk, setSibuk] = useState(false);
  /** Form kelompok ada di bawah daftar — begitu dibuka, layar ikut turun ke formnya. */
  const formKelompok = useRef<HTMLDivElement>(null);
  const namaKelompok = useRef<HTMLInputElement>(null);
  const [bukaLagi, setBukaLagi] = useState(0);
  const [saring, setSaring] = useState<Record<number, string>>({});
  const [batas, setBatas] = useState<Record<number, number>>({});
  const daftarKib = data.kelompok_kib;

  function bukaKelompok(v: IsianKelompok) {
    setKelompok(v);
    setBukaLagi(n => n + 1);
  }

  // Sesudah render, bukan sesudah klik: formnya baru ada sesudah state berganti.
  useEffect(() => {
    if (!bukaLagi) return;
    formKelompok.current?.scrollIntoView({ block: 'center' });
    namaKelompok.current?.focus({ preventScroll: true });
  }, [bukaLagi]);

  async function muat() {
    const d = await fetchJson<unknown>('/api/buku-besar-aset/kategori');
    if (d.ok) onData(d as unknown as MasterKategoriData);
  }

  async function kirim(method: 'POST' | 'PATCH' | 'DELETE', body?: unknown, query = ''): Promise<boolean> {
    setSibuk(true);
    try {
      const d = await fetchJson<unknown>(`/api/buku-besar-aset/kategori${query}`, { method, ...(body ? { body: JSON.stringify(body) } : {}) });
      if (!d.ok) { toast.error(d.message || 'Gagal menyimpan'); return false; }
      await muat();
      return true;
    } finally { setSibuk(false); }
  }

  async function tambahInduk() {
    const nama = await promptDialog({ title: 'Tambah jenis belanja', message: 'Jenis belanja baru, sejajar Barang dan Jasa, Modal, dan Pegawai.', label: 'Nama jenis belanja', maxLength: 100, minLength: 2, confirmLabel: 'Tambah', variant: 'purple' });
    if (!nama) return;
    if (await kirim('POST', { aksi: 'induk', nama })) toast.success(`Jenis belanja "${nama}" ditambahkan`);
  }

  async function tambahJenis(indukId: number) {
    const v = isian[indukId];
    if (!v?.nama.trim()) { toast.error('Nama rekening wajib diisi'); return; }
    const ok = await kirim('POST', { aksi: 'jenis', kategori_id: indukId, jenis_kategori: v.nama.trim(), kode_rekening: v.kode.trim() || null, kelompok_kib: v.kib || null });
    if (ok) { toast.success('Rekening ditambahkan'); setIsian(s => ({ ...s, [indukId]: { kode: '', nama: '', kib: '' } })); }
  }

  async function simpanUbah() {
    if (!ubah?.nama.trim()) { toast.error('Nama rekening wajib diisi'); return; }
    if (await kirim('PATCH', { id: ubah.id, jenis_kategori: ubah.nama.trim(), kode_rekening: ubah.kode.trim() || null, kelompok_kib: ubah.kib || null })) {
      toast.success('Tersimpan'); setUbah(null);
    }
  }

  async function hapus(aksi: 'jenis' | 'induk' | 'kelompok_kib', id: number, nama: string, ket: string) {
    if (!(await confirmDialog({ title: 'Hapus dari Master', message: `Hapus "${nama}"? ${ket}`, confirmLabel: 'Hapus', variant: 'danger' }))) return;
    if (await kirim('DELETE', undefined, `?aksi=${aksi}&id=${id}`)) toast.success('Dihapus');
  }

  const tolakKelompok = kelompok ? alasanTolakKelompok(daftarKib, { id: kelompok.id ?? undefined, nama: kelompok.nama, induk_id: kelompok.induk_id, ruas: kelompok.ruas.trim() || null }) : null;
  async function simpanKelompok() {
    if (!kelompok || tolakKelompok) return;
    const isi = { aksi: 'kelompok_kib', nama: kelompok.nama.trim().toUpperCase(), induk_id: kelompok.induk_id, ruas: kelompok.ruas.trim() };
    const lama = daftarKib.find(k => k.id === kelompok.id);
    if (lama && lama.nama !== isi.nama && !(await confirmDialog({
      title: 'Ganti nama kelompok', confirmLabel: 'Ganti nama', variant: 'warning',
      message: `"${lama.nama}" jadi "${isi.nama}". Nama baru ikut dipasang di rekening, barang, rencana, dan surat penawaran yang memakainya.`,
    }))) return;
    if (await kirim(kelompok.id ? 'PATCH' : 'POST', kelompok.id ? { ...isi, id: kelompok.id } : isi)) { toast.success('Kelompok tersimpan'); setKelompok(null); }
  }

  const inp: React.CSSProperties = { border: `1px solid ${c.border}`, borderRadius: 6, padding: '7px 10px', fontSize: 13, color: c.text, background: c.input, minWidth: 0, boxSizing: 'border-box' };
  const td: React.CSSProperties = { padding: '7px 10px', fontSize: 13, color: c.text, borderBottom: `1px solid ${c.border}`, verticalAlign: 'middle' };
  const atas = golonganAtas(daftarKib);

  const pilihKib = (nilai: string, onPilih: (v: string) => void) => (
    <select value={nilai} disabled={!bolehUbah || sibuk} onChange={e => onPilih(e.target.value)} style={inp} aria-label="Kelompok KIB">
      <option value="">— kelompok KIB —</option>
      {atas.map(g => [
        <option key={g.id} value={g.nama}>{g.golongan ? `${g.golongan} · ` : ''}{g.nama}</option>,
        ...subMilik(daftarKib, g.id).map(s => <option key={s.id} value={s.nama}>{'   '}› {s.nama}</option>),
      ])}
      {nilai && !daftarKib.some(k => k.nama === nilai) && <option value={nilai}>{nilai}</option>}
    </select>
  );

  const barisKelompok = (k: KelompokKibItem, sub: boolean) => (
    <div key={k.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: sub ? '3px 0 3px 22px' : '5px 0 3px', fontSize: 12.5 }}>
      <span style={{ flex: 1, minWidth: 0, fontWeight: sub ? 400 : 700 }}>
        {!sub && <span style={{ fontFamily: MONO, color: '#EF9F27', marginRight: 6 }}>{k.golongan ?? '—'}</span>}
        {sub ? '› ' : ''}{k.nama}
        {k.ruas ? <span style={{ fontFamily: MONO, fontSize: 11, color: c.sub, marginLeft: 8 }}>kode {k.ruas}</span> : null}
      </span>
      {bolehUbah && !k.golongan && (
        <Tip label="Ubah nama, ruas kode, atau induknya"><EditButton onClick={() => bukaKelompok({ id: k.id, nama: k.nama, ruas: k.ruas ?? '', induk_id: k.induk_id ?? null })} /></Tip>
      )}
      {bolehUbah && !k.bawaan && (
        <Tip label="Hapus"><DeleteButton iconSize={11} onClick={() => void hapus('kelompok_kib', k.id, k.nama, 'Kelompok yang masih dipakai atau masih punya sub tidak bisa dihapus.')} /></Tip>
      )}
      {bolehUbah && !sub && (
        <PrimaButton variant="ghost" size="sm" disabled={sibuk} onClick={() => bukaKelompok({ id: null, nama: '', ruas: '', induk_id: k.id })}>+ Sub</PrimaButton>
      )}
    </div>
  );

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap', marginBottom: 16 }}>
        <div style={{ fontSize: 12.5, color: c.sub, lineHeight: 1.5, maxWidth: 560 }}>
          Daftar rujukan: jenis belanja, rekening belanjanya, dan kelompok KIB. Barang di tab <b>Barang</b> memilih rekeningnya dari sini.
          Hanya belanja <b>Modal</b> yang masuk antrean Buku Aset (KIB); Barang dan Jasa serta Pegawai selesai di Pengadaan.
        </div>
        {bolehUbah && <PrimaButton variant="purple" disabled={sibuk} onClick={() => void tambahInduk()}>+ Jenis belanja</PrimaButton>}
      </div>

      {data.induk.map((ind, no) => {
        const milik = data.jenis.filter(j => j.kategori_id === ind.id);
        const kata = kataSaring(saring[ind.id] ?? '');
        const cocok = milik.filter(j => cocokSemuaKata([j.kode_rekening, j.nama, j.kelompok_kib], kata));
        const nTampil = batas[ind.id] ?? PER_HALAMAN_DAFTAR;
        const tampil = potongDaftar(cocok, nTampil, ubah?.id, milik);
        const terbuka = buka.has(ind.id);
        const modal = isModal(ind.nama);
        const v = isian[ind.id] ?? { kode: '', nama: '', kib: '' };
        const setV = (n: IsianJenis) => setIsian(s => ({ ...s, [ind.id]: n }));
        return (
          <div key={ind.id} style={{ background: c.card, border: `1px solid ${c.border}`, borderRadius: 10, marginBottom: 12, overflow: 'hidden' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 12px' }}>
              <button type="button" onClick={() => setBuka(s => { const n = new Set(s); if (n.has(ind.id)) n.delete(ind.id); else n.add(ind.id); return n; })}
                aria-expanded={terbuka}
                style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 6, background: 'none', border: 0, color: c.text, cursor: 'pointer', fontSize: 14, fontWeight: 700, textAlign: 'left', padding: 0 }}>
                {terbuka ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                {no + 1}. {ind.nama}
                <span style={{ fontSize: 11.5, color: c.sub, fontWeight: 400, marginLeft: 'auto' }}>{milik.length} rekening</span>
              </button>
              {bolehUbah && !ind.bawaan && (
                <Tip label={milik.length ? 'Kosongkan rekeningnya dulu' : 'Hapus jenis belanja'}>
                  <DeleteButton iconSize={12} onClick={() => void hapus('induk', ind.id, ind.nama, 'Jenis belanja yang masih punya rekening tidak bisa dihapus.')} />
                </Tip>
              )}
            </div>
            {terbuka && (
              <div style={{ borderTop: `1px solid ${c.border}`, padding: '10px 12px' }}>
                {bolehUbah && (
                  <div style={{ marginBottom: 10 }}>
                    <CariRekeningBlud c={c} inp={inp} onPilih={r => setV({ kode: r.kode, nama: r.uraian, kib: modal ? (deteksiKelompokKib(r.kode, r.uraian, daftarKib) ?? v.kib) : '' })} />
                    <div className="bba-kat-form" style={{ marginTop: 8, gridTemplateColumns: modal ? undefined : 'minmax(0, 1fr) minmax(0, 2fr) auto' }}>
                      <input value={v.kode} onChange={e => setV({ ...v, kode: e.target.value })} placeholder="Kode rekening" maxLength={64} style={{ ...inp, fontFamily: MONO }} aria-label="Kode rekening" />
                      <input value={v.nama} onChange={e => setV({ ...v, nama: e.target.value })} onKeyDown={e => { if (e.key === 'Enter') void tambahJenis(ind.id); }}
                        placeholder="Nama rekening belanja" maxLength={255} style={inp} aria-label="Nama rekening belanja" />
                      {modal && pilihKib(v.kib, val => setV({ ...v, kib: val }))}
                      <PrimaButton variant="purple" disabled={sibuk} onClick={() => void tambahJenis(ind.id)}>+ Tambah</PrimaButton>
                    </div>
                    {modal && <div style={{ fontSize: 11.5, color: c.sub, marginTop: 6 }}>Kelompok KIB dikosongkan = ditebak dari kode rekening.</div>}
                  </div>
                )}
                {milik.length > SARING_JENIS_MULAI && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 8 }}>
                    <div style={{ position: 'relative', flex: '1 1 260px' }}>
                      <Search size={14} style={{ position: 'absolute', left: 10, top: 10, color: c.sub }} />
                      <input value={saring[ind.id] ?? ''} onChange={e => { setSaring(s => ({ ...s, [ind.id]: e.target.value })); setBatas(b => ({ ...b, [ind.id]: PER_HALAMAN_DAFTAR })); }}
                        placeholder={`Saring ${milik.length} rekening di ${ind.nama} (kode, nama, atau kelompok)…`} aria-label={`Saring rekening ${ind.nama}`} style={{ ...inp, width: '100%', paddingLeft: 30 }} />
                    </div>
                    <span style={{ fontSize: 11.5, color: c.sub }}>
                      {kata.length ? `${cocok.length} cocok · ` : ''}menampilkan {Math.min(cocok.length, nTampil)} dari {kata.length ? cocok.length : milik.length}
                    </span>
                  </div>
                )}
                {/* Di ponsel baris Modal (kode · nama · KIB · aksi) lebih lebar dari kartu — digeser, bukan terpotong.
                    Tinggi dibatasi: grup Modal bisa ratusan rekening — halaman tidak lagi memanjang ribuan piksel. */}
                <div style={{ ...GAYA_DAFTAR_BERGULIR, border: milik.length > SARING_JENIS_MULAI ? `1px solid ${c.border}` : undefined, borderRadius: 6 }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: modal ? 560 : 0 }}>
                  <tbody>
                    {milik.length === 0 && <tr><td style={{ ...td, color: c.sub, textAlign: 'center' }}>Belum ada rekening.</td></tr>}
                    {milik.length > 0 && cocok.length === 0 && <tr><td style={{ ...td, color: c.sub, textAlign: 'center' }}>Tidak ada rekening yang cocok dengan saringan.</td></tr>}
                    {tampil.map((j, i) => ubah?.id === j.id ? (
                      <tr key={j.id} style={{ background: 'rgba(239,159,39,.08)' }}>
                        <td style={td} colSpan={3}>
                          <div className="bba-kat-form" style={{ gridTemplateColumns: modal ? undefined : 'minmax(0, 1fr) minmax(0, 2fr)' }}>
                            <input value={ubah.kode} onChange={e => setUbah({ ...ubah, kode: e.target.value })} placeholder="Kode rekening" maxLength={64} style={{ ...inp, fontFamily: MONO }} aria-label="Kode rekening" />
                            <input value={ubah.nama} onChange={e => setUbah({ ...ubah, nama: e.target.value })} maxLength={255} style={inp} aria-label="Nama rekening belanja" />
                            {modal && pilihKib(ubah.kib, val => setUbah({ ...ubah, kib: val }))}
                          </div>
                        </td>
                        <td style={{ ...td, textAlign: 'right', whiteSpace: 'nowrap' }}>
                          <div style={{ display: 'inline-flex', gap: 6 }}>
                            <PrimaButton variant="ghost" size="sm" onClick={() => setUbah(null)}>Batal</PrimaButton>
                            <PrimaButton menulis variant="primary" size="sm" disabled={sibuk} onClick={() => void simpanUbah()}>Simpan</PrimaButton>
                          </div>
                        </td>
                      </tr>
                    ) : (
                      <tr key={j.id} style={{ background: i % 2 ? c.rowOdd : 'transparent' }}>
                        <td style={{ ...td, fontFamily: MONO, fontSize: 12, width: 1, whiteSpace: 'nowrap', color: j.kode_rekening ? c.text : c.sub }}>{j.kode_rekening || '—'}</td>
                        <td style={td}>{j.nama}</td>
                        <td style={{ ...td, width: modal ? 260 : 1, fontSize: 12, color: c.sub }}>{modal ? labelKelompok(daftarKib, j.kelompok_kib) || '—' : ''}</td>
                        <td style={{ ...td, textAlign: 'right', whiteSpace: 'nowrap', width: 1 }}>
                          {bolehUbah && <div style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                            <Tip label="Ubah"><EditButton onClick={() => setUbah({ id: j.id, kode: j.kode_rekening ?? '', nama: j.nama, kib: j.kelompok_kib ?? '' })} /></Tip>
                            <Tip label="Hapus"><DeleteButton iconSize={12} onClick={() => void hapus('jenis', j.id, j.nama, 'Rencana, barang, dan surat penawaran yang sudah memakainya tetap menyimpan nama rekeningnya.')} /></Tip>
                          </div>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <TombolTampilLagi sisa={cocok.length - nTampil} onTambah={() => setBatas(b => ({ ...b, [ind.id]: nTampil + PER_HALAMAN_DAFTAR }))} />
                </div>
              </div>
            )}
          </div>
        );
      })}

      <div style={{ background: c.card, border: `1px solid ${c.border}`, borderRadius: 10, padding: '10px 12px', marginTop: 4 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 4 }}>
          <b style={{ fontSize: 13 }}>Golongan KIB dan sub kelompok</b>
          {bolehUbah && <PrimaButton variant="ghost" size="sm" disabled={sibuk} onClick={() => bukaKelompok({ id: null, nama: '', ruas: '', induk_id: null })}>+ Kelompok lain</PrimaButton>}
        </div>
        <div style={{ fontSize: 11.5, color: c.sub, lineHeight: 1.5, marginBottom: 6 }}>
          Golongan A–F resmi dari provinsi. Sub kelompok hanya untuk mengelompokkan dan menyaring di PRIMA. Angka &quot;kode&quot; = ruas kode rekening belanja modal
          yang otomatis masuk ke kelompok itu (2.07 = kelompok 2, rincian 07).
        </div>
        {atas.map(g => [barisKelompok(g, false), ...subMilik(daftarKib, g.id).map(s => barisKelompok(s, true))])}
        {kelompok && (
          <div ref={formKelompok} style={{ marginTop: 10, borderTop: `1px solid ${c.border}`, paddingTop: 10, scrollMarginBlock: 90 }}>
            <div style={{ fontSize: 12.5, fontWeight: 700, marginBottom: 6 }}>{kelompok.id ? 'Ubah kelompok' : kelompok.induk_id ? 'Sub kelompok baru' : 'Kelompok baru'}</div>
            <div className="bba-kat-form" style={{ gridTemplateColumns: 'minmax(0, 2fr) minmax(0, 1fr) minmax(0, 1.5fr)' }}>
              <input ref={namaKelompok} value={kelompok.nama} onChange={e => setKelompok({ ...kelompok, nama: e.target.value })} placeholder="Nama, mis. KENDARAAN" maxLength={128} style={inp} aria-label="Nama kelompok" />
              <input value={kelompok.ruas} onChange={e => setKelompok({ ...kelompok, ruas: e.target.value })} placeholder="Ruas kode, mis. 2.02" maxLength={64} style={{ ...inp, fontFamily: MONO }} aria-label="Ruas kode rekening" />
              <select value={kelompok.induk_id ?? ''} onChange={e => setKelompok({ ...kelompok, induk_id: e.target.value ? Number(e.target.value) : null })} style={inp} aria-label="Di bawah golongan">
                <option value="">— berdiri sendiri —</option>
                {atas.filter(g => g.id !== kelompok.id).map(g => <option key={g.id} value={g.id}>di bawah {g.nama}</option>)}
              </select>
            </div>
            {tolakKelompok && kelompok.nama.trim() && <div style={{ fontSize: 11.5, color: '#BA7517', marginTop: 6 }}>{tolakKelompok}</div>}
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 8 }}>
              <PrimaButton variant="ghost" size="sm" onClick={() => setKelompok(null)}>Batal</PrimaButton>
              <PrimaButton menulis variant="primary" size="sm" disabled={sibuk || !!tolakKelompok} data-tooltip={tolakKelompok ?? undefined} onClick={() => void simpanKelompok()}>Simpan</PrimaButton>
            </div>
          </div>
        )}
      </div>

      <style>{`
.bba-kat-form { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 2fr) minmax(0, 1.2fr) auto; gap: 8px; }
@media (max-width: 640px) { .bba-kat-form { grid-template-columns: 1fr 1fr !important; } }
`}</style>
    </div>
  );
}
