# Dekho Class: the plan

Updated Thursday 24 December 2026, noon. This is the only plan. If another document disagrees, this one wins.

**The product:** A teacher speaks Urdu and the lesson draws itself. When a deaf student points at a part they did not understand, an AI agent explains it another way, checks with picture questions, and calls the teacher if that fails.

**The unit everything serves:** one *confused moment*. If a task does not help start, fix, count or save a confused moment, do not do it.

| Deadline | When |
| --- | --- |
| Aim to have every feature built | Thu 24 Dec, midnight |
| Spare time to finish, fix and rehearse | Fri 25 Dec, morning |
| Our last commit | Fri 25 Dec, 1 p.m. |
| Code lock: later commits are not accepted | Fri 25 Dec, 2 p.m. |
| Presentation and demo to university mentors. Top 10 go through | Fri 25 Dec, evening |
| Final before professional judges | Sat 26 Dec |

---

## 1. Where we are

Checked on a fresh copy of the repo on Thursday at 11:30 a.m. The last commit was Wednesday at about 7 p.m.

| # | What | Status | What is left |
| --- | --- | --- | --- |
| 1 | Board and the teacher's key | **Works** | Nothing |
| 2 | Confused moment with the agent | **Works with the fake model** | Never run with a real Gemini key, as far as we know. Then finish 5 real runs |
| 3 | Limits that stop the agent | **Works**, each has a test | Nothing |
| 4 | Sentence to drawing | **Built, not proven** | Try 8 real sentences. 6 must be correct, judged by someone who did not write the prompt |
| 5 | Urdu speech | **Built, not proven** | Try a real voice in Chrome |
| 6 | Offline replay and saved fixes | **Built, not proven** | Turn Wi-Fi off, restart Chrome, replay |
| 7 | Impact screen | **Works** | Needs real runs. Fake-model runs are not counted |
| 8 | Download and open a lesson file | **Still to build** | Saved on laptop A, opened on laptop B with Wi-Fi off, saved fixes included. The "scalable" claim depends on it |
| 9 | Two signs | **Still to build** | 8 of 10 correct in daylight, for the person who recorded them (section 6) |
| 10 | `everyday_example` way of explaining | **Still to build** | The agent can offer a teapot or a wet shirt to explain vapour. Both are already in the lesson file |
| 11 | Three Urdu clips for the teacher | **Still to record** | The app beeps for now. File names are in section 7 |
| 12 | Urdu on buttons, questions and lessons | **Still to check** | One of us reads it all once |
| 13 | Class with students' own devices: teacher sign in, class code, let in, private help, a line | **Built, not proven** | Try it with two real devices on a hotspot. `/stage` on one laptop stays as the backup |

All 28 automatic tests pass. That does not prove the demo works with real AI.

**Nothing is dropped.** We have all of Thursday and Friday morning. If something is not working later, the team decides then whether to skip it. Until signs pass their test, the two buttons are the input, and they stay on the board either way.

---

## 2. What to do next, in order

**Thursday**

1. Put the Gemini key in `.env` and finish one real confused moment.
2. People test at 1 p.m. (section 8). **Use separate windows, not `/stage`.**
3. Fix the three biggest problems the test shows.
4. Try 8 real sentences and a real voice.
5. Build "Download lesson" and "Open lesson".
6. Build signs on their own page, then test them.
7. Build `everyday_example`.
8. Record the three clips. Check all the Urdu.
9. Check offline: Wi-Fi off, Chrome restarted.
10. Write the slides and rehearse once with a timer.

One person can record clips, check the Urdu and write slides while Claude Code builds.

The mentors also review us today. We do not know the time yet.

**Friday**

1. Morning: finish anything left, fix problems, and rehearse three times. Film a backup demo and label it "recorded".
2. Check that a fresh copy from GitHub runs on a second laptop.
3. Make sure the judges can open the repo.
4. 1 p.m.: last commit.
5. Rehearse again, then present in the evening.
6. If we go through: make Saturday's slides on scale, problems and solutions.

### When to stop and decide

Nothing is cut automatically. At these times we look at what works and decide together.

- **Thu 6 p.m.:** is the agent reliable with real Gemini?
- **Thu midnight:** what is still unfinished, and is it worth Friday morning?
- **Fri 11 a.m.:** if something still does not work, do we hide it so the demo is safe?
- **Always keep:** the model's decision, the log, the limits, the teacher's key, the impact screen.

---

## 3. Locked decisions

