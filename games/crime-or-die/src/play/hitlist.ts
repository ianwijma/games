/**
 * The hit list (rows 20, 50, 62, 110, 126, 129, 133, 135 and 143): three jobs a day for everybody, and each is only for the one
 * who has it. Only the rules: where they are is in `room/aims.ts`. No screen, no dice and no clock of its own. See
 * docs/crime-or-die/day.md.
 */
import { type Rgb, VEHICLES } from "../drive/vehicles";
import { labelOf } from "./wanted";

/**
 * - wreck: destroy this car. parcel: bring something somewhere in time. boat: the same over water, and without a clock.
 * - store: empty the till of this shop. escape: have the police after you with four lights, and lose them.
 * - supply: bring a coffee shop, the other kind, what it sells. Without a clock, but nobody of the police may want you (L1).
 */
export const KINDS = ["wreck", "parcel", "boat", "store", "escape", "supply"] as const;
export type HitKind = (typeof KINDS)[number];

export interface Hit {
  kind: HitKind;
  /** Which of its texts. */
  text: number;
  /** What it pays, the same however it goes. */
  pays: number;
  /** Where the car, what they have to pick up, or the door of the shop is. For an escape there is no such spot. */
  x: number;
  y: number;
  /** Where it has to go. */
  to?: readonly [x: number, y: number];
  /** The model of the car, or what the shop is called. */
  name?: string;
  /** What the city knows that car or shop by. */
  key?: string;
  colour?: Rgb;
  /** How long they have for it. */
  seconds?: number;
  /** open: to do. on: they have it with them, or four lights on. */
  state: "open" | "on" | "done";
  /** On the clock of the city: until when, or since when it is done. */
  until: number;
}
export interface HitList {
  /** The day this is the list of. */
  nr: number;
  hits: readonly Hit[];
}
/** How many everybody has. */
export const A_DAY = 3;

/** What a parked car is called in the town that only one player is after, in `Loose.from`. And which number that is, or -1. */
export const aimOf = (n: number): string => `hit:${n}`;
export const aimed = (from: string): number => {
  const n = /^hit:\d+$/.test(from) ? Number(from.slice(4)) : -1;
  return n < MOST_AIMS ? n : -1;
};
/** So many of those can stand in a city: everybody could have one, also who left today. */
export const MOST_AIMS = 24;

/** What they pay, from and to (row 126). A till pays on top of it. */
export const PAYS: Readonly<Record<HitKind, readonly [number, number]>> = {
  wreck: [500, 650],
  parcel: [500, 750],
  boat: [650, 900],
  store: [500, 600],
  escape: [1000, 1000],
  supply: [700, 950],
};
/** Metres from where something is to where it has to go, at least and at most. */
export const ROUTES = { parcel: [500, 1500], boat: [500, 2800], supply: [700, 2200] } as const;
/** What it pays by how far that is. For the others `part` is a throw of the dice, from 0 to 1. */
export const paysOf = (kind: HitKind, part: number): number => {
  const [from, to] = PAYS[kind];
  return Math.round((from + Math.max(0, Math.min(1, part)) * (to - from)) / 10) * 10;
};
/** How long somebody has for a way of so many metres along the streets: as long as they find a car first. */
export const timeFor = (metres: number): number => Math.round((30 + metres / 11) / 5) * 5;

/** Metres from what they pick up, and from where it goes: with a boat that is out on the water. */
export const [PICKS, DROPS, DOCKS] = [3.5, 7, 16] as const;
/** They have to stop for it, or you would take something because you only drive past. In metres per second. */
const STOPS = 3;
/** Police lights for an escape. */
export const LIGHTS = 4;

/** What the town knows about somebody and one of their jobs at this moment. */
export interface Facts {
  x: number;
  y: number;
  /** How fast they go. */
  v: number;
  /** They are on a deck, a highway or somewhere else that is not where the ground is. */
  high: boolean;
  /** They sit in a boat. */
  boat: boolean;
  heat: number;
  /** They lie on the ground, or the police have them. */
  out: boolean;
  /** How the car or the shop is: nobody touched it, this one did it, or something else did. */
  fate: "there" | "mine" | "gone";
}
/**
 * on: it began. late: the time is over. lost: they went down or were caught. gone: somebody or something else was first. heat:
 * the police want them, so they threw it away.
 */
export type What = "on" | "done" | "late" | "lost" | "gone" | "heat";

