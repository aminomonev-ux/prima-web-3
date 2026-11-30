'use client';
// "Buka folder Drive" — folder arsip lampiran satu catatan (CONCEPT-bba-penawaran-master §5.1). Hanya tampil bagi akun yang punya
// akses Google ke folder PRIMA (server yang menilai lewat `api`); folder yang belum dirapikan cron = kalimat kecil, bukan tautan mati.
import { useEffect, useState } from 'react';
import { FolderOpen } from 'lucide-react';
import { fetchJson } from '@/lib/shared/api';

export function BukaFolderDrive({ api, warnaSub }: { api: string; warnaSub: string }) {
  const [x, setX] = useState<{ url: string | null; alasan: string | null } | null>(null);
  useEffect(() => {
    let hidup = true;
    void fetchJson<unknown>(api).then(d => { if (hidup && d.ok) setX(d as unknown as { url: string | null; alasan: string | null }); });
    return () => { hidup = false; };
  }, [api]);
  if (!x || x.alasan === 'akses') return null;
  if (!x.url) return <span style={{ fontSize: 11.5, color: warnaSub }}>Folder Drive catatan ini menyusul (dirapikan tiap 10 menit).</span>;
  return (
    <a href={x.url} target="_blank" rel="noopener noreferrer" style={{ fontSize: 12, color: '#7C5CFC', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
      <FolderOpen size={13} />Buka folder Drive
    </a>
  );
}
