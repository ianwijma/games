/**
 * Hiding in a big bin with a lid (feedback 356, decision 565): which one they can get into, where they get out again, and whether
 * it is still there. What the police know about it is in `features/police/`. No screen.
 */
import { inBox } from "../../drive/car";
import { SPOT } from "../../map/types";
import type { Kerb } from "../../play/kerb";
import { pushOut } from "../../play/nearby";
import { Part } from "../../play/part";
import { BODY } from "../../play/shove";

/** Metres from the side of a bin to who can climb into it. */
const AT_HAND = 0.75;

const boxOf = ({ x, y, dx, dy, size }: Kerb) => {
  const [long, wide] = size ?? [0, 0];
  return { x, y, dir: Math.atan2(dy, dx), long, wide, vx: 0, vy: 0, spin: 0, mass: 0 };
};
const isBin = (k: Kerb): boolean => k.what === "block" && k.front === SPOT.dumpster;

export class Hideout extends Part {
  /** The one they sit in now. */
  bin: Kerb | null = null;
  /** Where they stood when they climbed in. */
  private from = { x: 0, y: 0 };

  /** The bin they stand beside, with both feet on the ground. Null: there is none, or they have their hands full. */
  here(): Kerb | null {
    const { hero, near, hauls, held, away, helpless } = this.me;
    if (this.bin || held || away || helpless || hauls || hero.car || hero.rides) return null;
    if (hero.down > 0 || hero.z > 0 || hero.swims) return null;
    const reach = BODY + AT_HAND;
    const all = near.kerbs.filter((k) => {
      return isBin(k) && Math.abs(k.h - hero.h) < 1 && inBox(boxOf(k), hero.x, hero.y, reach);
    });
    const far = (k: Kerb) => Math.hypot(k.x - hero.x, k.y - hero.y);
    return all.sort((p, q) => far(p) - far(q))[0] ?? null;
  }
  climbsIn(): boolean {
    const bin = this.here();
    if (!bin) return false;
    const { hero, mess } = this.me;
    [this.bin, this.from] = [bin, { x: hero.x, y: hero.y }];
    this.sits();
    mess.noise("pole", bin.x, bin.y, 0.5, bin.h);
    return true;
  }
  /** Out again, where they came from. Something can stand there by now. */
  climbsOut(): boolean {
    const { bin } = this;
    if (!bin) return false;
    const { hero, near, mess } = this.me;
    this.bin = null;
    const box = boxOf(bin);
    const walls = near.wallsAt(hero.h);
    const isFree = ({ x, y }: { x: number; y: number }) =>
      !walls.some((w) => inBox(w, x, y, BODY)) && !near.panels.some((p) => inBox(p, x, y, BODY));
    const sides = [0, 1, 2, 3].map((k) => {
      const way = box.dir + (k * Math.PI) / 2;
      const out = (k % 2 === 0 ? box.long : box.wide) / 2 + BODY + 0.15;
      return { x: bin.x + Math.cos(way) * out, y: bin.y + Math.sin(way) * out };
    });
    const spot = [this.from, ...sides].find(isFree) ?? this.from;
    const [x, y] = pushOut(box, spot.x, spot.y, BODY + 0.05);
    Object.assign(hero, { x, y, v: 0, vx: 0, vy: 0 });
    mess.noise("pole", bin.x, bin.y, 0.5, bin.h);
    return true;
  }
  /** Somebody took them out of it, or they are somewhere else now. */
  forgets() {
    this.bin = null;
  }
  /** One step in there: they do not move, and look over the edge. False: they are not in one any more. */
  step(): boolean {
    const { bin } = this;
    if (!bin) return false;
    const { hero, town } = this.me;
    if (town.stands.taken.has(bin.key)) {
      // The bin is gone from under them.
      this.climbsOut();
      return false;
    }
    if (Math.hypot(hero.x - bin.x, hero.y - bin.y) > 1.5 || hero.down > 0 || hero.z > 0) {
      this.forgets();
      return false;
    }
    this.sits();
    return true;
  }
  private sits() {
    const { bin } = this;
    if (!bin) return;
    const { x, y, dx, dy, h } = bin;
    Object.assign(this.me.hero, { x, y, h, dx, dy, v: 0, vx: 0, vy: 0 });
  }
}
