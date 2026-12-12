// The notes book: what each scale is, and short tunes to try on it.
// Notes are written as name+octave ('Eb4' = E♭ in octave 4), with a length in beats.
// Traditional melodies are public domain; the rest are written for AirHARP.

export const BOOK_INTRO =
  'Shorter strings sing higher. Halve a string and it jumps an octave — the same rule as a guitar fret or a harp.';

export const BOOK = [
  {
    scaleId: 'hirajoshi',
    title: 'Hirajōshi',
    notes: 'C D E♭ G A♭',
    feel: 'misty, patient',
    text: 'Taken from a tuning of the koto, the Japanese zither. Two half-steps sit beside wide gaps, so lines sigh downward and hang in the air. With only five notes, there is nothing to clash: any string you hit belongs.',
    verses: [
      { id: 'mist', name: 'Falling mist', bpm: 84,
        notes: [['G4', 1], ['Eb4', 1], ['D4', 1], ['C4', 2], ['Eb4', 1], ['D4', 1], ['C4', 1], ['Ab3', 3]] },
      { id: 'lantern', name: 'Lantern', bpm: 96,
        notes: [['C4', 1], ['D4', 1], ['Eb4', 1], ['G4', 2], ['Ab4', 1], ['G4', 1], ['Eb4', 2], ['D4', 1], ['C4', 3]] },
      { id: 'shores', name: 'Two shores', bpm: 100,
        notes: [['C5', 1], ['Ab4', 1], ['G4', 2], ['Eb4', 1], ['D4', 1], ['C4', 2], ['G4', 1], ['Ab4', 1], ['C5', 1], ['D5', 1], ['C5', 3]] },
    ],
  },
  {
    scaleId: 'in',
    title: 'In',
    notes: 'C D♭ F G A♭',
    feel: 'mournful, old city',
    text: 'The city scale of Edo-period Japan, also called miyako-bushi. Half-steps lean up into F and into C, which gives it a sad, bowing pull. "Sakura Sakura" is written in it.',
    verses: [
      { id: 'sakura', name: 'Sakura Sakura', trad: true, bpm: 88,
        notes: [['F4', 1], ['F4', 1], ['G4', 2], ['F4', 1], ['F4', 1], ['G4', 2],
                ['F4', 1], ['G4', 1], ['Ab4', 1], ['G4', 1], ['F4', 1], ['G4', 0.5], ['F4', 0.5], ['Db4', 2],
                ['C4', 1], ['Ab3', 1], ['C4', 1], ['Db4', 1], ['C4', 1], ['C4', 0.5], ['Ab3', 0.5], ['G3', 3]] },
      { id: 'bell', name: 'Temple bell', bpm: 72,
        notes: [['C5', 2], ['Ab4', 1], ['G4', 1], ['F4', 2], ['Db4', 1], ['C4', 3]] },
    ],
  },
  {
    scaleId: 'pentatonic',
    title: 'Pentatonic',
    notes: 'C D E G A',
    feel: 'open, bright',
    text: 'A major scale with its two rubbing notes (F and B) taken out. It turns up all over the world: Scottish reels, Chinese folk song, gospel. With no half-steps, nothing can clash.',
    verses: [
      { id: 'grace', name: 'Amazing Grace', trad: true, bpm: 92,
        notes: [['G4', 1], ['C5', 2], ['E5', 0.5], ['C5', 0.5], ['E5', 2], ['D5', 1], ['C5', 2], ['A4', 1], ['G4', 2],
                ['G4', 1], ['C5', 2], ['E5', 0.5], ['C5', 0.5], ['E5', 2], ['D5', 1], ['G5', 3]] },
      { id: 'field', name: 'Open field', bpm: 104,
        notes: [['C4', 1], ['D4', 1], ['E4', 1], ['G4', 2], ['A4', 1], ['G4', 1], ['E4', 2], ['D4', 1], ['C4', 3]] },
    ],
  },
  {
    scaleId: 'minor',
    title: 'Minor',
    notes: 'C E♭ F G B♭',
    feel: 'bluesy, earthy',
    text: 'The minor pentatonic, the first shape every blues and rock guitarist learns. The flat third (E♭) and flat seventh (B♭) give it its swagger.',
    verses: [
      { id: 'porch', name: 'Back porch', bpm: 100,
        notes: [['C5', 1], ['Bb4', 1], ['G4', 1], ['F4', 1], ['Eb4', 1], ['F4', 1], ['G4', 2], ['Eb4', 1], ['C4', 3]] },
      { id: 'answer', name: 'Call and answer', bpm: 96,
        notes: [['G4', 1], ['Bb4', 1], ['C5', 2], ['Bb4', 1], ['G4', 1], ['F4', 2], ['Eb4', 1], ['F4', 1], ['C4', 3]] },
    ],
  },
  {
    scaleId: 'dorian',
    title: 'Dorian',
    notes: 'C D E♭ F G A B♭',
    feel: 'sad but hopeful',
    text: 'A minor scale with a raised sixth: A instead of A♭. That one bright note keeps the sadness hopeful. You can hear it in "Scarborough Fair", "Oye Como Va" and Miles Davis’s "So What".',
    verses: [
      { id: 'scarborough', name: 'Scarborough Fair', trad: true, bpm: 100,
        notes: [['C4', 2], ['C4', 1], ['G4', 2], ['G4', 1], ['D4', 1.5], ['Eb4', 0.5], ['D4', 1], ['C4', 3],
                ['G4', 1], ['Bb4', 2], ['C5', 1], ['Bb4', 1.5], ['G4', 0.5], ['A4', 1], ['F4', 1], ['G4', 3]] },
      { id: 'brass', name: 'Rain on brass', bpm: 108,
        notes: [['D4', 1], ['F4', 1], ['A4', 2], ['G4', 1], ['F4', 1], ['Eb4', 1], ['D4', 1], ['C4', 3]] },
    ],
  },
  {
    scaleId: 'free',
    title: 'Free',
    notes: 'no snapping',
    feel: 'liquid, unruly',
    text: 'No scale at all. A string’s length becomes its exact pitch, in-between notes included, and dragging an end slides like a fretless bass. Draw one long string, pluck it, then slowly pull an end inward.',
    verses: [],
  },
];

const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export function parseNote(s) {
  const m = /^([A-G])(#|b)?(-?\d)$/.exec(s);
  if (!m) throw new Error(`bad note ${s}`);
  return 12 * (+m[3] + 1) + PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
}
export const prettyNote = s => s.replace(/^([A-G])b/, '$1♭').replace(/^([A-G])#/, '$1♯');
