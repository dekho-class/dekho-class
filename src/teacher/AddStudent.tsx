import { useState } from "react";
import { page, T, t } from "../shared/lang";
import { digits } from "../shared/school";
import { say } from "../shared/urdu";
import { change, useSchool } from "./schoolStore";

// A student's account: on the Students page, and in the list of a lesson that is on now.
export function AddStudent({ level }: { level?: string }) {
  const school = useSchool();
  const [error, setError] = useState<string | null>(null);
  const [added, setAdded] = useState<{ name: string; roll: string; pin: string } | null>(null);
  const levels = [...new Set([...(school?.classes ?? []), ...(school?.pupils ?? [])].map(x => x.level))].sort();
  return (
    <form className="panel form" {...page()} onSubmit={async e => {
      e.preventDefault();
      const form = e.currentTarget, f = Object.fromEntries(new FormData(form)) as { name: string; roll: string; pin: string; level: string };
      const failed = await change("/pupil", "POST", f);
      setError(failed);
      setAdded(failed ? null : { name: f.name, roll: digits(f.roll.trim()), pin: digits(f.pin.trim()) });
      if (failed) return;
      for (const n of ["name", "roll", "pin"]) (form.elements.namedItem(n) as HTMLInputElement).value = "";
      (form.elements.namedItem("name") as HTMLInputElement).focus();
    }}>
      <h2><T en="Add a student" ur="طالب علم شامل کریں" /></h2>
      <label><T en="Name" ur="نام" /><input name="name" dir="auto" required maxLength={40} autoComplete="off" /></label>
      <label><T en="Class" ur="جماعت" /><input name="level" required maxLength={40} list="levels" defaultValue={level ?? levels[0]} placeholder={t("Class 4", "جماعت 4")} /></label>
      <label><T en="Roll number" ur="رول نمبر" /><input name="roll" dir="ltr" required maxLength={12} autoComplete="off" /></label>
      <label><T en="PIN, 4 numbers" ur="پن، 4 ہندسے" /><input name="pin" dir="ltr" required inputMode="numeric" maxLength={4} autoComplete="off" /></label>
      <datalist id="levels">{levels.map(l => <option key={l} value={l} />)}</datalist>
      {error && <p className="bad">{say(error)}</p>}
      {added && <p className="ok"><bdi>{added.name}</bdi> <T en={`can sign in now: roll number ${added.roll}, PIN ${added.pin}.`} ur={`اب جوائن کر سکتے ہیں: رول نمبر ${added.roll}، پن ${added.pin}`} /></p>}
      <div className="row"><button className="btn primary"><T en="Add student" ur="شامل کریں" /></button></div>
    </form>
  );
}
