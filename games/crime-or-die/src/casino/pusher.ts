/**
 * The coin pusher: gold coins and things in an arcade, chips and playing cards in a casino. Every coin is really there, with
 * the physics of `@games/chip-pusher`, and that runs on the page of who plays: see `designer/pusher/`. This is what the owner's
 * device knows of it. It takes the money, counts the lamps, says what comes out of the sides, and pays for what the page says
 * that fell, as far as that can be true. Pure.
 */
import { hash, type Rng, unit } from "../map/index";
import type { House } from "./house";
import { type BagName, drawPrize, prizesIn } from "./prizes";
import type { Game, Own, Paid, View } from "./table";

/** Dollars of one coin in an arcade. */
export const WORTH = 5;
/** Seconds from one coin to the next. Faster, and the table fills up: then it gives back only half. */
export const WAITS = 0.3;

/**
 * What the chips of a casino are worth, in fifths of what one costs. Which one you drop is luck, but over many of them they are
 * worth what they cost: that follows from how often each of them comes.
 */
export const VALUES = [1, 2, 5, 20, 100] as const;
const OFTEN = [40, 25, 25, 8, 1.2] as const;
const ALL = OFTEN.reduce((a, b) => a + b, 0);

/** Lamps in the half moon, and how many that count one lamp needs. */
export const [METER, EACH] = [25, 20] as const;
/** At so many lamps something comes already. Those are blue. */
export const BLUE: readonly number[] = [5, 10, 15, 20];
/** A coin through the lit window counts for so many. */
export const LIT = 3;
/** Chips that come for a blue lamp in a casino. */
const CHIPS = 3;
/** What lies there when somebody sits down for the first time, and the most that ever lies there. */
const [START, MOST] = [2, 12] as const;
export const CARDS = 52;

/** What the jackpot begins with, in chips, and what part of every chip goes into it. */
const [POT, SHARE] = [10, 0.04] as const;

/**
 * What a page asks for: to drop one, that one went through the lit window, that so many of a kind fell over the front, and that
 * something on this place did, or was lost at the side.
 */
export const [DROP, WINDOW, OUT, WON, LOST] = [0, 1, 10, 210, 230] as const;
/** At most so many in one message. */
export const AT_ONCE = 40;
export const outOf = (value: number, count: number): number => OUT + value * AT_ONCE + count - 1;

/** Coins that lie there at the start, at most: the page takes as many as it needs, now 714. */
export const TABLE = 760;
/** So many more can come out than went in: it does not lie equally full all the time. See `pusher.test.ts`. */
const SPARE = 110;

export type Machine = "coins" | "chips";
/** Its place, what it is (in `PRIZES`, or a playing card), a number of its own, and 1 when all lamps were on for it. */
export type Thing = [place: number, what: number, nr: number, big: 0 | 1];

/** A chip: which of the five. `way`: 0 on the table at the start, 1 dropped, 2 out of the side. The same on every device. */
export function chipAt(machine: Machine, seed: number, way: 0 | 1 | 2, n: number): number {
  if (machine === "coins") return 0;
  let left = unit(hash(seed, way, n, 53)) * ALL;
  for (const [value, often] of OFTEN.entries()) {
    left -= often;
    if (left < 0) return value;
  }
  return 0;
}
/** Dollars of one of them. */
export const worthOf = (machine: Machine, price: number, value: number): number =>
  machine === "coins" ? price : ((VALUES[value] ?? 0) * price) / 5;

export interface PusherView extends View {
  game: "pusher";
  machine: Machine;
  /** Of every one that goes in. */
  price: number;
  /** Which table this is. The page keeps it under this number, and all that lies on it follows from it. */
  seed: number;
  /** How many went in. */
  round: number;
  /** What counted for the lamps, and how often all of them were on. */
  lit: number;
  full: number;
  /** What can come then, as places in `PRIZES`. Nothing in a casino: there it is a card. */
  big: readonly number[];
  /** Chips that came out of the side. */
  gave: number;
  lies: Thing[];
  /** The jackpot of a casino. */
  pot: number;
  /** Dollars that went over the front since they sat down. */
  won: number;
  /** How many things fell over the front, what the last one was, and what a card paid. */
  things: number;
  got: number | null;
  paid: number;
}

/** The table of one player at one window. Two friends never push the same coins. */
interface Table {
  seed: number;
  round: number;
  lit: number;
  blue: number;
  full: number;
  gave: number;
  lies: Thing[];
  /** The number of the last thing. */
  nr: number;
  won: number;
  things: number;
  got: number | null;
  paid: number;
  /** What came out, and of every kind how many can still lie there. */
  out: number;
  left: number[];
  windows: number;
  /** How many they may drop right now: messages do not come evenly. */
  may: number;
}

export interface Rules {
  machine: Machine;
  price: number;
  /** What comes when all lamps are on, in an arcade. */
  big: BagName;
  /** Whose money it is. An arcade does not count it. */
  house: House | null;
}

export class Pusher implements Game {
  private readonly tables = new Map<string, Table>();
  private readonly seats = new Map<number, Table>();
  private readonly due: Paid[] = [];
  private pot: number;
  constructor(
    private readonly rules: Rules,
    private readonly rng: Rng,
  ) {
    this.pot = this.least;
  }
  private get least(): number {
    return this.rules.machine === "chips" ? POT * this.rules.price : 0;
  }

