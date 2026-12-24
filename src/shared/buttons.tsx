import type { PointerEvent } from "react";

// Every kind of button has its own material and its own movement, and the movement says what the button does.
// Nothing moves by itself: on the student's screen only the lesson pictures may do that.
const MOVES = {
  again: [{ transform: "rotate(0)" }, { transform: "rotate(-360deg)" }],                                   // plays it again
  wave: [0, -16, 14, -12, 8, 0].map(d => ({ transform: `rotate(${d}deg)` })),                               // a raised hand
  drop: [{ transform: "translateY(0)" }, { transform: "translateY(7px)" }, { transform: "translateY(-3px)" }, { transform: "translateY(0)" }], // saved to the laptop
};

export const press = (move: keyof typeof MOVES) => (e: PointerEvent<HTMLElement>) => {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  e.currentTarget.querySelector(".icon")?.animate(MOVES[move], { duration: 550, easing: "cubic-bezier(.3,.7,.3,1)" });
};
