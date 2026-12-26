# Dekho Class: the plan

Updated Saturday 26 December 2026, 3:45 a.m. This is the only plan. If another document disagrees, this one wins.

**The product:** A teacher speaks Urdu and the lesson draws itself. When a deaf student points at a part they did not understand, an AI agent explains it another way, checks with picture questions, and calls the teacher if that fails.

**The unit everything serves:** one *confused moment*. If a task does not help start, fix, count or save a confused moment, do not do it.

| Deadline | When |
| --- | --- |
| Presentation to university mentors | Done on Friday evening. **We are one of the 10 teams, of 36, in the final** |
| Test, fix, and the people test | Friday night |
| Our last commit | **Sat 26 Dec, 9 a.m.** |
| Final before professional judges: presentation, live demo and questions | Sat 26 Dec, 11:45 a.m. to 12 noon, questions included |

---

## How we are judged

The organisers sent a rubric with marks and presentation guidelines. They are headed "Round 1". That was Friday evening. We assume the final is judged in a similar way. Ask the organisers, and ask how long our slot is.

| Criterion | Marks | What we show | Our weak spot |
| --- | --- | --- | --- |
| Technological implementation: it works, uses AI well, is reliable, and we can explain our choices | 30 | The live confused moment, the agent's log, 12 of 12 sentences and 6 of 6 planned moments with the real AI | A real voice in short lessons only, a real hand by one of us with no count, no real phones |
| Potential impact: a real problem, a path to use, benefits we can measure | 30 | The Karachi study, confused moments counted, one class first | **The people test has not been run.** Without it we have no numbers from people |
| Design and user experience: clear, accessible, feels complete | 20 | The student's board in Urdu and pictures, the teacher's side, the new look | No person outside the team has used the screens |
| Quality of the idea: original, understands the problem, AI adds real value | 20 | Help starts from the exact part the student points at | Trido and SignEase exist. Say how we differ |

What the guidelines ask for:

- A working demo is **mandatory**, beside a deck of ideally **10 to 12 slides**.
- Six areas: the problem and who has it, the solution and its impact, the technology, scale and next steps, privacy and responsible AI, the demo.
- Say clearly what is built and what is only planned.
- No jargon and no claim without support.

---

## 1. Where we are

Every feature in this plan is built. The class's own signs came last, with pull request #14. What is left is checking by people: with a real key, a real voice, a real hand and real devices.

The real AI was run on Friday morning (`npm run real`): 12 of 12 sentences and 6 of 6 planned moments came out as planned, with no failed call. A passage, 8 confused moments and a class were also played in the app with the real AI, by a test script. No student or teacher took part. The numbers are in `docs/RESULTS.md`. Five problems came out of it and are fixed: the first call of a day was too slow, sunlight was drawn as a torch, a sentence that was left out or failed in a passage disappeared from the teacher's side, "Bit by bit" could light a part the student had not chosen, and the QR code of a class held an address no phone can reach.

The status column says what has been reported to this plan. If one of us has already tried something by hand, change the row.

