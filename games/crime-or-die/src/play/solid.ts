/**
 * What stops somebody who flies through the air: walls, fences, trees, and cars that stand or drive there.
 * `solidsNear` is for the limbs of one body, and `glide` moves the spot of a whole person and lets it bounce.
 * That second one runs on the owner's device, so everybody agrees on which side of a wall they end up.
 */
import { type Box, inBox } from "../drive/car";
import { Inside } from "../shops/inside";
import type { Rect } from "../shops/layout";
import type { Company } from "./company";
import { Concourse } from "./concourse";
import { APART } from "./height";
import { boxOfKerb, type Nearby } from "./nearby";
import { CAR, THING, WALL } from "./ragdoll";
import { boxAhead } from "./shots";
import { BODY, boxesOf, boxOfCart, type Town } from "./town";

export interface Solid {
  box: Pick<Box, "x" | "y" | "dir" | "long" | "wide" | "vx" | "vy">;
  /** Heights above the street. */
  low: number;
  top: number;
  what: number;
}

/** Higher than anybody flies. */
const SKY = 99;
/** Under a car there is room for somebody who lies flat. */
const BELOW = 0.42;
const BLANK = { dir: 0, vx: 0, vy: 0 };

/** Everything within `reach` metres of a spot that is `h` metres above the street. */
export function solidsNear(
  town: Town,
  near: Nearby,
  x: number,
  y: number,
  h: number,
  reach: number,
): Solid[] {
  const out: Solid[] = [];
  /** Whether a box comes that close. Its corners count, so a long house does too. */
  const close = (b: Solid["box"]) => {
    const [ex, ey] = [x - b.x, y - b.y];
    const most = reach + (b.long + b.wide) / 2;
    if (Math.abs(ex) > most || Math.abs(ey) > most) return false;
    return inBox(b as Box, x, y, reach);
  };
  const put = (box: Solid["box"], what: number, low: number, top: number) => {
    if (close(box)) out.push({ box, what, low, top });
  };
  const level = (other: number) => Math.abs(other - h) <= APART;
  for (const w of near.walls) {
    if (w.bar || (w.h !== undefined && !level(w.h))) continue;
    put(w, WALL, -SKY, w.low ? (w.h ?? 0) + 1.1 : SKY);
  }
  for (const p of near.panels) if (Math.abs(h) < 1) put(p, THING, -1, p.kind.high);
  for (const k of near.kerbs) {
    if (!level(k.h) || Math.abs(k.x - x) + Math.abs(k.y - y) > reach + 16) continue;
    if (k.what === "car") {
      const vehicle = town.stands.vehicleAt(k);
      put(boxOfKerb(k, vehicle), CAR, k.h + BELOW, k.h + vehicle.high);
    } else if (k.round) {
      const size = { long: k.round * 1.8, wide: k.round * 1.8 };
      put({ x: k.x, y: k.y, ...BLANK, ...size }, THING, k.h, k.h + (k.what === "tree" ? 5 : 1.1));
    }
  }
  for (const c of town.loose) {
    if (!level(c.h)) continue;
    put(c, CAR, c.h + BELOW, c.h + c.vehicle.high);
    if (c.trailer) put(c.trailer, THING, c.h + BELOW, c.h + 3.4);
  }
  for (const b of town.flow.bodies) {
    if (!level(b.h) || Math.abs(b.x - x) + Math.abs(b.y - y) > b.long + reach + 4) continue;
    const top = b.h + (b.trailer ? 3.8 : (b.vehicle?.high ?? 3.4));
    for (const box of boxesOf(b)) put(box, CAR, b.h + BELOW, top);
  }
  if (Math.abs(h) < APART) {
    for (const c of near.carts) put(boxOfCart(c), THING, 0, 1.6);
    for (const t of town.trailers) put(t, THING, BELOW, 3.4);
  }
  return out;
}

