/**
 * Straight to a place, to try it: which one is the closest, and being put there. Onto a container ship: see `features/ships/player.ts`.
 * The list of places: `places.ts`. No screen.
 */
import { vehicleOf } from "../../drive/vehicles";
import type { System } from "../../map/types";
import type { Dealer, Pad } from "../dealers";
import type { Before } from "../indoors/doors";
import type { Town } from "../town";
import type { World } from "../world";

/** Puts them on the pavement that is the closest to a spot. */
export function visitPavement(me: World, x: number, y: number): boolean {
  me.send({ ...me.town.ground.pavement(x, y), h: 0, z: 0 });
  return true;
}
/** On that very spot, also in the water. Only in a building there is no room: then it is the pavement before it. */
export function visitSpot(me: World, x: number, y: number): boolean {
  for (const h of me.flow.finder.housesIn(x, y, x, y)) {
    const [dx, dy] = [x - h.x, y - h.y];
    const [a, b] = [Math.abs(dx * h.ux + dy * h.uy), Math.abs(dy * h.ux - dx * h.uy)];
    if (a < h.width / 2 + 0.6 && b < h.depth / 2 + 0.6) return me.visitPavement(x, y);
  }
  me.send({ x, y, h: 0, z: 0 });
  return true;
}
/** On the closest airport, beside the stand where a plane leaves or lands next. */
export function airportSpot(me: World): Before | null {
  const { x, y } = me.hero;
  const far = (f: { ax: number; ay: number }) => Math.hypot(f.ax - x, f.ay - y);
  const { islands } = me.flow.city;
  const [field] = islands.flatMap((i) => i.airfields).sort((a, b) => far(a) - far(b));
  const gate = field?.gates[0];
  if (!field || !gate) return null;
  const [back, aside] = field.small ? [4, 9] : [16, 25];
  return {
    x: gate.x - gate.dx * back - gate.dy * aside,
    y: gate.y - gate.dy * back + gate.dx * aside,
    dx: gate.dy,
    dy: -gate.dx,
  };
}
/** Puts them there. */
export function visitAirport(me: World): boolean {
  const to = me.airportSpot();
  if (to) me.send({ ...to, h: 0 });
  return to !== null;
}
/** Puts them in a car at the foot of the closest way up to a highway on legs. */
export function visitHighway(me: World): boolean {
  const { x, y } = me.hero;
  const feet = me.flow.city.islands.flatMap(({ viaducts }) =>
    viaducts.flatMap(({ ramps }) =>
      ramps.flatMap((r) => {
        if (r.off) return [];
        // The path runs along the deck. Who drives the other way begins at its end.
        const at = (k: number) => {
          const i = r.way > 0 ? k * 3 : r.path.length - 3 - k * 3;
          return [r.path[i] as number, r.path[i + 1] as number] as const;
        };
        const [[ax, ay], [bx, by]] = [at(0), at(3)];
        return [{ x: ax, y: ay, dir: Math.atan2(by - ay, bx - ax) }];
      }),
    ),
  );
  const far = (f: { x: number; y: number }) => Math.hypot(f.x - x, f.y - y);
  const [foot] = feet.sort((a, b) => far(a) - far(b));
  if (!foot) return false;
  const paint = [214, 70, 58] as const;
  const car = me.town.free(vehicleOf("merrow"), [...paint], 0.4, foot.x, foot.y, foot.dir);
  car.driven = false;
  const [dx, dy] = [Math.cos(foot.dir), Math.sin(foot.dir)];
  me.send({ x: foot.x, y: foot.y, dx, dy, car, h: 0, z: 0 });
  return true;
}
/** The mat of the closest buyer of a kind, more than `beyond` metres away. */
export function closestDealer(me: World, what: Dealer, beyond: number): Pad | null {
  const { hero } = me;
  const far = (p: Pad) => Math.hypot(p.x - hero.x, p.y - hero.y);
  const [pad] = me.dealers.all
    .filter((p) => p.what === what && far(p) > beyond)
    .sort((p, q) => far(p) - far(q));
  return pad ?? null;
}
/** Puts them on foot beside the closest buyer of a kind, with something to sell close by. */
export function visitDealer(me: World, what: Dealer): boolean {
  const pad = me.closestDealer(what, 25);
  if (!pad) return false;
  if (pad.foot) {
    me.send({ ...pad.foot, dx: -pad.dx, dy: -pad.dy });
    return true;
  }
  // Further back from a chop shop is the street.
  const back = what === "chop" ? 3 : 9;
  me.send({ x: pad.x - pad.dx * back, y: pad.y - pad.dy * back, dx: pad.dx, dy: pad.dy });
  return true;
}
/** The closest boats that still lie at a pier, and from where they can get in. */
export function boatsHere(me: World, most: number): ReturnType<Town["boatsNear"]> {
  return me.town.boatsNear(me.hero.x, me.hero.y, most);
}
/** Where many boats lie together, the closest one first, with how many are left there. `n`: its number in the town. */
export function marinasHere(
  me: World,
): { n: number; name: string; x: number; y: number; left: number; far: number }[] {
  const { hero, town } = me;
  const { taken } = town.stands;
  return town.marinas
    .map(({ name, x, y, boats }, n) => {
      const left = boats.reduce((sum, k) => sum + (taken.has(k.key) ? 0 : 1), 0);
      return { n, name, x, y, left, far: Math.hypot(x - hero.x, y - hero.y) };
    })
    .filter((m) => m.left > 0)
    .sort((p, q) => p.far - q.far);
}
/** Beside the closest boat of one of those. */
export function marinaAt(me: World, n: number): { x: number; y: number } | null {
  const one = me.town.marinas[n];
  return one ? me.town.berthAt(one, me.hero.x, me.hero.y) : null;
}
export function visitMarina(me: World, n: number): boolean {
  const at = me.marinaAt(n);
  if (at) me.send({ x: at.x, y: at.y });
  return at !== null;
}
export function boatAt(me: World, key: string): { x: number; y: number } | null {
  const k = me.town.stands.moored.find((o) => o.key === key);
  return k ? me.town.berth(k) : null;
}
/** Puts them on the pier beside a boat. */
export function visitBoat(me: World, key: string): boolean {
  const at = me.boatAt(key);
  if (at) me.send({ ...at });
  return at !== null;
}
/** Puts them at the closest stop of a tram, a bus, the metro or the elevated train. */
export function visitStop(me: World, system: System): boolean {
  const { hero, travels } = me;
  const to = travels?.closest(system, hero.x, hero.y);
  if (!to) return false;
  me.send(to);
  return true;
}