| # | What | Status | What is left |
| --- | --- | --- | --- |
| 1 | Board and the teacher's key | **Works** | Nothing |
| 2 | Confused moment with the agent | **Works with a real Claude key**: 6 of 6 planned moments ended as planned, and 8 kinds of moment were played on `/stage` by a test script | Real moments with people. Never run with a Gemini key |
| 2b | Choosing several parts, the whole drawing, or a word of the sentence | **Works with a real Claude key**: two parts, the whole drawing and a word were each fixed on the first try | One of us tries it by hand on the board |
| 3 | Limits that stop the agent | **Works**, each has a test | Nothing |
| 4 | Sentence to drawing | **Works with a real Claude key**: 12 of 12 sentences as the script wanted, 5.3 seconds at most | Someone who did not write the prompt judges the drawings on the board |
| 4b | The AI sorts each sentence: a drawing, text only, or classroom talk that is left out | **Works with a real Claude key**, in the script and in two typed passages. What is left out or fails stays in a list for the teacher | Teach a real passage by voice and see what it leaves out |
| 5 | Urdu speech, with `M` pressed once for the whole lesson | **Works with a real voice** in short lessons on a Mac. Chrome hears some words wrong | A full lesson by voice on the demo laptop |
| 6 | Offline replay and saved fixes | **Works with the way to the AI cut** and the page closed and opened again | Do it once with Wi-Fi really off and Chrome restarted, before the demo |
| 7 | Impact screen | **Works** | Needs real runs. Fake-model runs are not counted |
| 8 | Download and open a lesson file | **Works on one laptop**: a fresh copy from GitHub, with no key, opened the file and played its saved explanation | Try it on a second laptop, with its Wi-Fi off |
| 9 | A question with the hands: the camera turns seven ready-made hand shapes into sentences. It took the place of the two recorded signs, by decision of the team on Friday | **Works with photos of hands**: all seven shapes | Try all seven with a real hand, in the light of the demo room (section 6). Take out a shape that fails |
| 10 | `everyday_example` way of explaining | **Works**. The real model chose it first for the vapour and the sun | A person looks at it on the board |
| 11 | Three Urdu clips for the teacher | **Built, not proven**. Made with an AI voice: a Hindi female voice that says the Urdu lines | One of us listens to all three and says if the Urdu sounds right. File names are in section 7 |
| 12 | Urdu on buttons, questions and lessons | **Read once by the coder (an AI)**, two mistakes corrected | A person who reads Urdu well reads it all once |
| 13 | Class with students' own devices: teacher sign in, class PIN, let in, private help, a line | **Works with a real Claude key** and two student pages on one laptop. The QR code held a wrong address: corrected | Try it with two real phones on a hotspot. `/stage` on one laptop stays as the backup |
| 14 | Teaching with no approval stops, and "Ask me first". A drawing stays at least 5 seconds, and the board waits for a student who tapped | **Works with a real Claude key**, typed and with a stand-in for the microphone | Teach a passage with a real voice |
| 15 | A picture made by the AI | **Works with a real Claude key**: an elephant, a forest and a giraffe were made and are easy to recognise. "Make again" works | Look at each new one while teaching |
| 16 | Notes as a Word file. The class copy has what the class was given (row 22). The teacher's private copy also has the drafts, and the explanation that worked under its step | **Works**, but the new files have not been opened in Word or WPS | Open one new file in WPS on the build laptop: no boxes in the numbered lines |
| 17 | The teacher's own pictures and text | **Works**: tried on the board and in the notes | Nothing |
| 18 | "Fix words": the teacher corrects a sentence that was heard wrong, in its place in the lesson | **Works with a real Claude key**, on typed sentences | Say a sentence, fix one word, and press "Draw again" |
| 19 | "I have a question" with the student's own words | **Works** on the board, also in the middle of a real AI moment, and at a phone's screen size | Try it on a real phone with an Urdu keyboard |
| 20 | The new look: colours, start page, "Demo" and "Separate screens" | **On `main` since Friday morning, and it works with a real Claude key.** Every screen was opened and every button pressed by a script in Chrome, at 10 sizes of the demo screen, 8 of the board and 6 of a phone. Corrected: the top row was too wide for many screens, and the agent's log was below the edge | A person looks at every screen on the laptop and the projector we present with. Never merge `ui-redesign`: we rejected it |
| 21 | Live captions: the teacher's words on the student's board while she speaks, before any drawing | **Built, not proven**: run with made-up speech in Chrome, on `/stage` and a phone-sized page | Speak to it with a real voice, once with the real key |
| 22 | Notes hold everything the class was taught, in order, also in a long talk | **Works in a test**: 40 of 40 spoken sentences, with made-up speech. Before Friday night it was 16 of 40 | Talk for five minutes with a real voice, download the notes and read them |
| 23 | "My lessons" and "New lesson" | **Works** in Chrome on one laptop | One of us uses it once |
| 24 | English beside Urdu | **Built, not proven**: the real AI and a real voice have not been tried | `npm run real`, then teach three English sentences by voice |
| 25 | The agent for words: words marked in the captions, or a sentence with no drawing | **Works with a real Claude key**: 5 of 5 planned moments, and one lesson in a browser with made-up speech | Mark words after speaking with a real voice. An Urdu reader reads the answers in `npm run real -- words` |

