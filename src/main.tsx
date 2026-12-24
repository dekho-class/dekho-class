import { useEffect } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/noto-nastaliq-urdu";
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
    <div className="home">
      <h1>Dekho Class</h1>
      <a href="/teacher"><b>Teacher</b>Teach, approve drawings, start a class</a>
      <a href="/join"><b><span className="ur">طالب علم</span> Student</b>Join a class with a code</a>
      <a href="/stage"><b>One laptop</b>Board and teacher side by side. No sign in</a>
    </div>
  );
}

const pages: Record<string, () => React.ReactNode> = { "/board": () => <Board />, "/teacher": Teacher, "/join": Student, "/": Home, "/impact": Impact };
const Page = pages[location.pathname] ?? Stage;
createRoot(document.getElementById("root")!).render(<Page />);
