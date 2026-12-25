import { expect, test } from "vitest";
import { crc32, docx } from "./notes";

test("numbered Urdu notes keep editable text and use an Urdu font even for a numeric prefix", () => {
  const sentence = "اچھا بچو آج ہم پانی کے چکر کے بارے میں پڑھیں گے۔";
  const xml = new TextDecoder().decode(docx("نیا سبق", [{ said: sentence, png: null, labels: [] }]));
  const body = xml.split("<w:r>").find(run => run.includes(`1. ${sentence}</w:t>`));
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
  expect(v.getUint16(end + 10, true)).toBe(7);                                 // four parts and three pictures
  expect(v.getUint32(end + 12, true) + v.getUint32(end + 16, true)).toBe(end); // the list of files ends where that record starts
  const all = new TextDecoder().decode(out);
  expect(all).toContain("1. سورج &#60;گرم&#62; ہے");
  expect(all).toContain("word/media/p3.png");                                  // the step's drawing, the explanation's picture, the tall picture
  expect(all).not.toContain("p4.png");
  expect(all.indexOf("دوبارہ سمجھایا گیا")).toBeGreaterThan(all.indexOf("1. سورج")); // the explanation is under its step,
  expect(all.indexOf("چائے دانی")).toBeLessThan(all.indexOf("2. no picture yet"));   // with its own sentence, before the next step
  expect(all).toContain(`<wp:extent cx="2880000" cy="2160000"/>`);             // an explanation's picture: 8 cm by 6 cm
  expect(all).toContain(`<wp:extent cx="4320000" cy="3240000"/>`);             // a drawing: 12 cm by 9 cm
  expect(all).toContain(`<wp:extent cx="2520000" cy="5040000"/>`);             // a tall picture of the teacher's: 14 cm high at most
});
