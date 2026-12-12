# AirHARP

An air harp. Draw strings of light in mid-air with your hands, then play them.
A string's length sets its pitch, like a real string: shorter means higher.

## Play online

Open **[https://scrocxx.github.io/string-cam/](https://scrocxx.github.io/string-cam/)**, press **begin**, and allow camera access.

## Run locally

**Windows:** double-click `start.bat`
**macOS / Linux:** `./start.sh`

Your browser opens at http://localhost:5173. Press **begin** and allow the camera.
You need Python 3 or Node.js installed. Everything runs on your machine, and no video leaves it.

## Play

| Do this | And this happens |
|---|---|
| Pinch thumb + index, pull, let go | Draws a string. Use one hand, or both hands pulling apart |
| Swipe a fingertip through a string | Plucks it. A faster swipe is louder |
| Sweep a hand across several strings | Strums them in order |
| Pinch an end and drag | Changes the length, so the note steps up or down the scale |
| Pinch the middle, pull, let go | Slingshot pluck. While held, the string is muted |
| Drag one end onto the other | Removes the string |

**Mouse:** hover across strings to pluck them. Click and drag to draw. Drag an end to resize it.
**Touch:** swipe to pluck. Put two fingers down together to lay a string between them. Hold still to draw from that spot.

**Keys:**
- `Z` undo
- `C` clear
- `R` record
- `S` next scale (`1`–`6` picks one directly)
- `H` show the hand skeleton

## Scales

- Hirajōshi (C D E♭ G A♭) is the default, as in the original piece.
- The others are In, Pentatonic, Minor and Dorian.
- Free turns snapping off. While you drag an end, the note slides continuously.

## Phone and tablet

Browsers only allow the camera on `localhost` or HTTPS. To play on a phone, put this folder on any static host, for example GitHub Pages, Netlify or Vercel, then open its HTTPS link on the phone.

## How it works

| File | Role |
|---|---|
| `js/tracker.js` | MediaPipe Hand Landmarker (21 points per hand), One Euro smoothing, pinch detection with hysteresis |
| `js/gestures.js` | Turns hands, mouse and touches into the same actions: draw, pluck, strum, drag, pull |
| `js/scales.js` | Pitch = 62 − 12·log2(length / (0.358·√(W·H))), snapped to the scale |
| `js/audio.js` | Karplus–Strong plucked strings (allpass-tuned), pluck position and velocity, convolution room |
| `js/render.js` | Graded camera, standing-wave vibration with afterimages, sparks |
| `js/recorder.js` | Records the stage and sound to MP4 or WebM |
| `js/ui.js`, `css/style.css`, `js/theme.js` | Interface and palette |

## Credits

- Inspired by the air harp reel by @sonicdeadhorse (鄭各均), made in TouchDesigner.
- MediaPipe Tasks Vision 1.2.3 by Google, Apache-2.0, is vendored in `vendor/mediapipe`. Its usage-logging call is disabled in `vision_bundle.mjs`, so nothing is sent anywhere.
- The hand model is Google's `hand_landmarker.task` (float16, v1). If `models/` is missing, it is fetched from Google's storage instead.
