# Dekho Class

Two people commit, each with Claude Code: Unnus and raahim, both on `main`. The new look (`new-ui`, by raahim) is merged into `main` since Friday morning: do not work on `new-ui` any more. Run `git pull` before you start and before you push. Never merge or copy from `ui-redesign`: it is a rejected design.

**The product in one line:** the teacher speaks and the lesson draws itself, the student taps what was confusing (one part, several, or the whole drawing), an AI agent explains it again and checks, and the app counts the result.

Drawings and explanations reach the class with no approval stop. Code checks each one, `Backspace` takes a drawing off, `T` stops the agent, and the switch "Ask me first" brings the approval back. With it unticked, the teacher's words also show on the students' screens while she speaks. With it ticked, no speech reaches them.

`PLAN.md` is the reference for details. Every phase in it is built. **Build nothing new unless the human asks. After each change, stop and say how to test it by hand.**

Built:

1. Board, teacher key, and the confused moment with the fake model.
2. The agent with a real model: Gemini, or Claude when there is no Gemini key.
3. Urdu speech and sentence to drawing.
4. Offline replay, saved fixes, impact screen.
5. "Download lesson" and "Open lesson".
6. A question with the hands: in the question box the camera turns seven ready-made hand shapes into sentences (section 6 of `PLAN.md`). It took the place of the two recorded signs. Never call it sign language translation. A class can also have its own signs: the page "Signs" (`src/teacher/Signs.tsx`), saved by the server, compared in `src/hands/signs.ts`.
7. The `everyday_example` way of explaining.

Also built, because real tests asked for it:

- Teaching with no approval stops, and "Ask me first".
- A picture made by the AI for a thing the library has no picture of.
- Notes as a Word file, and the teacher's own pictures and text.
- A class with students' own devices.
- The AI sorts each sentence: a drawing, text only, or classroom talk that is left out.
- The teacher's private copy of the notes shows the explanation that worked, under the step it was for. The class notes have only what the class was given.
- Two separate systems (`new-screens`): the teacher signs in to a timetable (`src/teacher/App.tsx`, `Home.tsx`), and a student signs in with a roll number and a PIN, presses "Join a class", types the class PIN and waits until the teacher lets them in, and has "My notes" (`src/student/Student.tsx`). The server keeps classes, students and notes in `server/.data` (`server/school.ts`). `/stage` is a hidden backup for the demo.
- Urdu or English for the whole page, chosen when signing in (`src/shared/lang.tsx`: write every new text with `<T en ur />` or `t(en, ur)`). Messages made in the controller, the agent or the server stay in English there, and get their Urdu in `src/shared/urdu.ts`: add a line there for a new one.
- Arrows find their own way around pictures, numbers and words (`src/drawing/arrows.ts`). In a drawing of more than 3 parts, a part from the drawing before that the new sentence does not name is taken out (`dropOld` in `src/drawing/rules.ts`).
- The look is Raahim's: rubber keys (`btn primary`), notebook paper (`btn take`), picture cards (`card`), and the peacock side. Keep it.
- A lesson runs from "Start lesson" to "End lesson" (`src/teacher/session.ts`), and is saved every few seconds. `remember()` in `src/teacher/lecture.ts` puts an explanation that helped into that student's own notes.
- "My lessons", kept in Chrome. Urdu and English, one at a time, with a switch beside the microphone.
- The agent for words (`src/agent/textAgent.ts`, `/api/explain`): "I don't understand" on words marked in the captions, or on a sentence with no drawing. It explains in its own words, asks one question, tries another way, then calls the teacher. It is not counted on `/impact`.
- Both agents: the explanation stays until the student presses "I'm ready for the question", and from the question they can go back to it (`book` in `src/teacher/controller.ts`). No clock moves them on.
- The agent for drawings also writes 1 to 3 short sentences beside its pictures (`text` of `propose_fix`). Code checks them (`src/agent/words.ts`). When they fail, the pictures show alone and no try is lost. The two questions stay picture questions.
- Every lesson's notes have the same layout (`src/teacher/notes.ts` for Word, `src/shared/NotesView.tsx` for the page: change both together). The summary, key words, headings and explanations are written on the server when a lesson ends, or when its notes are opened and have none (`complete` in `server/school.ts`). With no AI the layout stays and the names in the drawings fill it.
- The class notes are made from `src/teacher/classRecord.ts`: everything that was spoken to the class, with each drawing in its place.
- Live captions on the board and on students' own devices, before any drawing is ready. The words are saved in Chrome (`dekho` is version 2 now: an older version of the app cannot open it).
- A student can choose several parts, the whole drawing, or a word of the sentence that names a part.
- "Fix words": the teacher corrects a sentence that was heard wrong, and its step keeps its place.
- "I have a question" opens a box where the student may write the question in their own words. Only the teacher sees it.
- Teaching with no key pressed: `M` once, then the microphone comes back by itself after a silence or a lost connection. A drawing stays at least 5 seconds, and the board waits for a student who has tapped a part (at most 20 seconds with no button).

The real AI was run again on Friday morning: 12 of 12 sentences and 6 of 6 planned moments. A sentence the class did not get stays in a list for the teacher, and the app makes one tiny AI call when it starts, because the first call of a day is slow. A test script then played 8 confused moments, a class with two student pages, the notes in Word, offline replay and a fresh copy from GitHub: the results are in `docs/RESULTS.md`.

The judges mark technology 30, impact 30, design 20 and the idea 20, and a working demo is mandatory (top of `PLAN.md`). So a demo that never breaks is worth more than any new feature.

After the new look was merged, a script pressed every button in Chrome with the real AI, at the sizes of a phone, a laptop and a projector. What was wrong is corrected: `docs/RESULTS.md` says what, under "The new look". The README is the front page for judges: keep it short, and put steps in `docs/TESTING.md` and test results in `docs/RESULTS.md`.

The class's own signs came on Saturday morning (pull request #14). A script tested them on photos of real hands, and Bilal tried them by hand.

What is left is checking by people, not building. The list is in section 2 of `PLAN.md`.

Fixes from real tests come first. If you think something should be skipped, say so and let the human decide.

## Rules

- Choose the simplest code that works. No extra features, pages or libraries beyond `PLAN.md`.
- Run `npm run check` before each commit. Commit after each working piece and push it to `main`. Never force push.
- Commits carry the human's name only. No AI co-author or session lines.
- Never commit `.env` or a key. The key is only in `.env` on the human's laptop.
- Real AI calls cost money. The light model does everything live, the heavier model only draws a new picture. Ask before a costly run.
- Everything except the AI calls and Chrome's speech recognition must work with Wi-Fi off. No CDN links.
- Never save camera video.
- Never invent results, users or sources, in the app or the README.
- If you are stuck on one problem for long, stop and explain it in plain words.
- Last commit Saturday 26 December, 9 a.m. Pakistan time. After about 3 a.m., change only what breaks the demo.
