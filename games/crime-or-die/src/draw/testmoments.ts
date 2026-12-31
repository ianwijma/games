/**
 * For tests: rare moments in which `draw()` of `view.ts` does something that it does in none of the worlds of `testworlds.ts`. Those are
 * about what can be drawn. These are about how: on a hill, in fog, halfway through a door, or where something is left of the picture
 * before. Mistakes planted in `draw()` showed which were missing.
 *
 * They all play in one small city with hills. `explores` goes once before all of them, and `forgets` of `Studio` before each. Then a moment
 * is the same alone, again, and after any other one.
 */
import { giveHeft } from "../drive/heft";
import type { Settings } from "../map/settings";
import { type City, SPOT, SPOT_STRIDE, WATER_STRIDE } from "../map/types";
import { bitesAt } from "../play/bites";
import { planOf } from "../play/stationplan";
import { testSpot } from "../play/testspot";
import type { Unit } from "../shops/unit";
import { inUnit, onMapOf } from "../shops/units";
import { animalsAt } from "../traffic/herds";
import { planesAt } from "../traffic/planes";
import { detailOf } from "./detail";
import type { Picture, Studio } from "./testview";
import { opens, parking, type Stage } from "./testworlds";

type Spot = { x: number; y: number };
/** Nothing that drives or walks by itself. */
const QUIET = { "show-cars": false, "show-people": false };
const NIGHT = { "time-of-day": 22 };
const EVERYWHERE = [-1e5, -1e5, 1e5, 1e5] as const;
const SIDES = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
] as const;

/** More pictures as one. */
const together = (all: Picture[]): Picture => ({
  calls: all.flatMap(({ calls }) => calls),
  boxes: all.flatMap(({ boxes }) => boxes),
});
/** The first station of this kind. */
function stationOf(city: City, system: string) {
  const [found] = city.islands.flatMap(({ transit: t }, island) =>
    t.stations.filter((o) => t.lines[o.line]?.system === system).map((o) => ({ island, o })),
  );
  if (!found) throw new Error(`no station of the ${system}`);
  return found;
}
/**
 * Somebody was in every station already. The first one who comes near looks round for a few seconds, until it is known where people can
 * walk, and only then there is anybody. The city remembers that, so without this a moment is another one the second time.
 */
export function explores(s: Studio, city: City) {
  const { travels } = s.known;
  if (!travels) throw new Error("no trains");
  for (const [island, { transit: t }] of city.islands.entries()) {
    for (const { stop, line } of t.stations) {
      if (!["metro", "express"].includes(t.lines[line]?.system ?? "")) continue;
      const plan = planOf(travels.walkOf(island, stop));
      while (!plan.ready) plan.explore(1000);
    }
  }
}
/** Puts them on a platform of the metro, from wherever they were. */
function goesDown({ me: { travels }, hero }: Pick<Stage, "me" | "hero">, city: City) {
  const { island, o } = stationOf(city, "metro");
  if (!travels) throw new Error("no trains");
  const walk = travels.walkOf(island, o.stop);
  const floor = o.floors.findIndex((f) => f.kind === "platform");
  const { x, y, at } = walk.onPlatform(o, floor, o.x, o.y);
  Object.assign(hero, { x, y });
  travels.now = { kind: "station", island, stop: o.stop, walk, at };
}
/** Halfway along the railway, where it lies in its cutting. */
function onRails(city: City): Spot {
  const line = city.islands.flatMap((i) => i.transit.lines).find((l) => l.system === "train");
  if (!line) throw new Error("no railway");
  const mid = Math.floor(line.path.length / 4) * 2;
  return { x: line.path[mid] ?? 0, y: line.path[mid + 1] ?? 0 };
}
/** A shop with another one behind its right wall: half a metre through it, three metres in, somebody stands there. */
function besides(s: Studio): Unit {
  const { open } = s.known;
  const isBeside = (u: Unit, o: Unit) => {
    const { a, b } = inUnit(o, ...onMapOf(u, u.wide + 0.5, 3));
    return o !== u && o.house === u.house && a > 0 && a < o.wide && b > 0 && b < o.deep;
  };
  const unit = open.find((u) => !u.mall && u.wide < 9 && open.some((o) => isBeside(u, o)));
  if (!unit) throw new Error("no two shops in one house");
  return unit;
}

