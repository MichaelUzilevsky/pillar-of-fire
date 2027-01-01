# Design check and iPhone test list (2027-01-02)

The app against the master design document, after steps 1 to 7.

## Differences from the design

### Kept on purpose
- Central Command coordination: the design's 02-5305511 is listed by the army as a fax, so the app offers 02-5305042 and 02-5305372.
- Fonts are open-licensed substitutes.
- Trail stripes keep their white casing, as painted on the ground.
- Changing language or theme restarts the screens, rather than switching live.
- There are no turn-by-turn directions. The banner names your next waypoint.
- Arrival turns red after sunset (the design says after dusk), which warns earlier.
- The existing file layout was kept, not `app/planner.tsx` and the like.

### Not built
- Trek brief: the two floating dropdowns (map content, route info). The same information is on the page below the map.
- Navigation: tapping the top banner to enlarge it.
- Treks: card thumbnails show the route shape without hill shading.

### Needs your decision
- **Emergency water reserve.** The design asks for walking hours x litres per hour plus a reserve. The app rounds up to the next half litre and adds no reserve. The design does not say how much.
- **Before sunrise.** Arrival is judged against that evening's sunset, so walking at 3am counts as daylight.

## Checked in the Simulator (iPhone 17e)
- English with daylight colours: map, planner, trek brief, navigation, pause, off-route banner, Ultra, emergency card, first setup card.
- Hebrew with night colours: map, planner, top of the trek brief, safety card, emergency card and its message draft.

## Not checked on screen
- Hebrew weather warnings after the fix (checked only by running the parser on a saved copy of the real feed).
- Hebrew navigation and Ultra.
- The "Add water cache" button in the trek brief.
- Setup cards 2 and 3, multi-day treks, recorded-hike cards, file import, sharing.
- Route back and Mute 5 min, the layers button, the peek drawing while off route.

## iPhone test list

Install first. The install stops opening after 7 days.

```bash
npm run phone
```

Then in the app: Offline, download or update the map pack.

### At home
- [ ] Offline, "Run Offline Self-Test": every line passes, in airplane mode too.
- [ ] Settings, Navigation and audio alerts, "Test Voice": you hear it and feel the vibration, also with the silent switch on.
- [ ] Switch to Hebrew: weather warnings in a trek brief are readable, and distances read correctly.
- [ ] Emergency card: Copy works, and the message draft opens with your position. Do not send it.
- [ ] Share a trek as `.trek.zip`, then import it again.

### On a short walk, screen locked
- [ ] The recorded track has no long gaps.
- [ ] Walk more than 45 m off the route: three vibrations and a spoken warning. Walk back: you are told.
- [ ] Route back and Mute 5 min work.
- [ ] Hold to pause, walk, resume: the paused stretch is not recorded and no alert fires while paused.
- [ ] Close the app mid-hike and reopen it: the recording is recovered.

### Power and pocket
- [ ] Ultra for at least 30 minutes, unplugged: the battery percentage and use per hour appear.
- [ ] Pocket lock: touches through your pocket do nothing, and alerts still sound.
- [ ] Compare battery use over an hour in Normal and in Ultra.

### In daylight, outdoors
- [ ] The map, banner and buttons are readable in full sun.
- [ ] Zoom and follow mode stay as you left them after locking the screen.
