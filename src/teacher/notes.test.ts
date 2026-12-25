import { expect, test } from "vitest";
import type { Step } from "../shared/contract";
import { crc32, docx, notesFile } from "./notes";
import type { NotesSnapshot } from "./notesSnapshot";

// The words as a reader sees them: a number and the Urdu after it are two pieces in the file, each in its own font.
const read = (xml: string) => xml.replace(/<\/w:t><\/w:r><w:r>.*?<w:t xml:space="preserve">/gs, "");

test("numbered Urdu notes keep editable text and use an Urdu font even for a numeric prefix", () => {
  const sentence = "اچھا بچو آج ہم پانی کے چکر کے بارے میں پڑھیں گے۔";
  const xml = new TextDecoder().decode(docx("نیا سبق", [{ said: sentence, png: new Uint8Array([1]), labels: [] }]));
  expect(read(xml)).toContain(`1. ${sentence}</w:t>`);
  const body = xml.split("<w:r>").find(run => run.includes(`${sentence}</w:t>`));
  expect(body).toBeDefined();
  for (const font of ['w:ascii="Arial"', 'w:hAnsi="Arial"', 'w:cs="Urdu Typesetting"']) expect(body).toContain(font);
  expect(body).toContain('w:bidi="ur-PK"');
  expect(body).toContain("<w:rtl/>");
});

