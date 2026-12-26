/**
 * What gets better for good in a safehouse, in three steps each (rows 71, 124 and 135). Some of it is about yourself. The
 * rest is about what the whole team earns, so there has to be a team: only a game with a quota has one. No screen.
 */
import type { Goods } from "../shops/kinds";
import { HELP_TIME } from "./health";

/** About yourself, and about what everybody on the team earns. */
export const OWN = ["body", "vest", "aid", "bag"] as const;
export const SHARED = ["cars", "jobs", "damage"] as const;
export type OwnUp = (typeof OWN)[number];
export type SharedUp = (typeof SHARED)[number];
export type UpId = OwnUp | SharedUp;
/** In this order they are on the line, so a new one comes last. */
export const UPS: readonly UpId[] = ["body", "vest", "aid", ...SHARED, "bag"];

/** So often each of them gets better. */
export const STEPS = 3;
/** Which step everything is at: from 0 to 3. */
export type Steps<T extends UpId> = Readonly<Record<T, number>>;
export type OwnSteps = Steps<OwnUp>;
export type SharedSteps = Steps<SharedUp>;
export const noOwn = (): Record<OwnUp, number> => ({ body: 0, vest: 0, aid: 0, bag: 0 });
export const noShared = (): Record<SharedUp, number> => ({ cars: 0, jobs: 0, damage: 0 });

interface Upgrade {
  name: string;
  prices: readonly [number, number, number];
  /** What a step does, in a few words. */
  says: (step: number) => string;
}
const FOR_ONE = [1000, 5000, 20_000] as const;
const FOR_ALL = [1500, 4000, 10_000] as const;
/** So many times as much somebody can take, and so many times as much a vest does. By step. */
const HOLDS = [1, 1.25, 1.5, 2] as const;
/** Seconds beside a friend before they are up again. */
const AIDS = [HELP_TIME, 2, 1.3, 0.7] as const;
/** From so many dollars on the bag is so full that everybody sees what is in it (rows 84 and 131). */
const BAGS = [2000, 5000, 15_000, 40_000] as const;
/** More of every price, for every step. */
const MORE = 0.1;

const at = (list: readonly number[], step: number) => list[Math.min(STEPS, Math.max(0, step))] ?? 1;
const percent = (part: number) => `${Math.round(part * 100)}%`;
/** How much somebody can take, compared with everybody else. */
export const holdsOf = (step: number): number => at(HOLDS, step);
/** Seconds they need to help a friend up. */
export const aidOf = (step: number): number => at(AIDS, step);
/** From how many dollars on it shows that somebody has them. */
export const showsFrom = (step: number): number => at(BAGS, step);
/** What the team gets for something that is worth so much. */
export const raised = (much: number, step: number): number => Math.round(much * (1 + MORE * step));

export const UPGRADES: Readonly<Record<UpId, Upgrade>> = {
  body: {
    name: "Tough skin",
    prices: FOR_ONE,
    says: (n) => `You can take ${percent(holdsOf(n) - 1)} more`,
  },
  vest: {
    name: "Better vests",
    prices: FOR_ONE,
    says: (n) => `A vest holds ${percent(holdsOf(n) - 1)} longer`,
  },
  aid: {
    name: "First aid",
    prices: FOR_ONE,
    says: (n) => `Helps a friend up in ${aidOf(n)} seconds`,
  },
  bag: {
    name: "Bigger bag",
    prices: FOR_ONE,
    says: (n) => `Hides cash under $${showsFrom(n).toLocaleString("en")}`,
  },
  cars: {
    name: "Car dealer",
    prices: FOR_ALL,
    says: (n) => `Team: +${percent(MORE * n)} for cars you sell`,
  },
  jobs: {
    name: "Good contacts",
    prices: FOR_ALL,
    says: (n) => `Team: +${percent(MORE * n)} for group jobs`,
  },
  damage: {
    name: "Demolition firm",
    prices: FOR_ALL,
    says: (n) => `Team: +${percent(MORE * n)} for what you break`,
  },
};
export const isShared = (id: UpId): id is SharedUp => (SHARED as readonly string[]).includes(id);
/** What the next step costs. Null: there is none. */
export const priceOf = (id: UpId, step: number): number | null => UPGRADES[id].prices[step] ?? null;

/** What is for sale: the next step of everything. `shared` is null for who has no team. */
export function upgradesFor(own: OwnSteps, shared: SharedSteps | null): Goods[] {
  const steps: Partial<Record<UpId, number>> = { ...own, ...shared };
  // Those for yourself first. Without days there is no bank to bring it to, so then nobody minds what is in your bag.
  const all: readonly UpId[] = [...OWN.filter((id) => id !== "bag" || shared), ...SHARED];
  return all.flatMap((id): Goods[] => {
    const step = steps[id];
    if (step === undefined) return [];
    const price = priceOf(id, step);
    const { name, says } = UPGRADES[id];
    const next = Math.min(STEPS, step + 1);
    const up = { id, step: next, says: says(next) };
    const full = price === null && { theirs: true };
    return [{ name, price: price ?? 0, does: "upgrade", up, ...full }];
  });
}

/** Two bits each, for the line. */
export const packOwn = (own: OwnSteps): number =>
  OWN.reduce((all, id, k) => all | ((own[id] & 3) << (2 * k)), 0);
export const unpackOwn = (bits: number): OwnSteps => {
  const own = noOwn();
  for (const [k, id] of OWN.entries()) own[id] = (bits >> (2 * k)) & 3;
  return own;
};

/** From a save, that can come from a file. Older ones know nothing of this: then nothing was bought. */
export function readSteps<T extends UpId>(
  raw: unknown,
  none: Record<T, number>,
): Record<T, number> {
  if (raw === undefined) return none;
  if (typeof raw !== "object" || raw === null) throw new Error("no steps");
  const own = { ...none };
  for (const id of Object.keys(none) as T[]) {
    const step = (raw as Record<string, unknown>)[id] ?? 0;
    if (!Number.isInteger(step) || (step as number) < 0 || (step as number) > STEPS) {
      throw new Error("no such step");
    }
    own[id] = step as number;
  }
  return own;
}
