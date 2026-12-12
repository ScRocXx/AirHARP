# AirHARP

An air harp in your browser. Draw strings of light in mid-air with your hands, pluck or strum them, and hear physically modeled notes ring out in real time—no samples, no backend, and no video ever leaving your device.

---

## The Story: What I Made

Imagine walking into a dark, quiet room where the air itself is an instrument. You pinch your thumb and index finger together, pull apart across empty space, and a taut thread of warm tungsten light stretches between your hands. Swipe a fingertip through it and it sparks, shudders, and rings out like a plucked harp string. Pull it shorter and the pitch climbs; sweep a hand across five strings at once and the room fills with an arpeggiated chord.

**AirHARP** is a browser-based **air harp**. Inspired by `@sonicdeadhorse`'s TouchDesigner air-harp piece, I built an instrument that turns any webcam (or mouse/touchscreen) into a playable field of glowing light strings—with zero servers, zero build tools, and zero audio samples. Every note is synthesized physically from scratch in real time, and every frame of your performance can be recorded straight to MP4 or WebM with sound.

---

## The Tech Stack

No frameworks, no bundlers, no backend—just raw browser primitives working together at 60 fps:

- **Core Runtime:** Native ES Modules (`index.html` + modular `js/*.js`), zero build step
- **Computer Vision:** Vendored **MediaPipe Tasks Vision (`1.2.3`)** (`HandLandmarker` WebAssembly + `float16` local model in `models/hand_landmarker.task`), GPU delegate with automatic CPU fallback
- **Signal Stabilization:** Custom **One Euro Filter** + a depth-aware pinch detector with hysteresis, a short hold, and tracking-dropout recovery (`js/tracker.js`)
- **Audio Synthesis:** **Web Audio API** with custom **Karplus–Strong** physical string modeling, fractional allpass tuning, LRU `AudioBuffer` caching, stereo panning, dynamics compression, and a procedural 3.2s stereo convolution reverb (`js/audio.js`)
- **Visual Engine:** **HTML5 2D Canvas** with offscreen camera color-grading, additive (`lighter`) multi-pass glow, standing-wave physics, motion afterimages, and spark particles (`js/render.js`, `js/theme.js`)
- **Notes Book:** a built-in songbook of scales and tunes that lays out its own harp and guides you note by note (`js/book.js`, `js/verse.js`)
- **Typography:** **Jost** (SIL OFL), vendored in `fonts/`
- **Recording:** `canvas.captureStream(30)` mixed with Web Audio's `MediaStreamDestination` via `MediaRecorder` (`js/recorder.js`)
- **Hosting:** Static **GitHub Pages** (`.nojekyll`) with `serve.py` / `start.bat` / `start.sh` for local fallback

---

## How It Works

### Chapter 1: Turning Your Room into Night Glass
When you press **begin**, AirHARP unlocks the Web Audio context inside that click (a strict browser/iOS requirement) and loads the MediaPipe WASM runtime and hand model while requesting your webcam. Rather than showing raw webcam footage, `Renderer._camera()` mirrors the feed onto a smaller offscreen canvas, strips almost all saturation (`0.08`), dims and warms the exposure, and wraps it in a radial vignette against `#0c0a08` charcoal—so your room recedes into "night glass" and the strings of light take center stage.

### Chapter 2: Teaching Hands to Feel Air
MediaPipe tracks 21 landmarks on up to two hands (`numHands: 2`), mapped onto screen coordinates. Raw landmarks tremble slightly even when your hand is still, so `Tracker` passes key points through a **One Euro filter** (`minCut = 1.4`, `beta = 0.012`)—rock-steady when hovering, snappy when you whip your hand across the screen.

All inputs—webcam hands, mouse cursor, and multi-touch fingers (`js/pointer.js`)—get translated into the exact same **agent** format (`pinch`, `pinchPt`, `tips`). That lets one unified gesture engine (`js/gestures.js`) handle everything:
- **Pinch & pull (1 or 2 hands):** stretches a draft string and snaps its length to a musical scale (`MIDI = 62 - 12 * log2(length / (0.358 * sqrt(W * H)))`).
- **Swipe through a string:** ray-line segment intersection (`crossing()`) detects exact hit position `u` and chronological order across multiple strings, turning a fast hand sweep into a natural strum.
- **Pinch an end:** resizes and re-pitches the string live (or drags one peg onto the other to delete it in a puff of sparks).
- **Pinch the middle:** mutes the ringing voice and bends the string until release—a slingshot pluck.

Waving your hands around should never draw anything, so a pinch has to *mean it*. The thumb-to-index gap is measured with half-weighted depth (an edge-on open hand overlaps in 2D but not in 3D), the thumb must meet the index **tip** rather than the side of the finger, and the pinch has to hold for 3 frames while the hand isn't flying across the screen. A brand-new hand gets a 0.3s grace period, a hand that blinks out of tracking can be reclaimed within 0.5s, and if it never comes back the half-drawn string is cancelled instead of committed.

