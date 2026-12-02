// ═══ PRIMA — LKJIP — Word generator (formatting + TOC) ════════════
// Bangun .docx LENGKAP dari nol via PizZip. Fitur:
//  - Gaya dokumen dari style_config (font/ukuran/spasi/justify) → styles.xml
//  - Narasi rich-text (Tiptap HTML) → run OOXML (bold/italic/underline/strike/list)
//  - Daftar Isi/Tabel/Gambar OTOMATIS via field native Word (TOC) + caption SEQ
//  - settings.xml updateFields=true → Word refresh field saat dibuka
// escapeXml WAJIB di semua teks user. PERF-C3/L18: pizzip dynamic-import.
import { getDokumenDetail } from './data';
import { flattenTree, nomorObjek, sebutObjek, type SectionNode, type BlockNode, type JenisObjek, type NomorObjek } from './numbering';
import { DEFAULT_STYLE, type StyleConfig } from './schemas';
import {
  normalizeRows, buildTableMeta, lebarKolomWord, teksSelWord, bacaAtur, teksSumber, gayaSel, selBergaya, nomorUlang, tinggiBarisWord,
  LEBAR_TULIS_DXA,
} from './tabel';
// Geometri halaman SATU sumber dengan penggaris editor (`docs/konsep/lkjip/CONCEPT-lkjip-penggaris-narasi.md` §3).
import { geometri, type Geometri, indentTwips as twipsDariCm, bacaInden, bacaSpasi, spasiBawaan, xmlInden, xmlSpasi, indenBerlaku, type IndenTersimpan, type SpasiTersimpan } from './halaman';
import { POLA_LANJUT, POLA_MULAI, TINGKAT_DAFTAR, adalahBullet, gantungDxa, gayaDariTagDaftar, susunanPenuh, tagGaya, tulisSusunan, xmlTingkatWord, type KodeGaya } from './gaya-daftar';
import { POLA_STABILO, STABILO, stabiloSah, szDariGaya } from './format-teks';
import { hurufDariGaya } from './style-constants';
import { EMU_PER_PX, JARAK_SEL_DXA, bacaUkuran, batasGambar, lebarMaksEmu, ukuranTampilEmu, xmlPotongan, type UkuranGambar } from './ukuran-gambar';

/** A4 + margin lama — untuk pemanggil yang tidak membawa dokumen (uji lama, IKI). Sama persis dengan konstanta lama. */
const GEO_BAWAAN = geometri();
import { JC_RATA, TEBAL_BINGKAI_EMU, bacaAturGambar, berkasBlok, daftarGambar, type AturGambar, type GambarSebaris } from './atur-gambar';
import { getDriveClient } from '@/lib/services/drive';

function escapeXml(s: unknown): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

function decodeEntities(s: string): string {
  return String(s ?? '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'");
}

// ── helper run/paragraph (non-heading) ──
function rPr(font: string, sz: number, o: { bold?: boolean; italic?: boolean } = {}): string {
  return `<w:rPr><w:rFonts w:ascii="${font}" w:hAnsi="${font}"/>${o.bold ? '<w:b/>' : ''}${o.italic ? '<w:i/>' : ''}<w:sz w:val="${sz}"/></w:rPr>`;
}
function para(text: string, font: string, sz: number, o: { bold?: boolean; italic?: boolean; align?: string } = {}): string {
  const pPr = o.align ? `<w:pPr><w:jc w:val="${o.align}"/></w:pPr>` : '';
  return `<w:p>${pPr}<w:r>${rPr(font, sz, o)}<w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r></w:p>`;
}
function pageBreak(): string { return `<w:p><w:r><w:br w:type="page"/></w:r></w:p>`; }

// ── Word field (TOC / SEQ) ──
function field(instr: string, cached = ''): string {
  return `<w:r><w:fldChar w:fldCharType="begin"/></w:r>` +
    `<w:r><w:instrText xml:space="preserve">${instr}</w:instrText></w:r>` +
    `<w:r><w:fldChar w:fldCharType="separate"/></w:r>` +
    `<w:r><w:t xml:space="preserve">${escapeXml(cached)}</w:t></w:r>` +
    `<w:r><w:fldChar w:fldCharType="end"/></w:r>`;
}

// Konversi warna (hex/rgb tervalidasi sanitizer) → RRGGBB utk OOXML w:color.
function colorToHex6(c: string): string | null {
  const v = c.trim();
  let m = /^#([0-9a-fA-F]{6})$/.exec(v); if (m) return m[1].toUpperCase();
  m = /^#([0-9a-fA-F]{3})$/.exec(v); if (m) return m[1].split('').map(x => x + x).join('').toUpperCase();
  m = /^rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)$/i.exec(v);
  if (m) return [m[1], m[2], m[3]].map(n => Math.min(255, parseInt(n, 10)).toString(16).padStart(2, '0')).join('').toUpperCase();
  return null;
}

// Allocator numId: tiap daftar akar dapat numId UNIK, per GAYA (`gaya-daftar.ts`).
// continueLast=true → PAKAI ULANG numId terakhir bergaya sama → Word lanjut nomor
// lintas-blok (a,b,c yang terpotong tabel/gambar; continueList blok narasi / data-lanjut daftar).
// Daftar bernomor SELALU diberi startOverride (1, atau <ol start="n">): Word menyambung semua num yang
// berbagi abstractNum kecuali ada startOverride — tanpa itu numId unik tidak memulai ulang apa pun dan
// seluruh daftar se-dokumen jadi satu hitungan (dibuka di Word 2026-11-05: daftar ketiga tercetak "6.").
// Editor menampilkan nomor "Lanjut daftar" dengan aturan yang sama (`lanjut-daftar.ts`).
// Daftar bersarang satu pohon memakai numId induknya + ilvl naik, selama tingkat itu di abstraknya bergaya
// sama: Word sendiri yang memulai ulang sub-nomor tiap butir induk maju, dan `%1.%2.` membaca nomor induknya.
// Selain itu (beda gaya dari saudaranya, ber-start, atau daftar KEDUA di butir yang sama) dapat numId sendiri
// (`allocBersarang`) yang tidak pernah jadi "terakhir": yang disambung selalu daftar tingkat atas.
type InstansiNum = { numId: number; tingkat: (KodeGaya | null)[]; start?: number; ilvl?: number };
type NumAlloc = {
  next: number;
  instances: InstansiNum[];
  lastByGaya: Partial<Record<KodeGaya, number>>;
  alloc: (gaya: KodeGaya, continueLast?: boolean, start?: number) => number;
  allocBersarang: (gaya: KodeGaya, ilvl: number, start?: number) => number;
  /** Boleh memakai numId ini di tingkat `ilvl`? Tingkat yang belum terpakai ditetapkan gayanya sekarang. */
  ikutTingkat: (numId: number, ilvl: number, gaya: KodeGaya) => boolean;
};
function makeNumAlloc(): NumAlloc {
  const baru = (gaya: KodeGaya, ilvl: number, start: number): InstansiNum => {
    const tingkat: (KodeGaya | null)[] = [];
    tingkat[ilvl] = gaya;
    return adalahBullet(gaya) ? { numId: a.next++, tingkat } : { numId: a.next++, tingkat, start: Math.max(1, start), ...(ilvl ? { ilvl } : {}) };
  };
  const a: NumAlloc = {
    next: 1, instances: [], lastByGaya: {},
    alloc: (gaya, continueLast = false, start = 1) => {
      const lalu = a.lastByGaya[gaya];
      if (continueLast && lalu) return lalu;
      const inst = baru(gaya, 0, start);
      a.instances.push(inst);
      a.lastByGaya[gaya] = inst.numId;
      return inst.numId;
    },
    allocBersarang: (gaya, ilvl, start = 1) => {
      const inst = baru(gaya, ilvl, start);
      a.instances.push(inst);
      return inst.numId;
    },
    ikutTingkat: (numId, ilvl, gaya) => {
      const inst = a.instances.find(i => i.numId === numId);
      if (!inst) return false;
      inst.tingkat[ilvl] ??= gaya;
      return inst.tingkat[ilvl] === gaya;
    },
  };
  return a;
}
// Abstrak 0–2 selalu ada, jadi berkas tanpa gaya baru tetap berbentuk sama. Susunan yang sama dipakai bersama:
// semua daftar bernomor ber-startOverride, jadi berbagi abstrak tidak menyambung hitungannya.
function buildNumbering(instances: InstansiNum[]): string {
  const dasar = [susunanPenuh(['•']), susunanPenuh(['1.']), susunanPenuh(['a.'])];
  const indeks = new Map(dasar.map((s, i) => [tulisSusunan(s), i]));
  const absDari = (t: (KodeGaya | null)[]) => {
    const penuh = susunanPenuh(t);
    const kunci = tulisSusunan(penuh);
    let i = indeks.get(kunci);
    if (i === undefined) { i = dasar.length; dasar.push(penuh); indeks.set(kunci, i); }
    return i;
  };
  const nums = instances.map(i => `<w:num w:numId="${i.numId}"><w:abstractNumId w:val="${absDari(i.tingkat)}"/>` +
    `${i.start ? `<w:lvlOverride w:ilvl="${i.ilvl ?? 0}"><w:startOverride w:val="${i.start}"/></w:lvlOverride>` : ''}</w:num>`).join('');
  const abstract = dasar.map((s, i) => `<w:abstractNum w:abstractNumId="${i}">${s.map((g, l) => xmlTingkatWord(g, l)).join('')}</w:abstractNum>`).join('');
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">${abstract}${nums}</w:numbering>`;
}

