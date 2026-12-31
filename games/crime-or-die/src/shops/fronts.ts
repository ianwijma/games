/**
 * What stands on the pavement before a shop has to fit it: tables before a restaurant, fruit before a grocer
 * and clothes before a clothes shop. The map puts them down before it is known which shop opens there, so
 * whatever does not fit is left out here, by who draws it and by who bumps into it. The same goes for a statue right before
 * the door of a hospital.
 */
import { finderOf } from "../map/finder";
import { type City, SPOT } from "../map/types";
import { civicsOf } from "./civic";
import { civicExits } from "./civicsite";
import { NIGHT } from "./games";
import type { ShopKind, ThingName } from "./kind";
import type { Unit } from "./unit";
import { onMapOf, unitsOf } from "./units";

const nights = new Set(NIGHT.map((k) => k.id));
const sells =
  (...things: ThingName[]) =>
  (k: ShopKind) =>
    k.things.some((t) => things.includes(t.thing));
const seats = sells("cafe", "booth", "linen", "grilltable", "highbar");
const eats = (k: ShopKind) => seats(k) && !nights.has(k.id);
const FITS: Partial<Record<number, (k: ShopKind) => boolean>> = {
  [SPOT.terrace]: eats,
  [SPOT.parasol]: eats,
  [SPOT.fruit]: sells("fruit"),
  [SPOT.rack]: sells("rail", "wallrail"),
  [SPOT.icecream]: (k) => k.id === "icecream" || k.id === "baskinrobbery",
};
/** Metres before a front where something belongs to it. */
const BEFORE = 5;

const isBefore = (u: Unit, x: number, y: number, more = 0): boolean => {
  const [x0, y0] = onMapOf(u, 0, 0);
  const [dx, dy] = [x - x0, y - y0];
  const [a, b] = [dx * u.ux + dy * u.uy, dy * u.ux - dx * u.uy];
  return a > -more && a < u.wide + more && b > -BEFORE && b < 0.5;
};

/** What nobody can push aside, by half of its width: before a door of a police station or a hospital it is in the way. */
const LARGE: Partial<Record<number, number>> = {
  ...{ [SPOT.statue]: 1.6, [SPOT.kiosk]: 2.4, [SPOT.fountain]: 3, [SPOT.dumpster]: 1.1 },
  ...{ [SPOT.crate]: 0.6, [SPOT.barrel]: 0.5 },
};
/** Metres before such a door that stay free, and to both sides of whoever walks out of it. */
const [CLEAR, BESIDE] = [3, 0.6];
/** Metres from the corner of such a building to the farthest thing before one of its doors. */
const FAR = 130;

/** Whether something so large stands right before a door of a public building. */
function shutsDoor(city: City, half: number, x: number, y: number): boolean {
  return civicsOf(city).some((u) => {
    const site = u.mall?.civic?.site;
    if (!site || Math.hypot(u.x - x, u.y - y) > FAR) return false;
    const [x0, y0] = onMapOf(u, 0, 0);
    const [dx, dy] = [x - x0, y - y0];
    const [a, b] = [dx * u.ux + dy * u.uy, dy * u.ux - dx * u.uy];
    return civicExits(site.plans[0] ?? [], site).some((e) => {
      const out = (a - e.a) * e.da + (b - e.b) * e.db;
      const side = Math.abs((a - e.a) * e.db - (b - e.b) * e.da);
      return side < half + BESIDE && out > -1 && out < half + CLEAR;
    });
  });
}

/** True for something before a shop, or before a front without one, that has no business there. */
export function isOutOfPlace(city: City, spot: number, x: number, y: number): boolean {
  const large = LARGE[spot];
  if (large) return shutsDoor(city, large, x, y);
  const fits = FITS[spot];
  if (!fits) return false;
  let front = false;
  for (const h of finderOf(city).housesIn(x - BEFORE, y - BEFORE, x + BEFORE, y + BEFORE)) {
    const [dx, dy] = [x - h.x, y - h.y];
    const [u, v] = [Math.abs(dx * h.ux + dy * h.uy), Math.abs(dy * h.ux - dx * h.uy)];
    if (u > h.width / 2 + BEFORE || v > h.depth / 2 + BEFORE) continue;
    const units = unitsOf(city, h);
    const own = units.find((o) => isBefore(o, x, y, 0.4));
    if (own) return !fits(own.kind);
    // A building with shops, but none is open right here.
    if (units.length > 0) front = true;
  }
  return front;
}
export const mayBeOutOfPlace = (spot: number): boolean => spot in FITS || spot in LARGE;
