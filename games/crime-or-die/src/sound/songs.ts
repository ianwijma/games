/**
 * The stations of the car radio, and the tune that each of them plays. All of it is our own. A tune is written down as text:
 * bars with `|` between them, and in every bar what fills its 16 steps.
 */
import { type BAND, BASE } from "./band";

type Player = keyof typeof BAND;
interface Track {
  plays: Player;
  loud: number;
  /** From -1, all the way left, to 1. */
  side?: number;
}
export interface Station {
  id: string;
  name: string;
  /** What it says under that. */
  tune: string;
  /** Beats in a minute, and how much later the second of two steps comes: 0 is evenly, 0.3 swings. */
  bpm: number;
  swing: number;
  tracks: Readonly<Record<string, Track>>;
  /**
   * What every track does in a part of four bars. Fewer bars than that are played again. Drums: a letter for every step, `x`
   * is hard and `o` is soft. Notes: what and for how many steps, such as `D2/3`, `[Dm9]/2` for a chord, and `-/4` for nothing.
   * `with`: everything of that other part too, as far as this one says nothing about it.
   */
  parts: Readonly<Record<string, Readonly<Record<string, string>>>>;
  order: string;
}

/** A drum has no note. */
const isDrum = (p: Player): p is Exclude<Player, keyof typeof BASE> => !(p in BASE);
export const [STEPS, BARS] = [16, 4];

