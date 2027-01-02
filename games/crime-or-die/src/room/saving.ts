/**
 * Puts a city into a save, and goes on from one. What is in a save, and the check of one that comes in: `saved.ts`.
 */
import { hang } from "../drive/car";
import { FLEET, TRAILERS, type TrailerName } from "../drive/vehicles";
import type { Loose } from "../play/loose";
import { fellIn } from "../play/sinking";
import type { Town } from "../play/town";
import { isShip } from "../play/vessel";
import { CRAFT } from "../traffic/ferries";
import type { Flow } from "../traffic/flow";
import { cutsAgain, savedPaths } from "./pathsave";
import { cm, turned } from "./rounded";
import type { Kept, SavedCar, SavedWorld, Took } from "./saved";
import type { Visitor } from "./visitor";

/** What a save is about. `LiveCity` is one, and says there what each of these is. */
interface Saves {
  readonly time: number;
  readonly town: Town;
  readonly flow: Flow;
  readonly guests: ReadonlyMap<string, Visitor>;
  readonly log: readonly Took[];
  readonly gone: Map<string, Kept>;
  readonly back: Set<string>;
  keep(v: Visitor): Kept;
}

/** The most small things that are gone in a save. What went first comes back: a save has to stay small. */
const MOST_GONE = 50_000;
const isTrailer = (kind: string): kind is TrailerName => Object.hasOwn(TRAILERS, kind);
function savedCar(c: Loose): SavedCar {
  const { id, colour, dice, x, y, h, damage, mends, fuse, doused, trailer: t } = c;
  return {
    id,
    name: c.vehicle.name,
    colour,
    dice,
    // Numbers of the traffic are given out again after a load, so there this name would be another car.
    from: c.from.startsWith("b:") ? "" : c.from,
    x: cm(x),
    y: cm(y),
    dir: turned(c.dir),
    h: cm(h),
    damage: cm(damage),
    // One byte on the wire.
    mends: mends & 255,
    fuse: fuse === Infinity ? null : cm(fuse),
    doused,
    trailer: t && { kind: t.kind, dir: turned(t.dir) },
  };
}

/** All that is not the same again when this city is made once more. */
export function saveOf(me: Saves): SavedWorld {
  const { time, log, gone, guests, town } = me;
  const { ferrycars } = town.systems;
  const here = [...guests].map(([id, v]) => [id, me.keep(v)] as const);
  // A ship is on its round again after a load, and a ferry on its timetable. Who stood on it swims beside it.
  const isBig = (c: Loose) => isShip(c) || c.vehicle.name === CRAFT.name;
  const ships = new Set(town.loose.filter(isBig).map((c) => c.from));
  const paths = savedPaths(town.paths);
  const onLands = [...town.paths.patches()].flatMap(({ lost }) => lost);
  return {
    time,
    log: [...log.filter(([name]) => !ships.has(name)), ...onLands].slice(-MOST_GONE),
    ...(paths.length > 0 && { paths }),
    kept: Object.fromEntries([...gone, ...here]),
    // What a buyer is busy with is paid already.
    // And those of the game on a ferry are there again by themselves. What sinks is lost already.
    cars: town.loose
      .filter(
        (c) => !town.systems.dealers.holds(c) && !isBig(c) && !ferrycars.keeps(c) && !fellIn(c),
      )
      .map(savedCar),
    trailers: town.trailers.map(({ id, kind, dice, x, y, dir }) => {
      return { id, kind, dice, x: cm(x), y: cm(y), dir: turned(dir) };
    }),
    traffic: me.flow.away(),
    yards: [...me.flow.works.taken],
    cash: town.systems.finds.bags.map(({ x, y, h, much, shop, whose }) => {
      return { x: cm(x), y: cm(y), h: cm(h), much, shop, ...(whose !== undefined && { whose }) };
    }),
    found: town.systems.finds.away().map(([part, seconds]) => [part, cm(seconds)]),
    rafts: town.systems.rafts.all.map(({ planks, x, y, dir }) => {
      return { keys: [...planks.keys()], x: cm(x), y: cm(y), dir: turned(dir) };
    }),
  };
}
/** Goes on from a save. Before anybody is here. */
export function loadInto(
  me: Saves,
  { log, paths, kept, cars, trailers, traffic, yards, cash, found, rafts }: SavedWorld,
) {
  const { town, flow } = me;
  if (paths) cutsAgain(town.paths, paths);
  town.systems.finds.keepAway(found);
  for (const { x, y, h, ...bag } of cash) town.systems.finds.drop("cash", { x, y, h }, bag);
  for (const [name, x, y] of log) {
    town.stands.gone(name, x, y);
    town.systems.holdups.wasShut(name, x, y);
  }
  for (const { keys, ...at } of rafts) {
    const part = keys.map((key) => town.ground.planks.of(key)).filter((p) => p !== undefined);
    if (part.length > 0) town.systems.rafts.launch(part, at);
  }
  // Now they count as taken at this moment. When it really was says when a new one comes.
  for (const [name, when] of yards) flow.works.taken.set(name, when);
  flow.keepAway(traffic);
  for (const [id, k] of Object.entries(kept)) {
    me.gone.set(id, k);
    me.back.add(id);
  }
  for (const { id, name, trailer, fuse, ...state } of cars) {
    const vehicle = FLEET.find((v) => v.name === name);
    if (!vehicle || town.loose.some((c) => c.id === id)) continue;
    const car = town.again(id, vehicle, { ...state, fuse: fuse ?? Infinity });
    if (trailer && isTrailer(trailer.kind)) hang(car, trailer.kind, trailer.dir);
  }
  for (const { kind, ...t } of trailers) if (isTrailer(kind)) town.leaveAgain({ ...t, kind });
}
