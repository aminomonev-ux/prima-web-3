'use client';

// Tautan kecil "Buka di Drive" di samping tombol Unduh (CONCEPT-drive-laporan-modul §7/§14). Tampil HANYA bila berkas
// laporan modul itu sudah tercatat terkirim dan penanya lolos pagar Unduh modulnya — selebihnya tidak menggambar apa pun.
// Permintaan dari satu halaman dikumpulkan jadi satu panggilan (Riwayat PK bisa memuat puluhan baris).
import { useEffect, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { fetchJson } from '@/lib/shared/api';
import { keteranganTautan, type TautanLaporan } from '@/lib/shared/laporan-drive';

const UMUR_MS = 60_000;
const tembolok = new Map<string, { pada: number; janji: Promise<TautanLaporan | null> }>();
let antre: { kunci: string; selesai: (t: TautanLaporan | null) => void }[] = [];
let jadwal: ReturnType<typeof setTimeout> | null = null;

function kirimAntrean() {
  const isi = antre; antre = []; jadwal = null;
  const kunci = [...new Set(isi.map(x => x.kunci))];
  void (async () => {
    let data: Record<string, TautanLaporan> = {};
    try {
      for (let i = 0; i < kunci.length; i += 100) {
        const d = await fetchJson<Record<string, TautanLaporan>>(`/api/laporan-drive/tautan?kunci=${encodeURIComponent(kunci.slice(i, i + 100).join(','))}`);
        if (d.ok) data = { ...data, ...(d.data ?? {}) };
      }
    } catch { /* tautan hanya pelengkap — gagal = tidak tampil */ }
    for (const x of isi) x.selesai(data[x.kunci] ?? null);
  })();
}

function mintaTautan(kunci: string): Promise<TautanLaporan | null> {
  const ada = tembolok.get(kunci);
  if (ada && Date.now() - ada.pada < UMUR_MS) return ada.janji;
  const janji = new Promise<TautanLaporan | null>(selesai => {
    antre.push({ kunci, selesai });
    jadwal ??= setTimeout(kirimAntrean, 0);
  });
  tembolok.set(kunci, { pada: Date.now(), janji });
  return janji;
}

/** `ringkas` = ikon saja (baris tabel bertombol ikon); `gaya` menimpa gaya tautannya, `posTooltip` = `data-tooltip-pos`. */
export default function BukaDiDrive({ kunci, label = 'Buka di Drive', ringkas = false, gaya, posTooltip }: {
  kunci: string | null | undefined; label?: string; ringkas?: boolean; gaya?: React.CSSProperties; posTooltip?: 'left';
}) {
  const [hasil, setHasil] = useState<{ kunci: string; tautan: TautanLaporan | null } | null>(null);
  useEffect(() => {
    if (!kunci) return;
    let batal = false;
    void mintaTautan(kunci).then(t => { if (!batal) setHasil({ kunci, tautan: t }); });
    return () => { batal = true; };
  }, [kunci]);
  // Jawaban untuk kunci lain (tahun/sumber baru saja diganti) tidak dipakai.
  const t = hasil && hasil.kunci === kunci ? hasil.tautan : null;
  if (!kunci || !t) return null;
  return (
    <a href={t.url} target="_blank" rel="noopener noreferrer" data-tooltip={ringkas ? `${label} — ${keteranganTautan(t)}` : keteranganTautan(t)}
      data-tooltip-pos={posTooltip} aria-label={label}
      style={gaya ?? { display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12, fontWeight: 600, color: 'inherit', opacity: 0.85, textDecoration: 'underline', textUnderlineOffset: 2, whiteSpace: 'nowrap' }}>
      <ExternalLink size={ringkas ? 12 : 13} aria-hidden />
      {!ringkas && label}
    </a>
  );
}