export const STATIONS: readonly Station[] = [
  {
    ...{ id: "kerb", name: "Kerb FM", tune: "Loose Change", bpm: 92, swing: 0.16 },
    tracks: {
      kick: { plays: "kick", loud: 0.8 },
      snare: { plays: "snare", loud: 0.5 },
      hat: { plays: "hat", loud: 0.2, side: 0.3 },
      bass: { plays: "bass", loud: 0.62 },
      keys: { plays: "piano", loud: 0.24, side: -0.25 },
      tune: { plays: "flute", loud: 0.32, side: 0.15 },
      hits: { plays: "brass", loud: 0.2, side: 0.3 },
    },
    parts: {
      A: {
        kick: "x......x..x..... | x......x..x..... | x......x..x..... | x..x...x..x...x.",
        snare: "....x..o.o..x..o | ....x..o.o..x..o | ....x..o.o..x..o | ....x..o.o..x.xx",
        hat: "x.o.x.o.x.o.x.oo",
        bass: `D2/3 -/1 D2/1 -/1 F2/2 G2/2 -/1 A2/2 C3/1 A2/2 | G2/3 -/1 G2/1 -/1 B2/2 D3/2 -/1 B2/2 A2/1 G2/2 |
          D2/3 -/1 D2/1 -/1 F2/2 G2/2 -/1 A2/2 C3/1 A2/2 | A2/3 -/1 A2/1 -/1 C#3/2 E3/2 -/1 C#3/2 C3/1 A2/2`,
        keys: `-/2 [Dm9]/2 -/4 [Dm9]/1 -/1 [Dm9]/3 -/3 | -/2 [G13]/2 -/4 [G13]/1 -/1 [G13]/3 -/3 |
          -/2 [Dm9]/2 -/4 [Dm9]/1 -/1 [Dm9]/3 -/3 | -/2 [A7#9]/2 -/4 [A7#9]/1 -/1 [A7#9]/3 -/3`,
      },
      B: {
        with: "A",
        tune: `A4/3 C5/1 D5/4 C5/2 A4/2 G4/4 | B4/3 D5/1 F5/4 E5/2 D5/2 B4/4 |
          A4/2 -/1 A4/1 C5/2 D5/2 F5/4 D5/4 | E5/6 C#5/2 A4/2 -/2 G4/2 A4/2`,
      },
      C: {
        kick: "x......x..x..... | x......x..x..... | x......x..x..... | x..x...x........",
        snare: "....x..o.o..x..o | ....x..o.o..x..o | ....x..o.o..x..o | ....x..o........",
        hat: "x.o.x.o.x.o.x.oo | x.o.x.o.x.o.x.oo | x.o.x.o.x.o.x.oo | x.o.x.o.........",
        bass: `D2/3 -/1 D2/1 -/1 F2/2 G2/2 -/1 A2/2 C3/1 A2/2 | Bb2/3 -/1 Bb2/1 -/1 D3/2 F3/2 -/1 D3/2 C3/1 Bb2/2 |
          G2/3 -/1 G2/1 -/1 Bb2/2 D3/2 -/1 Bb2/2 A2/1 G2/2 | A2/3 -/1 A2/1 -/1 A2/2 -/8`,
        hits: `[Dm7]/2 -/8 [Dm7]/1 -/5 | [Bbmaj7]/2 -/8 [Bbmaj7]/1 -/5 |
          [Gm7]/2 -/8 [Gm7]/1 -/5 | [A7]/2 -/4 [A7]/2 -/8`,
      },
    },
    order: "A B B C A B C B",
  },
  {
    ...{ id: "neon", name: "Neon Nights", tune: "Late Shift", bpm: 110, swing: 0 },
    tracks: {
      kick: { plays: "kick", loud: 0.8 },
      clap: { plays: "clap", loud: 0.45 },
      hat: { plays: "hat", loud: 0.16, side: 0.2 },
      bass: { plays: "growl", loud: 0.46 },
      pad: { plays: "pad", loud: 0.16 },
      arp: { plays: "pluck", loud: 0.17, side: -0.4 },
      lead: { plays: "lead", loud: 0.24, side: 0.15 },
    },
    parts: {
      A: {
        kick: "x...x...x...x... | x...x...x...x... | x...x...x...x... | x...x...x...x.x.",
        clap: "....x.......x... | ....x.......x... | ....x.......x... | ....x.......x..o",
        hat: "..x...x...x...x. | ..x...x...x...x. | ..x...x...x...x. | ..x...x...x.x.xo",
        bass: `A1/2 A2/2 A1/2 A2/2 A1/2 A2/2 A1/2 A2/2 | F1/2 F2/2 F1/2 F2/2 F1/2 F2/2 F1/2 F2/2 |
          C2/2 C3/2 C2/2 C3/2 C2/2 C3/2 C2/2 C3/2 | G1/2 G2/2 G1/2 G2/2 G1/2 G2/2 G1/2 B1/2`,
        pad: "[Am]/16 | [F]/16 | [C]/16 | [G]/16",
        arp: `A4/1 C5/1 E5/1 A5/1 E5/1 C5/1 A4/1 C5/1 E5/1 A5/1 E5/1 C5/1 A4/1 C5/1 E5/1 C5/1 |
          F4/1 A4/1 C5/1 F5/1 C5/1 A4/1 F4/1 A4/1 C5/1 F5/1 C5/1 A4/1 F4/1 A4/1 C5/1 A4/1 |
          G4/1 C5/1 E5/1 G5/1 E5/1 C5/1 G4/1 C5/1 E5/1 G5/1 E5/1 C5/1 G4/1 C5/1 E5/1 C5/1 |
          G4/1 B4/1 D5/1 G5/1 D5/1 B4/1 G4/1 B4/1 D5/1 G5/1 D5/1 B4/1 G4/1 B4/1 D5/1 B4/1`,
      },
      B: {
        with: "A",
        lead: `E5/6 D5/2 C5/4 A4/4 | C5/6 D5/2 C5/4 A4/4 | G5/6 E5/2 D5/4 C5/4 | D5/8 B4/4 G4/4`,
      },
      C: {
        kick: "x...x...x...x... | x...x...x...x... | x...x...x...x... | x...x...x.x.x.x.",
        clap: "....x.......x... | ....x.......x... | ....x.......x... | ....x...x...x.xx",
        bass: `D2/2 D3/2 D2/2 D3/2 D2/2 D3/2 D2/2 D3/2 | A1/2 A2/2 A1/2 A2/2 A1/2 A2/2 A1/2 A2/2 |
          F1/2 F2/2 F1/2 F2/2 F1/2 F2/2 F1/2 F2/2 | E2/2 E2/2 E2/2 E2/2 E2/2 E2/2 G#2/2 B2/2`,
        pad: "[Dm]/16 | [Am]/16 | [F]/16 | [E]/16",
        lead: `F5/8 E5/4 D5/4 | E5/8 C5/8 | A4/4 C5/4 F5/4 A5/4 | G#5/8 E5/4 B4/4`,
      },
    },
    order: "A B B C A B C B A",
  },
  {
    ...{ id: "getaway", name: "Radio Getaway", tune: "Run the Red", bpm: 170, swing: 0 },
    tracks: {
      kick: { plays: "kick", loud: 0.8 },
      snare: { plays: "snare", loud: 0.56 },
      hat: { plays: "hat", loud: 0.18, side: 0.25 },
      ride: { plays: "ride", loud: 0.1, side: -0.3 },
      bass: { plays: "growl", loud: 0.56 },
      pad: { plays: "pad", loud: 0.14 },
      hits: { plays: "brass", loud: 0.24, side: 0.2 },
      arp: { plays: "pluck", loud: 0.2, side: -0.3 },
    },
    parts: {
      A: {
        kick: "x.........x..... | x.........x..... | x.........x..... | x.....x...x.....",
        snare: "....x..o.o..x..o | ....x..o.o..x..o | ....x..o.o..x..o | ....x..o.o..x.xx",
        hat: "x.x.x.x.x.x.x.x. | x.x.x.x.x.x.x.x. | x.x.x.x.x.x.x.x. | x.x.x.x.x.x.x.xx",
        bass: `E2/6 -/2 E2/2 G2/2 -/2 E2/2 | E2/6 -/2 D2/4 E2/4 |
          C2/6 -/2 C2/2 E2/2 -/2 C2/2 | D2/6 -/2 D2/4 F#2/4`,
        pad: "[Em9]/16 | [Em9]/16 | [Cmaj7]/16 | [D]/16",
      },
      B: {
        with: "A",
        ride: "x...x...x...x...",
        hits: `-/3 [Em]/1 -/4 [Em]/1 -/2 [Em]/1 -/4 | -/3 [Em]/1 -/4 [G]/1 -/2 [G]/1 -/4 |
          -/3 [C]/1 -/4 [C]/1 -/2 [C]/1 -/4 | -/3 [D]/1 -/4 [D]/2 -/2 [D]/2 -/2`,
        arp: `E5/2 B4/2 G4/2 E5/2 D5/2 B4/2 G4/2 B4/2 | E5/2 B4/2 G4/2 G5/2 F#5/2 D5/2 B4/2 D5/2 |
          E5/2 C5/2 G4/2 E5/2 D5/2 C5/2 G4/2 C5/2 | F#5/2 D5/2 A4/2 F#5/2 E5/2 D5/2 A4/2 D5/2`,
      },
      C: {
        kick: "x............... | x............... | x............... | x.......x.x.x.xx",
        hat: "....x.......x... | ....x.......x... | ....x.......x... | ....x.......xxxx",
        bass: "A1/16 | C2/16 | G1/16 | B1/16",
        pad: "[Am7]/16 | [Cmaj7]/16 | [G]/16 | [B7]/16",
        arp: `A4/2 C5/2 E5/2 G5/2 E5/2 C5/2 A4/2 C5/2 | G4/2 B4/2 C5/2 E5/2 G5/2 E5/2 C5/2 B4/2 |
          G4/2 B4/2 D5/2 G5/2 D5/2 B4/2 G4/2 B4/2 | F#4/2 A4/2 B4/2 D#5/2 F#5/2 D#5/2 B4/2 A4/2`,
      },
    },
    order: "A A B B C C B B A B C B",
  },
  {
    ...{ id: "lift", name: "The Lift", tune: "Floor Minus One", bpm: 126, swing: 0.06 },
    tracks: {
      kick: { plays: "kick", loud: 0.4 },
      rim: { plays: "rim", loud: 0.3, side: 0.35 },
      shaker: { plays: "shaker", loud: 0.16, side: -0.35 },
      bass: { plays: "bass", loud: 0.55 },
      keys: { plays: "piano", loud: 0.22, side: -0.2 },
      tune: { plays: "flute", loud: 0.34, side: 0.1 },
      organ: { plays: "organ", loud: 0.1, side: 0.3 },
    },
    parts: {
      A: {
        kick: "x..xx..xx..xx..x",
        rim: "x..x..x...x..x..",
        shaker: "xoxoxoxoxoxoxoxo",
        bass: `F2/3 C3/1 C3/4 F2/3 C3/1 C3/4 | D2/3 A2/1 A2/4 D2/3 A2/1 A2/4 |
          G2/3 D3/1 D3/4 G2/3 D3/1 D3/4 | C2/3 G2/1 G2/4 C2/3 G2/1 E2/4`,
        keys: `[Fmaj7]/3 -/3 [Fmaj7]/2 -/4 [Fmaj7]/2 -/2 | [D7]/3 -/3 [D7]/2 -/4 [D7]/2 -/2 |
          [Gm7]/3 -/3 [Gm7]/2 -/4 [Gm7]/2 -/2 | [C7]/3 -/3 [C7]/2 -/4 [C7]/2 -/2`,
        tune: `A4/3 C5/3 E5/2 D5/4 C5/4 | F#4/3 A4/3 C5/2 D5/2 A4/6 |
          Bb4/3 D5/3 F5/2 D5/4 Bb4/4 | E5/3 D5/3 Bb4/2 G4/8`,
      },
      B: {
        with: "A",
        bass: `Bb2/3 F2/1 F2/4 Bb2/3 F2/1 F2/4 | A2/3 E2/1 E2/4 A2/3 E2/1 E2/4 |
          G2/3 D3/1 D3/4 G2/3 D3/1 D3/4 | C2/3 G2/1 G2/4 C2/3 G2/1 E2/4`,
        keys: `[Bbmaj7]/3 -/3 [Bbmaj7]/2 -/4 [Bbmaj7]/2 -/2 | [Am7]/3 -/3 [Am7]/2 -/4 [Am7]/2 -/2 |
          [Gm7]/3 -/3 [Gm7]/2 -/4 [Gm7]/2 -/2 | [C7]/3 -/3 [C7]/2 -/4 [C7]/2 -/2`,
        organ: "[Bbmaj7]/16 | [Am7]/16 | [Gm7]/16 | [C7]/16",
        tune: `D5/6 C5/2 A4/8 | C5/6 A4/2 G4/8 | Bb4/4 A4/4 G4/4 D5/4 | C5/12 -/4`,
      },
    },
    order: "A A B A A B B A",
  },
  {
    ...{ id: "hay", name: "Hoof & Hay", tune: "Hay Money", bpm: 116, swing: 0.05 },
    tracks: {
      kick: { plays: "kick", loud: 0.6 },
      brush: { plays: "snare", loud: 0.26 },
      bass: { plays: "bass", loud: 0.6 },
      banjo: { plays: "banjo", loud: 0.3, side: -0.3 },
      tune: { plays: "fiddle", loud: 0.26, side: 0.25 },
    },
    parts: {
      A: {
        kick: "x.......x.......",
        brush: "o.ooxooo.ooox.oo",
        bass: `G2/4 -/4 D2/4 -/4 | C2/4 -/4 G2/4 -/4 | G2/4 -/4 D2/4 -/4 | D2/4 -/4 A2/4 F#2/4`,
        banjo: `G3/1 B3/1 D4/1 G4/1 B3/1 D4/1 G4/1 B3/1 D4/1 G4/1 B3/1 D4/1 G4/1 D4/1 B3/1 D4/1 |
          C4/1 E4/1 G4/1 C5/1 E4/1 G4/1 C5/1 E4/1 G4/1 C5/1 E4/1 G4/1 C5/1 G4/1 E4/1 G4/1 |
          G3/1 B3/1 D4/1 G4/1 B3/1 D4/1 G4/1 B3/1 D4/1 G4/1 B3/1 D4/1 G4/1 D4/1 B3/1 D4/1 |
          D4/1 F#4/1 A4/1 D5/1 F#4/1 A4/1 D5/1 F#4/1 A4/1 D5/1 F#4/1 A4/1 D5/1 A4/1 F#4/1 A4/1`,
      },
      B: {
        with: "A",
        tune: `B4/2 D5/2 G5/4 E5/2 D5/2 B4/4 | C5/2 E5/2 G5/4 E5/2 C5/2 A4/4 |
          B4/2 D5/2 G5/2 B5/2 A5/2 G5/2 D5/4 | A4/4 F#5/4 D5/8`,
      },
      C: {
        with: "A",
        bass: `E2/4 -/4 B2/4 -/4 | C2/4 -/4 G2/4 -/4 | D2/4 -/4 A2/4 -/4 | G2/4 -/4 D2/2 E2/2 F#2/4`,
        banjo: `E3/1 G3/1 B3/1 E4/1 G3/1 B3/1 E4/1 G3/1 B3/1 E4/1 G3/1 B3/1 E4/1 B3/1 G3/1 B3/1 |
          C4/1 E4/1 G4/1 C5/1 E4/1 G4/1 C5/1 E4/1 G4/1 C5/1 E4/1 G4/1 C5/1 G4/1 E4/1 G4/1 |
          D4/1 F#4/1 A4/1 D5/1 F#4/1 A4/1 D5/1 F#4/1 A4/1 D5/1 F#4/1 A4/1 D5/1 A4/1 F#4/1 A4/1 |
          G3/1 B3/1 D4/1 G4/1 B3/1 D4/1 G4/1 B3/1 D4/1 G4/1 B3/1 D4/1 G4/4`,
        tune: `G5/4 F#5/2 E5/2 B4/8 | E5/4 D5/2 C5/2 G4/8 | F#5/4 E5/2 D5/2 A4/4 D5/4 | G5/12 -/4`,
      },
    },
    order: "A B B C A B C B",
  },
  {
    ...{ id: "tide", name: "Low Tide Sound", tune: "Salt in the Engine", bpm: 74, swing: 0.1 },
    tracks: {
      kick: { plays: "kick", loud: 0.8 },
      rim: { plays: "rim", loud: 0.4, side: 0.1 },
      hat: { plays: "hat", loud: 0.18, side: 0.3 },
      bass: { plays: "bass", loud: 0.85 },
      skank: { plays: "organ", loud: 0.15, side: -0.3 },
      keys: { plays: "piano", loud: 0.14, side: 0.35 },
      tune: { plays: "brass", loud: 0.22, side: 0.1 },
    },
    parts: {
      A: {
        kick: "........x.......",
        rim: "....o...x...o..o | ....o...x...o... | ....o...x...o..o | ....o...x..x..x.",
        hat: "x.oxx.oxx.oxx.ox",
        bass: `C2/3 -/1 Eb2/2 G2/2 -/2 F2/2 Eb2/2 -/2 | F2/3 -/1 Ab2/2 C3/2 -/2 Ab2/2 F2/2 -/2 |
          C2/3 -/1 Eb2/2 G2/2 -/2 F2/2 Eb2/2 -/2 | G2/3 -/1 B2/2 D3/2 -/2 B2/2 G2/2 -/2`,
        skank: `-/2 [Cm]/1 -/3 [Cm]/1 -/3 [Cm]/1 -/3 [Cm]/1 -/1 | -/2 [Fm]/1 -/3 [Fm]/1 -/3 [Fm]/1 -/3 [Fm]/1 -/1 |
          -/2 [Cm]/1 -/3 [Cm]/1 -/3 [Cm]/1 -/3 [Cm]/1 -/1 | -/2 [G7]/1 -/3 [G7]/1 -/3 [G7]/1 -/3 [G7]/1 -/1`,
        keys: "-/10 G4/1 -/1 Eb4/1 -/3 | -/16 | -/10 C5/1 -/1 G4/1 -/3 | -/16",
      },
      B: {
        with: "A",
        tune: `-/2 C5/2 Eb5/2 G5/4 F5/2 Eb5/4 | -/2 Ab4/2 C5/2 F5/4 Eb5/2 C5/4 |
          -/2 G4/2 C5/2 Eb5/4 D5/2 C5/4 | D5/6 B4/2 G4/8`,
      },
      C: {
        with: "A",
        bass: `Ab2/3 -/1 C3/2 Eb3/2 -/2 C3/2 Ab2/2 -/2 | Bb2/3 -/1 D3/2 F3/2 -/2 D3/2 Bb2/2 -/2 |
          C2/3 -/1 Eb2/2 G2/2 -/2 F2/2 Eb2/2 -/2 | C2/3 -/1 Eb2/2 G2/2 -/8`,
        skank: `-/2 [Ab]/1 -/3 [Ab]/1 -/3 [Ab]/1 -/3 [Ab]/1 -/1 | -/2 [Bb]/1 -/3 [Bb]/1 -/3 [Bb]/1 -/3 [Bb]/1 -/1 |
          -/2 [Cm]/1 -/3 [Cm]/1 -/3 [Cm]/1 -/3 [Cm]/1 -/1 | -/2 [Cm]/1 -/3 [Cm]/1 -/9`,
      },
    },
    order: "A B C A B B C",
  },
  {
    // Hard dance (feedback 262): a kick on every beat that growls the bass as well, and an anthem to shout along with.
    ...{ id: "shoulder", name: "Hard Shoulder", tune: "Hands Off the Brake", bpm: 150, swing: 0 },
    tracks: {
      slam: { plays: "slam", loud: 0.46 },
      clap: { plays: "clap", loud: 0.22 },
      hat: { plays: "hat", loud: 0.13, side: 0.2 },
      ride: { plays: "ride", loud: 0.08, side: -0.25 },
      roll: { plays: "snare", loud: 0.26 },
      bass: { plays: "growl", loud: 0.26 },
      pad: { plays: "pad", loud: 0.14 },
      keys: { plays: "piano", loud: 0.34, side: -0.1 },
      lead: { plays: "super", loud: 0.24 },
      stabs: { plays: "brass", loud: 0.12, side: 0.3 },
      hall: { plays: "hall", loud: 0.26, side: -0.1 },
    },
    parts: {
      // Straight in: the kick, and a bass that answers it.
      A: {
        slam: `G1/4 G1/4 G1/4 G1/4 | Eb1/4 Eb1/4 Eb1/4 Eb1/4 | Bb1/4 Bb1/4 Bb1/4 Bb1/4 |
          F1/4 F1/4 F1/4 F1/2 F1/2`,
        clap: "....x.......x...",
        hat: "..x...x...x...x.",
        bass: `-/2 G2/2 -/2 G2/2 -/2 G2/2 -/2 G2/2 | -/2 Eb2/2 -/2 Eb2/2 -/2 Eb2/2 -/2 Eb2/2 |
          -/2 Bb1/2 -/2 Bb1/2 -/2 Bb1/2 -/2 Bb1/2 | -/2 F2/2 -/2 F2/2 -/2 F2/2 -/2 F2/2`,
        stabs: `-/3 [Gm]/1 -/2 [Gm]/2 -/3 [Gm]/1 -/4 | -/3 [Eb]/1 -/2 [Eb]/2 -/3 [Eb]/1 -/4 |
          -/3 [Bb]/1 -/2 [Bb]/2 -/3 [Bb]/1 -/4 | -/3 [F]/1 -/2 [F]/2 -/2 [F]/2 [F]/4`,
      },
      // Everything stops, and a piano plays it for the first time.
      B: {
        pad: "[Gm]/16 | [Eb]/16 | [Bb]/16 | [F]/16",
        keys: `D4/3 G4/3 Bb4/2 A4/3 G4/3 F4/2 | G4/6 F4/2 Eb4/4 Bb3/4 |
          D4/3 F4/3 Bb4/2 C5/3 Bb4/3 A4/2 | A4/6 G4/2 F4/4 C4/4`,
      },
      // Here it comes.
      C: {
        with: "B",
        roll: "o...o...o...o... | o...o...o...o... | o.o.o.o.o.o.o.o. | xoxoxoxoxxxxxxxx",
        lead: `D5/3 G5/3 Bb5/2 A5/3 G5/3 F5/2 | G5/6 F5/2 Eb5/4 Bb4/4 |
          D5/3 F5/3 Bb5/2 C6/3 Bb5/3 A5/2 | A5/2 A5/2 A5/2 A5/2 A5/1 A5/1 A5/1 A5/1 -/4`,
        hall: "................ | ................ | ................ | ............x...",
      },
      // The anthem.
      D: {
        with: "A",
        ride: "x...x...x...x...",
        pad: "[Gm]/16 | [Eb]/16 | [Bb]/16 | [F]/16",
        lead: `D5/3 G5/3 Bb5/2 A5/3 G5/3 F5/2 | G5/6 F5/2 Eb5/4 Bb4/4 |
          D5/3 F5/3 Bb5/2 C6/3 Bb5/3 A5/2 | A5/6 G5/2 F5/4 C5/4`,
      },
      // And once more, higher, with the whole hall.
      E: {
        with: "D",
        slam: `G1/4 G1/4 G1/4 G1/4 | Eb1/4 Eb1/4 Eb1/4 Eb1/4 | F1/4 F1/4 F1/4 F1/4 |
          D1/4 D1/4 D1/2 D1/2 D1/2 D1/2`,
        bass: `-/2 G2/2 -/2 G2/2 -/2 G2/2 -/2 G2/2 | -/2 Eb2/2 -/2 Eb2/2 -/2 Eb2/2 -/2 Eb2/2 |
          -/2 F2/2 -/2 F2/2 -/2 F2/2 -/2 F2/2 | -/2 D2/2 -/2 D2/2 -/8`,
        stabs: `-/3 [Gm]/1 -/2 [Gm]/2 -/3 [Gm]/1 -/4 | -/3 [Eb]/1 -/2 [Eb]/2 -/3 [Eb]/1 -/4 |
          -/3 [F]/1 -/2 [F]/2 -/3 [F]/1 -/4 | -/3 [D]/1 -/2 [D]/2 -/8`,
        pad: "[Gm]/16 | [Eb]/16 | [F]/16 | [D]/16",
        lead: `D6/3 Bb5/3 G5/2 Bb5/3 A5/3 G5/2 | Bb5/4 G5/4 Eb5/4 G5/4 |
          F5/3 A5/3 C6/2 D6/3 C6/3 A5/2 | F#5/4 A5/4 D6/8`,
        hall: "x.......x....... | x.......x....... | x.......x....... | x...x...x.x.x...",
      },
    },
    order: "A A B B C D E D E B C D E E",
  },
];

