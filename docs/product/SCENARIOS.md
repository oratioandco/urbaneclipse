# How photographers plan, and what that needs from Urban Eclipse

24 December 2026, for issue #4. Tobias asked two things: which planning scenarios are real, and
whether they need more functions, accounts or a phone app.

## The short answer

1. **Two scenarios carry the product:** "what can I shoot near me in the next days" and "my place,
   its few dates a year, and is the sky clear when one comes". The second is the
   one we serve worst.
2. **More functions: yes, three.** A distance filter, saved places, and dates that go into the
   calendar with a reminder to check the weather.
3. **Accounts: no.** Nothing in the scenarios needs one. A place can live on the phone, in a link
   and in the calendar.
4. **Phone app: not now.** Only one thing would call for it: a message that comes by itself when the
   sky clears. A web page saved to the Home Screen can do that too. First find out whether people
   use the reminder.

## The scenarios

Scenarios 1 and 2 are Tobias's own. The others are inferred from the user test with AI agents
(`docs/beta/FINDINGS.md`), from published accounts and from our numbers below. **No photographer
other than Tobias has confirmed any of them yet.**

| # | Scenario | Today | Missing |
|---|---|---|---|
| 1 | **Near me, soon.** "I have tonight or the weekend. What is worth it within 2 or 5 km?" | All of Berlin's shots for three days, with a weather verdict | A distance filter. Until this change, also where the shot is |
| 2 | **My place, all year.** "I know the Lichtenberger Brücke. When is the sun or moon behind the tower, and will it be clear?" | The year's dates from one spot, but hidden: Stand here → More → Dates. New: the best of them into the calendar at once, each with a weather check three days before (#31) | Saving the place (#32). Dates that are easier to find |
| 3 | **Fixed dates.** "I am in Berlin from 10 to 14 March" or "the client needs it by May" | One day at a time | A list over a range of dates, best first |
| 4 | **The day before.** "It is on my list for tomorrow. Do I set the alarm for 5?" | The verdict, if one opens the app and finds the shot again | One tap from the reminder to the verdict |
| 5 | **On site.** "I stand here. Is it the right spot, and to the second?" | The view from here, the clock to 5 seconds, directions | Works; a real photo as proof is still missing (#3) |

Left out on purpose, because nothing we know supports them: sharing in a community, booking trips,
a picture gallery, editing, and other cities.

## What the numbers say

### The bridge is as rare as you say

One fixed spot, south side, middle of the Lichtenberger Brücke (52.51110, 13.49918), 2021 to 2025,
passes with the disc at least 0.8° up, compared with the cloud of that hour.

| Shot at the TV tower | In five years | With a clear sky |
|---|---|---|
| Nearly full moon (90 % or more), sun down | **5** | 3 |
| Moon 10 to 90 % lit, sun down | 19 | 7 |
| Low evening sun | 65, in two runs a year: 5 to 12 April and 30 August to 5 September | 30 |

- In 2023 there was no nearly full moon at all. Missing one can cost a year.
- The sun is kinder: a run lasts about a week. Nine of the ten runs had at least one clear evening.
  The run of April 2021 had none.
- In 2027 from this spot: full moon on **21 February, 06:58**, in twilight; evening sun **6 to
  12 April** and **31 August to 5 September**; a 90 % moon on **11 November, 03:45**.

So a list of the next three days is no use here. The date has to find the photographer.

**Trying this scenario found a fault.** From this very spot the planner said "Buildings hide all 12
dates", although it sees the tower. It had checked with an old height of the bridge's deck. Fixed;
it now gives 14 January 23:35, 21 February 06:58, 8 April 19:36 and more. The first two match the
dates worked out separately for `docs/shoot-sheet-2026-12.md`.

### The weather is worth checking three days before, not a week

How often it turned out clear when the forecast said clear (ECMWF, Berlin, 1 October to 20 December
2026, every hour; clear by chance: 26 %):

| 7 days before | 5 days | 3 days | 2 days | 1 day |
|---|---|---|---|---|
| 31 % | 47 % | 57 % | 62 % | 71 % |

A week ahead says next to nothing. Three days ahead is a fair "keep it free". The evening before is
the decision. Beyond three days the year's dates now say "still uncertain"; an opened shot does not yet.

### Near me is a real filter, not an empty one

Different shots a day, from the app's own shot list. Each figure is a week's average; the range is
over three weeks (late December, late March, mid-June):

| From | Within 2 km | Within 5 km | All Berlin |
|---|---|---|---|
| Alexanderplatz | 1.0 to 1.3 | 4.6 to 5.9 | 19 to 22 |
| S Wedding | 0.7 to 3.0 | 4.1 to 5.9 | |
| S Lichtenberg | 0.4 to 2.0 | 2.4 to 7.4 | |
| S Neukölln | 0.1 to 2.3 | 1.7 to 6.0 | |

Within 2 km there is about one a day, within 5 km a handful. The filter should start at 5 km.

### Others work the same way

A published account of the moon behind One World Trade Center from 25 miles away: the first try
failed under "a layer of clouds and haze", the next date was three months later, and the shot
"only happens a few times a year"
([Alpha Universe](https://alphauniverse.com/stories/behind-the-shot-a-super-telephoto-view-of-the-moon-behind-one-world-trade-from-25-miles-away/)).
That is scenario 2, step by step. It is one account, not a survey.

The counterexample to "no app needed": [Photo Scout](https://apps.apple.com/app/id1629921985), a native
app, says in its store text that it sends a message when a photo opportunity comes up. So the wish
for D exists somewhere. Whether our users have it is open.

## What it needs

| Step | Serves | Account? | App? | Our server? |
|---|---|---|---|---|
| **A. Near me:** 2, 5 or 10 km from where you are or from a place | 1 | No | No | No. The position stays on the phone |
| **B. My places:** save a spot, see its next good dates first | 2, 4 | No | No | No |
| **C. Dates into the calendar (built, #31):** the best dates of a place, each with "check the weather" three days before; the entry opens the verdict | 2, 3, 4 | No | No | No |
| **D. It tells me by itself:** a message when a date of my place turns clear | 2, 4 | No, but we would store a place and an address for messages | A page on the Home Screen is enough | **Yes** |
| **E. App in the stores** | No scenario of its own | – | Yes | – |

**Order: C is built. A next (#30), then B (#32). D only if C is used. E only if D is wanted and does not work as a web page.**

Why C before B: iPhone Safari may delete what a page has stored after seven days of use without a
visit to it ([WebKit](https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/)). A
place visited twice a year would be gone. The calendar keeps it. A page on the Home Screen has its
own count and is safer.

What D would bring with it: a privacy page change, a server that runs every day, and on the iPhone a
page the user has put on the Home Screen
([WebKit](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/)). The free weather
service allows sites without subscriptions or advertising
([Open-Meteo](https://open-meteo.com/en/terms)); a paid Urban Eclipse would need its paid plan.

## Next question that can be proved wrong

Someone who knows a place puts its dates into their calendar, and opens the app again from the
three-day reminder. If the one real tester and Tobias do not do that for the February dates, a
message that comes by itself (D) will not save it, and an app will not either.

## For the press and launch

- "Nearly full moon behind the tower from this bridge: five times in five years, three of them
  under a clear sky" is a story. "A photo planner" is not. Use it only with these limits: one spot,
  the TV tower, cloud from a weather model.
- 21 February 2027 is the date to build towards, with the proof photo (#3).

## How this was measured, and its limits

- **Passes:** the app's own search (`enumerateVantageWindows`), whose bridge passes were checked
  against JPL positions (`docs/accuracy-audit-2026-11.md`). One spot; a few metres along the bridge
  shift the moment, and the far end shifts the dates.
- **Past cloud:** Open-Meteo's archive for Berlin, low and mid cloud together 30 % or less counts as
  clear. A model's hourly picture of the area, not what a camera saw. Buildings and haze not counted.
- **Forecast:** Open-Meteo's archive of earlier runs; clear means total cloud 50 % or less. "Turned
  out" is the model's own latest run, not an observation, so the real figures are probably lower.
  One autumn. Two other models over other weeks showed the same fall.
- **Near me:** every shot in the app's list, before weather. A run of similar days counts each day.
