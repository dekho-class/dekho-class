import { useEffect, useRef, useSyncExternalStore } from "react";
import { LangSwitch, T, useLang } from "../shared/lang";
import { inUrdu } from "../shared/urdu";
import { getState, start, subscribe } from "./controller";
import { Brand, Home } from "./Home";
import { account, useRoom } from "./room";
import { useLecture } from "./session";
import { Teacher } from "./Teacher";

// The teacher's side: sign in, then the timetable, then the lesson.
export function TeacherApp() {
  useEffect(() => { document.title = "Dekho Class, teacher"; start(); }, []);
  useLang(); // the whole page changes with it
  const r = useRoom(), { lecture } = useLecture();
  const reached = useSyncExternalStore(subscribe, getState).health;
  if (!r.account) return <div className="center peacock"><Brand />{!reached && <p><T both en="Looking for the Dekho Class server on this laptop" ur="دیکھو کلاس سے رابطہ ہو رہا ہے" /></p>}</div>;
  if (!r.account.signedIn) return <SignIn hasAccount={r.account.hasAccount} known={r.account.name} error={r.error} />;
  return lecture ? <Teacher /> : <Home />;
}

// Both languages at once, because nobody has chosen yet. The choice is for what comes after.
function SignIn({ hasAccount, known, error }: { hasAccount: boolean; known: string | null; error: string | null }) {
  const name = useRef<HTMLInputElement>(null), password = useRef<HTMLInputElement>(null);
  return (
    <div className="center peacock">
      <Brand />
      <form className="signin form" onSubmit={e => { e.preventDefault(); void account(hasAccount ? "sign-in" : "create", { name: name.current?.value, password: password.current!.value }); }}>
        <h1><T both en={hasAccount ? "Teacher" : "Teacher account"} ur={hasAccount ? "استاد" : "استاد کا اکاؤنٹ"} /></h1>
        {hasAccount && known && <p className="known"><b><bdi>{known}</bdi></b><small>The account on this laptop <span className="ur">اس لیپ ٹاپ کا اکاؤنٹ</span></small></p>}
        {!hasAccount && <label><span><T both en="Your name" ur="آپ کا نام" /></span><input ref={name} type="text" dir="auto" required maxLength={40} autoComplete="username" autoFocus /></label>}
        <label><span><T both en={hasAccount ? "Password" : "Password (6 or more)"} ur={hasAccount ? "پاس ورڈ" : "پاس ورڈ (کم از کم 6)"} /></span><input ref={password} type="password" required minLength={hasAccount ? undefined : 6} autoComplete={hasAccount ? "current-password" : "new-password"} autoFocus={hasAccount} /></label>
        <div className="choose"><T both en="Language" ur="زبان" /><LangSwitch /></div>
        {error && <p className="bad"><T both en={error} ur={inUrdu(error)} /></p>}
        <button className="btn primary"><T both en={hasAccount ? "Sign in" : "Create my account"} ur={hasAccount ? "جوائن کریں" : "اکاؤنٹ بنائیں"} /></button>
        <a href="/student"><T both en="I am a student" ur="میں طالب علم ہوں" /></a>
      </form>
    </div>
  );
}
