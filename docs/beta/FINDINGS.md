# User test before the press, 23 December 2026 (issue #4)

**What this is:** four AI agents played visitors on a build of this branch's first commits (`main` of
23 December plus the Feedback link), with the live city data and the real forecast. Each got a person
and tasks, saw only screenshots and could only tap, drag and type at a position. No code, no hints.
**What this is not:** real people, real phones or a real shoot. An agent does not get cold, bored or
lost at a street corner. Use it to find faults, not to claim that people like it.

How to repeat it: `scripts/usertest/session.mjs`. What was fixed is held by
`scripts/usertest/fixes.mjs` and `tests/unit/betaKit.test.ts`, `clockChange.test.ts`.

## Who, and what came out

| Tester | Setting | Tasks | Would use it again? |
|---|---|---|---|
| Lena, hobby photographer from Friedrichshain | Phone, German | 6 of 6 done, 3 with trouble | Yes, for the dates from her own street |
| Maya, travel photographer in New York | Phone, New York time | 5 of 6 done, 1 partly | Yes, and would check time and spot elsewhere |
| Kemal, architecture photographer, knows every bridge | Phone | 5 of 6 done; the bridge has no answer | Yes, at home, for a first idea |
| Inken, city magazine editor | Laptop | 4 of 6 done, 1 partly; no picture to print | "Not today": no proof photo |

All four liked the same thing: the view from the spot, and that the app says what it does not know.

## Fixed in this pull request

| Fault | Who | Checked by |
|---|---|---|
| On 28 March and 31 October 2027 the map's hour numbers were an hour off after the clock change: "09" set the clock to 10:00 | Kemal | Unit test against UTC times from the EU rule; browser |
| One tap on "Stand here" also opened the layers menu over the view | Lena, Kemal | Browser, real touch |
| No word anywhere that times are Berlin time | Maya | Shown to viewers whose clock differs; home page and calendar entry always |
| The line at the top read as the verdict on the chosen day; it is the next shot from today. It now says "Next:" | Lena, Maya, Kemal | Browser |
| After moving, the old spot's dates looked like the new spot's | Lena, Kemal | Old dates are faded until searched again; seen in the browser, no automatic check |
| "Nothing lines up" where buildings hid the dates 100 m from a spot with 16 | Lena | Browser (Oberbaumbrücke) |
| Under the Oberbaumbrücke: a flat "nothing", with the warning already gone. The warning now stays with the answer | Kemal | Browser and unit test |
| After one flight every shot on the ground kept the drone's camera | Kemal | Browser |
| "Moon" and "Streets" read as "show me these"; they switch them off. Off is now struck through | Lena, Kemal, Inken | Looked at; whether people now get it is open |
| The home page said trees are not checked while its own card warned of trees | Maya, Inken | Unit test on the wording |
| German home page: the first screen's words ran off a phone's edge | Lena | Browser at 390 px |

![German home page before, after, and its footer](../images/issue-4/german-home-before-after.jpg)
![Stand here before and after](../images/issue-4/stand-here-before-after.jpg)
![After: under the Oberbaumbrücke, after moving on, and seen from New York](../images/issue-4/bridge-stale-newyork-after.jpg)

## Open, by weight

| Finding | Who | Where it goes |
|---|---|---|
| No real photograph as proof. For the editor this alone decides the story | Inken | #3 |
| The spot has no name: "970 m NNE" and coordinates, no street or corner | Maya, Inken | #23 |
| No way to get to a place one knows: no search, and a tap or long press on the map does not stand one there | Lena, Kemal | #24 |
| On a cloudy day the first screen says "nothing worth it" before it says what the site is. Free or not, who makes it, press contact: not on the page. Two promises are stronger than the evidence | Inken | Fixed in #25; the press landline waits for its number |
| Changing full frame to APS-C turns 400 mm into 262 mm without a word (the picture stays the same). Exactly 400 mm is hard to hit | Maya | #26 |
| No answer for standing on the Oberbaumbrücke and four other bridges | Kemal | Known; needs bridge data (`docs/phone-test.md`) |
| German page, English planner | Lena, Inken | Known, said on the page |
| The verdict changed within an hour and nothing says how old the forecast is | Lena, Inken | #25: the page says when it fetched the forecast. When the weather model ran is not in Open-Meteo's answer |
| "Sun down Wrangelstraße" was read as sunset | Inken | Watch for it with real testers |

Not counted: taps on a panel still moving, a search that timed out, a blank viewfinder. The test
computer draws without a graphics card, so these may be its own doing. Speed was not judged at all.

## What the four could not tell us

- Whether time and place are right on site. Only photos with their capture time can (#3).
- Whether a stranger gets it in a minute on their own phone, in the cold.
- Whether anyone comes back a second week.

**Next question that can be proved wrong:** a photographer who has never seen the app, on their own
phone and without help, finds a date for a place they know within 5 minutes. If the one real tester
cannot, #24 comes before any press mail.