All 142 automatic tests pass. They do not prove that the demo works in the room.

**Nothing is dropped.** If something still does not work, the team decides then whether to hide it. The two buttons are always the main input.

---

## 2. What to do next, in order

Nothing is left to build. What a script on one laptop could check is checked, and the results are in `docs/RESULTS.md`. These checks need a person, the most important first. The steps for each one are in `docs/TESTING.md`.

1. Get the newest code on the laptop that has the key. If a saved lesson matters, click "Download lesson" first, then close every Dekho Class tab: after the new version has been opened, an older one cannot open the lessons saved in that Chrome. Then `git pull`, `npm install`, `npm start`.
2. Teach a real passage in a new lesson, or in `live` ("Quick lesson"), with a real voice in Chrome: press `M` once and touch nothing else. **Watch the live captions on the student's half: this is the newest part and no real voice has been tried.** Say if 5 seconds for each drawing is too short or too long. Correct one misheard word with "Fix words". Someone who did not write the prompt says which drawings are right.
3. Run one confused moment by hand on the board. Then run it again with Wi-Fi off and Chrome restarted: the saved explanation must come first.
4. Try the seven hand shapes and the signs you will show, with a real hand, on the demo laptop and in the light of the demo room (section 6). Take out a shape that fails.
5. Try a class with two real phones on a hotspot. Write a question on one of them.
6. Download a lesson and open it on a second laptop.
7. Listen to the three clips, and record any that sounds wrong. Open one new notes file in WPS and in Word: no boxes in the numbered lines. One of us reads all the Urdu once.
8. Run the people test if it has not been run (section 8).
9. Take the open decisions (below).
10. The deck has 12 slides. Change only what the new version makes untrue, add the counts of the people test, and rehearse with a timer.

**Who does what** (a proposal: swap if it suits you better). Only the laptop with the key can draw a new sentence. Everything else works with no key.

| Who | First | Then |
| --- | --- | --- |
| Unnus, on the laptop with the key | Checks 1, 2 and 3. Downloads a lesson after a fixed moment and sends the file to the third person. Makes the fixes and the last commit | Runs the app in the people test and in the demo |
| raahim | Checks 4 and 5. Looks at every screen on the laptop and the projector | Writes down the answers in the people test. Records the backup video |
| Third person, on a second laptop | A fresh copy from GitHub, check 6 with Wi-Fi off, and check 7 | Talks to the testers. The slides and the timer |
| All of us | What failed, what is hidden, and the open decisions below | Three rehearsals |

The mentors were due to review us on Thursday. This plan has no record of it.

**Friday night to Saturday**

1. **Laptop with the key first:** `npm run real` (it now also tries English and simpler words), then checks 1 to 4 above by hand, with a real voice. Read a notes file after five minutes of speech.
2. **At the same time, the rest of us:** the people test (section 8). It needs no commit.
3. **Then decide** what goes on `main` and what is hidden in the demo. A part that failed stays out.
4. **After about 3 a.m.** only what breaks the demo is changed.
5. **Saturday before 9 a.m.:** last commit, and a fresh copy from GitHub runs on a second laptop.
6. **Before our slot:** Claude key in and no Gemini key, "Load clean lesson", one part fixed in rehearsal, hotspot on, all other tabs closed.

### When to stop and decide

Nothing is cut automatically. At these times we look at what works and decide together.

