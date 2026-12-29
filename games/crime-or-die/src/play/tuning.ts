/**
 * What makes a car of the team better for good (rows 71, 104, 135 and 148): nitro and tyres, in three steps each. They belong to
 * the car, so they are still there after a repair. Only the rules: no screen and no town.
 */

export const PARTS = ["nitro", "tyres"] as const;
export type Part = (typeof PARTS)[number];
/** Which step each of them is at, from 0 to 3. */
export type Tune = Readonly<Record<Part, number>>;
export const PLAIN: Tune = { nitro: 0, tyres: 0 };
export const STEPS = 3;

/** What the next step costs. For a car of $25,000 as much as for a bike. */
const PRICES: Readonly<Record<Part, readonly number[]>> = {
  nitro: [1500, 4000, 10_000],
  tyres: [1000, 3000, 8000],
};
/** Null: there is no next step. */
export const priceOfPart = (part: Part, step: number): number | null => PRICES[part][step] ?? null;

const at = (list: readonly number[], step: number): number =>
  list[Math.max(0, Math.min(STEPS, step))] as number;
/** So many times the grip, by step. */
const GRIP = [1, 1.08, 1.16, 1.25] as const;
export const gripOf = ({ tyres }: Tune): number => at(GRIP, tyres);
/** From this step on spikes do nothing to them. */
const TOUGH = 3;
export const holdsSpikes = ({ tyres }: Tune): boolean => tyres >= TOUGH;
/** Seconds that one burst lasts, by step. */
const BURSTS = [0, 1.2, 1.8, 2.6] as const;
export const burstOf = ({ nitro }: Tune): number => at(BURSTS, nitro);
/** Seconds after a burst until the tank is full again. */
export const FILLS = 18;
/** How much harder a car pulls in a burst, and how much faster it can go. */
export const BOOST = { pull: 2.1, top: 1.28 } as const;
/** The same with the cheat that gives everything nitro, also a container ship (feedback 315). */
export const WILD = { pull: 5, top: 2.3 } as const;

/** What a step does, in a few words. */
export const saysOfPart = (part: Part, step: number): string => {
  if (part === "nitro") return `A burst of ${at(BURSTS, step)} seconds`;
  const more = `+${Math.round((at(GRIP, step) - 1) * 100)}% grip`;
  return step >= TOUGH ? `${more}, spikes do nothing` : more;
};

/** The tank of one car. A burst always runs until it is empty: then it fills up by itself. */
export class Tank {
  /** Seconds of the burst that are left. */
  left = 0;
  /** Seconds until there can be another one. */
  wait = 0;

  /** Lets go. False: there is none, or it is not full yet. */
  burst(tune: Tune): boolean {
    const long = burstOf(tune);
    if (long === 0 || this.left > 0 || this.wait > 0) return false;
    [this.left, this.wait] = [long, FILLS];
    return true;
  }
  /** Whoever brakes in the middle of it wants to stop. */
  stop() {
    this.left = 0;
  }
  step(dt: number) {
    if (this.left > 0) this.left = Math.max(0, this.left - dt);
    else if (this.wait > 0) this.wait = Math.max(0, this.wait - dt);
  }
  /** How full it is, from 0 to 1. While it burns that is what is left of the burst. */
  full(tune: Tune): number {
    const long = burstOf(tune);
    if (long === 0) return 0;
    return this.left > 0 ? this.left / long : 1 - this.wait / FILLS;
  }
}

/** From a save. Older ones know nothing of it: then the car has neither. */
export function readTune(raw: unknown): Tune {
  if (raw === undefined) return PLAIN;
  if (typeof raw !== "object" || raw === null) throw new Error("no parts");
  const own = { ...PLAIN } as Record<Part, number>;
  for (const part of PARTS) {
    const step = (raw as Record<string, unknown>)[part] ?? 0;
    if (!Number.isInteger(step) || (step as number) < 0 || (step as number) > STEPS) {
      throw new Error("no such step");
    }
    own[part] = step as number;
  }
  return own;
}
