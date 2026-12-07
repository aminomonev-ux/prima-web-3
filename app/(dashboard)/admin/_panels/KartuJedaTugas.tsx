'use client';
// app/(dashboard)/admin/_panels/KartuJedaTugas.tsx — "Jeda tugas terjadwal" di tab Tugas terjadwal (Pusat Kendali §7.1,
// keputusan #10, Tahap 9; pindah dari Pemeliharaan 2026-12-07, §2.4b). Untuk migrasi/pindah server: tugas terpilih tetap
// dipanggil Task Scheduler dan tetap berdenyut, tapi pekerjaannya dilewati sampai tenggat. Penjaga tidak bisa dijeda.
import { useCallback, useEffect, useState } from 'react';
import { Clock, PlayCircle } from 'lucide-react';
import { toast } from 'sonner';
import PrimaButton from '@/components/ui/PrimaButton';
import { confirmDialog, promptDialog } from '@/components/ui/ConfirmDialog';
import { fetchJson } from '@/lib/shared/api';
import { MIN_ALASAN_JEDA, PILIHAN_LAMA_JEDA_JAM, type JedaCron } from '@/lib/admin/jeda-cron';
import { labelLamaBeku } from '@/lib/security/pembekuan';

interface Tugas { endpoint: string; label: string }

/** `onBerubah` — tabel tugas di atasnya ikut dimuat ulang sesudah jeda dipasang/dilepas. */
export function KartuJedaTugas({ onBerubah }: { onBerubah?: () => void } = {}) {
  const [jeda, setJeda] = useState<JedaCron | null>(null);
  const [daftar, setDaftar] = useState<Tugas[]>([]);
  const [pilih, setPilih] = useState<Set<string>>(new Set());
  const [jam, setJam] = useState<number>(2);
  const [alasan, setAlasan] = useState('');
  const [sibuk, setSibuk] = useState(false);

  const muat = useCallback(async () => {
    const r = await fetchJson('/api/admin/tugas-terjadwal');
    if (!r.ok) return;
    const bisa = new Set((r.bisa_dijeda as string[] | undefined) ?? []);
    setDaftar(((r.tugas as Tugas[] | undefined) ?? []).filter((t) => bisa.has(t.endpoint)));
    setJeda((r.jeda as JedaCron | null) ?? null);
  }, []);

  useEffect(() => { const t = setTimeout(() => { void muat(); }, 0); return () => clearTimeout(t); }, [muat]);

  const alih = (e: string) => setPilih((lama) => { const b = new Set(lama); if (b.has(e)) b.delete(e); else b.add(e); return b; });
  const label = (e: string) => daftar.find((t) => t.endpoint === e)?.label ?? e;
  const alasanOk = alasan.trim().length >= MIN_ALASAN_JEDA;

  async function kirim(body: Record<string, unknown>, berhasil: string) {
    setSibuk(true);
    try {
      const r = await fetchJson('/api/admin/tugas-terjadwal', { method: 'POST', body: JSON.stringify(body) });
      if (!r.ok) { toast.error(r.message); return; }
      toast.success(berhasil);
      setPilih(new Set()); setAlasan('');
      await muat();
      onBerubah?.();
    } finally { setSibuk(false); }
  }

  async function jedakan() {
    const ok = await confirmDialog({
      title: 'Jeda tugas terjadwal?',
      message: `${pilih.size} tugas berhenti bekerja selama ${labelLamaBeku(jam)}: ${[...pilih].map(label).join(', ')}.`
        + '\n\nTugas tetap dipanggil Task Scheduler dan tampil kuning "dijeda" di tabel di atas. Setelah waktunya habis, tugas berjalan lagi dengan sendirinya.',
      confirmLabel: 'Jeda',
      variant: 'danger',
    });
    if (ok) await kirim({ aksi: 'jeda', tugas: [...pilih], jam, alasan: alasan.trim() }, 'Tugas terpilih dijeda.');
  }

  async function lanjutkan() {
    const isi = await promptDialog({
      title: 'Lanjutkan tugas sekarang?',
      message: 'Tugas yang dijeda akan bekerja lagi pada jadwal berikutnya.',
      label: 'Alasan (tercatat di Jejak Audit)', minLength: MIN_ALASAN_JEDA, maxLength: 500,
      confirmLabel: 'Lanjutkan', cancelLabel: 'Kembali',
    });
    if (isi !== null) await kirim({ aksi: 'lanjut', alasan: isi.trim() }, 'Tugas berjalan lagi.');
  }

  return (
    <div className="ap-card" style={{ marginBottom: 20 }}>
      <div className="ap-card-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}><Clock size={14} /> JEDA TUGAS TERJADWAL</div>
      {jeda ? (
        <>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 10 }}>
            <span className="ap-badge badge-yellow">DIJEDA</span>
            <span style={{ fontSize: 12, color: 'var(--ap-dim)' }}>oleh {jeda.oleh} sampai {jeda.sampai.slice(0, 16)}</span>
          </div>
          <div style={{ fontSize: 12.5, color: 'var(--ap-fg2)', marginBottom: 6 }}>{jeda.tugas.map(label).join(', ')}</div>
          <div style={{ fontSize: 12, color: 'var(--ap-dim)', marginBottom: 12 }}>Alasan: {jeda.alasan}</div>
          <PrimaButton variant="success" size="sm" iconLeft={<PlayCircle size={12} />} disabled={sibuk} onClick={() => void lanjutkan()}>
            Lanjutkan sekarang
          </PrimaButton>
        </>
      ) : (
        <>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 10 }}>
            {daftar.map((t) => (
              <label key={t.endpoint} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: 'var(--ap-fg2)' }}>
                <input type="checkbox" checked={pilih.has(t.endpoint)} onChange={() => alih(t.endpoint)} /> {t.label}
              </label>
            ))}
          </div>
          <input className="ap-input" value={alasan} maxLength={500} onChange={(e) => setAlasan(e.target.value)}
            placeholder="Alasan, misalnya pindah server malam ini" aria-label="Alasan jeda" style={{ marginBottom: 8 }} />
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12 }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: 'var(--ap-fg2)' }}>
              berjalan lagi sendiri setelah
              <select className="ap-select" value={jam} onChange={(e) => setJam(Number(e.target.value))} aria-label="Lama jeda">
                {PILIHAN_LAMA_JEDA_JAM.map((h) => <option key={h} value={h}>{labelLamaBeku(h)}</option>)}
              </select>
            </label>
            <PrimaButton variant="warning" size="sm" iconLeft={<Clock size={12} />} onClick={() => void jedakan()}
              disabled={sibuk || pilih.size === 0 || !alasanOk}
              data-tooltip={pilih.size === 0 ? 'Pilih minimal satu tugas.' : alasanOk ? undefined : `Alasan minimal ${MIN_ALASAN_JEDA} huruf.`}>
              Jeda tugas terpilih
            </PrimaButton>
          </div>
        </>
      )}
      <div style={{ fontSize: 11.5, lineHeight: 1.6, color: 'var(--ap-dim)', marginTop: 12 }}>
        Tugas yang dijeda tetap tercatat hidup, jadi tampil kuning, bukan merah. Tiga tugas tidak bisa dijeda. Penjaga tidak bisa karena pemantauan paling dibutuhkan saat aplikasi sedang diperbaiki. Pencabutan akses berjangka dan pembatalan promosi kedaluwarsa juga tidak bisa, karena menjedanya sama dengan memperpanjang akses yang seharusnya sudah berakhir.
      </div>
    </div>
  );
}
