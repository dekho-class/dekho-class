import { lazy, Suspense, useEffect } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/noto-nastaliq-urdu";
import "@fontsource/atkinson-hyperlegible-next/latin-400.css";
import "@fontsource/atkinson-hyperlegible-next/latin-700.css";
import "./tokens.css";
import "./style.css";
import { Board } from "./board/Board";
import { Impact } from "./impact/Impact";
import { Student } from "./student/Student";
import { Teacher } from "./teacher/Teacher";
import { forwardKeys } from "./teacher/keys";

// The projector copies the laptop: board on the left for the student, teacher on the right.
function Stage() {
  useEffect(forwardKeys, []);
  return <div className="stage"><iframe src="/board" title="Board" /><iframe src="/teacher?stage" title="Teacher" /></div>;
}

function Home() {
  return (
    <div className="page home">
      <h1>Dekho Class</h1>
      <a href="/stage" className="first"><b>One laptop</b>Board and teacher side by side. No sign in</a>
      <a href="/teacher"><b>Teacher</b>Teach, approve drawings, start a class</a>
      <a href="/join"><b>Student<span className="ur">طالب علم</span></b>Join a class with a code</a>
      <a href="/signs"><b>Signs</b>Record the class's own two signs and test them</a>
    </div>
  );
}

// The signs page brings MediaPipe with it, so it is loaded only when that page is opened.
const Signs = lazy(() => import("./signs/Signs"));
const pages: Record<string, () => React.ReactNode> = { "/signs": () => <Suspense><Signs /></Suspense>, "/board": () => <Board />, "/teacher": Teacher, "/join": Student, "/": Home, "/impact": Impact };
const Page = pages[location.pathname] ?? Stage;
createRoot(document.getElementById("root")!).render(<Page />);
