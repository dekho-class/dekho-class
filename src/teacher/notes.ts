// "Download notes": the lesson as a Word file (.docx). First the title, the subject, class and date, and, when the
// lesson has an outline, a summary and the key words, and beside each drawing what it shows. Then the lesson under its headings: each step is the teacher's
// sentence, its drawing, and the names of the numbered parts. Under a step where a student was confused and then picked
// the right pictures, the explanation that worked is added. It is made on this laptop: no internet and no library.
import { createElement } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { frameSaid } from "../shared/checks";
import { chosen, type Lesson, type Step, type Scene } from "../shared/contract";
import { HOW } from "../shared/messages";
import { isUrdu } from "../shared/script";
import { SceneView } from "../drawing/SceneView";
import { PICTURES } from "../drawing/pictures";
import { notesName, SPOKEN, type NotesSnapshot } from "./notesSnapshot";

const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
export const crc32 = (d: Uint8Array) => { let c = ~0; for (const b of d) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return ~c >>> 0; };

// A zip file with nothing compressed, which is all a .docx needs.
// ponytail: no compression. The pictures are PNG, so little is lost; use CompressionStream if the files get big.
export function zip(files: [name: string, data: Uint8Array][]): Uint8Array {
  const parts: Uint8Array[] = [], dir: Uint8Array[] = [];
  let at = 0;
  for (const [name, data] of files) {
    const n = new TextEncoder().encode(name), head = new Uint8Array(30 + n.length), h = new DataView(head.buffer);
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true);        // a file starts here; zip version 2.0
    h.setUint16(12, 0x21, true);                                       // dated 1 January 1980
    h.setUint32(14, crc32(data), true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true);
    h.setUint16(26, n.length, true); head.set(n, 30);
    const entry = new Uint8Array(46 + n.length), e = new DataView(entry.buffer);
    e.setUint32(0, 0x02014b50, true); e.setUint16(4, 20, true);        // the same facts again, for the list at the end
    entry.set(head.subarray(4, 30), 6); e.setUint32(42, at, true); entry.set(n, 46);
    parts.push(head, data); dir.push(entry);
    at += head.length + data.length;
  }
  const end = new Uint8Array(22), d = new DataView(end.buffer), size = dir.reduce((sum, x) => sum + x.length, 0);
  d.setUint32(0, 0x06054b50, true); d.setUint16(8, files.length, true); d.setUint16(10, files.length, true);
  d.setUint32(12, size, true); d.setUint32(16, at, true);
  const out = new Uint8Array(at + size + 22);
  let o = 0;
  for (const p of [...parts, ...dir, end]) { out.set(p, o); o += p.length; }
  return out;
}