- **After the checks above:** what did not work, and is it worth fixing before 9 a.m.?
- **Before we sleep:** if something still does not work, do we hide it so the demo is safe? For the captions: if they fail with a real voice, do not use the microphone in the demo. The typed box and the prepared steps do not need it.
- **Decided:** we present the new look by raahim. It is on `main`. The older branch `ui-redesign` is a design we rejected: never merge it or copy from it.
- **Before the demo:** do we teach with "Ask me first" ticked or not? (section 9) Advice since the live captions: **leave it unticked**, because when it is ticked the students get no captions at all. The PDF we submitted says "The teacher approves every drawing and explanation", which is only true when it is ticked, so be ready to say what changed: "She can approve everything first with one switch." The team decides.
- **Before 9 a.m.:** do we add a licence to the repo? It has none, so nobody may reuse the code. The rubric says that reusable tools shared with developers may count. The pictures stay CC BY-SA 4.0.
- **Before the demo:** does the judge choose one part only, or may they choose several? Several is allowed only if it passed `npm run real` and a test by hand.
- **Still open:** the yellow notices on the teacher's side are in English only. Do we want Urdu there too? The board already shows Urdu first.
- **Always keep:** the model's decision, the log, the limits, the teacher's key, the impact screen.

---

## 3. Locked decisions

| Topic | Decision |
| --- | --- |
| App | One web app in Chrome on one laptop: Vite, React, TypeScript and a small Express server |
| Screens | Two systems: `/teacher` (sign in, timetable, lesson, notes) and `/student` (sign in, lesson, my notes), in two tabs on one laptop or on students' own devices. `/stage`, both side by side with no sign in, is a hidden backup |
| Accounts | The teacher makes an account for each student: name, class, roll number and PIN. It is kept in files on her laptop, never in a cloud, and never sent to the AI |
| Who taps | The student sits at the laptop, or uses their own device in a class. The projector copies it, because a projector cannot be tapped |
| Input | Two buttons always work: "I don't understand" and "I have a question". In the question box, seven hand shapes in front of the camera also write sentences |
| What the student chooses | Before "I don't understand", the student chooses what was unclear: one part, several parts, or the whole drawing. A tap adds a part and a second tap takes it out. "Whole drawing" or a tap on the sentence chooses everything. A word of the sentence that names a part chooses that part |
| Speech | Chrome speech recognition in Urdu or English, one at a time: the teacher picks. A typed box does the same job |
| AI | Gemini, or Claude when there is no Gemini key. Called only by our server. The model names are in `.env`. Gemini default: `gemini-3.1-flash-lite`. Claude: `claude-haiku-5-5` for everything live, and `claude-opus-5-6` only to draw a new picture |
| Drawing | The AI picks a picture name and a grid square. It never chooses coordinates. For a thing the library has no picture of, the heavier model draws one small picture. Code lets through plain shapes only. The picture is kept on the laptop and inside the lesson |
| Approval | Off by default. A drawing or an explanation that passes the code checks goes straight to the class. `Backspace` takes a drawing off, and `T` stops the agent. The switch "Ask me first" makes both wait for `Enter`, and then no speech reaches the students either |
| Agent content | The agent for drawings may only reuse pictures that are already in the lesson, and the examples in the lesson file. Beside them it writes 1 to 3 short sentences of its own. Code checks the language, a "not" and the length, not whether they are true: the teacher sees them in the log and can take over |
| Lessons | One real lesson (water cycle) and one invented test lesson. The teacher starts her own with "New lesson". `live` is a quick one with no name |
| Who codes | Two people commit, each with Claude Code: Unnus and raahim, both on `main` now that `new-ui` is merged. `git pull` before you start and before you push |

**Not building:** PDF notes, a third topic such as plant growth, cloud hosting, a personal mode, a mobile app, quizzes, offline speech, our own model, sign language translation, a signing character, close-up zoom, reuse of drawings between lessons, a "prepare at home" screen.

**Built after all, because real tests asked for them:** notes as a Word file, pictures made by the AI for a new topic, the teacher's own pictures and text, the AI sorting each sentence into a drawing, text or classroom talk, the explanation that worked inside the notes, and choosing several parts or the whole drawing. Live captions came on Friday morning, and named lessons, English and simpler words on Friday night. The human also asked for "Fix words" and for a question in the student's own words.

**Talked about and not built:** cleaning the live captions (they show what Chrome heard, and only the subtitle under a drawing is cleaned), and notes that a student downloads on their own device.

