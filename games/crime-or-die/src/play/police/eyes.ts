/**
 * Who of the police can see something now, and what stands in between: from how far, in which direction, in the dark, down in a channel, through
 * the window of a shop and in a bin. And whether they know somebody from afar. No screen.
 */
import { lightAt } from "../../sky/day";
import { between, type Spot } from "../between";
import { Floor } from "../floor";
import { carOf, type Guest } from "../guest";
import { ALL_ROUND, FROM_CAR, FULL_BAG, UNLIT } from "../law";
import type { Office } from "./office";
import type { Eye } from "../policefile";
import { boxAhead } from "../shots";

/** Whoever goes this many metres below the street cannot be seen from there. */
const BELOW = 1.2;

  /** The shop that they shoot out of now, so an officer on the street can see them and shoot back. */
  export function bareIn(police: Office, who: Guest): Floor | null {
    const until = police.files.get(who)?.bare ?? Number.NEGATIVE_INFINITY;
    if (who.shop === 0 || until < police.now) return null;
    const floor = police.floorOf(who);
    // A station has no windows.
    return floor instanceof Floor ? floor : null;
  }
  /**
   * Whether they know somebody they search for from afar: by the car they sit in, or on foot by how they look. Somebody they
   * lost only just now they still know, whatever that does.
   */
  export function recognises(police: Office, who: Guest): boolean {
    const file = police.fileOf(who);
    const car = carOf(who.hero);
    if (!file.circle) return true;
    return car ? car === file.car || police.known.has(car) : file.looks || police.faces.has(who);
  }

  /** Everybody of the police who can see something, also who only drives by. */
  export function allEyes(police: Office): Eye[] {
    const out: Eye[] = [];
    police.each((b) => out.push(...(b.eyes?.() ?? [])));
    for (const b of police.town.flow.bodies) {
      if (!police.isTheirs(b.vehicle?.name)) continue;
      out.push({ x: b.x, y: b.y, h: b.h, dir: Math.atan2(b.dy, b.dx), sight: FROM_CAR });
    }
    return out;
  }
  /**
   * Whether one of them sees somebody. A bag that is too full they see from further away (row 84), and in the dark a car without
   * lamps only from close by (feedback 311).
   */
  export function spies(police: Office, e: Eye, who: Guest, loud = false): boolean {
    const { hero, flashy } = who;
    if (police.hides(who)) return false;
    const dim = carOf(hero)?.dim ? 1 - UNLIT * lightAt(police.town.flow.hour).lamps : 1;
    const more = (flashy ? FULL_BAG.sight : 1) * dim;
    return police.sees(e, hero, hero.h, loud, more, bareIn(police, who));
  }
  /** They sit in a big bin, and nobody of the police saw them get in there. */
  export function hides(police: Office, who: Guest): boolean {
    return who.binned === true && police.files.get(who)?.bin !== "found";
  }
  export function sees(police: Office, e: Eye, at: Spot, h: number, loud = false, more = 1, into: Floor | null = null): boolean {
    const [dx, dy] = [at.x - e.x, at.y - e.y];
    const far = Math.hypot(dx, dy);
    if (far > e.sight.far * more || Math.abs(e.h - h) > 6) return false;
    // Down in a storm channel only who is there too sees them, or who stands at its edge.
    if (h < -BELOW && e.h > -BELOW && far > ALL_ROUND) return false;
    if (far > ALL_ROUND && !loud) {
      const ahead = (dx * Math.cos(e.dir) + dy * Math.sin(e.dir)) / far;
      if (ahead < Math.cos(e.sight.wide)) return false;
    }
    return police.clear(e, at, into);
  }
  /** Whether no building stands between two spots. `into`: the second one lies in there, so they look through its window. */
  export function clear(police: Office, a: Spot, b: Spot, into: Floor | null = null): boolean {
    const { flow, stands } = police.town;
    const far = between(a, b);
    if (into && !into.clear(a, b)) return false;
    if (far < 1) return true;
    const [c, s] = [(b.x - a.x) / far, (b.y - a.y) / far];
    const [x0, x1] = [Math.min(a.x, b.x), Math.max(a.x, b.x)];
    const [y0, y1] = [Math.min(a.y, b.y), Math.max(a.y, b.y)];
    const own = into?.unit.house;
    for (const house of flow.finder.housesIn(x0, y0, x1, y1)) {
      if (own && house.index === own.index && house.island === own.island) continue;
      for (const w of stands.wallsOf(house)) {
        if (w.low || w.bar) continue;
        const at = boxAhead(w, a.x, a.y, c, s);
        if (at !== null && at < far - 0.2) return false;
      }
    }
    return true;
  }