const esc = (s: string) => s.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const A = "http://schemas.openxmlformats.org/drawingml/2006/main";
const PIC = "http://schemas.openxmlformats.org/drawingml/2006/picture";
const XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`;

// Windows has "Urdu Typesetting" and a Mac has "Noto Nastaliq Urdu". The file names the one of the laptop that makes it,
// and the font table names the other one as its stand-in, so a file from one opens well on the other.
// "Urdu Typesetting" is the font seen working in Microsoft Word. A reader may take the Latin font instead when a
// paragraph starts with "1. ", so that one is named too: Arial comes with Windows and has the Urdu letters.
const para = (inside: string, props = "") => `<w:p><w:pPr>${props}</w:pPr>${inside}</w:p>`;
const NASTALIQ = ["Urdu Typesetting", "Noto Nastaliq Urdu"], URDU = NASTALIQ[typeof navigator !== "undefined" && /Mac OS/.test(navigator.userAgent) ? 1 : 0];
const PEACOCK = "0E5A5C";
const strong = (color: string) => `<w:b/><w:bCs/><w:color w:val="${color}"/>`;
// look: bold and colour. They stand between the font and the size, the order Word asks for.
const text = (s: string, size: number, look = "") => !isUrdu(s)
  ? `<w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/>${look}<w:sz w:val="${size - 6}"/><w:szCs w:val="${size - 6}"/><w:lang w:val="en-GB"/></w:rPr><w:t xml:space="preserve">${esc(s)}</w:t></w:r>` :
  // Numbers and brackets take Arial: a Nastaliq font sets them far apart, "( 1 )".
  s.split(/([()|\d]+(?:[ .:,][()|\d]+)*)/).filter(Boolean).map(x => `<w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="${/^[()|\d]/.test(x) ? "Arial" : URDU}" w:hint="cs"/>`
  + `${look}<w:sz w:val="${/^[()|\d]/.test(x) ? size - 6 : size}"/><w:szCs w:val="${/^[()|\d]/.test(x) ? size - 6 : size}"/><w:rtl/><w:lang w:val="ur-PK" w:bidi="ur-PK"/>`
  + `</w:rPr><w:t xml:space="preserve">${esc(x)}</w:t></w:r>`).join("");
const rtl = (s: string) => (isUrdu(s) ? "<w:bidi/>" : "");
// Picture n of the file, 5.5 cm high at most unless `high` says otherwise, so that the first step still fits under the key
// words and three steps fit on a page, and `wide` at most (360000 units to the cm). shape = height / width.
const picture = (n: number, shape: number, wide = 2880000, high = 1980000) => {
  const cx = Math.round(Math.min(wide, high / shape)), cy = Math.round(cx * shape);
  return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${n}" name="Picture ${n}"/>`
  + `<a:graphic xmlns:a="${A}"><a:graphicData uri="${PIC}"><pic:pic xmlns:pic="${PIC}"><pic:nvPicPr><pic:cNvPr id="${n}" name="p${n}.png"/><pic:cNvPicPr/></pic:nvPicPr>`
  + `<pic:blipFill><a:blip r:embed="rId${n}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>`
  + `<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>`
  + `</pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
};

// png: the drawing or the teacher's own picture, or null for a sentence alone. shape: its height / width, 0.75 for a drawing.
// again: the explanations that worked on this step. Each has a line that names the part and the kind of explanation,
// and the pictures it showed before the step's own drawing, with the sentence shown under each.
// spoken: words with no drawing, as a passage between the numbered steps.
// heading: stands above this step. explain: what the drawing shows, in simple words beside it.
// helped: these words helped this student, in the place of the teacher's sentence.
export type NoteStep = { said: string; helped?: boolean; heading?: string; explain?: string; spoken?: boolean; labels: string[]; png: Uint8Array | null; shape?: number; again?: { title: string; text?: string; frames: { said?: string; png: Uint8Array }[] }[] };

type Cover = Pick<NotesSnapshot, "exportedAt" | "privateCopy" | "outline" | "soFar"> & Pick<Lesson, "subject" | "level" | "lang"> & { pendingStart?: number; omitted?: boolean };
const english = (s: string) => para(`<w:r><w:rPr><w:sz w:val="22"/></w:rPr><w:t>${esc(s)}</w:t></w:r>`, '<w:jc w:val="center"/>');
const urdu = (s: string) => para(text(s, 26), '<w:bidi/><w:jc w:val="center"/>');
const line = (en: string, ur: string, isUr: boolean) => (isUr ? urdu(ur) : english(en));

function notice(cover: Cover, ur: boolean) {
  return (cover.privateCopy ? english("PRIVATE TEACHER COPY — may include unreleased material")
    + urdu("صرف استاد کے لیے — اس میں غیر شائع شدہ مواد شامل ہو سکتا ہے۔") : "")
    + (cover.soFar ? line("The lesson is still on. These are the notes so far.", "سبق ابھی جاری ہے۔ یہ اب تک کے نوٹس ہیں۔", ur) : "")
    + (cover.omitted ? line("Some pictures could not be put in.", "کچھ تصویریں شامل نہیں ہو سکیں۔", ur) : "");
}

// A heading that Word also lists in its navigation pane. level 0 is the title.
const heading = (s: string, size: number, level: number, props = "") =>
  para(text(s, size, strong(PEACOCK)), `<w:keepNext/>${rtl(s)}${props}<w:outlineLvl w:val="${level}"/>`);

// Subject, class and date, in one line in the direction of the lesson. The right-to-left mark around each keeps
// "Science | Class 4 | 26" from being read as one piece of English.
function about({ subject, level, lang, exportedAt }: Cover, ur: boolean) {
  const date = new Date(exportedAt).toLocaleDateString(ur ? "ur-PK" : "en-GB", { day: "numeric", month: "long", year: "numeric" });
  return para([subject, level, date].filter(x => !!x).map(x => text(ur ? `\u200f${x}\u200f` : x!, 28)).join(text("  |  ", 28)), `${ur ? "<w:bidi/>" : ""}<w:spacing w:after="160"/><w:jc w:val="center"/>`);
}

// One row for each key word: the word, then its meaning.
function keyWords(words: { word: string; meaning: string }[], ur: boolean) {
  const line = (side: string) => `<w:${side} w:val="single" w:sz="4" w:space="0" w:color="B9D3CE"/>`;
  const cell = (inside: string, s: string, wide: number) => `<w:tc><w:tcPr><w:tcW w:w="${wide}" w:type="dxa"/><w:vAlign w:val="center"/></w:tcPr>${para(inside, rtl(s))}</w:tc>`;
  return `<w:tbl><w:tblPr>${ur ? "<w:bidiVisual/>" : ""}<w:tblW w:w="9638" w:type="dxa"/><w:tblBorders>${["top", "bottom", "insideH"].map(line).join("")}</w:tblBorders><w:tblLayout w:type="fixed"/></w:tblPr>`
    + `<w:tblGrid><w:gridCol w:w="2638"/><w:gridCol w:w="7000"/></w:tblGrid>`
    + words.map(w => `<w:tr><w:trPr><w:cantSplit/></w:trPr>${cell(text(w.word, 30, "<w:b/><w:bCs/>"), w.word, 2638)}${cell(text(w.meaning, 28), w.meaning, 7000)}</w:tr>`).join("") + `</w:tbl>`;
}

// parts: the names in the drawings, once each. They are the key words when no AI wrote the outline.
function front(cover: Cover, ur: boolean, parts: string[]) {
  const { summary = "", words = [] } = cover.outline ?? {}, title = heading(ur ? "اہم الفاظ" : "Key words", 36, 1, '<w:spacing w:before="240"/>');
  return about(cover, ur) + notice(cover, ur)
    + (summary ? heading(ur ? "خلاصہ" : "In short", 36, 1) + para(text(summary, 30), rtl(summary)) : "")
    + (words.length ? title + keyWords(words, ur) : !cover.outline && parts.length > 1 ? title + para(text(parts.join(ur ? "،  " : ",  "), 30), `${rtl(parts.join(" "))}`) : "");
}

// The names of the numbered parts, under the drawing.
const names = (labels: string[]) => labels.length ? para(text(labels.map((l, k) => `${k + 1}  ${l}`).join("      "), 28), `${rtl(labels.join(" "))}<w:jc w:val="center"/>`) : "";
// The drawing, and beside it what it shows: an explanation, or the names of its parts when there is none. The drawing
// comes first in the direction of the words. One row, never cut by a page.
function beside(drawing: string, explain: string | undefined, labels: string[], ur: boolean) {
  const cell = (inside: string, wide: number, fill = "") => `<w:tc><w:tcPr><w:tcW w:w="${wide}" w:type="dxa"/>${fill && `<w:shd w:val="clear" w:color="auto" w:fill="${fill}"/>`}<w:vAlign w:val="center"/></w:tcPr>${inside}</w:tc>`;
  const title = explain ? ["تصویر کو سمجھیں", "Look at the picture"] : ["تصویر میں کیا ہے", "In the picture"];
  const roomy = '<w:spacing w:line="320" w:lineRule="auto"/>';
  return `<w:tbl><w:tblPr>${ur ? "<w:bidiVisual/>" : ""}<w:tblW w:w="9638" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="200" w:type="dxa"/><w:right w:w="200" w:type="dxa"/></w:tblCellMar></w:tblPr>`
    + `<w:tblGrid><w:gridCol w:w="4938"/><w:gridCol w:w="4700"/></w:tblGrid><w:tr><w:trPr><w:cantSplit/></w:trPr>${cell(drawing + (explain ? names(labels) : ""), 4938)}`
    + cell(para(text(title[ur ? 0 : 1], ur ? 30 : 34, strong(PEACOCK)), ur ? "<w:bidi/>" : "")
      + (explain ? para(text(explain, ur ? 28 : 34), `${rtl(explain)}${ur ? "" : roomy}`) : labels.map((l, k) => para(text(`${k + 1}  ${l}`, ur ? 30 : 34), rtl(l) + (ur ? "" : roomy))).join("")), 4700, "EEF6F4") + `</w:tr></w:tbl>`;
}

export function docx(title: string, steps: NoteStep[], cover?: Cover): Uint8Array {
  const pngs: Uint8Array[] = []; // every picture of the file, in the order they appear
  const pic = (png: Uint8Array, shape: number, wide?: number, high?: number) => picture(pngs.push(png), shape, wide, high);
  let n = 0;
  const ur = cover?.lang ? cover.lang === "ur" : isUrdu(steps.find(s => s.said)?.said ?? title);
  const drawn = (s: NoteStep) => !!s.png || !!s.labels.length;
  const passage = (s: NoteStep) => para(text(s.said, 30), `${s.helped ? '<w:shd w:val="clear" w:color="auto" w:fill="EEF6F4"/>' : ""}${rtl(s.said)}<w:spacing w:before="240" w:line="${isUrdu(s.said) && URDU === NASTALIQ[1] ? 264 : 420}" w:lineRule="auto"/>`); // Noto's lines are far apart already
  const body = steps.map((s, i) => (s.heading ? heading(s.heading, 36, 1, '<w:spacing w:before="360"/>') : "")
    + (i === cover?.pendingStart ? english("Unpublished drafts") + urdu("غیر شائع شدہ مسودے") : "")
    // Only a step with a picture has a number. Words alone are read as a passage between them.
    + (!drawn(s) ? passage(s) : para(text(`${++n}. ${s.said.trim() || (ur ? "استاد کی تصویر" : "The teacher's picture")}`, 32), `<w:keepNext/>${s.helped ? '<w:shd w:val="clear" w:color="auto" w:fill="EEF6F4"/>' : ""}${rtl(s.said.trim() || (ur ? "اردو" : ""))}<w:spacing w:before="240"/>`)
      + (s.png && (s.explain || s.labels.length) ? beside(para(pic(s.png, s.shape ?? 0.75), `<w:jc w:val="center"/>`), s.explain, s.labels, isUrdu(s.explain ?? s.labels.join(" ")))
        : (s.png ? para(pic(s.png, s.shape ?? 0.75, 4320000, 2520000), `<w:jc w:val="center"/>`) : "") + names(s.labels)))
    + (s.again ?? []).map(a => para(text(a.title, 28), `<w:keepNext/><w:bidi/><w:spacing w:before="240"/>`) + (a.text ? para(text(a.text, 28), rtl(a.text)) : "")
      + a.frames.map(f => para(pic(f.png, 0.75), `<w:keepNext/><w:jc w:val="center"/>`) + (f.said ? para(text(f.said, 28), `<w:bidi/><w:jc w:val="center"/>`) : "")).join("")).join(""),
  ).join("") + (steps.length && drawn(steps.at(-1)!) ? para("") : ""); // Word wants a paragraph after a table that ends a file
  const doc = `${XML}<w:document xmlns:w="${W}" xmlns:r="${R}" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing">`
    + `<w:body>${heading(title, 56, 0, `<w:jc w:val="center"/>`)}${cover ? front(cover, ur, [...new Set(steps.flatMap(s => s.labels))]) : ""}${body}`
    + `<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  const rels = (list: string) => `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${list}</Relationships>`;
  const file = (name: string, s: string): [string, Uint8Array] => [name, new TextEncoder().encode(s)];
  return zip([
    file("[Content_Types].xml", `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">`
      + `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>`
      + `<Default Extension="png" ContentType="image/png"/>`
      + `<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>`
      + `<Override PartName="/word/fontTable.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.fontTable+xml"/></Types>`),
    file("_rels/.rels", rels(`<Relationship Id="rId1" Type="${R}/officeDocument" Target="word/document.xml"/>`)),
    file("word/document.xml", doc),
    file("word/fontTable.xml", `${XML}<w:fonts xmlns:w="${W}">${NASTALIQ.map((f, i) => `<w:font w:name="${f}"><w:altName w:val="${NASTALIQ[1 - i]}"/><w:charset w:val="B2"/><w:family w:val="auto"/><w:pitch w:val="variable"/></w:font>`).join("")}</w:fonts>`),
    file("word/_rels/document.xml.rels", rels(pngs.map((_, n) => `<Relationship Id="rId${n + 1}" Type="${R}/image" Target="media/p${n + 1}.png"/>`).join("") + `<Relationship Id="rIdF" Type="${R}/fontTable" Target="fontTable.xml"/>`)),
    ...pngs.map((p, n): [string, Uint8Array] => [`word/media/p${n + 1}.png`, p]),
  ]);
}