// --- Without a player ---

/** From the top of the highest hill: all round it more land fits on the screen than when it was flat. */
function hill(s: Studio, city: City): Picture {
  const { x, y, cell, wide, up } = city.terrain;
  const k = up.indexOf(up.reduce((a, b) => Math.max(a, b), 0));
  s.over(x + (k % wide) * cell, y + Math.floor(k / wide) * cell, 400, QUIET);
  return s.shoot(0);
}
/** In the colours of the zones, from just above the height at which a map gets more light. */
function zones(s: Studio, city: City): Picture {
  const { x, y } = testSpot(city);
  s.over(x, y, 2800, { "show-zones": true });
  return s.shoot(0);
}
/** Just too far away for lines that are only paint. */
function noPaint(s: Studio, city: City): Picture {
  const { x, y } = testSpot(city);
  s.over(x, y, 830, { ...QUIET, "show-things": false });
  return s.shoot(0);
}
/** Without all that hangs over the street, at night. Also there where the railway lies below it. */
function onlyStreet(s: Studio, city: City): Picture {
  const look = { ...NIGHT, "show-level": "street" };
  const { o } = stationOf(city, "express");
  const { x, y } = onRails(city);
  s.over(o.x, o.y, 200, look);
  const one = s.shoot(0);
  s.over(x, y, 160, look);
  return together([one, s.shoot(0)]);
}
/** The halls of the metro, there where the railway lies between them and the street. */
function belowRails(s: Studio, city: City): Picture {
  const { x, y } = onRails(city);
  s.over(x, y, 160, { "show-level": "metro" });
  return s.shoot(0);
}
/** A train in its cutting, and then nobody wants to see what drives. */
function noTrains(s: Studio, city: City): Picture {
  const { x, y } = onRails(city);
  s.over(x, y, 400);
  for (let k = 0; s.view.drawn.diving.count === 0; k++) {
    if (k > 300) throw new Error("no train");
    s.now += 2;
    s.shoot(0);
  }
  s.view.look = { ...s.view.look, "show-cars": false };
  return s.shoot(0);
}
/** Fog at night, with lamps and cars. */
function fog(s: Studio, city: City): Picture {
  const { x, y } = testSpot(city);
  s.over(x, y, 100, { ...NIGHT, weather: "fog", traffic: 40 });
  s.run(0.2);
  return s.shoot(0);
}
/** At night without any light of lamps, and then with only that of cars. */
function lamps(s: Studio, city: City): Picture {
  const { x, y } = testSpot(city);
  s.over(x, y, 100, { ...NIGHT, "lamp-glow": 0 });
  const one = s.shoot(0);
  s.over(x, y, 100, { ...NIGHT, "show-things": false, traffic: 40 });
  s.run(0.2);
  return together([one, s.shoot(0)]);
}
/** The metro without anybody in it, without trains, and from too high for people. */
function emptyMetro(s: Studio, city: City): Picture {
  const { o } = stationOf(city, "metro");
  const looks: [number, Settings][] = [
    [120, { "show-people": false }],
    [120, { "show-cars": false }],
    [800, {}],
  ];
  return together(
    looks.map(([height, look]) => {
      s.over(o.x, o.y, height, { "show-level": "metro-1", ...look });
      return s.shoot(0);
    }),
  );
}
/** Has all land flat, so what is on the screen is exactly as much as the camera is high. */
function flattens(s: Studio) {
  const { known } = s.view;
  const { up } = known.terrain;
  s.pretend(known, "terrain", { ...known.terrain, up: new Float32Array(up.length) });
}
/** What stands or flies just off each side of the screen, so many metres: once it still counts, and once it does not. */
function beside(s: Studio, height: number, { x, y }: Spot, metres: readonly number[]): Picture {
  const halfH = height / 2;
  const halfW = (halfH * 16) / 9;
  return together(
    metres.flatMap((off) =>
      SIDES.map(([sx, sy]) => {
        s.over(x + sx * (halfW + off), y + sy * (halfH + off), height, { "show-cars": false });
        flattens(s);
        return s.shoot(0);
      }),
    ),
  );
}
function animals(s: Studio, city: City): Picture {
  s.over(0, 0, 60);
  const [own] = animalsAt(city, s.now, EVERYWHERE, null);
  if (!own) throw new Error("no animals");
  return beside(s, 60, own, [3, 4.6]);
}
function planes(s: Studio, city: City): Picture {
  s.over(0, 0, 250);
  const [own] = planesAt(city, s.now, EVERYWHERE);
  if (!own) throw new Error("no plane");
  return beside(s, 250, own, [80, 112]);
}

