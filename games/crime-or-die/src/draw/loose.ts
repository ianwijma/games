/** Loose cars and boats, in every state: afloat, on their side, on fire, sunk. */
import { speedOf } from "../drive/car";
import { buildOf, turned, upOf } from "../drive/heft";
import { isBoat, type Rgb } from "../drive/vehicles";
import { carOf } from "../play/guest";
import { APART } from "../play/height";
import type { Loose } from "../play/loose";
import { bobs } from "../play/shipwreck";
import { fellIn, goesDown, isSinking } from "../play/sinking";
import type { Town } from "../play/town";
import { isShip } from "../play/vessel";
import type { World } from "../play/world";
import { CRAFT } from "../traffic/ferries";
import type { Flow } from "../traffic/flow";
import { lying, swell, waterOf } from "./afloat";
import { FIRE, flames } from "./blast";
import { wake } from "./boats";
import { drawFlag, smokeGoes } from "./breeze";
import { drawFerry } from "./ferry";
import { hullOf } from "./hulls";
import { drawRims, drawSiren } from "./law";
import type { Life } from "./life";
import { lookOfMe, lookOfOther } from "./looks";
import type { Other } from "./other";
import { isCube } from "./pressed";
import { drawOffRound } from "./rounds";
import { crewOf } from "./seats";
import { bubbles, drawSunk, drawSunkTrailer } from "./sinks";
import { type Colour, PATTERN, type Solids } from "./solids";
import { drawVehicle } from "./vehicles";
import type { Sitter } from "./vehicles/dress";
import { drawTrailer } from "./vehicles/trailers";
import { lay } from "./water";

/** How many containers a ship does not have any more. They do not come back when the job about it is over. */
const UNLOADED = new WeakMap<Loose, number>();

/** How a container that floats lies in the water: a bit of it comes out, and it rocks. */
const bobbing = ({ dice }: Pick<Loose, "dice">, clock: number) => ({
  z: -1.55 + 0.12 * Math.sin(clock * 0.9 + dice * 20),
  pitch: 0.05 * Math.sin(clock * 0.7 + dice * 31) + (dice - 0.5) * 0.12,
  roll: 0.07 * Math.sin(clock * 1.1 + dice * 17),
});

/** A boat somebody took, and the water behind it. `gone`: how many containers a ship does not have any more. */
function boat(
  life: Life,
  flow: Flow,
  c: Loose,
  clock: number,
  {
    colour,
    mine,
    gone,
    town,
    down = [0, 0],
  }: { colour: Rgb; mine: boolean } & Pick<Crew, "gone" | "town" | "down">,
) {
  const s = waterOf(life, flow, c);
  const { long, wide } = c.vehicle;
  /** One that draws itself. Everything else is drawn as every boat. */
  const hull = hullOf(c.vehicle.name);
  const own = { life, layer: s, car: c, town, colour, gone, clock };
  if (hull?.lost(own)) return;
  if (isSinking(c) && !hull) {
    [s.drowns, s.soot] = [true, 0.7];
    const { dice, steer, damage } = c;
    drawVehicle(lay(s, c.x, c.y, c.dir, goesDown(c)), c.vehicle, { colour, dice, steer, damage });
    s.straight();
    [s.drowns, s.soot] = [false, 0];
    bubbles(s, c, clock);
    return;
  }
  const [dx, dy] = [Math.cos(c.dir), Math.sin(c.dir)];
  if (c.vehicle.name === CRAFT.name) {
    // As those on their timetable: it is too big to roll.
    const o = s.at(c.x, c.y, dx, dy);
    o.soot = c.damage >= 100 ? 0.7 : 0;
    drawFerry(o, down, clock);
    o.soot = 0;
    return;
  }
  const under = c.h < -APART && s === life.solids;
  const floats = lying(c);
  // Its bow is under the bridge already.
  if (under) s.covered = (x, y) => flow.decks.over(x, y) !== null;
  const o = floats
    ? lay(s, c.x, c.y, c.dir, floats)
    : s.at(c.x, c.y, dx, dy, c.float?.z ?? swell(c, clock));
  const v = speedOf(c);
  if (v > 1.2 && !life.sea) wake(o, long, wide, v * 0.7, clock);
  if (hull) {
    hull.afloat(o, own);
    return;
  }
  const { dice, steer, damage } = c;
  if (damage >= 100 || !drawOffRound(o, c.vehicle.name, dice, clock)) {
    // Without a clock a boat lies there as at a pier: with its lamps out.
    drawVehicle(o, c.vehicle, { colour, dice, steer, damage, ...(mine && !c.dim && { clock }) });
  }
  o.straight();
  if (damage < 100) drawFlag(s, { ...c, name: c.vehicle.name }, clock);
  o.covered = null;
  if (!mine || c.dim || life.dark < 0.2) return;
  // Over its own deck, so you see who sits there, and two lamps on the bow that look ahead.
  life.glow(c.x, c.y, long * 1.5 + 4, [255, 226, 176, 190 * life.dark]);
  life.beams(c.x, c.y, dx, dy, long, false);
}

