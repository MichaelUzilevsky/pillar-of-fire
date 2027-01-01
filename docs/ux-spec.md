# UX and product spec

```text
================================================================================
ISRAEL OFFLINE TREKKING APP — COMPLETE UX & PRODUCT SPECIFICATION (v1.0)
================================================================================
Platform:   iOS first (React Native + Expo + TypeScript), Android later
Model:      100% local-first, zero accounts, zero proprietary server
Data:       OpenStreetMap (PMTiles via Planetiler), Mapterhorn (Copernicus 30m
            DEM), Valhalla (valhalla-mobile), Open-Meteo, IMS Feeds, SunCalc,
            Proj4js, Turf.js, SQLite
Languages:  English (LTR) and Hebrew (RTL) — strictly monolingual UI per setting

--------------------------------------------------------------------------------
1. CORE DESIGN PRINCIPLES
--------------------------------------------------------------------------------
1. Strictly one UI language at a time.
   - Users select English OR Hebrew. Never mix both languages on the same
     button, header, badge, or error message.
   - Map place labels are a separate, decoupled setting (Match App Language /
     Hebrew Only / English Only / Dual) so English-UI hikers can still read
     Hebrew trail signs on rock cairns and trailheads.
2. Honest uncertainty over fake precision.
   - Never imply "0 m deviation" (show ON ROUTE + GPS accuracy ±Xm).
   - Never print a firing zone as "Open" or green.
   - Never count unverified natural springs/cisterns as guaranteed water.
   - Never show "No active warnings" when offline >24 hours (show "Unknown").
   - Always label 30 m elevation totals as estimates (est. · 30m DEM).
3. Sunlight, glove & stress ergonomics.
   - Daylight-first warm off-white sheets (#F7F6F2) with deep slate ink (#182026)
     and olive-pine primary (#1F5C45).
   - Semantic colors strictly reserved for safety:
       * Firing zone / critical off-route: Signal Red (#C92A2A) + diagonal hatch
       * Unverified / stale / dusk warning: High-vis Amber (#D97706)
       * Verified / piped water / shop: Cobalt Blue (#1971C2)
       * Unverified spring / cistern: Hollow blue outline with "?" badge
       * Verified offline / safe check: Emerald (#1B7F5C)
   - Minimum 48x48 pt tap targets on all trail controls.
   - Tabular numerals (tabular-nums) for all live distances, timers, and coords.
   - Never use italics in Hebrew; use font weight or color shifts instead.
4. Offline state is a first-class citizen.
   - No hanging spinners without signal. Always indicate Local Pack vs.
     Streaming vs. Offline/Stale.

--------------------------------------------------------------------------------
2. APP SHELL & INFORMATION ARCHITECTURE
--------------------------------------------------------------------------------
Root Tab Bar (4 tabs — hidden during Planning, Navigation, and SOS):
  1. Map       Full-screen topo, bilingual search (trail/POI/ITM), layer pills,
               primary "+ Plan" button, and top-corner SOS button.
  2. Treks     Saved treks, recorded tracks, import .gpx / .trek.zip.
  3. Offline   Israel pack status, update info, "Run Offline Self-Test",
               local backups, and Free Apple 7-day sideload expiry countdown.
  4. Settings  Clean category menu pushing into focused sub-screens.

Focused Full-Screen Modes (no tab bar):
  - Opening Setup (first launch only, 3 skippable cards, ~30 seconds)
  - Planner (tap-to-snap + freehand + water caches + elevation scrubber)
  - Active Navigation (Normal / Balanced / Ultra + Pocket Touch-Lock)
  - Emergency Card (1-tap global modal reachable from Map, Trek, Nav, SOS)

--------------------------------------------------------------------------------
3. OPENING SETUP FLOW (FIRST LAUNCH ONLY)
--------------------------------------------------------------------------------
Card 1 — Language & Map Labels
  - App Language: English (LTR) | עברית (RTL, applies live)
  - Map Labels: Match App | Hebrew Only | English Only | Both
  - Primary Coordinate Display: ITM (New Israeli Grid, default) | WGS84 GPS

Card 2 — Hiker Profile & Desert Defaults
  - Flat walking pace (km/h)
  - Typical pack weight (kg)
  - Daily distance cap (km) & daily climb cap (m)
  - Water rate (L/h) with presets: Winter (0.5) / Spring-Fall (0.7) / Hot (1.0)

Card 3 — Offline Pack & Trail Permissions
  - Download Israel Pack now (display exact size from release manifest) OR
    Stream online first
  - Location permission (While Using -> explain Always for locked tracking)
  - Notifications (warnings + free Apple account expiry reminders)
  - 2-second "Test Voice Cue" button so TTS is verified before hiking

--------------------------------------------------------------------------------
4. SETTINGS SUB-SCREENS (NO SINGLE 18-ROW WALL)
--------------------------------------------------------------------------------
4.1 Language & Map Display
  - App language (English / עברית)
  - Map label language
  - Primary coordinate system (ITM / WGS84)
  - Theme (Daylight / Auto / OLED Night)
  - Israeli trail color legend

4.2 Hiker Profile & Calibration
  - Pace, pack weight, water rate (L/h + presets), daily limits
  - Adaptive calibration toggle (adjusts from selected recorded hikes;
    allows unticking outlier days)

4.3 Navigation & Audio Alerts
  - Off-route trigger radius (30–100 m; default 45 m with note about canyon
    GPS multipath)
  - Fix hysteresis (3 consecutive fixes with accuracy <25 m)
  - Voice cues (Off / Critical only / All) + Test Voice button
  - Vibration alerts toggle
  - Sunset warning buffer (30 / 45 / 60 min)

4.4 Power Saver Defaults
  - Default navigation mode (Normal / Balanced / Ultra)
  - Transparent behavior matrix (no fake runtime hour estimates)

4.5 Safety & Local Data
  - Verified-spring trust window (default 7 days after user check)
  - Firing-zone entry warning buffer (default 500 m)
  - Offline IDF / INPA emergency & coordination directory

4.6 Data & About
  - Read-only specs: Units (Metric), Elevation (Copernicus GLO-30, 30 m),
    Pack version, OSM snapshot date, licenses
  - Reset All Settings (placed at bottom behind 2-step confirmation)

--------------------------------------------------------------------------------
5. RTL & BILINGUAL RULES
--------------------------------------------------------------------------------
- Mirror in Hebrew (RTL): app bars, tab order, list rows, drawers, back icons.
- Never mirror: map canvas, compass/north arrow, elevation profile (always
  left -> right), linear route progress bars, circular progress rings.
- Force LTR isolation on numbers, units, GPS/ITM coords, filenames, and phone
  numbers (e.g., 222286 E / 631556 N, ±5 m, 14.2 km, makhtesh.gpx).
- Use 24-hour clock (16:48) in both locales.

--------------------------------------------------------------------------------
6. CORE SCREEN SPECIFICATIONS
--------------------------------------------------------------------------------
6.1 Map Home
  - Floating top bar: SOS button, search input (Hebrew/English/ITM), Layers.
  - Quick layer chips: Hillshade/Slope, Firing Zones (ON by default), Night
    Camps (חניון לילה), Water & Resupply.
  - Tap POI / Water card: type, elevation, source status ("Natural spring —
    Unverified. May be dry."), distance from you, "Mark Checked" (Flowing /
    Low / Dry + date stamp), "Start Route Here".

6.2 Route Planner
  - Tap-to-snap via Valhalla hiking profile; drag waypoints to reroute.
  - Single Snap ON / Freehand toggle to draw unmapped terrain (rendered as a
    dashed line labeled "Off-trail").
  - Hollow route ribbon (double-bordered translucent corridor) so authentic
    Israeli trail blaze colors (red, green, blue, black, INT orange-blue-white,
    Golan/Jerusalem multi-color) stay visible underneath.
  - Undo / Redo / Out & Back / Close Loop / Reverse / Grade Coloring toggle.
  - Custom field pins:
      * Water Cache (הטמנה): liters stashed, date placed, Planned / Confirmed
      * Trailhead & Bailout notes: parking, bus stop, shuttle, exit notes
  - Elevation profile scrubber synced live to the map dot (distance, elevation,
    grade %, elapsed time, nearby water, "30m DEM est." footnote).
  - Multi-day [Split] mode: snap Day 1 / Day 2 dividers to designated night
    camps (חניון לילה); warn if daily distance/climb exceeds profile limits.

6.3 Trek Brief & "Get Ready" Screen
  - Single-language header: Title + Edit Route + Share (.trek.zip or .gpx).
  - Unified Offline Card: "Make Available Offline" runs 4 steps
    (Map -> Terrain -> Router -> Local Self-Test) before showing green
    "Verified Offline".
  - Free Apple Account Pre-Flight Check: If 7-day sideload expiryDate <=
    trekEndDate + 1 day, show amber blocker warning to reinstall from Mac.
  - Safety & Warnings Card (with "Updated Xm ago" badge; amber >6h;
    "Unknown — offline >24h" after a day):
      * Firing zones: exact hatched polygon shown on mini-map preview +
        tap-to-call IDF coordination (מתא"ם) numbers:
          - South (מתא"ם דרום): 08-9902926 / 08-9902928
          - Central (מתא"ם מרכז): 02-5305511 / 02-5305372
          - North (מתא"ם צפון): 04-6979007
      * Nature reserves: overnight camping restricted to designated camps.
      * IMS flash-flood / heat warnings with valid_from -> valid_to window.
  - Water & Longest Dry Stretch:
      * Calculated strictly between guaranteed sources (Tap, Shop, Confirmed
        Cache, or User-Checked Spring within trust window).
      * Unverified natural springs appear as hollow markers along the bar and
        NEVER reset the dry-stretch counter.
      * Math must strictly match the stage boundaries (no contradictory km).
  - Daily Stages: distance, climb, time estimate, SunCalc daylight window,
    latest safe start time, buffer before dark.
  - Sticky bottom CTA: "Start Navigation".

6.4 Active Offline Navigation (3 Power Tiers)
  Normal Mode:
    - Full MapLibre topo + hillshade + contours + hollow route ribbon + cone.
    - Compact 2-row bottom sheet: Remaining km & climb, ETA vs. Sunset,
      Next Waypoint, Next Water (tap to log Flowing/Low/Dry in 2 taps).
    - Floating SOS button (top corner) and Power Mode button.

  Balanced Mode:
    - Vector trails only (no hillshade), reduced FPS, high accuracy GPS while
      awake, relaxed polling when locked.

  Ultra Power Saver Mode:
    - True OLED #000000 background, crisp white text + single amber accent.
    - No live map loop; instead provide "Peek Map (10s)" button.
    - 4 high-contrast cards: Next Turn/Waypoint, Remaining Dist+Climb,
      ETA vs. Sunset, Next Water + GPS ±Xm pill.
    - Dedicated "Slide to Lock for Pocket" screen (blank OLED, audio/haptics ON).
    - Button isolation: SOS alone in top-right; "Switch to Normal" as a
      secondary outlined button at the bottom away from SOS.
    - Show actual iOS % battery (and measured %/hr only after real hike logs;
      never invent fake runtime guesses).

  Off-Route Alert:
    - Hysteresis filter: 3 consecutive fixes >45 m off-route with accuracy <25 m.
    - Screen locked: 3 heavy pulse vibrations + spoken TTS.
    - Screen awake: crimson banner "OFF ROUTE · ~XX m" + "Route Back" +
      "Mute 5 min".

  Crash Recovery:
    - Auto-save recording in SQLite. On reopen after OS kill, show banner:
      "Recovered recording from HH:MM — Resume / Finish & Save".

6.5 Emergency Card (Separate Full-Screen 1-Tap Modal)
  - Never docked inside normal navigation.
  - Optional Red-on-Black night vision toggle.
  - Giant ITM (New Israeli Grid) Easting / Northing + smaller WGS84 GPS,
    live GPS accuracy (±Xm; amber "Move to open sky" if >25 m), timestamp.
  - "Copy Coordinates" + "Compose Emergency SMS" (pre-fills ITM + WGS84 +
    battery % + timestamp).
  - Offline tap-to-call / SMS directory:
      * 101 MDA Ambulance (SMS/WhatsApp: 052-7000101)
      * 100 Police / Search & Rescue (SMS: 052-2020100)
      * 102 Fire & Rescue (SMS/WhatsApp: 050-5960735)
      * 104 Home Front Command (SMS/WhatsApp: 052-9104104)
      * *3639 INPA Hotline (non-emergency park info)
      * 112 (secondary no-SIM fallback row)

6.6 Post-Hike Summary & Calibration
  - Moving time vs. predicted, distance, climb (30m DEM vs. GPS), pause time,
    measured battery %/hr.
  - One-tap prompt to apply pace calibration (or skip outlier days).
  - Backup prompt if free Apple sideload certificate expires within 48h.

--------------------------------------------------------------------------------
7. HAPTICS & VOICE CUES (SCREEN LOCKED)
--------------------------------------------------------------------------------
- Off-route confirmed:   3 heavy pulses, repeat every 45 s until back/muted.
                         EN: "Off route. 45 meters to the left."
                         HE: "סטייה מהמסלול. 45 מטר שמאלה."
- Back on route:         2 light rising taps.
                         EN: "Back on route."
                         HE: "חזרת למסלול."
- Water ahead (200 m):   1 crisp double-tap.
                         EN: "Water source ahead, unverified, 200 meters."
                         HE: "מקור מים בעוד 200 מטר, לא מאומת."
- Sunset risk crossed:   2 slow medium pulses.
                         EN: "Pace warning: ETA is 20 minutes after sunset."
                         HE: "אזהרת חשיכה: הגעה משוערת 20 דקות אחרי השקיעה."
- Firing zone (500 m):   3 slow heavy pulses.
                         EN: "Approaching mapped firing zone. Confirm clearance."
                         HE: "התקרבות לשטח אש ממופה. יש לוודא אישור כניסה."

--------------------------------------------------------------------------------
8. FAILURE STATES & FALLBACKS
--------------------------------------------------------------------------------
- Valhalla mobile fails on Step 1: Planner cleanly switches to "Online Routing
  Only" (freehand stays offline); Navigation keeps guiding via Turf.js +
  direct return arrow.
- Stale weather / flood warnings: >6h = amber timestamp; >24h offline =
  "Unknown (offline >24h)".
- Corrupted/empty GPX import: preview geometry & stats before saving; backfill
  missing elevation from Mapterhorn DEM if available.
- Free Apple 7-day sideload lock: local notifications at T-48h and T-12h plus
  one-tap backup export to iOS Files (.gpx / .trek.zip).

--------------------------------------------------------------------------------
9. UX BUILD ORDER (ALIGNED TO 7-STEP ROADMAP)
--------------------------------------------------------------------------------
1. Step 1 (Spike): Bare local map + hillshade + 1 Valhalla route + GPS ±Xm +
   real iPhone battery drain log.
2. Step 2 (Israel Pack): SPNI trail colors, water icons, reserve & firing-zone
   hatches, decoupled map label toggle.
3. Step 3 (Planner + Setup): 3-card opening setup, Settings category menu,
   planner.tsx (snap/freehand, caches, elevation scrubber, GPX).
4. Step 4 (Day Hike Ready): Offline tab + self-test, navigation.tsx (Normal /
   Balanced / Ultra / Peek Map / Pocket Lock), crash recovery, SOS modal.
5. Step 5 (Multi-Day & Water): Stage splits, consistent dry-stretch math,
   .trek.zip share bundle.
6. Step 6 (Safety & Weather): Firing zones + offline מתא"ם directory, IMS &
   Open-Meteo freshness badges, 7-day expiry countdown.
7. Step 7 (Polish): Hebrew RTL trail QA, canyon hysteresis tuning, adaptive
   pace calibration modal, real-hike battery rates.
================================================================================
```
