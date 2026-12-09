'use client';
// Tab Barang Master BBA (docs/konsep/bba/CONCEPT-bba-master-pohon.md §4): yang diisi sehari-hari. Barang cukup diberi
// nama, satuan, dan rekening; jenis belanja, golongan KIB, dan sub kelompoknya mengikuti rekening itu. Daftarnya
// pohon Jenis belanja › Golongan › Sub › Rekening › Barang. Barang yang masih dipakai tidak bisa dihapus —
// jalannya Gabungkan (item pindah, satu transaksi).

import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import Link from 'next/link';
import PrimaButton from '@/components/ui/PrimaButton';
import DeleteButton from '@/components/ui/DeleteButton';
import EditButton from '@/components/ui/EditButton';
import Tip from '@/components/ui/Tip';
import { confirmDialog } from '@/components/ui/ConfirmDialog';
import { fetchJson } from '@/lib/shared/api';
import { rapikanNamaBarang } from '@/lib/bba/barang';
import type { BbaBarang, PemakaiBarang } from '@/lib/data/buku-besar-aset';
import { pilihanDariBaris, deteksiKategoriInduk, type JenisKategoriItem, type MasterKategoriData, type RekeningBludItem } from '@/lib/bba/kategori';
import { labelKelompok } from '@/lib/bba/kelompok';
import { susunPohon, barangTerpakai } from '@/lib/bba/pohon-barang';
import { kataSaring, cocokSemuaKata } from '@/lib/bba/daftar-tampil';
import { GAYA_DAFTAR_BERGULIR } from '../_components/TampilLagi';
import CariPilih from '../_components/CariPilih';
import CariRekeningBlud from '../_components/CariRekeningBlud';

type Warna = { card: string; text: string; sub: string; border: string; rowOdd: string; input: string };
/** Rekening yang dipegang barang: id-nya di Master, atau teks lama yang sudah tidak ada di Master. */
type Rekening = { kategori_id: number | null; jenis_kategori_id: number | null; kode_rekening: string };
type Isian = { nama: string; satuan: string; kat: Rekening };
const katKosong: Rekening = { kategori_id: null, jenis_kategori_id: null, kode_rekening: '' };
const kosong: Isian = { nama: '', satuan: '', kat: katKosong };
/** L87: rekening hanya dikirim kalau berubah — barang lama yang cuma punya teks tidak dikosongkan diam-diam. */
const bodyBarang = (isi: Isian, nama: string, asal?: Rekening) => ({
  nama, satuan: isi.satuan,
  ...(!asal || JSON.stringify(asal) !== JSON.stringify(isi.kat)
    ? { kategori_id: isi.kat.kategori_id, jenis_kategori_id: isi.kat.jenis_kategori_id, kode_rekening: isi.kat.kode_rekening.trim() || null }
    : {}),
});
const MONO = "'JetBrains Mono', ui-monospace, monospace";
/** Di bawah ini semuanya ditampilkan; di atasnya yang belum dipakai dilipat supaya yang dikerjakan tidak tenggelam. */
const LIPAT_MULAI = 30;
const MAKS_TAMPIL = 400;

type Props = { c: Warna; awal: BbaBarang[]; kategori: MasterKategoriData; onKategori: () => Promise<void>; bolehUbah: boolean };

