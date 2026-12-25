// A lesson may hold Urdu and English. Each piece of its text is written in its own direction and letters.
export const isUrdu = (s: string) => /[\u0600-\u06ff]/.test(s) || !/[a-z]/i.test(s);
export const written = (s = "", more = "") => isUrdu(s)
  ? { className: `ur ${more}`.trim(), lang: "ur", dir: "rtl" as const }
  : { className: `en ${more}`.trim(), lang: "en", dir: "ltr" as const };

// Chrome writes the long "a" at the start of an Urdu word without its sign: اج for آج. Only words that mean nothing
// else are put right: ام, اگ, اگے, انا and الو (an owl, or a potato) stay as they were heard.
const MADD = ["اج", "اپ", "اپس", "اسمان", "اہستہ", "اواز", "ادمی", "انکھ", "انکھیں", "انکھوں", "اسان", "اخر", "اخری", "ابادی", "ازاد", "ازادی", "اتا", "اتی", "اتے", "انے", "اکر", "ایا", "ائی", "ائے", "ائیں", "ادھا", "ادھی", "ادھے", "اکسیجن", "الودگی", "الودہ", "اتش", "انتیں"];
export const spell = (s: string) => s.replace(/[\p{L}\p{M}]+/gu, w => (MADD.includes(w) ? `آ${w.slice(1)}` : w)).replace(/(^|\s)ا (?=کر|رہ|گی|گئ|جا)/g, "$1آ ");
