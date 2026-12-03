// scripts/versi-git.mjs — commit yang sedang di-checkout, dibaca langsung dari folder .git (Pusat Kendali K2).
// Dipakai skrip postbuild (`tulis-versi.mjs`) DAN tab Status (`lib/admin/versi-aplikasi.ts`) — satu pembaca, supaya
// "commit yang dibangun" dan "commit di folder" dihitung dengan cara yang sama. Tanpa perintah `git`: server kantor
// tidak dijamin punya git di PATH proses aplikasi.
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

/**
 * @param {string} akar folder proyek
 * @returns {string | null} hash commit 40 huruf, atau null bila .git tidak terbaca
 */
export function bacaCommitGit(akar) {
  try {
    let gitDir = path.join(akar, '.git');
    if (!existsSync(gitDir)) return null;
    // Worktree / submodule: `.git` berupa berkas "gitdir: <jalur>".
    if (statSync(gitDir).isFile()) {
      const m = /^gitdir:\s*(.+)$/m.exec(readFileSync(gitDir, 'utf8'));
      if (!m) return null;
      gitDir = path.resolve(akar, m[1].trim());
    }
    const head = readFileSync(path.join(gitDir, 'HEAD'), 'utf8').trim();
    if (/^[0-9a-f]{40}$/.test(head)) return head;
    const ref = /^ref:\s*(.+)$/.exec(head)?.[1]?.trim();
    if (!ref) return null;
    // Ref milik worktree ada di gitDir; ref bersama (refs/heads) di commondir.
    const dirs = [gitDir];
    const common = path.join(gitDir, 'commondir');
    if (existsSync(common)) dirs.push(path.resolve(gitDir, readFileSync(common, 'utf8').trim()));
    for (const d of dirs) {
      const berkas = path.join(d, ref);
      if (existsSync(berkas)) {
        const h = readFileSync(berkas, 'utf8').trim();
        if (/^[0-9a-f]{40}$/.test(h)) return h;
      }
    }
    for (const d of dirs) {
      const packed = path.join(d, 'packed-refs');
      if (!existsSync(packed)) continue;
      for (const baris of readFileSync(packed, 'utf8').split('\n')) {
        const [h, nama] = baris.trim().split(' ');
        if (nama === ref && /^[0-9a-f]{40}$/.test(h)) return h;
      }
    }
    return null;
  } catch {
    return null;
  }
}
