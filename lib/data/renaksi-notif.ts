// lib/data/renaksi-notif.ts — kirim notifikasi dampak perubahan Rencana Aksi (butir 24).
// Best-effort: tidak pernah melempar ke pemanggil (notifikasi tidak boleh menggagalkan simpanan).

import { sql } from './db';
import { addNotif } from '@/lib/services/notifications';
import { pemakaiNamaRenaksi, pemakaiIdRenaksi } from '@/lib/data/renaksi-pemakai';
import {
  ringkasDampakRenaksi, kunciDedupNotif, penerimaNotifRenaksi,
  type ModulTerdampak, type RingkasanNotif,
} from '@/lib/renaksi/notif-dampak';
import type { GantiNama } from '@/lib/renaksi/ganti-nama';
import { tanggalHariIniWIB } from '@/lib/shared/waktu-wib';

const MODUL = new Set<ModulTerdampak>(['E-Anggaran', 'PK', 'IKI', 'LKJIP']);
const keModul = (m: string): ModulTerdampak | null => (MODUL.has(m as ModulTerdampak) ? (m as ModulTerdampak) : null);

async function kirimRingkasan(
  ringkas: RingkasanNotif,
  pembuat: string,
): Promise<number> {
  const kunci = kunciDedupNotif(ringkas.tahun, tanggalHariIniWIB());
  const users = await sql`
    SELECT username, role FROM users WHERE status = 'AKTIF' AND deleted_at IS NULL
  ` as { username: string; role: string }[];
  const calon = penerimaNotifRenaksi(users, pembuat);
  if (!calon.length) return 0;
  const sudah = await sql`
    SELECT DISTINCT recipient FROM notifications
    WHERE type = 'RENAKSI_BERUBAH' AND no_usulan = ${kunci}
  ` as { recipient: string }[];
  const sudahSet = new Set(sudah.map(r => r.recipient));
  let terkirim = 0;
  for (const p of calon) {
    if (sudahSet.has(p.recipient)) continue;
    await addNotif(p.recipient, p.role, ringkas.tipe, ringkas.pesan, kunci);
    terkirim++;
  }
  return terkirim;
}

/** Ganti nama / pindah induk Renaksi. Diam bila tidak ada modul terdampak. */
export async function notifGantiNamaRenaksi(
  tahun: number, gantiNama: readonly GantiNama[], pembuat: string,
): Promise<void> {
  if (!gantiNama.length) return;
  try {
    const modul: ModulTerdampak[] = [];
    for (const g of gantiNama) {
      for (const p of await pemakaiNamaRenaksi(tahun, g)) {
        if (p.jumlah <= 0) continue;
        const m = keModul(p.modul);
        if (m) modul.push(m);
      }
    }
    const pertama = gantiNama[0];
    const ringkas = ringkasDampakRenaksi({
      tahun, jenis: 'ganti-nama', namaLama: pertama.dari, namaBaru: pertama.ke, dipakai: modul,
    });
    if (ringkas) await kirimRingkasan(ringkas, pembuat);
  } catch (e) {
    console.error('[notif ganti nama Renaksi]', e);
  }
}

/** Hapus / impor mode ganti yang menghapus baris Renaksi. Diam bila tidak ada yang memakai. */
export async function notifHapusRenaksi(
  tahun: number, idsTerhapus: readonly number[], pembuat: string,
): Promise<void> {
  if (!idsTerhapus.length) return;
  try {
    const p = await pemakaiIdRenaksi(tahun, idsTerhapus);
    const modul: ModulTerdampak[] = [];
    if (p.kartuIki > 0) modul.push('IKI');
    if (p.penandaEAnggaran > 0) modul.push('E-Anggaran');
    const ringkas = ringkasDampakRenaksi({ tahun, jenis: 'hapus', dipakai: modul });
    if (ringkas) await kirimRingkasan(ringkas, pembuat);
  } catch (e) {
    console.error('[notif hapus Renaksi]', e);
  }
}
