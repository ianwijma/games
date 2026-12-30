/** What more than one scene on the road does with a player and a car. */
import type { City, Loose } from "../door";
import type { Door, Stage } from "../kit";

/** Metres of open road before and behind the spot, to both sides, and from there to a line of the bus. */
const [AHEAD, BEHIND, ASIDE, OFF_LINE] = [56, 14, 5, 14];
/**
 * An open road that goes east where no bus comes. Buses drive in an empty city too, and one that comes by takes along whatever a
 * scene put on the road.
 */
export function quietRoad(city: City, { Finder }: Door): { x: number; y: number } {
  const [hub] = city.islands;
  if (!hub) throw new Error("No island");
  const finder = new Finder(city);
  const buses = hub.transit.lines.filter((l) => l.system === "bus").map((l) => l.path);
  const open = (x: number, y: number) => {
    for (let d = -BEHIND; d <= AHEAD; d += 5) {
      for (const s of [-ASIDE, 0, ASIDE]) if (finder.blockAt(x + d, y + s)) return false;
    }
    return true;
  };
  /** Whether this line comes closer than that to any part of the road. */
  const passes = (path: ArrayLike<number>, x: number, y: number) => {
    for (let i = 2; i < path.length; i += 2) {
      const [ax, ay] = [path[i - 2] as number, path[i - 1] as number];
      const [bx, by] = [path[i] as number, path[i + 1] as number];
      const steps = Math.ceil(Math.hypot(bx - ax, by - ay) / 8) + 1;
      for (let k = 0; k <= steps; k++) {
        const [px, py] = [ax + ((bx - ax) * k) / steps, ay + ((by - ay) * k) / steps];
        const along = px > x - BEHIND - OFF_LINE && px < x + AHEAD + OFF_LINE;
        if (along && Math.abs(py - y) < OFF_LINE) return true;
      }
    }
    return false;
  };
  for (let r = 150; r < 1600; r += 6) {
    const count = Math.ceil(r / 6);
    for (let k = 0; k < count; k++) {
      const angle = (k / count) * Math.PI * 2;
      const [x, y] = [hub.x + Math.cos(angle) * r, hub.y + Math.sin(angle) * r];
      if (!open(x, y)) continue;
      // Between houses, so it is a street and not a field or a quay.
      const houses = [-22, 22].map((s) => finder.housesIn(x, y + s - 12, x + 40, y + s + 12).size);
      if (houses.some((n) => n < 2) || buses.some((path) => passes(path, x, y))) continue;
      return { x, y };
    }
  }
  throw new Error("No quiet road in this city");
}

/** What a scene cannot do without. When it is not there the scene stops: one that ends early would say that all is well. */
export function must<T>(what: string, one: T | null | undefined): T {
  if (one === null || one === undefined) throw new Error(`There is no ${what}`);
  return one;
}
/** Beside the left door of a car, so many metres from its side. */
export function doorOf(car: Loose, off = 0.6): { x: number; y: number } {
  const far = car.wide / 2 + off;
  return { x: car.x + Math.sin(car.dir) * far, y: car.y - Math.cos(car.dir) * far };
}
/** The car that a player drives, as their own page has it: that page says where it is. */
export function wheelOf(on: Stage, n: number): Loose {
  const { car } = on.me(n).hero;
  on.sure(`player ${n} at the wheel`, car !== null);
  return car as Loose;
}
/** Somebody walks up to a car that stands there and takes it. `verb`: what the button says before its name. */
export function takes(on: Stage, n: number, car: Loose, verb = "Steal"): Loose {
  const { x, y } = doorOf(car);
  on.put(n, x, y);
  on.run(0.4);
  on.does(n, `${verb} ${car.vehicle.label}`);
  on.run(0.2);
  return wheelOf(on, n);
}
/** The game does not let somebody do this now: the button is not there, or it is only there to say why not. */
export function cannot(on: Stage, { actionsOf }: Door, n: number, label: string) {
  const can = actionsOf(on.me(n)).some((a) => a.label === label && !a.off);
  on.sure(`player ${n} cannot do "${label}" now`, !can);
}
/** Somebody runs from spot to spot, straight on. Each of them has to be there within so many seconds. */
export function walks(
  on: Stage,
  n: number,
  spots: readonly (readonly [number, number])[],
  seconds = 5,
) {
  const { hero } = on.me(n);
  for (const [x, y] of spots) {
    const far = () => Math.hypot(x - hero.x, y - hero.y);
    for (let t = 0; t < seconds && far() > 0.8; t += 0.1) {
      on.wish(n, { toward: Math.atan2(y - hero.y, x - hero.x), push: 1, run: true });
      on.run(0.1);
    }
    on.sure(`player ${n} gets to ${x.toFixed(0)}, ${y.toFixed(0)}`, far() <= 0.8);
  }
  on.wish(n);
}
/** The car of a player is somewhere else at once, and drives so fast the way that it looks. */
export function goes(car: Loose, x: number, y: number, dir: number, v = 0) {
  const still = { spin: 0, h: 0, vh: 0 };
  Object.assign(car, { x, y, dir, vx: Math.cos(dir) * v, vy: Math.sin(dir) * v, ...still });
}
