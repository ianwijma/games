/** What somebody who plays brings into the picture: themselves, loose cars, smoke and explosions. */
import type { Float } from "../drive/boat";
import { seatOf } from "../drive/boatseats";
import { forwards, inBox, speedOf } from "../drive/car";
import { buildOf, turned, upOf } from "../drive/heft";
import { isBoat, type Rgb } from "../drive/vehicles";
import { hashText, heightAt } from "../map/index";
import { isTank } from "../play/army";
import { isHall } from "../play/company";
import type { Concourse } from "../play/concourse";
import { APART } from "../play/height";
import { type Mess, POLE, STAIN_LIFE, WRECK_BURNS } from "../play/mess";
import { mateOf } from "../play/riders";
import { isBroken, LEAKS, timeOf } from "../play/shipwreck";
import { windowOf } from "../play/shots";
import { goesDown, isSinking } from "../play/sinking";
import { bobs, type Spills } from "../play/spills";
import { carOf, STARS, SWIMS, SWIMS_FOR } from "../play/town";
import { HELM, isShip, leftOf, SHIP, stacksOf } from "../play/vessel";
import type { Effect, Loose, World } from "../play/world";
import { GOWN, lookFor, SUIT } from "../shops/jobs";
import { OWN } from "../shops/wear";
import type { Jet } from "../traffic/brigade";
import { CRAFT } from "../traffic/ferries";
import type { Flow } from "../traffic/flow";
import { CREW, FOLK, type Look, lookOf } from "../traffic/folk";
import {
  bagOn,
  drawAim,
  drawFinds,
  drawFlame,
  drawPools,
  drawShells,
  drawShots,
  GUNS,
} from "./arms";
import { drawBlast, FIRE, flames } from "./blast";
import { wake } from "./boats";
import { drawFlag, smokeGoes } from "./breeze";
import { drawHoses } from "./burning";
import { drawCrew, STOOL } from "./crews";
import { drawDealers, isCube } from "./dealers";
import { drawDoll } from "./doll";
import { drawFerry } from "./ferry";
import { type Blow, drawPerson, gunner, type Pose } from "./folk";
import { drawGivers, drawHits, drawJob, drawTill, drawWanted, sackOn } from "./jobs";
import { drawChopper, drawLasers, drawRims, drawSiren, drawStrip } from "./law";
import type { Life } from "./life";
import { isBlack } from "./livery";
import { drawParty } from "./party";
import { drawRace } from "./races";
import { stateIn } from "./room";
import { drawOffRound } from "./rounds";
import { drawShip, LAMPS } from "./ship";
import { type Colour, PATTERN, type Solids } from "./solids";
import { bobbing, drawDeckFires, drawHalves, drawHoles, sootOf } from "./spill";
import { drawTrailer, drawVehicle, type Sitter } from "./vehicles";
import { lay, seatOn } from "./water";
import { drawWaterDoors } from "./waterdoor";

/** The character you walk around with. Bright, so you find yourself in a crowd. */
const HERO: Look = {
  kind: FOLK.find((k) => k.name === "walker") as Look["kind"],
  skin: [208, 158, 118],
  hair: [40, 30, 30],
  ...OWN,
  head: "beanie",
  item: "none",
  thing: [214, 64, 58],
  size: 1.05,
  dice: 0.5,
};

const YELLOW: Colour = [255, 224, 80];
const FOAM: Colour = [150, 176, 208];
/** The blanket of a cell. */
const BUNK: Colour = [104, 108, 122];
/** Who patches them up. */
const NURSE = lookFor("nurse", 12);

/** How many containers a ship does not have any more. They do not come back when the job about it is over. */
const UNLOADED = new WeakMap<Loose, number>();
/** Metres that a boat goes up and down on the water. */
const swell = (c: Loose, clock: number): number => 0.05 + 0.05 * Math.sin(clock * 1.6 + c.dice * 9);
/** How a boat leans and jumps. Null: it lies flat. Under a bridge they all do, because what leans is not seen through that. */
const lying = (c: Loose): Float | null => (c.float && c.h >= -APART && !isShip(c) ? c.float : null);
/** Where a boat is drawn: below a bridge you see through that bridge. */
const waterOf = (life: Life, flow: Flow, { x, y, h }: Loose): Solids =>
  h < -APART && flow.decks.over(x, y) ? life.ghost : life.solids;
