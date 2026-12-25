# The planner (Berlin miniature)

A white model of Berlin from the real LoD2 buildings, with real sun shadows, in Three.js.
It lives at `/plan/` (`src/pages/plan.astro`); `/` is the landing page (`src/pages/index.astro`),
which forwards old planner links (`/?date=…`) to `/plan/`. The earlier daily map is at `/map`,
the first planner at `/classic`; both stay in the repo.

The landing page's clips and stills (`public/media`) come from the planner itself:
`node scripts/miniature/record_clips.mjs <url>` records them frame by frame against a build.

## Data

The city geometry (`public/city`, about 80 MB in 1,070 files) is not in git. Build it, then
upload it to the server volume that nginx serves at `/city/`:

    node scripts/miniature/build_city.mjs data/berlin-9km
    python scripts/miniature/build_terrain.py data/viewshed/ground.npz   # needs numpy, pyproj
    python scripts/miniature/build_map.py <checkout with data/streets/osm>
    node scripts/miniature/build_trees.mjs          # the tree register, cached in data/trees
    rsync -az --delete -e "ssh -i ~/.ssh/id_ed25519_hetzner" public/city/ "$PLASTERVOID_HOST":/data/plastervoid/city/

After a rebuild, bump `CITY_VERSION` in `main.js`, since the files are cached for 30 days.

## Run

    npm run dev        # then http://localhost:4321/plan/?stats&date=2027-03-22&time=1020

URL options: `date`, `time` (minutes after midnight), `at=lat,lon`, `look=heading,pitch`,
`lens`, `cam` (these four open eye level; the address keeps them up to date, so it can be
shared), `nointro`, `mode` (top, iso, free), `height`, `shadow`, `budget`, `stats`.
The panel's state can be opened from the address too, without storing it: `sheet=peek|half|full`
(phone), `panel=rail` (900 px and wider), `more=open` and `minimap=open` (eye level).

Every surface that floats on the map is the one `.surface` in `miniature.css`: frosted glass
(`--glass`, `--glass-deep` for panes with small text, `--glass-blur`). A blur is redrawn whenever
the map moves behind it, so `glass.js` watches the frames during drags and swaps it for
near-opaque paper after three rough drags in a row (`glassBudget.js`, tested); `glass=off` starts
without it. The landing page uses the same glass for its header.

## The panel

One block of markup in `plan.astro` (`.bottom` > `.panel`), three shapes, all in `miniature.css`:

