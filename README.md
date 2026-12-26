![Dekho Class. A deaf child can be in the room but not in the lesson. The teacher speaks, the lesson draws itself, and when a student is lost, an AI agent explains it another way, and checks.](docs/hero.png)

**Dekho Class turns a teacher's voice into one lesson that the whole class can follow.** *Dekho* means "look" in Urdu.

She teaches as she always does. Her words appear on the student's screen, and the lesson draws itself. When a deaf student points at the part that is not clear, an AI agent explains it another way, checks with a question, and calls the teacher if that does not work.

[See it](#see-it-in-30-seconds) · [Why](#the-problem) · [The agent](#why-this-is-an-agent) · [How it is built](#how-it-is-built) · [What we measured](#what-we-measured) · [Run it](#run-it)

## See it in 30 seconds

![The demo in eleven pictures: the words appear, the lesson draws itself, the student points at the steam, the agent explains it with a teapot, a wrong answer leads to a different explanation, and two right answers end it.](docs/demo.gif)

*Taken by a script, with made-up speech and sample names. The first two drawings, both explanations in words and the reasons are what Claude really answered in our run on 26 December at 3:10 a.m., played again. The pictures of the help part are from our ready lesson. The notes are sample text.*

## The problem

A student who cannot hear loses the lesson at one point, and has no easy way to show the teacher which one.

- **21,746** hearing-impaired students were in Punjab's special education institutes in October 2024 ([Punjab assessment, 2025](https://sed.punjab.gov.pk/system/files/Final%20Report%20Institutional%20and%20Capacity%20Assessment%20of%20Special%20Education%20Institutions%20in%20Punjab-Formated%20Version%204-4-25.pdf)).
- In a small study of 15 teachers in Karachi, the government teachers of deaf pupils had **no formal knowledge of Pakistan Sign Language**, and pupils copied the lesson from the board ([Oxford Policy Management, 2021](https://www.opml.co.uk/sites/default/files/migrated_bolt_files/opm-sensa-deaf-education-report-es-web.pdf)).

Captions show every word, but not what a word means. A drawing helps, until it is the drawing that is not clear. **So we start from the exact part a student points at.**

It is for deaf and hard of hearing students whose teacher does not know sign language, in special schools and in ordinary schools.

## What each person gets

| The teacher | The student | After the lesson |
| --- | --- | --- |
| Presses the microphone once and teaches, in Urdu or English | Reads her words live, and sees each drawing as it is made | Notes for every student, in Word and on their own page |
| Sees who wants to join, by name and roll number, and lets them in | Points at one part, several parts, a sentence or a word | A summary, key words, and what each drawing shows |
| Sees what the AI decides, and why. One key stops it | Moves on when ready, and can go back to the explanation | When words were not clear, the explanation that helped stands in that student's own notes |
| Corrects a word that was heard wrong, adds her own picture, and teaches the app her class's own signs | Asks a question in writing, with one of seven hand shapes, or with a sign of their own class | A lesson file that opens on another laptop, with no internet |

The whole page is in Urdu or in English. Each person chooses.

![Two pages of the notes as a Word file: a title, a summary and key words with their meanings, then each drawing with an explanation beside it.](docs/notes.png)

*The notes as a Word file. Sample text.*

**A class teaches the app its own signs.** In the Karachi study, government teachers and their pupils used informal signs. Here the teacher writes what a sign means, and students show it to the camera three times. After that, a student holds it up in a lesson and the words are written into their question.

![The page "Signs of this class" with three signs, each drawn as a hand with its meaning in Urdu: speak slowly, write it on the board, give an example.](docs/signs.png)

*Three signs: "speak slowly", "write it on the board", "give an example". One hand, held still, on the teacher's laptop. Only points on the hand are saved, never a picture. These are the class's own signs, not Pakistan Sign Language.*

## Why this is an agent

Turning a sentence into a drawing is one AI call. **The agent is the part that helps a student who is lost.** It has a goal: this student picks the right pictures for the part they pointed at. It chooses its own next step, sees how it went, and changes its plan.

```mermaid
flowchart TD
  A(["A student points at a part:<br/>I don't understand"]) --> B{"The AI decides"}
  B -->|"is the problem earlier?"| C["Asks about the step before"]
  C --> B
  B -->|"explains"| D["An example from home, the same again slowly,<br/>one step back, or bit by bit.<br/>Pictures, with a few simple words"]
  B -->|"nothing useful is left"| T(["The teacher"])
  D --> E["The student is ready: two new picture questions"]
  E -->|"both right"| F(["Saved for next time"])
  E -->|"wrong: this exact mistake goes back to the AI"| B
  E -->|"wrong twice"| T
  classDef ai fill:#0e5a5c,stroke:#0a2e33,color:#fff
  classDef student fill:#fff0c9,stroke:#b87a00,color:#0a2e33
  classDef good fill:#dcefdc,stroke:#2c7a3a,color:#0a2e33
  classDef person fill:#a8432a,stroke:#6f2817,color:#fff
  class B,C,D ai
  class A,E student
  class F good
  class T person
```

**One real moment**, from our run with Claude on 26 December. A script played the student.

| What happens | In the real run |
| --- | --- |
| The student points at | بھاپ (vapour) |
| **The AI decides** | *"Pupil tapped vapour; likely does not know what vapour is, so use a home example."* |
| It explains | یہ بھاپ ہے۔ جب پانی گرم ہوتا ہے تو وہ بھاپ بن کر اوپر اٹھتا ہے، جیسے چائے دانی سے نکلنے والی بھاپ۔<br/>*This is vapour. When water gets hot, it becomes vapour and rises, like the vapour from a teapot.* |
| The student picks | the mountain. Wrong |
| **The AI changes its plan** | *"Pupil picked mountain for vapour; show the sea-to-vapour link again."* |
| It explains again | یہاں بھاپ کو دیکھیں۔ سورج سمندر کے پانی کو گرم کرتا ہے، اور پھر سمندر سے بھاپ اوپر اٹھتی ہے۔ بھاپ پہاڑ نہیں ہے۔<br/>*Look at the vapour. The sun heats the sea, and then vapour rises from it. Vapour is not a mountain.* |
| The student picks | both pictures right. The explanation is saved for that part |

The teacher sees this while it happens:

![The teacher's page: on the right, the steps of the agent, its reasons, the words the student read, and that the student answered right.](docs/agent.png)

**Code sets the limits, not the AI:** two explanations, six AI calls and eight seconds for each call, then a person. Every rule has a test ([`src/agent/loop.ts`](src/agent/loop.ts), [`src/shared/limits.ts`](src/shared/limits.ts)).

A second agent does the same for words, when a student marks a sentence that has no drawing ([`src/agent/textAgent.ts`](src/agent/textAgent.ts)).

## How it is built

```mermaid
flowchart LR
  P["Students<br/>phone, tablet or a tab"] <-->|"class Wi-Fi"| S
  T["The teacher<br/>Chrome"] <--> S["Small server<br/>on her laptop"]
  S <-->|"sentence, lesson,<br/>picture answers"| AI["Claude"]
  T -->|"voice"| G["Chrome's<br/>speech service"]
  S --- D[("Classes, students, notes<br/>only on this laptop")]
  classDef ours fill:#0e5a5c,stroke:#0a2e33,color:#fff
  classDef people fill:#fff0c9,stroke:#b87a00,color:#0a2e33
  classDef online fill:#e4f1ee,stroke:#6c8c88,color:#0a2e33
  class S,D ours
  class P,T people
  class AI,G online
```

| Part | What we use | Why this one |
| --- | --- | --- |
| Live AI | Claude Haiku 5.5 | A class cannot wait. It must answer within 8 seconds |
| New pictures | Claude Opus 5.6 | Slower and stronger. It draws a picture once, then the picture is kept |
| Checks on the AI | Zod and our own rules | An answer that fails a check never reaches a student |
| Pictures | 333 in the library, mostly OpenMoji | The same thing always looks the same, with no internet |
| Speech and live words | Chrome | Built in, and the words show while she still speaks |
| Hand shapes | MediaPipe, on the laptop. Our own code compares a hand with the class's signs | No internet, and the camera picture stays there |
| Screens | React, TypeScript, Vite | One app for the teacher, the students and the projector |
| Server | Node, Express, WebSockets | It keeps the AI key secret. Nothing to host and no database to pay for |

**The AI never draws freely on the board.** It picks a picture and a square, and code places them, finds a clear way for each arrow and checks the rest. That is why a drawing takes seconds and stays readable.

## When the AI is wrong

| What can go wrong | What stops it |
| --- | --- |
| A drawing does not fit the sentence | Code checks it first. The teacher takes it off with one key, or approves everything first with one switch, "Ask me first" |
| An explanation says something else than the teacher | Code checks the language, every "not" and, for words, every number. It cannot check that the rest is true, so the teacher sees each text and can stop the agent |
| The AI does not help | After two explanations a person is called |
| The AI or the internet is down | Prepared lessons, saved explanations and notes still work |
| Speech is heard wrong | "Fix words" corrects the sentence in its place |

**Privacy.** Names, roll numbers and notes stay on the teacher's laptop. PINs are saved as salted hashes. The names and roll numbers of the accounts never go to the AI. No sound, no camera picture and no written question is saved. Students' devices never talk to the AI. Her voice goes to Chrome's speech service, and the sentence, the lesson and the picture answers go to Claude. While the camera is on, Google's hand library sends Google a tiny usage message, with no picture in it.

## What we measured

`npm run real` with Claude, on 26 December at 3:10 a.m. A script played the student and the teacher.

| What | Result |
| --- | --- |
| "I don't understand" on a drawing | **6 of 6** moments ended as planned |
| "I don't understand" on words | **5 of 5** |
| Urdu sentences to drawings | **11 of 12.** The twelfth was drawn right, but our test was out of date |
| Slowest of 41 live answers | **4.7 seconds.** None failed |
| Cost of the whole run | **about 4 US cents** |
| Automatic tests | **142**, all passing |

The class's own signs were tried on photos of real hands, by 218 students in Ankara: with five signs, each learned from three people, the app read 96% right when other people showed them, was not sure in 4%, and was wrong in 0.3%. A dark or distant hand is read much less often. On 26 December one of us also tried it by hand, in front of a real camera, and it worked. We kept no count of that.

**What this does not show:** that it helps a deaf child. No deaf person has used it yet, and that comes first. We say a student "picked the right pictures", because that is all a picture question can tell. With two tries, guessing alone would succeed about 21% of the time, and the app says so.

The full record, with every mistake we found: [docs/RESULTS.md](docs/RESULTS.md).

## Built, and planned

| Works today | Built, needs more real use | Planned |
| --- | --- | --- |
| Sentence to drawing, both agents, limits and log | Urdu by voice: tried in short lessons, and Chrome hears some words wrong | A review by deaf adults and teachers of the deaf |
| Teacher and student accounts, class PIN, private help | A class on real phones | One class for 6 to 8 weeks, with our own kit |
| Notes in Word and on the page, lesson files | Hand shapes and signs in the light of a real classroom | Real Pakistan Sign Language, built with deaf signers |
| Saved explanations with no internet, the class's own signs | A second laptop | A shared lesson library between schools |

**How it grows.** Each laptop serves its own class, so a hundred classes do not load one server. What grows is the cost of the AI and the need for people to check shared lessons. The app already counts what a pilot would measure: moments fixed on the first try, on the second try, or by the teacher (`/impact`).

It does not replace sign language, interpreters or trained teachers.

## Run it

You need [Node 22](https://nodejs.org) or newer, and Chrome.

```bash
git clone https://github.com/dekho-class/dekho-class.git
cd dekho-class
npm install
cp .env.example .env     # put your Claude key in ANTHROPIC_API_KEY
npm start
```

With no key the app still runs: the ready lessons work and a fixed script takes the place of the AI.

1. Open **http://localhost:3000/teacher**, make your account and press **Start lesson**.
2. In a second window open **http://localhost:3000/student**. The sample student has roll number **401** and PIN **1234**.
3. Press **Join a class**, type the class PIN from the teacher's screen, and let the student in.
4. Press **Speak** and try this lesson, one sentence at a time:

| Say this | It means |
| --- | --- |
| کسان کھیت میں گندم اگاتا ہے | *A farmer grows wheat in the field* |
| چوہا گندم کے دانے کھاتا ہے | *A mouse eats the grains* |
| سانپ چوہے کو کھا جاتا ہے | *A snake eats the mouse* |
| عقاب آسمان سے آ کر سانپ کو پکڑ لیتا ہے | *An eagle comes from the sky and catches the snake* |

5. As the student, tap the snake and press **سمجھ نہیں آیا** ("I don't understand"). Answer wrong once, and watch the teacher's side.
6. To add a sign of your own, open **Signs** on the teacher's page before the lesson.

| Command | What it does |
| --- | --- |
| `npm run check` | Types and all 142 tests |
| `npm run real` | 27 checks with the real AI, about 4 US cents |
| `npm run fresh` | Starts again as on the first day. Nothing is deleted |

Every feature step by step, and the keys: [docs/TESTING.md](docs/TESTING.md).

<details>
<summary><b>Where things are in the code</b></summary>

```
src/agent/      the two agents: the loops, the tools, the prompts, the checks on their words
src/drawing/    the picture library, how a scene is drawn, the way of each arrow, the checks
src/teacher/    the teacher's pages: timetable, lesson, speech, notes as a Word file
src/student/    the student's pages: sign in, join a class, my notes
src/board/      the screen of the lesson: drawing, live words, buttons, questions
src/shared/     data formats, limits, picture questions, Urdu and English
src/hands/      hand shapes and the class's own signs
src/impact/     the page that counts what helped
server/         the server: AI calls, accounts, the class, notes. Saved files are in server/.data, never in Git
lessons/        two ready lessons
docs/           how to test it, the results, and the pictures on this page
```

</details>

## Team and credits

**Team 014, Masala Fries:** Muhammad Ayaan, Unnus Usmani, Raahim Ghani and Bilal Asif. Made for HACKX, 23 to 26 December 2026.

- [Trido](https://blog.google/innovation-and-ai/technology/developers-tools/winning-entries-gemma-4-good-challenge/), a voice whiteboard for teachers, inspired us. Ours starts when a student points at what they missed.
- Pictures: [OpenMoji](https://openmoji.org), [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). `vapour`, `rain`, `river`, `seed`, `roots`, `soil`, `carbon_dioxide`, `oxygen`, `sugar`, `solid`, `liquid` and `gas` are our own, in the same style.
- Fonts: Noto Nastaliq Urdu and Atkinson Hyperlegible Next, SIL Open Font License. Button icons: Tabler Icons, MIT.
- Hand shapes: [MediaPipe Gesture Recognizer](https://ai.google.dev/edge/mediapipe/solutions/vision/gesture_recognizer) by Google, Apache 2.0. `public/mediapipe/` holds copies from `@mediapipe/tasks-vision` 1.5.0 and the model `gesture_recognizer.task`.
- We wrote the code with an AI coding assistant. The Urdu in the app came from it too, and still needs a full check by a fluent reader.
