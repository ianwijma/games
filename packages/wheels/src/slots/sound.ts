/** What a slot machine sounds like: a lever with teeth, drums that tick and clunk, coins in a tray, and tunes. */
import { createDesk, type Desk, type Heard, type Note, type Tones } from "@games/stage";
import type { CoinHit } from "./coins";
import type { DrumNews } from "./drums";
import type { LeverNews } from "./lever";

export const VOICES = {
  /** The lever over one of its teeth. */
  tooth: {
    tones: [
      [1850, 0.35, 0.008],
      [3100, 0.3, 0.005],
      [520, 0.2, 0.012],
    ],
    tick: [0.6, 0.003, 0.25],
  },
  /** The spring lets go: a thump in a wooden box, and a snap of steel. */
  trip: {
    tones: [
      [74, 1, 0.085],
      [148, 0.5, 0.05],
      [310, 0.25, 0.03],
      [1250, 0.22, 0.012],
    ],
    tick: [0.55, 0.012, 0.6],
  },
  /** An arm falls in the notch of a drum. */
  lock: {
    tones: [
      [196, 0.7, 0.055],
      [392, 0.35, 0.035],
      [905, 0.28, 0.022],
      [2240, 0.16, 0.009],
    ],
    tick: [0.7, 0.006, 0.4],
  },
  /** A sign goes by. */
  pawl: {
    tones: [
      [1300, 0.2, 0.004],
      [2600, 0.12, 0.003],
    ],
    tick: [0.6, 0.0022, 0.5],
  },
  /** The lever is home, or at the bottom. */
  stop: {
    tones: [
      [240, 0.5, 0.03],
      [610, 0.25, 0.018],
    ],
    tick: [0.4, 0.008, 0.7],
  },
  key: {
    tones: [
      [420, 0.4, 0.018],
      [1500, 0.25, 0.007],
    ],
    tick: [0.5, 0.004, 0.4],
  },
  stamp: {
    tones: [
      [120, 0.9, 0.05],
      [260, 0.3, 0.025],
    ],
    tick: [0.7, 0.015, 0.75],
  },
  coin: {
    tones: [
      [4150, 0.3, 0.09],
      [6730, 0.26, 0.12],
      [9480, 0.18, 0.08],
      [12600, 0.08, 0.05],
    ],
    tick: [0.35, 0.002, 0.05],
  },
  tray: {
    tones: [
      [790, 0.35, 0.07],
      [1430, 0.3, 0.08],
      [2950, 0.22, 0.05],
      [4600, 0.12, 0.05],
    ],
    tick: [0.5, 0.004, 0.25],
  },
} satisfies Record<string, Tones>;
export type SlotVoice = keyof typeof VOICES;
type Hit = Heard<SlotVoice>;

/** Every next drum a step higher: do, re, mi, fa, sol. */
const STEPS = [1, 1.122, 1.26, 1.335, 1.498];

/** `x`: where every drum is, and the lever. Pure, so a test can listen. */
export function drumHits(news: DrumNews, x: (drum: number) => number, drums: number): Hit[] {
  const hits = news.locked.map(
    ({ drum, left }): Hit => ({
      ...{ what: "lock", x: x(drum), loud: left === 0 ? 1 : 0.8 },
      pitch: STEPS[Math.max(0, drums - 1 - left) % STEPS.length] as number,
    }),
  );
  // One tick for all of them in a picture: more would leave no room for the locks.
  if (news.ticks > 0) hits.push({ what: "pawl", x: 0, loud: 0.05 + 0.03 * news.ticks });
  return hits;
}
export function leverHits(
  { pulled, teeth, bottom, home }: LeverNews,
  at: number,
  x: number,
): Hit[] {
  const hits: Hit[] = [];
  if (teeth > 0) {
    hits.push({ what: "tooth", x, loud: 0.22 + at * 0.4, pitch: 0.9 + at * 0.35 });
  }
  if (pulled) hits.push({ what: "trip", x, loud: 1 });
  if (bottom) hits.push({ what: "stop", x, loud: 0.5, pitch: 0.7 });
  if (home) hits.push({ what: "stop", x, loud: 0.35 });
  return hits;
}
export const coinHits = (hits: readonly CoinHit[]): Hit[] =>
  hits.map(({ nth, x, soft }) => ({
    ...{ what: nth === 0 && !soft ? "tray" : "coin", x },
    loud: [0.34, 0.16, 0.08][nth] ?? 0.05,
  }));