// --- With somebody who plays ---

/** Houses that still rise, some of them right over who plays. */
function rising(s: Studio, city: City): Picture {
  const { x, y } = testSpot(city);
  const { hero, flow } = s.play(x, y, QUIET);
  const [house] = flow.finder.housesIn(x - 60, y - 60, x + 60, y + 60);
  if (!house) throw new Error("no house");
  // Beside its wall, so it hangs over them.
  const out = house.depth / 2 + 1;
  Object.assign(hero, { x: house.x + house.uy * out, y: house.y - house.ux * out });
  s.run(0.1);
  for (const [k, b] of s.view.laid.buildings.entries()) b.born = s.now * 1000 - (k % 7) * 120;
  const picture = s.shoot(0);
  s.view.settle();
  return picture;
}
/** The light of a bang, of a house on fire and of oil on fire. */
function lights(s: Studio, city: City, flashes: boolean, far: number): Picture {
  const { x, y } = testSpot(city);
  const { town } = s.play(x, y, { ...QUIET, ...NIGHT, lightning: true });
  s.view.flashes = flashes;
  s.run(0.5);
  const bang = { kind: "blast", since: town.now - 0.3, size: 5 } as const;
  // Of four that are far away nothing reaches the screen, on any side.
  const spots =
    far > 0 ? SIDES.map(([sx, sy]) => [sx * far, sy * far] as const) : [[3, 2] as const];
  for (const [dx, dy] of spots) town.effects.push({ ...bang, x: x + dx, y: y + dy });
  const pool = { h: 0, left: 5, by: null, shop: 0, wide: 2.6 };
  town.shells.pools.push({ ...pool, x: x - 6, y: y + 5, behind: "wall", out: 1 });
  Object.assign(town.spills.oil.spill(x + 8, y + 2, 3), { lit: 1 });
  return s.shoot(0);
}
const bang = (s: Studio, city: City) => lights(s, city, true, 0);
/** For who told their device that they want less movement, a fire does not flicker. */
const calmBang = (s: Studio, city: City) => lights(s, city, false, 0);
const farBangs = (s: Studio, city: City) => lights(s, city, true, 150);

