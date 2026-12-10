// Unduh cadangan Buku Aset (CONCEPT-bba-buku-aset.md §24.2) — dipakai modal Impor KIB dan halaman Pengaturan.
// Server mencatat buktinya saat berkas disusun; yang dipulangkan di sini hanya "berkasnya sudah di tangan".

type Hasil = { ok: true; nama: string } | { ok: false; message: string };

export async function unduhCadangan(): Promise<Hasil> {
  let res: Response;
  try { res = await fetch('/api/buku-besar-aset/aset/cadangan'); }
  catch { return { ok: false, message: 'Tidak bisa menghubungi server. Periksa jaringan, lalu coba lagi.' }; }
  if (!res.ok) {
    let message = `Server menjawab ${res.status}`;
    try { message = ((await res.json()) as { message?: string }).message || message; } catch { /* bukan JSON */ }
    return { ok: false, message };
  }
  const nama = /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') ?? '')?.[1] ?? 'Cadangan-Buku-Aset.xlsx';
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement('a');
  a.href = url; a.download = nama;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return { ok: true, nama };
}

/** Cadangan terakhir orang ini masih cocok dengan isi buku? Gagal bertanya = dianggap belum. */
export async function cekCadangan(): Promise<boolean> {
  try {
    const res = await fetch('/api/buku-besar-aset/aset/cadangan?cek=1');
    if (!res.ok) return false;
    return !!((await res.json()) as { berlaku?: boolean }).berlaku;
  } catch { return false; }
}