/** Metres that its springs press a car into the street at most. Only what lies deeper than that is below the street. */
const PRESSED = 0.05;

/** From the inside out: white, blue, and at the end the orange of any other fire. */
const NITRO: readonly Colour[] = [
  [255, 255, 255],
  [120, 206, 255],
  [66, 128, 255],
  [255, 168, 64],
];
/** Nitro burns: a long flame out of every exhaust. A bike has one of those, and anything else two. */
function drawNitro(life: Life, o: Solids, c: Loose, clock: number) {
  const back = -c.long / 2;
  const pipes = c.wide < 1.2 ? [0] : [-c.wide * 0.28, c.wide * 0.28];
  // Behind a ship as wide as a street nobody would see the flame of a car.
  const big = Math.min(8, Math.max(1, c.wide / 2.6));
  for (const [k, b] of pipes.entries()) {
    const flicker = Math.sin(clock * 47 + k * 2.3) * 0.45 + Math.sin(clock * 31 + k) * 0.3;
    const long = (2.1 + flicker) * big;
    for (let n = 3; n >= 0; n--) {
      const [far, r] = [(long * (n + 1)) / 4, (0.07 + 0.055 * (4 - n)) * big];
      const at = back - far + long / 8;
      const z = 0.42 + n * 0.02;
      const across: [number, number] = [b - r, b + r];
      o.box([at - long / 4, at + 0.1], across, [z, z + r * 1.6], NITRO[n] as Colour, PATTERN.light);
    }
  }
  const [x, y] = [c.x + Math.cos(c.dir) * (back - 1), c.y + Math.sin(c.dir) * (back - 1)];
  life.glow(x, y, 6.5 * big, [110, 180, 255, 190], c.h);
}

interface Crew {
  /** A player drives it. */
  mine: boolean;
  /** Who sits on it, which shows on a bike, and who sits behind them. */
  rider: boolean | Sitter;
  pillion: boolean | Sitter;
  /** The police drive it, with their lights on. */
  law: boolean;
  /** See `boat`. */
  gone: number;
  town: Town;
  /** Of a ferry that somebody took: how far its ramps are down. */
  down?: readonly [number, number];
}
/** Which players sit on this bike: they look the same there as on foot. */
function sittersOf(
  world: World,
  others: readonly Other[],
  c: Loose,
): Pick<Crew, "rider" | "pillion"> {
  const { hero, town, fight } = world;
  const crew = crewOf(world, others, c);
  const steers = crew.find((o) => o.state === "drive");
  const behind = crew.find((o) => o !== steers);
  const me = carOf(hero) === c && { look: lookOfMe(world), shoots: fight.leans !== null };
  const other = (o: Other | undefined) =>
    o !== undefined && { look: lookOfOther(o), shoots: o.leans === true };
  return {
    rider: hero.car === c ? me : other(steers) || town.driverOf(c) !== null,
    pillion: hero.rides === c ? me : other(behind) || town.hasPassenger(c),
  };
}

