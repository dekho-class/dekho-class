import { expect, test } from "vitest";
import { cleanSvg, goodName } from "./picture.ts";

const svg = (inside: string, root = `viewBox="0 0 72 72" xmlns="http://www.w3.org/2000/svg"`) => `<svg ${root}>${inside}</svg>`;
const leaf = `<g stroke="#000" stroke-width="2"><path fill="#5C9E31" d="M36 8c14 10 18 30 0 56-18-26-14-46 0-56z"/><circle cx="36" cy="30" r="4" fill="#B1CC33"/></g>`;

test("a picture made by the AI passes only as plain shapes", () => {
  // The answer may come with words around it, a comment and extra attributes on the root: the picture is taken out clean.
  expect(cleanSvg("Here it is:\n```svg\n" + svg(`<!-- a leaf -->${leaf}`, `width="72" viewBox="0 0 72 72"`) + "\n```"))
    .toBe(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 72 72">${leaf}</svg>`);

  const refused = [
    "no picture here",
    svg(leaf, `width="72"`),                                                 // no viewBox
    svg(`<script>alert(1)</script>${leaf}`),
    svg(`<path d="M0 0h9" onclick="alert(1)"/>`),
    svg(`<image href="https://example.com/a.png" width="9" height="9"/>`),
    svg(`<path d="M0 0h9" style="fill:red"/>`),
    svg(`<path d="M0 0h9" fill="url(#g)"/>`),
    svg(`<rect width="9" height="9" fill="javascript:alert(1)"/>`),
    svg(`<text x="1" y="9">CO2</text>`),
    svg(`${leaf}leaf`),                                                      // words between the shapes
    svg(`<g><path d="M0 0h9"/>`),                                            // a group that is never closed
    svg(leaf, `viewBox="0 0 72 72" xmlns:xlink="http://www.w3.org/1999/xlink"`),
    svg(`<g></g>`),                                                          // no shape at all
    svg(`<path d="M0 0h9"/>`.repeat(41)),
  ];
  expect(refused.map(cleanSvg)).toEqual(refused.map(() => null));
});

test("a new picture's name is short, plain and not a library name", () => {
  expect(["chlorophyll", "plant_cell"].map(goodName)).toEqual([true, true]);
  expect(["sun", "Chlorophyll", "a", "x".repeat(40), "../etc"].map(goodName)).toEqual([false, false, false, false, false]);
});
