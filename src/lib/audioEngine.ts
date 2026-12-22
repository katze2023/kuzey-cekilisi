/**
 * WinterAudioEngine — 100% Web Audio API synthesized Music Box & Micro-SFX Engine.
 * Zero external audio files, zero harsh square/sawtooth waves.
 *
 * Instrument palette:
 * - Main Melody: Celesta / Music Box (pure sine + subtle 2nd & 3rd triangle harmonics, 8ms attack, 1.4s exp decay)
 * - Accompaniment: Warm Winter Pad / Soft Bass (sine + gentle triangle through 600Hz low-pass filter)
 * - Atmosphere: Subtle Sleigh Bells (5000Hz high-pass short white noise + high metallic sine glints)
 * - Space: Stereo Feedback Delay (0.28s, feedback 0.22, warm low-pass inside feedback loop)
 */

export interface MelodyNote {
  /** Scientific pitch notation (e.g. 'C5', 'F#5', 'Bb5') or 'R' for rest */
  note: string;
  /** Duration in quarter-note beats */
  beats: number;
  /** Relative note velocity (0..1) */
  velocity?: number;
}

export interface PadChord {
  /** Chord notes in scientific pitch notation */
  notes: string[];
  /** Beat offset from start of track */
  startBeat: number;
  /** Duration in quarter-note beats */
  durationBeats: number;
  /** Relative velocity (0..1) */
  velocity?: number;
}

export interface TrackDefinition {
  id: 'jingle-bells' | 'silent-night' | 'we-wish-you' | 'deck-the-halls';
  title: string;
  subtitle: string;
  bpm: number;
  timeSignature: [number, number];
  /** Sleigh bell hit interval in beats (e.g. 1 = every beat, 3 = beat 1 of 3/4 bar) */
  sleighBellStepBeats: number;
  /** Relative sleigh bell intensity (0..1) */
  sleighBellGain: number;
  melody: MelodyNote[];
  pads: PadChord[];
}

export interface AudioEngineSnapshot {
  isPlaying: boolean;
  needsUserGesture: boolean;
  userPaused: boolean;
  currentTrackIndex: number;
  currentTrack: TrackDefinition;
  volume: number;
  isMuted: boolean;
}

type AudioStateListener = (snapshot: AudioEngineSnapshot) => void;

const NOTE_SEMITONE_MAP: Record<string, number> = {
  C: 0,
  D: 2,
  E: 4,
  F: 5,
  G: 7,
  A: 9,
  B: 11,
};

export const DEFAULT_VOLUME = 0.35;
export const TRACK_GAP_SECONDS = 1.5;
const AUTOPLAY_FADE_IN_SECONDS = 1.2;

/**
 * Converts a MIDI note number to frequency in Hz (A4 = MIDI 69 = 440Hz).
 */
export function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * Converts scientific pitch notation (e.g. 'C5', 'F#5', 'Bb4') into Hz.
 * Returns 0 for rests ('R' or empty string).
 */
