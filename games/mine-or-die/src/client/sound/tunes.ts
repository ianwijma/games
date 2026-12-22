/**
 * The three tunes of a day (d110), written for this game: a calm morning, a steady busy groove and
 * a fast one for the last minutes. Data plus the pure step from bars to timed notes; `music.ts`
 * makes them audible.
 *
 * All three use only the white keys (C major, D dorian, A minor), so a cross-fade never clashes.
 * The leads stay between C4 and F5: high leads tire the ear in a game that runs for hours.
 *
 * A bar of a lead is 8 eighths: a note name starts a note, "." holds it, "_" is a rest. A bar of
 * drums is 16 sixteenths: k kick, s snare, h hat, "." nothing.
 */

export type TuneName = "morning" | "busy" | "last";
export const TUNE_NAMES: readonly TuneName[] = ["morning", "busy", "last"];

type Chord = "C" | "Dm" | "Em" | "F" | "G" | "Am";

interface Section {
  /** One chord per bar. */
  chords: readonly Chord[];
  /** One line per bar; none = no lead here. */
  lead?: readonly string[];
  /** Per sixteenth, a digit picks the chord tone (0 to 5, 3 = the root an octave up), "." rests. */
  arp: string;
  /** Per eighth: "r" root, "f" fifth, "o" the octave, "." holds, "_" rests. */
  bass: string;
  /** Repeats over the bars of the section. */
  drums: readonly string[];
}

export interface Tune {
  bpm: number;
  /** Overall level, so the three are about equally loud. */
  level: number;
  /** Duty of the lead's pulse wave: 0.5 is round, less is thinner. */
  leadDuty: number;
  leadVolume: number;
  arpVolume: number;
  bassVolume: number;
  drumVolume: number;
  sections: Readonly<Record<string, Section>>;
  /** The sections as the tune was written; `arrange.ts` starts with it and then varies. */
  order: readonly string[];
  /** Every so many sections come 16 quiet bars: only a soft bass, or nothing. 0: never. */
  restEvery: number;
}

const MORNING_LEAD = [
  "_ G4 . C5 D5 . E5 .",
  "B4 . . . _ _ G4 A4",
  "C5 . A4 . F4 . G4 A4",
  "G4 . . . . . _ _",
  "_ E4 . A4 C5 . B4 A4",
  "G4 . . B4 . . E4 .",
  "F4 . A4 . C5 . D5 C5",
  "B4 . . . D5 . . _",
] as const;

const BUSY_A: Section = {
  chords: ["Dm", "Dm", "G", "G", "Am", "C", "Dm", "Dm"],
  lead: [
    "D4 _ F4 A4 _ G4 F4 _",
    "A4 . . _ C5 _ A4 _",
    "B4 _ G4 _ D4 . . _",
    "_ _ G4 A4 B4 _ A4 _",
    "C5 . A4 _ E4 _ G4 _",
    "E4 . G4 . C5 . _ _",
    "A4 _ F4 _ G4 _ E4 _",
    "D4 . . . _ _ _ _",
  ],
  arp: "..1...2...3...2.",
  bass: "r_ro_rf_",
  drums: ["k..hs.h.k.khs.h.", "k..hs.h.k.k.s.hh"],
};

