'use client';
// Daftar panjang Master BBA — tombol "Tampilkan lagi" + wadah bergulir bersama (aturannya lib/bba/daftar-tampil.ts).
import type { CSSProperties } from 'react';
import PrimaButton from '@/components/ui/PrimaButton';
import { PER_HALAMAN_DAFTAR } from '@/lib/bba/daftar-tampil';

/** Tinggi daftar dibatasi & bergulir sendiri — halaman tidak memanjang ribuan piksel. Tooltip aksi (Tip) sudah portal. */
export const GAYA_DAFTAR_BERGULIR: CSSProperties = { overflow: 'auto', maxHeight: '60vh' };

export function TombolTampilLagi({ sisa, onTambah }: { sisa: number; onTambah: () => void }) {
  if (sisa <= 0) return null;
  return (
    <div style={{ padding: 10, textAlign: 'center' }}>
      <PrimaButton variant="ghost" size="sm" onClick={onTambah}>Tampilkan {Math.min(PER_HALAMAN_DAFTAR, sisa)} lagi ({sisa} tersisa)</PrimaButton>
    </div>
  );
}
