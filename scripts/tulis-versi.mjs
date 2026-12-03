// scripts/tulis-versi.mjs — skrip `postbuild`: menulis .next/prima-versi.json {commit, waktu_build} (Pusat Kendali K2).
// SENGAJA postbuild, bukan prebuild: `next build` membersihkan isi .next. Bukan di public/: nomor commit tidak untuk umum.
// Gagal menulis tidak menggagalkan build — tab Status lalu menyebut "versi build tidak tercatat".
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { bacaCommitGit } from './versi-git.mjs';

const akar = process.cwd();
const wib = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 19).replace('T', ' ');
try {
  mkdirSync(path.join(akar, '.next'), { recursive: true });
  const isi = { commit: bacaCommitGit(akar), waktu_build: wib };
  writeFileSync(path.join(akar, '.next', 'prima-versi.json'), JSON.stringify(isi, null, 2));
  console.log(`[tulis-versi] ${isi.commit?.slice(0, 7) ?? 'commit tak terbaca'} · ${wib} WIB`);
} catch (e) {
  console.warn('[tulis-versi] gagal menulis .next/prima-versi.json:', e instanceof Error ? e.message : e);
}
