import { isUrdu } from "../shared/script";

// What code checks in the words an agent wrote, before a student reads them: the language, every number, every "not", and
// that it is not the same words again.
const numbers = (s: string): string[] => s.replace(/[۰-۹٠-٩]/g, c => String(c.charCodeAt(0) & 15)).replace(/٫/g, ".").replace(/(\d)[,٬](?=\d)/g, "$1").match(/\d+(\.\d+)?/g) ?? [];
const NOT = /(?<![\p{L}\p{M}])(نہیں|نہ|مت|بغیر|not|cannot|never|no|nothing|none|without)(?![\p{L}\p{M}])|n['’]t(?!\p{L})/iu;
export const plain = (s: string) => s.replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim().toLowerCase();
// allNumbers: words beside a drawing explain one part of a sentence, so they may leave a number out.
export function wrongText(about: string, text: string, allNumbers = true): string | null {
  if (isUrdu(about) !== isUrdu(text)) return `write in ${isUrdu(about) ? "Urdu" : "English"}, the language of the words`;
  const lost = numbers(about).find(n => !numbers(text).includes(n));
  if (lost && allNumbers) return `the number ${lost} is missing: keep every number, in digits`;
  if (NOT.test(about) && !NOT.test(text)) return `the words say "not" and the explanation does not: keep it`;
  return plain(about) === plain(text) ? "these are the same words again: say it in another way" : null;
}