---

## 4. How it works

### Teaching

1. The teacher speaks or types. Each sentence is one AI call. It returns a scene and names anything it left out. Sentences wait in a line. When the teacher speaks faster than drawings are made, at most 8 wait and the oldest stay as words: the class read them as captions, and they are in the notes. `M` is pressed once: the microphone comes back by itself after a silence or a lost connection.
   The same call sorts the sentence. One with something to see is drawn. One with nothing to see, such as a rule or a number, goes on the board as text. Classroom talk, such as "open your books", is left out, and the teacher sees that it was: `Enter` shows it as text after all.
2. Code checks the scene. One that passes goes straight to the board as a new step, when the one before it has been there for 5 seconds (2.5 when three or more are waiting). A student who has tapped a part keeps that drawing until they were helped, or for 20 seconds when they press no button. One that fails is never shown, and the teacher sees why.
   With "Ask me first" unticked, every word also shows as a live caption on the students' screens while the teacher speaks, before any drawing is ready and also while a student is being helped. Classroom talk is in the captions, though it is not drawn. The words are saved in Chrome on this laptop. No sound is saved.
3. `Backspace` takes the drawing off again. With "Ask me first" ticked, the teacher sees each drawing first, and `Enter` sends it to the board.
4. Every part on the board has a number, and the two buttons are always visible. A third button, "Whole drawing", chooses every part at once.
5. A sentence that was heard wrong is corrected with "Fix words", beside the sentence on the teacher's side. "Words only" changes the text and keeps the drawing, with no AI. "Draw again" is one AI call for a new drawing. The step keeps its place. A new drawing starts with no saved explanations, because they showed the old one.
6. The teacher can also add her own picture, or a sentence with no drawing. The notes of a lesson download as a Word file: everything the class was given, in order, with each drawing in the place of its words, and in the teacher's private copy, where a student was confused and then got it right, the explanation that worked is under that step.

| Key | What it does |
| --- | --- |
| `Enter` | Show the step to the class. With "Ask me first": approve a new drawing or an explanation |
| `Backspace` | Take the step off the board. A drawing made from a sentence also leaves the lesson. While a sentence is being drawn: skip it. With "Ask me first": reject |
| `N` / `P` | Next or previous step, in the teacher's preview only |
| `T` | The teacher takes over. The agent stops at once |
| `M` | Microphone on or off |
| `H` | Help the next student in the line |

### A confused moment

1. The student taps a part, then presses "I don't understand". "I have a question" goes to the teacher, with no AI. Its button opens a box where the student may write the question, and "Call the teacher" sends it, with or without words. On the teacher's laptop the box can also use the camera: a hand shape adds a sentence. The words are shown to the teacher only. They are not saved and not sent to the AI.
   The student may tap several parts, or choose the whole drawing with its button or with a tap on the sentence. A word of the sentence that names a part chooses that part. The agent is told everything that was chosen and the explanation lights up all of it.
2. If this choice has a saved fix, that is offered first. It counts as try 1.
3. Otherwise the agent starts. It asks one question about the step before, or explains now.
4. The explanation is shown to the student without asking the teacher, and the log says so. The pictures are the lesson's own, with 1 to 3 short sentences by the AI beside them. It stays until the student is ready for the questions. With "Ask me first" ticked, the teacher approves each one first.
5. Code then asks **two new picture questions. Both must be right to count as fixed.** Each chosen part gets its own question before any other.
6. Fixed: the explanation is saved for that choice of parts. Not fixed after two tries: the teacher is called, with a reason.

With three pictures each and two tries, guessing alone would succeed about 21% of the time. The impact screen says so.

### Checks on every AI drawing

- **Rejected:** unknown picture, a grid square used twice, more than 5 parts, more than 4 arrows, an arrow to a missing part, a label longer than 3 words.
- **Teacher is warned:** the sentence says up but a part falls, says down but a part rises, or contains a word for "not". The warning stays under the drawing on the teacher's side.
- **A picture made by the AI:** plain shapes only, at most 40. No text, script, link or image inside. One that fails is left out and named. At most 2 new pictures in one drawing and 30 in a day, and 45 seconds for one picture. Code checks that it is safe, not that it is right: the teacher must look at it, and "Make again" asks for another.

