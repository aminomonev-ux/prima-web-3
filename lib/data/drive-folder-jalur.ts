// lib/data/drive-folder-jalur.ts — folder bersusun di Drive yang diingat lewat KUNCI, bukan nama (`drive_folder_catatan`).
// Dipakai perapi arsip lampiran (`arsip-folder.ts`) DAN pengirim laporan modul (`laporan-drive.ts`) — satu aturan:
// nama berubah = diganti nama, induk berubah = dipindah, folder dihapus orang di Drive = dibuat ulang.
import { sql, queryMany } from '@/lib/data/db';
import type { Segmen } from '@/lib/shared/arsip-folder';
import { buatFolderDrive, ubahNamaDrive, pindahkanDrive, kodeGalatDrive } from '@/lib/services/drive';

type BarisFolder = { kunci: string; folder_id: string; nama: string; induk_id: string };

export interface PenghitungLangkah {
  /** Batas langkah/waktu putaran tercapai → `pastikan` memulangkan null. */
  habis(): boolean;
  /** Satu tulisan Drive: 'folder' = folder baru dibuat, 'ubah' = ganti nama / pindah. */
  langkah(jenis: 'folder' | 'ubah'): void;
}

/** Pemuat sekali per putaran; fungsi yang dipulangkan menyiapkan folder untuk sebuah jalur di bawah `akar`. */
export async function buatPenjaminJalur(h: PenghitungLangkah): Promise<(akar: string, jalur: Segmen[]) => Promise<string | null>> {
  const folder = new Map((await queryMany<BarisFolder>(sql`SELECT kunci, folder_id, nama, induk_id FROM drive_folder_catatan`)).map(f => [f.kunci, f]));
  const sudah = new Set<string>();
  return async (akar, jalur) => {
    let induk = akar;
    for (const s of jalur) {
      let f = folder.get(s.kunci);
      if (f && sudah.has(s.kunci)) { induk = f.folder_id; continue; }
      if (f && (f.nama !== s.nama || f.induk_id !== induk)) {
        // Folder dihapus orang di Drive → catatannya dilepas lalu dibuat ulang (bukan semua berkasnya jadi galat).
        try {
          if (h.habis()) return null;
          if (f.nama !== s.nama) { await ubahNamaDrive(f.folder_id, s.nama); h.langkah('ubah'); await sql`UPDATE drive_folder_catatan SET nama = ${s.nama} WHERE kunci = ${s.kunci}`; f.nama = s.nama; }
          // Induk berubah (mis. rekanan surat diganti): folder pindah; folder lama yang kosong dibiarkan.
          if (f.induk_id !== induk) {
            if (h.habis()) return null;
            await pindahkanDrive(f.folder_id, induk); h.langkah('ubah');
            await sql`UPDATE drive_folder_catatan SET induk_id = ${induk} WHERE kunci = ${s.kunci}`;
            f.induk_id = induk;
          }
        } catch (e) {
          if (kodeGalatDrive(e) !== 404) throw e;
          await sql`DELETE FROM drive_folder_catatan WHERE kunci = ${s.kunci}`;
          folder.delete(s.kunci); f = undefined;
        }
      }
      if (!f) {
        if (h.habis()) return null;
        const id = await buatFolderDrive(induk, s.nama); h.langkah('folder');
        await sql`INSERT INTO drive_folder_catatan (kunci, folder_id, nama, induk_id) VALUES (${s.kunci}, ${id}, ${s.nama}, ${induk})`;
        folder.set(s.kunci, { kunci: s.kunci, folder_id: id, nama: s.nama, induk_id: induk });
      }
      sudah.add(s.kunci);
      induk = folder.get(s.kunci)!.folder_id;
    }
    return induk;
  };
}