test("the notes file is a zip with the right checksum, every part listed, and the sentence inside", () => {
  const bytes = (s: string) => new TextEncoder().encode(s);
  expect(crc32(bytes("123456789"))).toBe(0xcbf43926); // the standard check value for this checksum

  const again = [{ title: "دوبارہ سمجھایا گیا · حصہ 1", frames: [{ said: "چائے دانی سے بھاپ اٹھتی ہے", png: bytes("teapot") }] }]; // an explanation that worked
  const out = docx("پانی کا چکر", [{ said: "سورج <گرم> ہے", labels: ["سورج"], png: bytes("png"), again }, { said: "no picture yet", labels: [], png: null }, { said: "", labels: [], png: bytes("tall"), shape: 2 }]);
  const v = new DataView(out.buffer), end = out.length - 22;
  expect(v.getUint32(0, true)).toBe(0x04034b50);                               // starts with a file
  expect(v.getUint32(end, true)).toBe(0x06054b50);                             // ends with the closing record
  expect(v.getUint16(end + 10, true)).toBe(8);                                 // five parts and three pictures
  expect(v.getUint32(end + 12, true) + v.getUint32(end + 16, true)).toBe(end); // the list of files ends where that record starts
  const all = read(new TextDecoder().decode(out));
  expect(all).toContain("1. سورج &#60;گرم&#62; ہے");
  expect(all).toContain("word/media/p3.png");                                  // the step's drawing, the explanation's picture, the tall picture
  expect(all).not.toContain("p4.png");
  expect(all.indexOf("دوبارہ سمجھایا گیا")).toBeGreaterThan(all.indexOf("1. سورج")); // the explanation is under its step,
  expect(all.indexOf("چائے دانی")).toBeLessThan(all.indexOf("no picture yet"));   // with its own sentence, before the next step
  expect(all).toMatch(/2\. (استاد کی تصویر|The teacher's picture)/);              // only a step with a picture has a number, and one with no words gets some
  expect(all.match(/<wp:extent cx="2640000" cy="1980000"\/>/g)).toHaveLength(2); // a drawing, and an explanation's picture: 5.5 cm high
  expect(all).toContain(`<wp:extent cx="1260000" cy="2520000"/>`);             // a tall picture of the teacher's: 7 cm high at most
});

const outline = {
  title: "پانی کا سفر", summary: "سورج پانی کو گرم کرتا ہے۔",
  words: [{ word: "بھاپ", meaning: "گرم پانی سے بنی گیس" }],
  headings: [{ before: "b", text: "بادل کیسے بنتے ہیں" }, { before: "gone", text: "NO SUCH STEP" }],
};
const step = (id: string, said: string): Step => ({ id, said, scene: null, approved: true, madeBy: "hand", savedFixes: {} });
const snapshot = (more: Partial<NotesSnapshot> = {}): NotesSnapshot => ({
  lesson: { schemaVersion: 1, id: "x", title: "OLD TITLE", lang: "ur", subject: "Science", level: "Class 4", steps: [step("a", "سورج نکلتا ہے۔"), step("b", "بادل بنتے ہیں۔")], examples: [], moments: [] },
  exportedAt: "2026-12-26T09:00:00Z", privateCopy: false, pending: [], ...more,
});
const inOrder = (all: string, parts: string[]) => {
  const at = parts.map(p => all.indexOf(p));
  expect(at).not.toContain(-1);
  expect(at).toEqual([...at].sort((a, b) => a - b));
};

test("notes with an outline: title, subject, class and date, summary, key words, then the lesson under its headings", async () => {
  const all = read(await (await notesFile(snapshot({ outline }))).text());
  inOrder(all, ["پانی کا سفر", "Science", "Class 4", "2026", "خلاصہ", "سورج پانی کو گرم", "اہم الفاظ", "بھاپ", "گرم پانی سے بنی گیس", "سورج نکلتا ہے۔", "بادل کیسے بنتے ہیں", "بادل بنتے ہیں۔"]);
  expect(all).not.toMatch(/OLD TITLE|NO SUCH STEP|still on|ابھی جاری/);
  expect(all).toContain('<w:outlineLvl w:val="1"/>'); // real headings, for Word's navigation pane
});

test("notes with no outline still download, with no empty headings", async () => {
  const all = read(await (await notesFile(snapshot())).text());
  inOrder(all, ["OLD TITLE", "Science", "سورج نکلتا ہے۔", "بادل بنتے ہیں۔"]);
  expect(all).not.toContain("ابھی جاری"); // the lesson has ended
  expect(await (await notesFile(snapshot({ soFar: true }))).text()).toContain("سبق ابھی جاری ہے"); // downloaded in the middle of it
  expect(all).not.toMatch(/خلاصہ|اہم الفاظ|<w:tbl>/);
});

test("an English lesson has English headings", async () => {
  const s = snapshot({ outline: { title: "Rain", summary: "Clouds make rain.", words: [{ word: "cloud", meaning: "tiny drops of water" }], headings: [] } });
  s.lesson.lang = "en";
  inOrder(await (await notesFile(s)).text(), ["Rain", "26 December 2026", "In short", "Clouds make rain.", "Key words", "tiny drops"]);
});

test("the explanation of a drawing stands beside it in one row, and only for its own step", () => {
  const png = new TextEncoder().encode("png");
  const all = read(new TextDecoder().decode(docx("t", [{ said: "پہلا۔", labels: ["سورج"], png, explain: "سورج (1) گرم ہے۔" }, { said: "دوسرا۔", labels: [], png }])));
  inOrder(all, ["1. پہلا۔", "<w:tbl>", 'r:embed="rId1"', "1  سورج", "تصویر کو سمجھیں", "سورج (1) گرم ہے۔", "</w:tbl>", "2. دوسرا۔", 'r:embed="rId2"']);
  expect(all.match(/<w:tbl>/g)).toHaveLength(1);
});

test("with no AI the notes keep the same layout: the names in each drawing are its key words and stand beside it", () => {
  const png = new TextEncoder().encode("png"), cover = { exportedAt: "2026-12-26T09:00:00Z", privateCopy: false, lang: "ur" as const };
  const all = read(new TextDecoder().decode(docx("پانی", [{ said: "پہلا۔", labels: ["سورج", "بھاپ"], png }, { said: "دوسرا۔", labels: ["بھاپ"], png, helped: true }], cover)));
  inOrder(all, ["اہم الفاظ", "سورج،  بھاپ", "1. پہلا۔", "<w:tbl>", 'r:embed="rId1"', "تصویر میں کیا ہے", "1  سورج", "2  بھاپ", "</w:tbl>", "2. دوسرا۔"]);
  expect(all.match(/<w:tbl>/g)).toHaveLength(2);
});
