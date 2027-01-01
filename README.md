# Pillar of Fire

Plan treks in Israel, then follow them with no signal. iPhone only so far.

- **Plan:** trail-following or hand-drawn routes, heights, climb, walking time, trail grade, days with
  campsites, water and dry stretches, saved treks, GPX in and out.
- **Before you go:** firing zones and reserves on the route, forecast, official warnings, daylight.
- **On the trail:** position, what's left, off-route alert and way back, track recording, battery saver,
  emergency card with Israeli grid coordinates. Hebrew and English.

## 1. Build the Israel map (on GitHub, no Mac needed)

1. Create a **public** GitHub repository. The phone downloads the map from it without signing in.
2. From this folder:

   ```
   git init && git add . && git commit -m "Pillar of Fire"
   git branch -M main
   git remote add origin https://github.com/YOU/REPO.git
   git push -u origin main
   ```

3. On GitHub, open **Actions → Israel map pack → Run workflow**.
4. When it finishes, the run's summary shows your map pack address:
   `https://github.com/YOU/REPO/releases/download/israel-pack`
   Put it in `trek.config.json` as `packUrl`, or type it into the app.

The job refuses to publish if trails, springs, reserves or firing zones are missing, or if known
mountains have the wrong height. If it stops, the log says which check failed.

## 2. Put the app on your iPhone

You need Xcode (open it once and sign in under **Settings → Accounts**), Node 22 or newer, and CocoaPods
(`brew install node cocoapods`).

1. On the iPhone, turn on **Settings → Privacy & Security → Developer Mode**.
2. Connect it by cable, then:

   ```
   npm install
   npm run phone
   ```

   After a change to `app.config.ts` or `modules/`, run `npx expo prebuild -p ios` first. It may regenerate
   `ios/`, so you may need to choose your Personal Team again. If CocoaPods reports an encoding error, set
   `LANG=en_US.UTF-8`.

3. If signing fails, open `ios/PillarofFire.xcworkspace`, select **PillarofFire → Signing & Capabilities**, choose your
   Personal Team, and run `npm run phone` again.
4. If the iPhone refuses to open the app, trust your account under
   **Settings → General → VPN & Device Management**.

With a free Apple account the app stops opening after 7 days. Run `npm run phone` again to renew it.
Don't delete the app first: installing over it keeps your map and routes.

## 3. The three checks

Open **Offline maps** in the app, download Israel, then:

1. **Map:** airplane mode on, Wi-Fi off. Trails, Hebrew names, contours and shaded hills should appear.
2. **Route and heights:** run the Masada test.
3. **Locked-screen GPS:** start the test, lock the phone, walk 3 minutes. You should get a spoken alert.

Water sources, campsites and shops come from `pois.geojson` in the pack. A pack built before this was added
has none: run the workflow again, then **Download again** in the app.

Until all three pass, and you have tried it on a short familiar hike with a second navigation app,
don't rely on it in the field.

## What the app can't know

Whether a firing zone is open today, whether a spring has water, or whether a trail is closed or flooded.
Minefields and military areas missing from OpenStreetMap are missing here too.

## Where things are

| Folder | What it holds |
|---|---|
| `app/` | Screens |
| `src/core/` | Distance, climb, walking time, route following, warnings, GPX. No phone code, fully tested |
| `src/data/` | Storage, map download, routing, GPS recording |
| `modules/valhalla/` | The offline router |
| `modules/device/` | Locked-screen alerts and the expiry date |
| `map-style/` | How the map looks |
| `pipeline/` | Builds the Israel pack |

Tests: `npm test`, `npm run typecheck`, and `python -m pytest pipeline/tests`.

Map data © OpenStreetMap contributors (ODbL). Terrain: Mapterhorn and Copernicus DEM. Routing: Valhalla (MIT).
Map drawing: MapLibre. Fonts: Noto Sans (OFL).
