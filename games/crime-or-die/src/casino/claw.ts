/**
 * The claw machine: two taps, one for each way it moves, and then it goes down there. Whether it holds what it grabs
 * depends on how well you aimed and on how smooth the thing is. What it loses lies closer to the hole than before. What is
 * gone is gone until the next morning. Pure.
 */
import type { Rng } from "../map/index";
import { type BagName, BIG_BEAR, drawPrize, prizeOf } from "./prizes";
import type { Game, Own, Paid, View } from "./table";

/** What they ask for: to begin, and then where it stops, in hundredths of the box: first across, then away from them. */
export const PLAY = 0;
export const ACROSS = 1;
export const AWAY = 110;
/** Seconds of one way over the whole box, for who has to stop it in time. */
export const SWEEP = 1.7;
/** Seconds it takes to go down, up and to the hole, and the part of that after which it lets go of what it cannot hold. */
export const LIFTS = 3.4;
export const LOSES = 0.55;

/** One thing in the box, from 0 to 1 across and away from who plays. The hole is at 0, 0. */
export interface Toy {
  prize: number;
  x: number;
  y: number;
}
export interface Lift {
  /** Which one it grabs, or -1 for nothing at all. */
  toy: number;
  holds: boolean;
  /** Where that lies after it fell: only when it does not hold. */
  x: number;
  y: number;
}
export interface ClawView extends View {
  game: "claw";
  price: number;
  /** Goes up with every play. */
  round: number;
  phase: "idle" | "aim" | "lift";
  /** Where they stopped it. */
  x: number | null;
  y: number | null;
  /** Prize, across, away: in hundredths. */
  toys: [prize: number, x: number, y: number][];
  /** They look the same, whatever is in them. */
  bags: boolean;
  big: boolean;
  lift: Lift | null;
  /** What came out last, or null. */
  got: number | null;
}
/** What one kind of claw machine is. */
export interface ClawKind {
  price: number;
  toys: number;
  /** From the middle of a thing it still grabs it so far away. */
  reach: number;
  bag: BagName;
  /** In paper bags. */
  bags?: boolean;
  /** Only bears as big as you. */
  big?: boolean;
}
export const CLAWS = {
  bright: { price: 5, toys: 10, reach: 0.12, bag: "bright" },
  shady: { price: 5, toys: 10, reach: 0.12, bag: "shady" },
  evidence: { price: 10, toys: 7, reach: 0.12, bag: "held", bags: true },
  giant: { price: 20, toys: 3, reach: 0.17, bag: "bright", big: true },
} as const satisfies Record<string, ClawKind>;

interface Machine {
  round: number;
  phase: ClawView["phase"];
  x: number | null;
  y: number | null;
  toys: Toy[];
  lift: Lift | null;
  got: number | null;
  left: number;
}
/** How likely it holds what it grabbed. `aim`: 1 is exactly above the middle, 0 is only just. */
export const holdsAt = (aim: number, slips: number): number =>
  Math.min(0.95, Math.max(0.03, 0.05 + aim * 1.05 - slips * 0.55));

export class Claw implements Game {
  private readonly machines = new Map<number, Machine>();
  constructor(
    private readonly kind: ClawKind,
    private readonly rng: Rng,
  ) {}

  private fill(): Toy[] {
    const { kind, rng } = this;
    const toys: Toy[] = [];
    // So far apart that you can see which one you aim at.
    const apart = kind.big ? 0.4 : 0.21;
    for (let k = 0; k < 400 && toys.length < kind.toys; k++) {
      const [x, y] = [0.1 + rng.next() * 0.8, 0.1 + rng.next() * 0.8];
      // Not in the hole.
      if (x < 0.32 && y < 0.32) continue;
      if (toys.some((t) => (t.x - x) * (t.x - x) + (t.y - y) * (t.y - y) < apart * apart)) continue;
      toys.push({ prize: kind.big ? BIG_BEAR : drawPrize(rng, kind.bag), x, y });
    }
    return toys;
  }
  private at(seat: number): Machine {
    const old = this.machines.get(seat);
    if (old) return old;
    const one: Machine = {
      ...{ round: 0, phase: "idle", x: null, y: null, lift: null, got: null, left: 0 },
      toys: this.fill(),
    };
    this.machines.set(seat, one);
    return one;
  }
  sit(seat: number) {
    this.at(seat).got = null;
  }

