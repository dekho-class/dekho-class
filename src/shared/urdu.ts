import { getLang } from "./lang";

// What the app tells the teacher while she teaches, in Urdu. The messages are written in English where they are made
// (the controller, the agent, the server); this is the one place that says them in Urdu. A message that is not here
// stays in English, so nothing is ever lost. The most specific lines come first.
const SAY: [RegExp, string][] = [
  // what is happening now
  [/The AI is looking for simpler words\./g, "اے آئی آسان الفاظ ڈھونڈ رہی ہے۔"],
  [/The student is reading the simpler words\./g, "طالب علم آسان الفاظ پڑھ رہا ہے۔"],
  [/The student is answering a picture question\./g, "طالب علم تصویر والے سوال کا جواب دے رہا ہے۔"],
  [/The student is answering a question\./g, "طالب علم سوال کا جواب دے رہا ہے۔"],
  [/The student is reading the explanation\./g, "طالب علم وضاحت پڑھ رہا ہے۔"],
  [/The AI is deciding what to do\./g, "اے آئی فیصلہ کر رہی ہے کہ کیا کرے۔"],
  [/The (class|student) is watching the explanation\./g, "وضاحت دکھائی جا رہی ہے۔"],
  [/Waiting for you\./g, "آپ کا انتظار ہے۔"],
  // who is lost, and where
  [/Step (\d+) needs another go: a sentence with no drawing/g, "قدم $1 سمجھ نہیں آیا: بغیر تصویر والا جملہ"],
  [/Step (\d+), the whole drawing needs another go/g, "قدم $1 کی پوری تصویر سمجھ نہیں آئی"],
  [/Step (\d+), parts? ([\d, and]+?) needs? another go/g, "قدم $1 کا حصہ $2 سمجھ نہیں آیا"],
  [/ and (?=\d)/g, " اور "],
  // how it ended
  [/Fixed on the first try: picked the right pictures\./g, "پہلی کوشش میں درست: صحیح تصویریں چنیں۔"],
  [/Fixed on the second try: picked the right pictures\./g, "دوسری کوشش میں درست: صحیح تصویریں چنیں۔"],
  [/Saved for this choice\./g, "یہ وضاحت محفوظ ہے۔"],
  [/Handed to the teacher\./g, "استاد کے حوالے۔"],
  [/The teacher is needed\./g, "استاد کی ضرورت ہے۔"],
  [/The teacher took over\./g, "استاد نے خود سنبھال لیا۔"],
  [/Two explanations did not work\./g, "دو وضاحتوں سے بات نہیں بنی۔"],
  [/The teacher rejected two explanations\./g, "استاد نے دو وضاحتیں رد کر دیں۔"],
  [/No other way to explain is left\./g, "سمجھانے کا کوئی اور طریقہ باقی نہیں۔"],
  [/No new picture questions are left for this part\./g, "اس حصے کے لیے کوئی نیا سوال باقی نہیں۔"],
  [/The AI used all its (calls|time)\./g, "اے آئی کی حد پوری ہو گئی۔"],
  [/The AI call failed\./g, "اے آئی سے رابطہ نہیں ہو سکا۔"],
  [/The AI was too slow\./g, "اے آئی نے وقت پر جواب نہیں دیا۔"],
  [/The AI made two mistakes in a row\./g, "اے آئی سے دو بار غلطی ہوئی۔"],
  [/Simpler words were shown before, and it is still not clear\./g, "آسان الفاظ پہلے دکھائے جا چکے ہیں، بات اب بھی واضح نہیں۔"],
  [/Simpler words need the AI, and it is off\./g, "آسان الفاظ کے لیے اے آئی چاہیے، اور وہ بند ہے۔"],
  [/The simpler words were rejected\./g, "آسان الفاظ رد کر دیے گئے۔"],
  [/Simpler words did not work\./g, "آسان الفاظ سے بات نہیں بنی۔"],
  [/Shown in simpler words: picked the right pictures\./g, "آسان الفاظ دکھائے: صحیح تصویریں چنیں۔"],
  [/Shown in simpler words\. There was nothing to draw, so it was not checked with pictures\./g, "آسان الفاظ دکھائے۔ تصویر نہیں تھی، اس لیے سوال نہیں پوچھا گیا۔"],
  [/The student moved the board to step (\d+)\./g, "طالب علم بورڈ کو قدم $1 پر لے گیا۔"],
  [/A student has a question\./g, "ایک طالب علم کا سوال ہے۔"],
  [/The student has a question\./g, "طالب علم کا سوال ہے۔"],
  [/^(.+?) has a question\./gm, "$1 کا سوال ہے۔"],
  // drawings
  [/The AI did not draw this \((.*?)\)\. Try again, or use a prepared step\./g, "اے آئی یہ تصویر نہیں بنا سکی ($1)۔ دوبارہ کوشش کریں۔"],
  [/The AI did not draw this \((.*?)\)\. The step is as it was\./g, "اے آئی یہ تصویر نہیں بنا سکی ($1)۔ پہلے والی تصویر موجود ہے۔"],
  [/Left out: the AI took this for classroom talk, not for the lesson\./g, "بورڈ پر نہیں: یہ کلاس کی عام بات تھی، سبق نہیں۔"],
  [/Shown as text\. No picture yet for: (.*)/g, "صرف متن دکھایا۔ اس کی تصویر ابھی نہیں: $1"],
  [/Shown as text: the AI found nothing to draw\./g, "صرف متن دکھایا: بنانے کو کچھ نہیں تھا۔"],
  [/The AI made a new picture: (.*?)\. It is kept for next time\./g, "اے آئی نے نئی تصویر بنائی: $1۔ یہ آگے بھی کام آئے گی۔"],
  [/Left out of the drawing, no picture yet: (.*)/g, "تصویر میں شامل نہیں، ابھی تصویر نہیں ہے: $1"],
  [/Only the first sentence was drawn\./g, "صرف پہلے جملے کی تصویر بنی۔"],
  [/The checks rejected this drawing: /g, "جانچ میں یہ تصویر رد ہو گئی: "],
  [/Write a sentence first\./g, "پہلے ایک جملہ لکھیں۔"],
  [/This sentence is not waiting any more\.|This step is not in the lesson any more\./g, "یہ اب سبق میں نہیں ہے۔"],
  [/The picture was not made again \((.*?)\)\./g, "نئی تصویر نہیں بن سکی ($1)۔"],
  [/No AI key is set in \.env/g, "اس لیپ ٹاپ پر اے آئی کی چابی نہیں"],
  [/The sentence says UP, but a part falls\./g, "جملے میں اوپر ہے، مگر تصویر نیچے جاتی ہے۔"], [/The sentence says DOWN, but a part rises\./g, "جملے میں نیچے ہے، مگر تصویر اوپر جاتی ہے۔"], [/This sentence says NOT\. Check the picture\./g, "جملے میں \"نہیں\" ہے۔ تصویر دیکھ لیں۔"],
  // the microphone
  [/No internet\. Retrying automatically\. Speech during this gap may be missing\./g, "انٹرنیٹ نہیں ہے۔ خود دوبارہ کوشش ہو رہی ہے۔ اس دوران کے الفاظ رہ سکتے ہیں۔"],
  [/This browser has no speech recognition\. Use the typed box\./g, "یہ براؤزر آواز نہیں سمجھتا۔ جملہ لکھ دیں، یا کروم استعمال کریں۔"],
  [/Speech failed \((.*?)\)\. Check microphone access or use the typed box\./g, "مائیک نہیں چلا ($1)۔ مائیک کی اجازت دیکھیں یا جملہ لکھیں۔"],
  [/Speech could not start\. Check microphone access or use the typed box\./g, "مائیک شروع نہیں ہوا۔ مائیک کی اجازت دیکھیں یا جملہ لکھیں۔"],
  [/Review or remove waiting sentences before switching to live captions\./g, "پہلے رکے ہوئے جملے دکھائیں یا ہٹائیں۔"],
  [/Opening the saved transcript\. Try again in a moment\./g, "سبق کھل رہا ہے۔ ذرا بعد کوشش کریں۔"],
  [/Could not open the saved lesson\. Check browser storage\./g, "محفوظ سبق نہیں کھلا۔"],
  // files, accounts
  [/The notes could not be made\./g, "نوٹس نہیں بن سکے۔"], [/This file is not a picture\./g, "یہ فائل تصویر نہیں ہے۔"], [/This file is not a lesson file\./g, "یہ سبق کی فائل نہیں ہے۔"],
  [/The Dekho Class server is not running on this laptop\.|The server is not running\./g, "اس لیپ ٹاپ پر دیکھو کلاس نہیں چل رہی۔"],
  [/Roll number (.+?) is taken\./g, "رول نمبر $1 پہلے سے موجود ہے۔"], [/A roll number has letters and numbers only\./g, "رول نمبر میں صرف حروف اور ہندسے ہوں۔"], [/A PIN is 4 numbers\./g, "پن 4 ہندسوں کا ہوتا ہے۔"],
  [/That password is not right\./g, "پاس ورڈ درست نہیں۔"], [/Type a name, and a password of 6 characters or more\./g, "نام لکھیں، اور کم از کم 6 حروف کا پاس ورڈ۔"],
  [/Choose at least one day\./g, "کم از کم ایک دن چنیں۔"], [/The class must end after it starts\./g, "کلاس کا آخری وقت شروع کے بعد ہونا چاہیے۔"], [/These notes are not on this laptop\./g, "یہ نوٹس اس لیپ ٹاپ پر نہیں ہیں۔"], [/Sign in first\./g, "پہلے جوائن کریں۔"],
  [/^Check: /gm, "دیکھ لیں: "],
];
export const inUrdu = (text: string) => SAY.reduce((s, [from, to]) => s.replace(from, to), text);
export const say = (text: string) => (getLang() === "ur" ? inUrdu(text) : text);
