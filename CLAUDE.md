# Dekho Class

One Claude Code session is building the whole app. Ignore the seats and the per-seat prompts in `PLAN.md`. You may work in every folder.

**The product in one line:** the teacher approves a drawing, the student taps a confusing part, an AI agent explains it again and checks, and the app counts the result.

`PLAN.md` is the reference for details. The human gives you one phase at a time. **Build only the current phase, then stop and say how to test it by hand.**

1. Board, teacher key, and the confused moment with the fake model.
2. The agent with real Gemini.
3. Urdu speech and sentence to drawing.
4. Offline replay, saved fixes, impact screen.

Do not start signs, `everyday_example`, or lesson download and open until the human asks.

## Rules

- Choose the simplest code that works. No extra features, pages or libraries.
- Run `npm run check` before each commit. Commit after each working piece and push it to `main`. Never force push.
- Commits carry the human's name only. No AI co-author or session lines.
- Never commit `.env` or a key.
- Everything except the two AI calls must work with Wi-Fi off. No CDN links.
- Never invent results, users or sources, in the app or the README.
- If you are stuck on one problem for long, stop and explain it in plain words.
- No new features after Thursday 24 December, midnight. Last commit Friday 25 December, 1 p.m. Pakistan time.