- **Phone:** a bottom sheet at one of three heights. Peek is one line, the next shot in full
  (`peek.js`, wordings in `shotWords.js`). Under it one bar (`.viewbar`: which view, and for the
  day view which day) and two views, one timeline at a time: "Next 3 days" (the overview strips of `sparkstrip.js`, then the home page's cards: the next
  shot wide with its countdown, and each day's best shots as a grid, `planmode.js`) and "This day" (the day view, `dayview.js`, which is also the time control,
  and the day's list, `daylist.js`). Half shows the top of the view that is up, full the list
  under it. `sheet.js` does the dragging, snapping, Escape, back button, the drop to peek when
  the map moves, and remembers the height; its rules are pure and live in `sheetHeights.js`.
- **900 px and wider:** the same content as a side panel that folds to a rail (`sheet.js`).
- **Eye level:** a floating ticket: what lines up, the time scrubber, and the camera's rows
  behind "More"; the minimap waits behind a corner button (`chrome.js`).

The time lives in the `#time` input, as it always has. The day view's thumb writes to it and
fires its `input` event, so `clock.js`, `lighting.js` and `link.js` follow; the input stays over
the timeline, unseen, as the slider for keyboards and screen readers. Days are Berlin's own:
23 or 25 hours when the clocks change, so the panel takes a day's end, its wall-clock minutes
and its three-day steps from `dayMath.js` (over `berlinClock.js`), never from `+ 86_400_000`. Verdicts are words with a
reason, never a bare dot, and every one comes from the one grade, `assess` in `verdict.js`.
Sun, moon, marks, icons and tooltips come from `bodies.js`, `marks.js`, `icons.js` and
`controlNames.js` (see `docs/ICONS.md`); `bodyAt.js` gives the body of an instant. The day view's arithmetic is in `dayTimeline.js`.
All three pure files are tested in `tests/unit/panel.test.ts`. `main.js` reads `.bottom`'s
height as what covers the map from below, so `.bottom` is only ever as tall as what really
sits at the bottom of the screen (zero for the side panel).

### The day's shots, for the planner and the home page

`dayShots.js` works out a day's shots and is the only place that does: `computeDayPaths` (the
tower's paths), `computeLandmarkPasses` (the Siegessäule's and the Brandenburger Tor's),
`collectRows` (every shot, in time order) and `dayShots` (all of it, from the city data
alone). It has no three.js and no DOM, so the home page (`src/home/`) loads it without
the planner. In the planner, `plan.js` puts the paths into scene coordinates and keeps each
day's landmark passes, and `daylist.js` adds `go` to each row (fly to where to stand). A list
of several days drops the 00:00 repeat of a pass that runs across midnight
(`withoutContinued`): home's grid and the planner's "3 days" list do; the planner's "1 day"
view keeps that row, since it is all that day has of the pass.

A link can name its shot: `?date=…&time=…&shot=sphere-sun` (or `sphere-moon`, `antenna-moon`,
`viktoria-sun`, `quadriga-moon`, `street-sun:Sonnenallee`; `shotKey`). `link.js` then opens it as a tap on its card would:
it finds the day's row (`findShot`), searches for a confirmed clear spot and puts the shot's
card on the ticket. A link without `shot`, or one whose row the day does not have, opens at
its own `at` and `look` as before. Home's cards link this way (`planLink` in `src/home/grid.js`).

### A row opens onto its shot, or is not listed

A row names a picture and a place. Four things keep the two together:

- **Its own spots.** A tap or a `shot=` link flies to the row's spot and checks the sight line
  there against the full-detail buildings (`pointer.js` `clearAt`). If that spot is blocked the
  planner tries the row's other spots and nothing else: for the sphere the spots of other
  minutes of the same pass (`alternates`, each with its own minute), for the antenna further
  spots on the same line at the same minute (`standOthers`, all with the moon on the mast and
  off the sphere). It no longer searches along the line, which found clear views of the tower
  from which the sun stood on the antenna or the shaft. When none is clear it says so in a
  toast; it used to say nothing.
- **The scene mask.** The viewshed (LoD2 roofs over DGM1 ground) and the scene (the same roofs
  as meshes over a terrain of 40 m cells) disagree in places. `public/viewshed/fernsehturm-scene.json`
  lists the places the scene refused; `loadViewshed` blocks 8 m round each (`applySceneMask`:
  the spot's 5 m cell and the ones touching it), so the pipeline offers another spot or drops
  the row. It was 25 m, and one refused spot took the next minutes' spots of the same pass
  with it, untested: 478 of 778 passes that had left the year's list had a usable spot. The
  list is measured in two steps. `scripts/adversarial/crawl.test.ts` asks the scene about every
  tower row's own spots (`__mini.shotShareAt`) and repeats until the year's list is stable,
  about fifteen rounds in under an hour; then
  `node scripts/adversarial/rows.mjs --kinds=antenna,sphere,landmark --mask=public/viewshed/fernsehturm-scene.json --trees=public/viewshed/trees-in-the-way.json`
  opens every row of the year through the planner and adds what still fails; build and run
  again until none does. Both hold for the year they were run over: run them again when the
  pipeline's rules or the city data change.
- **Open water.** The viewshed knows buildings and ground, and open water has the best view of the
  tower there is: 145 rows of the covered days stood in the Spree, the canals and the lakes.
  `public/viewshed/water.bin` marks the water on the tower viewshed's grid, less the bridges one
  may walk on; `loadViewshed` turns it into `VIEW_WATER` (`applyWater`) and no shot is offered
  there. A pass over the river is still one pass: its length is judged by the view, and the row
  stands on a dry spot of it, or is dropped when there is none (`pathInView`, `collectRows`). A
  5 m cell that water touches counts as water, so the very edge of a quay and footbridges
  narrower than a cell are not offered. Rebuild: `python scripts/build_water.py` (OpenStreetMap
  through Overpass, kept in `data/water`), then the crawl below, since spots move.
- **One name.** `towerSentence` (towerShots.js) words the tower's passes for the day list, the
  ticket and "From here" (`targets.js` `stateText`); a sphere row's sentence is what
  `bodyAgainstTower` sees from its spot at its instant, and "From here" classifies a pass at
  its own instant too, not at the best whole minute. `litPercent` (spectacle.js) is the moon's
  share at the shot's minute everywhere. `rowCheck.js` `rowSeen` says whether a row's promise
  holds from an eye point: the sweep and the tests use it.

### What "clear" means, and trees

`pointer.js` `clearAt` no longer asks one ray to the disc's centre. `shotVisibility.js` casts
five rays to the disc (centre and rim) and five to the outline of what it stands behind (the
sphere, the stretch of mast the moon crosses and a disc's width of mast below it, the figure)
through the full-detail buildings; a
spot is clear when the centre is seen and at most one ray in five of each is hidden. The
hand-built landmarks (`landmarks.js`: the towers at Alexanderplatz, the Estrel, the domes) are
no city tiles, so `clearView` does not see them; `shotVisibility.js` casts its rays through
them too. Before, rows opened onto a tower block's wall and called it clear (19 February 2027,
2:10 PM, the sphere from 520 m NNE).

Trees are a second, softer measure, against the city's tree register (`trees.js`: each tree a
crown of its listed height and width; woods inside parks are not in it). The measure is of the
trees as the scene draws them (`shotVisibility.js` `treesAlong`, `treeInRay`): each crown an
ellipsoid of the drawn size and its trunk under it, from the eye itself outward, so a tree at
arm's length counts (20 June 2027, the antenna: the frame was foliage and the row said only
"trees unchecked").

**The leaf season is one rule, in `src/lib/season.ts`:** broadleaf trees are in full leaf from
May to October, bare from December to March, and turn through April and November; they count
as in leaf from mid-April to mid-November. The scene draws a bare crown at 18 % of its width
(conifers keep theirs), the measure uses the same width, and the words follow:

