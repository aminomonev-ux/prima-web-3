'use client';
// Tombol "Buka folder Drive" BBA — komponen bersama `components/drive/BukaFolderDrive.tsx`, alamat route BBA.
import { BukaFolderDrive as Dasar } from '@/components/drive/BukaFolderDrive';

export function BukaFolderDrive({ jenis, id, warnaSub }: { jenis: 'surat' | 'rencana' | 'aset'; id: number; warnaSub: string }) {
  return <Dasar api={`/api/buku-besar-aset/folder-drive?jenis=${jenis}&id=${id}`} warnaSub={warnaSub} />;
}