export function noteToFreq(note: string): number {
  const trimmed = note.trim();
  if (!trimmed || trimmed.toUpperCase() === 'R') {
    return 0;
  }

  const match = /^([A-Ga-g])([#b]?)(-?\d+)$/.exec(trimmed);
  if (!match) {
    throw new Error(`Invalid note format: ${note}`);
  }

  const letter = match[1].toUpperCase();
  const accidental = match[2];
  const octave = Number(match[3]);

  let semitone = NOTE_SEMITONE_MAP[letter];
  if (accidental === '#') semitone += 1;
  if (accidental === 'b') semitone -= 1;

  const midi = (octave + 1) * 12 + semitone;
  return midiToFreq(midi);
}

/**
 * Computes the total length of a track in beats from its melody line.
 */
export function getTrackTotalBeats(track: TrackDefinition): number {
  return track.melody.reduce((sum, item) => sum + item.beats, 0);
}

/**
 * Cyclic next-track index helper.
 */
export function getNextTrackIndex(currentIndex: number, totalTracks = WINTER_REPERTOIRE.length): number {
  if (totalTracks <= 0) return 0;
  return ((currentIndex % totalTracks) + totalTracks + 1) % totalTracks;
}

/**
 * Clamps volume safely within [0, 1].
 */
export function clampVolume(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_VOLUME;
  return Math.min(1, Math.max(0, value));
}

/**
 * Repertoire of 4 classic winter/New Year melodies with accurate pitches,
 * rhythmic phrasing, and warm harmonic pad voicings.
 */
export const WINTER_REPERTOIRE: readonly TrackDefinition[] = [
  // 1. Jingle Bells — Cheerful, medium tempo (4/4, C Major)
  {
    id: 'jingle-bells',
    title: 'Jingle Bells',
    subtitle: 'Neşeli · 4/4',
    bpm: 122,
    timeSignature: [4, 4],
    sleighBellStepBeats: 1,
    sleighBellGain: 0.72,
    melody: [
      // Bars 1-2
      { note: 'E5', beats: 1 }, { note: 'E5', beats: 1 }, { note: 'E5', beats: 2, velocity: 0.95 },
      { note: 'E5', beats: 1 }, { note: 'E5', beats: 1 }, { note: 'E5', beats: 2, velocity: 0.95 },
      // Bars 3-4
      { note: 'E5', beats: 1 }, { note: 'G5', beats: 1, velocity: 0.95 }, { note: 'C5', beats: 1.5 }, { note: 'D5', beats: 0.5 },
      { note: 'E5', beats: 3.5, velocity: 0.95 }, { note: 'R', beats: 0.5 },
      // Bars 5-6
      { note: 'F5', beats: 1 }, { note: 'F5', beats: 1 }, { note: 'F5', beats: 1.5 }, { note: 'F5', beats: 0.5 },
      { note: 'F5', beats: 1 }, { note: 'E5', beats: 1 }, { note: 'E5', beats: 1 }, { note: 'E5', beats: 0.5 }, { note: 'E5', beats: 0.5 },
      // Bars 7-8
      { note: 'E5', beats: 1 }, { note: 'D5', beats: 1 }, { note: 'D5', beats: 1 }, { note: 'E5', beats: 1 },
      { note: 'D5', beats: 2 }, { note: 'G5', beats: 2, velocity: 0.92 },
      // Bars 9-10
      { note: 'E5', beats: 1 }, { note: 'E5', beats: 1 }, { note: 'E5', beats: 2, velocity: 0.95 },
      { note: 'E5', beats: 1 }, { note: 'E5', beats: 1 }, { note: 'E5', beats: 2, velocity: 0.95 },
      // Bars 11-12
      { note: 'E5', beats: 1 }, { note: 'G5', beats: 1, velocity: 0.95 }, { note: 'C5', beats: 1.5 }, { note: 'D5', beats: 0.5 },
      { note: 'E5', beats: 3.5, velocity: 0.95 }, { note: 'R', beats: 0.5 },
      // Bars 13-14
      { note: 'F5', beats: 1 }, { note: 'F5', beats: 1 }, { note: 'F5', beats: 1.5 }, { note: 'F5', beats: 0.5 },
      { note: 'F5', beats: 1 }, { note: 'E5', beats: 1 }, { note: 'E5', beats: 1 }, { note: 'E5', beats: 0.5 }, { note: 'E5', beats: 0.5 },
      // Bars 15-16
      { note: 'G5', beats: 1, velocity: 0.95 }, { note: 'G5', beats: 1 }, { note: 'F5', beats: 1 }, { note: 'D5', beats: 1 },
      { note: 'C5', beats: 4, velocity: 1 },
    ],
    pads: [
      { notes: ['C3', 'G3', 'E4'], startBeat: 0, durationBeats: 8 },
      { notes: ['C3', 'G3', 'E4'], startBeat: 8, durationBeats: 8 },
      { notes: ['F3', 'C4', 'A4'], startBeat: 16, durationBeats: 4 },
      { notes: ['C3', 'G3', 'E4'], startBeat: 20, durationBeats: 4 },
      { notes: ['D3', 'A3', 'F#4'], startBeat: 24, durationBeats: 4 },
      { notes: ['G3', 'B3', 'D4'], startBeat: 28, durationBeats: 4 },
      { notes: ['C3', 'G3', 'E4'], startBeat: 32, durationBeats: 8 },
      { notes: ['C3', 'G3', 'E4'], startBeat: 40, durationBeats: 8 },
      { notes: ['F3', 'C4', 'A4'], startBeat: 48, durationBeats: 4 },
      { notes: ['C3', 'G3', 'E4'], startBeat: 52, durationBeats: 4 },
      { notes: ['G3', 'B3', 'F4'], startBeat: 56, durationBeats: 4 },
      { notes: ['C3', 'G3', 'E4'], startBeat: 60, durationBeats: 4 },
    ],
  },

  // 2. Silent Night / Sessiz Gece — Peaceful 3/4 waltz (G Major)
  {
    id: 'silent-night',
    title: 'Sessiz Gece',
    subtitle: 'Huzurlu Vals · 3/4',
    bpm: 78,
    timeSignature: [3, 4],
    sleighBellStepBeats: 3,
    sleighBellGain: 0.26,
    melody: [
      // Bars 1-2 ("Si-lent night")
      { note: 'D5', beats: 1.5, velocity: 0.85 }, { note: 'E5', beats: 0.5, velocity: 0.78 }, { note: 'D5', beats: 1, velocity: 0.82 },
      { note: 'B4', beats: 3, velocity: 0.8 },
      // Bars 3-4 ("Ho-ly night")
      { note: 'D5', beats: 1.5, velocity: 0.85 }, { note: 'E5', beats: 0.5, velocity: 0.78 }, { note: 'D5', beats: 1, velocity: 0.82 },
      { note: 'B4', beats: 3, velocity: 0.8 },
      // Bars 5-6 ("All is calm")
      { note: 'A5', beats: 2, velocity: 0.9 }, { note: 'A5', beats: 1, velocity: 0.82 },
      { note: 'F#5', beats: 3, velocity: 0.85 },
      // Bars 7-8 ("All is bright")
      { note: 'G5', beats: 2, velocity: 0.9 }, { note: 'G5', beats: 1, velocity: 0.82 },
      { note: 'D5', beats: 3, velocity: 0.82 },
      // Bars 9-10 ("Round yon vir-gin")
      { note: 'E5', beats: 2, velocity: 0.88 }, { note: 'E5', beats: 1, velocity: 0.82 },
      { note: 'G5', beats: 1.5, velocity: 0.9 }, { note: 'F#5', beats: 0.5, velocity: 0.82 }, { note: 'E5', beats: 1, velocity: 0.84 },
      // Bars 11-12 ("Mo-ther and child")
      { note: 'D5', beats: 1.5, velocity: 0.86 }, { note: 'E5', beats: 0.5, velocity: 0.78 }, { note: 'D5', beats: 1, velocity: 0.82 },
      { note: 'B4', beats: 3, velocity: 0.8 },
      // Bars 13-14 ("Ho-ly in-fant so")
      { note: 'E5', beats: 2, velocity: 0.88 }, { note: 'E5', beats: 1, velocity: 0.82 },
      { note: 'G5', beats: 1.5, velocity: 0.9 }, { note: 'F#5', beats: 0.5, velocity: 0.82 }, { note: 'E5', beats: 1, velocity: 0.84 },
      // Bars 15-16 ("ten-der and mild")
      { note: 'D5', beats: 1.5, velocity: 0.86 }, { note: 'E5', beats: 0.5, velocity: 0.78 }, { note: 'D5', beats: 1, velocity: 0.82 },
      { note: 'B4', beats: 3, velocity: 0.8 },
      // Bars 17-18 ("Sleep in hea-ven-ly")
      { note: 'A5', beats: 2, velocity: 0.9 }, { note: 'A5', beats: 1, velocity: 0.84 },
      { note: 'C6', beats: 1.5, velocity: 0.86 }, { note: 'A5', beats: 0.5, velocity: 0.8 }, { note: 'F#5', beats: 1, velocity: 0.82 },
      // Bars 19-20 ("peace")
      { note: 'G5', beats: 3, velocity: 0.9 },
      { note: 'B5', beats: 3, velocity: 0.82 },
      // Bars 21-22 ("Sleep in hea-ven-ly")
      { note: 'G5', beats: 1, velocity: 0.84 }, { note: 'D5', beats: 1, velocity: 0.8 }, { note: 'B4', beats: 1, velocity: 0.78 },
      { note: 'D5', beats: 1.5, velocity: 0.82 }, { note: 'C5', beats: 0.5, velocity: 0.78 }, { note: 'A4', beats: 1, velocity: 0.76 },
      // Bars 23-24 ("peace")
      { note: 'G4', beats: 4.5, velocity: 0.85 },
    ],
    pads: [
      { notes: ['G3', 'B3', 'D4'], startBeat: 0, durationBeats: 6 },
      { notes: ['G3', 'B3', 'D4'], startBeat: 6, durationBeats: 6 },
      { notes: ['D3', 'A3', 'C4', 'F#4'], startBeat: 12, durationBeats: 6 },
      { notes: ['G3', 'B3', 'D4'], startBeat: 18, durationBeats: 6 },
      { notes: ['C3', 'G3', 'E4'], startBeat: 24, durationBeats: 6 },
      { notes: ['G3', 'B3', 'D4'], startBeat: 30, durationBeats: 6 },
      { notes: ['C3', 'G3', 'E4'], startBeat: 36, durationBeats: 6 },
      { notes: ['G3', 'B3', 'D4'], startBeat: 42, durationBeats: 6 },
      { notes: ['D3', 'A3', 'C4', 'F#4'], startBeat: 48, durationBeats: 6 },
      { notes: ['G3', 'B3', 'D4'], startBeat: 54, durationBeats: 6 },
      { notes: ['G3', 'B3', 'D4'], startBeat: 60, durationBeats: 3 },
      { notes: ['D3', 'A3', 'C4', 'F#4'], startBeat: 63, durationBeats: 3 },
      { notes: ['G3', 'B3', 'D4'], startBeat: 66, durationBeats: 4.5 },
    ],
  },

  // 3. We Wish You a Merry Christmas — Lively celebratory 3/4 (G Major)
  {
    id: 'we-wish-you',
    title: 'We Wish You a Merry Christmas',
    subtitle: 'Kutlama · 3/4',
    bpm: 136,
    timeSignature: [3, 4],
    sleighBellStepBeats: 1,
    sleighBellGain: 0.65,
    melody: [
      // Pickup
      { note: 'D5', beats: 1, velocity: 0.82 },
      // Bar 1-2
      { note: 'G5', beats: 1, velocity: 0.95 }, { note: 'G5', beats: 0.5 }, { note: 'A5', beats: 0.5 }, { note: 'G5', beats: 0.5 }, { note: 'F#5', beats: 0.5 },
      { note: 'E5', beats: 1, velocity: 0.9 }, { note: 'E5', beats: 1 }, { note: 'E5', beats: 1 },
      // Bar 3-4
      { note: 'A5', beats: 1, velocity: 0.95 }, { note: 'A5', beats: 0.5 }, { note: 'B5', beats: 0.5 }, { note: 'A5', beats: 0.5 }, { note: 'G5', beats: 0.5 },
      { note: 'F#5', beats: 1, velocity: 0.9 }, { note: 'D5', beats: 1 }, { note: 'D5', beats: 1 },
      // Bar 5-6
      { note: 'B5', beats: 1, velocity: 0.96 }, { note: 'B5', beats: 0.5 }, { note: 'C6', beats: 0.5 }, { note: 'B5', beats: 0.5 }, { note: 'A5', beats: 0.5 },
      { note: 'G5', beats: 1, velocity: 0.92 }, { note: 'E5', beats: 1 }, { note: 'D5', beats: 0.5 }, { note: 'D5', beats: 0.5 },
      // Bar 7-8
      { note: 'E5', beats: 1 }, { note: 'A5', beats: 1, velocity: 0.94 }, { note: 'F#5', beats: 1 },
      { note: 'G5', beats: 2, velocity: 0.96 }, { note: 'D5', beats: 1, velocity: 0.82 },
      // Bar 9-12 ("Good tidings we bring...")
      { note: 'G5', beats: 1, velocity: 0.92 }, { note: 'G5', beats: 1 }, { note: 'G5', beats: 1 },
      { note: 'F#5', beats: 2, velocity: 0.9 }, { note: 'F#5', beats: 1 },
      { note: 'G5', beats: 1 }, { note: 'F#5', beats: 1 }, { note: 'E5', beats: 1 },
      { note: 'D5', beats: 2, velocity: 0.9 }, { note: 'A5', beats: 1, velocity: 0.92 },
      // Bar 13-16 ("Good tidings for Christmas and a Happy New Year")
      { note: 'B5', beats: 1, velocity: 0.95 }, { note: 'A5', beats: 1 }, { note: 'G5', beats: 1 },
      { note: 'D6', beats: 1, velocity: 0.92 }, { note: 'D5', beats: 1 }, { note: 'D5', beats: 0.5 }, { note: 'D5', beats: 0.5 },
      { note: 'E5', beats: 1 }, { note: 'A5', beats: 1, velocity: 0.94 }, { note: 'F#5', beats: 1 },
      { note: 'G5', beats: 3, velocity: 1 },
    ],
    pads: [
      { notes: ['G3', 'B3', 'D4'], startBeat: 1, durationBeats: 3 },
      { notes: ['C3', 'G3', 'E4'], startBeat: 4, durationBeats: 3 },
      { notes: ['A3', 'C#4', 'E4'], startBeat: 7, durationBeats: 3 },
      { notes: ['D3', 'A3', 'F#4'], startBeat: 10, durationBeats: 3 },
      { notes: ['B3', 'D#4', 'F#4'], startBeat: 13, durationBeats: 3 },
      { notes: ['E3', 'B3', 'G4'], startBeat: 16, durationBeats: 3 },
      { notes: ['C3', 'G3', 'E4'], startBeat: 19, durationBeats: 1.5 },
      { notes: ['D3', 'A3', 'F#4'], startBeat: 20.5, durationBeats: 1.5 },
      { notes: ['G3', 'B3', 'D4'], startBeat: 22, durationBeats: 3 },
      { notes: ['G3', 'B3', 'D4'], startBeat: 25, durationBeats: 3 },
      { notes: ['D3', 'A3', 'F#4'], startBeat: 28, durationBeats: 3 },
      { notes: ['E3', 'B3', 'G4'], startBeat: 31, durationBeats: 3 },
      { notes: ['D3', 'A3', 'F#4'], startBeat: 34, durationBeats: 3 },
      { notes: ['G3', 'B3', 'D4'], startBeat: 37, durationBeats: 3 },
      { notes: ['D3', 'A3', 'F#4'], startBeat: 40, durationBeats: 3 },
      { notes: ['C3', 'G3', 'E4'], startBeat: 43, durationBeats: 1.5 },
      { notes: ['D3', 'A3', 'F#4'], startBeat: 44.5, durationBeats: 1.5 },
      { notes: ['G3', 'B3', 'D4'], startBeat: 46, durationBeats: 3 },
    ],
  },

  // 4. Deck the Halls — Warm & flowing 4/4 (D Major)
  {
    id: 'deck-the-halls',
    title: 'Deck the Halls',
    subtitle: 'Sıcak & Akıcı · 4/4',
    bpm: 116,
    timeSignature: [4, 4],
    sleighBellStepBeats: 1,
    sleighBellGain: 0.58,
    melody: [
      // Bars 1-4
      { note: 'A5', beats: 1.5, velocity: 0.94 }, { note: 'G5', beats: 0.5 }, { note: 'F#5', beats: 1 }, { note: 'E5', beats: 1 },
      { note: 'D5', beats: 1 }, { note: 'E5', beats: 1 }, { note: 'F#5', beats: 1 }, { note: 'D5', beats: 1 },
      { note: 'E5', beats: 0.5 }, { note: 'F#5', beats: 0.5 }, { note: 'G5', beats: 0.5 }, { note: 'E5', beats: 0.5 }, { note: 'F#5', beats: 1.5 }, { note: 'E5', beats: 0.5 },
      { note: 'D5', beats: 1 }, { note: 'C#5', beats: 1 }, { note: 'D5', beats: 2, velocity: 0.95 },
      // Bars 5-8
      { note: 'A5', beats: 1.5, velocity: 0.94 }, { note: 'G5', beats: 0.5 }, { note: 'F#5', beats: 1 }, { note: 'E5', beats: 1 },
      { note: 'D5', beats: 1 }, { note: 'E5', beats: 1 }, { note: 'F#5', beats: 1 }, { note: 'D5', beats: 1 },
      { note: 'E5', beats: 0.5 }, { note: 'F#5', beats: 0.5 }, { note: 'G5', beats: 0.5 }, { note: 'E5', beats: 0.5 }, { note: 'F#5', beats: 1.5 }, { note: 'E5', beats: 0.5 },
      { note: 'D5', beats: 1 }, { note: 'C#5', beats: 1 }, { note: 'D5', beats: 2, velocity: 0.95 },
      // Bars 9-12 ("Don we now our gay apparel...")
      { note: 'E5', beats: 1.5, velocity: 0.9 }, { note: 'F#5', beats: 0.5 }, { note: 'G5', beats: 1 }, { note: 'E5', beats: 1 },
      { note: 'F#5', beats: 1.5, velocity: 0.92 }, { note: 'G5', beats: 0.5 }, { note: 'A5', beats: 1 }, { note: 'E5', beats: 1 },
      { note: 'F#5', beats: 0.5 }, { note: 'G#5', beats: 0.5 }, { note: 'A5', beats: 1 }, { note: 'B5', beats: 0.5 }, { note: 'C#6', beats: 0.5 }, { note: 'D6', beats: 1, velocity: 0.94 },
      { note: 'C#6', beats: 1 }, { note: 'B5', beats: 1 }, { note: 'A5', beats: 2, velocity: 0.95 },
      // Bars 13-16 ("Troll the ancient Yuletide carol...")
      { note: 'A5', beats: 1.5, velocity: 0.95 }, { note: 'G5', beats: 0.5 }, { note: 'F#5', beats: 1 }, { note: 'E5', beats: 1 },
      { note: 'D5', beats: 1 }, { note: 'E5', beats: 1 }, { note: 'F#5', beats: 1 }, { note: 'D5', beats: 1 },
      { note: 'B5', beats: 0.5, velocity: 0.95 }, { note: 'B5', beats: 0.5 }, { note: 'B5', beats: 0.5 }, { note: 'B5', beats: 0.5 }, { note: 'A5', beats: 1.5, velocity: 0.95 }, { note: 'G5', beats: 0.5 },
      { note: 'F#5', beats: 1 }, { note: 'E5', beats: 1 }, { note: 'D5', beats: 2.5, velocity: 1 },
    ],
    pads: [
      { notes: ['D3', 'A3', 'F#4'], startBeat: 0, durationBeats: 4 },
      { notes: ['D3', 'A3', 'F#4'], startBeat: 4, durationBeats: 4 },
      { notes: ['G3', 'B3', 'D4'], startBeat: 8, durationBeats: 2 },
      { notes: ['D3', 'A3', 'F#4'], startBeat: 10, durationBeats: 2 },
      { notes: ['A3', 'C#4', 'E4'], startBeat: 12, durationBeats: 2 },
      { notes: ['D3', 'A3', 'F#4'], startBeat: 14, durationBeats: 2 },
      { notes: ['D3', 'A3', 'F#4'], startBeat: 16, durationBeats: 4 },
      { notes: ['D3', 'A3', 'F#4'], startBeat: 20, durationBeats: 4 },
      { notes: ['G3', 'B3', 'D4'], startBeat: 24, durationBeats: 2 },
      { notes: ['D3', 'A3', 'F#4'], startBeat: 26, durationBeats: 2 },
      { notes: ['A3', 'C#4', 'E4'], startBeat: 28, durationBeats: 2 },
      { notes: ['D3', 'A3', 'F#4'], startBeat: 30, durationBeats: 2 },
      { notes: ['A3', 'C#4', 'E4'], startBeat: 32, durationBeats: 4 },
      { notes: ['D3', 'A3', 'F#4'], startBeat: 36, durationBeats: 4 },
      { notes: ['E3', 'B3', 'G#4'], startBeat: 40, durationBeats: 4 },
      { notes: ['A3', 'C#4', 'E4'], startBeat: 44, durationBeats: 4 },
      { notes: ['D3', 'A3', 'F#4'], startBeat: 48, durationBeats: 4 },
      { notes: ['D3', 'A3', 'F#4'], startBeat: 52, durationBeats: 4 },
      { notes: ['G3', 'B3', 'D4'], startBeat: 56, durationBeats: 2 },
      { notes: ['D3', 'A3', 'F#4'], startBeat: 58, durationBeats: 2 },
      { notes: ['A3', 'C#4', 'E4'], startBeat: 60, durationBeats: 2 },
      { notes: ['D3', 'A3', 'F#4'], startBeat: 62, durationBeats: 2.5 },
    ],
  },
];

interface ScheduledBeatCursor {
  melodyIndex: number;
  melodyBeat: number;
  padIndex: number;
  sleighBeat: number;
  trackStartTime: number;
  trackTotalBeats: number;
}

class WinterAudioEngine {
  private static instance: WinterAudioEngine | null = null;

  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private isPlaying = false;
  private needsUserGesture = false;
  private userPaused = false;
  private currentTrackIndex = 0;
  private volume = DEFAULT_VOLUME;
  private isMuted = false;

  private schedulerTimer: number | null = null;
  private nextTrackTimer: number | null = null;
  private cursor: ScheduledBeatCursor | null = null;
  private gestureAttached = false;
  private visibilityAttached = false;
  private pausedByVisibility = false;
  private autoplayInitialized = false;

  private listeners = new Set<AudioStateListener>();

  private constructor() {}

  public static getInstance(): WinterAudioEngine {
    if (!WinterAudioEngine.instance) {
      WinterAudioEngine.instance = new WinterAudioEngine();
    }
    return WinterAudioEngine.instance;
  }

  public getSnapshot(): AudioEngineSnapshot {
    return {
      isPlaying: this.isPlaying,
      needsUserGesture: this.needsUserGesture,
      userPaused: this.userPaused,
      currentTrackIndex: this.currentTrackIndex,
      currentTrack: WINTER_REPERTOIRE[this.currentTrackIndex],
      volume: this.volume,
      isMuted: this.isMuted,
    };
  }

  public subscribe(listener: AudioStateListener): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    const snap = this.getSnapshot();
    for (const listener of this.listeners) {
      listener(snap);
    }
  }

  private getEffectiveGain(): number {
    if (this.isMuted || this.volume <= 0.001) return 0.0001;
    // Gentle musical curve so 35% feels warm and comfortable
    return Math.pow(this.volume, 1.35) * 0.88;
  }

  private ensureAudioGraph(): AudioContext | null {
    if (typeof window === 'undefined') return null;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;

    if (!AudioCtx) return null;

    if (!this.ctx) {
      this.attachVisibilityListener();
      const ctx = new AudioCtx();
      this.ctx = ctx;

      // Soft dynamics protection against transient peaks
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-16, ctx.currentTime);
      compressor.knee.setValueAtTime(22, ctx.currentTime);
      compressor.ratio.setValueAtTime(3.5, ctx.currentTime);
      compressor.attack.setValueAtTime(0.01, ctx.currentTime);
      compressor.release.setValueAtTime(0.22, ctx.currentTime);
      compressor.connect(ctx.destination);

      // Master volume bus for music box
      const masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(this.getEffectiveGain(), ctx.currentTime);
      masterGain.connect(compressor);
      this.masterGain = masterGain;

      // Music mix bus (dry + warm stereo feedback delay)
      const musicBus = ctx.createGain();
      musicBus.gain.setValueAtTime(1, ctx.currentTime);
      musicBus.connect(masterGain);
      this.musicBus = musicBus;

      // Independent SFX bus so chime/reveal work even when music is paused (unless muted)
      const sfxBus = ctx.createGain();
      sfxBus.gain.setValueAtTime(1, ctx.currentTime);
      sfxBus.connect(compressor);
      this.sfxBus = sfxBus;

      // Stereo Feedback Delay (0.28s, feedback 0.22, low-pass filtered snowy hall resonance)
      this.buildStereoDelay(ctx, musicBus, masterGain);
      this.buildStereoDelay(ctx, sfxBus, compressor, 0.22);

      // Pre-generate 0.35s crisp white noise buffer for sleigh bells & snow shimmer
      const sampleCount = Math.floor(ctx.sampleRate * 0.35);
      const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < sampleCount; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buffer;
    }

    return this.ctx;
  }

  private buildStereoDelay(
    ctx: AudioContext,
    source: AudioNode,
    destination: AudioNode,
    wetAmount = 0.28,
  ): void {
    const delayL = ctx.createDelay(1.0);
    const delayR = ctx.createDelay(1.0);
    delayL.delayTime.setValueAtTime(0.28, ctx.currentTime);
    delayR.delayTime.setValueAtTime(0.305, ctx.currentTime);

    const feedbackL = ctx.createGain();
    const feedbackR = ctx.createGain();
    feedbackL.gain.setValueAtTime(0.22, ctx.currentTime);
    feedbackR.gain.setValueAtTime(0.22, ctx.currentTime);

    const lpL = ctx.createBiquadFilter();
    lpL.type = 'lowpass';
    lpL.frequency.setValueAtTime(2200, ctx.currentTime);
    lpL.Q.setValueAtTime(0.6, ctx.currentTime);

    const lpR = ctx.createBiquadFilter();
    lpR.type = 'lowpass';
    lpR.frequency.setValueAtTime(2000, ctx.currentTime);
    lpR.Q.setValueAtTime(0.6, ctx.currentTime);

    const wetGain = ctx.createGain();
    wetGain.gain.setValueAtTime(wetAmount, ctx.currentTime);

    // Subtle stereo panning if supported
    if (typeof ctx.createStereoPanner === 'function') {
      const panL = ctx.createStereoPanner();
      const panR = ctx.createStereoPanner();
      panL.pan.setValueAtTime(-0.55, ctx.currentTime);
      panR.pan.setValueAtTime(0.55, ctx.currentTime);

      source.connect(delayL);
      source.connect(delayR);

      delayL.connect(lpL);
      lpL.connect(feedbackL);
      feedbackL.connect(delayR); // gentle ping-pong warmth
      lpL.connect(panL);
      panL.connect(wetGain);

      delayR.connect(lpR);
      lpR.connect(feedbackR);
      feedbackR.connect(delayL);
      lpR.connect(panR);
      panR.connect(wetGain);
    } else {
      source.connect(delayL);
      delayL.connect(lpL);
      lpL.connect(feedbackL);
      feedbackL.connect(delayL);
      lpL.connect(wetGain);
    }

    wetGain.connect(destination);
  }

  /**
   * Autoplay is intentionally disabled to save resources and avoid ungestured AudioContext warnings.
   * The single AudioContext graph is lazily initialized only when the user clicks Play or triggers SFX.
   */
  public initAutoplay(): void {
    this.autoplayInitialized = true;
    this.needsUserGesture = false;
  }

  private readonly onDocumentVisibilityChange = (): void => {
    if (typeof document === 'undefined') return;
    this.handleVisibilityChange(document.visibilityState === 'hidden');
  };

  private attachVisibilityListener(): void {
    if (this.visibilityAttached || typeof document === 'undefined') return;
    this.visibilityAttached = true;
    document.addEventListener('visibilitychange', this.onDocumentVisibilityChange);
  }

  /**
   * Pauses scheduler & suspends AudioContext when backgrounded to save CPU,
   * and resumes cleanly when returning to the foreground tab.
   */
  public handleVisibilityChange(hidden: boolean): void {
    if (hidden) {
      if (this.isPlaying) {
        this.pausedByVisibility = true;
        this.isPlaying = false;
        this.stopSchedulers();
        if (this.ctx && this.ctx.state === 'running') {
          this.ctx.suspend().catch(() => {});
        }
        this.emit();
      }
      return;
    }

    if (this.pausedByVisibility && !this.userPaused) {
      this.pausedByVisibility = false;
      if (!this.ctx) {
        this.isPlaying = true;
        this.emit();
        return;
      }
      if (this.ctx.state === 'suspended') {
        this.ctx
          .resume()
          .then(() => {
            if (!this.userPaused) {
              this.startPlaybackInternal(true);
            }
          })
          .catch(() => {});
      } else {
        this.startPlaybackInternal(true);
      }
    }
  }

  private readonly handleFirstPointerGesture = (event: Event): void => {
    const target = event.target as Element | null;
    if (target && typeof target.closest === 'function' && target.closest('[data-audio-control="true"]')) {
      this.detachFirstGestureListener();
      return;
    }

    this.detachFirstGestureListener();
    if (this.userPaused) {
      this.needsUserGesture = false;
      this.emit();
      return;
    }
    this.startWithFadeIn();
  };

  private attachFirstGestureListener(): void {
    if (this.gestureAttached || typeof window === 'undefined') return;
    this.gestureAttached = true;
    window.addEventListener('pointerdown', this.handleFirstPointerGesture, {
      passive: true,
      capture: true,
    });
  }

  private detachFirstGestureListener(): void {
    if (!this.gestureAttached || typeof window === 'undefined') return;
    this.gestureAttached = false;
    window.removeEventListener('pointerdown', this.handleFirstPointerGesture, {
      capture: true,
    });
  }

  public startWithFadeIn(): void {
    const ctx = this.ensureAudioGraph();
    if (!ctx) return;

    this.userPaused = false;
    this.needsUserGesture = false;
    this.detachFirstGestureListener();

    const begin = () => {
      if (this.userPaused) return;
      this.startPlaybackInternal(true);
    };

    if (ctx.state === 'suspended') {
      ctx
        .resume()
        .then(begin)
        .catch(() => {
          this.needsUserGesture = true;
          this.attachFirstGestureListener();
          this.emit();
        });
    } else {
      begin();
    }
  }

  public togglePlay(): void {
    if (this.isPlaying) {
      this.pause();
    } else {
      this.userPaused = false;
      this.needsUserGesture = false;
      this.detachFirstGestureListener();
      const ctx = this.ensureAudioGraph();
      if (!ctx) return;
      if (ctx.state === 'suspended') {
        ctx
          .resume()
          .then(() => this.startPlaybackInternal(true))
          .catch(() => {});
      } else {
        this.startPlaybackInternal(true);
      }
    }
  }

  public pause(): void {
    this.userPaused = true;
    this.needsUserGesture = false;
    this.detachFirstGestureListener();
    this.isPlaying = false;
    this.stopSchedulers();

    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(Math.max(this.masterGain.gain.value, 0.0001), now);
      this.masterGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
    }

    this.emit();
  }

  public nextTrack(): void {
    this.currentTrackIndex = getNextTrackIndex(this.currentTrackIndex);
    this.userPaused = false;
    this.needsUserGesture = false;
    this.detachFirstGestureListener();

    const ctx = this.ensureAudioGraph();
    if (!ctx) {
      this.emit();
      return;
    }

    const startNext = () => {
      this.stopSchedulers();
      this.startPlaybackInternal(false);
    };

    if (ctx.state === 'suspended') {
      ctx
        .resume()
        .then(startNext)
        .catch(() => this.emit());
    } else {
      startNext();
    }
  }

  public setVolume(nextVolume: number): void {
    this.volume = clampVolume(nextVolume);
    if (this.volume > 0.001 && this.isMuted) {
      this.isMuted = false;
    }

    if (this.ctx && this.masterGain && this.isPlaying) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(this.getEffectiveGain(), now, 0.04);
    }

    this.emit();
  }

  public toggleMute(): void {
    this.isMuted = !this.isMuted;
    if (this.ctx && this.masterGain && this.isPlaying) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(this.getEffectiveGain(), now, 0.04);
    }
    this.emit();
  }

  private stopSchedulers(): void {
    if (this.schedulerTimer !== null) {
      window.clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
    if (this.nextTrackTimer !== null) {
      window.clearTimeout(this.nextTrackTimer);
      this.nextTrackTimer = null;
    }
    this.cursor = null;
  }

  private startPlaybackInternal(withFadeIn: boolean): void {
    const ctx = this.ctx;
    const masterGain = this.masterGain;
    if (!ctx || !masterGain) return;

    this.stopSchedulers();
    this.isPlaying = true;
    this.needsUserGesture = false;

    const now = ctx.currentTime;
    const targetGain = this.getEffectiveGain();
    masterGain.gain.cancelScheduledValues(now);
    if (withFadeIn) {
      masterGain.gain.setValueAtTime(0.0001, now);
      masterGain.gain.linearRampToValueAtTime(targetGain, now + AUTOPLAY_FADE_IN_SECONDS);
    } else {
      masterGain.gain.setValueAtTime(Math.max(masterGain.gain.value, 0.0001), now);
      masterGain.gain.linearRampToValueAtTime(targetGain, now + 0.14);
    }

    const track = WINTER_REPERTOIRE[this.currentTrackIndex];
    this.cursor = {
      melodyIndex: 0,
      melodyBeat: 0,
      padIndex: 0,
      sleighBeat: 0,
      trackStartTime: now + 0.06,
      trackTotalBeats: getTrackTotalBeats(track),
    };

    this.scheduleLookahead();
    this.schedulerTimer = window.setInterval(() => this.scheduleLookahead(), 55);
    this.emit();
  }

  private scheduleLookahead(): void {
    if (!this.isPlaying || !this.ctx || !this.cursor) return;

    const ctx = this.ctx;
    const track = WINTER_REPERTOIRE[this.currentTrackIndex];
    const secondsPerBeat = 60 / track.bpm;
    const horizon = ctx.currentTime + 0.22;

    // 1. Schedule Celesta / Music Box melody notes
    while (this.cursor.melodyIndex < track.melody.length) {
      const event = track.melody[this.cursor.melodyIndex];
      const eventTime = this.cursor.trackStartTime + this.cursor.melodyBeat * secondsPerBeat;
      if (eventTime > horizon) break;

      const freq = noteToFreq(event.note);
      if (freq > 0) {
        this.playCelestaNote(freq, eventTime, event.velocity ?? 0.88);
      }

      this.cursor.melodyBeat += event.beats;
      this.cursor.melodyIndex += 1;
    }

    // 2. Schedule Winter Pad accompaniment chords
    while (this.cursor.padIndex < track.pads.length) {
      const chord = track.pads[this.cursor.padIndex];
      const chordTime = this.cursor.trackStartTime + chord.startBeat * secondsPerBeat;
      if (chordTime > horizon) break;

      const durationSec = chord.durationBeats * secondsPerBeat;
      this.playWinterPadChord(chord.notes, chordTime, durationSec, chord.velocity ?? 1);
      this.cursor.padIndex += 1;
    }

    // 3. Schedule delicate Sleigh Bell rhythm touches
    while (this.cursor.sleighBeat < this.cursor.trackTotalBeats) {
      const bellTime = this.cursor.trackStartTime + this.cursor.sleighBeat * secondsPerBeat;
      if (bellTime > horizon) break;

      const isDownbeat =
        Math.round(this.cursor.sleighBeat) % track.timeSignature[0] === 0;
      const accent = isDownbeat ? 1 : 0.58;
      this.playSleighBellTouch(bellTime, track.sleighBellGain * accent);

      this.cursor.sleighBeat += track.sleighBellStepBeats;
    }

    // 4. Seamless transition to next track after a 1.5s gentle pause
    if (
      this.cursor.melodyIndex >= track.melody.length &&
      this.nextTrackTimer === null
    ) {
      const trackEndTime =
        this.cursor.trackStartTime + this.cursor.trackTotalBeats * secondsPerBeat;
      const delayMs = Math.max(
        100,
        Math.round((trackEndTime - ctx.currentTime + TRACK_GAP_SECONDS) * 1000),
      );

      this.nextTrackTimer = window.setTimeout(() => {
        this.nextTrackTimer = null;
        if (!this.isPlaying) return;
        this.currentTrackIndex = getNextTrackIndex(this.currentTrackIndex);
        this.startPlaybackInternal(false);
      }, delayMs);
    }
  }

  /**
   * Celesta / Music Box voice:
   * Fundamental sine + subtle 2nd & 3rd triangle harmonics,
   * fast attack (0.008s), smooth exponential decay (1.4s).
   */
  private playCelestaNote(
    freq: number,
    startTime: number,
    velocity = 0.88,
    targetBus?: AudioNode,
    decaySeconds = 1.4,
  ): void {
    const ctx = this.ctx;
    const bus = targetBus ?? this.musicBus;
    if (!ctx || !bus || freq <= 0) return;

    const noteGain = ctx.createGain();
    const peak = 0.24 * velocity;
    noteGain.gain.setValueAtTime(0.0001, startTime);
    noteGain.gain.linearRampToValueAtTime(peak, startTime + 0.008);
    noteGain.gain.exponentialRampToValueAtTime(0.0006, startTime + decaySeconds);
    noteGain.connect(bus);

    // Fundamental sine
    const osc1 = ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, startTime);
    osc1.connect(noteGain);

    // 2nd harmonic (soft triangle)
    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * 2, startTime);
    gain2.gain.setValueAtTime(0.11, startTime);
    gain2.gain.exponentialRampToValueAtTime(0.001, startTime + decaySeconds * 0.55);
    osc2.connect(gain2);
    gain2.connect(noteGain);

    // 3rd harmonic (delicate sparkle triangle)
    const osc3 = ctx.createOscillator();
    const gain3 = ctx.createGain();
    osc3.type = 'triangle';
    osc3.frequency.setValueAtTime(freq * 3, startTime);
    gain3.gain.setValueAtTime(0.045, startTime);
    gain3.gain.exponentialRampToValueAtTime(0.0008, startTime + decaySeconds * 0.32);
    osc3.connect(gain3);
    gain3.connect(noteGain);

    const stopAt = startTime + decaySeconds + 0.06;
    osc1.start(startTime);
    osc2.start(startTime);
    osc3.start(startTime);
    osc1.stop(stopAt);
    osc2.stop(stopAt);
    osc3.stop(stopAt);

    osc1.onended = () => {
      osc1.disconnect();
      osc2.disconnect();
      osc3.disconnect();
      gain2.disconnect();
      gain3.disconnect();
      noteGain.disconnect();
    };
  }

  /**
   * Warm Winter Pad / Soft Bass accompaniment:
   * Sine + soft triangle routed through a 600Hz low-pass filter at gentle level.
   */
  private playWinterPadChord(
    notes: string[],
    startTime: number,
    durationSec: number,
    velocity = 1,
    targetBus?: AudioNode,
  ): void {
    const ctx = this.ctx;
    const bus = targetBus ?? this.musicBus;
    if (!ctx || !bus || notes.length === 0) return;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(600, startTime);
    filter.Q.setValueAtTime(0.7, startTime);

    const chordGain = ctx.createGain();
    const sustain = Math.max(0.25, durationSec);
    const attack = Math.min(0.28, sustain * 0.3);
    const release = 0.55;
    const level = (0.11 / Math.sqrt(notes.length)) * velocity;

    chordGain.gain.setValueAtTime(0.0001, startTime);
    chordGain.gain.linearRampToValueAtTime(level, startTime + attack);
    chordGain.gain.setValueAtTime(level, startTime + sustain);
    chordGain.gain.exponentialRampToValueAtTime(0.0005, startTime + sustain + release);

    filter.connect(chordGain);
    chordGain.connect(bus);

    const stopAt = startTime + sustain + release + 0.06;
    const oscs: OscillatorNode[] = [];

    notes.forEach((n, idx) => {
      const freq = noteToFreq(n);
      if (freq <= 0) return;
      const osc = ctx.createOscillator();
      // Lowest bass note uses gentle triangle for warmth; upper chord tones use pure sine
      osc.type = idx === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, startTime);
      osc.connect(filter);
      osc.start(startTime);
      osc.stop(stopAt);
      oscs.push(osc);
    });

    if (oscs.length > 0) {
      oscs[0].onended = () => {
        for (const osc of oscs) osc.disconnect();
        filter.disconnect();
        chordGain.disconnect();
      };
    }
  }

  /**
   * Subtle rhythmic sleigh bell touch:
   * 5000Hz high-pass filtered short white noise + crisp high metallic sine glints.
   */
  private playSleighBellTouch(startTime: number, intensity = 0.6): void {
    const ctx = this.ctx;
    const bus = this.musicBus;
    if (!ctx || !bus || !this.noiseBuffer || intensity <= 0.01) return;

    // 1. High-pass 5000Hz short white noise burst
    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = this.noiseBuffer;

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(5000, startTime);
    hp.Q.setValueAtTime(1.1, startTime);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.0001, startTime);
    noiseGain.gain.linearRampToValueAtTime(0.032 * intensity, startTime + 0.004);
    noiseGain.gain.exponentialRampToValueAtTime(0.0004, startTime + 0.085);

    noiseSrc.connect(hp);
    hp.connect(noiseGain);
    noiseGain.connect(bus);

    noiseSrc.start(startTime);
    noiseSrc.stop(startTime + 0.095);

    // 2. High metallic sine bell partials
    const bellGain = ctx.createGain();
    bellGain.gain.setValueAtTime(0.0001, startTime);
    bellGain.gain.linearRampToValueAtTime(0.014 * intensity, startTime + 0.003);
    bellGain.gain.exponentialRampToValueAtTime(0.0003, startTime + 0.11);
    bellGain.connect(bus);

    const bellA = ctx.createOscillator();
    bellA.type = 'sine';
    bellA.frequency.setValueAtTime(5320, startTime);
    bellA.connect(bellGain);

    const bellB = ctx.createOscillator();
    bellB.type = 'sine';
    bellB.frequency.setValueAtTime(7480, startTime);
    bellB.connect(bellGain);

    bellA.start(startTime);
    bellB.start(startTime);
    bellA.stop(startTime + 0.12);
    bellB.stop(startTime + 0.12);

    bellA.onended = () => {
      noiseSrc.disconnect();
      hp.disconnect();
      noiseGain.disconnect();
      bellA.disconnect();
      bellB.disconnect();
      bellGain.disconnect();
    };
  }

  private getSfxScale(): number {
    if (this.isMuted || this.volume <= 0.001) return 0;
    return Math.max(0.28, Math.pow(this.volume, 1.15) * 0.95);
  }

  /**
   * Micro-SFX: "Küreyi Salla" — Rising crystalline arpeggio + gentle snow swish.
   */
  public playShakeChime(): void {
    const scale = this.getSfxScale();
    if (scale <= 0) return;

    const ctx = this.ensureAudioGraph();
    if (!ctx || !this.sfxBus) return;

    const trigger = () => {
      if (!this.ctx || !this.sfxBus) return;
      const now = this.ctx.currentTime + 0.01;

      const sfxEnvelope = this.ctx.createGain();
      sfxEnvelope.gain.setValueAtTime(scale, now);
      sfxEnvelope.connect(this.sfxBus);

      // Ascending crystal arpeggio (C maj9 sparkle)
      const notes = ['C5', 'E5', 'G5', 'B5', 'D6', 'E6', 'G6'];
      notes.forEach((note, index) => {
        const freq = noteToFreq(note);
        this.playCelestaNote(freq, now + index * 0.052, 0.72 + index * 0.03, sfxEnvelope, 1.15);
      });

      // Soft snow-globe shimmer swish (filtered white noise)
      if (this.noiseBuffer) {
        const swish = this.ctx.createBufferSource();
        swish.buffer = this.noiseBuffer;
        swish.loop = true;

        const filter = this.ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(3200, now);
        filter.frequency.exponentialRampToValueAtTime(6400, now + 0.24);
        filter.frequency.exponentialRampToValueAtTime(2800, now + 0.48);
        filter.Q.setValueAtTime(1.4, now);

        const swishGain = this.ctx.createGain();
        swishGain.gain.setValueAtTime(0.0001, now);
        swishGain.gain.linearRampToValueAtTime(0.055 * scale, now + 0.09);
        swishGain.gain.exponentialRampToValueAtTime(0.0004, now + 0.48);

        swish.connect(filter);
        filter.connect(swishGain);
        swishGain.connect(this.sfxBus);

        swish.start(now);
        swish.stop(now + 0.5);
        swish.onended = () => {
          swish.disconnect();
          filter.disconnect();
          swishGain.disconnect();
        };
      }
    };

    if (ctx.state === 'suspended') {
      ctx.resume().then(trigger).catch(() => {});
    } else {
      trigger();
    }
  }

  /**
   * Micro-SFX: Envelope seal break — Magical lush Major 9th celesta chord.
   */
  public playEnvelopeReveal(): void {
    const scale = this.getSfxScale();
    if (scale <= 0) return;

    const ctx = this.ensureAudioGraph();
    if (!ctx || !this.sfxBus) return;

    const trigger = () => {
      if (!this.ctx || !this.sfxBus) return;
      const now = this.ctx.currentTime + 0.015;

      const sfxEnvelope = this.ctx.createGain();
      sfxEnvelope.gain.setValueAtTime(scale, now);
      sfxEnvelope.connect(this.sfxBus);

      // Warm low-pass Cmaj9 pad bloom underneath
      this.playWinterPadChord(['C3', 'G3', 'B3', 'D4'], now, 1.65, 1.15, sfxEnvelope);

      // Rolled crystalline Major 9th celesta chord (C5 - E5 - G5 - B5 - D6 - G6)
      const chordNotes = ['C5', 'E5', 'G5', 'B5', 'D6', 'G6'];
      chordNotes.forEach((note, index) => {
        const freq = noteToFreq(note);
        this.playCelestaNote(freq, now + index * 0.042, 0.84, sfxEnvelope, 1.85);
      });
    };

    if (ctx.state === 'suspended') {
      ctx.resume().then(trigger).catch(() => {});
    } else {
      trigger();
    }
  }

  /**
   * Easter Egg SFX: 10x "Küreyi Salla" — Shimmering Lydian Aurora Borealis celesta fanfare.
   */
  public playAuroraEasterEggFanfare(): void {
    const scale = this.getSfxScale();
    if (scale <= 0) return;

    const ctx = this.ensureAudioGraph();
    if (!ctx || !this.sfxBus) return;

    const trigger = () => {
      if (!this.ctx || !this.sfxBus) return;
      const now = this.ctx.currentTime + 0.02;

      const sfxEnvelope = this.ctx.createGain();
      sfxEnvelope.gain.setValueAtTime(scale, now);
      sfxEnvelope.connect(this.sfxBus);

      // Ethereal Lydian shimmer pad
      this.playWinterPadChord(['F3', 'C4', 'E4', 'A4'], now, 2.4, 1.25, sfxEnvelope);

      // Ascending starry celesta sweep (Fmaj9#11 magical winter sparkle)
      const fanfareNotes = ['F5', 'A5', 'C6', 'E6', 'G6', 'B6', 'C7'];
      fanfareNotes.forEach((note, index) => {
        const freq = noteToFreq(note);
        this.playCelestaNote(freq, now + index * 0.068, 0.85, sfxEnvelope, 2.1);
      });
    };

    if (ctx.state === 'suspended') {
      ctx.resume().then(trigger).catch(() => {});
    } else {
      trigger();
    }
  }
}

export const winterAudio = WinterAudioEngine.getInstance();
export { WinterAudioEngine };