/** A boat that sails under a bridge. Its wake is not on the deck. */
function wake(s: Studio, city: City): Picture {
  const { flow, town } = s.known;
  const middles = city.bridges.flatMap(({ line: l }) =>
    Array.from({ length: l.length / 3 - 1 }, (_, k) => {
      const at = (n: number) => ((l[k * 3 + n] ?? 0) + (l[k * 3 + 3 + n] ?? 0)) / 2;
      return { x: at(0), y: at(1) };
    }),
  );
  const spot = middles.find(({ x, y }) => town.ground.wet(x, y) && flow.decks.over(x, y));
  const deck = spot && flow.decks.over(spot.x, spot.y);
  if (!spot || !deck) throw new Error("no bridge over water");
  const { x, y } = spot;
  const { dx, dy, half } = deck;
  const set = s.play(x, y, { ...QUIET, ...NIGHT });
  const swims = { x: x + dx * 6, y: y + dy * 6, h: -1.1, swims: true };
  Object.assign(set.hero, swims);
  const away = half + 6;
  parking(set, spot)("tunnel-vision", dy * away, -dx * away, Math.atan2(dx, -dy), {
    ...{ h: -1.1, vx: -dy * 16, vy: dx * 16 },
  });
  s.run(1);
  Object.assign(set.hero, swims);
  return s.shoot(8);
}
/** At the barrier of a guard's booth, that opens for them. */
function barrier(s: Studio, city: City): Picture {
  const [post] = city.islands.flatMap(({ spots, spotKind }) =>
    [...spotKind].flatMap((kind, k) =>
      kind === SPOT.guardpost ? [spots.subarray(k * SPOT_STRIDE, (k + 1) * SPOT_STRIDE)] : [],
    ),
  );
  const [x = 0, y = 0] = post ?? [];
  if (!post) throw new Error("no guard post");
  // A city remembers how far each of them is open. When nobody is there it closes.
  s.over(x, y, 60, QUIET);
  s.run(3);
  s.play(x + 3, y + 3, QUIET);
  s.run(0.3);
  return s.shoot(8);
}
/** Between animals, that run away from them. */
function shy(s: Studio, city: City): Picture {
  s.over(0, 0, 60);
  const [own] = animalsAt(city, s.now, EVERYWHERE, null);
  if (!own) throw new Error("no animals");
  s.play(own.x + 4, own.y, QUIET);
  s.run(0.1);
  return s.shoot(8);
}
/** Halfway through the door of a shop: the roof is not gone yet. And halfway out again. */
function door(s: Studio): Picture {
  const unit = besides(s);
  const { hero } = s.play(...onMapOf(unit, unit.wide / 2, -3), QUIET);
  s.run(0.1);
  [hero.x, hero.y] = onMapOf(unit, unit.wide / 2, 2);
  s.run(0.05);
  const one = s.shoot(5);
  s.run(0.5);
  [hero.x, hero.y] = onMapOf(unit, unit.wide / 2, -3);
  s.run(0.05);
  return together([one, s.shoot(5)]);
}
/** In a shop that is open to the one next door, in the rain: under the roof of the whole house it is dry. */
function dryHouse(s: Studio): Picture {
  const unit = besides(s);
  const set = s.play(unit.x, unit.y, { ...QUIET, weather: "rain" });
  for (const u of s.known.open.filter((o) => o.house === unit.house)) opens(set, u, 99);
  s.run(0.1);
  [set.hero.x, set.hero.y] = onMapOf(unit, unit.wide / 2, 3);
  s.run(0.6);
  if (s.view.indoors.beside.length === 0) throw new Error("no shop beside it");
  return s.shoot(3);
}
/** In a safehouse, below the street, while it rains up there. */
function dryDen(s: Studio): Picture {
  const [own] = s.known.town.waterDoors;
  if (!own) throw new Error("no safehouse by the water");
  const { me } = s.play(own.unit.x, own.unit.y, { ...QUIET, weather: "rain" });
  me.comeHome(own.unit, 0);
  s.run(0.5);
  return s.shoot(3);
}
/** The first moment on another floor of a car park, and then on its roof, where it rains. */
function wetRoof(s: Studio): Picture {
  const [g] = s.known.garages.all;
  if (!g) throw new Error("no car park");
  const [x, y] = g.toMap(g.door[0] + 5, 6);
  const { hero } = s.play(x, y, { ...QUIET, ...NIGHT, weather: "rain" });
  s.run(0.3);
  const stands = (floor: number) => Object.assign(hero, { x, y, h: floor * g.storey, z: 0 });
  stands(1);
  s.run(0.1);
  stands(2);
  const one = s.shoot(3);
  stands(g.floors);
  s.run(0.6);
  if (s.view.indoors.parking?.floor !== g.floors) throw new Error("not on the roof");
  return together([one, s.shoot(3)]);
}
/** Before a house with a hole in it, where all houses are half as high again. */
function tall(s: Studio, city: City): Picture {
  const { x, y } = testSpot(city);
  const { hero, town, flow } = s.play(x, y, { ...QUIET, "building-height": 150 });
  const { stands } = town;
  for (const h of flow.finder.housesIn(x - 600, y - 600, x + 600, y + 600)) {
    if (stands.unitsOf(h).length > 0 || stands.garages.of(h)) continue;
    const front = [h.x + (h.uy * h.depth) / 2, h.y - (h.ux * h.depth) / 2] as const;
    // Not each has a wall there that can break.
    const names = bitesAt(h, stands.blocksOf(h), [front], 1, null);
    if (names.length === 0) continue;
    for (const name of names) stands.take(name, ...front);
    Object.assign(hero, { x: front[0] + h.uy * 4, y: front[1] - h.ux * 4 });
    break;
  }
  s.run(0.1);
  if (s.view.live.bites.length === 0) throw new Error("no hole");
  return s.shoot(0);
}
/** On a phone that is held upright and gets as little as it can. */
function phone(s: Studio, city: City): Picture {
  const { view } = s;
  const { clientWidth, clientHeight } = view.canvas;
  const { detail } = view;
  const { x, y } = testSpot(city);
  Object.assign(view.canvas, { clientWidth: 390, clientHeight: 844 });
  s.play(x, y, { ...NIGHT, weather: "rain" });
  view.detail = detailOf(0);
  s.run(0.3);
  const picture = s.shoot(3);
  view.detail = detail;
  Object.assign(view.canvas, { clientWidth, clientHeight });
  return picture;
}