| Topic | Decision |
| --- | --- |
| App | One web app in Chrome on one laptop: Vite, React, TypeScript and a small Express server |
| Screens | `/stage` shows the board and the teacher side by side, for the demo. `/board` and `/teacher` also open as separate windows |
| Class devices | Optional. The teacher signs in and starts a class on her laptop, and students join with a code. No cloud, no database, no student accounts. Names are not saved |
| Who taps | The student sits at the laptop, or uses their own device in a class. The projector copies it, because a projector cannot be tapped |
| Input | Two buttons always work: "I don't understand" and "I have a question". Two signs do the same job once they pass their test |
| Speech | Chrome speech recognition in Urdu. A typed box does the same job |
| AI | Gemini, called only by our server. The model name is in `.env`. Default: `gemini-3.1-flash-lite` |
| Drawing | The AI picks a picture name and a grid square. It never chooses coordinates |
| Agent content | The agent may only reuse pictures the teacher already approved. It cannot add facts |
| Lessons | One real lesson (water cycle) and one invented test lesson. The `live` lesson is for new sentences |
| Who codes | One Claude Code session builds, on one laptop. All commits so far are by Unnus Usmani. No seats |

**Not building (unchanged from the first plan):** PDF or Word notes, a third topic such as plant growth, student accounts, cloud hosting, a personal mode, a mobile app, quizzes, offline speech, our own model, sign language translation, a signing character, close-up zoom, a judge inventing a sign, reuse of drawings between lessons, a "prepare at home" screen.

---

## 4. How it works

### Teaching

1. The teacher speaks or types one sentence. AI returns a scene, or "no picture yet".
2. Code checks the scene. The teacher sees it first, beside her own sentence.
3. Her key sends it to the board or rejects it.
4. Every part on the board has a number, and the two buttons are always visible.

| Key | What it does |
| --- | --- |
| `Enter` | Show the step to the class, or approve what the AI proposes |
| `Backspace` | Take the step off the board, or reject |
| `N` / `P` | Next or previous step, in the teacher's preview only |
| `T` | The teacher takes over. The agent stops at once |
| `M` | Microphone on or off |

### A confused moment

1. The student taps a part, then presses "I don't understand" or signs it. "I have a question" goes straight to the teacher, with no AI.
2. If this part has a saved fix, that is offered first. It counts as try 1.
3. Otherwise the agent starts. It asks one question about the step before, or explains now.
4. The teacher approves each explanation before the student sees it.
5. Code then asks **two new picture questions. Both must be right to count as fixed.**
6. Fixed: the explanation is saved on that part. Not fixed after two tries: the teacher is called, with a reason.

With three pictures each and two tries, guessing alone would succeed about 21% of the time. The impact screen says so.

### Checks on every AI drawing

- **Rejected:** unknown picture, a grid square used twice, more than 5 parts, an arrow to a missing part, a label longer than 3 words.
- **Teacher is warned:** the sentence says up but a part falls, says down but a part rises, or contains a word for "not".

---

## 5. The agent

**Goal:** get this student to pick the right pictures for the part they tapped, using at most two teacher-approved explanations. If that is unlikely, hand over early and say why.

The model decides. Code runs the tools, asks the questions, applies the limits, saves the fix and writes the log.

| Tool | What it does |
| --- | --- |
| `probe_student` | Asks one picture question about the step before |
| `propose_fix` | Chooses a way to explain. The teacher approves it, the student sees it, then answers two questions. The model is told the exact wrong picture |
| `call_teacher` | Hands over with a reason |

| Way to explain | Status |
| --- | --- |
| `replay_slower`: the same scene, slower, with the part highlighted | Built |
| `go_back_one_step`: the step before, then this one | Built |
| `smaller_steps`: the scene built up in 2 or 3 frames | Built |
| `everyday_example`: an approved example from daily life, then this scene. Offered only when an example in the lesson file lists this part in `helpsWith` | Still to build |

| Limit | Value |
| --- | --- |
| Explanations shown to the student | 2 |
| AI calls in one moment | 6 |
| Failed checks in a row | 2 |
| Teacher rejections | 2 |
| One AI call | 8 seconds |
| Total time waiting for AI | 90 seconds, or 40 on `/stage` |
| `T` key | Stops at once |

When a limit is reached, the teacher is called. After a slow or failed AI call, a saved fix is offered first if there is one.

Every decision needs a reason of 15 words or fewer. Those reasons are the log we read aloud on stage. The agent remembers what was tried on a part, never which child.

**What it may do when:** at the start, all three tools (on step 1 it cannot check the step before, because there is none). After that, only `propose_fix` with a way not used yet, or `call_teacher`.

**Honest line:** turning a sentence into a drawing is one AI call. Only the confused moment is an agent.

---

## 6. Signs

Two signs, meaning the same as the two buttons: "I don't understand" and "I have a question".