### Chapter 3: Synthesizing a Real String From Scratch
When a string is plucked, `Harp` doesn't play a pre-recorded `.wav` file. It simulates a physical string via **Karplus–Strong synthesis** (`js/audio.js`):
1. A short burst of filtered noise is **comb-notched** at the exact pluck point `pos` (plucking near an end sounds bright and nasal; plucking the middle sounds warm and hollow).
2. That burst circulates through a delay line, a loop lowpass filter (darkening higher frequencies over time like a real vibrating string), and a **first-order allpass filter** whose coefficient is solved via 40 iterations of binary search (`bisection`) so fractional wavelengths stay strictly in tune across `C2`–`C7`.
3. A 4 ms high-passed transient adds the physical finger/pick attack, and the rendered buffer is cached in an LRU `Map` (48 buffers on desktop, 28 on mobile) for zero-latency re-plucks, routed through a stereo panner and a procedurally generated 3.2-second dark stereo convolution room.

### Chapter 4: Making Sound Visible
At the same instant, `Renderer` triggers a 4-harmonic **standing-wave** simulation along the string (`k = 1..4`, weighted by `sin(k * pi * pos) / k^2`), drawing not just the vibrating curve and layered additive glow, but also **two ghost afterimages** sampled `1/70`s and `2/70`s behind the current frame, plus directional sparks and twin light runners racing to the pegs.

### Chapter 5: The Notes Book
Press the book icon (or `B`) and a small panel opens on the right. Each chapter explains one scale—where it comes from and why it sounds the way it does—and offers short tunes to try, from originals like *Falling mist* to traditional melodies like *Sakura Sakura* and *Amazing Grace*. Press play and AirHARP clears the air, lays out exactly the strings that tune needs as a little harp (long, low strings on the left, note names underneath), and plays it once. Then it's your turn: the next string to pluck breathes amber, the note chips light up as you go, and finishing the tune sends light racing down every string.

---

## What I Learnt Making It

1. **Never smooth the gesture trigger the same way you smooth the cursor.**
   Smooth fingertips feel magical when drawing strings, *unless* you smooth the thumb-to-index pinch distance too—that adds lag right when you try to let go. Keeping the pinch ratio **raw** (`r = dist(thumb, index) / handSize`) and stabilizing it with hysteresis (`< 0.30` to engage, `> 0.42` to release) plus a 3-frame confirmation made pinching feel crisp and deliberate.

2. **Basic Karplus–Strong goes out of tune—allpass phase math fixes it.**
   A naive integer-sample delay loop drifts sharper or flatter as notes climb into upper octaves, and heavy lowpass damping shifts phase too. Calculating the exact phase delay of the lowpass filter at the fundamental frequency and compensating the fractional remainder with a solved allpass filter kept every scale (`Hirajōshi`, `In`, `Pentatonic`, `Minor`, `Dorian`) dead-on in tune.

3. **Boundary hysteresis stops musical flicker.**
   When dragging a string's endpoint right between two scale notes, tiny 1-pixel hand tremors make the note jitter back and forth violently. Adding a `0.22`-semitone hysteresis guard inside `snap()` (and ignoring pinches while a hand is moving faster than `1100 px/s`) eliminated accidental note-chatter completely.

4. **One abstraction (`agent`) beats three separate input handlers.**
   Early on, supporting webcam hands, mouse, and touch could have meant three tangled gesture codebases. Normalizing mouse and touch into the exact same `{ pinch, pinchPt, tips }` agent structure meant every feature—slingshot pulls, strums, endpoint dragging—automatically worked everywhere, even with no camera attached.

5. **A pinch in 2D isn't a pinch.**
   My first version judged pinches from the flat 2D image, and simply moving my hands kept drawing strings: turn an open hand edge-on to the camera and the thumb and index tips overlap. I tested it by replaying real hand landmarks, rotated through every angle, through the gesture engine. About **21%** of those "just moving" sequences produced a phantom string. Adding half-weighted depth, a raw-depth cap, a tip-to-tip check, a short still hold, and cancelling drafts when tracking drops took that to **0%**, while 12 of 13 real pinches in the reference reel still registered.

6. **Static HTTPS unlocks the whole experience.**
   Because browsers lock `getUserMedia` behind secure origins (`localhost` or HTTPS), requiring a local script (`start.sh` / `start.bat`) created friction whenever sharing or testing on a phone. Keeping the app 100% build-free with local vendored WASM and `.nojekyll` static assets means GitHub Pages turns a local experiment into an instant, private, link-clickable instrument.

---

## Scales & Music Guide

