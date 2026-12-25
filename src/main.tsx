import { useEffect } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/noto-nastaliq-urdu";
import "@fontsource/noto-nastaliq-urdu/700.css";
import "./style.css";
import { Board } from "./board/Board";
import { Impact } from "./impact/Impact";
import { Icon } from "./shared/Icon";
import { StudentApp } from "./student/Student";
import { TeacherApp } from "./teacher/App";
import { Brand } from "./teacher/Home";
import { Teacher } from "./teacher/Teacher";
import { forwardKeys } from "./teacher/keys";

// Not linked anywhere: both screens on one display with no sign in, as a backup for the demo.
function Stage() {
  useEffect(forwardKeys, []);
  return <div className="stage"><iframe src="/board?stage" title="Board" /><iframe src="/teacher?stage" title="Teacher" /></div>;
}

// The first page: who are you?
function Home() {
  return (
    <main className="center front">
      <Brand />
      <h1><span className="ur">آپ کون ہیں؟</span><small>Who are you?</small></h1>
      <a href="/teacher"><Icon name="people" /><span className="ur">استاد</span><b>Teacher</b></a>
      <a href="/student"><Icon name="book" /><span className="ur">طالب علم</span><b>Student</b></a>
    </main>
  );
}

const pages: Record<string, () => React.ReactNode> = { "/board": () => <Board />, "/teacher": () => demo ? <Teacher /> : <TeacherApp />, "/student": StudentApp, "/join": StudentApp, "/": Home, "/impact": Impact, "/stage": Stage };
const demo = new URLSearchParams(location.search).has("stage");
const Page = pages[location.pathname] ?? Home;
createRoot(document.getElementById("root")!).render(<Page />);
