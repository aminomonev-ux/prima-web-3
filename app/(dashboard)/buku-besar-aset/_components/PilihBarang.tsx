'use client';
// Pemilih barang (Master Barang, CONCEPT-bba-perencanaan §5.1) untuk modal item. Memilih atau
// "buat barang baru" hanya mengubah ISIAN — barang barunya dibuat server saat Simpan item, di
// transaksi yang sama (L78), jadi batal menyimpan tidak meninggalkan barang yatim di Master.

import { useMemo, useState } from 'react';
import { rapikanNamaBarang, type BarangRingan } from '@/lib/bba/barang';
import CariPilih from './CariPilih';
import type { Warna } from './ModalItem';

export type PilihanBarang = { id: number; nama: string } | { baru: string } | null;

export const labelPilihan = (p: PilihanBarang) => !p ? '' : 'id' in p ? p.nama : p.baru;

type Props = {
  daftar: readonly BarangRingan[];
  nilai: PilihanBarang;
  /** Saran dari uraian (`saranBarang`) — ditawarkan selama belum ada pilihan. */
  saran: BarangRingan | null;
  onUbah: (p: PilihanBarang) => void;
  c: Warna;
  inp: React.CSSProperties;
};

// Daftar lewat CariPilih (portal `position: fixed`): dulu `position: absolute` di dalam pembungkus tabel ber-`overflow-x: auto`
// — overflow-x auto memaksa overflow-y ikut auto, jadi daftar terpotong dan baru terlihat sesudah digulir.
export default function PilihBarang({ daftar, nilai, saran, onUbah, c, inp }: Props) {
  const [teks, setTeks] = useState('');
  const opsi = useMemo(() => daftar.map(b => ({ kunci: String(b.id), label: b.nama })), [daftar]);
  const pilih = (p: PilihanBarang) => { onUbah(p); setTeks(''); };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      {nilai && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5 }}>
          <span style={{ border: '1px solid #378ADD', color: '#378ADD', borderRadius: 20, padding: '2px 10px', fontWeight: 600 }}>
            {labelPilihan(nilai)}{'baru' in nilai ? ' · baru' : ''}
          </span>
          <button type="button" onClick={() => pilih(null)} style={{ background: 'none', border: 'none', color: c.sub, cursor: 'pointer', fontSize: 12, textDecoration: 'underline', padding: 0 }}>
            Lepas
          </button>
        </div>
      )}
      {!nilai && saran && (
        <div style={{ fontSize: 12, color: c.sub }}>
          Saran: <button type="button" onClick={() => pilih({ id: saran.id, nama: saran.nama })}
            style={{ background: 'none', border: 'none', color: '#7C5CFC', fontWeight: 600, cursor: 'pointer', padding: 0, textDecoration: 'underline', fontSize: 12 }}>{saran.nama}</button>
        </div>
      )}
      <CariPilih c={c} inp={inp} teks={teks} onTeks={setTeks} opsi={opsi} ariaLabel="Barang" maks={80}
        placeholder={nilai ? 'Ganti barang — cari atau ketik nama baru…' : 'Cari barang atau ketik nama baru…'}
        judul={`Master Barang · ${daftar.length} barang`}
        kaki="Daftar ini dikelola di menu Master → Barang."
        onPilih={o => { const b = daftar.find(x => String(x.id) === o.kunci); if (b) pilih({ id: b.id, nama: b.nama }); }}
        manual={t => `+ Buat barang baru “${rapikanNamaBarang(t)}”`}
        onManual={t => { const nama = rapikanNamaBarang(t); if (nama) pilih({ baru: nama }); }} />
    </div>
  );
}
