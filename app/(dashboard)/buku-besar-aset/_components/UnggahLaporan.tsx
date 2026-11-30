'use client';
// "Unggah Excel yang disunting" (docs/konsep/bba/CONCEPT-bba-penawaran-master.md §4 #5, U5): laporan hasil Unduh atau salinan
// Drive yang disunting di luar Drive (offline, dikirim lewat WA). Memilih berkas hanya membuka tinjauan — tidak ada yang ditulis
// sebelum Terapkan, dan Terapkan memakai jalur simpan menu yang sama dengan tinjauan Drive.
import { useRef, useState } from 'react';
import { Upload } from 'lucide-react';
import PrimaButton from '@/components/ui/PrimaButton';
import { TinjauDrive } from './TinjauDrive';
import type { WarnaBba } from './BbaShell';

/** `kunci` = berkas yang dimaksud tempat tombol ini (`rencana:{tahun}` / `penawaran`); penanda di dalam berkas yang menentukan. */
export function TombolUnggahLaporan({ c, kunci, disabled }: { c: WarnaBba; kunci: string; disabled?: boolean }) {
  const [berkas, setBerkas] = useState<File | null>(null);
  const pilih = useRef<HTMLInputElement>(null);
  return (<>
    <input ref={pilih} type="file" hidden accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" aria-label="Berkas Excel laporan BBA"
      onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) setBerkas(f); }} />
    <PrimaButton variant="ghost" size="sm" iconLeft={<Upload size={14} />} disabled={disabled}
      data-tooltip="Excel hasil Unduh atau salinan Drive yang disunting di luar Drive — perubahannya ditinjau dulu (pakai berkas / tetap PRIMA), baru ditulis lewat Simpan biasa"
      onClick={() => pilih.current?.click()}>Unggah Excel yang disunting</PrimaButton>
    {berkas && <TinjauDrive c={c} kunci={kunci} unggah={berkas} onTutup={() => setBerkas(null)} onSelesai={() => { setBerkas(null); window.location.reload(); }} />}
  </>);
}
