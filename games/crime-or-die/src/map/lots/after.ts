/** What happens to the buildings when all of them stand: the tower, a job for some, a grand casino, and shops and roofs on each. */
import { DESIGNS, LANDMARK } from "../designs";
import { choosePlaces, JOBS } from "../places";
import { holds, inset, type Poly, polyAt } from "../poly";
import { AIRPORT, numberOf, ZONES, type ZoneName } from "../settings";
import { dressRoof, dressShops, type House } from "../shops";
import { heightAt } from "../terrain";
import {
  type Bridge,
  BUILDING,
  BUILDING_STRIDE,
  type Coast,
  type Place,
  ROAD,
  SPOT,
} from "../types";
import { pavementOf, type ZoneRules } from "./rules";
import type { Works } from "./works";

const CASINO = DESIGNS.findIndex((d) => d.name === "casino");
/** What a grand casino needs, in metres: its building, how much the ground may climb under it, and how high it gets. */
const GRAND = { wide: 42, deep: 36, climb: 0.5, high: 17.5 };

/** The big downtown building nearest the centre becomes the tower you can find your way by. */
export function crown(w: Works) {
  const { kinds, buildings, plan } = w;
  let best = -1;
  let bestScore = Infinity;
  for (let b = 0; b < kinds.length; b++) {
    if (w.zones[b] !== 0) continue;
    const narrow = Math.min(w.at(b, BUILDING.width), w.at(b, BUILDING.depth));
    if (narrow < 26) continue;
    const dx = w.at(b, BUILDING.x) - plan.x;
    const dy = w.at(b, BUILDING.y) - plan.y;
    const score = Math.sqrt(dx * dx + dy * dy) - narrow * 6;
    if (score < bestScore) {
      best = b;
      bestScore = score;
    }
  }
  if (best < 0 || w.variety === 0) return;
  kinds[best] = LANDMARK;
  const height = best * BUILDING_STRIDE + BUILDING.height;
  const highest = numberOf(w.settings, "downtown-floors-max") * w.tall * 3.5;
  buildings[height] = Math.max(highest * 1.1, (buildings[height] as number) * 1.2);
}

/** Banks, hospitals, stores and jumps. `jobs`: the buildings that got one, for who comes after. */
export function givePlaces(w: Works, coast: Coast, bridges: Bridge[], jobs: Set<number>): Place[] {
  const { extras, kinds } = w;
  const places = choosePlaces(
    w.settings,
    w.plan,
    coast,
    w.ground,
    bridges,
    w.candidates.filter((c) => kinds[c.building] !== LANDMARK),
    w.wards,
    extras.tracks,
    [coast.x, coast.y],
    w.dice(54),
  );
  for (const p of places) {
    if (p.kind === "jump" || p.kind === "ramp") {
      const kind = p.kind === "jump" ? SPOT.ramptruck : SPOT.dirtramp;
      extras.spot(kind, p.x, p.y, p.dx, p.dy, -(p.deep ?? 0));
    } else if (p.kind === "jetty") extras.spot(SPOT.waterdoor, p.x, p.y, p.dx, p.dy);
    else hire(w, p, jobs);
  }
  return places;
}

/** Turns a building into a bank, a hospital and so on, with its sign on the roof. */
function hire(w: Works, p: Place, jobs: Set<number>) {
  const job = JOBS[p.kind];
  // A hospital with a block of its own has its sign already.
  if (!job || w.wards.some((ward) => ward.building === p.building)) return;
  const kind = DESIGNS.findIndex((d) => d.name === job.design);
  w.kinds[p.building] = kind;
  jobs.add(p.building);
  w.buildings[p.building * BUILDING_STRIDE + BUILDING.height] = job.high;
  // Always upright, whichever way the building stands.
  w.extras.spot(SPOT[job.mark], p.x, p.y, 1, 0, job.high);
}

/**
 * The main island has a building that a grand casino fits in. When the dice gave none, the best one downtown or at the
 * beach becomes it: on a main road, and close to the middle.
 */