/** A page that comes in while they are in the metro already: it never drew the street with them in it. */
function begins(s: Studio, city: City): Picture {
  const set = s.play(0, 0, QUIET);
  goesDown(set, city);
  const { me, hero, town } = set;
  // Before there is any picture they stood there for a while.
  for (let k = 0; k < 20; k++) me.step(s.view.wish());
  const { x, y, h } = hero;
  town.mess.splash(x + 1, y, 3, 0);
  // Somebody hit them, so they are drawn as a doll: that leans.
  town.dolls.flinch(hero, x, y, h, 1, 0, 5, 0);
  return s.shoot(5);
}
/**
 * Straight from the street into the metro. Of the last picture of the street a lot is left on the card: cars, one of them on its side in a
 * storm drain, lamps, and a helicopter. Nothing of that is in the picture down there.
 */
function leftBehind(s: Studio, city: City): Picture {
  const { flow, town: ground } = s.known;
  const channels = city.islands.flatMap((i) => i.waters).filter((w) => w.kind === "channel");
  const spots = channels.flatMap(({ line }) =>
    Array.from({ length: Math.floor(line.length / WATER_STRIDE) }, (_, k) => {
      return { x: line[k * WATER_STRIDE] ?? 0, y: line[k * WATER_STRIDE + 1] ?? 0 };
    }),
  );
  const spot = spots.find(({ x, y }) => {
    const low = flow.hollows.at(x, y);
    return low && low.z < -2 && !ground.ground.wet(x, y);
  });
  if (!spot) throw new Error("no storm drain");
  const { x, y } = spot;
  const h = flow.hollows.at(x, y)?.z ?? 0;
  const set = s.play(x, y, { ...NIGHT, traffic: 60, walkers: 60 });
  Object.assign(set.hero, { x, y, h });
  const car = parking(set, spot);
  const side = [Math.cos(0.8), Math.sin(0.8), 0, 0] as [number, number, number, number];
  giveHeft(car("tamsin", 5, 0, 0, { h }), side);
  giveHeft(car("tamsin", 0, 16, 0), side);
  set.town.police.chopper.flying = {
    ...{ x: x + 3, y: y + 2, lx: x + 3, ly: y + 2, gx: x, gy: y + 4, h: 9, dir: 0.5 },
    ...{ sees: true, whole: 0.5, falls: false, army: true, gun: "off" },
  };
  s.run(0.5);
  const { above, beams, living, tipped } = s.view.live;
  for (const [name, { count }] of Object.entries({ above, beams, living, low: tipped.low })) {
    if (count === 0) throw new Error(`no ${name} on the street`);
  }
  goesDown(set, city);
  s.run(1);
  return s.shoot(3);
}

export const MOMENTS = {
  ...{ hill, zones, noPaint, onlyStreet, belowRails, noTrains, fog, lamps, emptyMetro },
  ...{ animals, planes },
  ...{ rising, bang, calmBang, farBangs, wake, barrier, shy, door, dryHouse, dryDen, wetRoof },
  ...{ tall, phone, begins, leftBehind },
} satisfies Record<string, (s: Studio, city: City) => Picture>;