/** One look at a job. `gone` asks for another one instead of it (row 135). */
export function lookAt(hit: Hit, now: number, f: Facts): [Hit, What | null] {
  const { state, kind, to } = hit;
  if (state === "done") return [hit, null];
  const done = (): [Hit, What] => [{ ...hit, state: "done", until: now }, "done"];
  const again = (why: "late" | "lost" | "heat"): [Hit, What] => [
    { ...hit, state: "open", until: 0 },
    why,
  ];
  if (kind === "wreck" || kind === "store") {
    if (f.fate === "mine") return done();
    return [hit, f.fate === "gone" ? "gone" : null];
  }
  if (kind === "escape") {
    if (state === "open") {
      return f.heat >= LIGHTS && !f.out ? [{ ...hit, state: "on" }, "on"] : [hit, null];
    }
    if (f.out) return again("lost");
    return f.heat === 0 ? done() : [hit, null];
  }
  const far = (x: number, y: number) => (f.high ? Infinity : Math.hypot(f.x - x, f.y - y));
  const hot = kind === "supply" && f.heat > 0;
  if (state === "open") {
    // Nobody hands that to somebody with the police behind them.
    if (f.out || hot || f.v > STOPS || far(hit.x, hit.y) > PICKS) return [hit, null];
    return [{ ...hit, state: "on", until: now + (hit.seconds ?? 0) }, "on"];
  }
  if (f.out) return again("lost");
  if (hot) return again("heat");
  if (to) {
    const [x, y] = to;
    // By boat they do not get out of it: that is close enough to throw it on the pier.
    const there = kind === "boat" ? f.boat && far(x, y) < DOCKS : far(x, y) < DROPS;
    if (there) return done();
  }
  return hit.seconds !== undefined && now > hit.until ? again("late") : [hit, null];
}

/** Three different ones of what somebody can do now, in any order. A parcel always goes. `dice`: from 0 to 1. */
export function picksOf(can: (kind: HitKind) => boolean, dice: () => number): HitKind[] {
  const left = KINDS.filter(can);
  const out: HitKind[] = [];
  while (out.length < A_DAY) {
    const [one = "parcel" as const] = left.splice(Math.floor(dice() * left.length), 1);
    out.push(one);
  }
  return out;
}
/** Everything on it is done. */
export const isDone = ({ hits }: HitList): boolean => hits.every((h) => h.state === "done");

// --- What it says ---

/** Who the car belongs to, and why. */
const OWNERS = [
  ["Parker Badly", "Takes two spaces. Every time."],
  ["Bill Overdew", "Owes money to the whole street. This is a reminder."],
  ["Otto Tune", "One song, all night, with the windows down."],
  ["Stan Still", "Has blocked a driveway since Tuesday."],
  ["Hugo First", "Never lets anybody merge."],
  ["Barry Cade", "Said this car could not get any worse."],
] as const;
/** What is in the parcel, and what they say about it. `the`: how it is called on the way. */
const THINGS = [
  ["A wedding cake", "the cake", "Keep it level. Or do not. It is an ugly cake."],
  ["A box that ticks", "the box", "It is a clock. We are nearly sure."],
  ["Hot soup", "the soup", "Nobody pays for cold soup."],
  ["Two rings", "the rings", "They said yes an hour ago. Somebody forgot something."],
  ["A crab", "the crab", "It is not happy about this either."],
  ["An envelope", "the envelope", "Do not open it. You will be disappointed."],
] as const;
const CARGO = [
  ["A goldfish", "the goldfish", "It always wanted to see the sea."],
  ["Dry towels", "the towels", "Dry ones. That is the whole job."],
  ["A crate of umbrellas", "the umbrellas", "For people who fell in."],
  ["Somebody's anchor", "the anchor", "They drifted off without it."],
] as const;
/** What a coffee shop of the other kind sells, and that is not coffee. */
const LEAVES = [
  ["Forty kilos of “coffee”", "the coffee", "It is not coffee. Do not make it weird."],
  ["A van of house plants", "the plants", "They like light. Not blue light."],
  ["Two trays of brownies", "the brownies", "Do not eat one. Certainly do not eat two."],
  ["A bag of dried herbs", "the herbs", "For soup. A lot of soup."],
] as const;
/** Everything that goes from one place to another, by the kind of job. */
const BRINGS: Partial<Record<HitKind, readonly (readonly [string, string, string])[]>> = {
  ...{ parcel: THINGS, boat: CARGO, supply: LEAVES },
};
const SHOPS = [
  "They sold me two left shoes, and no refund.",
  "The sign says “back in five minutes”. Since March.",
  "They called my money “funny”. Let us see theirs.",
  "Free samples, it said. It was not.",
] as const;
const ESCAPES = [
  "Make them bring the helicopter. Then be somewhere else.",
  "I bet a friend that you can. Do not let me down.",
] as const;
/** How many texts there are of each. */
export const TEXTS: Readonly<Record<HitKind, number>> = {
  wreck: OWNERS.length,
  parcel: THINGS.length,
  boat: CARGO.length,
  store: SHOPS.length,
  escape: ESCAPES.length,
  supply: LEAVES.length,
};
const pick = <T>(list: readonly T[], n: number): T => list[n % list.length] as T;

