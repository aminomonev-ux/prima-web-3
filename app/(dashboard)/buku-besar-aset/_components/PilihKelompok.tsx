'use client';
// Saringan golongan/sub kelompok KIB untuk Rencana, Pengadaan, dan Cetak (konsep CONCEPT-bba-master-pohon §9.7).
// Pilihannya dari Master; aturan cocoknya satu di `namaKelompokSaring` — layar tidak menyalinnya.
import type { KelompokKibItem } from '@/lib/bba/kategori';
import { pilihanKelompokSaring } from '@/lib/bba/kategori';

export default function PilihKelompok({ daftar, nilai, onUbah, style, label = 'Kelompok KIB' }: {
  daftar: readonly KelompokKibItem[];
  nilai: string;
  onUbah: (v: string) => void;
  style?: React.CSSProperties;
  label?: string;
}) {
  return (
    <select value={nilai} onChange={e => onUbah(e.target.value)} style={style} aria-label={label}>
      <option value="">Semua kelompok</option>
      {pilihanKelompokSaring(daftar).map(o => <option key={o.nilai} value={o.nilai}>{o.label}</option>)}
    </select>
  );
}
