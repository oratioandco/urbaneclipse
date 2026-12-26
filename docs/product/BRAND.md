# Urban Eclipse: brand

**State:** draft, waiting for Tobias to confirm

Observed on 26 December 2026 on the [live site](https://urbaneclipse.oratio.co/) and compared with a local build of `main` at `4eb033b`. The live site leads with the three-day shot list. The local build first explains who the planner is for, says it is free to use without sign-up, and shows maker and press information. The local build has a language switch, a German home page, named standing spots on shot cards, and a forecast fetch time. Live requests to `/de/`, `/impressum/` and `/datenschutz/` served the English home page. See the [live desktop at noon](brand/live-desktop-day.png), local [English desktop](brand/local-en-desktop-day.png) and [German phone](brand/local-de-phone-day.png) header crops, and the [recent handoff](../HANDOFF-2026-12-01.md).

## Name

| | Value | Source |
|---|---|---|
| Spelling | Urban Eclipse | [Live desktop header](brand/live-desktop-day.png), [home header](../../src/home/HomePage.astro#L64) |
| In a sentence | Use Urban Eclipse without an article as a subject in both languages. Existing German copy uses „zu Urban Eclipse“ for the press subject. German genitive example: **not found**. | [English about copy](../../src/home/copy.ts#L49), [German about copy](../../src/home/copy.ts#L151) |
| Never written as | An approved list of alternate or forbidden spellings: **not found**. The project shorthand `urbaneclipse` appears in the draft social notes and domain. The public display name has two capitalised words. | [Social notes](../../social/STORYLINES.md#L1), [live header](brand/live-desktop-day.png) |
| Line under the name | None in the header. The English hero elsewhere says “Line up the sun and moon with Berlin”. The German hero on main says „Sonne und Mond hinter Berlins Wahrzeichen“. | [Live header](brand/live-desktop-day.png), [English hero](../../src/home/copy.ts#L64), [German hero](../../src/home/copy.ts#L166) |

## For whom

A photographer in Berlin who wants to know what they can shoot nearby over the next few days, or who already has a spot such as the Lichtenberger Brücke in mind and wants the next viable date. These are the two scenarios the maker recognised from his own photography. A travelling photographer with fixed dates is a secondary, unconfirmed scenario. [Planning scenarios](SCENARIOS.md#the-scenarios), [home introduction](../../src/home/copy.ts#L49).

## Promise

**English.** Find where to stand in Berlin and when to be there to frame the sun or moon behind a landmark or down a street. [English home pitch](../../src/home/copy.ts#L43).

**Deutsch.** Finde heraus, wann Sonne oder Mond hinter dem Fernsehturm oder am Ende einer Berliner Straße stehen und von wo aus du das Motiv aufnehmen kannst. [Deutscher Einstieg](../../src/home/copy.ts#L146).

## Claims with proof

Only claims marked **yes** may be used in public copy, within the scope stated here.

| Claim | Proof (link, test, date) | May be said in public |
|---|---|---|
| A Berlin photography planner, free to use without sign-up. | Both home pages declare this on [main](../../src/home/copy.ts#L48); the [live planner](https://urbaneclipse.oratio.co/plan/) opens directly. Locally verified in both languages on 26 December. | yes |
| Find calculated times and standing spots for the sun or moon behind a Berlin landmark or along a street. Times are Berlin local time. | [Home examples](../../src/home/copy.ts#L64), and the [24 December date-change check](../beta/FINDINGS.md#planning-a-shot-and-changing-its-date-24-december-2026-issue-4) compare Berlin and New York browser clocks. | yes |
| Short-term cloud and rain estimates can help you decide what to try. The planner checks against modelled buildings and flags limits such as unchecked trees or horizons. | [Home verdict key](../../src/home/copy.ts#L56), [forecasts compared in Berlin](SCENARIOS.md#the-weather-is-worth-checking-three-days-before-not-a-week), [viewshed notes](../../src/miniature/README.md#the-siegessäule-and-the-brandenburger-tor). | yes |
| The planner preview is a rendered view of Berlin at the selected time and lens. | [English example caption](../../src/home/copy.ts#L70) and [sun and moon examples](#picture-style). | yes |
| A clear sky, accessible standing point, or unobstructed view is guaranteed. | [Proof shoot plan](../shoot-sheet-2026-12.md#on-the-day), [untested field conditions](../beta/FINDINGS.md#planning-a-shot-and-changing-its-date-24-december-2026-issue-4), and [standing point corrections](../HANDOFF-2026-12-01.md#2026-12-26-cached-map-data-issue-38). | no |
| Predictions are proven in the field to the second. | Six bridge alignments agreed within 0–3 seconds in an ephemeris comparison for disc centre crossing the tower axis. The first photographs support the geometry, with capture minute unverified. [Calculation comparison](../beta/FINDINGS.md#planning-a-shot-and-changing-its-date-24-december-2026-issue-4), [proof shoot sheet](../shoot-sheet-2026-12.md#first-photo-elsenbrücke-tue-22-december-about-0600). | no |
| All shots for every day of the year. | A [draft social line](../../social/STORYLINES.md#L28). [Planner coverage](../../src/miniature/README.md#the-days-the-shots-are-checked-for) has a bounded checked date range. | no |
| A field photograph may be reproduced as press proof. | [Press gate](../beta/README.md#press-gate) requires a verified capture time, place, and permission to print. | ask Tobias |

## Voice

- **Practical.** Start with the decision the photographer is making. “Is anything worth shooting?” leads the live page. [Live home screen](brand/live-desktop-day.png).
- **Specific.** Say where to stand, what lines up, and which day and time. Give the lens where it helps the reader picture the frame. [English shot example](../../src/home/copy.ts#L74).
- **Candid.** Name what could spoil the shot, and say when a check is incomplete. [Verdict key](../../src/home/copy.ts#L62), [horizon wording](../HANDOFF-2026-12-01.md#2026-12-20-phones-issue-5).

**Address in German** is informal singular *du*, as in „Tippst du auf ein Motiv …“. [German home copy](../../src/home/copy.ts#L164).

**Languages** are English first at the default `/` and in `/plan/`, with a German home page at `/de/` in the local build. The classic planner’s panel 05 has German copy. [Language routes](../../src/home/copy.ts#L37), [German planner note](../../src/home/copy.ts#L164), [repository language rule](../../AGENTS.md#L47).

**English examples**, written for this record using the [forecast labels and shot copy](../../src/home/copy.ts#L56).

| We would really write this | We would never write this |
|---|---|
| Pick a spot and see when the moon next crosses the tower. | Get the perfect moon shot from anywhere in Berlin. |
| All times are Berlin time, even if you open the planner before your trip. | The clock adjusts the shot to whatever time zone you're in. |
| Low cloud could hide the moon. Check again before you leave. | Clear skies guaranteed. Set your alarm. |

**Deutsche Beispiele**, eigenständig formuliert nach [Motivtexten und Wetterhinweisen der Startseite](../../src/home/copy.ts#L158).

| So würden wir schreiben | So würden wir nie schreiben |
|---|---|
| Such dir einen Standort aus und schau, wann die Sonne dort hinter der Turmkugel steht. | Mit Urban Eclipse gelingt dir jedes Foto vom Fernsehturm. |
| Wenn du noch unterwegs bist, stell dir den Wecker nach Berliner Ortszeit. | Der Planer zeigt dir die Aufnahmezeit automatisch in deiner Zeitzone an. |
| Für morgen sind tiefe Wolken angesagt. Schau vor dem Losgehen noch einmal in die Vorhersage. | Morgen hast du garantiert freie Sicht. |

## Colours

The roles describe the home page as rendered. PNGs are lossless sRGB captures of the live English home in Chrome 159 on macOS 27.2.1, with GPU off and reduced motion. “Phone” is a 390 × 844 viewport on that Mac. “Desktop” is 1280 × 800. The browser clock is fixed to 12:00 or 07:00 Berlin time on 26 December to get day and night through the site’s own rule. The forecast in these screenshots came from the live service. The forecast and shot art can change independently of the UI colours. [Theme rule](../../src/miniature/README.md#light-and-dark-one-rule-for-both-pages).

For repeat sampling, pixels start at `(0, 0)` in the top left. Use `(4, 90)` for the exposed background, `(width − 26, 30)` for the button fill, and `(width ÷ 2, 23)` for the bar. For text take the solid ink pixels of “Is anything worth shooting?” inside `(16, 116)–(380, 145)` on phone and `(95, 98)–(590, 144)` on desktop, clear of the antialiased edges.

| Role | Measured value | Where it appears | Picture it was measured in | Value in the code, if different |
|---|---|---|---|---|
| text | `#24221F` | Day heading | [Phone](brand/live-phone-day.png), [desktop](brand/live-desktop-day.png) | Same ([day ink](../../src/home/HomePage.astro#L202)) |
| light | `#F6F3EE` | Day page background | [Phone](brand/live-phone-day.png), [desktop](brand/live-desktop-day.png) | Same ([day background](../../src/home/HomePage.astro#L202)) |
| accent | `#D9772B` | “Open the planner” button, both themes | Day [phone](brand/live-phone-day.png), [desktop](brand/live-desktop-day.png). Night [phone](brand/live-phone-night.png), [desktop](brand/live-desktop-night.png) | Same ([accent and button fill](../../src/home/HomePage.astro#L259)) |
| dark | `#0E1120` | Night page background | [Phone](brand/live-phone-night.png), [desktop](brand/live-desktop-night.png) | Same ([night background](../../src/home/HomePage.astro#L234)) |
| text at night | `#ECE8DF` | Night heading | [Phone](brand/live-phone-night.png), [desktop](brand/live-desktop-night.png) | Same ([night ink](../../src/home/HomePage.astro#L234)) |
| bar in daylight | `#FDFAF5` | Composited header glass | [Phone](brand/live-phone-day.png), [desktop](brand/live-desktop-day.png) | `rgba(255, 253, 249, 0.7)`, [day pane](../../src/home/HomePage.astro#L217) over the page with [backdrop filter](../../src/home/HomePage.astro#L250) |
| bar at night | `#111528` | Composited header glass | [Phone](brand/live-phone-night.png), [desktop](brand/live-desktop-night.png) | `rgba(20, 23, 38, 0.6)`, [night pane](../../src/home/HomePage.astro#L234) over the page with [backdrop filter](../../src/home/HomePage.astro#L250) |

The palette above comes from the home UI. The older flat map has its own `--ue-*` colours, and the sun and moon use colours that depend on the sky. [Flat map styles](../../src/styles/daily.css#L3), [body appearance](../../src/lib/mapBodyLook.ts), [sky palette](../../src/lib/skyPalette.ts).

## Fonts

System stacks select the device’s fonts. Chrome’s platform font inspector reported Apple’s `.SF NS` (San Francisco) for the name and shot-list heading on the Mac at both widths. These are observations on macOS, including the phone-size viewport. Physical iOS, Android and Windows rendering was not measured.

| Role | Family and weights | Where it appears | File | Licence, and whether it covers logos, web and print |
|---|---|---|---|---|
| Home text, wordmark and headline | `ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif`. Body 400, name 700, list heading 750, CTA 650. Observed `.SF NS` on macOS. | [Live phone](brand/live-phone-day.png) and [desktop](brand/live-desktop-day.png) | [Home CSS](../../src/home/HomePage.astro#L246), [heading CSS](../../src/home/home.css#L19). Observed system font is `SFNS.ttf` on macOS. | **not found** in repo for San Francisco, Segoe UI or device fallback faces. Local system rendering is observed; permission to embed, use for logos, or use in print is unverified. |
| Main planner UI sans | `ui-sans-serif, system-ui, sans-serif`; base 400, clock 400, several controls 600. | [Main planner](https://urbaneclipse.oratio.co/plan/) | [Planner base](../../src/miniature/miniature.css#L62), [clock and controls](../../src/miniature/miniature.css#L282) | **not found** in repo for device fallback faces. Logo, web embedding and print rights unverified. |
| Flat map UI sans | `ui-sans-serif, system-ui, -apple-system, 'Helvetica Neue', Arial, sans-serif`. Base 400, map labels include 600. | [Earlier flat map](https://urbaneclipse.oratio.co/map/) | [System stack and labels](../../src/styles/daily.css#L14) | **not found** in repo for Helvetica Neue, Arial or device fallback faces. Logo, web embedding and print rights unverified. |
| Flat map display serif | `ui-serif, 'New York', 'Iowan Old Style', Georgia, serif` at 400. Actual selected face **not found** in this measurement. | Flat-map sheet title in CSS | [Serif stack](../../src/styles/daily.css#L15), [sheet title rule](../../src/styles/daily.css#L99) | **not found** in repo for New York, Iowan Old Style, Georgia or device fallback faces. Logo, web embedding and print rights unverified. |

## Logo

A clay Fernsehturm with the sun ring around its sphere. Full compositions include a round city tile. The symbol is rendered in Blender, and the planner intro rebuilds it in Three.js. [Blender scene](../../brand/logo_scene.py#L1), [planner intro](../../src/miniature/introLogo.js#L1).

| Version | File | Use on | Smallest size |
|---|---|---|---|
| Website mark and favicon | [64 px header mark](../../public/brand/mark-64.png), [32 px favicon](../../public/favicon-32.png), [ICO](../../public/favicon.ico) | Header on both themes and browser icon. [Header](../../src/home/HomePage.astro#L64), [favicon declarations](../../src/home/HomePage.astro#L28) | Header observed at 28 CSS px; PNG favicon declared 32 × 32. Approved minimum **not found**. |
| Light tower crop and city tile | [Light icon](../../brand/logo-light-icon.png), [light tile](../../brand/logo-light-tile.png) | 1024 × 1024 clay variants on transparent backgrounds. Published placement **not found**. | Approved minimum **not found**. |
| Night tower crop and city tile | [Night icon](../../brand/logo-night-icon.png), [night tile](../../brand/logo-night-tile.png) | 1024 × 1024 night variants on transparent backgrounds. The night tile composition is used in the draft social end cards. [Social review](../../social/REVIEW.md#L45) | Approved minimum **not found**. |
| Animated clay tile | [Three.js intro scene](../../src/miniature/introLogo.js#L1) | Planner intro, with the tile turning under a fixed alignment. | Approved minimum **not found**. |

## Picture style

Use the planner’s architectural clay render to show the alignment. The tight viewfinder frame puts the disc and the landmark together. The street view keeps the façades in frame so the viewer can see where the alignment happens. Light follows the modelled time of day, from clean gold at low sun to deep blue at night. [Clay aesthetic](../../README.md#the-plaster-void-aesthetic), [visual rules](../../AGENTS.md#L44), [draft social framing](../../social/STORYLINES.md#L7).

| Example | What it shows | Provenance and rights |
|---|---|---|
| [Sun behind the sphere](../../public/media/sun-sphere.jpg) | Tight tower crop with an orange halo and muted surroundings. | Planner render served as an example poster. [Home caption and shot](../../src/home/copy.ts#L70). Standalone reuse licence **not found**. |
| [Moon behind the antenna](../../public/media/moon-antenna.jpg) | Lit moon and antenna against a deep blue sky. | Planner render. [Home caption](../../src/home/copy.ts#L70), [NASA lunar imagery and OSM credits](../../README.md#credits). Standalone reuse licence **not found**. |
| [Street alignment](../../public/media/street-henge.jpg) | Low sun down a Berlin street, with the façades framing the sightline. | Planner render served as an example poster. [Home example video and poster](../../src/home/HomePage.astro#L113), [OSM credits](../../README.md#credits). Standalone reuse licence **not found**. |

## What must never appear

- A guaranteed result, guaranteed visibility or second-accurate field claim. For the proof shot, give the date, measured standing point, Berlin time and the alignment being tested. The disc centre crossing the tower axis and the moment of greatest overlap can be different. [Proof comparison and limits](../beta/FINDINGS.md#planning-a-shot-and-changing-its-date-24-december-2026-issue-4).
- A planner frame presented as a photograph, fabricated dates or mock planner UI presented as a screen recording. [Example caption](../../src/home/copy.ts#L70), [social film spec](../../social/film-a/SPEC.md#L36).
- Tilt-shift, vertical exaggeration, muddy golden-hour grading, or a separately styled sun or moon in each widget. [Repository visual rules](../../AGENTS.md#L44).
- Private capture metadata, tester names, infrastructure details or credentials. Public proof imagery needs verified timing and permission to print. [Public repository rule](../../AGENTS.md#L36), [press gate](../beta/README.md#press-gate).

## Channels

| Channel | Address | State (live / planned / not found) |
|---|---|---|
| English website and planner | [Home](https://urbaneclipse.oratio.co/), [planner](https://urbaneclipse.oratio.co/plan/) | Live, checked 26 December. |
| German website | [German home](https://urbaneclipse.oratio.co/de/) | Planned for deploy. The live path served English home on 26 December. [Local build crop](brand/local-de-phone-day.png). |
| Earlier website views | [Flat map](https://urbaneclipse.oratio.co/map/), [classic planner](https://urbaneclipse.oratio.co/classic/) | Live routes, checked by page title on 26 December. [Role of older views](../HANDOFF-2026-12-01.md#2026-12-18-one-way-in-issue-7). |
| Press and feedback | [Public project email](mailto:urbaneclipse@oratio.co) | Live feedback address. The press block with the landline is in the local build. [Contact source](../../src/lib/contact.ts#L13), [press test and gate](../beta/README.md#press-gate). |
| Social | Public account address **not found**. | Planned formats and internal cuts. [Storylines](../../social/STORYLINES.md#L1), [review notes](../../social/REVIEW.md#films). |
| App stores | Listing **not found**. | No current plan for a native app. [Planning scenarios](SCENARIOS.md#what-it-needs). |

## Gaps

| Gap | Why it matters | Who can close it |
|---|---|---|
| `PRODUCT.md` **not found**. The audience here comes from the observed photography scenarios and the home page. | The brand and any future product brief should describe the same photographer. | Tobias |
| German genitive usage and approved forbidden spellings **not found**. | Writers need a canonical answer when usage outside the current copy comes up. | Tobias |
| Live site serves older copy and falls back on the German and legal paths. Live phone layout also extends beyond the 390 px viewport in the capture; the local German render fits. | A local copy or layout claim needs a deploy check before promotion. | Tobias for deploy, agent for verification |
| Live card phrases include “clear here”; the handoff documents “horizon unchecked” on main. | Tree, building and horizon checks have different limits. Use the scoped claims above. | Agent after deploy |
| Font licences **not found**; flat-map serif selection and physical phone or Windows font measurements **not found**. | The system-face measurements cover the documented Mac only. Logo, embedded webfont and print use need their own rights information. | Agent can measure; Tobias can confirm usage rights |
| Approved logo minimum sizes and a published placement for the light renders **not found**. | The 28 px header is an observed use. New sizes and placements have no verified guidance. | Tobias |
| Standalone reuse licences for the planner posters and rendered logo artwork **not found**. | Website use and source credits do not establish third-party publication rights. | Tobias |
| Public social account address and app-store listing **not found**. | The storyboards and review renders are internal material. | Tobias |
| A reusable proof photo with recorded time, standing point and print permission **not found**. | The key press test is whether the disc centre crosses the tower axis within 10 seconds of the prediction from the measured Treptowers spot on 21 January 2027, using a checked camera clock. [Shoot sheet](../shoot-sheet-2026-12.md#the-planned-dates), [press gate](../beta/README.md#press-gate). | Tobias |
