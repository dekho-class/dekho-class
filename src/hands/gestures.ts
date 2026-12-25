// The hand shapes that Google's ready-made recogniser knows, and the sentence each one adds to a student's question.
// The sentences are ours. These are common gestures, not a sign language. To drop a shape that fails, delete its line.
export const GESTURES: Record<string, { icon: string; ur: string; en: string }> = {
  Thumb_Up: { icon: "👍", ur: "مجھے سمجھ آ گئی۔", en: "I understand" },
  Thumb_Down: { icon: "👎", ur: "مجھے سمجھ نہیں آئی۔", en: "I don't understand" },
  Pointing_Up: { icon: "☝️", ur: "میرا ایک سوال ہے۔", en: "I have a question" },
  Open_Palm: { icon: "✋", ur: "ذرا رکیں۔", en: "Please wait" },
  Victory: { icon: "✌️", ur: "دوبارہ دکھائیں۔", en: "Show it again" },
  Closed_Fist: { icon: "✊", ur: "میری مدد کریں۔", en: "Please help me" },
  ILoveYou: { icon: "🤟", ur: "شکریہ۔", en: "Thank you" },
};
export const MAX_QUESTION = 200; // characters, the same limit as on the server

// One more sentence at the end of what is already written. One that does not fit is left out.
export function addSentence(text: string, sentence: string) {
  const longer = [text.trim(), sentence].filter(Boolean).join(" ");
  return longer.length <= MAX_QUESTION ? longer : text;
}

// Which shape counts, from what the camera sees in each frame. A shape counts when it is held still, and only once:
// the hand must change or leave before the same shape counts again. A few wrong frames in between do not matter.
export const HOLD_MS = 800, FLICKER_MS = 200;
// counts: which names are a shape. The class's own signs come in under their own names.
export function holder(counts = (name: string) => !!GESTURES[name]) {
  let shape = "", since = 0, next = "", nextSince = 0, counted = false;
  return (seen: string, now: number): string | null => {
    if (seen !== next) { next = seen; nextSince = now; }
    if (next !== shape && now - nextSince >= FLICKER_MS) { shape = next; since = nextSince; counted = false; }
    if (counted || next !== shape || !counts(shape) || now - since < HOLD_MS) return null;
    counted = true;
    return shape;
  };
}