---

## 5. The agent

**Goal:** get this student to pick the right pictures for what they tapped, using at most two explanations. If that is unlikely, hand over early and say why.

The agent is told what was chosen: one part, several parts, or the whole drawing. For several parts it is asked to show how they belong together. For the whole drawing it is asked to build the step up in smaller steps, or to start from the step before.

The model decides. Code runs the tools, asks the questions, applies the limits, saves the fix and writes the log.

| Tool | What it does |
| --- | --- |
| `probe_student` | Asks one picture question about the step before |
| `propose_fix` | Chooses a way to explain. The student sees it, then answers two questions. With "Ask me first", the teacher approves it first. The model is told the exact wrong picture |
| `call_teacher` | Hands over with a reason |

| Way to explain | Status |
| --- | --- |
| `replay_slower`: the same scene, slower, with the part highlighted | Built |
| `go_back_one_step`: the step before, then this one | Built |
| `smaller_steps`: the scene built up in 2 or 3 frames. The last one is the whole scene, with what the student chose lit | Built |
| `everyday_example`: an example from daily life, taken from the lesson file, then this scene. Offered only when an example in the lesson file lists this part in `helpsWith` | Built |

| Limit | Value |
| --- | --- |
| Explanations shown to the student | 2 |
| AI calls in one moment | 6 |
| Failed checks in a row | 2 |
| Teacher rejections, with "Ask me first" | 2 |
| One AI call | 8 seconds |
| Total time waiting for AI | 90 seconds, or 40 on `/stage` |
| `T` key | Stops at once |

When a limit is reached, the teacher is called. After a slow or failed AI call, a saved fix is offered first if there is one.

Every decision needs a reason of 15 words or fewer. The model is asked for 12, because in the real run it wrote 16 or more twice. Those reasons are the log we read aloud on stage. The agent remembers what was tried on a choice of parts, never which child.

**What it may do when:** at the start, all three tools (on step 1 it cannot check the step before, because there is none). After that, only `propose_fix` with a way not used yet, or `call_teacher`.

**Honest line:** turning a sentence into a drawing is one AI call, or two when a new picture is made. Only the confused moment is an agent.

---

## 6. A question with the hands

The box "I have a question" has a button "Use your hands". The camera opens, the student holds a hand shape still, and its sentence is added to the question. "Call the teacher" sends it.

1. Google's ready-made MediaPipe Gesture Recognizer does the work. It knows seven shapes and nobody has to record anything. Its files are in `public/mediapipe/`, so it works with Wi-Fi off.
2. The sentences are ours. They are in `src/hands/gestures.ts`, one line for each shape. An Urdu reader checks them.
3. A shape counts when it is held for about a second, and once: the hand must change or leave before it counts again.
4. Nothing is sent by a shape alone. The student reads the question, may change it, and sends it.
5. The camera is on only while that part of the box is open. Never save video.
6. On the teacher's laptop only: a browser gives no camera to a page that came over the class Wi-Fi.
7. The two buttons on the board stay as they are.

**By hand, 5 minutes:** each of the seven shapes three times, with a real hand, in the light of the demo room. Take out a shape that fails: four that always work are better than seven that sometimes do.

**The class's own signs** (26 December). On the page "Signs" the teacher adds a sign of her class: what it means, then three students show it to the camera and one more time as a check (`src/teacher/Signs.tsx`, `recorder` in `src/hands/signs.ts`). In a lesson the student's question box shows them above the seven shapes. The library gives 21 points on the hand; our code turns the hand upright, brings it to one size and compares. A sign that is too close to another is refused when it is added, and a hand that could be two signs is read as none. Only numbers are saved. One hand, held still, at most 12 signs in a class.

Run with real photos of 218 students' hands as the camera: the numbers are in `docs/RESULTS.md`. Bilal tried it by hand on Saturday morning and it worked; no count was kept. **Before it is shown to anybody:** three signs, ten tries each, on the demo laptop, in the light of the demo room. Show it only if at least 8 of 10 are right.

