import { expect, test } from "vitest";
import { crc32, docx } from "./notes";

test("the notes file is a zip with the right checksum, every part listed, and the sentence inside", () => {
  const bytes = (s: string) => new TextEncoder().encode(s);
  expect(crc32(bytes("123456789"))).toBe(0xcbf43926); // the standard check value for this checksum

  const out = docx("پانی کا چکر", [{ said: "سورج <گرم> ہے", labels: ["سورج"], png: bytes("png") }, { said: "no picture yet", labels: [], png: null }, { said: "", labels: [], png: bytes("tall"), shape: 2 }]);
  const v = new DataView(out.buffer), end = out.length - 22;
  expect(v.getUint32(0, true)).toBe(0x04034b50);                               // starts with a file
  expect(v.getUint32(end, true)).toBe(0x06054b50);                             // ends with the closing record
  expect(v.getUint16(end + 10, true)).toBe(6);                                 // four parts and two pictures
  expect(v.getUint32(end + 12, true) + v.getUint32(end + 16, true)).toBe(end); // the list of files ends where that record starts
  const all = new TextDecoder().decode(out);
  expect(all).toContain("1. سورج &#60;گرم&#62; ہے");
  expect(all).toContain("word/media/step1.png");
  expect(all).not.toContain("step2.png");
  expect(all).toContain(`<wp:extent cx="4320000" cy="3240000"/>`);             // a drawing: 12 cm by 9 cm
  expect(all).toContain(`<wp:extent cx="2520000" cy="5040000"/>`);             // a tall picture of the teacher's: 14 cm high at most
});
