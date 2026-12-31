/** In a hospital or a cell: the bed they lie in, how they get better, and how they get out again. No screen. */
import { STEP } from "../../drive/car";
import { FULL, PATCH_TIME, type Friend } from "../../people/health";
import { civicDoor } from "../../shops/civic";
import { levelsOf, roomOf } from "../../shops/floors";
import type { Inside } from "../../shops/inside";
import type { Bed } from "../../shops/roomparts";
import type { Unit } from "../../shops/unit";
import { Part } from "../part";
import type { Indoors } from "../indoors";

/** Seconds after which somebody who woke up can get out of bed, so a thumb that is still down does not do that. */
const DROWSY = 0.8;
/** How close to a bed or a desk of a hospital they have to be, in metres. */
const CARE = 1.1;

export class Care extends Part<Indoors> {
  /**
   * The bed they lie in, and for how many seconds already. `mends`: how much health they had when somebody began to patch
   * them up. Null: they only woke up there.
   */
  inBed: { shop: Inside; bed: Bed; t: number; mends: number | null } | null = null;
  /** They wear the gown of a hospital or the orange suit of a cell, until they are outside again (rows 308 and 321). */
  gown: "gown" | "suit" | null = null;

  /** They are hurt, and stand at a bed that is free or at the desk where you ask for one. */
  canBePatched(shop: Inside): boolean {
    const { care } = shop.room.halls ?? {};
    if (!care || this.me.vitals.health > FULL - 1) return false;
    const p = shop.toRoom(this.me.hero.x, this.me.hero.y);
    const desk = care.desks.some((r) => {
      const [a, b] = [Math.max(r.a0, Math.min(r.a1, p.a)), Math.max(r.b0, Math.min(r.b1, p.b))];
      return Math.hypot(p.a - a, p.b - b) < CARE;
    });
    // A bed is two metres long, so its middle is further away than its side.
    return desk || care.beds.some((b) => b.mends && Math.hypot(p.a - b.a, p.b - b.b) < CARE + 0.5);
  }
  /**
   * Into a bed of this hospital that no friend lies in. Who is patched up takes the closest, and who was brought in wakes up
   * in any of them. False: there is none.
   */
  lieDown(shop: Inside, mends: boolean): boolean {
    const { hero, vitals } = this.me;
    const free = (shop.room.halls?.care?.beds ?? []).filter((b) => {
      const [x, y] = shop.toMap(b.a, b.b);
      const taken = (f: Friend) => f.shop === shop.id && Math.hypot(f.x - x, f.y - y) < 1;
      if (!(mends ? b.mends : b.wakes) || this.me.friends.some(taken)) return false;
      // Nor where somebody lies who is there all day.
      return mends || !shop.people.some((q) => Math.hypot(q.a - b.a, q.b - b.b) < 1);
    });
    const p = shop.toRoom(hero.x, hero.y);
    const far = (b: Bed) => Math.hypot(b.a - p.a, b.b - p.b);
    const roll = Math.sin(this.me.town.now * 37.1) * 0.5 + 0.5;
    const bed = mends
      ? free.sort((s, t) => far(s) - far(t))[0]
      : free[Math.floor(roll * free.length * 0.999)];
    const what = shop.unit.mall?.civic?.site.what;
    const jail = what === "police" || what === "prison";
    if (!bed) {
      // A full cell: then they stand in there, beside somebody else's bed.
      const [other] = shop.room.halls?.care?.beds.filter((b) => b.wakes) ?? [];
      if (!jail || !other) return false;
      [this.me.inside, this.me.gown] = [shop, "suit"];
      [hero.x, hero.y] = shop.toMap(other.outs[0].a, other.outs[0].b);
      return true;
    }
    this.me.inBed = { shop, bed, t: 0, mends: mends ? vitals.health : null };
    if (!mends) this.me.gown = jail ? "suit" : "gown";
    this.me.rest([0, 0, 0]);
    return true;
  }
  /**
   * One step in bed. Who woke up there gets up when they want to walk, and who is patched up when that is done. `wish`:
   * which way they push on the map, and how hard.
   */
  rest([dx, dy, push]: readonly [dx: number, dy: number, push: number]) {
    const { inBed: on, hero, vitals } = this.me;
    if (!on) return;
    const { shop, bed } = on;
    this.me.inside = shop;
    [hero.x, hero.y] = shop.toMap(bed.a, bed.b);
    [hero.dx, hero.dy] = shop.wayOnMap(bed.da, bed.db);
    hero.v = 0;
    on.t += STEP;
    if (on.mends === null) {
      if (on.t > DROWSY && push > 0.3) this.me.getOutOfBed(dx, dy);
      return;
    }
    // A bit better every moment, and as good as new at the end.
    const part = Math.min(1, on.t / PATCH_TIME);
    vitals.health = on.mends + (FULL - on.mends) * part;
    if (part === 1) this.me.getOutOfBed();
  }
  /**
   * On their feet beside it, on the side they want to go to: over there on the map. Who does not wait until they are patched
   * up is only a bit better.
   */
  getOutOfBed(dx = 0, dy = 0): boolean {
    const { inBed: on, hero } = this.me;
    if (!on) return false;
    const { x, y } = hero;
    const over = ([px, py]: [number, number]) => (px - x) * dx + (py - y) * dy;
    const [best] = on.bed.outs
      .map(({ a, b }) => on.shop.toMap(a, b))
      .sort((p, q) => over(q) - over(p));
    if (best) [hero.x, hero.y] = best;
    this.me.inBed = null;
    return true;
  }
  /** Out of the front door at once, in their own clothes (row 307). */
  discharge(): boolean {
    const unit = this.me.gown ? this.me.inside?.unit : null;
    if (!unit) return false;
    // Out of the prison is out of the lodge in its wall. From there they walk to the ferry.
    const isPrison = unit.mall?.civic?.site.id === "prison";
    const gate = this.me.prisons.find((u) => u.mall?.civic?.site.id === "prison-gate");
    const by = (isPrison && gate) || unit;
    const [x, y] = civicDoor(by);
    this.me.send({ x, y, dx: by.uy, dy: -by.ux });
    this.me.gown = null;
    return true;
  }
  /** They were brought in, and wake up in there: on the floor that has beds for it. False: all of them are taken. */
  wakeIn(ward: Unit): boolean {
    const { mall } = ward;
    const floors = mall ? levelsOf(mall) : [ward];
    const unit = floors.find((u) => roomOf(u).halls?.care?.beds.some((b) => b.wakes));
    return unit ? this.lieDown(this.me.shops.get(unit.key) ?? this.me.furnish(unit), false) : false;
  }
}
