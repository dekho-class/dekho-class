import { useEffect, useRef, useSyncExternalStore } from "react";
import { getState, start, subscribe } from "./controller";
import { Brand, Home } from "./Home";
import { account, useRoom } from "./room";
import { useLecture } from "./session";
import { Teacher } from "./Teacher";

// The teacher's side: sign in, then the timetable, then the lesson.
export function TeacherApp() {
  useEffect(() => { document.title = "Dekho Class, teacher"; start(); }, []);
  const r = useRoom(), { lecture } = useLecture();
  const reached = useSyncExternalStore(subscribe, getState).health;
  if (!r.account) return <div className="center"><Brand />{!reached && <p className="status">Looking for the Dekho Class server on this laptop.</p>}</div>;
  if (!r.account.signedIn) return <SignIn hasAccount={r.account.hasAccount} error={r.error} />;
  return lecture ? <Teacher /> : <Home />;
}

function SignIn({ hasAccount, error }: { hasAccount: boolean; error: string | null }) {
  const name = useRef<HTMLInputElement>(null), password = useRef<HTMLInputElement>(null);
  return (
    <div className="center">
      <form className="signin form" onSubmit={e => { e.preventDefault(); void account(hasAccount ? "sign-in" : "create", { name: name.current?.value, password: password.current!.value }); }}>
        <Brand />
        <h1>{hasAccount ? "Teacher sign in" : "Set up this laptop"}</h1>
        {!hasAccount && <label>Your name<input ref={name} type="text" required maxLength={40} autoComplete="username" autoFocus /></label>}
        <label>Password<input ref={password} type="password" required minLength={hasAccount ? undefined : 6} autoComplete={hasAccount ? "current-password" : "new-password"} autoFocus={hasAccount} />{!hasAccount && <small>6 characters or more</small>}</label>
        {error && <p className="bad">{error}</p>}
        <button className="btn primary">{hasAccount ? "Sign in" : "Create my account"}</button>
        <a href="/student">I am a student</a>
      </form>
    </div>
  );
}