export default function BarangPanel({ c, awal, kategori, onKategori, bolehUbah }: Props) {
  const [rows, setRows] = useState<BbaBarang[]>(awal);
  const [baru, setBaru] = useState<Isian>(kosong);
  const [ubah, setUbah] = useState<{ id: number; asal: Rekening; teksLama: string | null } & Isian | null>(null);
  const [gabung, setGabung] = useState<{ dari: BbaBarang; ke: number | null } | null>(null);
  const [cari, setCari] = useState('');
  const [semua, setSemua] = useState(false);
  const [sibuk, setSibuk] = useState(false);
  /** Barang yang ditolak dihapus karena masih dipakai — pemakainya disebut, jalan keluarnya Gabungkan (§5.3). */
  const [dipakai, setDipakai] = useState<{ barang: BbaBarang; pesan: string; pemakai: PemakaiBarang[] } | null>(null);

  async function muat() {
    const d = await fetchJson<unknown>('/api/buku-besar-aset/barang');
    if (d.ok) setRows((d as unknown as { data: BbaBarang[] }).data);
  }

  async function tambah() {
    const nama = rapikanNamaBarang(baru.nama);
    if (!nama) { toast.error('Nama barang wajib diisi'); return; }
    setSibuk(true);
    try {
      const d = await fetchJson<unknown>('/api/buku-besar-aset/barang', { method: 'POST', body: JSON.stringify(bodyBarang(baru, nama)) });
      if (!d.ok) { toast.error(d.message || 'Gagal menambah'); return; }
      toast.success('Barang ditambahkan'); setBaru(kosong); void muat();
    } finally { setSibuk(false); }
  }

  async function simpanUbah() {
    if (!ubah) return;
    const nama = rapikanNamaBarang(ubah.nama);
    if (!nama) { toast.error('Nama barang wajib diisi'); return; }
    setSibuk(true);
    try {
      const d = await fetchJson<unknown>('/api/buku-besar-aset/barang', { method: 'PATCH', body: JSON.stringify({ id: ubah.id, ...bodyBarang(ubah, nama, ubah.asal) }) });
      if (!d.ok) { toast.error(d.message || 'Gagal menyimpan'); return; }
      toast.success('Tersimpan'); setUbah(null); void muat();
    } finally { setSibuk(false); }
  }

  async function hapus(b: BbaBarang) {
    if (!(await confirmDialog({ title: 'Hapus barang', message: `Hapus barang "${b.nama}" dari Master?`, confirmLabel: 'Hapus', variant: 'danger' }))) return;
    const d = await fetchJson<unknown>(`/api/buku-besar-aset/barang?id=${b.id}`, { method: 'DELETE' });
    if (!d.ok && (d as { code?: string }).code === 'BARANG_DIPAKAI') {
      setDipakai({ barang: b, pesan: d.message, pemakai: (d as unknown as { pemakai?: PemakaiBarang[] }).pemakai ?? [] });
      void muat(); return;
    }
    if (!d.ok) { toast.error(d.message || 'Gagal menghapus'); void muat(); return; }
    toast.success('Barang dihapus'); void muat();
  }

  async function jalankanGabung() {
    if (!gabung?.ke) return;
    const ke = rows.find(r => r.id === gabung.ke);
    if (!ke) return;
    if (!(await confirmDialog({
      title: 'Gabungkan barang',
      message: `${gabung.dari.jumlah_item} item${gabung.dari.jumlah_pendataan ? ` dan ${gabung.dari.jumlah_pendataan} pendataan eksisting` : ''} "${gabung.dari.nama}" dipindah ke "${ke.nama}", lalu "${gabung.dari.nama}" dihapus dari Master. Riwayat beli dan pendataannya ikut pindah; lokasi yang didata kedua barang ditandai "perlu didata ulang".`,
      confirmLabel: 'Gabungkan', variant: 'warning',
    }))) return;
    setSibuk(true);
    try {
      const d = await fetchJson<unknown>('/api/buku-besar-aset/barang/gabung', { method: 'POST', body: JSON.stringify({ dari: gabung.dari.id, ke: ke.id }) });
      if (!d.ok) { toast.error(d.message || 'Gagal menggabungkan'); return; }
      toast.success(`${(d as unknown as { dipindah: number }).dipindah} item dipindah ke "${ke.nama}"`);
      setGabung(null); void muat();
    } finally { setSibuk(false); }
  }

  /** Rekening dari Master Akun / Kode Besar BLUD: dimasukkan ke Master lalu langsung dipakai. */
  async function ambilDariBlud(r: RekeningBludItem): Promise<JenisKategoriItem | null> {
    const ada = kategori.jenis.find(j => (j.kode_rekening ?? '').replace(/\s+/g, '') === r.kode.replace(/\s+/g, ''));
    if (ada) return ada;
    const induk = deteksiKategoriInduk(r.kode, r.uraian);
    if (!induk) { toast.error('Jenis belanjanya tidak terbaca dari kode itu. Tambahkan rekeningnya lewat tab Rekening.'); return null; }
    setSibuk(true);
    try {
      const d = await fetchJson<unknown>('/api/buku-besar-aset/kategori', { method: 'POST', body: JSON.stringify({ aksi: 'jenis', kategori: induk, jenis_kategori: r.uraian, kode_rekening: r.kode }) });
      if (!d.ok) { toast.error(d.message || 'Gagal mengambil rekening'); return null; }
      await onKategori();
      toast.success('Rekening ditambahkan ke Master');
      return (d as unknown as { data: JenisKategoriItem }).data;
    } finally { setSibuk(false); }
  }

  const inp: React.CSSProperties = { border: `1px solid ${c.border}`, borderRadius: 6, padding: '7px 10px', fontSize: 13, color: c.text, background: c.input, minWidth: 0, boxSizing: 'border-box' };
  const td: React.CSSProperties = { padding: '7px 12px', fontSize: 13, color: c.text, borderBottom: `1px solid ${c.border}` };
  const kata = kataSaring(cari);
  const terpakai = useMemo(() => rows.filter(barangTerpakai).length, [rows]);
  // Mencari selalu menjangkau semuanya; tanpa kata cari, yang belum dipakai dilipat begitu Master jadi panjang.
  const lipat = !semua && kata.length === 0 && rows.length > LIPAT_MULAI && terpakai > 0;
  const cocok = rows.filter(r => (lipat ? barangTerpakai(r) || r.id === ubah?.id : true)
    && cocokSemuaKata([r.nama, r.kategori, r.jenis_kategori ?? r.kategori_aset, r.kode_rekening, r.kelompok_kib, r.satuan], kata));
  const pohon = useMemo(() => susunPohon(cocok.slice(0, MAKS_TAMPIL), kategori.induk, kategori.kelompok_kib), [cocok, kategori]);
  const tersembunyi = rows.length - (lipat ? rows.filter(r => barangTerpakai(r) || r.id === ubah?.id).length : rows.length);

  const pilihRekening = (isi: Isian, set: (kat: Rekening) => void, teksLama?: string | null) => (
    <PilihRekening c={c} inp={inp} master={kategori} nilai={isi.kat} teksLama={teksLama} sibuk={sibuk} bolehBlud={bolehUbah}
      onPilih={j => set(j ? { kategori_id: j.kategori_id, jenis_kategori_id: j.id, kode_rekening: j.kode_rekening ?? '' } : katKosong)}
      onBlud={async r => { const j = await ambilDariBlud(r); if (j) set({ kategori_id: j.kategori_id, jenis_kategori_id: j.id, kode_rekening: j.kode_rekening ?? '' }); }} />
  );

  return (
    <div>
      <div style={{ fontSize: 12.5, color: c.sub, marginBottom: 12, lineHeight: 1.5 }}>
        Jenis barang (“CT Scan”, “Laptop”, “Kursi Roda”). Cukup isi nama, satuan, dan rekeningnya — jenis belanja, golongan KIB, dan sub kelompoknya
        mengikuti rekening itu. Spesifikasi tetap di uraian rencana. Kembar seperti “Laptop” / “Laptop Kantor”? Pakai <b>Gabungkan</b>.
      </div>
      {dipakai && (
        <div role="alert" style={{ marginBottom: 12, padding: '10px 12px', borderRadius: 10, border: '1px solid rgba(186,117,23,.45)', background: 'rgba(186,117,23,.08)', fontSize: 12.5 }}>
          <div style={{ marginBottom: 6 }}><b>“{dipakai.barang.nama}” belum bisa dihapus.</b> {dipakai.pesan}</div>
          {dipakai.pemakai.length > 0 && (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 8 }}>
              <span style={{ color: c.sub }}>Dipakai oleh:</span>
              {dipakai.pemakai.map((p, i) => (
                <Link key={i} href={p.jenis === 'RENCANA' ? `/buku-besar-aset?tab=semua&tahun=${p.tahun}` : `/buku-besar-aset/aset?barang=${p.barang_id}`}
                  style={{ fontFamily: MONO, fontSize: 11.5, color: '#7C5CFC' }}>{p.kode}{p.jenis === 'RENCANA' ? ` (${p.tahun})` : ''}</Link>
              ))}
            </div>
          )}
          <div style={{ display: 'flex', gap: 8 }}>
            {rows.length > 1 && <PrimaButton variant="warning" size="sm" onClick={() => { setGabung({ dari: dipakai.barang, ke: null }); setDipakai(null); }}>Gabungkan ke barang lain…</PrimaButton>}
            <PrimaButton variant="ghost" size="sm" onClick={() => setDipakai(null)}>Tutup</PrimaButton>
          </div>
        </div>
      )}
      {bolehUbah && (
        <div style={{ background: c.card, border: `1px solid ${c.border}`, borderRadius: 10, padding: 12, marginBottom: 14 }}>
          <div className="bba-mb-form">
            <input value={baru.nama} onChange={e => setBaru({ ...baru, nama: e.target.value })} onKeyDown={e => { if (e.key === 'Enter') void tambah(); }} placeholder="Nama barang baru…" maxLength={160} style={inp} aria-label="Nama barang" />
            <input value={baru.satuan} onChange={e => setBaru({ ...baru, satuan: e.target.value })} placeholder="Satuan" maxLength={32} style={inp} aria-label="Satuan" />
            <PrimaButton variant="purple" onClick={() => void tambah()} disabled={sibuk}>+ Tambah</PrimaButton>
            <div style={{ gridColumn: '1 / -1' }}>{pilihRekening(baru, kat => setBaru(b => ({ ...b, kat })))}</div>
          </div>
        </div>
      )}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 10 }}>
        <input value={cari} onChange={e => setCari(e.target.value)} placeholder={`Cari ${rows.length} barang (nama, rekening, kode, kelompok)…`} style={{ ...inp, flex: '1 1 260px' }} aria-label="Cari barang" />
        <span style={{ fontSize: 11.5, color: c.sub }}>
          {kata.length ? `${cocok.length} cocok` : `${rows.length} barang · ${terpakai} dipakai`}
        </span>
        {(lipat || semua) && rows.length > LIPAT_MULAI && (
          <PrimaButton variant="ghost" size="sm" onClick={() => setSemua(s => !s)}>
            {lipat ? `Tampilkan ${tersembunyi} yang belum dipakai` : 'Sembunyikan yang belum dipakai'}
          </PrimaButton>
        )}
      </div>
      <div style={{ background: c.card, border: `1px solid ${c.border}`, borderRadius: 10, ...GAYA_DAFTAR_BERGULIR }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <tbody>
            {pohon.length === 0 && <tr><td style={{ ...td, textAlign: 'center', color: c.sub, padding: 24 }} colSpan={2}>{rows.length === 0 ? 'Belum ada barang. Tambah satu di atas, atau pakai Impor Master.' : 'Tidak ada yang cocok.'}</td></tr>}
            {pohon.map(p => {
              if (p.jenis === 'kepala') {
                return (
                  <tr key={p.kunci}><td colSpan={2} style={{ ...td, paddingLeft: 12 + p.tingkat * 16, fontWeight: 700, fontSize: p.tingkat === 0 ? 13.5 : 12.5, background: p.tingkat === 0 ? c.rowOdd : 'transparent', color: p.tingkat === 2 ? '#7C5CFC' : c.text }}>
                    {p.huruf && <span style={{ fontFamily: MONO, color: '#EF9F27', marginRight: 6 }}>{p.huruf}</span>}
                    {p.tingkat === 2 ? '› ' : ''}{p.teks}
                    <span style={{ fontWeight: 400, color: c.sub, fontSize: 11.5, marginLeft: 8 }}>{p.jumlah} barang</span>
                  </td></tr>
                );
              }
              if (p.jenis === 'rekening') {
                return (
                  <tr key={p.kunci}><td colSpan={2} style={{ ...td, paddingLeft: 60, fontSize: 12, color: c.sub, borderBottom: 'none', paddingBottom: 2 }}>
                    {p.kode && <span style={{ fontFamily: MONO, fontSize: 11.5 }}>{p.kode}</span>}{p.kode && p.nama ? ' — ' : ''}{p.nama}
                  </td></tr>
                );
              }
              const r = p.barang;
              if (ubah?.id === r.id) {
                return (
                  <tr key={p.kunci} style={{ background: 'rgba(239,159,39,.08)' }}>
                    <td style={td}>
                      <div className="bba-mb-form" style={{ gridTemplateColumns: 'minmax(0, 2fr) 110px' }}>
                        <input value={ubah.nama} onChange={e => setUbah({ ...ubah, nama: e.target.value })} maxLength={160} style={inp} aria-label="Nama barang" />
                        <input value={ubah.satuan} onChange={e => setUbah({ ...ubah, satuan: e.target.value })} placeholder="Satuan" maxLength={32} style={inp} aria-label="Satuan" />
                        <div style={{ gridColumn: '1 / -1' }}>{pilihRekening(ubah, kat => setUbah(u => (u ? { ...u, kat } : u)), ubah.teksLama)}</div>
                      </div>
                    </td>
                    <td style={{ ...td, textAlign: 'right', whiteSpace: 'nowrap', verticalAlign: 'top' }}>
                      <div style={{ display: 'inline-flex', gap: 6 }}>
                        <PrimaButton variant="ghost" size="sm" onClick={() => setUbah(null)}>Batal</PrimaButton>
                        <PrimaButton menulis variant="primary" size="sm" disabled={sibuk} onClick={() => void simpanUbah()}>Simpan</PrimaButton>
                      </div>
                    </td>
                  </tr>
                );
              }
              const pakai = [r.jumlah_item ? `${r.jumlah_item} rencana` : '', r.jumlah_aset ? `${r.jumlah_aset} aset` : '', r.jumlah_penawaran ? `${r.jumlah_penawaran} penawaran` : '', r.jumlah_pendataan ? `${r.jumlah_pendataan} pendataan` : ''].filter(Boolean);
              return (
                <tr key={p.kunci}>
                  <td style={{ ...td, paddingLeft: 76 }}>
                    <b>{r.nama}</b>
                    <span style={{ color: c.sub, fontSize: 11.5, marginLeft: 8 }}>{[r.satuan, pakai.length ? pakai.join(', ') : 'belum dipakai'].filter(Boolean).join(' · ')}</span>
                  </td>
                  <td style={{ ...td, textAlign: 'right', whiteSpace: 'nowrap', width: 1 }}>
                    {bolehUbah && <div style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                      <Tip label="Ubah"><EditButton onClick={() => {
                        const kat: Rekening = { ...pilihanDariBaris(kategori, r), kode_rekening: r.kode_rekening ?? '' };
                        setUbah({ id: r.id, nama: r.nama, satuan: r.satuan ?? '', kat, asal: kat, teksLama: kat.jenis_kategori_id ? null : r.jenis_kategori ?? r.kategori_aset ?? null });
                      }} /></Tip>
                      <PrimaButton variant="ghost" size="sm" disabled={rows.length < 2} onClick={() => setGabung({ dari: r, ke: null })}>Gabungkan…</PrimaButton>
                      <Tip label={barangTerpakai(r) ? 'Masih dipakai — tekan untuk melihat pemakainya' : 'Hapus'}><DeleteButton iconSize={12} onClick={() => void hapus(r)} /></Tip>
                    </div>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {cocok.length > MAKS_TAMPIL && <div style={{ padding: '8px 12px', fontSize: 12, color: c.sub }}>Menampilkan {MAKS_TAMPIL} pertama dari {cocok.length}. Persempit dengan kata cari.</div>}
      </div>

      {gabung && (
        <div onClick={() => setGabung(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 16 }}>
          <div onClick={e => e.stopPropagation()} style={{ background: c.card, color: c.text, border: `1px solid ${c.border}`, borderRadius: 14, width: 'min(460px, 96vw)', padding: 18 }}>
            <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 8 }}>Gabungkan “{gabung.dari.nama}”</div>
            <div style={{ fontSize: 12.5, color: c.sub, marginBottom: 12 }}>
              {gabung.dari.jumlah_item} item pindah ke barang yang dipilih, lalu “{gabung.dari.nama}” dihapus dari Master.
            </div>
            <select value={gabung.ke ?? ''} onChange={e => setGabung({ ...gabung, ke: e.target.value ? Number(e.target.value) : null })} style={{ ...inp, width: '100%' }} aria-label="Gabungkan ke">
              <option value="">— pilih barang tujuan —</option>
              {rows.filter(r => r.id !== gabung.dari.id).map(r => <option key={r.id} value={r.id}>{r.nama} ({r.jumlah_item} item)</option>)}
            </select>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 16 }}>
              <PrimaButton variant="ghost" onClick={() => setGabung(null)}>Batal</PrimaButton>
              <PrimaButton menulis variant="warning" disabled={sibuk || !gabung.ke} onClick={() => void jalankanGabung()}>Gabungkan</PrimaButton>
            </div>
          </div>
        </div>
      )}
      <style>{`
.bba-mb-form { display: grid; grid-template-columns: minmax(0, 2fr) 110px auto; gap: 8px; }
@media (max-width: 640px) { .bba-mb-form { grid-template-columns: 1fr 1fr !important; } .bba-mb-form > :first-child { grid-column: 1 / -1; } }
`}</style>
    </div>
  );
}