// The few rules of style.css that a drawing needs when it stands alone as a picture.
const STYLE = `<style>circle{fill:#0e5a5c}.edge{fill:none;stroke:#b87a00;stroke-width:5.5}.hl{fill:#fff0c9;stroke:#ffb81c;stroke-width:3}.arrow{fill:none;stroke:#111;stroke-width:3;stroke-linecap:round}.num{fill:#fff;font:bold 15px sans-serif;text-anchor:middle}</style>`;
const dataUrl = (b: Blob) => new Promise<string>(done => { const r = new FileReader(); r.onload = () => done(r.result as string); r.readAsDataURL(b); });

// Any picture as PNG bytes on white, with its shape (height / width).
async function toPng(src: string): Promise<[Uint8Array, number]> {
  const img = new Image();
  img.src = src;
  await img.decode();
  const c = document.createElement("canvas"), g = c.getContext("2d")!;
  c.width = img.naturalWidth; c.height = img.naturalHeight;
  g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0);
  const blob = await new Promise<Blob>(done => c.toBlob(b => done(b!), "image/png"));
  return [new Uint8Array(await blob.arrayBuffer()), c.height / c.width];
}

// One drawing as a picture: the same SceneView as the board, without the labels (they are text in the notes).
// It is zoomed in on the squares it uses, as on the board, so it is easy to read when it is small.
// mark: keep the part that is lit, for a picture of an explanation.
async function drawing(scene: Scene, mark = false): Promise<string> {
  const host = document.createElement("div"), root = createRoot(host);
  flushSync(() => root.render(createElement(SceneView, { scene: { ...scene, highlight: mark ? scene.highlight : undefined }, showLabels: false, fit: mark ? undefined : scene })));
  let svg = new XMLSerializer().serializeToString(host.firstElementChild!);
  root.unmount();
  for (const file of new Set(scene.items.filter(it => !it.src).map(it => PICTURES[it.pic].file))) { // a picture drawn as an image cannot fetch others: put them inside
    const url = await dataUrl(await (await fetch(`/pictures/${file}`)).blob());
    svg = svg.replaceAll(`/pictures/${file}`, () => url);
  }
  const [, , w, h] = svg.match(/viewBox="([^"]+)"/)![1].split(" ").map(Number); // no empty paper around a tall or a wide drawing
  return "data:image/svg+xml," + encodeURIComponent(svg.replace("<svg ", `<svg width="${w * 4}" height="${h * 4}" `).replace("<defs>", STYLE + "<defs>"));
}