/** White water round something that goes down: more and more of it, and at the end only where its middle was. */
function bubbles(s: Solids, c: Loose, clock: number) {
  const { sunk = 0 } = c;
  const o = s.at(c.x, c.y, Math.cos(c.dir), Math.sin(c.dir));
  const many = Math.min(70, Math.round(16 + c.long * 2.4));
  const reach = 1.1 - Math.max(0, sunk - 0.6) * 1.9;
  for (let k = 0; k < many; k++) {
    // Each comes up somewhere else every time.
    const turn = clock * (0.55 + (k % 7) * 0.09) + k * 0.618;
    const [t, n] = [turn % 1, Math.floor(turn)];
    const dice = (((k * 0.7549 + n * 0.5698) % 1) + 1) % 1;
    if (dice > 0.3 + sunk) continue;
    const way = (k + n * 3) * 2.39996;
    // First beside its hull, and in the end right over it.
    const off = reach * (sunk < 0.6 ? 0.96 + dice * 0.25 : Math.sqrt(dice));
    const [a, b] = [Math.cos(way) * (c.long / 2) * off, Math.sin(way) * (c.wide / 2 + 0.3) * off];
    const r = (0.04 + 0.07 * dice) * Math.sin(t * Math.PI) + 0.02;
    o.box([a - r, a + r], [b - r, b + r], [0.02, 0.04], FOAM);
  }
}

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
    spills,
    down = [0, 0],
  }: { colour: Rgb; mine: boolean } & Pick<Crew, "gone" | "spills" | "down">,
) {
  const s = waterOf(life, flow, c);
  const { long, wide } = c.vehicle;
  if (isBroken(c)) {
    drawHalves(life, s, c, { colour, gone, clock }, (half) => bubbles(s, half, clock));
    return;
  }
  if (isSinking(c) && !isShip(c)) {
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
  if (isShip(c)) {
    const open = spills.burnsFor(c) >= 0;
    o.soot = sootOf(c);
    drawShip(o, { colour, dice: c.dice, left: leftOf(stacksOf(c.dice), gone), open });
    [o.soot, o.covered] = [0, null];
    if (open) drawDeckFires(life, spills, c, clock);
    else if (c.damage >= LEAKS) drawHoles(life, c, clock);
    if (life.dark < 0.2 || c.dim || open) return;
    for (const [a, b, size] of LAMPS) {
      const [x, y] = [c.x + dx * a - dy * b, c.y + dy * a + dx * b];
      life.glow(x, y, size, [255, 226, 176, 150 * life.dark], SHIP.deck);
    }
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
/** How a boat lies on the water, also one that nothing moves yet. */
const liesNow = (c: Loose, clock: number) =>
  lying(c) ?? { z: c.float?.z ?? swell(c, clock), pitch: 0, roll: 0 };
/**
 * Metres that the deck somebody stands on is drawn higher than it counts: a big boat goes up and down on the waves, and a helipad lies
 * on top of it.
 */
function liftAt({ town }: World, x: number, y: number, h: number, clock: number): number {
  const on = town.ships.under(x, y, h);
  if (!on || isShip(on.car)) return 0;
  const [a, b] = on.toShip(x, y);
  const { deck, bump } = on.plan;
  const { z } = seatOn(on.car, liesNow(on.car as Loose, clock), [a, b, deck]);
  return z - deck + bump(a, b);
}
/** Where the floor below a seat of a boat is now. On the big ship that is the deck at the wheel. */
function floorOf(c: Loose, n: number, clock: number) {
  const { a, b, high } = isShip(c) ? { ...HELM, high: SHIP.deck + STOOL } : seatOf(c.vehicle, n);
  return seatOn(c, liesNow(c, clock), [a, b, high - STOOL]);
}
/** Whoever sits in a boat. In a car you do not see them. `n`: which seat. */
function aboard(life: Life, flow: Flow, c: Loose, n: number, look: Look, clock: number) {
  const [dx, dy] = [Math.cos(c.dir), Math.sin(c.dir)];
  const at = { ...floorOf(c, n, clock), dx, dy };
  const state = isShip(c) ? "stand" : "sit";
  drawPerson(waterOf(life, flow, c), look, { ...at, steps: 0, pace: 0, clock, state });
}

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
  spills: Spills;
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
  { mine, rider, pillion, law, gone, spills, down }: Crew,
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
    colour: c.damage >= 100 && !isShip(c) ? ([44, 38, 40] as const) : c.colour,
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
  const { heft } = c;
  if (floats) boat(life, flow, c, clock, { colour: dress.colour, mine, gone, spills, down });
  else if (heft) {
    const own = s.tilt(c.x, c.y, heft.z, buildOf(c).weight, (x, y, z) => turned(heft.q, [x, y, z]));
    drawVehicle(own, c.vehicle, dress);
    s.straight();
  } else drawVehicle(s.at(c.x, c.y, dx, dy, h), c.vehicle, dress);
  const shines = mine && !c.dim && !floats && (!heft || upOf(heft) > 0.6);
  if (shines) life.beams(c.x, c.y, dx, dy, c.long, c.braking, h);
  if (law) drawSiren(life, c, clock);
  if (c.flat && !floats) drawRims(s, c, clock);
  if (c.burst) drawNitro(life, s.at(c.x, c.y, dx, dy, h), c, clock);
  if (c.damage < 60 || isShip(c)) return;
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

/** Metres per second that somebody swims who fell off a boat, and seconds that they are below first, and at the end again. */
const [PADDLES, DIVES] = [0.9, 0.7] as const;
/** Whoever fell in the water comes up again and swims off (feedback 302). Which way and who that is follows from the splash. */
function swimmer(s: Solids, { x, y, h = 0, since, size }: Effect, now: number) {
  const old = now - since;
  if (old < DIVES) return;
  const dice = size - SWIMS;
  const way = dice * 97 + x;
  const [dx, dy] = [Math.cos(way), Math.sin(way)];
  // At the end they go under. Before that somebody could think they never moved.
  const sinks = Math.max(0, old - SWIMS_FOR + 1.6) * 0.7;
  const far = 0.6 + (old - DIVES) * PADDLES;
  const at = { x: x + dx * far, y: y + dy * far, dx, dy, z: h - sinks };
  drawPerson(s, mateOf(dice, 0), { ...at, steps: far, pace: PADDLES, clock: now, state: "swim" });
}

function small(s: Solids, e: Effect, now: number) {
  if (e.kind === "plunge" && e.size >= SWIMS) swimmer(s, e, now);
  const t = (now - e.since) / 1.6;
  const o = s.at(e.x, e.y, 1, 0, e.h ?? 0);
  if (e.kind === "money") {
    for (let k = 0; k < 6; k++) {
      const angle = k * 1.05 + e.y;
      const far = Math.min(1, t * 3) * (0.8 + (k % 3) * 0.4);
      const z = Math.max(0.05, 1.6 * Math.sin(Math.min(1, t * 2.4) * Math.PI));
      const [a, b] = [Math.cos(angle) * far, Math.sin(angle) * far];
      o.box([a - 0.22, a + 0.22], [b - 0.12, b + 0.12], [z, z + 0.05], [116, 206, 122]);
    }
  } else if (e.kind === "glass" && t < 0.5) {
    for (let k = 0; k < 8; k++) {
      const angle = k * 0.785 + e.x;
      const far = 1 + t * 5 * (0.5 + (k % 3) * 0.3);
      const [a, b] = [Math.cos(angle) * far, Math.sin(angle) * far];
      o.box(
        [a - 0.08, a + 0.08],
        [b - 0.08, b + 0.08],
        [0.1, 0.8 - t],
        [206, 230, 246],
        PATTERN.light,
      );
    }
  } else if (e.kind === "plunge" && t < 0.7) {
    for (let k = 0; k < 14; k++) {
      const angle = k * 0.449 + e.x;
      const [far, up] = [0.3 + t * (1.6 + (k % 3)), 1 + (k % 4) * 0.35];
      const high = Math.sin((t / 0.7) * Math.PI) * up;
      const [a, b, r] = [Math.cos(angle) * far, Math.sin(angle) * far, 0.12];
      o.box([a - r, a + r], [b - r, b + r], [high, high + 0.2], [206, 224, 238]);
    }
  } else if (e.kind === "shout" && t < 0.8) {
    o.box([-0.1, 0.1], [-0.9, -0.35], [2.4, 2.5], [255, 226, 90], PATTERN.light);
    o.box([-0.1, 0.1], [-0.22, -0.02], [2.4, 2.5], [255, 226, 90], PATTERN.light);
  }
}

const BLOOD: Colour = [132, 14, 24];
/** What is left of things somebody drove through. */
const DEBRIS: Record<string, Colour | undefined> = {
  plank: [178, 134, 92],
  mesh: [156, 160, 172],
  leaf: [74, 126, 66],
  paper: [214, 206, 190],
  glass: [186, 228, 240],
};

/** Further away than this nobody in a station can be seen. */
const FAR_FOLK = 60;
/** Deeper than this below the street there is only the metro. */
const TUNNEL = -7;
/** What belongs in this picture: that of one station, or that of everything on the street. */
const placeOf = (life: Life, mess: Mess): number => (life.below ? mess.place : 0);

/** Blood on the ground, pieces that fly or lie there, and who is on fire. `deep`: how high who plays stands. */
function drawMess(life: Life, flow: Flow, mess: Mess, clock: number, deep: number) {
  let s = life.solids;
  const here = placeOf(life, mess);
  for (const t of mess.stains) {
    if (t.place !== here) continue;
    s = life.layer(flow, t.x, t.y, t.h);
    // It dries up: smaller and darker.
    const old = (mess.now - t.since) / STAIN_LIFE;
    // A pool gets bigger first, quickly and then slower.
    const young = t.grows ? Math.min(1, 0.3 + 0.7 * Math.sqrt((mess.now - t.since) / t.grows)) : 1;
    const k = young * (old > 0.8 ? (1 - old) * 5 : 1);
    const [a, b] = [(t.long / 2) * k, (t.wide / 2) * k];
    const c = by(BLOOD, 1 - old * 0.45);
    if (t.wall !== undefined) {
      // Flat against the wall. What runs down begins at its top.
      const high = t.wall + t.long / 2;
      const z: [number, number] = t.grows ? [high - t.long * k, high] : [t.wall - a, t.wall + a];
      s.at(t.x, t.y, t.dx, t.dy, t.h).box([-0.04, 0.05], [-b, b], z, c);
      if (!t.grows)
        s.box([-0.04, 0.05], [-b * 1.4, b * 1.4], [t.wall - a * 0.6, t.wall + a * 0.5], c);
      continue;
    }
    s.at(t.x, t.y, t.dx, t.dy, t.h + life.floor(t.x, t.y)).box([-a, a], [-b, b], [0.03, 0.05], c);
    // Without corners, so it looks like a puddle.
    if (t.wide > 0.5) s.box([-a * 0.7, a * 0.7], [-b * 1.35, b * 1.35], [0.03, 0.05], c);
  }
  s = life.solids;
  for (const p of life.below ? [] : mess.poles) {
    const t = mess.now - p.since;
    // Slowly at first, then faster and faster.
    const part = Math.min(1, (t / POLE.falls) ** 2.2);
    const lean = (part * Math.PI) / 2;
    const [out, z] = [Math.sin(lean) * POLE.high, Math.cos(lean) * POLE.high + 0.12];
    const o = s.at(p.x, p.y, p.dx, p.dy);
    o.beam([0, 0, 0.12], [out, 0, z], 0.2, [92, 90, 104]);
    o.box([-0.2, 0.2], [-0.2, 0.2], [0, 0.35], [70, 68, 82]);
    // The light stutters while it falls, and then it is out.
    const on = t < POLE.light && Math.sin(t * 47) + Math.sin(t * 31) > (t / POLE.light) * 2 - 0.7;
    const head: Colour = on ? [255, 220, 140] : [66, 62, 74];
    o.box([out - 0.3, out + 0.3], [-0.42, 0.42], [z, z + 0.24], head, on ? PATTERN.light : 0);
    if (on)
      life.glow(p.x + p.dx * out, p.y + p.dy * out, 11, [255, 190, 100, 60 + 130 * life.dark]);
  }
  for (const b of mess.bits) {
    if (b.place !== here) continue;
    s = b.kind === "spark" ? life.roomAt(flow, b.x, b.y, b.h) : life.layer(flow, b.x, b.y, b.h);
    const down = b.wet === undefined ? 0 : (mess.now - b.wet) * 0.9;
    const under = b.h + life.floor(b.x, b.y) - down;
    const o = s.at(b.x, b.y, Math.cos(b.turn), Math.sin(b.turn), under);
    const r = b.size;
    if (b.kind === "blood") {
      o.box([-r, r], [-r / 2, r / 2], [b.z, b.z + r], BLOOD);
      continue;
    }
    const debris = DEBRIS[b.kind];
    if (debris) {
      const c = by(debris, 0.8 + b.dice * 0.35);
      const w = b.kind === "leaf" || b.kind === "paper" || b.kind === "glass" ? r : r * 0.2;
      o.box([-r, r], [-w, w], [b.z + 0.03, b.z + 0.1], c, b.kind === "mesh" ? PATTERN.lattice : 0);
      continue;
    }
    if (b.kind === "spark") {
      const hot: Colour = b.dice < 0.5 ? [255, 244, 190] : [255, 190, 80];
      o.box([-r * 2.4, r * 2.4], [-r / 2, r / 2], [b.z, b.z + r], hot, PATTERN.light);
      if (b.dice < 0.2) life.glow(b.x, b.y, 2.4, [255, 220, 140, 90]);
      continue;
    }
    const dark = 26 + b.dice * 40;
    o.drowns = down > 0;
    if (b.dice < 0.25) o.round(0, 0, r, [b.z, b.z + 0.22], [30, 28, 34]);
    else
      o.box([-r, r], [-r * 0.6, r * 0.6], [b.z, b.z + 0.12 + b.dice * 0.2], [dark, dark, dark + 8]);
    o.drowns = false;
    const left = 1 - (mess.now - b.since) / WRECK_BURNS;
    if (left <= 0 || down > 0) continue;
    flames(o, b.z + 0.1, r * (0.6 + left * 0.8), clock + b.dice * 9);
    if (b.dice > 0.5) life.glow(b.x, b.y, 4, [255, 150, 60, 110 * left]);
  }
  for (const who of mess.fires.keys()) {
    const z = who.z ?? 0;
    const h = who.h ?? who.low ?? 0;
    // Nobody burns through the ceiling.
    if (life.below ? Math.abs(h - deep) > 4 : h < TUNNEL) continue;
    const own = life.layer(flow, who.x, who.y, h);
    flames(own.at(who.x, who.y, 1, 0, h), z + 0.5, 0.75, clock);
    life.glow(who.x, who.y, 9, [255, 140, 50, 200], h);
  }
}

/** A tree on fire: flames all over its crown, black smoke, and light on the street around it. */
function burningTree(life: Life, f: World["fires"][number], clock: number) {
  const s = life.solids;
  const less = Math.min(1, f.water / 3, f.left / 4);
  for (let k = 0; k < 7; k++) {
    const [a, r] = [k * 2.4 + f.x, k === 0 ? 0 : 0.9 + (k % 3) * 0.35];
    const o = s.at(f.x + Math.cos(a) * r, f.y + Math.sin(a) * r, 1, 0, f.h);
    flames(o, f.high + (k % 2) * 0.8, (1.1 + (k % 3) * 0.3) * less, clock + k * 1.7);
  }
  for (let k = 0; k < 4; k++) {
    const t = (clock * 0.5 + k / 4) % 1;
    // It drifts off to the side, or you would not see the flames below it.
    const o = s.at(f.x + 1.6 + t * 4, f.y - 0.8 - t * 1.6, 1, 0, f.h);
    o.round(0, 0, 0.25 + t * 0.6, [6 + t * 5, 6.3 + t * 5.4], [58, 56, 62]);
  }
  life.glow(f.x, f.y, 15 + Math.sin(clock * 8 + f.y), [255, 140, 50, 200 * less]);
}

/** Water in an arc: many drops, close behind each other, and a splash where it lands. */
function water(life: Life, j: Jet, clock: number) {
  const [ex, ey] = [j.tx - j.x, j.ty - j.y];
  const far = Math.hypot(ex, ey) || 1;
  const [dx, dy] = [ex / far, ey / far];
  const o = life.solids.at(j.x, j.y, dx, dy);
  const pale: Colour = [206, 230, 246];
  // Far away it would fall apart in dashes.
  const drops = Math.max(30, Math.min(80, Math.ceil(far * 1.3)));
  for (let k = 0; k < drops; k++) {
    const t = (clock * 1.7 + k / drops) % 1;
    const wide = 0.09 + t * 0.2;
    const side = Math.sin(k * 7.3 + clock * 5) * t * 0.7;
    const z = 3.1 + Math.sin(t * Math.PI) * 1.6 - t * 2.9;
    const a = t * far;
    o.box([a - 0.4, a + 0.4], [side - wide, side + wide], [z, z + wide * 1.6], pale);
  }
  for (let k = 0; k < 8; k++) {
    const t = (clock * 2.6 + k / 8) % 1;
    const [a, b] = [far + Math.cos(k * 2.4) * t * 1.7, Math.sin(k * 2.4) * t * 1.7];
    o.box([a - 0.12, a + 0.12], [b - 0.12, b + 0.12], [0.1 + t * 0.9, 0.3 + t * 0.9], pale);
  }
}

const by = (c: Colour, k: number): Colour => [c[0] * k, c[1] * k, c[2] * k];

/** In the gown of a hospital, with bare legs (row 308). */
const inGown = (look: Look): Look => ({ ...look, top: GOWN, legs: look.skin });
/** In the orange suit of a cell (row 321). */
const inSuit = (look: Look): Look => ({ ...look, top: SUIT[0], legs: SUIT[1] });
/** White, so you see it on everybody. */
const withHelmet = (look: Look): Look => ({ ...look, head: "helmet", thing: [240, 240, 246] });
/** Whoever plays here. What they bought shows. */
function lookOfMe({ style: { top, hair, legs }, colour, gown, helmet }: World): Look {
  const wears = { top: top ?? colour ?? HERO.top, legs: legs ?? HERO.legs };
  const look: Look = { ...HERO, ...wears, hair: hair ?? HERO.hair };
  if (hair) look.head = "hair";
  if (helmet) return withHelmet(look);
  return gown === "gown" ? inGown(look) : gown === "suit" ? inSuit(look) : look;
}

/** How far their arm is with a blow or a throw. What they hold back to throw it is behind their shoulder. */
function swingOf({ fight: { blow, arm, winds, spun } }: World): Blow | null {
  if (blow) return { part: blow.t / arm.every, side: blow.side };
  // The barrels of a minigun turn already, faster and faster.
  if (spun > 0) return { part: 1 + spun * spun * 40, side: 1 };
  return winds ? { part: 0, side: 1 } : null;
}

/**
 * Somebody leans out of the window of a car and shoots that way. On a bike only their arms move, and in a boat they get up from
 * their own seat (feedback 312). `seat`: 0 is the one at the wheel.
 */
function drawLean(
  life: Life,
  world: World,
  car: Loose,
  dir: number,
  look: Look,
  arm: number,
  blow: Blow | null,
  clock: number,
  seat: number,
) {
  const { flow } = world;
  const [dx, dy] = [Math.cos(dir), Math.sin(dir)];
  if (isBoat(car)) {
    const still = { steps: 0, pace: 0, clock, state: "stand" as const };
    const at = floorOf(car, seat, clock);
    drawPerson(waterOf(life, flow, car), look, { ...at, dx, dy, ...still, arm, blow });
    if (blow) drawFlame(life, flow, world, { x: car.x, y: car.y, h: car.h, dir }, arm, clock, car);
    return;
  }
  const { x, y } = windowOf(car, dir);
  const layer = life.layer(flow, x, y, car.h);
  const id = GUNS.get(arm);
  // Out of something tall they lean out higher up.
  const up = Math.min(1.4, Math.max(0, car.vehicle.high - 1.6));
  if (car.vehicle.family === "bike") {
    if (id) gunner(layer.at(x, y, dx, dy, car.h), look, id, blow);
  } else {
    const still = { steps: 0, pace: 0, clock, state: "stand" as const, z: car.h + up };
    drawPerson(layer, look, { x, y, dx, dy, ...still, arm, blow });
  }
  const from = { x: car.x, y: car.y, h: car.h, dir };
  if (blow) drawFlame(life, flow, world, from, arm, clock, car);
}

export function drawPlay(life: Life, others: readonly Other[], world: World, clock: number) {
  const s = life.solids;
  const { hero } = world;
  const { flow } = world;
  drawMess(life, flow, world.mess, clock, hero.h);
  drawDealers(life, world, clock);
  drawWaterDoors(life, world, clock);
  drawJob(life, world, clock);
  drawGivers(life, world, clock);
  drawWanted(life, world, clock);
  drawHits(life, world, clock);
  drawRace(life, world, clock);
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
    const own = { mine, law, gone, spills: town.spills, down: town.ships.rampsOf(c) };
    vehicle(life, flow, c, clock, { ...own, ...sits });
  }
  for (const f of world.fires) if (f.tree) burningTree(life, f, clock);
  for (const j of [...flow.brigade.jets, ...(world.jet ? [world.jet] : [])]) water(life, j, clock);
  for (const t of world.trailers) {
    drawTrailer(s.at(t.x, t.y, Math.cos(t.dir), Math.sin(t.dir)), t.kind, {
      colour: [0, 0, 0],
      dice: t.dice,
    });
  }
  drawEffects(life, world);
  // Those of the elevated train can be seen from the street. The metro has a picture of its own: see `drawBelow`.
  for (const hall of world.halls) if (!hall.deep) drawHall(life, life.solids, hall, world, clock);
  drawFinds(life, flow, world, clock);
  drawPools(life, flow, world, clock);
  drawHoses(life, flow, world.town.hosesFor(world), clock);
  drawTill(life, world, clock);
  for (const o of world.town.strips) drawStrip(life, o, clock);
  drawLasers(life, world, clock);
  if (world.town.flying && !world.away) drawChopper(life, world.town.flying, clock);
  drawShells(life, flow, world, clock);
  drawShots(life, flow, world);
  // The camera stays with your car, and its lamps and windscreen say which side is the front.
  const car = carOf(hero);
  if (car) {
    const { leans, armed } = world.fight;
    if (leans === null) return;
    drawAim(life, flow, world);
    // Nobody leans out of a tank: its turret does that.
    if (isTank(car)) return;
    const seat = hero.rides ? seatOfMine(world, others, car) : 0;
    drawLean(life, world, car, leans, lookOfMe(world), armed, swingOf(world), clock, seat);
    return;
  }
  const { run } = world.machines;
  if (run) {
    // They sit in the cab. A round of light on the ground shows where the hook comes down.
    const { x, y } = world.focus();
    const o = s.at(x, y, 1, 0);
    const wide = world.machines.holds ? 2.6 : 1.6;
    for (let k = 0; k < 8; k++) {
      const way = (k / 8) * Math.PI * 2 + clock * 0.6;
      const [a, b] = [Math.cos(way) * wide, Math.sin(way) * wide];
      o.box(
        [a - 0.16, a + 0.16],
        [b - 0.16, b + 0.16],
        [0.06, 0.12],
        [255, 214, 90],
        PATTERN.light,
      );
    }
    life.glow(x, y, wide * 5, [255, 214, 120, 60 + 90 * life.dark]);
    return;
  }
  // The metro is drawn on its own.
  if (metroOf(world) === null) drawMyself(life, world, clock);
}

/** Metres up that a blast is drawn, because it began on the deck of a ship: that covers what is below it. */
const LIFTED = new WeakMap<Effect, number>();
function liftOf(e: Effect, { loose }: World): number {
  let up = LIFTED.get(e);
  if (up === undefined) {
    const on = (e.h ?? 0) < 1 && loose.some((c) => isShip(c) && inBox(c, e.x, e.y));
    up = on ? SHIP.deck : 0;
    LIFTED.set(e, up);
  }
  return up;
}
/** Bangs and small things that happen, in the picture they belong to. */
function drawEffects(life: Life, world: World) {
  const { effects, now, hero, flow } = world;
  const here = placeOf(life, world.mess);
  // A whole row of cars that explodes gets less of everything each, or a phone would not keep up.
  const young = effects.filter((e) => e.kind === "blast" && now - e.since < 4).length;
  const share = Math.min(1, 7 / Math.max(1, young));
  for (const e of effects) {
    if ((e.place ?? 0) !== here || (e.kind === "blast" && e.size < STARS)) continue;
    const wet = (e.h ?? 0) < 1 && world.mess.isSea(e.x, e.y);
    if (e.kind === "blast") {
      const up = liftOf(e, world);
      drawBlast(life, flow, up > 0 ? { ...e, h: up } : e, now, share, hero, wet);
    } else if (e.kind === "party") drawParty(life, flow, e, now, share);
    else small(life.below || life.shop?.covers(e.x, e.y) ? life.inner : life.solids, e, now);
  }
}

/** Everybody who walks through a station. */
function drawHall(life: Life, s: Solids, hall: Concourse, world: World, clock: number) {
  const { mess, hero } = world;
  const { dolls } = world.town;
  for (const p of hall.people) {
    if (p.job === "gone" || Math.hypot(p.a - hero.x, p.b - hero.y) > FAR_FOLK) continue;
    const h = hall.heightOf(p);
    // In the metro those on another floor belong to the light of that floor, or are over your head.
    const up = h - hero.h;
    if (hall.deep && up > 2.4) continue;
    const own = hall.deep && up < -2.4 ? life.low : s;
    const doll = dolls.of(p);
    const at = { x: p.a, y: p.b, dx: p.da, dy: p.db, z: h, steps: p.steps, pace: p.v };
    if (doll) drawDoll(own, p.look, doll, false, doll.asleep && !p.hurt ? clock : null);
    else {
      const state = stateIn(p);
      drawPerson(own, p.look, { ...at, state, clock, out: p.hurt, flinch: mess.flinching(p) });
    }
    if (p.burns > 0) flames(own.at(p.a, p.b, 1, 0, h), 0.3, 0.7, clock);
  }
}

/**
 * The floor of the metro whoever plays is on, with everybody there and everything that happens. In the picture of the
 * street there is nothing of it.
 */
export function drawBelow(life: Life, others: readonly Other[], world: World, clock: number) {
  const { flow, hall, hero } = world;
  life.clear();
  life.below = true;
  drawMess(life, flow, world.mess, clock, hero.h);
  drawEffects(life, world);
  for (const h of world.halls) if (h.deep) drawHall(life, life.inner, h, world, clock);
  // Officers who came down after them. Those on a deeper floor are in the light of that one.
  for (const w of hall?.deep ? world.raiders : []) {
    const up = w.low - hero.h;
    if (up > 2.4 || Math.hypot(w.x - hero.x, w.y - hero.y) > FAR_FOLK) continue;
    life.walker(flow, w, clock, flow.part(clock), false, up < -2.4 ? life.low : life.inner);
  }
  if (hall) {
    drawFinds(life, flow, world, clock);
    drawPools(life, flow, world, clock);
    drawShells(life, flow, world, clock);
    drawShots(life, flow, world);
  }
  drawMyself(life, world, clock);
  drawOthers(life, others, world, clock);
  life.below = false;
}

/** Whoever plays, when they are on their own feet or on board of something. */
function drawMyself(life: Life, world: World, clock: number) {
  const { hero, flow } = world;
  const s = life.solids;
  const sits = world.seat && !world.seat.place.stands ? "sit" : stateOf(hero);
  const state = world.tending ? "kneel" : world.arrested ? "hands" : sits;
  const pose = { x: hero.x, y: hero.y, dx: hero.dx, dy: hero.dy, steps: hero.steps, pace: hero.v };
  const look = lookOfMe(world);
  if (world.aboard) {
    // An arrow over the train or the tram they are in.
    const { level } = world.travels ?? {};
    const up = level ? level.high - heightAt(world.flow.city.terrain, hero.x, hero.y) : 0;
    const z = up + 4.8 + Math.sin(clock * 4) * 0.15;
    const own = life.below ? life.inner : s;
    arrow(own.at(hero.x, hero.y, hero.dx, hero.dy), z, YELLOW);
    return;
  }
  const { armed, blow } = world.fight;
  const hits = swingOf(world);
  const flinch = world.mess.flinching(hero);
  /** What they do with their hands: where it goes, and the fire that comes out. */
  const acts = (h: number) => {
    drawAim(life, flow, world);
    const from = blow && { x: hero.x, y: hero.y, h, dir: blow.dir };
    if (from) drawFlame(life, flow, world, from, armed, clock);
  };
  if (world.inBed) {
    const { shop, bed, mends } = world.inBed;
    const own: Colour = [...(world.style.top ?? world.colour ?? HERO.top)];
    // In a cell there is no blanket in a colour of your own.
    const blanket = world.gown === "suit" ? BUNK : own;
    const lies = world.gown === "suit" ? look : inGown(look);
    drawPerson(life.inner, lies, { ...pose, z: 0.05, clock, state: "bed", blanket });
    if (mends === null) return;
    // Somebody is busy with them.
    const [{ a, b }] = bed.outs;
    const [x, y] = shop.toMap(a, b);
    const far = Math.hypot(hero.x - x, hero.y - y) || 1;
    const [dx, dy] = [(hero.x - x) / far, (hero.y - y) / far];
    const nurse = { x, y, dx, dy, steps: 0, pace: 0, z: 0.05, clock, state: "busy" } as const;
    drawPerson(life.inner, NURSE, nurse);
    return;
  }
  if (world.inside) {
    const up = world.between?.up ?? 0;
    const hands = { arm: armed, blow: hits, flinch };
    drawPerson(life.inner, look, { ...pose, z: 0.05 + up, clock, state, ...hands });
    acts(0);
    return;
  }
  if (hero.swims && world.flow.decks.over(hero.x, hero.y)) {
    // Under a bridge you do not see them. An arrow on the deck says where they are.
    const z = 0.6 + Math.sin(clock * 4) * 0.15;
    const o = s.at(hero.x, hero.y, hero.dx, hero.dy);
    for (const b of [-1, 1]) {
      o.beam([-0.4, b * 0.45, z], [0.4, 0, z], 0.2, YELLOW, PATTERN.light, 0.1);
    }
    return;
  }
  const h = hero.h + liftAt(world, hero.x, hero.y, hero.h, clock);
  if (world.binned) {
    const layer = life.layer(flow, hero.x, hero.y, h);
    peeks(layer.at(hero.x, hero.y, hero.dx, hero.dy, h), look, clock);
    life.glow(hero.x, hero.y, 5, [255, 214, 120, 20 + 50 * life.dark], h);
    return;
  }
  const z = h + (hero.swims ? 0 : hero.z + world.above);
  const part = world.climbPart;
  const hands = { arm: hero.swims ? 0 : armed, blow: hits, flinch };
  const own: Pose = { ...pose, z, clock, state: hero.swims ? "swim" : state, ...hands };
  const how = part === null ? own : { ...own, state: "climb" as const, part };
  const doll = world.town.dolls.of(hero);
  if (doll) {
    const dizzy = doll.asleep && world.vitals.condition === "up" ? clock : null;
    drawDoll(life.layer(flow, doll.x, doll.y, doll.floor.z), look, doll, false, dizzy);
  } else {
    const layer = life.layer(flow, hero.x, hero.y, h);
    drawPerson(layer, look, how);
    const back = layer.at(hero.x, hero.y, hero.dx, hero.dy);
    if (world.hauls) sackOn(back, z, world.job?.looks);
    else if (world.flashy && !hero.swims) bagOn(back, z, clock);
  }
  acts(h);
  life.glow(hero.x, hero.y, 5, [255, 214, 120, 20 + 50 * life.dark], h);
}

/** Another player in the same city. */
export interface Other {
  id: string;
  name: string;
  colour: Colour;
  top: Colour | null;
  hair: Colour | null;
  legs: Colour | null;
  x: number;
  y: number;
  /** How high they are above the street. */
  z: number;
  h: number;
  dir: number;
  v: number;
  steps: number;
  state:
    | Pose["state"]
    | ("swim" | "drive" | "along" | "inside" | "ride" | "station" | "crane" | "down" | "help")
    | ("gown" | "bunk" | "suit" | "caught" | "plays" | "bets" | "hauls" | "bin");
  burns: boolean;
  /** From 0 to 100, and seconds left for who is down. */
  health: number;
  left: number;
  /** What is in their hands, and the blow they deal now. */
  arm: number;
  blow: Blow | null;
  /** They shot out of the window of their car a moment ago. */
  leans?: boolean;
  /** They have cash on them, and so much that everybody sees it. */
  cash?: boolean;
  flashy?: boolean;
  helmet?: boolean;
  /** The shop they are in, as a number. */
  shop: number;
  /** The number of the car they sit in, or 0. */
  car: number;
  /** They lean on the horn of the car they drive, and the number of the station on its radio. */
  horn?: boolean;
  radio?: number;
}
/** Deeper than this below the street somebody is in the metro. */
const DEEP = -3;
/** The floor of the metro whoever plays is on, in metres above the sea. Null: they are somewhere else. */
const metroOf = ({ travels }: World): number | null =>
  travels?.level?.value.startsWith("metro") ? travels.level.high : null;
/** In a shop or on a floor of a mall, and not on the street or in a station. */
const inShop = (place: number): boolean => place !== 0 && !isHall(place);
/** How high another player is, counted from the sea. */
const highOf = (world: World, o: Other) => o.h + heightAt(world.flow.city.terrain, o.x, o.y);

/** Whether whoever plays can see another player, or what they are in, from where they are. */
export function sees(world: World, o: Other): boolean {
  const { shop, hole, inside } = world;
  // A shop that somebody drove into is a part of the street.
  if (hole && o.shop === hole.id) return true;
  if (inside?.open && !inShop(o.shop) && !isHall(o.shop)) return true;
  // An elevated platform lies open: you see who is on it from the street, and the street from there.
  if (inShop(o.shop) || inShop(shop)) return o.shop === shop;
  const own = metroOf(world);
  const deep = (isHall(o.shop) || o.state === "ride") && o.h < DEEP;
  if (own === null) return !deep;
  // From one floor of the metro you do not see the next one.
  return deep && Math.abs(highOf(world, o) - own) < 2.4;
}

/**
 * How many others sit in the same tram, train or car before this one. In a tram whoever plays counts too: they
 * have an arrow there as well.
 */
export function rowOf(others: readonly Other[], o: Other, world: World): number {
  if (o.car > 0) return others.slice(0, others.indexOf(o)).filter((p) => p.car === o.car).length;
  if (o.state !== "ride") return 0;
  const same = (p: { x: number; y: number }) => Math.hypot(p.x - o.x, p.y - o.y) < 6;
  const own = world.travels?.now?.kind === "ride" && same(world.hero) ? 1 : 0;
  const before = others.slice(0, others.indexOf(o));
  return own + before.filter((p) => p.state === "ride" && same(p)).length;
}

/** Another player in a tram or a train: an arrow in their own colour. Two in one tram are above each other. */
function otherRides(s: Solids, o: Other, row: number, clock: number) {
  const z = o.h + 4.8 + row * 0.9 + Math.sin(clock * 4) * 0.15;
  arrow(s.at(o.x, o.y, Math.cos(o.dir), Math.sin(o.dir)), z, o.colour);
}
const lookOfOther = (o: Other): Look => {
  const wears = { top: o.top ?? o.colour, legs: o.legs ?? HERO.legs };
  const look: Look = { ...HERO, ...wears, hair: o.hair ?? HERO.hair };
  if (o.hair) look.head = "hair";
  if (o.helmet) return withHelmet(look);
  if (o.state === "bunk" || o.state === "suit") return inSuit(look);
  return o.state === "bed" || o.state === "gown" ? inGown(look) : look;
};
/** A ring of their own colour under them, so you find each other in a crowd. */
function ringOf(o: Solids, colour: Colour, z: number) {
  for (let k = 0; k < 8; k++) {
    const way = (k / 8) * Math.PI * 2;
    const [a, b] = [Math.cos(way) * 0.72, Math.sin(way) * 0.72];
    o.box([a - 0.14, a + 0.14], [b - 0.14, b + 0.14], [z + 0.04, z + 0.08], colour, PATTERN.light);
  }
}
const HELP: Colour = [255, 70, 66];
/** A red cross in the air over somebody who needs help. It lies flat: you look at it from above. */
function cross(o: Solids, z: number) {
  for (const [a, b] of [
    [0.62, 0.21],
    [0.21, 0.62],
  ] as const) {
    o.box([-a - 0.13, a + 0.13], [-b - 0.13, b + 0.13], [z, z + 0.05], [255, 244, 240]);
    o.box([-a, a], [-b, b], [z + 0.05, z + 0.1], HELP, PATTERN.light);
  }
}
/**
 * Somebody who hides in a big bin (feedback 356): their head and their hands, in the half that the lid leaves open. What lay in
 * there hangs over their hair, so you find yourself back. The bin itself is in `props.ts`, with the same measures.
 */
function peeks(o: Solids, { skin, hair, head, top }: Look, clock: number) {
  // Now and then they duck a bit.
  const up = Math.max(0, Math.min(1, 1.6 + 1.9 * Math.sin(clock * 0.9)));
  const z = 1.14 + 0.32 * up;
  const cover: Colour = head === "bald" ? [...skin] : [...hair];
  o.box([-0.26, 0.26], [-0.62, -0.14], [z, z + 0.2], [...skin]);
  o.box([-0.28, 0.28], [-0.46, -0.1], [z + 0.14, z + 0.3], cover);
  // Both hands on the edge.
  for (const a of [-0.56, 0.56]) {
    o.box([a - 0.12, a + 0.12], [-0.82, -0.6], [1.2, 1.36], [...top]);
    o.box([a - 0.1, a + 0.1], [-0.7, -0.52], [1.3, 1.42], [...skin]);
  }
  // Eyes that look round, wide open.
  const look = Math.sin(clock * 1.7) * 0.05;
  for (const a of [-0.13, 0.13]) {
    const wide = up > 0.35 ? 0.11 : 0.03;
    o.box([a - 0.11, a + 0.11], [-0.6, -0.6 + wide * 1.7], [z + 0.2, z + 0.24], [250, 250, 244]);
    if (up <= 0.35) continue;
    const [p0, p1] = [a - 0.05 + look, a + 0.05 + look];
    o.box([p0, p1], [-0.58, -0.47], [z + 0.24, z + 0.27], [24, 20, 30]);
  }
  // The skin of a banana.
  const peel: Colour = [250, 214, 70];
  o.box([-0.07, 0.07], [-0.36, -0.22], [z + 0.3, z + 0.38], peel);
  for (const [a0, a1, b0, b1] of [
    [-0.32, -0.05, -0.34, -0.25],
    [0.05, 0.32, -0.33, -0.24],
    [-0.05, 0.05, -0.26, -0.04],
  ] as const) {
    o.box([a0, a1], [b0, b1], [z + 0.29, z + 0.34], peel);
  }
}
/** How somebody on foot stands there, for who sees them from outside. */
const standOf = (o: Other): Pose["state"] => {
  if (o.state === "down") return "lie";
  if (o.state === "help") return "kneel";
  if (o.state === "bed" || o.state === "bunk") return "bed";
  if (o.state === "caught") return "hands";
  if (o.state === "plays") return "sit";
  const plain = o.state !== "station" && o.state !== "hauls";
  if (o.shop === 0 && plain) return o.state as Pose["state"];
  return o.v > 5.5 ? "run" : o.v > 0.2 ? "walk" : "stand";
};
function arrow(o: Solids, z: number, colour: Colour) {
  for (const b of [-1, 1]) {
    o.beam([-0.9, b * 0.9, z], [0.8, 0, z], 0.36, colour, PATTERN.light, 0.12);
  }
}

/** The other players in this car or boat. */
const crewOf = ({ town }: World, others: readonly Other[], c: Loose): Other[] =>
  others.filter((o) => o.car > 0 && town.numbered(o.car) === c);
/** The seat of whoever plays here and does not steer: behind the wheel and the others who came along. */
const seatOfMine = (world: World, others: readonly Other[], c: Loose): number =>
  crewOf(world, others, c).filter((o) => o.state !== "drive").length + 1;

/** Everybody who sits in a boat, whoever plays here too. The first place is for who steers. */
function drawCrews(life: Life, others: readonly Other[], world: World, clock: number) {
  const { hero, flow, town, fight } = world;
  for (const [id, many] of world.job?.raids ?? []) {
    const c = town.numbered(id);
    if (!c) continue;
    for (let k = 0; k < many; k++) aboard(life, flow, c, k, lookOf(CREW.courier, id + k), clock);
  }
  for (const c of world.loose) {
    if (!isBoat(c) || c.damage >= 100) continue;
    if (town.crewed(c)) {
      const kind = isBlack(c.colour) ? CREW.agent : CREW.officer;
      for (const k of [0, 1]) aboard(life, flow, c, k, lookOf(kind, c.id + k), clock);
      continue;
    }
    const own = carOf(hero) === c;
    const crew = crewOf(world, others, c);
    const steers = crew.find((o) => o.state === "drive");
    // Nobody who plays has the wheel, so somebody of the game can have it. The big ship shows its own crew.
    const theirs = c.driven && !steers && hero.car !== c;
    if ((theirs || (c.mates ?? 0) > 0) && !isShip(c)) {
      const who = { dice: c.dice, clock, steers: theirs, mates: c.mates ?? 0 };
      drawCrew(waterOf(life, flow, c), c, c.vehicle, who, liesNow(c, clock));
    }
    if (steers && !steers.leans) aboard(life, flow, c, 0, lookOfOther(steers), clock);
    if (own && hero.car === c && fight.leans === null) {
      aboard(life, flow, c, 0, lookOfMe(world), clock);
    }
    crew
      .filter((o) => o !== steers)
      .forEach((o, k) => {
        if (!o.leans) aboard(life, flow, c, k + 1, lookOfOther(o), clock);
      });
    if (own && hero.rides === c && fight.leans === null) {
      aboard(life, flow, c, seatOfMine(world, others, c), lookOfMe(world), clock);
    }
  }
}

export function drawOthers(life: Life, others: readonly Other[], world: World, clock: number) {
  const { flow } = world;
  // Down in the metro they are in a picture of their own: see `drawBelow`.
  if (metroOf(world) !== null && !life.below) return;
  if (!life.below) drawCrews(life, others, world, clock);
  for (const o of others) {
    // In a car you see the car, until they lean out of it to shoot. And in a crane you see its hook.
    if (o.state === "drive" || o.state === "along") {
      const car = o.leans && !life.below && world.town.numbered(o.car);
      if (car && !isTank(car)) {
        const crew = crewOf(world, others, car).filter((p) => p.state !== "drive");
        const seat = o.state === "drive" ? 0 : crew.indexOf(o) + 1;
        drawLean(life, world, car, o.dir, lookOfOther(o), o.arm, o.blow, clock, seat);
      }
      continue;
    }
    if (o.state === "crane") continue;
    if (!sees(world, o)) continue;
    const look = lookOfOther(o);
    if (o.state === "ride") {
      otherRides(life.below ? life.inner : life.solids, o, rowOf(others, o, world), clock);
      continue;
    }
    const [dx, dy] = [Math.cos(o.dir), Math.sin(o.dir)];
    const hands = { arm: o.arm, blow: o.blow, flinch: world.mess.flinching(o) };
    const pose = { x: o.x, y: o.y, dx, dy, steps: o.steps, pace: o.v, clock, ...hands };
    const state = standOf(o);
    /** Up and down a bit, so it stands out. */
    const over = 2.3 + Math.sin(clock * 3) * 0.12;
    if (inShop(o.shop)) {
      const limp = world.town.dolls.of(o);
      if (limp) drawDoll(life.inner, look, limp, false, null);
      else {
        const blanket = o.state === "bunk" ? BUNK : (o.top ?? o.colour);
        drawPerson(life.inner, look, { ...pose, z: 0.05, state, blanket });
      }
      if (o.blow) drawFlame(life, flow, world, { ...o, h: 0 }, o.arm, clock);
      if (o.burns) flames(life.inner.at(o.x, o.y, 1, 0), 0.5, 0.75, clock);
      if (o.state === "down") cross(life.inner.at(o.x, o.y), over);
      continue;
    }
    const swims = o.state === "swim";
    if (swims && flow.decks.over(o.x, o.y)) continue;
    const h = o.h + liftAt(world, o.x, o.y, o.h, clock);
    const layer = life.layer(flow, o.x, o.y, h);
    if (o.state === "bin") {
      peeks(layer.at(o.x, o.y, dx, dy, h), look, clock);
      ringOf(layer.at(o.x, o.y, 1, 0, h), o.colour, 1.42);
      continue;
    }
    const doll = world.town.dolls.of(o);
    if (doll) drawDoll(layer, look, doll, false, null);
    else drawPerson(layer, look, { ...pose, z: h + (swims ? 0 : o.z), state, part: 0.5 });
    const hauls = o.state === "hauls" && !doll;
    if (hauls) sackOn(layer.at(o.x, o.y, dx, dy), h, world.job?.looks);
    else if (o.flashy && !doll && !swims) bagOn(layer.at(o.x, o.y, dx, dy), h + o.z, clock);
    if (o.blow) drawFlame(life, flow, world, { ...o, h }, o.arm, clock);
    if (o.state === "down") {
      cross(layer.at(o.x, o.y, 1, 0, h), over);
      life.glow(o.x, o.y, 9, [255, 60, 56, 110 + 50 * Math.sin(clock * 3)], h);
    }
    if (o.burns) flames(layer.at(o.x, o.y, 1, 0, h), o.z + 0.5, 0.75, clock);
    if (!swims) ringOf(layer.at(o.x, o.y, 1, 0, h), o.colour, 0);
  }
}

function stateOf({ z, vz, down, v, vx, vy, flails }: World["hero"]) {
  // As long as they go fast over the ground they roll, or slide on when they were thrown out of a car.
  if (z > 0 || vz > 0 || (down > 0 && Math.hypot(vx, vy) > 2)) return flails ? "flail" : "fly";
  if (down > 0) return "lie";
  return v > 5.5 ? "run" : v > 0.2 ? "walk" : "stand";
}

/**
 * Metres on the short side of the screen while you drive: standing still, and how many more at full speed. That is 200 km/h, and
 * with nitro it goes a bit further still (feedback 324). In between it goes up evenly: at 100 km/h you see one and a half times as far.
 */
const [STANDS, FASTER, FAST, FASTEST] = [44, 44, 200 / 3.6, 1.25] as const;
export const reachAt = (speed: number) => STANDS + Math.min(FASTEST, speed / FAST) * FASTER;
/** Something long starts further out already, and further than this a phone has too much to draw. */
const FURTHEST = 104;

/**
 * A ship that burns or explodes close by: then you see all of it, and which way to swim (feedback 318). On its own deck a bit less, or
 * you would not find the way between the fires. How far that is, how close it has to be, and seconds after the bang.
 */
const [WHOLE, ON_DECK, CLOSE_BY, AFTER] = [78, 46, 125, 22] as const;
function showOf({ hero, loose, town, away }: World): number {
  if (away) return 0;
  const near = (c: Loose) => Math.hypot(c.x - hero.x, c.y - hero.y) < CLOSE_BY;
  const lost = (c: Loose) => isShip(c) && town.spills.burnsFor(c) >= 0 && timeOf(c) < AFTER;
  if (!loose.some((c) => lost(c) && near(c))) return 0;
  return hero.h > SHIP.deck - 1.5 && !carOf(hero) ? ON_DECK : WHOLE;
}
/** How many metres belong on the short side of the screen: closer on foot, further when you go fast. */
export const reachOf = (world: World): number => Math.max(usualReach(world), showOf(world));
function usualReach(world: World): number {
  const car = carOf(world.hero);
  const going = world.travels?.now;
  if (going) return going.kind === "ride" ? 46 : 22;
  // Over the table they play at.
  if (world.seat) return 12;
  if (world.inside) {
    // Close, but a big shop still shows a few of its aisles.
    const { wide, deep, mall } = world.inside.unit;
    // In a big bank the tellers are eleven metres from the door. You see them as soon as you come in.
    if (mall?.bank || mall?.civic || mall?.warehouse || mall?.den) return 26;
    if (mall) return 24;
    return Math.min(26, Math.max(18, Math.max(wide, deep) * 1.2));
  }
  // From the cab of a crane you look out over the whole place.
  if (world.machines.run) return 48;
  if (!car) return 20;
  // A hundred metres of ship, and some water before it.
  if (isShip(car)) return 96;
  const long = car.long > 30 ? 1.5 : car.long > 12 ? 1.25 : car.long > 6.9 ? 1.15 : 1;
  const big = car.trailer ? 1.35 : isBoat(car) || long < 1.2 ? long : 1.15;
  return Math.min(FURTHEST, reachAt(speedOf(car)) * big);
}
export const isBack = (world: World): boolean => {
  const { car } = world.hero;
  return car !== null && forwards(car) < -0.5;
};
