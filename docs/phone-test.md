# Phone test of the planner (issue #5)

About 30 minutes on the iPhone, 10 on an Android if one is at hand. Open
**https://urbaneclipse.oratio.co** in Safari (Chrome on Android), not from inside another app.

**How to answer:** comment on issue #5 with the numbers that failed and a screenshot of each,
for example "7, 12 failed, rest fine". "All fine" is enough if nothing did.

## The checklist

### First visit (5 min)

1. Open the site in a private tab and tap **Open the planner**. The introduction shows, scrolls,
   and **Start planning** closes it.
2. The city appears. Note roughly how many seconds it took, and whether on Wi-Fi or mobile data.
3. Nothing is cut off: the round buttons at the top right are clear of the notch and the clock, and
   the panel's last line is clear of the home bar.

### The map and the panel (8 min)

4. Drag the panel by its handle: up to full, down to one line, and back to half. It follows the
   finger and the page itself does not move or reload.
5. Scroll the list in the full panel to its end. The last card can be read whole.
6. Move the map with one finger; pinch to zoom; turn and tilt it with two. The map moves and the page does not zoom.
7. Is moving the map smooth, a little rough, or bad?
8. With the address bar showing and then hidden, the panel still sits at the bottom edge.
9. Hold a finger on each round button for a second. Its name shows, nothing else happens, and no
   menu of the phone's own comes up.
10. Tap **Layers**, scroll that menu to its end, and close it.
11. Tap an hour on the map, then a ring. The hour sets the time; the ring stands you there.

### Standing in the city (8 min)

12. Drag to look around; pinch to change the lens; walk with the round stick.
13. Tap **Take off**, move the height slider, tap **Land**.
14. Drag the time slider. Is it smooth, a little rough, or bad?
15. Tap **More** and choose another camera format. Back on the map, under **1 day**, tap the
    clock and type a time. *The live site zooms in on these two; this pull request fixes it.*
16. Hold the phone sideways, on the map and at eye level. Nothing sits under the notch.
    *The live site can put buttons there; this pull request moves them.*
17. The phone's own back gesture goes from eye level to the map.

### Getting there (6 min)

18. Tap **My location** (the arrow). Allow it: you stand where you are. Outside the 9 km round the tower it says
    so instead. Deny it once (in a new private tab): it says location is turned off.
19. At eye level tap the **pin**, then **Directions**. The maps app opens with a walk to that spot.
20. Pin, then **Add to calendar**. Open the file: the entry has the right day, time, place and alarm.
21. Pin, then **Share link**. Send it to yourself and open it: the same view.

### Long use (3 min)

22. Switch to another app for a minute and come back. The city is still there.
23. Has the phone become hot, or has the page reloaded by itself?

## Known, no need to report

- **Bösebrücke** and four other bridges are not in the city model with a deck to stand on. The
  planner says so where you try. The cure needs OpenStreetMap's bridge data in the street files and
  a rebuild of the city data (`src/miniature/bridgesMissing.js`).

## Results

| Date | Phone and browser | Failed | What became of it |
|---|---|---|---|
| | iPhone, Safari | not tested yet | |
| | Android, Chrome | not tested yet | |
