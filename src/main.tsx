import { useEffect } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/noto-nastaliq-urdu";
import "@fontsource/noto-nastaliq-urdu/700.css";
import "./style.css";
import { Board } from "./board/Board";
import { Impact } from "./impact/Impact";
import { Student } from "./student/Student";
import { openStudent, Teacher } from "./teacher/Teacher";
import { forwardKeys } from "./teacher/keys";

// The projector copies the laptop: board on the left for the student, teacher on the right.
function Stage() {
  useEffect(forwardKeys, []);
  return <div className="stage"><iframe src="/board?stage" title="Board" /><iframe src="/teacher?stage" title="Teacher" /></div>;
}

// The first page. Demo: both screens on one display. Or each screen in its own window or on its own device.
function Home() {
  return (
    <main className="home side">
      <h1>Dekho Class</h1>
      <a className="key demo" href="/stage"><b>Demo</b><small>Student on the left, teacher on the right. No sign in</small></a>
      <h2>Separate screens</h2>
      <a className="quiet" href="/teacher"><b>Teacher <span className="ur">استاد</span></b><small>Teach, and start a class</small></a>
      <button className="quiet" onClick={openStudent}><b>Student screen <span className="ur">طالب علم</span></b><small>On this laptop, in its own window</small></button>
      <p><a href="/join">Join a class from your own device, with a code</a></p>
    </main>
  );
}

const pages: Record<string, () => React.ReactNode> = { "/board": () => <Board />, "/teacher": Teacher, "/join": Student, "/": Home, "/impact": Impact };
const Page = pages[location.pathname] ?? Stage;
createRoot(document.getElementById("root")!).render(<Page />);
