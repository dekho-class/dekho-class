# What we tested, and what we did not

The full record, with what went wrong. The short version is in the [README](../README.md).

In every run here a script or a member of the team played the student. **No deaf person, no student and no teacher from outside the team has used the app yet.**

## Saturday 26 December 2026, early morning

**`npm run real` at 3:10 a.m.**, 41 live calls to `claude-haiku-5-5`, none failed, the slowest 4.7 seconds (the limit is 8), about 0.036 US dollars. A script played the student and the teacher.

| What | As planned |
| --- | --- |
| "I don't understand" on a drawing | 6 of 6 |
| "I don't understand" on words | 5 of 5 |
| Urdu sentences to drawings | 11 of 12 |
| English sentences | 4 of 4 |

- The twelfth sentence was drawn right. The test expected no elephant in the picture library, and there has been one since Friday night. The test is corrected.
- The agent wrote words beside its pictures 9 times, and all 9 passed the checks. One was not exact: it called steam "hot air".

**A lesson with a real voice.** One lesson on the food chain was taught at 3:20 a.m. with a real voice and the real AI on a Mac, by a member of the team. The drawings and the notes came out in their layout. Chrome heard some words wrong and cut two sentences, and the notes said that energy goes from the eagle to the snake, which is the wrong way round. Three things were changed for it: a sentence that names nothing in the drawing before is shown as text, the instructions for the notes are stricter, and words such as اج are written آج. The new instructions have not been run with the real AI yet.

**The notes and the new pages.** A script ran whole lessons in Chrome with made-up speech and a stand-in for the AI, in Urdu and in English, at 1440 x 900, at 720 x 800 (two windows side by side) and at a phone's size. There were no errors on any page. The arrows of the drawings were tried in all 1,320 ways to place three parts on the board: none runs over a picture, a number or a word.

**The agent for words, on Friday night.** It was run with the real AI: 5 of 5 planned moments (17 calls, the slowest 4.3 seconds, about 0.6 US cents), and one lesson in a browser with made-up speech and a student page. In the run before that it was 4 of 5, which led to two corrections. No real voice was used, and no Urdu reader has read its explanations.

## Friday 25 December 2026, with a real key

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
- With the camera blocked, the box says so and the student can still type or click a sentence.
- Correction, 26 December: after about a minute, Google's hand library tries to send a tiny usage message to Google (38 bytes: its version and how fast it ran). There is no picture and no hand in it, and the camera works the same with no internet.

**The class's own signs on 26 December 2026**, by a script. No AI call is used. The limits in the code were set with 960 pictures of a computer-drawn hand, and then tested once on real hands they had not seen: a [public set of 2,062 photos](https://github.com/ardamavi/Sign-Language-Digits-Dataset) of ten hand shapes, by 218 students of a school in Ankara.

| Five signs chosen by chance out of the ten, shown by other people | Right | Not sure | Wrong |
| --- | --- | --- | --- |
| Recorded from three people | 96% | 4% | 0.3% |
| Recorded from one photo of one person | 84% | 15% | 0.6% |

- That is why the page asks for a different student each time. A shape that is none of the five was taken for one of them 10% of the time (three people) and 5% (one person).
- The library found a hand in 1,774 of the 2,062 photos, which are only 100 pixels wide. The numbers count those only.
- Then the same photos were played as the webcam in Chrome, in four whole runs of the page: three signs added, tried, copied to another class, and used by a student in a lesson. In "Try them", 87 of 96 hands of other people were read right, 7 were not sure and 2 were wrong. 64 hands that were no sign gave nothing. In the question box 11 of 12 signs wrote the right words, and one wrote nothing.
- One run before those four found a mistake: a sign made with ✌️ was read as the ready-made ✌️. It is corrected: that shape now has the class's meaning in that class.
- A class with no signs of its own sees the question box as before, with the seven shapes.
- Three hundred of these photos again, made worse on purpose (five signs, each from three people):

  | The hand is | Right | Not sure | Wrong | No hand found |
  | --- | --- | --- | --- | --- |
  | near and in good light | 95% | 4% | 0.6% | 0% |
  | turned by 25 degrees | 92% | 3% | 0.4% | 4% |
  | turned by 45 degrees | 83% | 13% | 0.3% | 4% |
  | at half the size | 67% | 11% | 1.1% | 21% |
  | in a dark picture | 57% | 8% | 0.7% | 34% |
  | dim, with heavy camera noise | 3% | 1% | 0% | 96% |

  So light and distance decide. When it fails it says nothing: it seldom writes the wrong words. The page now asks for more light and a closer hand when it finds none for 5 seconds.
- These are photos on a plain wall. A busy background has not been measured.
- **By hand, on Saturday morning:** Bilal tried the class's own signs himself, in front of a real camera, and reported that it works. He did not send a count of right and wrong, so there is none here.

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
- The class's own signs have been tried with a real hand by one of us, with no count kept. They have not been tried on the demo laptop or in the light of the demo room. For the seven ready-made shapes no try with a real hand has been written down.
- A real voice has been tried in short lessons only. Chrome heard some Urdu words wrong. Nobody has measured how often.
- The 5 seconds that a drawing stays, and the 20 seconds that a board waits for a student, were chosen by the coder. No class has tried them.
- A class has been tried with two student pages on one laptop, not with real phones or laptops on a Wi-Fi.
- "Download lesson" and "Open lesson" have been tried between two copies of the app on one laptop, not with two laptops.
- All the Urdu in the app and the two lessons was read once by the coder, which is an AI, and two mistakes were corrected. It still needs a check by a person who reads Urdu well.
- The notes ask for "Urdu Typesetting" when they are made on Windows and for "Noto Nastaliq Urdu" when they are made on a Mac, and name the other one as the stand-in. The new layout has been looked at in LibreOffice only, not yet in Microsoft Word. WPS showed boxes in numbered lines, so Arial is now named beside it. A new file has not been opened in WPS yet.
- "My lessons" and English have been run with made-up speech, not with a real voice. The microphone uses Indian English (`en-IN`), which is a guess at the nearest accent.
- Live captions have been run with made-up speech events in Chrome, on `/stage` and on a phone-sized student page. They have not been tried on a real phone.
- Offline replay has not been tried with the Wi-Fi itself turned off.

## Limits

- It does not replace sign language or trained teachers.
- A picture made by the AI is checked for safety by code, not for whether it is right. The teacher must look at it.
- Speech is Urdu or English, one at a time, and needs internet.
- "Fixed" means the student picked the right pictures. It does not show that they understood.
