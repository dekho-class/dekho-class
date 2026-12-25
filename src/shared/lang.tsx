import { useSyncExternalStore } from "react";

// The language of the buttons and pages, chosen when signing in: all Urdu or all English. What the teacher speaks is
// another thing, chosen for each lesson. The teacher's page and the student's page on one laptop each keep their own.
// "both" is for a screen with nobody signed in: the pages before signing in, and the class board.
export type Lang = "ur" | "en" | "both";
const path = typeof location === "undefined" ? "" : location.pathname ?? "";
const KEY = /^\/(student|join)/.test(path) ? "dekho-lang-student" : /^\/teacher/.test(path) ? "dekho-lang-teacher" : null;
const first = (): Lang => {
  if (!KEY) return "both";
  if (location.search.includes("stage")) return "en";
  try { const v = localStorage.getItem(KEY); if (v === "ur" || v === "en") return v; } catch { /* no storage */ }
  return KEY === "dekho-lang-student" ? "ur" : "en";
};
let lang: Lang = first();
const subs = new Set<() => void>();
export const getLang = () => lang;
export const useLang = () => useSyncExternalStore(f => { subs.add(f); return () => { subs.delete(f); }; }, getLang);
export function pickLang(l: "ur" | "en") {
  lang = l;
  try { if (KEY) localStorage.setItem(KEY, l); } catch { /* this page still has it */ }
  subs.forEach(f => f());
}

// Text as a string, for a placeholder, a question or an attribute.
export const t = (en: string, ur: string) => (lang === "ur" ? ur : en);
// Text on the page. With "both": Urdu first, English small under or beside it.
export function T({ en, ur, both }: { en: string; ur: string; both?: boolean }) {
  const l = both ? "both" : lang;
  return l === "both" ? <><span className="ur" lang="ur">{ur}</span><small lang="en">{en}</small></> : l === "ur" ? <span className="ur" lang="ur">{ur}</span> : <span className="lt" lang="en">{en}</span>;
}
// Lists and forms are read from the right in Urdu. A lesson keeps its places: the drawing never changes sides.
export const page = () => (lang === "ur" ? { dir: "rtl" as const, lang: "ur", "data-ui": "ur" } : { dir: "ltr" as const, lang: "en", "data-ui": "en" });
export const place = () => ({ "data-ui": lang });
export const locale = () => (lang === "ur" ? "ur-PK" : "en-GB");

export function LangSwitch() {
  const l = useLang();
  return <span className="lang" role="group" aria-label="Language · زبان">
    <button type="button" aria-pressed={l === "ur"} onClick={() => pickLang("ur")}><span className="ur">اردو</span></button>
    <button type="button" aria-pressed={l === "en"} onClick={() => pickLang("en")}>English</button>
  </span>;
}