1. Build them on a separate page, `/signs`, first. Join them to the board only after they pass.
2. Use MediaPipe HandLandmarker, a free Google tool that turns the webcam picture into dots on the hand. Its files must be served from `public/mediapipe/`, so it works with Wi-Fi off.
3. Use two hand shapes held still. Record each 5 times, plus 5 recordings of "no sign".
4. Move the wrist to zero and scale by hand size, then pick the closest recording.
5. If nothing is close enough, the answer is "not sure" and nothing is sent.
6. Show a score screen with 10 tries. **Pass: 8 of 10 correct in daylight.**
7. On the board, the camera listens for a few seconds only, after the student taps a part.
8. Never save video. Keep only the dots.

Say "the class's own signs". Never call them Pakistan Sign Language.

---

## 7. The code

Repo: https://github.com/dekho-class/dekho-class. The code is the truth for formats, prompts and lessons, so this plan no longer repeats them.

1. Install Node 22 or newer, Git and Chrome.
2. Run `npm install`.
3. Copy `.env.example` to `.env` and put the Gemini key in it. Never commit or share `.env`.
4. Run `npm start` and open `http://localhost:3000/stage`.
5. Run `npm run check` before every commit.

| Where | What |
| --- | --- |
| `server/` | The server, the Gemini call, the drawing prompt |
| `src/agent/` | The agent loop, tools, prompt and tests |
| `src/teacher/`, `src/board/`, `src/impact/` | The three screens |
| `src/drawing/`, `public/pictures/` | Pictures and drawing checks |
| `src/shared/` | Lesson format, picture questions, limits |
| `lessons/` | The two lessons |
| `src/signs/`, `public/mediapipe/` | Signs, still to build |
| `public/audio/` | Put the clips here: `dont-understand.mp3`, `question.mp3`, `teacher.mp3` |

**Rules:** build only what section 1 lists. `main` must always run. Everything except the two AI calls must work with Wi-Fi off. Never show an invented result. Credit OpenMoji (CC BY-SA 4.0) in the README and on the last slide.

---

## 8. The people test, Thursday 1 p.m.

Eight hearing adults who have not seen the lesson, six at least. About 12 minutes each.

**Set up**

1. Real Gemini key in, "Fake model" unticked. Fake runs are not counted.
2. **Open `/board` and `/teacher` in two separate windows. Testers see only `/board`.** On `/stage` the teacher panel shows the sentence and labels beside the board, so they could read the answers.
3. Choose `test-lesson`, untick "Labels", and set the tag to `hearing_adult`.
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

| Time | What happens | If it breaks |
| --- | --- | --- |
| 0:00 | Ten silent seconds: the presenter teaches with no sound. Then the Karachi finding | |
| 0:15 | Two Urdu sentences in the `live` lesson. The drawing reaches the teacher first. "Nothing reaches the class until I press this key." Then switch to the water cycle | Use the typed box, or a prepared step |
| 0:45 | **A judge picks one of four rehearsed parts, and says whether the student answers right or wrong.** Read the log aloud | After 40 seconds of AI waiting it calls the teacher: "That is the stop rule" |
| 1:45 | Wi-Fi off. Same part: the saved fix appears | Use the part fixed in rehearsal, and say so |
| 2:10 | Impact screen, with one moment the agent could not fix | Say the test was not run |
| 2:35 | "No deaf person has used this yet. That comes first." Then the one-line pitch | |

If the slot is 90 seconds: silence (10), the confused moment (60), impact (20).

---

## 10. What we may claim

| Say | Source |
| --- | --- |
| In a small Karachi study, no government schoolteacher of deaf pupils knew Pakistan Sign Language. They used informal signs and had pupils copy from the board | [Oxford Policy Management, 2021](https://www.opml.co.uk/sites/default/files/migrated_bolt_files/opm-sensa-deaf-education-report-es-web.pdf): 15 teachers, government and private |
| The same study says government teachers lack computers and teaching aids, so our pilot brings the laptop and screen | Same |
| 21,746 hearing-impaired students were in Punjab's special education institutes in October 2024 | [Punjab assessment, 2025](https://sed.punjab.gov.pk/system/files/Final%20Report%20Institutional%20and%20Capacity%20Assessment%20of%20Special%20Education%20Institutions%20in%20Punjab-Formated%20Version%204-4-25.pdf) |
| Trido inspired us | [Google, 2026](https://blog.google/innovation-and-ai/technology/developers-tools/winning-entries-gemma-4-good-challenge/) |

**Never say:** that a deaf person tested it, that a student "understood" (say "picked the right pictures"), that deaf children are visual learners, that our signs are Pakistan Sign Language, that signing back is new, or that the 21,746 students are in 46 schools (they are spread across all the institutes).

**Say it ourselves:** it does not replace sign language or trained teachers. New topics need new pictures. Speech is Urdu only and needs internet. It is a prototype, and we would confirm the AI provider and privacy before any pilot with children.

**Path to use (a proposal, nobody has agreed):** deaf adults and teachers of the deaf review it first, then one class for 6 to 8 weeks with our kit, then about five classes sharing lesson files.
