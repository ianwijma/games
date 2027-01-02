/**
 * What burns until somebody puts it out, and the water for that: trees and wrecks here, a building in `rules-spread.ts`, and who goes into
 * that with a hose in `rules-hoses.ts`. How a fire engine gets there is in `traffic/brigade.ts`. Somebody who burns themselves, and the fire of
 * a bottle on the street, are everybody's: see `play/town/fire.ts` and `play/flying.ts`. No screen.
 */
import { STEP } from "../../drive/car";
import type { Guest } from "../../play/guest";
import { APART } from "../../play/height";
import type { Kerb } from "../../play/kerb";
import type { Loose } from "../../play/loose";
import type { Town } from "../../play/town";
import type { Jet } from "../../traffic/brigade";
import { Hoses } from "./rules-hoses";
import { Spread } from "./rules-spread";
import type { Fire, HoseLine } from "./types";

/** Metres the water of a fire engine reaches. */
const CANNON = 19;

/**
 * A page replaces `light`, `spray` and `hosesFor`. There `all` has the trees that it heard of, and `spread` and `hoses` stay empty: what
 * burns in a building it hears as fire on the ground, and of the hoses it hears where they lie.
 */
export class Fires {
  /** Trees and wrecks. */
  readonly all: Fire[] = [];
  /** Fire that goes through a building. */
  readonly spread: Spread;
  /** Firefighters who go in there with a hose. */
  readonly hoses: Hoses;

  constructor(protected readonly town: Town) {
    this.spread = new Spread(town);
    this.hoses = new Hoses(town);
  }
  /** The fire brigade goes into a building with them. */
  lends() {
    const { flow } = this.town;
    flow.brigade.hosing = this.hoses;
  }

  /** A tree begins to burn. */
  light(tree: Kerb) {
    this.kindle(tree, null);
  }
  /** A tree or a wreck begins to burn. */
  kindle(tree: Kerb | null, car: Loose | null) {
    const at = tree ?? car;
    // The jungle is too wet to burn.
    if (!at || tree?.stays || this.all.some((f) => f.tree === at || f.car === at)) return;
    const own = tree
      ? { high: 4.4, size: 2.6, left: 45, water: 4 }
      : { high: 0.8, size: 1.4, left: 150, water: 3 };
    this.all.push({ x: at.x, y: at.y, h: at.h, since: this.town.flow.now, tree, car, ...own });
    if (this.all.length > 30) this.all.shift();
  }
  /**
   * One step of all trees and wrecks that burn. After that the shops beside them can catch it, and the fire brigade hears of everything that
   * is left: a building too. `Town.step` says when.
   */
  blaze() {
    const { all, town } = this;
    for (let i = all.length - 1; i >= 0; i--) {
      const f = all[i] as Fire;
      f.left -= STEP;
      if (f.car) [f.x, f.y, f.h] = [f.car.x, f.car.y, f.car.h];
      const gone = f.car !== null && !town.loose.includes(f.car);
      if (f.water > 0 && f.left > 0 && !gone) continue;
      if (f.car) f.car.doused = true;
      // Nobody came in time: only a black spot is left of the tree.
      else if (f.tree && f.water > 0) town.stands.take(f.tree.key, f.tree.x, f.tree.y);
      all.splice(i, 1);
    }
    town.systems.glass.litBy(
      STEP,
      all.filter((f) => Math.abs(f.h) <= APART).map((f) => ({ ...f, by: f.car?.by ?? null })),
    );
    town.flow.blazes = [...all, ...this.spread.blazes];
  }

  /** Where the water of a fire engine goes: straight ahead. */
  jetOf(car: Loose): Jet {
    const [c, s] = [Math.cos(car.dir), Math.sin(car.dir)];
    const from = { x: car.x + c * 1.5, y: car.y + s * 1.5 };
    return { ...from, tx: from.x + c * CANNON, ty: from.y + s * CANNON };
  }
  /** The cannon of a fire engine is on, and everything in the way gets it. */
  spray(car: Loose): Jet {
    const { town } = this;
    const [c, s] = [Math.cos(car.dir), Math.sin(car.dir)];
    const from = this.jetOf(car);
    const inJet = (x: number, y: number, more: number) => {
      const [dx, dy] = [x - from.x, y - from.y];
      const a = dx * c + dy * s;
      return a > 2 && a < CANNON + 1 && Math.abs(dy * c - dx * s) < 0.6 + a * 0.05 + more;
    };
    for (const w of town.flow.people.walkers) {
      if (!inJet(w.x, w.y, 0.3)) continue;
      town.mess.fires.delete(w);
      // It throws them over, but nobody needs an ambulance for that.
      town.flow.people.hit(w, c * 11, s * 11, true);
    }
    for (const o of town.loose) {
      if (o === car || Math.abs(o.h - car.h) > APART || !inJet(o.x, o.y, o.wide / 2)) continue;
      const push = (9000 / o.mass) * STEP;
      [o.vx, o.vy] = [o.vx + c * push, o.vy + s * push];
      // In time: it does not explode any more.
      if (o.damage < 100 && o.fuse !== Infinity) town.heal(o, 80);
    }
    for (const f of this.all) if (inJet(f.x, f.y, f.size / 2)) f.water -= STEP * 2;
    for (const p of town.systems.shells.pools) if (inJet(p.x, p.y, 1.5)) p.left -= STEP * 5;
    this.spread.quench((x, y) => inJet(x, y, 1.2));
    return from;
  }
  /** What somebody sees of the hoses. */
  hosesFor(who: Pick<Guest, "shop" | "hero">): readonly HoseLine[] {
    return this.hoses.seenBy(who);
  }
}