Never played a harp or music theory before? Here is what the scales and controls actually mean—and how to sound great right away.

Want the theory with something to play? Open the **notes book** (`B`): every scale below has its own chapter and tunes that set up their own strings.

### Choosing a Scale (`S` or keys `1`–`6`)

A **scale** is a curated set of notes that naturally sound good together. Pick one from the dock (or press `1`–`6`):

| Key | Scale | Notes | Vibe & When to Use It |
|---|---|---|---|
| `1` | **Hirajōshi** *(default)* | `C D E♭ G A♭` | Traditional Japanese koto scale. Dreamy, cinematic, and almost impossible to make sound "wrong." |
| `2` | **In** | `C D♭ F G A♭` | Moody, mysterious Japanese scale with dramatic half-step tension (`C → D♭`). |
| `3` | **Pentatonic** | `C D E G A` | Bright, open 5-note scale. Warm, uplifting melodies and effortless chords. |
| `4` | **Minor** | `C E♭ F G B♭` | Soulful, expressive minor pentatonic—great for emotional slow arpeggios. |
| `5` | **Dorian** | `C D E♭ F G A B♭` | Rich 7-note scale (minor with a brighter 6th `A`) for fuller, flowing progressions. |
| `6` | **Free** | *All pitches* | Snapping off. Every tiny length change shifts pitch continuously—great for slides and bends. |

### Music Terms in AirHARP (With Examples)

- **Pitch & String Length (Octaves):**
  Shorter strings vibrate faster and sound **higher**; longer strings sound **lower** (spanning 5 octaves from `C2` to `C7`). Cutting a string's length in half jumps up **1 octave** (e.g., `C4` → `C5`).
  - *Try this:* Draw one long string across the screen for a deep bass note, then draw two short strings near a corner for bright bell-like highs.
- **Strum & Arpeggio:**
  Playing notes one right after another in a sweep is an **arpeggio** (or **strum**). AirHARP detects the exact order your fingertip crosses each string.
  - *Try this:* Draw **5 vertical strings** side by side from longest (left) to shortest (right) on **Hirajōshi**, then sweep your hand slowly left-to-right for a lush harp cascade—or whip fast for a punchy chord.
- **Timbre & Pluck Position:**
  Where you strike a string changes its **timbre** (tone color). Plucking near a peg emphasizes higher overtones (bright, metallic, nasal); plucking the middle sounds warm and mellow.
  - *Try this:* Pluck the same string near the top peg, then near the center, and listen to the difference in brightness.
- **Damping (Muting) & Slingshot Pluck:**
  In real instruments, resting a finger on a ringing string **damps** (silences) it. Pinching the middle of a string mutes it immediately; pulling it back and releasing launches a louder **slingshot pluck** with stronger visual vibration.
- **Glissando / Pitch Bend (`Free` mode):**
  A **glissando** slides continuously between pitches instead of jumping note-to-note.
  - *Try this:* Press `6` (**Free**), pluck a string, then quickly pinch and drag one of its pegs inward or outward to bend the ringing note like a pedal steel or sitar.

---

## Controls & Shortcuts

| Input | Action |
|---|---|
| **Pinch thumb + index, pull, release** | Draw a string (1 hand, or 2 hands pulling apart) |
| **Swipe fingertip(s) across strings** | Pluck / strum in sweep order (speed = volume) |
| **Pinch & drag an endpoint** | Resize / re-pitch (drag onto opposite end to remove) |
| **Pinch string center, pull, release** | Mute while held, then slingshot pluck |
| **Mouse / Touch** | Hover/swipe to pluck; drag or hold to draw/pull; 2-finger tap lays a string |
| **Book icon / `B`** | Open the notes book: pick a tune, hear it, then play it on the glowing strings |

**Keyboard:** `Z` Undo · `C` Clear · `R` Record clip · `S` Cycle scale (`1`–`6` select directly) · `H` Toggle hand skeleton · `B` Notes book

**Run locally (optional):**
- **Windows:** double-click `start.bat`
- **macOS / Linux:** `./start.sh`

---

## Credits & Inspiration

- Inspired by the air harp reel by **@sonicdeadhorse (鄭各均)**, made in TouchDesigner.
- **MediaPipe Tasks Vision 1.2.3** by Google (Apache-2.0), vendored in `vendor/mediapipe` with usage logging disabled so nothing is sent anywhere.
- **Jost** typeface by The Jost Project Authors (SIL Open Font License), in `fonts/` with its licence.
- *Sakura Sakura*, *Amazing Grace* and *Scarborough Fair* are traditional, public-domain melodies; the other tunes were written for AirHARP.
- Hand landmark model: Google's `hand_landmarker.task` (float16, v1), bundled in `models/` with fallback fetch from Google's storage if missing.