export const TUNES: Readonly<Record<TuneName, Tune>> = {
  morning: {
    bpm: 96,
    level: 1.5,
    leadDuty: 0.5,
    leadVolume: 0.3,
    arpVolume: 0.13,
    bassVolume: 0.3,
    drumVolume: 0.22,
    sections: {
      wake: {
        chords: ["C", "F", "C", "G"],
        arp: "0.1.2.3.2.1.2.1.",
        bass: "r...f...",
        drums: ["................"],
      },
      walk: {
        chords: ["C", "Em", "F", "C", "Am", "Em", "F", "G"],
        lead: MORNING_LEAD,
        arp: "0...2...1...2...",
        bass: "r..r.f..",
        drums: ["....h.......h...", "....h.......h.h."],
      },
      hill: {
        chords: ["Dm", "G", "C", "Am", "Dm", "F", "G", "G"],
        lead: [
          "F4 . . . A4 . . .",
          "G4 . . B4 . . . _",
          "E5 . D5 . C5 . . G4",
          "A4 . . . . . _ _",
          "D5 . . C5 . . A4 .",
          "C5 . . A4 . . F4 .",
          "G4 . A4 . B4 . D5 .",
          "D5 . . . . . _ _",
        ],
        arp: "0.1.2.1.3.1.2.1.",
        bass: "r...f.r.",
        drums: ["k...h...k...h.h."],
      },
      stride: {
        chords: ["C", "Em", "F", "C", "Am", "Em", "F", "G"],
        lead: MORNING_LEAD,
        arp: "0.2.1.2.3.2.1.2.",
        bass: "r_f_r_f_",
        drums: ["k...h.h.k...h.h.", "k...h.h.k.k.h..h"],
      },
    },
    order: ["wake", "walk", "hill", "stride"],
    restEvery: 0,
  },

  busy: {
    bpm: 112,
    level: 1.85,
    leadDuty: 0.25,
    leadVolume: 0.24,
    arpVolume: 0.12,
    bassVolume: 0.32,
    drumVolume: 0.32,
    sections: {
      gears: BUSY_A,
      shift: {
        ...BUSY_A,
        chords: ["Dm", "F", "G", "Am", "Dm", "C", "G", "Am"],
        lead: [
          "F4 _ A4 _ D5 . C5 _",
          "A4 _ C5 _ F4 . . _",
          "G4 _ B4 _ D5 . B4 _",
          "C5 . A4 . E4 . _ _",
          "_ D4 F4 _ A4 _ D5 _",
          "C5 . G4 . E4 . . _",
          "D5 . B4 . G4 . A4 B4",
          "A4 . . . . . _ _",
        ],
        arp: "0.2.3.2.0.2.3.2.",
      },
      lift: {
        chords: ["F", "C", "G", "Dm", "F", "C", "Am", "Am"],
        lead: [
          "A4 . . . C5 . . .",
          "G4 . . . . E4 . .",
          "B4 . . . D5 . . .",
          "A4 . . . . . _ _",
          "_ C5 . A4 . F4 . .",
          "_ E5 . D5 . C5 . .",
          "A4 . B4 . C5 . E5 .",
          "E5 . . . D5 . C5 .",
        ],
        arp: "0.1.2.3.2.1.0.1.",
        bass: "r.r_f.f_",
        drums: ["k...s...k.k.s..."],
      },
      breather: {
        chords: ["Dm", "C", "G", "Dm", "F", "C", "G", "Am"],
        lead: [
          "_ _ _ _ _ _ D5 .",
          "_ _ _ _ C5 . . _",
          "B4 . . . _ _ _ _",
          "_ _ A4 . _ _ F4 .",
          "_ _ _ _ _ _ A4 .",
          "_ _ _ _ G4 . . _",
          "D5 . . . _ _ _ _",
          "_ _ C5 . _ _ E4 .",
        ],
        arp: "0...1...2...1...",
        bass: "r...__f.",
        drums: ["k.......h.......", "k.......h...h..."],
      },
    },
    order: ["gears", "shift", "lift", "breather", "gears", "lift"],
    restEvery: 9,
  },

  last: {
    bpm: 144,
    level: 1.8,
    leadDuty: 0.25,
    leadVolume: 0.24,
    arpVolume: 0.12,
    bassVolume: 0.32,
    drumVolume: 0.34,
    sections: {
      rush: {
        chords: ["Am", "F", "C", "G", "Am", "F", "Dm", "Em"],
        lead: [
          "A4 C5 _ E5 _ C5 A4 _",
          "A4 C5 _ F5 . E5 C5 _",
          "G4 C5 _ E5 _ D5 C5 _",
          "B4 . D5 . G4 . _ _",
          "E5 . C5 _ A4 _ C5 _",
          "F5 . C5 _ A4 _ C5 _",
          "D5 . F5 . E5 . D5 .",
          "E5 . . . B4 . . _",
        ],
        arp: "0.1.2.1.0.1.2.1.",
        bass: "rororofo",
        drums: ["k.h.s.h.k.k.s.h.", "k.h.s.h.k.k.s.ss"],
      },
      chase: {
        chords: ["F", "G", "Am", "Am", "F", "G", "Em", "Em"],
        lead: [
          "C5 . . A4 . . F4 .",
          "D5 . . B4 . . G4 .",
          "E5 . . C5 . . A4 .",
          "E5 . D5 . C5 . B4 .",
          "A4 . . C5 . . F5 .",
          "G4 . . B4 . . D5 .",
          "E5 . . . . . D5 .",
          "B4 . . . . . _ _",
        ],
        arp: "0123210101232101",
        bass: "rrorrorf",
        drums: ["k..hs..hk.khs..h"],
      },
      clock: {
        chords: ["Am", "Am", "F", "F", "Dm", "Dm", "Em", "Em"],
        lead: [
          "A4 _ A4 _ A4 _ B4 _",
          "C5 _ C5 _ C5 _ B4 _",
          "A4 _ A4 _ A4 _ C5 _",
          "F5 . . E5 . . C5 .",
          "D5 _ D5 _ D5 _ E5 _",
          "F5 _ F5 _ F5 _ D5 _",
          "E5 . D5 . B4 . G4 .",
          "E5 . . . . . _ _",
        ],
        arp: "0.0.1.1.2.2.1.1.",
        bass: "r_r_r_r_",
        drums: ["k...h...k...h...", "k...h...k.h.s.s."],
      },
    },
    order: ["rush", "chase", "clock", "rush", "chase"],
    restEvery: 0,
  },
};

