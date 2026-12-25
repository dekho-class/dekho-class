import { existsSync, mkdirSync, renameSync } from "node:fs";

// npm run fresh: the app as on its first day. The teacher account, the classes, the students and the notes are moved
// aside, not deleted. The pictures the AI made stay, because each one was paid for. Stop the app first (Control + C).
const DIR = "server/.data", old = `${DIR}/old-${new Date().toISOString().slice(0, 19).replaceAll(":", "-")}`;
const mine = ["teacher.json", "school.json", "lessons"].filter(f => existsSync(`${DIR}/${f}`));
if (!mine.length) console.log("Nothing to clear: this is a fresh start already.");
else {
  mkdirSync(old, { recursive: true });
  for (const f of mine) renameSync(`${DIR}/${f}`, `${old}/${f}`);
  console.log(`Fresh start. The old account, students and notes are in ${old}. Now run: npm start`);
}