/** Satu isian rekening. Memilihnya ikut menentukan jenis belanja, golongan KIB, dan sub kelompok — ketiganya hanya ditampilkan. */
function PilihRekening({ c, inp, master, nilai, teksLama, onPilih, onBlud, sibuk, bolehBlud }: {
  c: Warna; inp: React.CSSProperties; master: MasterKategoriData; nilai: Rekening; teksLama?: string | null;
  onPilih: (j: JenisKategoriItem | null) => void; onBlud: (r: RekeningBludItem) => void | Promise<void>; sibuk: boolean; bolehBlud: boolean;
}) {
  const [ketik, setKetik] = useState<string | null>(null);
  const [blud, setBlud] = useState(false);
  const terpilih = master.jenis.find(j => j.id === nilai.jenis_kategori_id) ?? null;
  const opsi = useMemo(() => master.jenis.map(j => ({
    kunci: String(j.id), label: j.nama, cari: j.kode_rekening ?? '',
    sub: [j.kategori, j.kode_rekening, labelKelompok(master.kelompok_kib, j.kelompok_kib)].filter(Boolean).join(' · '),
  })), [master]);
  const teks = ketik ?? (terpilih ? `${terpilih.kode_rekening ? `${terpilih.kode_rekening} — ` : ''}${terpilih.nama}` : '');
  const kelompok = terpilih ? labelKelompok(master.kelompok_kib, terpilih.kelompok_kib) : '';
  return (
    <div style={{ display: 'grid', gap: 6 }}>
      <div style={{ fontSize: 11, color: c.sub }}>Rekening belanja <span style={{ fontWeight: 400 }}>— cari kode atau nama</span></div>
      <CariPilih c={c} inp={{ ...inp, width: '100%' }} disabled={sibuk} ariaLabel="Rekening belanja" judul={`Rekening di Master — ${master.jenis.length}`}
        teks={teks} placeholder={master.jenis.length ? 'cari rekening, mis. "kedokteran" atau 5.2.02.07' : 'Master rekening masih kosong — ambil dari Master Akun BLUD di bawah'}
        onBlur={() => setKetik(null)} onTeks={t => { setKetik(t); if (!t) onPilih(null); }}
        opsi={opsi} onPilih={o => { setKetik(null); onPilih(master.jenis.find(j => String(j.id) === o.kunci) ?? null); }} manual={null} />
      {terpilih ? (
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', fontSize: 11.5 }}>
          <span style={{ border: `1px solid ${c.border}`, borderRadius: 20, padding: '1px 9px' }}>Belanja {terpilih.kategori}</span>
          {kelompok && <span style={{ border: '1px solid #7C5CFC', color: '#7C5CFC', borderRadius: 20, padding: '1px 9px', fontWeight: 600 }}>KIB {kelompok}</span>}
        </div>
      ) : teksLama ? (
        <div style={{ fontSize: 11.5, color: '#BA7517' }}>Rekening lama “{teksLama}” sudah tidak ada di Master. Pilih rekening lain untuk menggantinya; dibiarkan, teks lamanya tetap.</div>
      ) : null}
      {bolehBlud && (blud
        ? <CariRekeningBlud c={c} inp={inp} placeholder="Cari di Master Akun / Kode Besar BLUD — memilihnya memasukkan rekening itu ke Master…" onPilih={r => { setBlud(false); void onBlud(r); }} />
        : <button type="button" onClick={() => setBlud(true)} style={{ justifySelf: 'start', background: 'none', border: 'none', padding: 0, color: '#378ADD', fontSize: 11.5, cursor: 'pointer', textDecoration: 'underline' }}>
            Tidak ada di daftar? Ambil dari Master Akun BLUD
          </button>)}
    </div>
  );
}
