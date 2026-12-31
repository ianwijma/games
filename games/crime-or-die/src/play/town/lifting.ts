/**
 * What the hook of a crane or the fork of a truck takes: a parked car, one out of the traffic, or the top one of a pile of containers. And
 * what is below it when it comes down. No screen.
 */
import { inBox, type Box } from "../../drive/car";
import { boxPaint, vehicleOf } from "../../drive/vehicles";
import { boxesOf } from "../boxes";
import { carOf } from "../guest";
import { APART } from "../height";
import type { Kerb } from "../kerb";
import type { Loose } from "../loose";
import { boxOfKerb } from "../nearby";
import type { Town } from "../town";

/** Whether two boxes lie over each other. Five spots along each are close enough. */
const overlap = (a: Box, b: Box): boolean =>
  [
    [a, b],
    [b, a],
  ].some(([p, q]) => {
    const [o, i] = [p, q] as [Box, Box];
    const [c, s] = [Math.cos(i.dir), Math.sin(i.dir)];
    return [-0.45, -0.22, 0, 0.22, 0.45].some((t) =>
      inBox(o, i.x + c * t * i.long, i.y + s * t * i.long, i.wide * 0.35),
    );
  });
/** Whether a hook at a height is about at the top of something. */
const touches = (top: number, h: number) => h < top + 0.8;

  /** What a hook or a fork finds at a spot, `h` metres up: it comes loose there. */
  export function liftable(town: Town, x: number, y: number, h: number): Loose | null {
    for (const k of town.nearTo(x, y)?.kerbs ?? []) {
      if (Math.abs(k.x - x) + Math.abs(k.y - y) > 16) continue;
      if (k.what === "car") {
        const v = town.stands.vehicleAt(k);
        if (inBox(boxOfKerb(k, v), x, y, 0.3) && touches(k.h + v.high, h)) return town.unpark(k);
      } else if (k.box) {
        const pile = vehicleOf(`steelbox${k.box}`);
        if (inBox(boxOfKerb(k, pile), x, y, 0.3) && touches(pile.high, h)) return town.unstack(k);
      }
    }
    if (h > 4) return null;
    for (const b of town.flow.bodies) {
      if (!b.vehicle || b.kind === "tram" || Math.abs(b.x - x) + Math.abs(b.y - y) > 16) continue;
      if (b.h > 1) continue;
      if (boxesOf(b).some((box) => inBox(box, x, y, 0.3))) return town.outOfTraffic(b);
    }
    return null;
  }
  /** Containers that stood still until now. What lies below the top one stays behind. */
  export function unstack(town: Town, k: Kerb): Loose {
    town.stands.take(k.key, k.x, k.y);
    const levels = k.box ?? 1;
    const dir = Math.atan2(k.dy, k.dx);
    const add = (n: number, paint: number, from: string) => {
      const look = boxPaint(k.dice, paint);
      const box = town.free(vehicleOf(`steelbox${n}`), look, k.dice, k.x, k.y, dir, from);
      box.driven = false;
      return box;
    };
    if (levels > 1) add(levels - 1, 1, `${k.key}:rest`);
    const top = add(1, levels, k.key);
    top.h = (levels - 1) * 2.6;
    return top;
  }

  /** Something heavy that comes down on whatever is below it. */
  export function crush(town: Town, car: Loose, hard: number) {
    const box = { ...car, long: car.long + 0.4, wide: car.wide + 0.4 };
    for (const w of town.flow.people.walkers) {
      if (!inBox(box, w.x, w.y, 0.2) || Math.abs(w.low - car.h) > APART) continue;
      const [dx, dy] = [w.x - car.x, w.y - car.y];
      const far = Math.hypot(dx, dy) || 1;
      town.flow.people.hit(w, (dx / far) * 12, (dy / far) * 12);
      town.splash(w.x, w.y, dx, dy, w.low);
    }
    for (const b of [...town.flow.bodies]) {
      if (Math.abs(b.h - car.h) > 4) continue;
      if (b.vehicle && b.kind !== "tram" && boxesOf(b).some((o) => overlap(box, o))) {
        town.outOfTraffic(b);
      }
    }
    for (const k of town.nearTo(car.x, car.y)?.kerbs ?? []) {
      if (!inBox(box, k.x, k.y, 0.5)) continue;
      if (k.what === "car") town.unpark(k);
      else if (k.what === "loose") town.smash(k, 1, 1);
    }
    for (const o of town.loose) {
      if (o === car || Math.abs(o.h - car.h) > 4 || !overlap(box, o)) continue;
      // Whoever dropped it did that, and what follows from it.
      if (!town.driverOf(o)) o.by = car.by ?? o.by;
      o.damage = Math.min(100, o.damage + (hard * car.mass) / (o.mass * 0.35 + 400));
    }
    for (const g of town.guests) {
      const { hero } = g;
      if (!carOf(hero) && !g.away && inBox(box, hero.x, hero.y, 0.3)) g.struck(car, 6, 3);
      const spot = g.focus();
      const close = 1 - Math.min(1, Math.hypot(spot.x - car.x, spot.y - car.y) / 60);
      g.shake = Math.max(g.shake, Math.min(0.6, (hard * car.mass * close) / 90000));
    }
    town.flash("glass", car.x, car.y);
    town.flow.people.alarm(car.x, car.y, 14, 0, "blow");
  }