Say: "A student can also ask with their hands. It knows seven gestures, and a class can teach it a few signs of its own. The next step is real Pakistan Sign Language, built with deaf signers." Never call any of it Pakistan Sign Language or sign language translation.

**Status:** built. Run with photos of hands played as the webcam: all seven shapes work. For 🤟 the thumb must stick out, or it can be read as ☝️. No try of these seven with a real hand has been written down yet.

---

## 7. The code

Repo: https://github.com/dekho-class/dekho-class. The code is the truth for formats, prompts and lessons, so this plan no longer repeats them.

1. Install Node 22 or newer, Git and Chrome.
2. Run `npm install`.
3. Copy `.env.example` to `.env` and put one key in it: Gemini, or Claude. Never commit or share `.env`.
4. Run `npm start` and open `http://localhost:3000/stage`.
5. Run `npm run check` before every commit.
6. `npm run real` runs the real AI once and saves a report. It costs money: about 5 US cents a run.

| Where | What |
| --- | --- |
| `server/` | The server, the AI calls (Gemini or Claude), the drawing prompt, the picture prompt and its check |
| `src/agent/` | The agent loop, tools, prompt and tests |
| `src/teacher/`, `src/board/`, `src/impact/` | The three screens. The notes as a Word file are in `src/teacher/notes.ts` |
| `src/student/`, `src/store/` | The page on a student's own device, and the lessons kept in the browser |
| `src/drawing/`, `public/pictures/` | Pictures and drawing checks |
| `src/shared/` | Lesson format, picture questions, limits |
| `lessons/` | The two lessons |
| `src/hands/`, `public/mediapipe/` | The camera in the question box |
| `public/audio/` | The three clips the teacher hears: `dont-understand.mp3`, `question.mp3`, `teacher.mp3`. To change a clip, put a new file with the same name here |

**Rules:** build only what section 1 lists. `main` must always run. Everything except the AI calls and speech must work with Wi-Fi off. Never show an invented result. Credit OpenMoji (CC BY-SA 4.0) in the README and on the last slide.

---

## 8. The people test

It was planned for Thursday 1 p.m. It has not been run yet, and it is the best use of Friday night: impact is 30 of the 100 marks, and the test needs no commit.

Eight hearing adults who have not seen the lesson, six at least. About 12 minutes each.

**Set up**

1. A real AI key in, "Fake model" unticked. Fake runs are not counted.
2. **Sign in on `/teacher`, start "Test lesson", and open `/board` in a separate window. Testers see only `/board`.** "Words on the students' screens" and "Who is watching" are under the three dots. On `/stage` the teacher panel shows the sentence and labels beside the board, so they could read the answers.
3. Choose `test-lesson`, untick "Words on the board", and set "Who is watching" to `hearing_adult`.
4. Press **"Load clean lesson" before each person**, or they get the last person's saved fixes.
5. The keys also work while the board window is in front.

**Say first:** "This tests our app, not you. You will watch a short lesson with no sound and no words. We do not write your name. Is that OK?"

**Then**

1. Show the lesson once. Ask: "Tell me what happened, in order." Tick each of the 5 steps they get.
2. Ask the five questions with picture choices. Shuffle the pictures. Write down the first answer.

| Question | Right | Wrong options | If wrong, they tap |
| --- | --- | --- | --- |
| Where does the seed come from? | cloud | river, bird | step 1, cloud |
| Where does it land? | mountain | tree, sea | step 2, mountain |
| When does it open? | moon | sun, rain | step 3, moon |
| What carries the new seed? | fish | bird, cloud | step 4, fish |
| Where does the seed go from the sea? | cloud | mountain, river | step 5, cloud |

3. For up to two wrong answers, show that step again. They tap the part and press "I don't understand".
4. Ask: "Which picture confused you most?"

