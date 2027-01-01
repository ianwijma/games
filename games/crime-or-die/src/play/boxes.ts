/** What drives in the traffic or stands on the street, as boxes to bump into. */
import type { Box } from "../drive/car";
import { vehicleOf } from "../drive/vehicles";
import { type Cart, cartSize } from "../shops/carts";
import type { Hauler } from "../traffic/atwork";
import type { Body } from "../traffic/body";
import type { Rounder } from "../traffic/rounds";
import { TRUCK_RAMP } from "./height";
import type { Loose } from "./loose";

export const TRACTOR = vehicleOf("clodhopper");

export const boxOfTractor = (r: Rounder): Box => ({
  x: r.x,
  y: r.y,
  dir: Math.atan2(r.dy, r.dx),
  vx: 0,
  vy: 0,
  spin: 0,
  long: TRACTOR.long,
  wide: TRACTOR.wide,
  mass: 5000,
});

/** A yard vehicle, and its trailer. */
export function boxesOfHauler(h: Hauler): Box[] {
  const { long, wide } = vehicleOf(h.vehicle);
  const still = { vx: 0, vy: 0, spin: 0 };
  const own = { x: h.x, y: h.y, dir: Math.atan2(h.dy, h.dx), ...still, long, wide, mass: 6000 };
  const t = h.trailer;
  if (!t) return [own];
  const dir = Math.atan2(t.dy, t.dx);
  return [own, { x: t.x, y: t.y, dir, ...still, long: 12.2, wide: 2.5, mass: 9000 }];
}

/** One body of the traffic as boxes, one per car of a tram. */
export function boxesOf(b: Body): Box[] {
  const parts = b.kind === "tram" ? 3 : b.trailer ? 2 : 1;
  const spot = { x: 0, y: 0 };
  return Array.from({ length: parts }, (_, k): Box => {
    const long = b.long / parts;
    const s = b.s - b.long / 2 + (k + 0.5) * long;
    b.locate(s - long * 0.3, spot);
    const [px, py] = [spot.x, spot.y];
    b.locate(s + long * 0.3, spot);
    const dir = Math.atan2(spot.y - py, spot.x - px);
    const [vx, vy] = [Math.cos(dir) * b.v, Math.sin(dir) * b.v];
    const [x, y] = [(px + spot.x) / 2, (py + spot.y) / 2];
    return { x, y, dir, vx, vy, spin: 0, long, wide: b.wide, mass: 1500 * parts };
  });
}

/** Whether somebody comes up the ramp of a truck, or stands on it already. Then the truck is no wall. */
export function onRampOf(o: Loose | Body, x: number, y: number, h: number): boolean {
  if (o.vehicle?.name !== "ramptruck") return false;
  const [dx, dy] = "dir" in o ? [Math.cos(o.dir), Math.sin(o.dir)] : [o.dx, o.dy];
  const [ex, ey] = [x - o.x, y - o.y];
  const [a, b] = [ex * dx + ey * dy, ey * dx - ex * dy];
  if (h > 0.2) return a < TRUCK_RAMP.a1 + 3.5;
  return a < TRUCK_RAMP.a0 + 1.5 && Math.abs(b) < TRUCK_RAMP.half - 0.3;
}

export const boxOfCart = (c: Cart): Box => {
  const [long, wide] = cartSize(c.vendor);
  const dir = Math.atan2(c.dy, c.dx);
  return { x: c.x, y: c.y, dir, long, wide, vx: 0, vy: 0, spin: 0, mass: 0 };
};