const SEMITONES: Readonly<Record<string, number>> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** The MIDI number of a white key such as "A4" (69). */
export function midiOf(name: string): number {
  const step = SEMITONES[name[0] ?? ""];
  const octave = Number(name.slice(1));
  if (step === undefined || !Number.isInteger(octave)) throw new Error(`not a note: ${name}`);
  return 12 * (octave + 1) + step;
}

export const hzOf = (midi: number): number => 440 * 2 ** ((midi - 69) / 12);

/** Root, third, fifth. The arpeggio plays them from C4 up, the bass two octaves lower. */
const CHORDS: Readonly<Record<Chord, readonly [number, number, number]>> = {
  C: [60, 64, 67],
  Dm: [62, 65, 69],
  Em: [64, 67, 71],
  F: [65, 69, 72],
  G: [55, 59, 62],
  Am: [57, 60, 64],
};

export interface Note {
  /** Seconds from the start of the section. */
  at: number;
  dur: number;
  midi: number;
}

export interface Hit {
  at: number;
  drum: "k" | "s" | "h";
}

export type Part = "lead" | "arp" | "bass" | "drums";

export interface Score {
  /** Length in seconds. */
  length: number;
  /** One note at a time per voice, in order. */
  lead: Note[];
  arp: Note[];
  bass: Note[];
  drums: Hit[];
}

export const barSeconds = (tune: Tune): number => 240 / tune.bpm;

/** A section's bars as timed notes. Every note ends inside it, so any section may follow. */
export function scoreOf(tune: Tune, name: string): Score {
  const section = tune.sections[name];
  if (!section) throw new Error(`no section ${name}`);
  const eighth = 30 / tune.bpm;
  const sixteenth = eighth / 2;
  const score: Score = { length: 0, lead: [], arp: [], bass: [], drums: [] };
  for (const [i, chord] of section.chords.entries()) {
    const t = i * 8 * eighth;
    const tones = CHORDS[chord];
    const [root, , fifth] = tones;
    const line = section.lead?.[i]?.split(" ");
    if (line) voice(score.lead, line, t, eighth, midiOf);
    const low = root - 24 < 36 ? root - 12 : root - 24;
    const bassOf: Record<string, number> = { r: low, f: low + fifth - root, o: low + 12 };
    voice(score.bass, [...section.bass], t, eighth, (c) => bassOf[c] ?? low);
    for (const [s, c] of [...section.arp].entries()) {
      if (c === ".") continue;
      const n = Number(c);
      const midi = (tones[n % 3] ?? root) + 12 * Math.floor(n / 3);
      score.arp.push({ at: t + s * sixteenth, dur: sixteenth * 1.6, midi });
    }
    const drums = section.drums[i % section.drums.length] ?? "";
    for (const [s, c] of [...drums].entries()) {
      if (c === "k" || c === "s" || c === "h") {
        score.drums.push({ at: t + s * sixteenth, drum: c });
      }
    }
  }
  score.length = section.chords.length * barSeconds(tune);
  trim(score.arp, score.length);
  return score;
}

function voice(
  into: Note[],
  line: readonly string[],
  t: number,
  step: number,
  midi: (token: string) => number,
): void {
  if (line.length !== 8) throw new Error(`a bar has 8 eighths: ${line.join(" ")}`);
  let open: Note | null = null;
  for (const [i, token] of line.entries()) {
    if (token === ".") {
      if (open) open.dur += step;
    } else if (token === "_") {
      open = null;
    } else {
      open = { at: t + i * step, dur: step, midi: midi(token) };
      into.push(open);
    }
  }
}

/** One note at a time: a note ends where the next one starts, and at the end of the section. */
function trim(notes: Note[], length: number): void {
  for (const [i, note] of notes.entries()) {
    note.dur = Math.min(note.dur, (notes[i + 1]?.at ?? length) - note.at);
  }
}
