# Dekho Class

**A deaf child can be in the room but not in the lesson.** Dekho Class makes one lesson that the whole class can follow. *Dekho* means "look" in Urdu.

The teacher speaks Urdu. Her words appear on the student's screen as she says them, and the lesson draws itself. When a deaf student points at the part they did not understand, an AI agent explains it another way, checks with picture questions, and calls the teacher if that does not work.

![On the left, a student's own page: the drawing, the teacher's words beside it, and two buttons. On the right, the teacher's page while the AI helps a student.](docs/stage.png)

*Taken by a test script, with made-up speech, a stand-in for the AI and sample names.*

This is a prototype. **No deaf person has used it yet, and that comes first.** It does not replace sign language, interpreters or trained teachers.

Made for HACKX, 23 to 26 December 2026, by team 014, Masala Fries: Muhammad Ayaan, Unnus Usmani, Raahim Ghani and Bilal Asif.

## The problem

A student who cannot hear loses the lesson at one point and has no easy way to show the teacher which one. In a [small study in Karachi](https://www.opml.co.uk/sites/default/files/migrated_bolt_files/opm-sensa-deaf-education-report-es-web.pdf) (Oxford Policy Management, 2021, 15 teachers), government teachers of deaf pupils had no formal knowledge of Pakistan Sign Language, and pupils copied the lesson from the board.

It is for deaf and hard of hearing students whose teacher does not know sign language, in special schools and in ordinary schools.

## Where the AI is, and why it is an agent

Turning a sentence into a drawing is one AI call, or two when a new picture has to be made. **The agent is the part that helps a student who is lost.** It has a goal: this student picks the right pictures for the part they pointed at.

![A picture question: which picture goes in place of the question mark?](docs/question.png)

1. **It looks** at the part, the lesson so far, what failed before, and the exact wrong picture the student chose.
2. **It decides** its next step: check the step before, explain another way, or call the teacher. It can explain with an everyday example, the same again slowly, one step back, or bit by bit. Beside its pictures it writes 1 to 3 short sentences of its own. The student looks as long as they like and presses "I'm ready for the question".
3. **It checks.** Two new picture questions, and both must be right. From a question the student can go back to the explanation.
4. **It changes its mind.** After a wrong answer it must choose a different explanation or call the teacher.
5. **It remembers.** An explanation that worked is saved for that part. Next time it comes first, with no AI and no internet.
6. **It stops.** After two explanations or six AI calls the teacher is called. The teacher can stop it at any time with one key.

The model decides and gives a reason each time, and the log shows it (open "How the AI decided" on the teacher's side). Code sets the limits. The loop is in `src/agent/loop.ts`.

A second agent does the same for words (`src/agent/textAgent.ts`): the ones a student marks in the live captions, or a sentence with no drawing. It explains in simpler words, with an example from daily life or in steps, for the class that is taught, and asks one question with three answers. After a wrong answer it must choose another way, and after two explanations it calls the teacher. It may use words of its own, so code first checks that the language, every number in digits and a "not" are kept. Code cannot check that the rest is true. The words beside a drawing are checked for the language, a "not" and their length. When they fail, the pictures are shown without them.

## What it does

- **For the teacher:** start a lesson with a name and find it again in "My lessons". Speak or type Urdu or English, one sentence or a whole passage. Correct a word that was heard wrong. Add your own picture. Tick "Ask me first" to approve each drawing and explanation before the class sees it.
- **For the student:** read the teacher's words live, also the ones that are not drawn, such as "open page 12". Choose one part, several parts, a word or the whole drawing. On a sentence with no drawing, or on words marked in the live captions, "I don't understand" gives an explanation in words and one question. Look again at an earlier step. Ask in writing, or with one of seven hand shapes.
- **For the class:** a timetable for the teacher, and an account for each student, with a roll number and a PIN. Students join from a phone, with nothing to install, or from a tab on the same laptop. Private help, and a line when several students are stuck.
- **After the lesson:** every student finds the notes of every lesson on their own page, with the explanation that helped them in the place of the sentence they did not understand. Notes as a Word file with all that the class was taught, in order, with the drawings, a transcript of what was said, a private copy for the teacher, a lesson file that opens on another laptop, replay with no internet, and a page that counts what helped.

## How it is built

```mermaid
flowchart LR
  P["Students' phones"] <-->|"Wi-Fi, port 3001"| S
  B["Class board"] <--> T["Teacher's page in Chrome"]
  T <--> S["Small server on the teacher's laptop"]
  S <-->|"sentence, lesson, picture answers"| AI["Claude or Gemini"]
  T -->|"voice"| G["Chrome's speech service"]
```

| Part | What we use | Why |
| --- | --- | --- |
| Live AI | Claude Haiku 5.5 | It must answer within 8 seconds |
| New pictures | Claude Opus 5.6 | Slower and stronger. Each picture is drawn once and kept |
| Checks on the AI | Zod and our own rules | A drawing that fails a check never reaches the class |
| Hand shapes | MediaPipe, on the laptop | No internet, and the camera picture stays there |
| Speech and live captions | Chrome, in Urdu | Built in, and the words show while she is still speaking. It needs internet |
| Screens | React, TypeScript, Vite | One app for the board, the teacher and the phones |
| Server | Node, Express, WebSockets | It keeps the AI key secret. No cloud server and no database |

Gemini can be used in place of Claude, but it has not been run with a real key.

## Privacy and safety

- Students' names and roll numbers are kept on the teacher's laptop only, with the PIN as a salted hash. They are never sent to the AI or to the internet. Camera pictures and written questions are never saved.
- With "Ask me first" unticked, the student sees every word Chrome hears, at once. With it ticked, no speech reaches the students. Changing it stops the microphone.
- The words of the lesson are saved in Chrome on the teacher's laptop, and the teacher can clear them. No sound is saved. A student in the class can download the captions they saw.
- The teacher's voice goes to Chrome's speech service. The sentence, the lesson and the picture answers go to the AI.
- Students' devices never talk to the AI.
- Code checks every drawing. By default one that passes goes straight to the class. The teacher can take it off with one key, or approve everything first with "Ask me first".

## What is built and what is planned

| Built | Built, not tried with real people yet | Planned |
| --- | --- | --- |
| Sentence to drawing, the agent and its log, saved explanations, the impact page, Word notes, lesson files | Live captions and drawing with a real Urdu voice, a real hand at the camera, a class on real phones, a second laptop | A review by deaf adults and teachers of the deaf, then one class for 6 to 8 weeks. Real Pakistan Sign Language, built with deaf signers. More subjects and languages |

With the real AI, a script drew 12 of 12 test sentences and finished 6 of 6 planned moments as planned, for about 5 US cents. No student or teacher took part. The details, with what went wrong, are under "Checked with a real key".

## Run it

You need Node 22 or newer and Chrome.

```bash
npm install
```

```bash
cp .env.example .env
```

Put one key in `.env`: a Gemini key (`GEMINI_API_KEY`), or a Claude key (`ANTHROPIC_API_KEY`) if you have no Gemini key. **Gemini is used when both are there, and it has not been run with a real key, so for a demo put in the Claude key only.** Without a key the app still runs: the agent uses the fake model (a fixed script, no AI) and new sentences cannot be drawn.

```bash
npm start
```

Open `http://localhost:3000` and choose:

- **Teacher** (`/teacher`): the first time, make the teacher account. Add a class with a subject and a time, and add the students. Then "Start lesson".
- **Student** (`/student`): sign in with the roll number and the PIN. A new laptop has one student to try it with, "Sample student": roll number **401**, PIN **1234**. Remove it before real students use the app. A second tab or window on the same laptop works like a student's own device.

Two addresses are not linked anywhere. `/stage` shows a board and the teacher side by side with no sign in: it is the backup for a demo. `/board` is the class board for a projector.

**Urdu or English.** Both sign-in pages are in two languages, with a choice for what comes after: the whole page in Urdu, or the whole page in English. The teacher and the student choose apart, and can change it later. It changes the buttons and pages, not what the teacher speaks. The reasons the AI writes for its decisions stay in English. The Urdu was written by the coder (an AI): a person who reads Urdu well must read it once.

The look is by Raahim. Each colour has one job: peacock is the frame, marigold is "press this" or "look here", brick calls the teacher, leaf is a right answer. Each kind of button has its own material: a rubber key for what to do now, notebook paper for something to take home, a picture card for an answer. They are in `src/style.css`. The Latin font is Atkinson Hyperlegible Next, under the SIL Open Font License (`src/fonts/LICENSE-atkinson.txt`). The button icons are from Tabler Icons (MIT).

With a Claude key there are two models, and "Testing", under the three dots in a lesson, shows both. `ANTHROPIC_MODEL` does everything live and must answer in 8 seconds: the default is `claude-haiku-5-5`. `ANTHROPIC_PICTURE_MODEL` only draws a picture the library does not have: the default is `claude-opus-5-6`. Each new picture is made once and kept.

- `npm run dev` runs the app with live reload.
- `npm run fresh` starts again as on the first day: stop the app first. The old account, students and notes are moved to `server/.data/old-...`, not deleted.
- `npm run check` runs the type check and the tests. Run it before each commit.

## Keys

| Key | What it does |
| --- | --- |
| `Enter` | Show the step to the class. With "Ask me first": approve a new drawing or an explanation |
| `Backspace` | Take the step off the board. A drawing made from a sentence also leaves the lesson, and the board goes back to the step before. While a sentence is being drawn: skip it. With "Ask me first": reject |
| `N` / `P` | Next or previous step, in the teacher's preview only |
| `T` | The teacher takes over. The agent stops at once |
| `M` | Microphone on or off |
| `H` | Help the next student in the line |

Keys are ignored while the typed box has focus.

## Lessons, students and notes

Everything runs on the teacher's laptop. There is no cloud account. The classes, the students and the notes are files in `server/.data`.

1. Open `http://localhost:3000/teacher` and sign in. "Today" shows the classes of this day, and marks the one that is on now.
2. "Start lesson": give it a name, or begin with a ready lesson or one that was taught before. The class PIN is then at the top of the lesson, and it is a new one for each lesson.
3. A student opens `/student`, signs in with the roll number and their own PIN, presses "Join a class" and types the class PIN. The name and the roll number then show on the right of the teacher's screen, and the student waits until the teacher presses "Let in". On their own device: the same Wi-Fi, then the QR code or the address under the "students" button. If the Wi-Fi blocks devices from seeing each other, use a phone hotspot. If the laptop asks whether Node may accept connections, allow it.
4. A student taps a part of the drawing, or a sentence of the teacher's words, and presses "I don't understand". Only that student sees the explanation and the questions. The others stay on the lesson. More students wait in a line, and `H` helps the next one.
5. "End lesson": the notes are saved, and every student of the class finds them under "My notes", now and later. The teacher finds them under "Lessons".

- The notes are saved every few seconds during the lesson, so a refresh or a crash loses nothing. A refresh goes on with the same lesson, for the teacher and for the student.
- A student sees only the lessons of their own class. The teacher can remove a student, a class or a lesson.
- Nobody is in a lesson before the teacher lets them in. After that a refresh keeps the place. A student who was removed can ask again.
- A guest with no account can join with the class PIN too. They get no notes page.
- Students' devices use port 3001, which has the student page only: no teacher page and no AI calls. Port 3000 answers this laptop only.
- Passwords and PINs are saved as salted hashes. Forgotten teacher password: delete `server/.data/teacher.json` and make a new account.
- Up to 40 students can join one class. It has been tried with two.
- If the server stops, start it again: the teacher and the students sign in again, and the lesson goes on.
- Students need the Wi-Fi or hotspot, but not the internet. The connection is plain HTTP, so use a network you trust.

## Try it by hand

**1. Board and the teacher's key**

1. Open `/stage`. The board is empty.
2. Press `Enter`. Step 1 appears on the board.
3. Press `N`. Only the teacher's preview changes. Press `Enter` to show step 2.
4. Go on to step 5. Press `Backspace` to take a step off the board.
5. The teacher's sentence is under the drawing as a subtitle. Untick "Words on the board" and the subtitle and the names under the pictures go away.
6. On the board, press "Back". The student can look again at any step the class was shown, and "Next" goes forward again. A step the teacher has not shown cannot be reached. The teacher's side says which step the board is on.

**2. A confused moment, with the fake model**

1. Tick "Fake model" (it is always ticked when `.env` has no key).
2. Show step 2. The line beside the buttons on the board always says what to do next, in Urdu and English.
3. Press "I don't understand" before choosing a part. Nothing starts: the line shakes and asks for a part.
4. Click part 2, then "I don't understand". Answer the picture question on the board.
   A student can also choose more than one part. A click on another part adds it, and a second click on a part takes it out again. "Whole drawing" chooses every part. A click on the sentence under the drawing does the same, and a word of the sentence with dots under it is the name of a part: a click on it chooses that part, and the word lights up with it. The line beside the buttons says what is chosen. The explanation then lights up everything that was chosen, each chosen part gets its own picture question before any other, and the fix is saved for that choice.
5. The explanation plays at once, with no key from the teacher. The log, under "How the AI decided", says "not_asked". Tick "Ask me first" to change that: the teacher's side then says "Your turn" and shows what is proposed, the board says "Please wait", and `Enter` approves.
6. The board shows the explanation. Press "Next picture" and "I'm ready for the question", and two picture questions follow. "See the explanation again" goes back to it. A yellow strip at the top names the kind of explanation and counts its pictures.
   For part 2 of step 2 (the vapour) the first explanation is an everyday example: a teapot with vapour rising, with its own sentence, then the step itself. The lesson file has two examples for the vapour and one of them also for the sun. A part with no example in the lesson file is never offered this way.
7. Both right: a green tick for a moment, then the lesson is back and the fix is saved on that part. Wrong twice: the board says the teacher is coming.
8. Start again and press `T` at any time. The agent stops.
9. "I have a question" works at any time, also in the middle of a moment and on a picture question. It opens a box at the top of the board. The student may write the question there, in any language, or leave it empty. "Call the teacher" sends it: the agent stops and the teacher's side shows the words, with no AI. "Close" sends nothing. Any key gives the board back.
   The words are shown on the teacher's side only while the question is open. They are not saved and not sent to the AI. On the class board everyone can see what is being written; on a student's own device only that student can.

**3. The agent with a real model**

1. Put the key in `.env` and restart. The header shows the model name and the calls made today.
2. Untick "Fixed script instead of the AI" (under the three dots, "Testing") and repeat test 2. The log now shows the model's own reasons.

**4. A sentence becomes a drawing**

1. Choose the lesson `live`.
2. Type one Urdu sentence in the box and press `Enter`, or press `M` and say it.
3. The drawing goes straight to the board, as a new step of the lesson. `Backspace` takes it off again. A drawing that fails the checks is never shown: the teacher sees why. A drawing the checks are unsure about is shown, with a line that starts "Check:" under it on the teacher's side, for example when the sentence says "not".
4. Tick "Ask me first" and the drawing appears for the teacher only: `Enter` shows the class, `Backspace` rejects. The same switch makes each explanation wait for `Enter`.
5. The same AI call cleans the sentence for the subtitle: repeated words and filler sounds are taken out. A version that adds words is not used.
6. Speech is never dropped. Keep talking: each sentence waits in a line and is drawn in turn. Speech has no full stops, so the AI takes the first sentence of a longer stretch and the rest is drawn next.
   `M` is pressed once, at the start. After a silence the microphone goes on by itself. When the internet drops, a line says that it does not hear you, it tries again every 2 seconds, and the line goes away when it hears again. What was said while the internet was gone is not in the lesson.
   When the teacher speaks faster than drawings are made, at most 8 sentences wait. The oldest stay as words: the class read them live, and they are in the notes.
   Each drawing stays on the board for at least 5 seconds (2.5 when three or more sentences are waiting) before the next one takes its place. A student who has tapped a part keeps that drawing, on the class board or on their own device, while the lesson goes on. When they were helped, took the tap back, or pressed no button for 20 seconds, their screen shows the newest drawing again. The teacher's own `Enter` on a step always brings everyone to it.
7. A thing the library has no picture of gets a new picture, made by the AI: one more call, to the heavier model, which may take up to 45 seconds the first time. The teacher's side says "The AI made a new picture". The picture is kept in `server/.data/pictures.json`, so the next sentence about the same thing uses it with no new call and no internet.
8. A made picture passes a check first: plain shapes only, with no text, script, link or image inside. One that fails is left out and named. "Make again" under the drawing asks for another try and replaces the picture everywhere in the lesson. There is a limit of 30 new pictures a day.
9. A made picture is inside the lesson: it is in the picture questions, in the notes and in the lesson file, and it works on another laptop with Wi-Fi off.
10. The AI sorts each sentence. One with something to see is drawn. One that is part of the lesson but has nothing to draw goes on the board as the sentence alone, in large words, and into the notes. Classroom talk such as "open your books" is left out: the teacher sees that, and `Enter` shows it as text anyway. In a passage, a sentence that was left out or failed goes to a list under the box, "The class did not get these sentences". "Into the box" puts it back, to draw it or show it as text only.
11. A whole passage can be typed or pasted at once, of any length. Each sentence becomes its own step, one after the other.
12. "Text only" adds the typed sentence with no drawing and no AI call. "Add picture" adds the teacher's own picture or diagram (an image file), with the typed sentence as its subtitle. Both go into the notes and the lesson file.
13. On a step with no drawing there are no parts to choose, so only "I have a question" works there.
14. A sentence that was heard wrong: press "Fix words" beside it, on the teacher's side. Correct it or add to it, then press one of two buttons. "Words only" changes the text and keeps the drawing, with no AI and no internet. "Draw again" (or `Enter`) is one AI call for a new drawing. The step keeps its place in the lesson.
    If the AI fails or the checks reject the drawing, the step stays as it was and the words stay in the box. A new drawing starts with no saved explanations. With "Ask me first", the class goes back to the step before until `Enter`. The teacher's own picture is never drawn over: only its words change.

**5. Offline, saved fixes and impact**

1. Get one part fixed (test 2 or 3).
2. Turn Wi-Fi off and restart Chrome. Open `/stage` again.
3. Show the same step, click the same part, press "I don't understand". The saved fix comes first, with no AI call.
4. Open `/impact`. It counts moments by outcome and by who ran them. Runs with the fake model are not counted.
5. "Load clean lesson" empties saved fixes and memory. The counts on `/impact` stay.

**6. A lesson file goes to another laptop**

1. On laptop A, get one part fixed (test 2 or 3). Click "Download lesson". Chrome saves a file such as `water-cycle.json`.
2. Take the file to laptop B, for example on a USB stick. Turn Wi-Fi off on laptop B.
3. On laptop B, click "Open lesson" and choose the file. The lesson opens at step 1.
4. Show the same step, click the same part, press "I don't understand". The fix saved on laptop A comes first, with no AI call.
5. Restart Chrome on laptop B. The lesson and its saved fix are still there.
6. A file that is not a lesson is refused with a reason. If laptop B has its own changes to that lesson, it asks before replacing them.

With one laptop: download in a normal Chrome window, then open the file in an Incognito window, which starts with nothing saved.

**7. The real AI, in one command**

```bash
npm run real
```

This makes real AI calls with the key in `.env`, so it costs money. It draws 12 sentences: two are about a thing the library has no picture of, one has nothing to draw and one is classroom talk. Then it runs 6 confused moments with a student and a teacher who follow a plan. In the last one the student chose the whole drawing. It prints every decision of the agent, the time of each call, the tokens and the rough cost, and saves the report in `server/.cache/real-check.txt`. It stops before 1.50 US dollars for each model.

Each new picture is also saved beside the report, as `server/.cache/real-<name>.svg`: open it in Chrome and look at it. The check keeps its pictures apart from the class's, and makes them again on every run.

`npm run real -- words` runs only the agent for words: 5 moments, for less than 1 US cent. Its report is `server/.cache/real-check-words.txt`.

To compare models, name them: `npm run real -- claude-haiku-5-5 claude-sonnet-5-6`. To change the cap: `npm run real -- cap=3`. A person must still look at the drawings on the board (test 4).

**8. Notes as a Word file**

1. Show at least one step to the class. Open the three dots and click "Class notes, so far". After "End lesson" they are under "Lessons" too. Chrome saves a file such as `water-cycle-notes_2026-12-25_10-30-00.docx`. It works with Wi-Fi off. It holds everything this class was given, in order: every sentence that was spoken to them, with each drawing in the place of the words it was made from. A sentence is there also when its drawing failed or had no turn yet. Classroom talk, such as "open your books", is left out. After a refresh in the middle of a class the notes go on. After two hours, a class starts new notes.
2. Open it in Word. Each step has the teacher's sentence, its drawing with numbered parts, and the names of the parts.
3. A picture the teacher added is in the notes at its own shape. A sentence with no picture has no number and is read as a passage.
4. Every lesson has the same layout: title, subject, class and date, a short summary, key words with their meanings, headings, and beside each drawing what it shows. The AI writes that part in one call when the lesson ends (`server/school.ts` keeps it with the notes). Whoever opens the notes before it is ready sees "Preparing the notes". If it could not be written, it is tried again the next time somebody opens them. With no AI the layout stays: the names in the drawings are the key words, and they stand beside each drawing.
4. "Private copy + drafts" is for the teacher only: the whole lesson, the sentences still waiting and the saved explanations. Where a student was confused and then picked the right pictures, the explanation that worked is under that step: a line that names the part and the kind of explanation, then the pictures it showed, each with its sentence. The teacher's own sentence stays above it. A part that was handed to the teacher adds nothing: what she then teaches through the app is a step of its own.
5. The file can be edited and printed like any Word file.

**8a. My lessons, English, and simpler words**

1. Click "Start lesson", give it a name, choose Urdu or English and press "Start lesson". It has its own steps and notes, and it can be taught again: choose it under "Begin with". Everything is kept in Chrome on this laptop.
2. "اردو / English" beside the microphone changes what it listens for, also in the middle of a lesson. Chrome listens for one language at a time and cannot find out by itself which one is spoken. English words inside an Urdu sentence come out in Urdu letters.
3. Drawings, labels, captions and notes follow the language of each sentence. The buttons are in both languages.
4. Type a sentence and press "Text only". On the student's side press "I don't understand". The agent for words explains it, and then asks one question with three answers. Answer wrong: another kind of explanation comes. Wrong again: the teacher is called, and sees which words. A second press on the same sentence gives only kinds this student has not seen.
5. Speak a sentence. On the student's side tap it in "Your teacher's words", or mark some words of it, and press "I don't understand". The same agent explains those words, also when a drawing is on the board. After a right answer the explanation is in that student's own notes, in the place of the sentence. These moments are not counted on `/impact`, which counts picture questions.

**8b. Live captions**

1. Open `/stage`, leave "Ask me first" unticked and press `M`. Each word shows above the board while the teacher speaks, before any drawing is ready. Words Chrome is still guessing have a dotted line and may change.
2. Classroom talk such as "open page 12" is in the captions too, though it is not drawn. Captions go on while a student is being helped.
3. With "Ask me first" ticked, no speech reaches the students: only what the teacher shows. Changing the tick stops the microphone.
4. Final words are kept on the teacher's laptop. Close every open Dekho Class tab before starting this version for the first time. **After that, an older version of the app cannot open the lessons saved in that Chrome**, so click "Download lesson" first if a saved lesson matters.

**9. A question with the hands**

1. On the teacher's laptop open `/stage` or `/board`, show a step, and press "I have a question". In the box, press "Use your hands" and allow the camera. It works with Wi-Fi off.
2. Hold one of the seven shapes still for about a second. Its sentence is added to the question and its button turns green. The same shape counts again only after the hand has changed or left.

   | Shape | Sentence | Meaning |
   | --- | --- | --- |
   | 👍 | مجھے سمجھ آ گئی۔ | I understand |
   | 👎 | مجھے سمجھ نہیں آئی۔ | I don't understand |
   | ☝️ | میرا ایک سوال ہے۔ | I have a question |
   | ✋ | ذرا رکیں۔ | Please wait |
   | ✌️ | دوبارہ دکھائیں۔ | Show it again |
   | ✊ | میری مدد کریں۔ | Please help me |
   | 🤟 | شکریہ۔ | Thank you |

3. The words can be changed by typing. A click on a sentence adds it too, also when the camera does not work.
4. Nothing is sent before "Call the teacher". Then the teacher's side shows the words, as for any written question.
5. The camera is on only while this part of the box is open. The picture is never saved and never sent.
6. A shape that fails in your room: delete its line in `src/hands/gestures.ts`.
7. A student's own device has no "Use your hands": a browser gives the camera to a page on the laptop itself, not to a page reached over the class Wi-Fi.

These are seven common gestures that Google's recogniser knows, with sentences we chose. They are not Pakistan Sign Language, and this is not sign language translation.

## Checked with a real key

All of this used `claude-haiku-5-5` for the live calls and `claude-opus-5-6` for new pictures. No student and no real teacher took part.

**`npm run real` on 25 December 2026, two runs.** The student and the teacher in it follow a plan.

- First run: 10 of 12 sentences and 6 of 6 moments as planned. The first two sentences failed at the 8 second limit, and every later one was faster. The cause was measured apart from the app: Claude needs some seconds to prepare an answer format it has not seen for a day (4.0 seconds for the first call, 1.4 and 1.1 for the same call after it). The app now makes one tiny call when it starts, so that no sentence has to wait for this.
- Second run, with that change: 12 of 12 sentences and 6 of 6 moments as planned, and no failed call. A drawing with no new picture took 2.7 to 5.3 seconds, a decision of the agent 3.4 seconds at most. The sentence with nothing to draw was kept as text, and the classroom talk was left out. For the whole drawing, the agent chose to build the step up in smaller steps.
- New pictures: an elephant and a forest, 10.8 seconds for both with their drawing. Looked at: both are easy to recognise.
- Each run cost about $0.05.

**A passage typed in the app on 25 December 2026.** It was looked at by the coder, not by a teacher.

- 8 sentences pasted at once: 6 drawings, 1 text and 1 left out as classroom talk, in 38 seconds. The library has no giraffe, so one was made.
- One drawing was wrong: a torch for the light of the sun. The library described the torch as "a beam of light". That is corrected, and in a second passage of 6 sentences sunlight was the sun and only the torch was a torch.
- A sentence that was left out, or whose call failed, used to disappear from the teacher's side when the next one came. It now stays in a list, with the reason and a button that puts it back in the box.
- "Fix words" with "Draw again" took 5.7 seconds and the step kept its place. "Make again" gave a new giraffe in 6.9 seconds.

**Confused moments on the board on 25 December 2026.** The buttons were pressed by a test script on `/stage`, with the real model. No student took part.

- One part, two parts, the whole drawing and a word of the sentence, each answered right: all four fixed on the first try. A moment took 14 to 20 seconds, with 2 to 4 seconds of it waiting for the AI.
- Every answer wrong: two different explanations, then the teacher was called.
- `T` and a written question both stopped the agent in the middle of an explanation. With "Ask me first", the first explanation was rejected, the AI offered a different one, and that one fixed it.
- One thing was wrong: "Bit by bit" could end with a part lit that the student had not chosen, because the AI picked it. The last picture is now always the whole step with the student's own choice lit.
- With the way to the AI cut and the page closed and opened again: the saved explanation came first, with no AI call, and the page asked for nothing outside this laptop. With no saved explanation the teacher was called within two seconds. This was not done with the Wi-Fi itself turned off.
- The notes were opened in Microsoft Word 16: the Urdu runs right to left in Urdu Typesetting, and the explanations that worked and the teacher's own picture are in their places. Making the file takes about 5 seconds.

**A class on 25 December 2026**, with the real model and two student pages on this laptop: one opened through the laptop's Wi-Fi address at a phone's size. No real phone was used.

- A wrong code was refused, both students were let in, and both boards followed the teacher.
- One student was helped by the agent on their own page (fixed on the first try, 14 seconds) while the class board stayed on the lesson. The other wrote a question, waited in the line as number 1, and the teacher saw the words.
- Loading the student's page again kept their place. A removed student was told so. The teacher's page and the AI calls could not be opened from the students' address.
- One thing was wrong: the QR code held the address of a virtual machine, which no phone can reach. It now holds the laptop's own hotspot, or the network that the laptop is on.

**Teaching with no key pressed, on 25 December 2026.** The sentences came from a stand-in for the microphone, with the real model.

- Three sentences said one after the other: the first was on the board after 3.6 seconds. A student tapped a part of it, and the board kept it while the other two went into the lesson. With no button pressed, the board showed the newest drawing 20 seconds after the first of the two. The same was seen on a student's page.
- A student who pressed "I don't understand" while a newer drawing had come was helped with the drawing they had tapped.
- In Chrome 159, with a computer voice in place of the microphone, the internet was cut twice and given back once. The microphone stayed on, tried again by itself, and heard the voice again with no key pressed. The voice was an English one, so the words it heard say nothing about Urdu.

**The new look on 25 December 2026**, after `new-ui` was merged into `main`, with the real model. A test script moved the mouse and pressed the keys in Chrome 159 on this laptop. No student and no teacher took part.

- Confused moments: 6 of 6 that were answered right were fixed on the first try. With a wrong answer in both tries, the teacher was called after two different explanations. `T` stopped the agent. With "Ask me first", a rejected explanation was followed by a different one.
- With the way to the AI cut, the saved explanation came first and fixed the same part, and the prepared steps went on. A new sentence was not drawn, and the teacher's side said why.
- Sentences: a new one was on the board after 4.0 seconds. In a passage of three, the classroom talk was left out and stood in the list. "Text only", "Add picture", both kinds of "Fix words" and "Take off the board" worked. A giraffe was made in 12.6 seconds with its drawing.
- The clip for "I don't understand" played in the browser. The microphone, with a stand-in, came back after a silence and after a lost connection.
- A class with two student pages through the laptop's Wi-Fi address, on the teacher's page and on `/stage`: let in, private help, the line, loading the page again, a written question, removed, class ended.
- The notes opened in Microsoft Word with the explanation that worked under its step. A downloaded lesson was opened again and its explanation was back.
- Four things were wrong and are corrected. With all five steps shown, the row at the top of the board was up to 328 pixels too wide on many screens, so the lesson's name and a part of the notes button were hidden. The agent's log was below the edge of a 1366 x 768 screen. On a phone held sideways the drawing was only 76 pixels high. After a click on the small letter inside a button, the space bar pressed that button again.
- Then the board was measured with five steps and with seven at ten sizes of `/stage`, from 1280 x 600 to 1920 x 1080, with five steps at eight sizes of `/board`, and at six sizes of a phone. Nothing is cut off, except that on a phone 320 pixels wide one button's words are 7 pixels wider than the button.

**Hand shapes on 25 December 2026**, with Google's sample photos of hands in place of the webcam, in Chrome on this laptop. No AI call is used.

- Six of the seven shapes were tried, each with one photo, and each added its own sentence after 1.0 to 1.4 seconds. A photo of a hand in none of these shapes added nothing.
- Later the same night all seven were tried, 🤟 too, mostly with free photos from Wikimedia Commons, each photo at two sizes: 14 of 14 added the right sentence in 0.9 to 1.1 seconds. A photo of 🤟 with the thumb folded in is none of the seven shapes: at one size it added nothing, at the smaller size it was read as ☝️.
- A shape held for 3 seconds was added once. Two shapes one after the other made a question of two sentences, the teacher's side showed it, and the camera went off.
- With the camera blocked, the box says so and the student can still type or click a sentence. The page asked for nothing outside this laptop.

**A fresh copy from GitHub on 25 December 2026**, on the same laptop, with no key and an empty browser storage: it installed, passed the tests and started. A downloaded lesson opened in it, and its saved explanation came first with no AI. A lesson with a picture made by the AI kept that picture. A file that is not a lesson was refused with a clear message.

**`npm run real` on 24 December 2026**, before several changes: 9 of 10 sentences and 5 of 5 moments, about $0.06.

## Not checked yet

- No teacher and nobody who did not write the prompt has judged the drawings.
- "Fix words" has been run with typed sentences and the real model, not after real speech.
- The question box has been tried in Chrome on the board and at a phone's screen size, not on a real phone with its own Urdu keyboard.
- The board with its three buttons on a phone has only been looked at in Chrome at a phone's screen size.
- The new Urdu words on the board, in the question box and in the notes ("پوری تصویر", "حصے 1، 2 چن لیے", "پوری تصویر چن لی", "دوبارہ سمجھایا گیا", "اپنا سوال لکھیں (لکھنا ضروری نہیں)", "استاد کو بلائیں", "بند کریں") were not written by an Urdu reader.
- With a Gemini key, the agent and the drawing call have only been run against a stand-in.
- The three clips the teacher hears (`public/audio/`) are an AI voice: a Hindi female voice that says the Urdu lines. No Urdu speaker has said yet if they sound right. If a clip cannot play, the teacher hears a beep.
- The hand shapes have only been run with photos of hands, played as the webcam. No real hand has been in front of a real camera.
- The microphone has not been tried with a real voice, and nobody has judged how well Chrome hears Urdu.
- The 5 seconds that a drawing stays, and the 20 seconds that a board waits for a student, were chosen by the coder. No class has tried them.
- A class has been tried with two student pages on one laptop, not with real phones or laptops on a Wi-Fi.
- "Download lesson" and "Open lesson" have been tried between two copies of the app on one laptop, not with two laptops.
- All the Urdu in the app and the two lessons was read once by the coder, which is an AI, and two mistakes were corrected. It still needs a check by a person who reads Urdu well.
- Cleaning a spoken sentence for the subtitle has only been run against a stand-in for the AI, not with a real key.
- Speech going into the line has been run with a fake microphone, not with a real one.
- The notes ask for "Urdu Typesetting" when they are made on Windows and for "Noto Nastaliq Urdu" when they are made on a Mac, and name the other one as the stand-in. The new layout has been looked at in LibreOffice only, not yet in Microsoft Word. WPS showed boxes in numbered lines, so Arial is now named beside it. A new file has not been opened in WPS yet.
- The agent for words has been run with the real AI: 5 of 5 planned moments (17 calls, the slowest 4.3 seconds, about 0.6 US cents), and one lesson in a browser with made-up speech and a student page. In the run before that it was 4 of 5, which led to two corrections. No real voice was used, and no Urdu reader has read its explanations.
- The words that the agent for drawings writes beside its pictures have been run with the real AI once, on Saturday at 3:10 a.m.: 6 of 6 planned moments, each with its words, and 5 of 5 for the agent for words, with no failed or slow call (the slowest 4.7 seconds, about 4 US cents for the whole run). One of the 8 texts was not exact: it called steam "hot air". Drawings were 11 of 12: the twelfth sentence expected no elephant in the library, and there is one now, so the test was out of date.
- One lesson on the food chain was taught at 3:20 a.m. with a real voice, the real AI and a student page on one Mac, by a member of the team. The drawings and the notes came out in their layout. Chrome heard some words wrong and cut two sentences, and the notes said that energy goes from the eagle to the snake, which is the wrong way round. Three things were changed for it: a sentence that names nothing in the drawing before is shown as text, the instructions for the notes are stricter, and words such as اج are written آج. The new instructions have not been run with the real AI yet.
- "My lessons" and English have been run with made-up speech, not with a real voice. The microphone uses Indian English (`en-IN`), which is a guess at the nearest accent.
- Live captions have been run with made-up speech events in Chrome, on `/stage` and on a phone-sized student page. No real voice, no real phone and no real AI key was used.
- Offline replay has not been tried with the Wi-Fi itself turned off.

## Limits

- It does not replace sign language or trained teachers.
- A picture made by the AI is checked for safety by code, not for whether it is right. The teacher must look at it.
- Speech is Urdu only, and needs internet.
- "Fixed" means the student picked the right pictures. It does not show that they understood.

## Where things are

```
server/         Express server, the two AI calls (Gemini or Claude), the drawing call, the teacher account, the class
src/shared/     data formats, picture questions, window messages, limits
src/drawing/    pictures, scene drawing, checks on AI scenes
server/.data/   on this laptop only, never committed: the teacher account, the school (classes, students, notes), the pictures the AI made
src/agent/      the loop, the three tools, the prompt, the fake model, tests
src/teacher/    teacher window: preview, keys, speech, log, notes as a Word file
src/board/      board: scene, buttons, question screen
src/student/    the page on a student's own device
src/store/      lessons on this laptop (IndexedDB)
src/impact/     impact screen
src/hands/      the camera in the question box: hand shapes and their sentences
src/fonts/      the Latin font, served from this laptop
lessons/        water-cycle.json, test-lesson.json
public/pictures SVG pictures
public/mediapipe Google's gesture recogniser, served from this laptop
public/audio    the three clips the teacher hears
docs/           the screenshots in this file
```

`PLAN.md` has the full plan. `CLAUDE.md` has the working rules.

## Credits

- [Trido](https://blog.google/innovation-and-ai/technology/developers-tools/winning-entries-gemma-4-good-challenge/), a voice-controlled whiteboard for teachers from the Gemma 4 Good Challenge, inspired this project.
- All pictures are from [OpenMoji](https://openmoji.org), licensed [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), except the ones in the next line.
- A picture made by the AI while teaching is not part of this repository. It stays on the teacher's laptop and inside the lessons that use it.
- `vapour`, `rain`, `river`, `seed`, `roots`, `soil`, `carbon_dioxide`, `oxygen`, `sugar`, `solid`, `liquid` and `gas` are our own, drawn in the same style.
- The Urdu font is Noto Nastaliq Urdu, licensed under the SIL Open Font License.
- The Latin font is Atkinson Hyperlegible Next, under the SIL Open Font License. The button icons are from Tabler Icons (MIT).
- Hand shapes are recognised by [MediaPipe Gesture Recognizer](https://ai.google.dev/edge/mediapipe/solutions/vision/gesture_recognizer) by Google. MediaPipe is licensed Apache 2.0. The files in `public/mediapipe/` are copies from `@mediapipe/tasks-vision` 1.5.0 and Google's ready-made model `gesture_recognizer.task`.
