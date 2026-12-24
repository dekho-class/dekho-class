# Dekho Class

One Claude Code session is building the whole app. You may work in every folder.

**The product in one line:** the teacher approves a drawing, the student taps a confusing part, an AI agent explains it again and checks, and the app counts the result.

`PLAN.md` is the reference for details. The human gives you one phase at a time. **Build only the current phase, then stop and say how to test it by hand.**

Built already:

1. Board, teacher key, and the confused moment with the fake model.
2. The agent with real Gemini.
3. Urdu speech and sentence to drawing.
4. Offline replay, saved fixes, impact screen.

Still to build. Nothing here is dropped. Start each one when the human asks:

5. "Download lesson" and "Open lesson".
6. Two signs, on a separate `/signs` page first (section 6 of `PLAN.md`).
7. The `everyday_example` way of explaining.

Fixes from real tests come before new phases. If you think something should be skipped, say so and let the human decide.

## Rules

- Choose the simplest code that works. No extra features, pages or libraries beyond `PLAN.md`.
- Run `npm run check` before each commit. Commit after each working piece and push it to `main`. Never force push.
- Commits carry the human's name only. No AI co-author or session lines.
- Never commit `.env` or a key.
- Everything except the two AI calls and Chrome's speech recognition must work with Wi-Fi off. No CDN links.
- Never save camera video.
- Never invent results, users or sources, in the app or the README.
- If you are stuck on one problem for long, stop and explain it in plain words.
- Aim to finish features by Thursday 24 December, midnight. Friday morning is spare time. Last commit Friday 25 December, 1 p.m. Pakistan time.