/** How the motor of the drums hums at so many signs a second. */
export const humOf = (speed: number): [hz: number, loud: number] => [
  46 + speed * 1.7,
  speed > 1 ? 0.05 + Math.min(0.09, speed * 0.003) : 0,
];

/** Steps in which nothing sounds wrong next to anything else, from a C. */
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
export const toneOf = (step: number) =>
  523.25 * 2 ** ((SCALE[Math.max(0, Math.min(SCALE.length - 1, step))] as number) / 12);
const TUNES = [
  [0, 2, 3, 5],
  [2, 3, 5, 7],
  [0, 3, 2, 5],
  [3, 2, 4, 5],
  [1, 3, 4, 6],
] as const;
/** How big a win is: it decides how long the tune is. */
export type Size = 0 | 1 | 2 | 3;

/** Tunes for a win, and never the same one twice in a row. `luck` gives numbers from 0 to 1. */
export function createTunes(luck: () => number): (size: Size) => Note[] {
  let last = 0;
  const run = (steps: readonly number[], after: number, each: number, loud: number): Note[] =>
    steps.map((s, i) => ({ hz: toneOf(s), after: after + i * each, seconds: 0.22, loud }));
  return (size) => {
    last = (last + 1 + Math.floor(luck() * (TUNES.length - 1))) % TUNES.length;
    const line = TUNES[last] as readonly number[];
    if (size === 0) return run(line.slice(0, 2), 0, 0.09, 0.2);
    const once = run(line, 0, 0.1, 0.24);
    if (size === 1) return once;
    const higher = line.map((s) => s + 2);
    const end = [5, 7, 8].map(
      (s): Note => ({ hz: toneOf(s), after: 0.9, seconds: 0.5, loud: 0.17 }),
    );
    const big = [...once, ...run(higher, 0.45, 0.09, 0.26), ...end];
    if (size === 2) return big;
    // And a bell that goes on and on.
    const bell = Array.from(
      { length: 22 },
      (_, i): Note => ({ hz: 2093, after: 1.1 + i * 0.09, seconds: 0.12, loud: 0.1 }),
    );
    return [...big, ...bell];
  };
}

/** Seconds that a jackpot sounds. */
export const JACKPOT_SECONDS = 6.4;
/** Only for a jackpot, and always the same, so you know it: it climbs four times, two bells ring, and a last chord. */
export function jackpotTune(): Note[] {
  const climb = [
    [0, 2, 3, 5],
    [2, 3, 5, 7],
    [3, 5, 7, 8],
    [5, 7, 8, 10],
  ].flatMap((steps, bar) =>
    steps.map(
      (s, i): Note => ({
        ...{ hz: toneOf(s), after: bar * 0.44 + i * 0.105 },
        ...{ seconds: 0.26, loud: 0.24 + bar * 0.02 },
      }),
    ),
  );
  const chord = (after: number, steps: readonly number[], seconds: number): Note[] =>
    steps.map((s) => ({ hz: toneOf(s), after, seconds, loud: 0.19 }));
  const bells = Array.from(
    { length: 36 },
    (_, i): Note => ({
      ...{ hz: i % 2 ? 1568 : 2093, after: 2 + i * 0.1 },
      ...{ seconds: 0.14, loud: 0.12 },
    }),
  );
  return [...climb, ...chord(1.8, [5, 7, 8], 0.6), ...bells, ...chord(5.7, [0, 3, 5, 8, 10], 0.9)];
}

/** `volume` and the rest as for `createDesk`. */
export const createSlotSound = (
  options: { volume?: number; makeContext?: () => AudioContext } = {},
): Desk<SlotVoice> => createDesk<SlotVoice>({ volume: 0.75, wide: 26, ...options, voices: VOICES });
