import { useEffect } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/noto-nastaliq-urdu";
import "./style.css";
import { Board } from "./board/Board";
import { Impact } from "./impact/Impact";
import { Teacher } from "./teacher/Teacher";
import { forwardKeys } from "./teacher/keys";

// The projector copies the laptop: board on the left for the student, teacher on the right.
function Stage() {
  useEffect(forwardKeys, []);
  return <div className="stage"><iframe src="/board" title="Board" /><iframe src="/teacher?stage" title="Teacher" /></div>;
}

const pages: Record<string, () => React.ReactNode> = { "/board": Board, "/teacher": Teacher, "/impact": Impact };
const Page = pages[location.pathname] ?? Stage;
createRoot(document.getElementById("root")!).render(<Page />);
