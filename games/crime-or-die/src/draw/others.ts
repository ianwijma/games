/** The other players: whom of them you see from where you are, and how they stand there. */
import { heightAt } from "../map/terrain";
import { isTank } from "../play/army";
import type { World } from "../play/world";
import { isHall } from "../shops/company";
import { liftAt } from "./afloat";
import { drawFlame } from "./arms";
import { flames } from "./blast";
import { drawDoll } from "./doll";
import { bagOn } from "./duffel";
import { drawPerson } from "./folk";
import type { Pose } from "./folk/pose";
import type { Life } from "./life";
import { BUNK, lookOfOther } from "./looks";
import { arrow, cross, peeks, ringOf } from "./marks";
import type { Other } from "./other";
import { sackOn } from "./sack";
import { crewOf, drawCrews, drawLean } from "./seats";
import type { Solids } from "./solids";

/** Deeper than this below the street somebody is in the metro. */
const DEEP = -3;
/** The floor of the metro whoever plays is on, in metres above the sea. Null: they are somewhere else. */
export const metroOf = ({ travels }: World): number | null =>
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
      const limp = world.town.systems.ragdolls.of(o);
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
    const doll = world.town.systems.ragdolls.of(o);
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
