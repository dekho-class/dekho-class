// A lesson may hold Urdu and English. Each piece of its text is written in its own direction and letters.
export const isUrdu = (s: string) => /[\u0600-\u06ff]/.test(s) || !/[a-z]/i.test(s);
export const written = (s = "", more = "") => isUrdu(s)
  ? { className: `ur ${more}`.trim(), lang: "ur", dir: "rtl" as const }
  : { className: `en ${more}`.trim(), lang: "en", dir: "ltr" as const };