- In leaf, a spot from which the trees hide more than one ray in five of the disc or of the
  target has "street trees in the way" on the card, the ticket, in "From here" and in the
  calendar entry, "street trees in the way here, per the tree register: look for a gap" in its
  small print, and counts half, so it does not make a day's three.
- Out of leaf the same spot has "bare trees in the frame" and loses nothing, unless the bare
  trees still hide more than half of the disc or of the target: then it is "street trees in
  the way" and half, as in leaf.
- Every other row says "trees unchecked".

Among a row's own spots the planner takes the first that is clear of buildings and of that
day's trees, else the first clear of buildings, and the pipeline does the same from the list:
`public/viewshed/trees-in-the-way.json` holds the measured places, in full leaf (`spots`) and
bare (`bare`).

A street is held to the same rule. Its own trees line it, and which of them cross a low sun
depends on where one stands: the planner starts at the street's near end and, when trees cross
the disc from there, tries every 60 m along the street up to 600 m either way for a place from
which they do not (`pointer.js` `streetStand`). What is left is measured and said like any
other shot. A street's entry in the list is its place and how high the body stands down it, to
the degree, since the same street has the sun at one degree one week and at four the next.
Trees are asked for 1.5 km down a street, buildings for 600 m.

### The days the shots are checked for

The mask and the tree list are measured for a stretch of days and say which
(`covered: { from, to }` in both files; `loadViewshed` puts it on the tower's viewshed). The
spots of a row are worked out anew for each day, so past the last covered day the lists know
nothing about them: 7 of 316 tower rows did not open there and 131 of 156 with trees across
the shot did not say so. So no shots are listed outside the covered days (`dayShots.js`
`dayCovered`, in `collectRows`): the day list, the three days, the home page and `/map` are
empty there, "From here" searches no further, and the date fields stop at the last day, with
the line "Shots are checked up to 27 Jan 2028" once the chosen day is within a month of it.

`npm run build` warns in the console when the last covered day is under 60 days away
(`astro.config.mjs`). To move it on, with a build served (`npx astro preview --port 4471`):

```sh
FROM=<today> DAYS=430 FRESH=1 BASE=http://localhost:4471 CACHE=<dir> npx vitest run -c scripts/adversarial/vitest.config.ts
npm run build        # the lists are part of the build
node scripts/adversarial/rows.mjs --from=<today> --days=430 --mask=public/viewshed/fernsehturm-scene.json --trees=public/viewshed/trees-in-the-way.json
```

The first takes about an hour and a half and writes both files; the second opens every row
through the planner (about an hour) and must end with no failing row. Build and repeat the
second if it added places. `FRESH=1` starts both lists over, which a change to the pipeline's
rules or to the city data needs; without it the crawl extends what is there.

### A row's words

A sphere row is one pass from one spot: its instant is the one nearest the middle of a clear
stretch of the path (ended by any building in the way for more than three minutes), its spot is
worked out for that instant (not read off the path's drawn points, which lie metres off), and
its stretch is the whole minutes the disc is on the sphere from that spot, as "From here"
counts them from there. "other spots 3:43 PM-6:48 PM" follows when the path offers more. Two
rows that are one pass told twice (the same body, the same words for the place, stretches that
touch: a blocked minute or two between them, thirty metres apart) are one row, which keeps
both rows' spots and says the stretch they serve as its other spots (`joinNeighbours`). An antenna row names the distance of the spot it opens
at ("6.3 km ESE"), with the stretch of the line in brackets. A landmark row's stretch is the
minutes the disc is on the figure from its spot, which is what "From here" lists for the same
place. A bearing between two path points goes the short way round north (`dailyPaths.ts`
`interpolate`): a spot 352 m north of the tower read "350 m S". Under an open tower row the
eye-level line says the row's own sentence while the body is on that part of the tower. A moon
the sky of its minute does not show is not listed (`moonShows`), nor a street whose near end
lies outside the 9 km of the model.

### The few of a day

The next shot is the earliest of the few each day shows (`dayPicks`): the home page's "Up
next", the planner's one line and the first row of its list (which reads by the clock) are one
rule. A henge that stands for others carries them (`others`): "and 2 more streets" is a button
under its row and under its card on the ticket.

"Next 3 days" shows three shots a day (`planmode.js`), chosen by `pickTop` (spectacle.js):
henges of one body within twelve minutes down streets within 15° of each other are one sight
(the best one, "and 2 more streets"), and a second shot of a kind and body counts 0.95 times,
so close scores give different kinds. The moon by day loses along a ramp (`paleMoon`: nothing
with the sun 3° down, all of it from 9° up, down to 0.7 for a full moon and 0.55 for a quarter),
the same for every moon row and for "From here". A henge that runs across midnight is one
moment, on the day of its peak (`streetMomentsOfDay`).

### Photo spots on the map

Each sun or moon shot behind the sphere on the chosen day has a ring on the map where you stand
for it (the tower mark of marks.js, in the body's colour), with its minute next to it. Tower
street rows also show the street's name. A tap opens the shot the same way its row in the list
does. The list comes from `shotSpots()` in daylist.js and is drawn by `drawShotSpots` in
overlay.js. The rings follow the Tower layer and the Sun and Moon switches, and the hour labels
keep clear of them. They show the geometry whatever the weather, so on cloudy days the map still
shows where each shot is.

### Tower streets

Streets with the Fernsehturm down the middle of the road, on any day: the layers menu's "Tower
streets" row (`layers.towerStreets`, off by default). The list is static,
`public/streets/tower-streets.json`, built offline:

    node scripts/fetch_streets_osm.mjs      # OSM roads into data/streets/osm (skips what is there)
    # or, when Overpass refuses (it did on 2026-12-01), from Geofabrik's Berlin extract:
    python scripts/streets_from_pbf.py berlin-latest.osm.pbf   # needs pip install osmium
    node scripts/build_tower_streets.mjs    # needs public/viewshed/fernsehturm.bin

The rule is `src/lib/towerStreets.ts`. Standing in the middle of a straight street (at least
200 m, with walls along half its length unless it is no wider than an avenue: Karl-Marx-Allee's
houses stand back behind its trees), the tower counts when it stands inside the
opening of the street's far end, seen from there ("down the street"), or within half of it ("in
the middle"). The far end must be at least 250 m ahead and the tower at least 400 m away. The
tower's viewshed decides where its sphere is in view, and its building cells give the street's
width. Of each stretch that passes, the far end is the stand point: it has the most street ahead
and the most compression.

Trees rank them once the register has loaded (`rankTowerStreetsByTrees`): along each stretch,
every 15 m from the far end, five rays to the sphere (centre, top, bottom, sides) through the
crowns and trunks the scene draws (`treesAlong`, `treeInRay`), in leaf and bare. The first spot
where trees hide no more than `MAY_HIDE` is where the ring sits and a tap opens. In the season of
the planner's date a street is `clear`, `winter` (clear only once the leaves are down) or
`trees` (`treeStatus`); the last two are drawn faded, without the ring's dot, under the clear
ones, and the toast says which.

**The badge.** A sun or moon tower shot whose pass has a spot on a tower street carries
`towerStreet` (`dayShots.js`: the pass is walked in 20-second steps, since the spot crosses a
street sideways at up to 15 m a minute; `towerStreetAt` in `src/lib/towerStreets.ts` decides
"on the street": the middle half of the road, along the marked stretch). The row scores
`TOWER_STREET_SCORE` (1.25) times more, its detail ends "tower down Karl-Marx-Allee at 4:12 PM",
the spot joins its alternates, and its card shows a "Tower street" pill beside the verdict. In
the year from 2026-12-02 that is 132 of 3,635 tower rows: Prenzlauer Allee 55, Singerstraße 31,
Karl-Marx-Allee 22, Oranienburger Straße 15, Frankfurter Allee 4, and a few more. The list is
fetched alongside the city and set (`setTowerStreets`) before the first rows; the home page
does the same.

On the map (`overlay.js` `drawTowerStreets`) a stretch is a dashed ink line, so it reads apart
from the sun's orange and the moon's blue, with a ring at its stand point. A tap on the ring
(`towerStreetsLayer.js` `openTowerStreet`) stands you there facing the tower, with a lens that
shows all of it, and opens "From here", which searches when the sun or the moon goes behind the
tower from that spot.

### The Siegessäule and the Brandenburger Tor

The sun or moon behind the Viktoria on the column and the quadriga on the gate are rows of a
day like the tower's (`landmarkShots.js`, hooked into `collectRows`): `kind: 'tower'`, their
own `landmark` (the sprite) and `target` (the landmark's id), `where: 'viktoria' | 'quadriga'`,
and `at`, `look`, `lens`, `openAt`, `stand`, `score` as a tower row has them. The list's
Landmarks switch (`layers.landmarks`: the chip above the list and the "Landmark alignments"
row of the layers menu, one switch) is theirs; Tower is the TV tower's alone.

On the map they are drawn as the tower's day path is (`plan.js` `app.landmarkPaths` and
`app.landmarkSpots`, `overlay.js`): the stretch of street the stand point runs along during
the pass as a path in the body's colour, and the tower mark of `marks.js` on the spot of the
row's own minute. A tap on the mark opens that shot. At eye level, with such a shot open
(`app.ticketShot`), `landmarkView.js` gives the status line ("Sun behind the Viktoria in 4 min
(17:49)", "… now", or how many degrees beside it from where one has walked to) and the
viewfinder's caption ("Siegessäule 1.1 km · sun 1.2× the Viktoria, in frame: Viktoria 7.4%, sun
9.1%"), where both otherwise speak of the TV tower. The ticket names the landmark by its
`shortest` name ("Brandenb. Tor") and puts what follows the name on a second line when one line
is too narrow, so nothing is cut by an ellipsis.

The geometry is `src/lib/landmarkStands.ts`, and it is narrow by nature:

- **Height.** The figures are 23 m and 63 m up (gate 20.3 m, quadriga's tip about 26 m; Viktoria
  8.32 m on a monument of about 67 m: de.wikipedia). A 0.52° disc is as wide as half the figure
  is tall from 314 m (gate) and 457 m (column); closer than that no shot is offered. So the body
  stands 1° to 4° up for the gate and 2° to 8° for the column, and each minute has exactly one
  stand point, which runs along the street at up to 40 m a minute.
- **Where one may stand.** Only on strips of open ground whose axis runs through the landmark,
  because the Tiergarten's woods are in no data here: Straße des 17. Juni east (to Platz des
  18. März) and west (to the Stadtbahn viaduct) of the column, the same street west of the gate,
  and the middle promenade of Unter den Linden east of it. Bearings and tree lines are from
  OSM, ground heights from DGM1, measured 2026-11-24; each strip's numbers and limits are in
  the file. So every row says a side: east of the landmark looking west (evening sun, setting
  moon) or west of it looking east.
- **Line of sight.** Each landmark has a viewshed like the tower's
  (`public/viewshed/siegessaeule.*`, `brandenburger-tor.*`; `scripts/build_viewshed.py
  --landmark <id>`), aimed at the middle of the figure. It also asks what stands behind: a cell
  counts as visible only when the sight line, carried on past the figure, clears every LoD2
  roof by the disc's radius (value 3, `VIEW_NO_SKY`, marks the rest). Without its viewshed a
  landmark has no rows. Trees are not checked, and every row says so: "trees unchecked" on the
  card (`caution`), "buildings checked, trees not" in its small print and its accessible name. The planner's fly-to
  (`goViewHere`, kind `landmark`) confirms the sight line against the full-detail buildings and
  stays within 45 m of the row's spot, since the alignment holds at that spot only.
- **Rank.** `landmarkScore`: the larger the disc against the figure, the higher, and always
  under the tower's best of the same kind. The sun runs from 1.1 at half the figure to 1.7 once
  it is as wide as the figure is tall (over the longest street's 1.6, under the tower's ring at
  1.8); the moon up to 2.0. One rule holds for every row of a day, whatever its kind
  (`spectacle.js`, applied in `collectRows`): the moon by day, with the sun more than 6° up,
  counts 0.6 times. "From here" ranks its year by the same two numbers. Before it, midday moon
  henges at 1.6 filled the three cards a day has in "Next 3 days".
- **Where the caution shows.** "trees unchecked" (`caution`) is on the card, on the eye-level
  ticket (a part of its own, so it wraps whole), under "View from here" on the day view's
  selected card, in the calendar entry's text and on `/map`'s row; the list rows and every
  accessible name have the long form.
- **`/map`** lists the same rows under "Best shots" (they open in `/plan/`, since its own
  preview knows only the tower), marks each stand point with the minute and the landmark, and
  has a Landmarks chip (`TodayScreen.tsx`, `TodayMap.tsx`).

Every row's small print starts with its own minute, then the stretch it belongs to where it has
one ("5:49 PM · 5:47 PM–5:50 PM · on Straße des 17. Juni, …"), for tower, antenna, landmark and
street rows alike.

In the 365 days from 2026-11-24 the pipeline gives 48 sun and 27 moon rows for the column
(sun: 27 from the east, 21 from the west) and 31 sun and 20 moon rows for the gate (sun: 12
from Unter den Linden, 19 from Straße des 17. Juni); `tests/unit/landmarkShots.test.ts` pins
March 2027. The sun's are two runs of days either side of each equinox.
Not offered: the long shots of the column from Bismarckstraße and Kaiserdamm (the viaduct's
height and the terrain west of the DGM1 sheets are not in the data), Pariser Platz itself (too
close for the disc to count), and any stand point off the four strips.

### The shot card

`shotCard.js` is the one way a shot is shown in `/plan/`: the day view's strip, the rows of
"This day" and "Next 3 days", the line on the eye-level ticket, and the cards and rows of
"From here" (below). Its styles are its own file,
`shotcard.css`, which also holds the sizes it is built from as tokens; `miniature.css` imports
it, and so does the home page, which loads nothing else of the planner's styles.

```js
import { shotCard, drawShotFrame } from './shotCard.js';
const card = shotCard(shot, verdict, { size: 'card' });   // 'card' | 'row' | 'ticket'; tag: 'button' | 'a' | 'div'; pixels: [w, h]; day: 'Tomorrow'
// `day` is said in the card's name; a container with the class `shotcards-dated` also shows it over the time
card.addEventListener('click', () => openShot(shot, verdict));   // openShot is in daylist.js
```

| Input | What | Needed |
|---|---|---|
| `shot.t` | the instant, ms | yes |
| `shot.body` | `'sun'` or `'moon'` | yes |
| `shot.kind` | `'tower'` or `'street'` | yes |
| `shot.where` | `'sphere'` or `'antenna'` (TV tower), `'viktoria'`, `'quadriga'`: what the disc is behind | tower shots |
| `shot.landmark` | `fernsehturm` (default), `siegessaeule` or `brandenburger_tor`: a sprite in `public/landmark-sprites/` with an entry in `SPRITE` | no |
| `shot.distanceM` | distance to the landmark: sizes the disc against the tower's sphere. For a street, its length: the longer, the narrower the gap at its far end | no |
| `shot.title`, `shot.short` | the shot in a sentence; the place alone | one of them |
| `shot.stand` | where to stand, short ("5.3 km SE"; "1.1 km east" at a landmark) | no |
| `shot.shortest` | the place where one line has no room for `short` ("Brandenb. Tor"): the ticket's name | no |
| `shot.caution` | what is not checked, in two words ("trees unchecked"): added to the card's line, where no small print shows | no |
| `shot.detail` | the row's small print | rows |
| `verdict` | what `shotVerdict` returns; its `sky` draws the frame's cloud and rain. `null`: no pill, clear sky | no |

The rows of `collectRows` (`daylist.js`) already are shots. `size: 'card'` takes the width of
its container (set `--card` or a grid column) and puts the words on the frame; it is 4:5 unless
the container sets `--shot-aspect` (the day view's strip sets 6:5 and passes `pixels: [336, 280]`
so the frame is drawn to that shape). `'row'` puts a 76 px frame beside the words; `'ticket'` is
one line. `drawShotFrame(canvas, shot, verdict, { words })` draws the frame alone on any canvas,
for a larger hero; `words: true` keeps the disc in the band a card's words leave free.

The frame: the sky of `skyPalette` for the sun's height, the sun or moon of `bodies.js`, the
forecast's three cloud layers and rain, and the landmark's sprite as a silhouette, placed so
the part the body is behind sits on the disc. `SPRITE` in `shotCard.js` holds that framing for
the Fernsehturm (sphere and antenna; the disc has its true size against the sphere), the
Siegessäule (the figure on top) and the Brandenburger Tor (the quadriga); a new landmark needs
its sprite and an entry there. A street has no sprite: it is drawn as the street, two rows of
houses running to the point where the body stands, with its light on the road. The houses are
that street's own (seeded by its name), the gap narrows with its length, and the roofs drop
away under a higher body, so two street cards are not the same picture.

The card's words: the verdict's pill and reason, the time, the place (`short`), and one line of
what tells this shot from its neighbours (`shotWhat`): "Sun · 5.3 km SE" at the tower,
"Sun · 2° up" down a street.

### From here: the year from where you stand

At eye level, "Dates" (right beside the spot's name at the top of the ticket) searches the next twelve months from the
spot you stand on: the street you are in, the sun and moon behind the TV tower, and behind the
Viktoria and the quadriga (`targets.js`). For those two the search asks, from the spot, the
day list's own three questions (`landmarkStands.ts`): is the disc on the figure's height band
(`figureView`, which the eye-level line reads too), is the body a degree up, is the spot far
enough for the disc to be half the figure. A pass behind the shaft or the gate's columns is
not a shot and is not listed; closer than that the list says "Too close". So from a stand
point of the day list the year holds that day's shot at its minute, in its words
(`tests/unit/fromHereFigures.test.ts`). Off the day list's strips a date is still offered:
buildings are checked from the spot, trees are not, and every card and row says so. Three files, so the search and what is shown of it stay apart:

- `dates.js` and `dates.worker.js` search (a street's henges; passes by the `towerShots.js`
  rules), check every date against the buildings and word it. The worker posts how far the year
  is (`{ id, progress }`), read off the instants the search asks `bodyAt` for.
- `fromHere.js` (pure, tested in `tests/unit/fromHere.test.ts`) decides what to show: `asShot`
  makes a found date a shot for the card, `spectacle` scores it on `collectRows`' scale (the moon
  by day counts for less), `highlights` picks up to three, `byMonth` groups the year,
  `shownShots` applies the five switches, `gatherNotes` says each of the search's remarks once.
- `fromHereView.js` and `fromhere.css` show it in `#dates`, with the shot card throughout.

What a photographer sees:

| State | Shown |
|---|---|
| Searching | "Searching the next 12 months from this spot…", a bar that follows the search, and each thing looked for with its count once it is done |
| Found | "Best from here": up to three cards in the day view's row of cards (4:5, the day over the time; they scroll sideways on a phone). Under it every date by month as shot rows: the body's disc, date and time, the verdict, then place, pass, height and light |
| Nothing | "Nothing lines up from here in the next twelve months. Try a few steps along." and what the search knows of why (hidden by buildings, or no pass at all) |
| Failed | "The search did not finish." with "Search again" and the error: no answer is not the same as nothing. Also when the worker does not load or says nothing for 15 s |
| Switched off | The day list's own sentence and its "Show all shots" |
| Moved | "You have moved: search from here" stays at the top of the list |

The highlights: the next shot in time comes first when it is decent (a score of 1 or more, and
no forecast saying Skip), on the best of its days when it comes back on the days after (the
edge of the sphere today, a ring round it tomorrow); the others are the best by score, a shot a year off losing a third
against the same shot today; one of each kind (a body at a place) before a second of any, since
the moon comes round every month; a run of the same henge on neighbouring days gives one card.
Cards are in time order.

A verdict is shown only for a date the forecast reaches (16 days), in the words of `verdict.js`;
beyond that a card has no pill at all, and neither has the ticket's card of such a shot
(`ticketVerdict` in `daylist.js`). The switches are the day list's five (`wireSwitches` in
`chrome.js`: any `button[data-layer]` shows and sets the one state, and `layerchange` on
`document` tells other lists): "Tower" is the TV tower, "Landmarks" the Siegessäule and the
Brandenburger Tor. A date behind one of those two carries what its day rows carry
(`landmarkShots.js`): the part it is named after (`viktoria`, `quadriga`), where you stand
("400 m east": the side from the bearing dates.js gives), "trees unchecked" on the card and
"buildings checked, trees not" in the row.

Picking a card or a row calls the date's `go` (day, time, fine timing, turn to face it) and
puts the shot on the ticket (`showTicket`), so the address carries `shot=…&here=year` and the
calendar entry is named after it. `here=year` tells `link.js` that the day's own rows do not
hold this shot (they are for other spots): it makes the ticket's card again from the link
alone (`shotFromKey`, with the spot's distance and bearing from the landmark the name is of).

While the list is open, the ticket's idle line ("Nothing lines up with the tower from here",
which is about the chosen minute) names the next date instead: "Next from here: Tue, 1 Dec,
11:38", or "Nothing lines up right now". `fromHereView.js` does that from outside, only for
the idle line; what `eclipse.js` says of the minute is untouched, and comes back when the list
closes.

The list opens a third of the screen high (284 to 300 px, the height of its head, switches and cards); the chevron beside the count gives
it the ticket's whole height (hidden on a screen under 600 px high, where there is none to
give). The horizon strip and the lens row fold away meanwhile, and on a phone for as long as
the list is open: the ticket is then 51 % of a 390 x 844 screen, 77 % with the whole list.
Under 360 px wide a row drops the weekday, the chevron, and the light and lit share from its
small print (`brief`: place, pass, height, and "trees unchecked" where that holds), the
switches stay on one line and scroll, and two cards show at a time with a long name in its
short form. While the list is open the walk pad is hidden, and from 900 px the ticket stands
at the left (372 px), so the viewfinder stays in sight.

Code: `main.js` loads the city and runs the frame loop; its header lists the other modules.
Shared state that several modules change lives on `app` in `state.js`.
A browser walk-through of the main features: `node scripts/miniature/walkthrough.mjs <url> <shots dir>`
(headless, the city answered from the live site through a cache, as `scripts/adversarial/lib.mjs` does).
`#time` holds minutes on the Berlin wall clock. A Berlin day is 23 or 25 hours long when the
clocks change, so never add those minutes to midnight: use `instantOfMinute`, `minuteOf` and `dayEnd`
from `clock.js` (arithmetic in `berlinClock.js`, tests in `tests/unit/clockChange.test.ts`).
The rules for moon and sun shots with the tower are in `towerShots.js`, tested in
`tests/unit/miniature.test.ts`.

## Measured, 2026-11-05, Mac at 1440x900, device scale 2, Chromium with Metal

| | Triangles | Size | Gzipped |
|---|---|---:|---:|
| Source tiles | 16.6 M | 385 MB | |
| Full detail | 16.4 M | 50 MB | 40 MB |
| 1.5 m error | 6.5 M | 21 MB | 18 MB |
| 6 m error | 1.5 M | 5.6 MB | 5.0 MB |

Median frame while the sun moves, re-rendering the shadow map each frame: 17 ms at most
views, 18 ms in 3D, 27 ms for the whole 18 km area (slow spikes while tiles arrive).
Ambient occlusion took frames to about 170 ms and barely changed the picture, so it was dropped.

A fuller measurement from 2026-11-23 (network, start-up, what a frame and a slider drag cost,
and the script that produces the numbers) is in `docs/performance-2026-11.md`.

## Not known yet

Real phones, Safari, and memory use. Trees and water are not in the data. Ground heights
partly come from building bases, so they are estimates away from the DGM1 strip.

## Light and dark: one rule for both pages

A page is dark when it is night in Berlin, and for no other reason: the sun more than 3 degrees
under the horizon. The planner goes by the minute its clock shows (`lighting.js`, `app.night`,
`body[data-night]`), the home page by now (`src/home/grid.js` `isNight`, set as
`html[data-theme]` by a few lines in `src/pages/index.astro` before the first paint and then by
`src/home/home.js` from the ephemeris). The device's dark setting is not asked on either, so the
home page is not dark at noon beside a planner in daylight. `/map`'s sheet follows the same
rule (a few lines in `src/pages/map.astro`); its map keeps a night look at all hours, since its
lines are drawn as light on dark. `/classic` is always light and not part of this rule.

## Map, light and night (second pass)

`scripts/build_map.py` builds roads, names, water and parks from OpenStreetMap, using the
checkout's `data/streets/osm` download plus a fetched `areas.json`. Credit OSM (ODbL) if shown.

- **Ground:** one paved surface; parks and water come from a painted 4096 px map of the model.
  So does street light, as widening strokes, which is why roads have no geometry of their own.
- **Water:** a half-resolution mirror render of buildings near water. Skipped in Top view.
- **Windows:** procedural; merge into larger patches with distance instead of a flat tone.
- **Light shafts:** a pool on the street plus a curtain of lit air, brightest at the body's end.
  The pool is drawn 1.6 m up and once more through the buildings, for the map. At eye level
  (`ribbonUniforms.uEye`) it lies on the road and the see-through copy is off: at the eye's own
  height it had laid a pale slab over the lower half of any view down a lit street.
- **Tower:** one window row and red lights. Light heights are read off photos, and the flash
  rhythm is the German "Feuer W, rot" (1 s on, 0.5 off, 1 on, 1.5 off), not confirmed for this tower.

Median frame during a sun scrub, Mac, 1440x900 at scale 2, Chromium Metal, without multisampling
(with it, Isometric took about 33 ms): Isometric 17 ms, 3D 33 ms, whole city 33 ms; p95 50 to 67 ms.
URL options added: `blur=0`, `mirror=0` (or a scale), `samples=N`. Phones and Safari are untested.

## Standing in the street (third pass)

- **Overview camera:** one perspective camera with a 28° field of view and free tilt from 0 to 80°.
  Drag pans, right-drag or two fingers rotate and tilt, and the compass turns north up. The
  2D/3D button flips between straight down and 55°. Tapping a pill turns the map to face that body.
- **Photographer:** drag the button onto the map to stand there, or tap it to stand mid-map.
  The spot moves to the nearest open street point when it lands under a roof or against a wall.
  Arrival faces a lined-up street, else the sun or moon, else the tower, turning to the nearest
  open view if a wall is within 60 m. Double-tap the ground to walk up to 600 m. "Map" flies back up.
- **Eye level:** sky dome with the sun at true size and a moon lit from the sun's direction,
  lens 16 to 600 mm (35 mm equivalent), drag to look. Shadows are fitted to 1.4 km around the
  view. Pills only point to bodies out of frame.
- **Check:** Gitschiner Straße, 22 Mar 2027 18:04, 95 mm, facing 268.6°: the sun sits in the
  street's gap, as in the Cesium preview. Median frame while the sun moves: 17 ms (Mac).
- **Limits:** the ground map is about 4.6 m a pixel, so park edges and water banks blur up close.
  The ground follows a 40 m terrain grid, there are no trees, and phones and Safari are untested.

## Trees and landmarks (fourth pass, 2026-11-08)

- **Trees:** 541,524 street and park trees from Berlin's tree register (WFS `baumbestand`,
  Datenlizenz Deutschland Zero 2.0), each at its place with its listed height and crown; gaps
  are filled from girth or kind. 3.8 MB in `trees.bin`, sorted into 500 m cells. `trees.js` draws
  the cells whose crowns would cover 3 px or more, nearest first, up to 90,000 trees (30,000 on
  a phone, `trees=N` to change), as three instanced meshes. Broadleaf trees go twig-grey and thin
  from December to March. Dense woods inside parks are not in the register, and trees do not
  block sightlines yet. Layer switch: Trees.
