# Dekho Class: final build plan

Locked Wednesday 23 December 2026, 5:35 p.m. This file replaces every earlier plan and review. If another document disagrees, this one wins.

**The product:** A teacher speaks Urdu and the lesson draws itself. When a deaf student points at a part they did not understand, an AI agent explains it another way, checks with picture questions, and calls the teacher if that fails.

**The unit everything serves:** one *confused moment*. If a task does not help start, fix, count or save a confused moment, do not build it.

| Deadline | When |
| --- | --- |
| Idea form | Tonight, Wed 23 Dec |
| No new features | Thu 24 Dec, midnight |
| Our last commit | Fri 25 Dec, 1 p.m. |
| Code lock: later commits are not accepted | Fri 25 Dec, 2 p.m. |

Judged on six criteria, no weights shown: human-centred, innovative use of **agentic AI**, actionable, scalable, responsible (safeguards and human oversight), measurable impact.

---

## 1. Rules for Claude Code

1. Build only what is in section 3. Do not add features, pages, settings or libraries that are not listed. If something seems missing, ask.
2. Work only in your seat's folders (section 5). Changing `src/shared/` needs a message to the team first.
3. Before each push run `npm run check` (types and tests). `main` must always start and run.
4. Commit small and often. Pull with rebase first. Never rewrite history.
5. Never commit a key. `.env` is git-ignored; `.env.example` has empty values.
6. Never put a fake result on screen or in the README. If a number does not exist yet, show "not measured yet".
7. Everything in the lesson must run with Wi-Fi off except the two AI calls. No CDN links, no web fonts from a URL.
8. If an AI call fails or is slow, the app falls back. It never shows a spinner to a student for more than 8 seconds.
9. Test the agent with the fake model first. Real calls are limited each day.
10. Stop and tell the human when a target in section 3 is met, or when you have been stuck for 20 minutes.

---

## 2. Locked decisions

| Topic | Decision |
| --- | --- |
| App | One web app in Chrome on one laptop: Vite, React, TypeScript, small Express server |
| Screen | `/stage` shows the board (left) and the teacher (right) side by side. The projector copies the laptop. **The student sits at the laptop** and uses a mouse or touch, because a projector cannot be tapped |
| Speech | Chrome speech recognition, `ur-PK`. A typed box does the same job when speech fails |
| AI | Gemini through one function, `callModel()`, on the server. The model name comes from `.env`. Start with `gemini-3.1-flash-lite` and check in AI Studio that it is available to you |
| Drawing | SVG scenes on a 4 × 3 grid. **The AI never chooses coordinates.** It picks a picture name and a grid square |
| Drawing is not an agent | Sentence to scene is one AI call. The agent is only for confused moments |
| Agent content | The agent may only reuse pictures the teacher already approved. It cannot add new facts |
| Signs | Two buttons always work. Signs are a side test, decided Thu 10 a.m. |
| Lessons | One real lesson (water cycle) and one invented test lesson. No third topic |
| Saving | IndexedDB on the laptop, plus "Download lesson" and "Open lesson" |

**Not building:** PDF notes, Word notes, plant growth, logins, mobile app, quizzes, offline speech, our own model, sign language translation, signing character, close-up zoom, a judge inventing a sign, reuse of drawings between lessons, "prepare at home" screen.

---

## 3. What must work

Build in this order. A target is done only when the test in the right column passes.

| # | What | Done when |
| --- | --- | --- |
| 1 | **Board and teacher key.** A hand-written lesson shows on the board, one step at a time | `water-cycle.json` plays from start to finish. Nothing appears on the board before the teacher presses Enter |
| 2 | **Confused moment with the agent.** Tap a part, press "I don't understand" | A run ends as `fixed_first`, `fixed_second` or `teacher`, with a readable log. All tests in section 7 pass with the fake model, then 5 real runs finish |
| 3 | **Stops.** Limits live in code | Each limit in section 6 has a test that proves it stops |
| 4 | **Sentence to scene** | 6 of 8 test sentences give a correct scene, judged by someone who did not write the prompt |
| 5 | **Urdu speech** | 8 spoken sentences reach the drawing step. The typed box gives the same result |
| 6 | **Offline** | Wi-Fi off, Chrome restarted: the lesson replays, and a part fixed earlier shows its saved fix |
| 7 | **Impact screen** | `/impact` counts moments by outcome and tag, straight from saved logs |
| 8 | **Lesson file** | Downloaded on laptop A, opened on laptop B with Wi-Fi off, saved fixes included |
| 9 | **Two signs** (only if they pass on Thu 10 a.m.) | 8 of 10 correct in daylight, for the person who recorded them |

---

## 4. How it works

### Teaching

1. The teacher speaks or types one sentence. The server returns a scene, or "no picture yet".
2. Code checks the scene (below). The teacher sees it as a preview beside her own sentence.
3. **Enter** sends it to the board. **Backspace** rejects it, or removes it if already shown.
4. Every part on the board has a large number. Two buttons are always visible: "I don't understand" and "I have a question".

### A confused moment

