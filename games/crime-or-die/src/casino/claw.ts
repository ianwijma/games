/**
 * The claw machine: you steer a real claw over real things, and drop it. The physics are those of `@games/claw`, and they run on
 * the page of who plays: see `designer/claw/`. Whether the claw holds is up to them alone: nobody throws a dice for it. This is
 * what the owner's device knows of it. It takes the money, keeps the list of what is in the box, and hands over what the page
 * says that fell, as far as that can be true. What is gone is gone until the next morning. Pure.
 */
import type { Rng } from "../map/num";
import { bagOf } from "./dark";
import type { Game, Paid } from "./game";
import type { Own, View } from "./gameview";
import type { Here, Maker } from "./maker";
import { type BagName, BIG_BEAR, drawPrize, prizeOf } from "./prizes";

/** What a page asks for: the claw goes down, and the thing with this number fell in the hole. */
export const [PLAY, OUT] = [0, 10] as const;
/** The most that ever lies in one. */
const MOST = 16;
/** Seconds that a play takes at least: down, up, to the hole, and back open. A page can not play faster than its claw. */
export const TAKES = 3.5;
/** So many things can come along in one play. More than two is one time in a thousand. */
export const AT_ONCE = 4;

/** What one kind of claw machine is. */
export interface ClawKind {
  price: number;
  toys: number;
  bag: BagName;
  /** In paper bags: what is in one nobody hears before it is theirs. */
  bags?: boolean;
  /** Only bears as big as you. */
  big?: boolean;
}
export const CLAWS = {
  bright: { price: 5, toys: 10, bag: "bright" },
  shady: { price: 5, toys: 10, bag: "shady" },
  evidence: { price: 10, toys: 7, bag: "held", bags: true },
  giant: { price: 20, toys: 3, bag: "bright", big: true },
} as const satisfies Record<string, ClawKind>;
export type ClawName = keyof typeof CLAWS;

/** One thing in the box: a number of its own, and what it is. A paper bag is -1. */
export type Lies = [nr: number, prize: number];
/** What came out, and whether somebody bought it from them at once. Null: that is not known yet. */
export type Got = [prize: number, sold: boolean | null];
export interface ClawView extends View {
  game: "claw";
  kind: ClawName;
  price: number;
  /** Which box this is. The page keeps how everything lies in it under this number. */
  seed: number;
  /** Goes up with every play. */
  round: number;
  lies: Lies[];
  /** What came out in this play. */
  got: Got[];
  /** How many things ever came out of it. */
  out: number;
}

interface Machine {
  seed: number;
  round: number;
  lies: Lies[];
  got: Got[];
  out: number;
  /** So many can still fall for what they paid. What leans over the hole may fall later, also for who sits down next. */
  may: number;
  /** Seconds until the claw can go down again. */
  busy: number;
}

export class Claw implements Game<ClawView> {
  private readonly machines = new Map<number, Machine>();
  private readonly due: Paid[] = [];
  constructor(
    private readonly name: ClawName,
    private readonly rng: Rng,
  ) {}
  private get kind(): ClawKind {
    return CLAWS[this.name];
  }

  private at(seat: number): Machine {
    const old = this.machines.get(seat);
    if (old) return old;
    const { kind, rng } = this;
    const lies = Array.from({ length: kind.toys }, (_, nr): Lies => {
      return [nr, kind.big ? BIG_BEAR : drawPrize(rng, kind.bag)];
    });
    const seed = 1 + rng.int(0x7ffffffe);
    const own: Machine = { seed, round: 0, lies, got: [], out: 0, may: 0, busy: 0 };
    this.machines.set(seat, own);
    return own;
  }
  sit(seat: number) {
    this.at(seat).got = [];
  }

  ask(seat: number, what: number, much: number, cash: number): number {
    const m = this.at(seat);
    if (what === PLAY) return this.plays(m, much, cash);
    if (what >= OUT && what < OUT + MOST) this.falls(seat, m, what - OUT);
    return 0;
  }
  private plays(m: Machine, much: number, cash: number): number {
    const { price } = this.kind;
    if (much !== price || cash < price || m.busy > 0 || m.lies.length === 0) return 0;
    Object.assign(m, { round: m.round + 1, got: [], may: AT_ONCE, busy: TAKES });
    return price;
  }
  /** Only what is still in there, only after they paid, and not a whole box at once. */
  private falls(seat: number, m: Machine, nr: number) {
    if (m.may <= 0) return;
    const at = m.lies.findIndex((l) => l[0] === nr);
    const [gone] = at < 0 ? [] : m.lies.splice(at, 1);
    if (!gone) return;
    const [, prize] = gone;
    m.got.push([prize, null]);
    m.may--;
    m.out++;
    this.due.push({ seat, much: 0, bet: this.kind.price, prize });
  }
  /** They hear it one by one, in the order in which things fell. So it is about the first one that has no answer yet. */
  became(seat: number, prize: number, sold: boolean) {
    const one = this.at(seat).got.find(([p, known]) => p === prize && known === null);
    if (one) one[1] = sold;
  }

  step(dt: number): Paid[] {
    for (const m of this.machines.values()) m.busy = Math.max(0, m.busy - dt);
    return this.due.splice(0);
  }
  /** What the claw had when they stood up lies in the box again. */
  owed(): number {
    return 0;
  }
  leave(): number {
    return 0;
  }
  /** All that is in there, for whoever breaks it. */
  get worth(): number {
    const all = this.machines.size > 0 ? [...this.machines.values()] : [this.at(0)];
    return all.reduce((n, m) => n + m.lies.reduce((s, [, p]) => s + prizeOf(p).pays, 0), 0);
  }
  view(seat: number): Own<ClawView> {
    const { seed, round, lies, got, out } = this.at(seat);
    const { price, bags } = this.kind;
    return {
      ...{ game: "claw", kind: this.name, price, seed, round, out },
      // What is in a bag nobody can know, not even from what goes to their page.
      lies: lies.map(([nr, prize]): Lies => [nr, bags ? -1 : prize]),
      got: got.map((g): Got => [...g]),
    };
  }
}
/** What is in a claw machine: that depends on the machine, and on the arcade. */
function clawIn({ shop, thing }: Pick<Here, "shop" | "thing">): ClawName {
  if (thing === "giantclaw") return "giant";
  return thing === "evidence" ? "evidence" : bagOf(shop);
}
export const makesClaw: Maker<ClawView> = (here) => new Claw(clawIn(here), here.rng);