- **Landmarks:** `landmarks.js` models the Oberbaumbrücke (not in LoD2 at all: arches, arcade,
  towers, ramps) and the Frankfurter Tor's drums and domes (LoD2 has a pyramid there, cut away in
  the building shader above the cornice). Sizes from OSM building parts and the LoD2 cornice;
  arch rise, arcade and dome heights from photographs. Standing on the bridge puts you on its deck.

## Where one stands, in words

`where.js` turns a spot into "Müllerstraße, corner of Transvaalstraße" from the street lines and
name labels the map already loads (`roads.bin`, `map.json`); no request leaves the page. The lines
have no names of their own: a line gets the name of the label it lies along, and a bend the name of
the line it carries on from. A name that is only inferred is said as "near"; paths in parks have
none and get no words. It never says that a spot is public ground. `whereabouts.js` shows it on the
ticket (a tap goes to the map there), in the Go-there menu and as the calendar entry's place.

Leaving eye level brings the map to the spot (`eyeLevel.js` `mapOnSpot`): same angle, in the middle
of what the panel leaves free, no wider than 1.5 km. A closer view stays as close.

Checks: `tests/unit/where.test.ts`, and in the browser `scripts/usertest/whereami.mjs`.

## Finding a place, and long-pressing the map

"Find a place" on the map (`placeSearch.js`, pure matching in `places.js`) combines the street
labels of `map.json`, surveyed vantages (`vantages.ts`), and `public/streets/places.json`
(squares, bridges, parks, landmarks, stations and districts built offline from OpenStreetMap by
`scripts/build_places_osm.mjs`, under 100 KB, ODbL 1.0). Nothing typed leaves the browser or is
stored. Same-named places more than 1.2 km apart stay separate rows, told apart by distance and
direction from the TV tower, and Enter never chooses silently among them. Picking a place stands
there facing the tower, with "Dates" one tap away on the ticket.

On the map, holding a finger or primary button still for 500 ms (`longPress.js`, wired in
`pointer.js`) marks the ground spot and offers "Stand here"; a tap, drag or two-finger pinch does
not trigger it. Places or points outside the 9 km model say so in words and leave the view as it was.

Checks: `tests/unit/places.test.ts`, and in the browser `scripts/usertest/places.mjs`.

## Dates into the calendar

`calendarFile.js` (pure) writes the iCalendar files. "Add to calendar" in the Go-there menu gives the
view's own entry; the button under "Best from here" (`fromHereView.js` `toCalendar`) gives the best
dates of the spot. Of a run of neighbouring days one goes in and its entry names the others. Each
date brings a second entry, "Check the weather", three days before at 18:00 Berlin time, whose link
opens the shot with its verdict. The id is made of shot, Berlin day and place, so the same dates
added again have the same ids; whether a calendar then replaces or doubles them is the calendar's
doing. In the year's list and in the day view a verdict more than three days ahead says "still uncertain" (`verdict.js`); the ticket of an opened shot has no room for it and shows the word alone.

Checks: `tests/unit/calendarFile.test.ts`, and in the browser `scripts/usertest/calendar.mjs`.