/** Metres high in a shop: a counter, and everything else that stands there. */
const [COUNTER, SHELF] = [1.05, 1.3];
/** The same in a shop or a station, for somebody whose floor lies `h` metres above the street. */
export function solidsOf(place: Company, x: number, y: number, h: number, reach: number): Solid[] {
  if (place instanceof Inside) return solidsIn(place, x, y, reach);
  return place instanceof Concourse ? place.solids(x, y, h, reach) : [];
}
/** In a shop, a mall or a hotel. The walls of the building do not count there: everybody is in them. */
export function solidsIn(inside: Inside, x: number, y: number, reach: number): Solid[] {
  const { room, unit } = inside;
  const { a, b } = inside.toRoom(x, y);
  const dir = Math.atan2(unit.uy, unit.ux);
  const out: Solid[] = [];
  const put = (r: Rect, what: number, top: number, less = 0) => {
    const [a0, a1, b0, b1] = [r.a0 + less, r.a1 - less, r.b0 + less, r.b1 - less];
    if (a < a0 - reach || a > a1 + reach || b < b0 - reach || b > b1 + reach) return;
    const [mx, my] = inside.toMap((a0 + a1) / 2, (b0 + b1) / 2);
    const box = { ...BLANK, x: mx, y: my, dir, long: a1 - a0, wide: b1 - b0 };
    out.push({ box, what, low: -SKY, top });
  };
  for (const w of room.walls) if (!inside.isBroken(w)) put(w, WALL, SKY);
  for (const w of room.halls?.dark ?? []) put(w, WALL, SKY);
  for (const l of room.halls?.locks ?? []) if (!inside.isOpen(l)) put(l, WALL, SKY);
  for (const c of room.counters) put(c, THING, COUNTER);
  for (const c of room.belt?.cells ?? []) put(c, THING, COUNTER);
  // Of a table with chairs only the table is in the way, as in `Inside.push`.
  for (const t of room.things) put(t, THING, SHELF, t.thing === "cafe" ? 0.5 : 0.06);
  return out;
}

/** The spot of somebody who flies. */
export interface Flies {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
}
/** Faster than this, something drives: it is what threw them, so it never stops them. */
const DRIVES = 3;
/** What is left of their speed: straight back from it, and along it. */
const [BACK, ALONG] = [0.28, 0.72];

/**
 * Moves them on for `dt` seconds, from a floor `h` metres above the street. Against something hard they bounce.
 * Gives back how fast they ran into it, in metres per second, or 0.
 */
export function glide(town: Town, near: Nearby | null, w: Flies, h: number, dt: number): number {
  const v = Math.hypot(w.vx, w.vy);
  const goes = v * dt;
  if (!near || goes < 1e-4) {
    [w.x, w.y] = [w.x + w.vx * dt, w.y + w.vy * dt];
    return 0;
  }
  const [c, s] = [w.vx / v, w.vy / v];
  let [far, into] = [goes, null as Box | null];
  for (const { box, what, top } of solidsNear(town, near, w.x, w.y, h, goes + BODY + 0.1)) {
    if (what === CAR && Math.hypot(box.vx, box.vy) > DRIVES) continue;
    if (h + w.z + 0.4 > top) continue;
    const grown = { ...box, long: box.long + BODY * 2, wide: box.wide + BODY * 2 } as Box;
    // Who is in it already has to get out first.
    if (inBox(grown, w.x, w.y, -0.02)) continue;
    const at = boxAhead(grown, w.x, w.y, c, s);
    if (at !== null && at < far) [far, into] = [at, grown];
  }
  const on = into ? Math.max(0, far - 0.03) : goes;
  [w.x, w.y] = [w.x + c * on, w.y + s * on];
  if (!into) return 0;
  // Which side of it that is.
  const [bc, bs] = [Math.cos(into.dir), Math.sin(into.dir)];
  const [ex, ey] = [w.x - into.x, w.y - into.y];
  const [a, d] = [ex * bc + ey * bs, ey * bc - ex * bs];
  const end = into.long / 2 - Math.abs(a) < into.wide / 2 - Math.abs(d);
  const side = Math.sign(end ? a : d) || 1;
  const [nx, ny] = end ? [bc * side, bs * side] : [-bs * side, bc * side];
  const hard = -(w.vx * nx + w.vy * ny);
  if (hard <= 0) return 0;
  const [tx, ty] = [w.vx + hard * nx, w.vy + hard * ny];
  [w.vx, w.vy] = [tx * ALONG + nx * hard * BACK, ty * ALONG + ny * hard * BACK];
  return hard;
}