**Report counts, never percentages:** questions right out of 40 with eight people (guessing gives about 13), steps retold, and moments fixed first try, second try, or handed to the teacher. Always say they were hearing adults. It does not show that this works for deaf children. Never test the same person twice. If the result is bad, say so and show what we changed.

---

## 9. The demo, about 3 minutes

We do not know the slot length. Before going on stage: press "Load clean lesson", then fix one part in rehearsal so a saved fix exists as a backup. Turn the hotspot on and keep a spare laptop ready.

The judge picks one part. Choosing several parts or the whole drawing goes into the demo only if it has passed `npm run real` and a test by hand (section 2).

| Time | What happens | If it breaks |
| --- | --- | --- |
| 0:00 | Ten silent seconds: the presenter teaches with no sound. Then the Karachi finding | |
| 0:15 | Two Urdu sentences in the `live` lesson. **The words appear while the presenter speaks, and then the drawing.** "Code checks every drawing, and this key takes it off." Press `M` to stop the microphone, then switch to the water cycle. With "Ask me first" ticked there are no captions, and the drawing reaches the teacher first | Use the typed box, or a prepared step |
| 0:45 | **A judge picks one of four rehearsed parts, and says whether the student answers right or wrong.** Open "How the AI decided" and read the log aloud | After 40 seconds of AI waiting it calls the teacher: "That is the stop rule" |
| 1:45 | Wi-Fi off, with the microphone already stopped (if it is on, the student's half says "Connection lost"). Same part: the saved fix appears | Use the part fixed in rehearsal, and say so |
| 2:10 | Impact screen, with one moment the agent could not fix | Say the test was not run |
| 2:35 | "No deaf person has used this yet. That comes first." Then the one-line pitch | |

If there is time after the judge's moment, 15 seconds: "I have a question", "Use your hands", two shapes, "Call the teacher". Only with shapes that worked in that room.

If the slot is 90 seconds: silence (10), the confused moment (60), impact (20).

The demo is the core of the marks: it is where the technology, the design and the idea are seen working. If time runs short, cut slides, not the confused moment.

---

## 10. What we may claim

| Say | Source |
| --- | --- |
| In a small Karachi study, no government schoolteacher of deaf pupils knew Pakistan Sign Language. They used informal signs and had pupils copy from the board | [Oxford Policy Management, 2021](https://www.opml.co.uk/sites/default/files/migrated_bolt_files/opm-sensa-deaf-education-report-es-web.pdf): 15 teachers, government and private |
| The same study says government teachers lack computers and teaching aids, so our pilot brings the laptop and screen | Same |
| 21,746 hearing-impaired students were in Punjab's special education institutes in October 2024 | [Punjab assessment, 2025](https://sed.punjab.gov.pk/system/files/Final%20Report%20Institutional%20and%20Capacity%20Assessment%20of%20Special%20Education%20Institutions%20in%20Punjab-Formated%20Version%204-4-25.pdf) |
| Trido inspired us | [Google, 2026](https://blog.google/innovation-and-ai/technology/developers-tools/winning-entries-gemma-4-good-challenge/) |

**Never say:** that the teacher approves everything the class sees (that is true only with "Ask me first" ticked), that a deaf person tested it, that a student "understood" (say "picked the right pictures"), that deaf children are visual learners, that our hand shapes are Pakistan Sign Language or sign language translation, that signing back is new, or that the 21,746 students are in 46 schools (they are spread across all the institutes).

**Say it ourselves:** it does not replace sign language or trained teachers. By default no person approves a drawing or an explanation before the class sees it: code checks it, the teacher can take it off, and "Ask me first" brings the approval back. A picture made by the AI is checked for safety by code, not for whether it is right, so a person must look at it. Speech and captions are in Urdu or English, one at a time, need internet, and can be wrong: Chrome makes the text, not our AI. With "Ask me first" unticked, everything the teacher says near the microphone reaches the students at once. It is a prototype, and we would confirm the AI provider and privacy before any pilot with children.

**Path to use (a proposal, nobody has agreed):** deaf adults and teachers of the deaf review it first, then one class for 6 to 8 weeks with our kit, then about five classes sharing lesson files.
