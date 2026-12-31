/** From one floor to another: the lift of a high building, the escalators of a mall, and stairs. No screen. */
import { STEP } from "../../drive/car";
import { floorAt, levelsOf } from "../../shops/floors";
import type { Inside } from "../../shops/inside";
import type { Goods } from "../../shops/kind";
import { LIFT } from "../../shops/mall";
import type { Lift } from "../../shops/room";
import type { Indoors } from "../indoors";
import { Part } from "../part";

export class Lifts extends Part<Indoors> {
  /** In the lift: to which floor, and how long the ride takes already. */
  hoist: { from: Inside; next: Inside; t: number; long: number } | null = null;
  floorsHere(): Goods[] {
    const { mall } = this.me.inside?.unit ?? {};
    if (!mall) return [];
    return Array.from({ length: mall.levels }, (_, k) => k)
      .filter((k) => k !== mall.level)
      .map((k) => ({ name: k === 0 ? "Lobby" : `Floor ${k + 1}`, price: 0, does: "floor" }));
  }
  goTo(name: string) {
    const from = this.me.inside;
    const mall = from?.unit.mall;
    if (!from || !mall || this.hoist) return;
    const to = name === "Lobby" ? 0 : Number(name.slice(6)) - 1;
    const unit = levelsOf(mall)[to];
    if (!unit) return;
    const next = this.me.shops.get(unit.key) ?? this.me.furnish(unit);
    this.hoist = { from, next, t: 0, long: Math.min(4, 1.2 + Math.abs(to - mall.level) * 0.5) };
  }
  hoisted() {
    const { hoist: on } = this;
    const { hero } = this.me;
    if (!on) return;
    on.t += STEP;
    hero.v = 0;
    this.me.inside = on.t < on.long / 2 ? on.from : on.next;
    if (on.t >= on.long) this.hoist = null;
  }

  // --- Malls ---

  /** By escalator or stairs to another floor. */
  ride(from: Inside, lift: Lift) {
    const { mall } = from.unit;
    const unit = mall && floorAt(mall, lift.to);
    if (!unit) return;
    const next = this.me.shops.get(unit.key) ?? this.me.furnish(unit);
    // From where they are, and from there to the middle of the steps.
    const p = from.toRoom(this.me.hero.x, this.me.hero.y);
    const d = (p.a - lift.a) * lift.da;
    this.lifting = { from, next, lift, d, back: d - 0.05, off: p.b - lift.b };
  }
  /** On an escalator: how many metres along it, how far from its middle, and between which floors. */
  lifting: {
    from: Inside;
    next: Inside;
    lift: Lift;
    d: number;
    /** Who walks back to here is off it again. */
    back: number;
    off: number;
  } | null = null;

  /** The steps carry them. They can walk along with it, or back: `own` metres per second that way. */
  carry(own: (dx: number, dy: number, stairs: boolean) => number) {
    const { lifting: on } = this;
    const { hero } = this.me;
    if (!on) return;
    const { lift, from, next } = on;
    const long = Math.abs(lift.out.a - lift.a);
    const [dx, dy] = from.wayOnMap(lift.da, lift.db);
    const v = own(dx, dy, Boolean(lift.stairs));
    on.d += ((lift.stairs ? 0 : 1.5) + v) * STEP;
    hero.v = Math.abs(v);
    hero.steps += hero.v * STEP;
    [hero.dx, hero.dy] = v < -0.5 ? [-dx, -dy] : [dx, dy];
    // Halfway the one floor makes place for the other.
    this.me.inside = on.d < long / 2 ? from : next;
    const a = lift.a + lift.da * Math.min(long, on.d);
    on.off *= Math.exp(-STEP * 3);
    [hero.x, hero.y] = from.toMap(a, lift.b + on.off);
    if (on.d <= on.back || on.d >= long) this.lifting = null;
  }
  /** On an escalator: how high above the floor they are, and how much light is left between two floors. */
  get between(): { up: number; light: number } | null {
    const { lifting: on, hoist } = this;
    if (hoist) return { up: 0, light: Math.min(1, 0.1 + Math.abs(hoist.t / hoist.long - 0.5) * 3) };
    if (!on) return null;
    const part = Math.max(0, on.d / Math.abs(on.lift.out.a - on.lift.a));
    const way = on.lift.to > (on.from.unit.mall?.level ?? 0) ? 1 : -1;
    const up = way * LIFT.high * (part < 0.5 ? part : part - 1);
    return { up: Math.max(0, up), light: Math.min(1, 0.12 + Math.abs(part - 0.5) * 3.2) };
  }
}