// Hands a file to the browser's own download.
export function save(file: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(file);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}

export async function notesFile(snapshot: NotesSnapshot): Promise<Blob> {
  const { lesson, privateCopy, exportedAt, outline, soFar } = snapshot;
  const cover: Cover = { privateCopy, exportedAt, outline, soFar, subject: lesson.subject, level: lesson.level, lang: lesson.lang };
  const headings = new Map(outline?.headings.map(h => [h.before, h.text])), explain = new Map(outline?.explain?.map(x => [x.step, x.text]));
  const steps: NoteStep[] = [];
  const render = async (s: Pick<Step, "id" | "said" | "scene" | "image" | "savedFixes">) => {
    let png: Uint8Array | null = null, shape: number | undefined;
    try {
      if (s.scene) [png, shape] = await toPng(await drawing(s.scene));
      else if (s.image) [png, shape] = await toPng(s.image);
    } catch { cover.omitted = true; }
    const again: NonNullable<NoteStep["again"]> = [];
    for (const [choice, saved] of Object.entries(s.savedFixes)) {
      const items = s.scene?.items ?? [], ns = chosen(choice).map(id => items.findIndex(it => it.id === id)).filter(n => n >= 0);
      if (!ns.length || saved.worked < 1) continue;
      const what = ns.length > 1 && ns.length === items.length ? "پوری تصویر" : `حصہ ${ns.map(n => n + 1).join("، ")} (${ns.map(n => items[n].label).join("، ")})`;
      const frames = [];
      // The last picture of an explanation is this step's own drawing, which is already above.
      for (const [i, f] of saved.fix.frames.slice(0, -1).entries()) {
        try { frames.push({ said: frameSaid(lesson, s.id, saved.fix, i), png: (await toPng(await drawing(f, true)))[0] }); }
        catch { cover.omitted = true; }
      }
      again.push({ title: `دوبارہ سمجھایا گیا · ${what} · ${HOW[saved.fix.way][0]}`, text: saved.fix.text, frames });
    }
    if (s.said.trim() || png || s.scene) steps.push({ said: s.said, helped: (s as { helped?: true }).helped, heading: headings.get(s.id), explain: explain.get(s.id), spoken: s.id.startsWith(SPOKEN) || undefined, labels: s.scene?.items.map(it => it.label) ?? [], png, shape, again });
  };
  for (const step of lesson.steps) await render(step);
  if (privateCopy && snapshot.pending.length) {
    cover.pendingStart = steps.length;
    for (const draft of snapshot.pending) await render({ ...draft, id: "", scene: null, savedFixes: {} });
  }
  if (!steps.length) throw new Error("No notes available yet.");
  return new Blob([docx(outline?.title || lesson.title, steps, cover) as BlobPart], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" });
}

export async function saveNotes(snapshot: NotesSnapshot) {
  save(await notesFile(snapshot), notesName(snapshot));
}
