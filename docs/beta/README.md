# Testing before the press (issue #4)

Decided by Tobias on 23 December 2026: there is one person to ask, not five to eight. So the test is
agents first, then Tobias, then that one person, then the press.

| Step | Who | Done when |
|---|---|---|
| 1. Agents as users | Agents | Done on 23 December 2026: `FINDINGS.md` |
| 2. Self-check, below | Tobias, 20 minutes, own phone | Yes or no to each line |
| 3. The one tester gets `BRIEF.de.md` or `BRIEF.en.md` | Tobias sends it, after the deploy | Answers are in `FINDINGS.md`, without the name |
| 4. Press gate, below | Agents check it | Every line holds |

Visits are not counted during the test.

## Self-check (after the deploy, on your own phone)

Knowing the app, you can't judge whether it is easy. You can judge whether it is true.

1. Stand somewhere in Berlin with a view of the tower and open the planner. Tap the arrow, "My location". Does the picture show the houses you see?
2. Is the sun or moon where the planner puts it, right now?
3. Tap the pin, then "Directions". Does the route end where you stand?
4. Take one photo at a minute the planner predicts, with location switched on. Write down day, time and place (issue #3).
5. Would you put your name to every sentence on the home page?

## Press gate

- The site with Impressum, privacy page and German home page is live (#21, then the deploy).
- One photo with its capture time and place matches the prediction (#3), and may be printed.
- The one tester finds a date for a place they know within 5 minutes and without help.
- No open finding that blocks or misleads: #23, #24 and #25 are done.

## After the press mail

The Feedback link is the wider test: at the foot of the home page and in the planner behind "?". It
reaches `CONTACT_EMAIL` (`src/lib/contact.ts`). One line per finding goes into `FINDINGS.md`.

## Files

- `BRIEF.de.md`, `BRIEF.en.md`: what a tester gets. Same facts in both languages.
- `FINDINGS.md`: what came out, and where each point went.