  /** It stays as they left it: who stands up and sits down again has the same table. */
  private tableOf(seat: number, who: string): Table {
    const key = `${seat} ${who}`;
    const old = this.tables.get(key);
    if (old) return old;
    const { machine } = this.rules;
    const seed = 1 + this.rng.int(0x7ffffffe);
    const left = VALUES.map(() => 0);
    for (let n = 0; n < TABLE; n++) more(left, chipAt(machine, seed, 0, n));
    const own: Table = {
      ...{ seed, round: 0, lit: 0, blue: 0, full: 0, gave: 0, lies: [], nr: 0 },
      ...{ won: 0, things: 0, got: null, paid: 0, out: 0, left, windows: 0, may: 1 },
    };
    for (let k = 0; k < START; k++) this.comes(own, false);
    this.tables.set(key, own);
    return own;
  }
  private at(seat: number): Table {
    const own = this.seats.get(seat) ?? this.tableOf(seat, "");
    this.seats.set(seat, own);
    return own;
  }
  sit(seat: number, who = "") {
    const own = this.tableOf(seat, who);
    this.seats.set(seat, own);
    Object.assign(own, { won: 0, got: null, paid: 0 });
  }

  ask(seat: number, what: number, much: number, cash: number): number {
    const t = this.at(seat);
    if (what === DROP) return this.drops(t, much, cash);
    if (what === WINDOW) {
      // One coin goes through one window.
      if (t.windows < t.round) {
        t.windows++;
        this.lights(t, LIT);
      }
    } else if (what >= OUT && what < WON) {
      const n = what - OUT;
      this.falls(seat, t, Math.floor(n / AT_ONCE), (n % AT_ONCE) + 1);
    } else if (what >= WON && what < LOST + MOST) {
      this.goes(seat, t, what >= LOST ? what - LOST : what - WON, what < LOST);
    }
    return 0;
  }
  private drops(t: Table, much: number, cash: number): number {
    const { machine, price, house } = this.rules;
    if (much !== price || cash < price || t.may < 1) return 0;
    t.may--;
    more(t.left, chipAt(machine, t.seed, 1, t.round));
    t.round++;
    if (machine === "chips") this.pot += SHARE * price;
    house?.gets(price);
    return price;
  }
  /** So many of this kind fell over the front. */
  private falls(seat: number, t: Table, value: number, count: number) {
    const { machine, price, house } = this.rules;
    const all = Math.min(count, t.left[value] ?? 0, t.round + t.gave + SPARE - t.out);
    if (all <= 0) return;
    more(t.left, value, -all);
    t.out += all;
    const much = all * worthOf(machine, price, value);
    t.won += much;
    house?.gives(much);
    this.due.push({ seat, much, bet: price });
    this.lights(t, all);
  }
  /** Something else left the table. */
  private goes(seat: number, t: Table, place: number, front: boolean) {
    const at = t.lies.findIndex((l) => l[0] === place);
    const [gone] = at < 0 ? [] : t.lies.splice(at, 1);
    if (!gone || !front) return;
    const { machine, price, house } = this.rules;
    const [, what] = gone;
    t.things++;
    t.got = what;
    if (machine === "coins") {
      this.due.push({ seat, much: 0, bet: price, prize: what });
      return;
    }
    t.paid = Math.floor(this.pot);
    t.won += t.paid;
    this.pot = this.least;
    house?.gives(t.paid);
    this.due.push({ seat, much: t.paid, bet: price });
  }

  /** So much counts for the lamps, and something can come for that. */
  private lights(t: Table, much: number) {
    t.lit += much;
    while (t.lit >= (BLUE[t.blue] ?? Number.POSITIVE_INFINITY) * EACH) {
      t.blue++;
      this.comes(t, false);
    }
    if (t.lit < METER * EACH) return;
    t.lit -= METER * EACH;
    t.blue = 0;
    t.full++;
    this.comes(t, true);
  }
  private comes(t: Table, big: boolean) {
    const { machine, big: bag } = this.rules;
    if (machine === "chips" && !big && t.round > 0) {
      for (let k = 0; k < CHIPS; k++) more(t.left, chipAt(machine, t.seed, 2, t.gave++));
      return;
    }
    const place = [...Array(MOST).keys()].find((k) => t.lies.every((l) => l[0] !== k));
    // So much lies there already that one more would only be in the way.
    if (place === undefined) return;
    const { rng } = this;
    const what = machine === "chips" ? this.card(t) : drawPrize(rng, big ? bag : "coins");
    t.lies.push([place, what, ++t.nr, big ? 1 : 0]);
  }
  /** One that does not lie there yet. */
  private card(t: Table): number {
    for (;;) {
      const card = this.rng.int(CARDS);
      if (t.lies.every((l) => l[1] !== card)) return card;
    }
  }

  step(dt: number): Paid[] {
    for (const t of this.seats.values()) t.may = Math.min(3, t.may + (dt / WAITS) * 1.15);
    return this.due.splice(0);
  }
  owed(): number {
    return 0;
  }
  leave(): number {
    return 0;
  }
  /** What is in there, for whoever breaks it. */
  get worth(): number {
    return Math.floor(this.pot) + 20 * this.rules.price;
  }
  view(seat: number): Own<PusherView> {
    const { machine, price } = this.rules;
    const { seed, round, lit, full, gave, lies, won, things, got, paid } = this.at(seat);
    const [table, last] = [
      { seed, round, lit, full, gave, lies: lies.map((l): Thing => [...l]) },
      { won, things, got, paid },
    ];
    const big = machine === "coins" ? prizesIn(this.rules.big) : [];
    return { game: "pusher", machine, price, big, pot: Math.floor(this.pot), ...table, ...last };
  }
}
function more(list: number[], at: number, by = 1) {
  list[at] = (list[at] ?? 0) + by;
}