const NOTES: Readonly<Record<string, number>> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
/** Half notes above the lowest one, for every kind of chord. */
const CHORDS: Readonly<Record<string, readonly number[]>> = {
  "": [0, 4, 7],
  m: [0, 3, 7],
  "7": [0, 4, 7, 10],
  m7: [0, 3, 7, 10],
  maj7: [0, 4, 7, 11],
  m9: [0, 3, 10, 14],
  "13": [0, 4, 10, 21],
  "7#9": [0, 4, 10, 15],
};
/** The lowest note that a chord may use. All of them stay within twelve of it, so they move as little as possible. */
const CHORD_FROM = 57;
const NAMED = /^([A-G])([#b]?)(.*)$/;
function pitchOf(name: string): { key: number; rest: string } {
  const [, letter = "", sign, rest = ""] = NAMED.exec(name) ?? [];
  const key = NOTES[letter];
  if (key === undefined) throw new Error(`No such note: ${name}`);
  return { key: key + (sign === "#" ? 1 : sign === "b" ? -1 : 0), rest };
}
/** The numbers of the notes that a word stands for: 60 is the C in the middle. */
export function notesOf(word: string): number[] {
  if (word === "-") return [];
  const chord = /^\[(.+)\]$/.exec(word)?.[1];
  if (!chord) {
    const { key, rest } = pitchOf(word);
    return [12 * (Number(rest) + 1) + key];
  }
  const { key, rest } = pitchOf(chord);
  const kind = CHORDS[rest];
  if (!kind) throw new Error(`No such chord: ${chord}`);
  return kind.map((up) => CHORD_FROM + ((((key + up - CHORD_FROM) % 12) + 12) % 12));
}

/** One note of one instrument, in seconds from the start of the tune. */
export interface Cue {
  at: number;
  lasts: number;
  plays: Player;
  /** How much faster than it was made. */
  rate: number;
  loud: number;
  side: number;
}
/** Played softly, as a part of hard, and seconds that a drum rings. */
const [SOFT, RINGS] = [0.42, 0.5];

/** The whole tune of a station once, in order, and how long it is. After that it begins again. */
export function scoreOf({ bpm, swing, tracks, parts, order }: Station): {
  cues: Cue[];
  seconds: number;
} {
  const step = 60 / bpm / 4;
  /** The second of two steps comes later. */
  const timeOf = (n: number) => (n + (n % 2 === 1 ? swing * 2 : 0)) * step;
  const cues: Cue[] = [];
  const names = order.split(" ");
  names.forEach((name, p) => {
    const own = parts[name];
    if (!own) throw new Error(`No such part: ${name}`);
    const all = { ...(own.with && parts[own.with]), ...own };
    for (const [id, text] of Object.entries(all)) {
      const track = tracks[id];
      if (!track) continue;
      const { plays, loud, side = 0 } = track;
      const written = text.split("|").map((b) => b.trim());
      for (let b = 0; b < BARS; b++) {
        const bar = written[b % written.length] ?? "";
        const first = (p * BARS + b) * STEPS;
        if (isDrum(plays)) {
          if (bar.length !== STEPS) throw new Error(`${id} of ${name}: ${bar}`);
          [...bar].forEach((c, n) => {
            if (c === ".") return;
            const each = loud * (c === "o" ? SOFT : 1);
            cues.push({ at: timeOf(first + n), lasts: RINGS, plays, rate: 1, loud: each, side });
          });
          continue;
        }
        let n = 0;
        for (const word of bar.split(/\s+/)) {
          const [what = "", much = ""] = word.split("/");
          const long = Number(much);
          const at = timeOf(first + n);
          const lasts = timeOf(first + n + long) - at;
          for (const note of notesOf(what)) {
            const rate = 2 ** ((note - BASE[plays]) / 12);
            cues.push({ at, lasts, plays, rate, loud, side });
          }
          n += long;
        }
        if (n !== STEPS) throw new Error(`${id} of ${name} has ${n} steps: ${bar}`);
      }
    }
  });
  cues.sort((a, b) => a.at - b.at);
  return { cues, seconds: names.length * BARS * STEPS * step };
}
