# How to use it and test it by hand

Every feature, step by step. The short way to start is in the [README](../README.md).

## Good to know

**Urdu or English.** Both sign-in pages are in two languages, with a choice for what comes after: the whole page in Urdu, or the whole page in English. The teacher and the student choose apart, and can change it later. It changes the buttons and pages, not what the teacher speaks. The reasons the AI writes for its decisions stay in English. The Urdu was written by the coder (an AI): a person who reads Urdu well must read it once.

The look is by Raahim. Each colour has one job: peacock is the frame, marigold is "press this" or "look here", brick calls the teacher, leaf is a right answer. Each kind of button has its own material: a rubber key for what to do now, notebook paper for something to take home, a picture card for an answer. They are in `src/style.css`. The Latin font is Atkinson Hyperlegible Next, under the SIL Open Font License (`src/fonts/LICENSE-atkinson.txt`). The button icons are from Tabler Icons (MIT).

With a Claude key there are two models, and "Testing", under the three dots in a lesson, shows both. `ANTHROPIC_MODEL` does everything live and must answer in 8 seconds: the default is `claude-haiku-5-5`. `ANTHROPIC_PICTURE_MODEL` only draws a picture the library does not have: the default is `claude-opus-5-6`. Each new picture is made once and kept.

- `npm run dev` runs the app with live reload.
- `npm run fresh` starts again as on the first day: stop the app first. The old account, students and notes are moved to `server/.data/old-...`, not deleted.
- `npm run check` runs the type check and the tests. Run it before each commit.

Two addresses are not linked anywhere. `/stage` shows a board and the teacher side by side with no sign in: it is the backup for a demo. `/board` is the class board for a projector.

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
5. "My private copy" is for the teacher only: the whole lesson, the sentences still waiting and the saved explanations. Where a student was confused and then picked the right pictures, the explanation that worked is under that step: a line that names the part and the kind of explanation, then the pictures it showed, each with its sentence. The teacher's own sentence stays above it. A part that was handed to the teacher adds nothing: what she then teaches through the app is a step of its own.
6. The file can be edited and printed like any Word file.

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

**10. The class's own signs**

Every class has a few signs of its own. The teacher adds them once, and a student then uses them in the question box.

1. Sign in on `/teacher` and press "Signs" at the side. Choose the class, then "Add the first sign".
2. Write what the sign means, for example "آہستہ بولیں", and press "Show the sign". Allow the camera.
3. Hold the sign still until the ring is full. Lower the hand. Do it twice more, best with another person each time, then once more as a check. No key is pressed in between. Then "Save the sign".
4. Things to see: a sign that looks like one the class has is refused, with its name. A hand that moves, or another shape in between, is not recorded.
5. "Try them" shows which sign the camera sees now.
6. Start a lesson of that class and open `/student` in another tab of the same laptop. After the teacher lets the student in: "I have a question", "Use your hands". The class's signs stand first, then the seven shapes. Hold a sign for a second and its words are written in the box.
7. Another class can take the signs over with one press ("Copy the signs of Class 4").

Good light and a near hand decide: the hand should fill about half the height of the picture, with the palm to the camera and no bright window behind.

Limits: one hand, held still. No movement and no two hands. At most 12 signs in a class. Signs that differ only in where the thumb touches are easily mixed up. A sign made with one of the seven shapes, such as ✌️, takes its place in that class. The camera works on the teacher's laptop only, as above. Only 21 points on the hand are kept, as numbers, in `server/.data/school.json`: never a picture.

The seven shapes are common gestures that Google's recogniser knows, with sentences we chose. Neither they nor the class's own signs are Pakistan Sign Language, and this is not sign language translation.
