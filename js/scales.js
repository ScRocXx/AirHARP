// Scales, note names, and the length → pitch rule.

export const SCALES = [
  { id: 'hirajoshi', name: 'Hirajōshi', pcs: [0, 2, 3, 7, 8],          notes: 'C D E♭ G A♭' },
  { id: 'in',        name: 'In',        pcs: [0, 1, 5, 7, 8],          notes: 'C D♭ F G A♭' },
  { id: 'pentatonic',name: 'Pentatonic',pcs: [0, 2, 4, 7, 9],          notes: 'C D E G A' },
  { id: 'minor',     name: 'Minor',     pcs: [0, 3, 5, 7, 10],         notes: 'C E♭ F G B♭' },
  { id: 'dorian',    name: 'Dorian',    pcs: [0, 2, 3, 5, 7, 9, 10],   notes: 'C D E♭ F G A B♭' },
  { id: 'free',      name: 'Free',      pcs: null,                     notes: 'no snapping' },
];

export const scaleById = id => SCALES.find(s => s.id === id) || SCALES[0];

const NAMES = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'];

export const MIDI_MIN = 36;   // C2
export const MIDI_MAX = 96;   // C7

export const midiToFreq = m => 440 * Math.pow(2, (m - 69) / 12);

export function noteName(midi, free = false) {
  const r = Math.round(midi);
  const name = NAMES[((r % 12) + 12) % 12] + (Math.floor(r / 12) - 1);
  if (!free) return name;
  const cents = Math.round((midi - r) * 100);
  return Math.abs(cents) < 8 ? name : `${name} ${cents > 0 ? '+' : '−'}${Math.abs(cents)}`;
}

// Like a real string: frequency ∝ 1 / length.
// Calibrated to the original piece: a string 0.358 × sqrt(W·H) long sounds D4.
export function lengthToMidi(len, viewW, viewH) {
  const ref = Math.sqrt(viewW * viewH) * 0.358;
  const m = 62 - 12 * Math.log2(Math.max(len, 1) / ref);
  return Math.min(MIDI_MAX, Math.max(MIDI_MIN, m));
}

export function midiToLength(midi, viewW, viewH) {
  return Math.sqrt(viewW * viewH) * 0.358 * Math.pow(2, (62 - midi) / 12);
}

// Nearest allowed note. `current` adds a little hysteresis so a held
// endpoint sitting on a boundary doesn't flicker between two notes.
export function snap(cont, scale, current = null) {
  if (!scale.pcs) return cont;
  let best = null, bestD = Infinity;
  const base = Math.floor(cont) - 7;
  for (let m = base; m <= base + 14; m++) {
    if (!scale.pcs.includes(((m % 12) + 12) % 12)) continue;
    const d = Math.abs(cont - m);
    if (d < bestD) { bestD = d; best = m; }
  }
  if (current != null && current !== best && scale.pcs.includes(((current % 12) + 12) % 12)) {
    if (Math.abs(cont - current) < bestD + 0.22) return current;
  }
  return Math.min(MIDI_MAX, Math.max(MIDI_MIN, best));
}

// Which colour slot a note uses (scale degree, or pitch class in free mode).
export function degreeOf(midi, scale) {
  const pc = ((Math.round(midi) % 12) + 12) % 12;
  if (!scale.pcs) return pc;
  const i = scale.pcs.indexOf(pc);
  return i < 0 ? pc : i;
}