1. The student taps a part, then presses a button or signs. The board answers "seen" within one second.
2. "I have a question" goes straight to the teacher. No AI.
3. "I don't understand" plays a short Urdu clip for the teacher and shows "Step 2, part 3 needs another go". It never names a child.
4. If this part has a saved fix, show that first (it counts as try 1, and needs the teacher's key). Otherwise start the agent.
5. Agent: ask one question about the step before, or explain now. The teacher approves each explanation.
6. After each explanation, code asks **two new picture questions. Both must be right to count as fixed.** With three pictures each and two tries, guessing alone would succeed about 21% of the time. Show that line on the impact screen.
7. Fixed: save the explanation on that part. Not fixed after two tries: call the teacher with a one-line reason.

The screen says "picked the right pictures", never "understood".

### Keys

`Enter` approve · `Backspace` reject or remove · `T` teacher takes over, stops the agent at once · `N` / `P` next or previous step · `M` microphone on or off.

Ignore keys while a text box has focus. The board window sends its key presses to the teacher window, because on `/stage` either side may have focus.

### Checks on every AI scene

Reject and show the reason if:

- a picture name is not in the library, a grid square is used twice, or there are more than 5 parts
- an arrow points to a part that is not there, or a label is longer than 3 words

Do not reject, but show the teacher a warning, if:

- the sentence has an "up" word (اوپر، اٹھتا، اٹھتی، اٹھتے، اٹھ، چڑھتا، چڑھتی) and no "down" word, but a part falls
- the sentence has a "down" word (گرتا، گرتی، گرتے، برستا، برستی، برستے) and no "up" word, but a part rises
- the sentence contains نہیں or نہ or مت: "This sentence says NOT. Check the picture."

**Match whole words, never parts of words.** گر is inside گرم (hot), so a part-word match would flag our own lesson. Both lesson files must pass with no warnings.

---

## 5. Repository, seats and folders

```
server/index.ts        Express: serves the app, POST /api/draw, POST /api/agent, GET /api/health   (App)
server/model.ts        callModel(), 8 s timeout, daily call counter                                 (Agent)
server/draw.ts         sentence-to-scene prompt and saved answers                                   (Drawing)
src/shared/            contract.ts, checks.ts, messages.ts, limits.ts                               (App, ask first)
src/drawing/           SceneView.tsx, pictures.ts, rules.ts                                         (Drawing)
src/agent/             loop.ts, tools.ts, prompt.ts, fakeModel.ts, loop.test.ts                     (Agent)
src/teacher/           preview, speech, keys, log panel                                             (App)
src/board/             board, question screen, buttons                                              (App)
src/store/             IndexedDB, download, open                                                    (App)
src/impact/            impact screen                                                                (App)
src/signs/             separate page at /signs until it passes                                      (Lead)
public/pictures/       SVG files      public/audio/  Urdu clips      public/mediapipe/  local files
lessons/               water-cycle.json, test-lesson.json                                           (Lead)
```

| Seat | Owns |
| --- | --- |
| **Lead** (presents) | Idea form, lessons, Urdu clips, signs test, people test, slides, script |
| **Agent** | The loop, tools, prompts, limits, log |
| **Drawing** | Pictures, scene drawing, sentence to scene, scene checks |
| **App** | Repo, shared code, both windows, saving, impact screen |

**Packages:** `react react-dom react-router-dom zod idb express @google/genai @mediapipe/tasks-vision @fontsource/noto-nastaliq-urdu`, and for development `vite typescript vitest tsx openmoji @types/node @types/react @types/react-dom @types/express`.

**Scripts:** `npm run dev`, `npm start` (build, then serve everything on `http://localhost:3000`), `npm run check`.

`localhost` keeps the microphone and camera allowed. The server runs on the laptop, so the app still opens with Wi-Fi off.

### Pictures

Copy SVGs from `node_modules/openmoji/color/svg/` into `public/pictures/`. They are licensed CC BY-SA 4.0, so credit OpenMoji in the README and on the last slide.

| Name | OpenMoji file | Name | OpenMoji file |
| --- | --- | --- | --- |
| sun | 2600 | sprout | 1F331 |
| cloud | 2601 | bird | 1F426 |
| mountain | 26F0 | tree | 1F333 |
| sea | 1F30A | teapot | 1FAD6 |
| moon | 1F319 | shirt | 1F455 |
| fish | 1F41F | | |

**Draw four ourselves** in the same thick black outline: `vapour` (three wavy lines), `rain` (drops only, **no cloud**, or the cloud questions give the answer away), `river` (a winding blue band), `seed` (one brown seed).

Each entry in `pictures.ts` has: name, file, Urdu name, one-line English meaning. The drawing prompt gets this list.

---

## 6. The agent

**Goal given to the model:** get this student to pick the right pictures for the part they tapped, using at most two teacher-approved explanations and only what the teacher has already taught. If that is unlikely, hand over early and say why.

The model makes the decisions. Code runs the tools, asks the picture questions, applies the limits, saves the fix and writes the log.

### Three tools

Every call must include `why`, 15 words or fewer. That text is the log.

| Tool | Arguments | What code does | What the model gets back |
| --- | --- | --- | --- |
| `probe_student` | `why` | Asks one picture question about the step before | Which picture was asked for and which was picked |
| `propose_fix` | `why`, `mixUp` (what the student probably confused), `way`, `frames` or `exampleId` | Builds the explanation, checks it, shows the teacher, waits. If approved, plays it on the board and asks two questions | A failed check, a teacher rejection, or both answers including **the exact wrong picture** |
| `call_teacher` | `why` | Ends the run, plays the clip, shows the reason | Nothing |

### Four ways to explain

| `way` | How code builds it | Who writes content |
| --- | --- | --- |
| `replay_slower` | The same scene, slowed down, tapped part highlighted | Code only |
| `go_back_one_step` | The step before, then this step, shared part highlighted. Not offered on step 1 | Code only |
| `smaller_steps` | 2 or 3 frames. The model only lists which existing part ids to show in each frame and which to highlight | Model picks from approved parts |
| `everyday_example` | An example from the lesson's approved list, then this scene. Offered only if one lists this part in `helpsWith` | Model picks an id |

Build the first two first, then `smaller_steps` before the people test. On step 1 only `replay_slower` works until then, so there is no second try there.

### Which tools are offered when

Code sets `allowedFunctionNames` on every turn:

- **Start:** all three. On step 1, leave out `probe_student`, because there is no earlier step.
- **After a probe:** `propose_fix`, `call_teacher`.
- **After a failed check, a rejection or a wrong answer:** `propose_fix` with only the ways not used yet, and `call_teacher`.

### Limits, in `src/shared/limits.ts`

| Limit | Value | When reached |
| --- | --- | --- |
| Explanations shown to the student | 2 | Teacher |
| Model calls in one moment | 6 | Teacher |
| Failed checks in a row | 2 | Teacher |
| Teacher rejections | 2 | Teacher |
| One AI call | 8 seconds | Saved fix if not shown yet, else teacher |
| Total time waiting for AI | 90 seconds in class, 40 on `/stage` | Teacher |
| `T` key | Any time | Stop at once |

Time spent waiting for a person does not count. No internet means the same as a failed call.

### Memory

Before the first call, code adds a short summary of earlier moments on this part: ways tried, wrong pictures picked, teacher rejections. Memory is per part and per class, never per child.

**"Load clean lesson" button:** reloads the original lesson file, so saved fixes and memory are empty. Finished moments are also copied to a separate results store that this button never clears. `/impact` reads the results store.

### Calling Gemini

- Package `@google/genai`, on the server only. The browser runs the loop and sends the message history to `/api/agent`.
- Use `toolConfig.functionCallingConfig.mode = ANY` with `allowedFunctionNames`.
- Return the model's **whole content object** to the browser and send it back unchanged next turn. It can hold a `thoughtSignature` that the next call needs.
- If the model returns several calls, use only the first.
- Check arguments with Zod. A bad argument counts as a failed check.

### Agent prompt

```
You help one deaf pupil in a class whose teacher does not know sign language.
The pupil tapped one part of a drawing and said they did not understand it.

GOAL: get the pupil to pick the right pictures for that part, using at most two explanations.
You decide what to do next. You never speak to the pupil. The teacher approves every explanation.

RULES
- Use only the part ids, steps and examples you are given. Never invent a fact, part or picture.
- First decide: is the problem this part, or the step before it? If you cannot tell, probe.
- When the pupil picks a wrong picture, that picture is your best clue. Say in mixUp what they
  probably confused, and choose the way that fixes that exact mix-up.
- Never repeat a way that failed in this moment. Prefer ways that have not failed here before.
- If nothing useful is left, call the teacher early. Handing over is a good result.
- "why" is one plain English sentence, 15 words or fewer, that a teacher could read.
```

The first user message is JSON: `tappedPart`, `step`, `stepBefore`, `stepAfter`, `memory`, `examples`, `waysAvailable`.

### Sentence-to-scene prompt

```
Turn one Urdu sentence from a primary science lesson into one simple scene.
Return JSON only, matching the schema.

- Use only picture names from the list. If the sentence needs a picture that is not there,
  return canDraw=false and name what is missing. Never use a picture that is only similar.
- Show only what the sentence says. 2 to 4 parts is best, 5 is the most.
- Columns A-D go left to right, rows 1-3 go top to bottom. Sky things in row 1, ground and
  water in row 3. One part per square.
- Keep the id and square of anything already in the previous scene.
- Labels are 1 to 3 Urdu words taken from the sentence.
- Use move only for real movement in the sentence. Vapour rises. Rain falls.
- Add an arrow only for cause or direction.
```

Input: the sentence, the previous scene, the picture list. Output: `{ canDraw, missing?, scene? }`. Make the JSON schema from Zod with `z.toJSONSchema()` and pass it as `responseJsonSchema`. Keep answers on disk by sentence in `server/.cache/` (git-ignored) so repeated tests cost nothing. Show "from cache" in the teacher window, and turn the cache off for the live sentence on stage.

### The log

One line per decision, shown live beside the teacher, saved in the lesson, and read by `/impact`. This example is invented to show the format:

```
00:01 model    probe_student   "Check whether the step before was clear."      picked cloud, wanted sea
00:06 model    propose_fix     "They mixed up cloud and sea. Go back a step."  passed checks
00:11 teacher  approved
00:24 student  2 questions     right, right
00:24 code     fixed_first     saved for this part
```

---

## 7. Agent tests, with the fake model

`fakeModel.ts` returns a scripted list of tool calls. Write these tests before using real calls:

1. Probe, fix, both right: `fixed_first`, and the fix is saved.
2. Fix, one of two right, another way, both right: `fixed_second`.
3. Two tries, still wrong: `teacher`.
4. Teacher rejects once: a different way is offered. Rejects twice: `teacher`.
5. Unknown part id twice: `teacher`.
6. `T` pressed while the model is thinking: stops, and the late answer is ignored.
7. Timeout with a saved fix: the saved fix is shown. Without one: `teacher`.
8. Step 1: `probe_student` is never offered.
9. A way already used is never offered again.
10. Six calls without an ending: `teacher`.
11. Every model line in the log has a `why`.
12. The same question never appears twice in one moment.

---

## 8. Work plan

Hours are guesses. The first real target is **Wed midnight**.

| When | Lead | Agent | Drawing | App |
| --- | --- | --- | --- | --- |
| **Wed 5:35–6:30** | Send the idea form. Message 8 people for Thu 1 p.m. Ask for the mentor time and the slot length | Key and `.env`. Read your limits in AI Studio. One real tool call | Copy 11 pictures, start the 4 of our own | Create the repo, add the appendix files, `/stage`, message channel. **Push by 6:15** |
| **Wed 6:30–9** | Check the Urdu in both lessons. Record 3 clips. Start `/signs` | `fakeModel`, the loop, tests 1 to 6 | `SceneView`: grid, labels, arrows, movement, numbers, "?" for a hidden part | Teacher preview, keys, taps, buttons, question screen |
| **Wed 9–midnight** | Two hand shapes, record at 10. Then run the whole flow and list what breaks | Real model, tests 7 to 12, two ways | **30-minute test: 5 real sentences through `/api/draw`.** Then scene checks | Join everything. Save to IndexedDB. Log panel |
| **Thu 9–1** | Retest signs, decide at 10. Mentors. Question cards and score sheet | Saved fix, memory, `smaller_steps`, limits on `/stage` | Finish sentence to scene, 8 test sentences | **First: "Load clean lesson", labels-off switch, results store.** Then speech and typed box, impact screen |
| **Thu 1–4** | Run the people test, count results | Play the teacher in the test. Fix the top 3 problems | Fix the most confusing pictures | Offline check. Download and open |
| **Thu 4–8** | Slides and script. First timed rehearsal at 7 | Speed, then `everyday_example` | Fix wrong scenes | Demo lesson file with one saved fix. README |
| **Thu 8–midnight** | Two rehearsals | Fixes only | Fixes only | Fixes only |
| **Fri 8–1** | Three rehearsals. Film the backup, label it "recorded" | Fresh copy from GitHub runs on a second laptop | Help test | Fixes. **Last commit 1 p.m.** |
| **Fri 2 p.m. on** | Rehearse, then present in the evening | | | |
| **Fri night** | If we advance: slides for Saturday on scale, problems and solutions | Helps | Helps | Helps |

The mentor session may need all four of us. Plan around it once we know the time.

### Cut points

- **Wed midnight:** the hand-written lesson reaches the board through the teacher's key, and one agent run ends properly. If not, everyone works on that and nothing else.
- **Thu 10 a.m.:** signs pass 8 of 10, or we use buttons only.
- **Thu 1 p.m.:** the agent works on the real screens. If not, Drawing joins Agent and the test uses paper for the questions.
- **Thu 6 p.m.:** if the agent is unreliable, keep only `replay_slower` and `go_back_one_step`.
- **If behind, cut in this order:** signs, `everyday_example`, `smaller_steps`, live speech (keep the typed box), download and open.
- **Never cut:** the model's decision, the log, the limits, the teacher's key, the impact screen.

---

## 9. The people test, Thu 1 p.m.

Eight hearing adults who have not seen the lesson (six at least). Lesson: `test-lesson.json`, an invented story, so nobody can answer from memory. **Sound off, labels off.** About 12 minutes each. Tag every moment `hearing_adult`. **Press "Load clean lesson" before each person**, or they get the last person's saved fixes.

Say first: "This tests our app, not you. You will watch a short lesson with no sound and no words. We do not write your name. Is that OK?"

1. Show the lesson once. Ask: "Tell me what happened, in order." Tick each of the 5 steps they get.
2. Ask the five picture questions. Shuffle the pictures. Write down the first answer.

| Question | Right | Wrong options | If wrong, they tap |
| --- | --- | --- | --- |
| Where does the seed come from? | cloud | river, bird | step 1, cloud |
| Where does it land? | mountain | tree, sea | step 2, mountain |
| When does it open? | moon | sun, rain | step 3, moon |
| What carries the new seed? | fish | bird, cloud | step 4, fish |
| Where does the seed go from the sea? | cloud | mountain, river | step 5, cloud |

3. For up to two wrong answers, they tap that part and press "I don't understand". The real agent runs.
4. Ask: "Which picture confused you most?"

**Report counts, never percentages:** picture questions right out of 40 (guessing gives about 13), steps retold out of 5, and moments fixed on the first try, on the second try, or handed to the teacher. Say who they were: hearing adults. It does not show that this works for deaf children.

Never repeat the test on the same person. If the result is bad, say so and show what we changed.

---

## 10. Demo, about 3 minutes

Slot length is unknown. Before going on stage: press "Load clean lesson" with the demo file, hotspot on, spare laptop ready. After the two live sentences, switch to the prepared water-cycle lesson.

| Time | What happens | If it breaks |
| --- | --- | --- |
| 0:00 | Ten silent seconds: the presenter teaches with no sound. Then the Karachi finding | |
| 0:15 | Two Urdu sentences. The scene appears for the teacher first. "Nothing reaches the class until I press this key." | Typed box, or the prepared step |
| 0:45 | **A judge picks one of four rehearsed parts, and says whether the student answers right or wrong.** Read the log aloud as the agent works | At 40 seconds it calls the teacher: "That is the stop rule" |
| 1:45 | Wi-Fi off. Same part: the saved fix appears. "What worked a minute ago is now part of the lesson." | If that run ended with the teacher, tap the one part whose fix is already saved in the clean demo file, and say it was saved in rehearsal |
| 2:10 | Impact screen, with one moment the agent could not fix | Say the test was not run |
| 2:35 | "No deaf person has used this yet. That comes first." Then the one-line pitch | |

If the slot is 90 seconds: silence (10), the confused moment (60), impact (20).

---

## 11. What we may claim

| Say | Source |
| --- | --- |
| In a small Karachi study, no government schoolteacher of deaf pupils knew Pakistan Sign Language. They used informal signs and had pupils copy from the board. | [Oxford Policy Management, 2021](https://www.opml.co.uk/sites/default/files/migrated_bolt_files/opm-sensa-deaf-education-report-es-web.pdf): 15 teachers, government and private |
| The same study says government teachers lack computers and teaching aids, so our pilot brings the laptop and screen | Same |
| 21,746 hearing-impaired students were in Punjab's special education institutes in October 2024 | [Punjab assessment, 2025](https://sed.punjab.gov.pk/system/files/Final%20Report%20Institutional%20and%20Capacity%20Assessment%20of%20Special%20Education%20Institutions%20in%20Punjab-Formated%20Version%204-4-25.pdf) |
| Trido inspired us | [Google, 2026](https://blog.google/innovation-and-ai/technology/developers-tools/winning-entries-gemma-4-good-challenge/) |

**Never say:** that a deaf person tested it, that our signs are Pakistan Sign Language, that signing back is new, that deaf children are visual learners, that a student "understood", or that 21,746 students attend 46 schools (they are spread across all the institutes).

**Limits we say ourselves:** it does not replace sign language or trained teachers. New topics need new pictures. Speech is Urdu only. It is a prototype, and we would confirm the AI provider and privacy before any pilot with children.

**Path to use (a proposal, nobody has agreed):** deaf adults and teachers of the deaf review it first, then one class for 6 to 8 weeks with our kit, then about five classes sharing lesson files.

---

## 12. Idea form text, send tonight

- **Name and one line:** Dekho Class. A teacher speaks Urdu and the lesson draws itself; when a deaf student points at a part they did not understand, an AI agent explains it another way, checks, and calls the teacher if that fails.
- **Problem:** In a small Karachi study, no government schoolteacher of deaf pupils knew Pakistan Sign Language. Teachers used informal signs, wrote lessons on the board, and pupils copied them.
- **Solution:** Each spoken sentence becomes a moving, labelled drawing, which the teacher approves before the class sees it. A student taps the part they did not understand and presses a button or signs. An AI agent decides how to help: it can check the step before, choose another way to explain, and ask the teacher to approve it. It checks with picture questions and hands over to the teacher after two tries. The explanation that worked is saved in the lesson, which replays without internet.
- **What is new:** The agent works on the exact part a deaf student points at, decides its own next step, shows its reasons, and stops by rule. We did not find another tool that does this in Urdu.
- **Scale and impact:** A lesson is one small file carrying every approved drawing and every explanation that worked, so it moves between teachers without internet. New topics need new pictures, not new code. We count confused moments: fixed on the first try, on the second, or handed to the teacher.

---

## 13. First prompt for each Claude Code session

App goes first and pushes by 6:15. The others pull, then start.

**App**
```
Read PLAN.md fully. You are the App seat. Create the project from sections 2 and 5. Copy the
appendix files exactly into src/shared/ and lessons/. Set up /stage with /board and /teacher in
two same-origin iframes joined by the BroadcastChannel in messages.ts. The teacher window owns all
state. Add a plain placeholder SceneView, stubs for the other seats' folders, and npm run check.
Stop when water-cycle.json steps through on the board with Enter and N, then push.
```

**Agent**
```
Read PLAN.md fully. You are the Agent seat. Build section 6 in src/agent/ and server/model.ts.
Start with fakeModel.ts and the tests in section 7, with no real API calls. The loop must be a
plain function that takes the model, the teacher's answer and the student's answers as async
callbacks, so it runs without any screen. Build replay_slower and go_back_one_step only for now.
Stop when all 12 tests pass, then we connect Gemini together.
```

**Drawing**
```
Read PLAN.md fully. You are the Drawing seat. Build src/drawing/: pictures.ts, the four pictures of
our own, and SceneView (4x3 grid, Urdu labels in Noto Nastaliq with enough line height, arrows,
movement, part numbers, a tap event, highlight, slow mode, labels off, and one item shown as "?").
Show every scene in both lessons on one /pictures page so we can check them by eye.
Stop there. Then build server/draw.ts and rules.ts from sections 4 and 6.
```

**Lead**
```
Read PLAN.md fully. You are the Lead seat. Build /signs only, separate from the app. Use MediaPipe
HandLandmarker with files served from public/mediapipe. Two hand shapes held still, 5 recordings
each plus 5 of "no sign". Compare by nearest match after moving the wrist to zero and scaling by
hand size. If nothing is close enough, answer "not sure". Show a 10-try score screen.
Never save video. Stop when the score screen works.
```

---

## Appendix: tested files

Copy these exactly. The formats, both lessons and the question builder passed type checks and tests on 23 December: every part in both lessons has enough different questions for a probe and two tries. The Urdu still needs a check by one of us.

### `src/shared/contract.ts`

```ts
import { z } from "zod";

// Board is a grid: columns A-D (left to right), rows 1-3 (top to bottom).
export const Slot = z.enum(["A1","B1","C1","D1","A2","B2","C2","D2","A3","B3","C3","D3"]);
export const Move = z.enum(["none","rise","fall","left","right","grow","shrink","pulse"]);
export const Way  = z.enum(["replay_slower","go_back_one_step","smaller_steps","everyday_example"]);

export const Item = z.object({
  id: z.string(),            // unique inside its scene; keep the same id for the same thing across steps
  pic: z.string(),           // must be a key in src/drawing/pictures.ts
  slot: Slot,
  label: z.string(),         // Urdu, 1-3 words
  move: Move.default("none"),
});
export const Arrow = z.object({ from: z.string(), to: z.string() }); // item ids in the same scene
export const Scene = z.object({
  items: z.array(Item).min(1).max(5),
  arrows: z.array(Arrow).max(4).default([]),
  highlight: z.string().optional(), // item id to emphasise
});

export const Fix = z.object({
  way: Way,
  frames: z.array(Scene).min(1).max(3), // shown one after another
  slow: z.boolean().default(false),
});
export const SavedFix = z.object({ fix: Fix, worked: z.number(), tried: z.number() });

export const Step = z.object({
  id: z.string(),
  said: z.string(),                       // the teacher's Urdu sentence
  scene: Scene.nullable(),                // null = "no picture yet"
  approved: z.boolean(),
  madeBy: z.enum(["hand","ai"]),
  savedFixes: z.record(z.string(), SavedFix).default({}), // key = item id
});
export const Example = z.object({ id: z.string(), helpsWith: z.array(z.string()), said: z.string(), scene: Scene });

export const LogLine = z.object({
  ms: z.number(),                         // since the moment began
  who: z.enum(["model","code","teacher","student"]),
  action: z.string(),
  why: z.string().optional(),             // required when who = "model"
  result: z.string(),
});
export const Moment = z.object({
  id: z.string(), at: z.string(), stepId: z.string(), itemId: z.string(),
  input: z.enum(["button","sign"]),
  tag: z.enum(["rehearsal","demo","hearing_adult"]),
  tries: z.array(z.object({ way: Way, approved: z.boolean(), questionIds: z.array(z.string()), right: z.array(z.boolean()) })),
  outcome: z.enum(["fixed_first","fixed_second","teacher"]),
  reason: z.string(),
  log: z.array(LogLine),
});
export const Lesson = z.object({
  schemaVersion: z.literal(1),
  id: z.string(), title: z.string(),
  steps: z.array(Step), examples: z.array(Example).default([]), moments: z.array(Moment).default([]),
});

export type Item = z.infer<typeof Item>;   export type Scene = z.infer<typeof Scene>;
export type Step = z.infer<typeof Step>;   export type Fix = z.infer<typeof Fix>;
export type Lesson = z.infer<typeof Lesson>; export type Moment = z.infer<typeof Moment>;
export type LogLine = z.infer<typeof LogLine>;
```

### `src/shared/checks.ts`

```ts
import type { Lesson, Scene } from "./contract";

export type Question = {
  id: string;
  kind: "gap" | "next" | "before";
  scene: Scene;                 // shown above the options
  hide?: string;                // gap: draw this item as "?" and hide its label
  options: string[];            // gap: picture names; next/before: step ids
  answer: string;
};
const shuffle = <T,>(a: T[]) => a.map(v => [Math.random(), v] as const).sort((x, y) => x[0] - y[0]).map(x => x[1]);

// Every fair question we can ask about one part, best first. Built by code from approved steps only.
export function questionsFor(lesson: Lesson, stepId: string, itemId: string, allPics: string[]): Question[] {
  const steps = lesson.steps.filter(s => s.approved && s.scene);
  const i = steps.findIndex(s => s.id === stepId);
  const lessonPics = [...new Set(steps.flatMap(s => s.scene!.items.map(x => x.pic)))];

  const gap = (n: number, id: string): Question | null => {
    const scene = steps[n]?.scene; const item = scene?.items.find(x => x.id === id);
    if (!scene || !item) return null;
    const seen = new Set(scene.items.map(x => x.pic));
    const near = shuffle(lessonPics.filter(p => !seen.has(p)));
    const far  = shuffle(allPics.filter(p => !seen.has(p) && !near.includes(p)));
    const wrong = [...near, ...far].slice(0, 2);
    return wrong.length < 2 ? null :
      { id: `gap:${steps[n].id}:${id}`, kind: "gap", scene, hide: id, options: shuffle([item.pic, ...wrong]), answer: item.pic };
  };
  const order = (kind: "next" | "before"): Question | null => {
    const right = steps[kind === "next" ? i + 1 : i - 1]; if (!right) return null;
    const wrong = shuffle(steps.filter(s => s.id !== right.id && s.id !== stepId)).slice(0, 2);
    return wrong.length < 2 ? null :
      { id: `${kind}:${stepId}`, kind, scene: steps[i].scene!, options: shuffle([right.id, ...wrong.map(s => s.id)]), answer: right.id };
  };
  const others = steps[i].scene!.items.filter(x => x.id !== itemId).map(x => gap(i, x.id));
  const nearby = [i + 1, i - 1].flatMap(n => (steps[n]?.scene?.items ?? []).map(x => gap(n, x.id)));
  return [gap(i, itemId), order("next"), order("before"), ...others, ...nearby].filter((q): q is Question => !!q);
}

// Two unused questions per try. "Fixed" needs both right. used = ids already asked in this moment, probe included.
export const pickTwo = (all: Question[], used: string[]) => all.filter(q => !used.includes(q.id)).slice(0, 2);
```

### `src/shared/messages.ts`

```ts
import type { Scene } from "./contract";
import type { Question } from "./checks";

// One BroadcastChannel named "dekho". The teacher window owns all state. The board only draws it and sends events.
export type BoardState = {
  view: "blank" | "scene" | "question" | "thinking" | "teacher_coming";
  stepId?: string;
  scene?: Scene;
  slow?: boolean;
  question?: Question;
  stepScenes?: Record<string, Scene>; // thumbnails for next/before questions
  showLabels: boolean;                // off during the impact test
  ack?: "seen" | "not_sure";          // the board always answers a tap or sign
};
export type Msg =
  | { t: "hello" }                                                   // board opened, please send state
  | { t: "state"; state: BoardState }                                // teacher -> board
  | { t: "key"; key: string }                                        // keys pressed while the board has focus
  | { t: "tap"; itemId: string }                                     // student chose a part
  | { t: "ask"; meaning: "dont_understand" | "question"; input: "button" | "sign" }
  | { t: "answer"; questionId: string; choice: string };
```

### `lessons/water-cycle.json`

```json
{
  "schemaVersion": 1,
  "id": "water-cycle",
  "title": "پانی کا چکر",
  "steps": [
    { "id": "s1", "said": "سورج سمندر کے پانی کو گرم کرتا ہے", "approved": true, "madeBy": "hand",
      "scene": { "items": [
        { "id": "sun", "pic": "sun", "slot": "B1", "label": "سورج", "move": "pulse" },
        { "id": "sea", "pic": "sea", "slot": "B3", "label": "سمندر" } ],
        "arrows": [ { "from": "sun", "to": "sea" } ] } },
    { "id": "s2", "said": "گرم پانی بھاپ بن کر اوپر اٹھتا ہے", "approved": true, "madeBy": "hand",
      "scene": { "items": [
        { "id": "sun", "pic": "sun", "slot": "A1", "label": "سورج" },
        { "id": "vapour", "pic": "vapour", "slot": "B2", "label": "بھاپ", "move": "rise" },
        { "id": "sea", "pic": "sea", "slot": "B3", "label": "سمندر" } ],
        "arrows": [ { "from": "sea", "to": "vapour" } ] } },
    { "id": "s3", "said": "اوپر بھاپ ٹھنڈی ہو کر بادل بن جاتی ہے", "approved": true, "madeBy": "hand",
      "scene": { "items": [
        { "id": "vapour", "pic": "vapour", "slot": "B2", "label": "بھاپ", "move": "rise" },
        { "id": "cloud", "pic": "cloud", "slot": "C1", "label": "بادل", "move": "grow" } ],
        "arrows": [ { "from": "vapour", "to": "cloud" } ] } },
    { "id": "s4", "said": "بادل سے پہاڑ پر بارش برستی ہے", "approved": true, "madeBy": "hand",
      "scene": { "items": [
        { "id": "cloud", "pic": "cloud", "slot": "C1", "label": "بادل" },
        { "id": "rain", "pic": "rain", "slot": "C2", "label": "بارش", "move": "fall" },
        { "id": "mountain", "pic": "mountain", "slot": "C3", "label": "پہاڑ" } ],
        "arrows": [ { "from": "cloud", "to": "rain" } ] } },
    { "id": "s5", "said": "بارش کا پانی دریا سے ہو کر واپس سمندر میں جاتا ہے", "approved": true, "madeBy": "hand",
      "scene": { "items": [
        { "id": "mountain", "pic": "mountain", "slot": "D2", "label": "پہاڑ" },
        { "id": "river", "pic": "river", "slot": "C3", "label": "دریا", "move": "left" },
        { "id": "sea", "pic": "sea", "slot": "A3", "label": "سمندر" } ],
        "arrows": [ { "from": "mountain", "to": "river" }, { "from": "river", "to": "sea" } ] } }
  ],
  "examples": [
    { "id": "teapot", "helpsWith": ["vapour"], "said": "چائے دانی سے بھاپ نکلتی ہے",
      "scene": { "items": [
        { "id": "teapot", "pic": "teapot", "slot": "B3", "label": "چائے دانی" },
        { "id": "vapour", "pic": "vapour", "slot": "B2", "label": "بھاپ", "move": "rise" } ],
        "arrows": [ { "from": "teapot", "to": "vapour" } ] } },
    { "id": "wet_shirt", "helpsWith": ["vapour", "sun"], "said": "دھوپ میں گیلے کپڑے سوکھ جاتے ہیں",
      "scene": { "items": [
        { "id": "sun", "pic": "sun", "slot": "A1", "label": "دھوپ", "move": "pulse" },
        { "id": "shirt", "pic": "shirt", "slot": "B3", "label": "گیلے کپڑے" },
        { "id": "vapour", "pic": "vapour", "slot": "B2", "label": "بھاپ", "move": "rise" } ],
        "arrows": [ { "from": "sun", "to": "shirt" } ] } }
  ]
}
```

### `lessons/test-lesson.json`

```json
{
  "schemaVersion": 1,
  "id": "test-lesson",
  "title": "انوکھا بیج",
  "steps": [
    { "id": "t1", "said": "بادل سے ایک بیج گرتا ہے", "approved": true, "madeBy": "hand",
      "scene": { "items": [
        { "id": "cloud", "pic": "cloud", "slot": "B1", "label": "بادل" },
        { "id": "seed", "pic": "seed", "slot": "B2", "label": "بیج", "move": "fall" } ],
        "arrows": [ { "from": "cloud", "to": "seed" } ] } },
    { "id": "t2", "said": "بیج پہاڑ پر گرتا ہے", "approved": true, "madeBy": "hand",
      "scene": { "items": [
        { "id": "seed", "pic": "seed", "slot": "B2", "label": "بیج", "move": "fall" },
        { "id": "mountain", "pic": "mountain", "slot": "B3", "label": "پہاڑ" } ],
        "arrows": [ { "from": "seed", "to": "mountain" } ] } },
    { "id": "t3", "said": "رات کو چاند کے نیچے پودا نکلتا ہے", "approved": true, "madeBy": "hand",
      "scene": { "items": [
        { "id": "moon", "pic": "moon", "slot": "C1", "label": "چاند", "move": "pulse" },
        { "id": "sprout", "pic": "sprout", "slot": "B3", "label": "پودا", "move": "grow" } ] } },
    { "id": "t4", "said": "مچھلی نیا بیج دریا میں لے جاتی ہے", "approved": true, "madeBy": "hand",
      "scene": { "items": [
        { "id": "fish", "pic": "fish", "slot": "B2", "label": "مچھلی", "move": "right" },
        { "id": "seed", "pic": "seed", "slot": "C2", "label": "بیج", "move": "right" },
        { "id": "river", "pic": "river", "slot": "C3", "label": "دریا" } ] } },
    { "id": "t5", "said": "سمندر سے بیج اٹھ کر بادل میں جاتا ہے", "approved": true, "madeBy": "hand",
      "scene": { "items": [
        { "id": "sea", "pic": "sea", "slot": "C3", "label": "سمندر" },
        { "id": "seed", "pic": "seed", "slot": "C2", "label": "بیج", "move": "rise" },
        { "id": "cloud", "pic": "cloud", "slot": "C1", "label": "بادل" } ],
        "arrows": [ { "from": "sea", "to": "seed" }, { "from": "seed", "to": "cloud" } ] } }
  ]
}
```
