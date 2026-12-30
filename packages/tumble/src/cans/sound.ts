/**
 * What tin sounds like. A thin wall rings in tones that do not fit together, so it says "clank" and not a note. The
 * tones and how quickly they fade were measured in recordings of real cans; how loud each of them is, is a guess. No
 * sound files. Pure.
 */
import type { Heard, Tones } from "@games/stage";
import type { Hit, Item } from "./stall";

/** Hertz and how loud, one after the other. Higher tones are gone sooner. */
const bank = (seconds: number, all: readonly number[]): Tones["tones"] =>
  Array.from({ length: all.length / 2 }, (_, i) => [
    ...([all[i * 2] as number, all[i * 2 + 1] as number] as const),
    seconds * (1 - i * 0.085),
  ]);

/** Two of each, or ten cans sound like one can ten times. */
export const CAN_VOICES = {
  fair: {
    tones: bank(
      0.085,
      [480, 0.5, 610, 1, 745, 0.9, 1650, 0.75, 2230, 0.5, 2450, 0.35, 3200, 0.3, 4650, 0.16],
    ),
    tick: [0.5, 0.0022, 0.2],
  },
  fair2: {
    tones: bank(
      0.078,
      [455, 0.35, 640, 0.7, 790, 1, 1540, 0.9, 2080, 0.7, 2620, 0.3, 3410, 0.36, 4900, 0.14],
    ),
    tick: [0.45, 0.002, 0.25],
  },
  drink: {
    tones: bank(
      0.045,
      [430, 0.32, 840, 1, 1330, 0.8, 1650, 0.7, 2050, 0.55, 2700, 0.45, 3420, 0.35, 5200, 0.18],
    ),
    tick: [0.6, 0.0018, 0.1],
  },
  drink2: {
    tones: bank(
      0.041,
      [410, 0.25, 905, 0.8, 1240, 1, 1790, 0.6, 2210, 0.7, 2890, 0.36, 3700, 0.3, 5500, 0.15],
    ),
    tick: [0.55, 0.0016, 0.12],
  },
  /** Something in it: short and low. */
  full: { tones: bank(0.026, [165, 1, 390, 0.6, 930, 0.3]), tick: [0.4, 0.004, 0.6] },
  wood: { tones: bank(0.024, [190, 1, 330, 0.6, 610, 0.3]), tick: [0.5, 0.004, 0.55] },
  ball: { tones: bank(0.03, [96, 1, 150, 0.6]), tick: [0.5, 0.007, 0.8] },
  /** An iron ball is no soft one. */
  iron: { tones: bank(0.05, [120, 1, 820, 0.4, 2140, 0.22]), tick: [0.5, 0.003, 0.3] },
  cork: { tones: bank(0.018, [240, 1, 520, 0.5]), tick: [0.9, 0.009, 0.45] },
  shot: { tones: bank(0.055, [70, 1, 130, 0.7]), tick: [1.2, 0.035, 0.5] },
  /** The ball leaves your hand. */
  air: { tones: [], tick: [1, 0.05, 0.9] },
} as const satisfies Record<string, Tones>;
export type CanVoice = keyof typeof CAN_VOICES;

/** Softer than this (cm/s) nobody hears. */
const SOFT = 14;
/** So fast is as loud as it gets. */
const HARD = 1000;

/** What there is to hear of these hits, the loudest first. Every can has a tuning of its own. `slow`: how fast time goes. */
export function heardOfCans(
  hits: readonly Hit[],
  items: readonly Item[],
  slow = 1,
): Heard<CanVoice>[] {
  const all: Heard<CanVoice>[] = [];
  for (const { speed, at, items: both } of hits) {
    if (speed < SOFT) continue;
    // What fell out of sight is further away.
    const loud = Math.min(1, speed / HARD) ** 0.7 * (at[1] < -60 ? 0.35 : 1);
    const who = both.map((i) => [i, items[i] as Item] as const);
    const cans = who.filter(([, i]) => i.can);
    for (const [i, { what }] of cans) {
      const voice = what === "full" ? "full" : (`${what}${i % 2 === 0 ? "" : "2"}` as CanVoice);
      const pitch = (0.94 + ((i * 37) % 13) / 100) * (slow < 1 ? 0.75 : 1);
      all.push({ what: voice, loud: loud * (cans.length > 1 ? 0.62 : 0.85), x: at[0], pitch });
    }
    const ball = who.find(([, i]) => i.ball)?.[1];
    if (ball) {
      const pitch = ball.what === "golf" ? 1.7 : ball.what === "beach" ? 0.8 : 1;
      const voice = ball.what === "iron" ? "iron" : "ball";
      all.push({ what: voice, loud: loud * 0.7, x: at[0], pitch });
    } else if (both.length === 1 || who.some(([, i]) => !i.can)) {
      all.push({ what: "wood", loud: loud * 0.5, x: at[0] });
    }
  }
  return all.sort((a, b) => b.loud - a.loud);
}