function vehicle(
  life: Life,
  flow: Flow,
  c: Loose,
  clock: number,
  { mine, rider, pillion, law, gone, town, down }: Crew,
) {
  if (bobs(c)) {
    // A container of a ship that is lost.
    const s = waterOf(life, flow, c);
    s.drowns = true;
    const lies = lay(s, c.x, c.y, c.dir, bobbing(c, clock));
    drawVehicle(lies, c.vehicle, { colour: c.colour, dice: c.dice });
    s.straight();
    s.drowns = false;
    return;
  }
  const floats = isBoat(c);
  const h = floats ? 0 : c.h;
  const s = floats ? waterOf(life, flow, c) : life.layerOf(flow, c);
  const [dx, dy] = [Math.cos(c.dir), Math.sin(c.dir)];
  const dress = {
    // A ship is too big to be black all at once.
    colour: c.damage >= 100 && !isShip(c) && !c.whole ? ([44, 38, 40] as const) : c.colour,
    dice: c.dice,
    braking: mine && c.braking,
    dim: c.dim === true,
    clock,
    steer: c.steer,
    damage: c.damage,
    arm: c.arm,
    load: c.load,
    ...{ rider, pillion },
  };
  if (c.trailer) {
    const t = c.trailer;
    drawTrailer(s.at(t.x, t.y, Math.cos(t.dir), Math.sin(t.dir), h), t.kind, dress);
  }
  if (fellIn(c)) {
    drawSunk(waterOf(life, flow, c), c, clock);
    return;
  }
  const { heft } = c;
  if (floats) boat(life, flow, c, clock, { colour: dress.colour, mine, gone, town, down });
  else if (heft) {
    const way = (x: number, y: number, z: number) => turned(heft.q, [x, y, z]);
    const floor = Math.min(0, c.h + PRESSED);
    drawVehicle(s.tilt(c.x, c.y, heft.z, buildOf(c).weight, way, floor), c.vehicle, dress);
    s.straight();
  } else drawVehicle(s.at(c.x, c.y, dx, dy, h), c.vehicle, dress);
  const shines = mine && !c.dim && !floats && (!heft || upOf(heft) > 0.6);
  if (shines) life.beams(c.x, c.y, dx, dy, c.long, c.braking, h);
  if (law) drawSiren(life, c, clock);
  if (c.flat && !floats) drawRims(s, c, clock);
  if (c.burst) drawNitro(life, s.at(c.x, c.y, dx, dy, h), c, clock);
  // Nothing smokes that somebody lifted out of the water.
  if (c.damage < 60 || isShip(c) || c.whole) return;
  // It smokes, first grey and then black, and burns before it goes.
  const burning = c.damage >= 85 && c.fuse > -1.5;
  const front = c.long * 0.32;
  const [wx, wy] = smokeGoes();
  for (let k = 0; k < 5; k++) {
    const t = (clock * 0.9 + k / 5) % 1;
    // Over a wreck it starts thin and drifts off, or it would hide the fire below it.
    const wreck = c.damage >= 100 && !burning;
    const wide = (wreck ? 0.1 : 0.3) + t * 0.9;
    const grey = burning ? 40 : wreck ? 70 + t * 40 : 110 + t * 40;
    const goes = wreck ? 0.5 + t * 2.4 : t * 1.45;
    const o = s.at(c.x + dx * front + wx * goes, c.y + dy * front + wy * goes, 1, 0, h);
    o.round(0, 0, wide, [1.2 + t * 4, 1.5 + t * 4.4], [grey, grey, grey + 6]);
  }
  if (!burning) {
    if (c.damage < 100 || c.doused) return;
    // What is left of the engine keeps on burning a little.
    const [x, y] = [c.x + dx * front, c.y + dy * front];
    flames(s.at(x, y, dx, dy, h), 0.85, 0.85, clock + c.dice * 7);
    life.glow(x, y, 5 + Math.sin(clock * 9 + c.dice * 6) * 0.4, [255, 140, 50, 120], h);
    return;
  }
  const o = s.at(c.x, c.y, dx, dy, h);
  for (let k = 0; k < 6; k++) {
    const t = (clock * 2.2 + k * 0.37) % 1;
    const [a, b] = [front - 0.9 + (k % 3) * 0.7, ((k * 7) % 5) * 0.3 - 0.6];
    o.box(
      [a, a + 0.5],
      [b, b + 0.45],
      [0.8, 1.2 + (1 - t) * 1.6],
      FIRE[k % 3] as Colour,
      PATTERN.light,
    );
  }
  life.glow(c.x, c.y, 13, [255, 140, 50, 190], h);
}

/** All of them. Who sits in a boat comes later, with the other players: see `drawCrews`. */
export function drawLoose(life: Life, others: readonly Other[], world: World, clock: number) {
  const { flow } = world;
  const [ship, off] = world.job?.ship ?? [0, 0];
  const about = ship ? world.town.numbered(ship) : null;
  if (about) UNLOADED.set(about, off);
  for (const c of world.loose) {
    // Whoever drives it, its lamps are on.
    if (isCube(world, c)) continue;
    const { town } = world;
    const law = town.hasSiren(c);
    const mine = town.driverOf(c) !== null || law;
    const gone = UNLOADED.get(c) ?? 0;
    const plain = { rider: mine, pillion: town.hasPassenger(c) };
    const sits = c.vehicle.family === "bike" ? sittersOf(world, others, c) : plain;
    const own = { mine, law, gone, town, down: town.systems.ships.rampsOf(c) };
    vehicle(life, flow, c, clock, { ...own, ...sits });
  }
}
/** The trailers that nobody pulls. */
export function drawTrailers(life: Life, world: World, clock: number) {
  const s = life.solids;
  for (const t of world.trailers) {
    if (t.sunk !== undefined) {
      drawSunkTrailer(s, t, clock);
      continue;
    }
    drawTrailer(s.at(t.x, t.y, Math.cos(t.dir), Math.sin(t.dir)), t.kind, {
      colour: [0, 0, 0],
      dice: t.dice,
    });
  }
}