// ── Narasi HTML (Tiptap) → paragraf OOXML ──
// indentTwips: indent baris pertama BAWAAN paragraf isi (setelan dokumen). Paragraf/judul/butir yang punya
// `data-ind-*` memakai angkanya sendiri lewat `xmlInden` (`halaman.ts`), sama dengan yang digambar penggaris.
// Daftar ikut tingkatnya di numbering kecuali butirnya punya isian sendiri.
// continueList: blok ini melanjutkan penomoran list dari blok sebelumnya (abs sama)
// → list PERTAMA yang dibuka pakai-ulang numId terakhir (a,b,c lanjut, bukan restart).
/**
 * `rujuk`: blok → "Tabel 3.1" saat ini (§12.5). Span `data-rujuk` jadi field REF ke bookmark judul objek itu,
 * dengan teks awal nomor SEKARANG (bukan teks yang tersimpan, yang basi begitu tabel lain disisip di depannya).
 * Rujukan ke blok yang sudah dihapus jadi "Tabel ?". Tanpa `rujuk` (Kata Pengantar) teks tersimpan dipakai apa adanya.
 */
export function narasiToXml(html: string, font: string, sz: number, indentTwips = 0, alloc?: NumAlloc, continueList = false, rujuk?: Map<number, string>): string {
  if (!html || !html.trim()) return '';
  // CT_PPr: numPr → spacing → ind → jc. Urutan lain membuat Word menolak berkasnya.
  const jcXml = (a: string | null) => (a ? `<w:jc w:val="${a}"/>` : '');
  const alignDari = (tok: string) => {
    const am = /text-align\s*:\s*(left|center|right|justify)/i.exec(tok);
    return am ? (am[1].toLowerCase() === 'justify' ? 'both' : am[1].toLowerCase()) : null;
  };
  const tokens = html.split(/(<[^>]+>)/).filter(t => t !== '');
  const paras: string[] = [];
  let runs: string[] = [];
  let firstListOpen = true; // continueList hanya untuk list pertama di blok
  // Tumpukan daftar & butir yang sedang terbuka: sesudah daftar bersarang ditutup, butir berikutnya
  // kembali ke nomor daftar induknya.
  const daftar: { gaya: KodeGaya; numId: number; ilvl: number }[] = [];
  const butir: { inden: IndenTersimpan; spasi: SpasiTersimpan; align: string | null; bernomor: boolean; punyaAnak?: boolean; indenP: IndenTersimpan | null; spasiP: SpasiTersimpan | null }[] = [];
  const dalamButir = () => daftar.length > 0 && butir.length === daftar.length;
  let pAlign: string | null = null;
  let pInden: IndenTersimpan | null = null;
  let pSpasi: SpasiTersimpan | null = null;
  let headingLevel = 0;
  let runColor: string | null = null;
  let runSize: number | null = null;
  let runStabilo: string | null = null;
  let runFont: string | null = null;
  // Span bisa bersarang (warna yang membungkus angka tertaut): penutup memulihkan gaya induknya.
  const spanInduk: { color: string | null; size: number | null; font: string | null; rujukan: boolean }[] = [];
  // Rujukan silang yang sedang dibuka: teks di dalam span-nya dikumpulkan lalu diganti field REF saat span ditutup.
  let rujukan: { id: number; teks: string } | null = null;
  const marks = { b: false, i: false, u: false, s: false, sup: false, sub: false };

  const curRpr = () => {
    const f = runFont ?? font;
    const r = [`<w:rFonts w:ascii="${f}" w:hAnsi="${f}"/>`];
    if (marks.b || headingLevel) r.push('<w:b/>');
    if (marks.i) r.push('<w:i/>');
    if (marks.s) r.push('<w:strike/>');
    if (runColor) r.push(`<w:color w:val="${runColor}"/>`);
    const hsz = headingLevel === 1 ? sz + 10 : headingLevel === 2 ? sz + 6 : headingLevel === 3 ? sz + 2 : sz;
    r.push(`<w:sz w:val="${runSize ?? hsz}"/>`);
    if (runStabilo) r.push(`<w:highlight w:val="${runStabilo}"/>`);
    if (marks.u) r.push('<w:u w:val="single"/>');
    if (marks.sup) r.push('<w:vertAlign w:val="superscript"/>');
    else if (marks.sub) r.push('<w:vertAlign w:val="subscript"/>');
    return `<w:rPr>${r.join('')}</w:rPr>`;
  };
  const pushText = (txt: string) => {
    const t = decodeEntities(txt);
    if (!t) return;
    if (rujukan && rujuk) { rujukan.teks += t; return; }
    // Karakter tab di dalam <w:t> dibaca Word sebagai spasi.
    t.split('\t').forEach((potongan, i) => {
      if (i) runs.push(`<w:r>${curRpr()}<w:tab/></w:r>`);
      if (potongan) runs.push(`<w:r>${curRpr()}<w:t xml:space="preserve">${escapeXml(potongan)}</w:t></w:r>`);
    });
  };
  const tutupRujukan = () => {
    if (!rujukan || !rujuk) return;
    const label = rujuk.get(rujukan.id);
    const t = (s: string) => `<w:r>${curRpr()}<w:t xml:space="preserve">${escapeXml(s)}</w:t></w:r>`;
    if (!label) runs.push(t(`${rujukan.teks.trim().split(/\s+/)[0] || 'Tabel'} ?`));
    else {
      runs.push(`<w:r>${curRpr()}<w:fldChar w:fldCharType="begin"/></w:r>`,
        `<w:r>${curRpr()}<w:instrText xml:space="preserve"> REF ${namaPenanda(rujukan.id)} \\h </w:instrText></w:r>`,
        `<w:r>${curRpr()}<w:fldChar w:fldCharType="separate"/></w:r>`, t(label),
        `<w:r>${curRpr()}<w:fldChar w:fldCharType="end"/></w:r>`);
    }
  };
  const flush = (pPrInner = '') => {
    if (runs.length === 0) return;
    paras.push(`<w:p>${pPrInner ? `<w:pPr>${pPrInner}</w:pPr>` : ''}${runs.join('')}</w:p>`);
    runs = [];
  };
  // Paragraf pertama butir yang bertulisan yang memakai nomor; paragraf berikutnya di butir yang sama
  // (sesudah daftar bersarang, atau <p> kedua) tanpa nomor, rata dengan teks butirnya kecuali punya indent sendiri.
  const tulisButir = () => {
    const b = butir[butir.length - 1];
    const d = daftar[daftar.length - 1];
    if (!b || !d || runs.length === 0) return;
    if (b.bernomor) {
      const kiriButir = indenBerlaku(b.inden, 'butir', 0, daftar.length, gantungDxa(d.gaya, daftar.length)).kiri;
      flush(`${xmlSpasi(b.spasiP)}${xmlInden(b.indenP, 'lanjutan', kiriButir)}${jcXml(b.align)}`);
      return;
    }
    flush(`<w:numPr><w:ilvl w:val="${d.ilvl}"/><w:numId w:val="${d.numId}"/></w:numPr>${xmlSpasi({ ...b.spasi, ...b.spasiP })}${xmlInden(b.inden, 'butir', 0, daftar.length, gantungDxa(d.gaya, daftar.length))}${jcXml(b.align)}`);
    b.bernomor = true;
  };
  const bukaDaftar = (tok: string) => {
    const gaya = gayaDariTagDaftar(tok);
    const butirInduk = dalamButir() ? butir[butir.length - 1] : null;
    if (butirInduk) tulisButir(); // butir induk ditulis DULU, kalau tidak ia kehilangan nomornya
    const induk = daftar[daftar.length - 1];
    const mulai = Number(POLA_MULAI.exec(tok)?.[1] ?? 1);
    const cadangan = gaya === 'a.' ? 3 : tagGaya(gaya) === 'ol' ? 2 : 1;
    if (!induk) {
      const cont = (continueList && firstListOpen) || POLA_LANJUT.test(tok);
      firstListOpen = false;
      daftar.push({ gaya, numId: alloc ? alloc.alloc(gaya, cont, mulai) : cadangan, ilvl: 0 });
      return;
    }
    const ilvl = Math.min(daftar.length, TINGKAT_DAFTAR - 1);
    // Daftar kedua di butir yang sama: tanpa numId sendiri Word melanjutkan hitungan daftar pertama, editor mulai dari 1.
    const anakKedua = !!butirInduk?.punyaAnak;
    if (butirInduk) butirInduk.punyaAnak = true;
    if (!alloc) { daftar.push({ gaya, numId: cadangan, ilvl }); return; }
    const ikut = mulai <= 1 && !anakKedua && alloc.ikutTingkat(induk.numId, ilvl, gaya);
    daftar.push({ gaya, numId: ikut ? induk.numId : alloc.allocBersarang(gaya, ilvl, mulai), ilvl });
  };
  const tutupDaftar = () => {
    if (dalamButir()) { tulisButir(); butir.pop(); }
    daftar.pop();
  };

  for (const tok of tokens) {
    if (tok.startsWith('<')) {
      const m = /^<\/?([a-zA-Z0-9]+)/.exec(tok);
      const tag = m ? m[1].toLowerCase() : '';
      const closing = tok.startsWith('</');
      switch (tag) {
        case 'p':
          if (dalamButir()) {
            tulisButir();
            if (!closing) {
              const b = butir[butir.length - 1];
              b.align = alignDari(tok);
              b.indenP = bacaInden(tok);
              b.spasiP = bacaSpasi(tok);
            }
            break;
          }
          if (closing) { flush(`${xmlSpasi(pSpasi)}${xmlInden(pInden, 'paragraf', indentTwips)}${jcXml(pAlign)}`); pAlign = null; pInden = null; pSpasi = null; }
          else {
            flush();
            pAlign = alignDari(tok);
            pInden = bacaInden(tok);
            pSpasi = bacaSpasi(tok);
          }
          break;
        case 'h1': case 'h2': case 'h3':
          if (dalamButir()) break;
          if (closing) { flush(`${xmlSpasi(pSpasi)}${xmlInden(pInden, 'judul')}${jcXml(pAlign)}`); pAlign = null; pInden = null; pSpasi = null; headingLevel = 0; }
          else {
            flush();
            headingLevel = tag === 'h1' ? 1 : tag === 'h2' ? 2 : 3;
            pAlign = alignDari(tok);
            pInden = bacaInden(tok);
            pSpasi = bacaSpasi(tok);
          }
          break;
        case 'br':  runs.push(`<w:r>${curRpr()}<w:br/></w:r>`); break;
        case 'hr':
          if (dalamButir()) tulisButir();
          else flush();
          paras.push(pageBreak());
          break;
        case 'strong': case 'b': marks.b = !closing; break;
        case 'em':     case 'i': marks.i = !closing; break;
        case 'u': marks.u = !closing; break;
        case 's': case 'strike': case 'del': marks.s = !closing; break;
        case 'sup': marks.sup = !closing; break;
        case 'sub': marks.sub = !closing; break;
        case 'mark': {
          const k = closing ? null : POLA_STABILO.exec(tok)?.[1];
          runStabilo = stabiloSah(k) ? STABILO[k].word : null;
          break;
        }
        case 'span':
          if (closing) {
            const induk = spanInduk.pop();
            if (induk?.rujukan) { tutupRujukan(); rujukan = null; }
            runColor = induk?.color ?? null; runSize = induk?.size ?? null; runFont = induk?.font ?? null;
          } else {
            const rj = /(?<![-a-zA-Z])data-rujuk\s*=\s*["']?(\d{1,12})/.exec(tok);
            spanInduk.push({ color: runColor, size: runSize, font: runFont, rujukan: !!rj && !rujukan });
            if (rj && !rujukan) rujukan = { id: Number(rj[1]), teks: '' };
            const cm = /(?<![-a-zA-Z])color\s*:\s*(#[0-9a-fA-F]{3,6}|rgb\([^)]*\))/i.exec(tok);
            if (cm) runColor = colorToHex6(cm[1]);
            const sm = szDariGaya(tok);
            if (sm) runSize = sm;
            const hf = hurufDariGaya(tok);
            if (hf) runFont = hf;
          }
          break;
        case 'ul': case 'ol':
          if (closing) tutupDaftar();
          else bukaDaftar(tok);
          break;
        case 'li':
          if (closing) {
            if (dalamButir()) { tulisButir(); butir.pop(); } else flush();
          } else {
            if (dalamButir()) { tulisButir(); butir.pop(); }
            flush();
            if (daftar.length > 0) butir.push({ inden: bacaInden(tok), spasi: bacaSpasi(tok), align: null, bernomor: false, indenP: null, spasiP: null });
          }
          break;
        default: break;
      }
    } else {
      pushText(tok);
    }
  }
  flush(xmlInden(null, 'paragraf', indentTwips));
  return paras.join('');
}

// ── Caption ber-SEQ (auto-nomor + masuk Daftar Tabel/Gambar) ──
// Judul tabel di ATAS tabel → `keepNext` (W1: tanpa ini judul bisa tertinggal sendirian di dasar
// halaman). Judul gambar/grafik di BAWAH, jadi yang diikat paragraf gambarnya (`drawingPara`).
// `nomor` = angka cache field SEQ dari `nomorObjek` — Word menyegarkannya sendiri, penampil lain tidak.
/** Nomor & penanda rujukan sebuah judul objek. `blokId` → bookmark tujuan rujukan silang di narasi (§12.5). */
export type NomorJudul = { nomor: number; awalan?: string; blokId?: number };
/** Bookmark "Tabel 3.1" — awalan `_Ref` = bookmark tersembunyi, cara Word menamai tujuan rujukan silang. */
export const namaPenanda = (blokId: number) => `_RefLkjip${blokId}`;
const ID_PENANDA = (blokId: number) => 900000 + blokId;
const judulNomor = (n: number | NomorJudul): NomorJudul => (typeof n === 'number' ? { nomor: n } : n);

function caption(label: 'Tabel' | 'Gambar' | 'Grafik', text: string, font: string, sz: number, keepNext = false, n: NomorJudul = { nomor: 1 }, jc: 'center' | 'left' | 'right' = 'center'): string {
  const capSz = Math.max(18, sz - 2);
  const awalan = n.awalan ?? '';
  const lead = `<w:r>${rPr(font, capSz, { bold: true })}<w:t xml:space="preserve">${label} ${escapeXml(awalan)}</w:t></w:r>`;
  // Per BAB: "Tabel 3." + SEQ yang mulai ulang di tiap Heading 1 (`\s 1`) — judul BAB memakai gaya Heading1.
  const seq = field(` SEQ ${label} \\* ARABIC${awalan ? ' \\s 1' : ''} `, String(n.nomor));
  const tail = text.trim() ? `<w:r>${rPr(font, capSz, { bold: true })}<w:t xml:space="preserve"> </w:t></w:r><w:r>${rPr(font, capSz)}<w:t xml:space="preserve">${escapeXml(text.trim())}</w:t></w:r>` : '';
  // Bookmark menutup label + nomor saja ("Tabel 3.1") — REF di narasi menampilkan persis itu.
  const buka = n.blokId ? `<w:bookmarkStart w:id="${ID_PENANDA(n.blokId)}" w:name="${namaPenanda(n.blokId)}"/>` : '';
  const tutup = n.blokId ? `<w:bookmarkEnd w:id="${ID_PENANDA(n.blokId)}"/>` : '';
  return `<w:p><w:pPr><w:pStyle w:val="Caption"/>${keepNext ? '<w:keepNext/>' : ''}<w:jc w:val="${jc}"/></w:pPr>${buka}${lead}${seq}${tutup}${tail}</w:p>`;
}

// Isi sel berspasi tunggal. Tanpa ini sel mewarisi spasi dokumen (bawaan 1,5) dan tabel memanjang
// separuh lagi dari semestinya — terlihat di Word 2026-10-19.
const SPASI_SEL = '<w:spacing w:after="0" w:line="240" w:lineRule="auto"/>';

/**
 * Isi satu sel tabel: tebal/miring/garis bawah/warna huruf (Tahap B) + baris baru di dalam sel
 * (Alt+Enter) → `<w:br/>`. Urutan anak rPr menurut skema: rFonts, b, i, u, color, sz.
 */
export function runSel(teks: string, font: string, sz: number, f: { b?: boolean; i?: boolean; u?: boolean; fc?: string }): string {
  const pr = `<w:rPr><w:rFonts w:ascii="${font}" w:hAnsi="${font}"/>${f.b ? '<w:b/>' : ''}${f.i ? '<w:i/>' : ''}${f.u ? '<w:u w:val="single"/>' : ''}${f.fc ? `<w:color w:val="${f.fc}"/>` : ''}<w:sz w:val="${sz}"/></w:rPr>`;
  return `<w:r>${pr}${teks.split('\n').map(t => `<w:t xml:space="preserve">${escapeXml(t)}</w:t>`).join('<w:br/>')}</w:r>`;
}

export function buildTabelXml(payload: unknown, font: string, sz: number, headerFill: string, nomor: number | NomorJudul = 1, geo: Geometri = GEO_BAWAAN): string {
  const p = (payload ?? {}) as { judul?: string; kolom?: string[]; align?: string[]; colWidths?: number[]; rows?: unknown };
  const kolom = Array.isArray(p.kolom) ? p.kolom : [];
  const colAlign = Array.isArray(p.align) ? p.align : [];
  if (kolom.length === 0) return '';
  const ncol = kolom.length;
  const atur = bacaAtur(p);
  const rowsMentah = normalizeRows(p.rows).map(r => { while (r.length < ncol) r.push({ v: '' }); return r.slice(0, ncol); });
  const hrCount = Math.max(0, Math.min(Number((p as { headerRows?: number }).headerRows) || 0, rowsMentah.length));
  const rows = nomorUlang(rowsMentah, hrCount, atur.kolomNomor, !!atur.gaya.jumlah);
  const nrow = rows.length;
  const meta = buildTableMeta(rows, ncol);
  // Lebar kolom: colWidths (px → dxa) bila lengkap, selain itu bagi rata; disusutkan ke lebar kertas (T3),
  // lebar kertas melintang bila tabel dicetak melintang, direntangkan bila posisinya "selebar kertas".
  const widths = lebarKolomWord(p.colWidths, ncol, atur.melintang ? geo.lebarTulisMelintang : geo.lebarTulis, atur.posisi === 'penuh');
  const sumber = teksSumber(atur.sumber);
  const spanW = (c: number, cs: number) => { let s = 0; for (let i = c; i < c + cs && i < ncol; i++) s += widths[i]; return s; };
  const border = `<w:tcBorders><w:top w:val="single" w:sz="4" w:color="000000"/><w:left w:val="single" w:sz="4" w:color="000000"/><w:bottom w:val="single" w:sz="4" w:color="000000"/><w:right w:val="single" w:sz="4" w:color="000000"/></w:tcBorders>`;
  const sideXml = (tag: string, w: number | undefined) =>
    w === undefined ? `<w:${tag} w:val="single" w:sz="4" w:color="000000"/>`
      : w <= 0 ? `<w:${tag} w:val="nil"/>`
        : `<w:${tag} w:val="single" w:sz="${w}" w:color="000000"/>`;
  const borderOf = (bd?: { t?: number; r?: number; b?: number; l?: number }) =>
    !bd ? border : `<w:tcBorders>${sideXml('top', bd.t)}${sideXml('left', bd.l)}${sideXml('bottom', bd.b)}${sideXml('right', bd.r)}</w:tcBorders>`;
  const cellSz = Math.max(18, sz - 2);
  const jcOf = (a: string | undefined) => a === 'right' ? 'right' : a === 'center' ? 'center' : a === 'justify' ? 'both' : 'left';
  const vaOf = (v: string | undefined) => v === 'middle' ? 'center' : v === 'bottom' ? 'bottom' : 'top';

  const tinggiTegak = tinggiBarisWord(rows, hrCount, cellSz / 2);
  const renderRow = (r: number, isHeader: boolean): string => {
    let cells = '';
    // Gaya tabel dihitung di sini, tidak tersimpan di sel; format sel sendiri tetap menang (keputusan #8).
    const tambahan = gayaSel(atur.gaya, nrow, hrCount, r);
    for (let c = 0; c < ncol; c++) {
      const m = meta[r][c];
      if (m.kind === 'skip') continue;
      const cell = selBergaya(rows[r][c] ?? { v: '' }, tambahan);
      // Urutan anak tcPr mengikuti skema OOXML: tcW, gridSpan, vMerge, tcBorders, shd, textDirection, vAlign.
      const tcPr = [`<w:tcW w:w="${spanW(c, m.cs)}" w:type="dxa"/>`];
      if (m.cs > 1) tcPr.push(`<w:gridSpan w:val="${m.cs}"/>`);
      if (m.kind === 'origin' && m.rs > 1) tcPr.push(`<w:vMerge w:val="restart"/>`);
      if (m.kind === 'vcont') tcPr.push(`<w:vMerge w:val="continue"/>`);
      tcPr.push(borderOf(cell.bd));
      const fill = cell.bg ? cell.bg : (isHeader ? headerFill : '');
      if (fill) tcPr.push(`<w:shd w:val="clear" w:color="auto" w:fill="${fill}"/>`);
      if (cell.rot) tcPr.push(`<w:textDirection w:val="btLr"/>`);
      if (cell.va) tcPr.push(`<w:vAlign w:val="${vaOf(cell.va)}"/>`);
      else if (isHeader) tcPr.push(`<w:vAlign w:val="center"/>`);
      const csz = cell.fs ? cell.fs * 2 : cellSz;
      const align = cell.al ?? (isHeader ? 'center' : colAlign[c]);
      // Kepala diikat ke baris sesudahnya: sejak baris badan `cantSplit` (W2), baris data yang tak
      // muat pindah utuh ke halaman berikut dan kepalanya dulu tertinggal sendirian di dasar halaman.
      // "Jaga tetap utuh" mengikat semua baris kecuali yang terakhir (cara Word); baris terakhir
      // diikat ke baris Sumber supaya keterangannya tidak lepas ke halaman berikut.
      const ikat = isHeader || (atur.utuh && r < nrow - 1) || (!!sumber && r === nrow - 1) ? '<w:keepNext/>' : '';
      // Urutan anak pPr menurut skema: keepNext, spacing, jc.
      const body = m.kind === 'vcont'
        ? `<w:p><w:pPr>${ikat}${SPASI_SEL}</w:pPr></w:p>`
        : `<w:p><w:pPr>${ikat}${SPASI_SEL}<w:jc w:val="${jcOf(align)}"/></w:pPr>${runSel(teksSelWord(rows, r, c), font, csz, { ...cell, b: isHeader || !!cell.b })}</w:p>`;
      cells += `<w:tc><w:tcPr>${tcPr.join('')}</w:tcPr>${body}</w:tc>`;
    }
    // W2: baris badan juga `cantSplit` — dulu baris berteks panjang bisa terbelah dua halaman.
    // Baris bertulisan tegak diberi tinggi minimum — Word tidak meninggikannya sendiri (teksnya terbungkus);
    // tinggi yang diatur pemakai ikut di sini sebagai "At least" (isi yang lebih panjang tetap tidak terpotong).
    const tinggi = tinggiTegak[r] ? `<w:trHeight w:val="${tinggiTegak[r]}" w:hRule="atLeast"/>` : '';
    const trPr = isHeader && atur.ulangKepala ? `<w:trPr><w:tblHeader/><w:cantSplit/>${tinggi}</w:trPr>` : `<w:trPr><w:cantSplit/>${tinggi}</w:trPr>`;
    return `<w:tr>${trPr}${cells}</w:tr>`;
  };
  // Header = kolom thead (1 baris, default) ATAU hrCount baris pertama rows (header bertingkat).
  const borderKepalaLama = atur.gaya.mendatar ? borderOf({ l: 0, r: 0 }) : border;
  const headerRow = hrCount > 0 ? '' : `<w:tr><w:trPr>${atur.ulangKepala ? '<w:tblHeader/>' : ''}<w:cantSplit/></w:trPr>` +
    kolom.map((k, ci) =>
      `<w:tc><w:tcPr><w:tcW w:w="${widths[ci]}" w:type="dxa"/>${borderKepalaLama}<w:shd w:val="clear" w:color="auto" w:fill="${headerFill}"/></w:tcPr>` +
      `<w:p><w:pPr><w:keepNext/>${SPASI_SEL}<w:jc w:val="center"/></w:pPr>` +
      `<w:r>${rPr(font, cellSz, { bold: true })}<w:t xml:space="preserve">${escapeXml(k)}</w:t></w:r></w:p></w:tc>`,
    ).join('') + `</w:tr>`;
  const dataRows = rows.map((_row, r) => renderRow(r, r < hrCount)).join('');

  const garis = (tag: string, ada: boolean) => (ada ? `<w:${tag} w:val="single" w:sz="4" w:color="000000"/>` : `<w:${tag} w:val="nil"/>`);
  const tegak = !atur.gaya.mendatar;
  const table = `<w:tbl>` +
    `<w:tblPr><w:tblW w:w="${widths.reduce((a, b) => a + b, 0)}" w:type="dxa"/><w:jc w:val="${atur.posisi === 'kiri' ? 'left' : 'center'}"/>` +
    `<w:tblBorders>${garis('top', true)}${garis('left', tegak)}${garis('bottom', true)}${garis('right', tegak)}${garis('insideH', true)}${garis('insideV', tegak)}</w:tblBorders>` +
    // Jarak isi sel = bawaan Word (0,19 cm). Tanpa ini teks sel menempel ke garis kiri — styles.xml
    // dokumen ini tak punya gaya "Normal Table" yang biasanya membawa jarak itu.
    `<w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="108" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar>` +
    `</w:tblPr><w:tblGrid>${widths.map(w => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>${headerRow}${dataRows}</w:tbl>`;
  const baris = sumber
    ? `<w:p><w:pPr><w:spacing w:before="60" w:after="0"/><w:jc w:val="left"/></w:pPr><w:r>${rPr(font, Math.max(16, sz - 4), { italic: true })}<w:t xml:space="preserve">${escapeXml(sumber)}</w:t></w:r></w:p>`
    : '';
  // Judul mengikuti letak tabel: tabel rata kiri dengan judul di tengah terlihat lepas dari tabelnya.
  return caption('Tabel', teksKeterangan('TABEL', p), font, sz, true, judulNomor(nomor), atur.posisi === 'kiri' ? 'left' : 'center') + table + baris + para('', font, sz);
}

export type ImageInfo = { id: number; relId: string; mediaName: string; ext: string; wEmu: number; hEmu: number };

function sniffImgExt(buf: Buffer): string | null {
  if (buf.length > 8 && buf[0] === 0x89 && buf[1] === 0x50) return 'png';
  if (buf.length > 3 && buf[0] === 0xFF && buf[1] === 0xD8) return 'jpg';
  if (buf.length > 6 && buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46) return 'gif';
  return null;
}
function jpegDims(buf: Buffer): { w: number; h: number } | null {
  let o = 2;
  while (o + 9 < buf.length) {
    if (buf[o] !== 0xFF) { o++; continue; }
    const marker = buf[o + 1];
    if (marker >= 0xC0 && marker <= 0xCF && marker !== 0xC4 && marker !== 0xC8 && marker !== 0xCC) {
      return { h: buf.readUInt16BE(o + 5), w: buf.readUInt16BE(o + 7) };
    }
    o += 2 + buf.readUInt16BE(o + 2);
  }
  return null;
}
function imgDimsEmu(buf: Buffer, ext: string): { wEmu: number; hEmu: number } {
  let w = 0, h = 0;
  try {
    if (ext === 'png') { w = buf.readUInt32BE(16); h = buf.readUInt32BE(20); }
    else if (ext === 'gif') { w = buf.readUInt16LE(6); h = buf.readUInt16LE(8); }
    else if (ext === 'jpg') { const d = jpegDims(buf); if (d) { w = d.w; h = d.h; } }
  } catch { /* fallback di bawah */ }
  if (!w || !h) { w = 480; h = 360; }
  return { wEmu: w * EMU_PER_PX, hEmu: h * EMU_PER_PX };
}
interface OpsiGambar { jc?: 'left' | 'center' | 'right'; bingkai?: boolean; lebarMaks?: number; tinggiMaks?: number }
function drawingPara(info: ImageInfo, ukuran: UkuranGambar, o: OpsiGambar = {}): string {
  const WP = 'http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing';
  const A = 'http://schemas.openxmlformats.org/drawingml/2006/main';
  const PIC = 'http://schemas.openxmlformats.org/drawingml/2006/picture';
  // Per blok, bukan per berkas: satu berkas bisa dipakai dua blok dengan ukuran berbeda.
  const { wEmu, hEmu } = ukuranTampilEmu(ukuran, info, o.lebarMaks, o.tinggiMaks);
  // Bingkai = garis bentuk gambar (§4.2): ikut gambarnya bila dipindah di Word. Urutan skema spPr: xfrm → geom → ln.
  const garis = o.bingkai ? `<a:ln w="${TEBAL_BINGKAI_EMU}"><a:solidFill><a:srgbClr val="000000"/></a:solidFill></a:ln>` : '';
  // keepNext: gambar tidak boleh terpisah dari judulnya yang ada di bawahnya (W1).
  return `<w:p><w:pPr><w:keepNext/><w:jc w:val="${o.jc ?? 'center'}"/><w:spacing w:after="0"/></w:pPr><w:r><w:drawing>` +
    `<wp:inline distT="0" distB="0" distL="0" distR="0" xmlns:wp="${WP}">` +
    `<wp:extent cx="${wEmu}" cy="${hEmu}"/><wp:docPr id="${info.id}" name="Gambar${info.id}"/>` +
    `<a:graphic xmlns:a="${A}"><a:graphicData uri="${PIC}">` +
    `<pic:pic xmlns:pic="${PIC}"><pic:nvPicPr><pic:cNvPr id="${info.id}" name="Gambar${info.id}"/><pic:cNvPicPr/></pic:nvPicPr>` +
    `<pic:blipFill><a:blip r:embed="${info.relId}"/>${xmlPotongan(ukuran.potong)}<a:stretch><a:fillRect/></a:stretch></pic:blipFill>` +
    `<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${wEmu}" cy="${hEmu}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom>${garis}</pic:spPr>` +
    `</pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;
}

/** Teks sesudah "Tabel n" / "Gambar n" / "Grafik n" — SATU rumusan untuk keterangan di isi dan isi awal daftarnya. */
function teksKeterangan(tipe: string, payload: unknown): string {
  const p = (payload ?? {}) as { judul?: string; caption?: string };
  return tipe === 'TABEL' ? p.judul ?? '' : [p.judul, p.caption].filter(x => x && x.trim()).join(' — ');
}

/** "(a) Rapat koordinasi" di bawah satu gambar; keepNext supaya tidak terpisah dari keterangan blok. */
function subGambar(teks: string, font: string, sz: number, jc: string): string {
  if (!teks.trim()) return '';
  return `<w:p><w:pPr><w:keepNext/><w:spacing w:before="40" w:after="0"/><w:jc w:val="${jc}"/></w:pPr><w:r>${rPr(font, Math.max(18, sz - 2), { italic: true })}<w:t xml:space="preserve">${escapeXml(teks.trim())}</w:t></w:r></w:p>`;
}

/**
 * Gambar berdampingan (§4.3): tabel tanpa garis, satu kolom per gambar, lebar bidang tulis dibagi rata. Ukuran tiap
 * gambar dibatasi lebar kolomnya lewat `lebarMaksEmu` — aturan yang sama dengan editor.
 */
function tabelGambarSebaris(gambar: GambarSebaris[], atur: AturGambar, font: string, sz: number, imgMap: Map<string, ImageInfo>, geo: Geometri): string {
  const n = gambar.length;
  const kolom = Math.floor(geo.lebarTulis / n);
  const lebarMaks = lebarMaksEmu(n, geo.lebarTulis);
  const { tinggiMaks } = batasGambar(geo);
  const tanpaGaris = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(s => `<w:${s} w:val="nil"/>`).join('');
  const sel = gambar.map(g => {
    const info = g.fileId ? imgMap.get(g.fileId) : undefined;
    const isi = info ? drawingPara(info, g.ukuran, { bingkai: atur.bingkai, lebarMaks, tinggiMaks }) : para('[ Gambar ]', font, sz, { italic: true, align: 'center' });
    return `<w:tc><w:tcPr><w:tcW w:w="${kolom}" w:type="dxa"/><w:vAlign w:val="bottom"/></w:tcPr>${isi}${subGambar(g.sub, font, sz, 'center')}</w:tc>`;
  }).join('');
  return `<w:tbl><w:tblPr><w:tblW w:w="${kolom * n}" w:type="dxa"/><w:jc w:val="${JC_RATA[atur.rata]}"/><w:tblBorders>${tanpaGaris}</w:tblBorders>` +
    `<w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="${JARAK_SEL_DXA}" w:type="dxa"/><w:right w:w="${JARAK_SEL_DXA}" w:type="dxa"/></w:tblCellMar></w:tblPr>` +
    `<w:tblGrid>${`<w:gridCol w:w="${kolom}"/>`.repeat(n)}</w:tblGrid><w:tr><w:trPr><w:cantSplit/></w:trPr>${sel}</w:tr></w:tbl>`;
}

export function buildGambarXml(payload: unknown, font: string, sz: number, imgMap: Map<string, ImageInfo>, nomor: number | NomorJudul = 1, geo: Geometri = GEO_BAWAAN): string {
  const batas = batasGambar(geo);
  const text = teksKeterangan('GAMBAR', payload);
  const atur = bacaAturGambar(payload);
  const jc = JC_RATA[atur.rata];
  const gambar = daftarGambar(payload);
  let body: string;
  if (gambar.length > 1) body = tabelGambarSebaris(gambar, atur, font, sz, imgMap, geo);
  else {
    const info = gambar[0].fileId ? imgMap.get(gambar[0].fileId) : undefined;
    body = (info ? drawingPara(info, gambar[0].ukuran, { jc, bingkai: atur.bingkai, ...batas }) : para('[ Gambar ]', font, sz, { italic: true, align: 'center' }))
      + subGambar(gambar[0].sub, font, sz, jc);
  }
  // Keterangan ikut perataan gambarnya (§4.1).
  return body + caption('Gambar', text, font, sz, false, judulNomor(nomor), jc) + para('', font, sz);
}

function buildGrafikXml(payload: unknown, font: string, sz: number, imgMap: Map<string, ImageInfo>, nomor: number | NomorJudul = 1, geo: Geometri = GEO_BAWAAN): string {
  const p = (payload ?? {}) as { judul?: string; imageFileId?: string; caption?: string };
  const text = teksKeterangan('GRAFIK', payload);
  const atur = bacaAturGambar(payload);
  const jc = JC_RATA[atur.rata];
  const info = p.imageFileId ? imgMap.get(p.imageFileId) : undefined;
  const body = info ? drawingPara(info, bacaUkuran(payload), { jc, bingkai: atur.bingkai, ...batasGambar(geo) }) : para('[ Grafik ]', font, sz, { italic: true, align: 'center' });
  return body + caption('Grafik', text, font, sz, false, judulNomor(nomor), jc) + para('', font, sz);
}

/** Teks judul bagian di isi DAN di isi awal Daftar Isi. */
function teksJudulBagian(node: SectionNode): string {
  return node.depth === 0 ? `${node.nomor} ${node.judul}`.toUpperCase() : `${node.nomor} ${node.judul}`;
}

function buildHeadingXml(node: SectionNode): string {
  const lvl = Math.min(Math.max(node.depth + 1, 1), 6);
  return `<w:p><w:pPr><w:pStyle w:val="Heading${lvl}"/></w:pPr><w:r><w:t xml:space="preserve">${escapeXml(teksJudulBagian(node))}</w:t></w:r></w:p>`;
}

function buildBlockXml(b: BlockNode, font: string, sz: number, imgMap: Map<string, ImageInfo>, headerFill: string, indentTwips = 0, alloc?: NumAlloc, nomor: number | NomorJudul = 1, rujuk?: Map<number, string>, geo: Geometri = GEO_BAWAAN): string {
  switch (b.tipe) {
    case 'NARASI': { const p = (b.payload as { html?: string; continueList?: boolean }) ?? {}; return narasiToXml(p.html ?? '', font, sz, indentTwips, alloc, p.continueList === true, rujuk); }
    case 'TABEL':  return buildTabelXml(b.payload, font, sz, headerFill, nomor, geo);
    case 'GAMBAR': return buildGambarXml(b.payload, font, sz, imgMap, nomor, geo);
    case 'GRAFIK': return buildGrafikXml(b.payload, font, sz, imgMap, nomor, geo);
    default:       return '';
  }
}

// ── Halaman daftar otomatis (TOC fields) ──
export type EntriDaftar = { teks: string; tingkat: number };
export const CATATAN_DAFTAR = 'Nomor halaman muncul saat dibuka di Microsoft Word (klik kanan daftar ini → Update Field).';
// Isi awal field = daftarnya sendiri TANPA nomor halaman (hanya Word yang bisa menghitungnya). Penampil
// yang tidak menyegarkan field — pratinjau Google Drive, ponsel, Word yang menolak "Update" — dulu cuma
// menampilkan "Klik kanan → Update Field" (diuji 2026-10-19). Word menimpa seluruhnya saat memperbarui.
function indexPage(title: string, instr: string, font: string, sz: number, entri: EntriDaftar[], kosong: string): string {
  const baris = entri.length ? entri : [{ teks: kosong, tingkat: 0 }];
  const pPr = (t: number) => `<w:pPr><w:spacing w:after="60" w:line="276" w:lineRule="auto"/><w:ind w:left="${t * 440}"/><w:jc w:val="left"/></w:pPr>`;
  const run = (teks: string, italic = false) => `<w:r>${rPr(font, sz, { italic })}<w:t xml:space="preserve">${escapeXml(teks)}</w:t></w:r>`;
  const buka = `<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve">${instr}</w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r>`;
  return para(title, font, 28, { bold: true, align: 'center' }) +
    baris.map((e, i) => `<w:p>${pPr(e.tingkat)}${i === 0 ? buka : ''}${run(e.teks)}</w:p>`).join('') +
    `<w:p>${pPr(0)}${run(CATATAN_DAFTAR, true)}<w:r><w:fldChar w:fldCharType="end"/></w:r></w:p>`;
}

/** Entri awal keempat daftar, dari pohon yang SAMA dengan isi (judul bagian & nomor `nomorObjek`). */
export function entriDaftar(tree: SectionNode[], nomor: Map<number, NomorObjek>): Record<'isi' | JenisObjek, EntriDaftar[]> {
  const out: Record<'isi' | JenisObjek, EntriDaftar[]> = { isi: [], Tabel: [], Gambar: [], Grafik: [] };
  for (const node of flattenTree(tree)) {
    out.isi.push({ teks: teksJudulBagian(node), tingkat: Math.min(node.depth, 5) });
    for (const b of node.blocks) {
      const n = nomor.get(b.id);
      if (!n) continue;
      const teks = teksKeterangan(b.tipe, b.payload).trim();
      out[n.jenis].push({ teks: `${sebutObjek(n)}${teks ? ` ${teks}` : ''}`, tingkat: 0 });
    }
  }
  return out;
}

// ── Page/section helpers (footer + nomor halaman) ──
// `PGSZ`/`PGSZ_MELINTANG`/`PGMAR` kini dari `./halaman` — keluarannya WAJIB identik.

// Halaman melintang memakai footer sendiri (rId5): tab kanan teks footer harus di tepi kanan bidang tulisnya.
// Header tanpa tab, jadi satu header.xml (rId6) dipakai tegak maupun melintang.
function sectProps(opts: { footer: boolean; header?: boolean; numFmt?: 'lowerRoman' | 'decimal'; start?: number; melintang?: boolean; geo?: Geometri }): string {
  const geo = opts.geo ?? GEO_BAWAAN;
  const href = opts.header ? `<w:headerReference r:id="rId6" w:type="default"/>` : '';
  const fref = opts.footer ? `<w:footerReference r:id="${opts.melintang ? 'rId5' : 'rId4'}" w:type="default"/>` : '';
  const pgnum = opts.numFmt ? `<w:pgNumType w:fmt="${opts.numFmt}"${opts.start ? ` w:start="${opts.start}"` : ''}/>` : '';
  return `${href}${fref}${opts.melintang ? geo.pgSzMelintang : geo.pgSz}${geo.pgMar}${pgnum}`;
}
/** Halaman daftar & isi punya header? (sampul tidak pernah) */
export const adaKepala = (cfg: StyleConfig) => (cfg.headerText ?? '').trim() !== '';
/** Halaman daftar & isi punya footer? Teks footer tampil walau nomor halaman mati (konsep pratinjau-dan-word D5). */
export const adaKaki = (cfg: StyleConfig) => cfg.pageNumber || (cfg.footerText ?? '').trim() !== '';
const sectBreak = (props: string) => `<w:p><w:pPr><w:sectPr>${props}</w:sectPr></w:pPr></w:p>`;
// Pemisah section di dalam isi dibuat setipis mungkin: paragrafnya ikut memakan tempat, dan di
// dasar halaman yang penuh tabel ia sendirian bisa melahirkan halaman kosong.
const sectBreakRapat = (props: string) =>
  `<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/><w:rPr><w:sz w:val="2"/></w:rPr><w:sectPr>${props}</w:sectPr></w:pPr></w:p>`;

type Potongan = { melintang: boolean; xml: string };
/** Potongan isi yang berurutan dengan orientasi sama digabung jadi satu section. */
export function kelompokSection(potongan: Potongan[]): Potongan[] {
  const seg: Potongan[] = [];
  for (const p of potongan) {
    const akhir = seg[seg.length - 1];
    if (akhir && akhir.melintang === p.melintang) akhir.xml += p.xml;
    else seg.push({ melintang: p.melintang, xml: p.xml });
  }
  return seg.length ? seg : [{ melintang: false, xml: '' }];
}

const garisTipis = (sisi: 'top' | 'bottom') => `<w:pBdr><w:${sisi} w:val="single" w:sz="6" w:space="4" w:color="000000"/></w:pBdr>`;

// Bawaan (nomorPosisi 'otomatis', tanpa garis) WAJIB menghasilkan XML yang sama persis dgn sebelum §2:
// teks kiri + nomor rata kanan lewat tab, tanpa teks nomor di tengah. pPr: pBdr → tabs → jc (urutan skema).
export function buildFooterXml(cfg: StyleConfig, lebarTulis = LEBAR_TULIS_DXA): string {
  const font = cfg.fontFamily;
  const sz = Math.max(18, Math.round(cfg.fontSizePt * 2) - 4);
  const pageField = field(' PAGE \\* MERGEFORMAT ', '1');
  const text = (cfg.footerText ?? '').trim();
  const nomor = cfg.pageNumber;
  const posisi = cfg.nomorPosisi ?? 'otomatis';
  const garis = cfg.footerGaris ? garisTipis('top') : '';
  const runTeks = `<w:r>${rPr(font, sz)}<w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r>`;
  let p: string;
  if (text && nomor) {
    const tab = posisi === 'tengah' ? `<w:tab w:val="center" w:pos="${Math.round(lebarTulis / 2)}"/>` : `<w:tab w:val="right" w:pos="${lebarTulis}"/>`;
    p = `<w:p><w:pPr>${garis}<w:tabs>${tab}</w:tabs></w:pPr>${runTeks}<w:r><w:tab/></w:r>${pageField}</w:p>`;
  } else if (text) {
    p = `<w:p><w:pPr>${garis}<w:jc w:val="left"/></w:pPr>${runTeks}</w:p>`;
  } else if (nomor) {
    p = `<w:p><w:pPr>${garis}<w:jc w:val="${posisi === 'kanan' ? 'right' : 'center'}"/></w:pPr>${pageField}</w:p>`;
  } else {
    p = `<w:p/>`;
  }
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">${p}</w:ftr>`;
}

const JC_HEADER = { kiri: 'left', tengah: 'center', kanan: 'right' } as const;
export function buildHeaderXml(cfg: StyleConfig): string {
  const font = cfg.fontFamily;
  const sz = Math.max(18, Math.round(cfg.fontSizePt * 2) - 4);
  const garis = cfg.headerGaris ? garisTipis('bottom') : '';
  const p = `<w:p><w:pPr>${garis}<w:jc w:val="${JC_HEADER[cfg.headerRata ?? 'tengah']}"/></w:pPr>` +
    `<w:r>${rPr(font, sz)}<w:t xml:space="preserve">${escapeXml((cfg.headerText ?? '').trim())}</w:t></w:r></w:p>`;
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">${p}</w:hdr>`;
}

// ── styles.xml dinamis ──
function headingStyle(id: number, font: string, sz: number): string {
  return `<w:style w:type="paragraph" w:styleId="Heading${id}"><w:name w:val="heading ${id}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/>` +
    `<w:pPr><w:keepNext/><w:spacing w:before="240" w:after="120"/><w:outlineLvl w:val="${id - 1}"/></w:pPr>` +
    `<w:rPr><w:rFonts w:ascii="${font}" w:hAnsi="${font}"/><w:b/><w:sz w:val="${sz}"/></w:rPr></w:style>`;
}
function buildStyles(cfg: StyleConfig): string {
  const font = cfg.fontFamily;
  const sz = Math.round(cfg.fontSizePt * 2);
  const { baris: line, sesudah: after } = spasiBawaan(cfg.spaceAfterPt, cfg.lineSpacing);
  const jc = cfg.align === 'left' ? 'left' : 'both';
  const capSz = Math.max(18, sz - 2);
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">` +
    `<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="${font}" w:hAnsi="${font}"/><w:sz w:val="${sz}"/></w:rPr></w:rPrDefault>` +
    `<w:pPrDefault><w:pPr><w:spacing w:after="${after}" w:line="${line}" w:lineRule="auto"/><w:jc w:val="${jc}"/></w:pPr></w:pPrDefault></w:docDefaults>` +
    `<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>` +
    `<w:style w:type="paragraph" w:styleId="Caption"><w:name w:val="caption"/><w:basedOn w:val="Normal"/>` +
    `<w:pPr><w:spacing w:before="60" w:after="120"/></w:pPr><w:rPr><w:rFonts w:ascii="${font}" w:hAnsi="${font}"/><w:i/><w:sz w:val="${capSz}"/></w:rPr></w:style>` +
    headingStyle(1, font, 32) + headingStyle(2, font, 28) + headingStyle(3, font, 26) +
    headingStyle(4, font, sz) + headingStyle(5, font, sz) + headingStyle(6, font, sz) +
    `</w:styles>`;
}

// Halaman Kata Pengantar (front-matter, roman) + blok tanda tangan kanan. '' bila kosong.
function kataPengantarPage(cfg: StyleConfig, font: string, sz: number, alloc?: NumAlloc): string {
  const hasTtd = !!(cfg.ttdTempatTanggal || cfg.ttdJabatan || cfg.ttdNama || cfg.ttdPangkat || cfg.ttdNip);
  if (!cfg.kataPengantarHtml && !hasTtd) return '';
  const title = para('KATA PENGANTAR', font, Math.max(sz, 28), { bold: true, align: 'center' });
  const isi = cfg.kataPengantarHtml ? narasiToXml(cfg.kataPengantarHtml, font, sz, twipsDariCm(cfg.firstLineIndentCm ?? 0), alloc) : '';
  const sigP = (text: string, opt: { bold?: boolean; underline?: boolean } = {}) => {
    const rpr = `<w:rPr><w:rFonts w:ascii="${font}" w:hAnsi="${font}"/>${opt.bold ? '<w:b/>' : ''}${opt.underline ? '<w:u w:val="single"/>' : ''}<w:sz w:val="${sz}"/></w:rPr>`;
    return `<w:p><w:pPr><w:ind w:left="5040"/><w:spacing w:after="0"/><w:jc w:val="left"/></w:pPr><w:r>${rpr}<w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r></w:p>`;
  };
  let sig = '';
  if (hasTtd) {
    sig += para('', font, sz);
    if (cfg.ttdTempatTanggal) sig += sigP(cfg.ttdTempatTanggal);
    for (const line of cfg.ttdJabatan.split('\n')) if (line.trim()) sig += sigP(line.trim());
    sig += sigP('') + sigP('') + sigP('');
    if (cfg.ttdNama) sig += sigP(cfg.ttdNama, { bold: true, underline: true });
    if (cfg.ttdPangkat) sig += sigP(cfg.ttdPangkat);
    if (cfg.ttdNip) sig += sigP(cfg.ttdNip);
  }
  return title + para('', font, sz) + isi + sig;
}

export function buildBody(tree: SectionNode[], cfg: StyleConfig, judul: string, tahun: number, imgMap: Map<string, ImageInfo>, alloc: NumAlloc): string {
  const font = cfg.fontFamily;
  const sz = Math.round(cfg.fontSizePt * 2);
  const indentTwips = twipsDariCm(cfg.firstLineIndentCm ?? 0); // 1cm ≈ 567 twips, 1,27 cm = 720
  const geo = geometri(cfg);

  const cover =
    para('LAPORAN KINERJA INSTANSI PEMERINTAH', font, 36, { bold: true, align: 'center' }) +
    para(`TAHUN ${tahun}`, font, 32, { bold: true, align: 'center' }) +
    para('', font, sz) +
    para('RSJD Dr. AMINO GONDOHUTOMO PROVINSI JAWA TENGAH', font, 26, { bold: true, align: 'center' }) +
    para(judul, font, sz, { italic: true, align: 'center' });

  // Front-matter: (Kata Pengantar bila ada) + 4 halaman daftar, dipisah page-break.
  const kp = kataPengantarPage(cfg, font, sz, alloc);
  const nomor = nomorObjek(tree, cfg.nomorPerBab === true);
  const entri = entriDaftar(tree, nomor);
  // Rujukan silang di narasi (§12.5): blok → "Tabel 3.1" saat ini; blok yang sudah dihapus tidak ada di peta.
  const rujuk = new Map([...nomor].map(([id, n]) => [id, sebutObjek(n)]));
  const daftar = [
    ...(kp ? [kp] : []),
    indexPage('DAFTAR ISI', ` TOC \\o "1-6" \\h \\z \\u `, font, sz, entri.isi, 'Belum ada bagian.'),
    indexPage('DAFTAR TABEL', ` TOC \\h \\z \\c "Tabel" `, font, sz, entri.Tabel, 'Belum ada tabel.'),
    indexPage('DAFTAR GAMBAR', ` TOC \\h \\z \\c "Gambar" `, font, sz, entri.Gambar, 'Belum ada gambar.'),
    indexPage('DAFTAR GRAFIK', ` TOC \\h \\z \\c "Grafik" `, font, sz, entri.Grafik, 'Belum ada grafik.'),
  ].join(pageBreak());

  // Isi dipotong per judul/blok bersama orientasinya. Tabel "Cetak melintang" mendapat section
  // melintang sendiri (§12.2); judul bagian yang LANGSUNG diikuti tabel melintang ikut melintang —
  // kalau tidak, judulnya tertinggal sendirian di halaman tegak sebelumnya.
  const potongan: (Potongan & { judul: boolean })[] = [];
  for (const node of flattenTree(tree)) {
    potongan.push({ judul: true, melintang: false, xml: buildHeadingXml(node) });
    for (const b of node.blocks) {
      const n = nomor.get(b.id);
      const xml = buildBlockXml(b, font, sz, imgMap, cfg.tableHeaderFill, indentTwips, alloc, n ? { nomor: n.nomor, awalan: n.awalan, blokId: b.id } : 1, rujuk, geo);
      potongan.push({ judul: false, melintang: b.tipe === 'TABEL' && xml !== '' && bacaAtur(b.payload).melintang, xml });
    }
  }
  for (let i = potongan.length - 2; i >= 0; i--) if (potongan[i].judul && potongan[i + 1].melintang) potongan[i].melintang = true;
  const isi = kelompokSection(potongan);

  // Nomor halaman isi mulai dari 1 HANYA di section isi pertama; section sesudahnya (melintang,
  // lalu tegak lagi) tanpa `start` supaya nomornya bersambung, bukan kembali ke 1 sesudah tabel melintang.
  const kepala = adaKepala(cfg);
  const kaki = adaKaki(cfg);
  const propsIsi = (melintang: boolean, pertama: boolean) => cfg.pageNumber
    ? sectProps({ footer: true, header: kepala, numFmt: 'decimal', start: pertama ? 1 : undefined, melintang, geo })
    : sectProps({ footer: kaki, header: kepala, melintang, geo });
  const rangkai = (seg: Potongan[]) => seg.map((s, i) => i < seg.length - 1
    ? s.xml + sectBreakRapat(propsIsi(s.melintang, i === 0))
    : `${s.xml}<w:sectPr>${propsIsi(s.melintang, i === 0)}</w:sectPr>`).join('');

  // Penomoran: cover (tanpa nomor) · daftar (romawi i,ii) · isi (arab 1,2) — bila pageNumber+romanFront.
  let body: string;
  if (cfg.pageNumber && cfg.romanFront) {
    body = `${cover}${sectBreak(sectProps({ footer: false, geo }))}` +
      `${daftar}${sectBreak(sectProps({ footer: true, header: kepala, numFmt: 'lowerRoman', start: 1, geo }))}` + rangkai(isi);
  } else {
    // Daftar berbagi section dengan awal isi. Kalau isi dibuka tabel melintang, daftar tetap tegak:
    // section-nya diakhiri sendiri (pemisah section sudah membuka halaman baru, jadi tanpa pageBreak).
    // Sampul tanpa header/footer: section sendiri bila halaman sesudahnya memakai salah satunya.
    const awal = kepala || kaki ? `${cover}${sectBreak(sectProps({ footer: false, geo }))}` : `${cover}${pageBreak()}`;
    const seg = isi[0].melintang
      ? [{ melintang: false, xml: daftar }, ...isi]
      : [{ melintang: false, xml: `${daftar}${pageBreak()}${isi[0].xml}` }, ...isi.slice(1)];
    body = awal + rangkai(seg);
  }

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
    `<w:body>${body}</w:body></w:document>`;
}

const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
  `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
  `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
  `<Default Extension="xml" ContentType="application/xml"/>` +
  `<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>` +
  `<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>` +
  `<Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/>` +
  `<Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/>` +
  `<Override PartName="/word/footer.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>` +
  `<Override PartName="/word/footer2.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>` +
  `</Types>`;

const ROOT_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
  `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
  `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>` +
  `</Relationships>`;

const DOC_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
  `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
  `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
  `<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/>` +
  `<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/>` +
  `<Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer.xml"/>` +
  `<Relationship Id="rId5" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer2.xml"/>` +
  `</Relationships>`;

const SETTINGS_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
  `<w:settings xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">` +
  `<w:updateFields w:val="true"/></w:settings>`;

// Pre-fetch gambar (blok GAMBAR) dari Drive — best-effort: byte → media + rel + content-type.
async function collectImages(tree: SectionNode[]): Promise<{ map: Map<string, ImageInfo>; media: { name: string; buf: Buffer }[]; relsXml: string; ctXml: string }> {
  const ids: string[] = [];
  for (const node of flattenTree(tree)) {
    for (const b of node.blocks) {
      for (const fid of berkasBlok(b.tipe, b.payload)) if (/^[A-Za-z0-9_-]{10,200}$/.test(fid)) ids.push(fid);
    }
  }
  const map = new Map<string, ImageInfo>();
  const media: { name: string; buf: Buffer }[] = [];
  const exts = new Set<string>();
  let drive: ReturnType<typeof getDriveClient> | null = null;
  let idx = 0;
  for (const fid of [...new Set(ids)]) {
    try {
      if (!drive) drive = getDriveClient();
      const res = await drive.files.get({ fileId: fid, alt: 'media' }, { responseType: 'arraybuffer' });
      const buf = Buffer.from(res.data as unknown as ArrayBuffer);
      if (buf.length === 0 || buf.length > 12 * 1024 * 1024) continue;
      const ext = sniffImgExt(buf);
      if (!ext) continue;
      idx++;
      const mediaName = `image${idx}.${ext}`;
      const { wEmu, hEmu } = imgDimsEmu(buf, ext);
      map.set(fid, { id: 100 + idx, relId: `rIdImg${idx}`, mediaName, ext, wEmu, hEmu });
      media.push({ name: `word/media/${mediaName}`, buf });
      exts.add(ext);
    } catch { /* gambar gagal di-fetch → fallback placeholder; jangan gagalkan generate */ }
  }
  const relsXml = [...map.values()].map(i => `<Relationship Id="${i.relId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${i.mediaName}"/>`).join('');
  const ctMime = (e: string) => e === 'jpg' ? 'image/jpeg' : e === 'png' ? 'image/png' : 'image/gif';
  const ctXml = [...exts].map(e => `<Default Extension="${e}" ContentType="${ctMime(e)}"/>`).join('');
  return { map, media, relsXml, ctXml };
}

/**
 * Generate Word (.docx) untuk dokumen LKJIP. Return Buffer + filename.
 * @throws Error kalau dokumen tidak ada.
 */
export async function generateLkjipDocx(dokumenId: number): Promise<{ buffer: Buffer; filename: string; huruf: string; judul: string }> {
  const detail = await getDokumenDetail(dokumenId);
  if (!detail) throw new Error(`Dokumen LKJIP id=${dokumenId} tidak ditemukan`);
  const hasil = await rakitDocx(detail, await collectImages(detail.tree));
  // huruf dokumen: PDF LibreOffice memeriksa apakah huruf ini benar-benar terpasang di server
  return { ...hasil, huruf: (detail.style_config ?? DEFAULT_STYLE).fontFamily, judul: detail.judul };
}

type BahanDocx = { tree: SectionNode[]; judul: string; tahun: number; canonical_id: string; style_config?: StyleConfig | null };
type GambarDocx = Awaited<ReturnType<typeof collectImages>>;
/** Merakit berkas .docx dari pohon dokumen — dipisah dari pengambilan data supaya bisa diuji tanpa DB/Drive. */
export async function rakitDocx(
  detail: BahanDocx,
  images: GambarDocx = { map: new Map(), media: [], relsXml: '', ctXml: '' },
): Promise<{ buffer: Buffer; filename: string }> {
  const cfg = detail.style_config ?? DEFAULT_STYLE;
  const PizZipMod = await import('pizzip');
  const PizZip = PizZipMod.default;
  const zip = new PizZip();
  // header.xml hanya bila dipakai: dokumen tanpa header keluar persis seperti sebelum §2.
  const kepala = adaKepala(cfg);
  const ctHeader = kepala ? `<Override PartName="/word/header.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>` : '';
  const relHeader = kepala ? `<Relationship Id="rId6" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header.xml"/>` : '';
  zip.file('[Content_Types].xml', CONTENT_TYPES.replace('</Types>', `${ctHeader}${images.ctXml}</Types>`));
  zip.file('_rels/.rels', ROOT_RELS);
  zip.file('word/_rels/document.xml.rels', DOC_RELS.replace('</Relationships>', `${relHeader}${images.relsXml}</Relationships>`));
  if (kepala) zip.file('word/header.xml', buildHeaderXml(cfg));
  const numAlloc = makeNumAlloc();
  const docXml = buildBody(detail.tree, cfg, detail.judul, detail.tahun, images.map, numAlloc); // alokasikan numId dulu
  zip.file('word/styles.xml', buildStyles(cfg));
  zip.file('word/numbering.xml', buildNumbering(numAlloc.instances));
  zip.file('word/settings.xml', SETTINGS_XML);
  const geo = geometri(cfg);
  zip.file('word/footer.xml', buildFooterXml(cfg, geo.lebarTulis));
  zip.file('word/footer2.xml', buildFooterXml(cfg, geo.lebarTulisMelintang));
  zip.file('word/document.xml', docXml);
  for (const mf of images.media) zip.file(mf.name, mf.buf);

  const buffer = zip.generate({ type: 'nodebuffer', compression: 'DEFLATE' }) as Buffer;
  const filename = `LKJIP-${detail.tahun}-${detail.canonical_id}.docx`;
  return { buffer, filename };
}