  ask(seat: number, what: number, much: number, cash: number): number {
    const m = this.at(seat);
    const { price } = this.kind;
    if (what === PLAY) {
      if (m.phase !== "idle" || much !== price || cash < price || m.toys.length === 0) return 0;
      Object.assign(m, { phase: "aim", x: null, y: null, got: null, lift: null });
      m.round++;
      return price;
    }
    if (m.phase !== "aim") return 0;
    if (m.x === null) {
      if (what >= ACROSS && what <= ACROSS + 100) m.x = (what - ACROSS) / 100;
    } else if (what >= AWAY && what <= AWAY + 100) {
      m.y = (what - AWAY) / 100;
      this.drop(m, m.x, m.y);
    }
    return 0;
  }
  private drop(m: Machine, x: number, y: number) {
    const { kind, rng } = this;
    Object.assign(m, { phase: "lift", left: LIFTS });
    let [toy, least] = [-1, kind.reach * kind.reach];
    for (const [n, t] of m.toys.entries()) {
      const d = (t.x - x) * (t.x - x) + (t.y - y) * (t.y - y);
      if (d < least) [toy, least] = [n, d];
    }
    const one = m.toys[toy];
    if (!one) {
      m.lift = { toy: -1, holds: false, x, y };
      return;
    }
    const aim = 1 - Math.sqrt(least) / kind.reach;
    const holds = rng.next() < holdsAt(aim, prizeOf(one.prize).slips);
    // It falls on the way to the hole, so the next try is easier.
    const far = 0.15 + rng.next() * 0.35;
    const [tx, ty] = [one.x * (1 - far), one.y * (1 - far)];
    // But never into it: that would be a prize for a miss.
    const near = tx < 0.24 && ty < 0.24;
    m.lift = { toy, holds, x: near ? 0.26 : tx, y: near ? 0.2 : ty };
  }

  step(dt: number): Paid[] {
    const out: Paid[] = [];
    for (const [seat, m] of this.machines) {
      if (m.phase !== "lift") continue;
      m.left -= dt;
      if (m.left > 0) continue;
      const { lift } = m;
      const toy = lift && m.toys[lift.toy];
      Object.assign(m, { phase: "idle", lift: null, left: 0, x: null, y: null });
      if (!lift || !toy) continue;
      if (lift.holds) {
        m.toys.splice(lift.toy, 1);
        m.got = toy.prize;
        out.push({ seat, much: 0, bet: this.kind.price, prize: toy.prize });
      } else Object.assign(toy, { x: lift.x, y: lift.y });
    }
    return out;
  }
  /** They paid and did not play yet, or it is on its way with what they won. */
  owed(seat: number): number {
    const m = this.machines.get(seat);
    if (m?.phase === "aim") return this.kind.price;
    const toy = m?.phase === "lift" && m.lift?.holds && m.toys[m.lift.toy];
    return toy ? prizeOf(toy.prize).pays : 0;
  }
  leave(seat: number): number {
    const much = this.owed(seat);
    const m = this.machines.get(seat);
    if (m) {
      if (m.phase === "lift" && m.lift?.holds) m.toys.splice(m.lift.toy, 1);
      Object.assign(m, { phase: "idle", lift: null, x: null, y: null, left: 0, got: null });
    }
    return much;
  }
  /** All that is in there, for whoever breaks it. */
  get worth(): number {
    const seats = this.machines.size > 0 ? [...this.machines.values()] : [this.at(0)];
    return seats.reduce((n, m) => n + m.toys.reduce((s, t) => s + prizeOf(t.prize).pays, 0), 0);
  }
  view(seat: number): Own<ClawView> {
    const { round, phase, x, y, toys, lift, got } = this.at(seat);
    const { price, bags = false, big = false } = this.kind as ClawKind;
    const part = (v: number) => Math.round(v * 100);
    return {
      ...{ game: "claw", price, round, phase, x, y, bags, big, got },
      // What is in a bag nobody can know, not even from what goes to their page.
      toys: toys.map((t) => [bags ? -1 : t.prize, part(t.x), part(t.y)]),
      lift: lift && { ...lift, x: part(lift.x) / 100, y: part(lift.y) / 100 },
    };
  }
}