export function openCasino(w: Works, jobs: ReadonlySet<number>) {
  const { kinds, buildings, plan, terrain } = w;
  const fits = (b: number): boolean => {
    const [wide, deep] = [w.at(b, BUILDING.width) / 2, w.at(b, BUILDING.depth) / 2];
    if (wide * 2 < GRAND.wide || deep * 2 < GRAND.deep) return false;
    const [ux, uy] = [w.at(b, BUILDING.ux), w.at(b, BUILDING.uy)];
    const heights = [-1, 1].flatMap((s) =>
      [-1, 1].map((t) =>
        heightAt(
          terrain,
          w.at(b, BUILDING.x) + s * wide * ux - t * deep * uy,
          w.at(b, BUILDING.y) + s * wide * uy + t * deep * ux,
        ),
      ),
    );
    return Math.max(...heights) - Math.min(...heights) < GRAND.climb;
  };
  if (w.variety === 0 || kinds.some((kind, b) => kind === CASINO && fits(b))) return;
  let [best, least] = [-1, Infinity];
  for (const { building: b, x, y, zone, main } of w.candidates) {
    const wanted = DESIGNS[CASINO]?.zones[ZONES[zone] as ZoneName] ?? 0;
    if (wanted === 0 || jobs.has(b) || kinds[b] === LANDMARK) continue;
    const [dx, dy] = [x - plan.x, y - plan.y];
    const score = Math.sqrt(dx * dx + dy * dy) + (main ? 0 : 900);
    if (score < least && fits(b)) [best, least] = [b, score];
  }
  if (best < 0) return;
  kinds[best] = CASINO;
  const height = best * BUILDING_STRIDE + BUILDING.height;
  buildings[height] = Math.min(buildings[height] as number, GRAND.high);
}

/** Tables and goods before the shops, and what is on the roofs. Nothing comes on the roof of a building with a job. */
export function dressBuildings(w: Works, jobs: ReadonlySet<number>) {
  const { extras, kinds, buildings, blockOf, settings } = w;
  const shopLife = numberOf(settings, "shop-terraces") / 100;
  const roofLife = numberOf(settings, "roof-terraces") / 100;
  const roofThings = numberOf(settings, "roof-things") / 100;
  const [shopDice, roofDice] = [w.dice(46), w.dice(47)];
  let line: Poly = { x: [], y: [], tag: [] };
  let lineOf = -1;
  for (let b = 0; b < kinds.length; b++) {
    const zone = w.zones[b] as number;
    if (zone === AIRPORT) continue;
    const house: House = {
      x: w.at(b, BUILDING.x),
      y: w.at(b, BUILDING.y),
      ux: w.at(b, BUILDING.ux),
      uy: w.at(b, BUILDING.uy),
      width: w.at(b, BUILDING.width),
      depth: w.at(b, BUILDING.depth),
      height: w.at(b, BUILDING.height),
      corner: w.at(b, BUILDING.corner),
      zone,
      design: kinds[b] as number,
    };
    const garden = (w.rules[zone] as ZoneRules).garden;
    const block = blockOf[b] as number;
    if (lineOf !== block) {
      line = inset(polyAt(w.ground.blocks, block), () => 0.7);
      lineOf = block;
    }
    const kerb = line;
    const free = (px: number, py: number) => {
      if (!holds(kerb, px, py)) return false;
      // The buildings of one block come one after the other. This one is among them.
      for (const way of [-1, 1]) {
        for (let o = way < 0 ? b - 1 : b; blockOf[o] === block; o += way) {
          const its = (k: number) => buildings[o * BUILDING_STRIDE + k] as number;
          const [dx, dy] = [px - its(BUILDING.x), py - its(BUILDING.y)];
          const u = Math.abs(dx * its(BUILDING.ux) + dy * its(BUILDING.uy));
          const v = Math.abs(dy * its(BUILDING.ux) - dx * its(BUILDING.uy));
          if (u < its(BUILDING.width) / 2 - 0.3 && v < its(BUILDING.depth) / 2 - 0.3) return false;
        }
      }
      return true;
    };
    const room = pavementOf(ROAD.street, w.pavement, zone) + garden;
    dressShops(extras, house, room, shopLife, free, shopDice);
    if (!jobs.has(b)) dressRoof(extras, house, roofLife, roofThings, roofDice);
  }
}