/** What a job is called, and what somebody has to say about it. */
export function saysOf({ kind, text, name = "" }: Hit): { title: string; about: string } {
  if (kind === "wreck") {
    const [who, about] = pick(OWNERS, text);
    return { title: `Wreck ${who}'s ${labelOf(name)}`, about };
  }
  if (kind === "store") return { title: `Hold up ${name}`, about: pick(SHOPS, text) };
  if (kind === "escape") return { title: "Lose four police lights", about: pick(ESCAPES, text) };
  const [what, , about] = pick(BRINGS[kind] ?? THINGS, text);
  if (kind === "supply") return { title: `${what} for ${name}`, about };
  return { title: kind === "boat" ? `${what}, by boat` : `${what}, in time`, about };
}
/** What they have with them, in the middle of a sentence. */
export const cargoOf = ({ kind, text }: Hit): string => pick(BRINGS[kind] ?? THINGS, text)[1];
/** Where somebody has to be for it now. Null: anywhere, or it is done. */
export function goalOf(hit: Hit): { x: number; y: number; name: string; sea?: boolean } | null {
  const { kind, state, to, x, y, name = "" } = hit;
  if (state === "done" || kind === "escape") return null;
  if (state === "on" && to) {
    const own = { x: to[0], y: to[1], name: kind === "supply" ? name : "Drop it here" };
    return kind === "boat" ? { ...own, sea: true } : own;
  }
  if (kind === "wreck") return { x, y, name: `The ${labelOf(name)}` };
  if (kind === "store") return { x, y, name };
  return { x, y, name: `Pick up ${cargoOf(hit)}` };
}
/** What everybody reads who has it when something became of one. Null: the line at the top of the screen says enough. */
export function newsOf(hit: Hit, what: What): { title: string; about: string } | null {
  const { kind, pays, name = "" } = hit;
  const it = BRINGS[kind] ? cargoOf(hit) : "";
  const again = "It is back where it was. You can try again";
  if (what === "heat") {
    return { title: `You threw ${it} away`, about: "Lose the police, and pick up more of it" };
  }
  if (what === "done") {
    return { title: `Job done: $${pays.toLocaleString("en")}`, about: saysOf(hit).title };
  }
  if (what === "late") return { title: `Too late for ${it}`, about: again };
  if (what === "lost") {
    return kind === "escape"
      ? { title: "They were faster", about: "Four lights again, and then away" }
      : { title: `You lost ${it}`, about: again };
  }
  if (what === "gone") {
    const about = "There is another job on your list";
    return kind === "store"
      ? { title: `${name} is closed`, about }
      : { title: "Somebody else got that car", about };
  }
  return null;
}

// --- A save ---

/** From a save. What somebody was in the middle of begins again, as with the jobs of the group (row 405). */
export function readHits(raw: unknown): HitList {
  const { nr, hits } = (raw ?? {}) as Record<string, unknown>;
  if (!Number.isInteger(nr) || (nr as number) < 0 || !Array.isArray(hits) || hits.length > 12) {
    throw new Error("no list");
  }
  const fine = (n: unknown): n is number => typeof n === "number" && Math.abs(n) < 1e9;
  const word = (s: unknown): string => {
    if (typeof s !== "string" || s.length > 90) throw new Error("no text");
    return s;
  };
  const list = hits.map((one): Hit => {
    const o = (one ?? {}) as Record<string, unknown>;
    const { x, y, pays, until, text } = o;
    const kind = KINDS.find((k) => k === o.kind);
    if (!kind || !fine(x) || !fine(y) || !fine(pays) || pays < 0 || !fine(until) || !fine(text)) {
      throw new Error("no job");
    }
    if (!Number.isInteger(text) || text < 0) throw new Error("no such text");
    const hit: Hit = { kind, text, pays, x, y, state: "open", until: 0 };
    if (o.state === "done") Object.assign(hit, { state: "done", until });
    if (Array.isArray(o.to)) {
      const [a, b] = o.to as unknown[];
      if (!fine(a) || !fine(b)) throw new Error("no such spot");
      hit.to = [a, b];
    }
    if (o.name !== undefined) hit.name = word(o.name);
    if (o.key !== undefined) hit.key = word(o.key);
    if (fine(o.seconds)) hit.seconds = o.seconds;
    if (Array.isArray(o.colour)) {
      const [r, g, b] = o.colour as unknown[];
      if (!fine(r) || !fine(g) || !fine(b)) throw new Error("no colour");
      hit.colour = [r, g, b];
    }
    return hit;
  });
  // A model that this version does not have any more: then all of them are other ones.
  const known = list.every((h) => h.kind !== "wreck" || VEHICLES.some((v) => v.name === h.name));
  return known ? { nr: nr as number, hits: list } : { nr: 0, hits: [] };
}
