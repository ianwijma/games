/**
 * Going through walls and glass: a car into a shop, out of the front of a house, over the low wall of an upper floor or through a fence.
 * And an explosion before a front, that does the same. See docs/crime-or-die/driving-in.md. No screen.
 */
import { type Box, collide, harm, inBox, speedOf } from "../../drive/car";
import { bitesAt } from "../../play/bites";
import type { Guest } from "../../play/guest";
import { APART } from "../../play/height";
import type { Wall } from "../../play/kerb";
import type { Loose } from "../../play/loose";
import type { Nearby } from "../../play/nearby";
import { STRIP } from "../../play/nearby/close";
import type { Town } from "../../play/town";
import { isHall } from "../../shops/company";
import { frontKey, type Piece, SORTS, shutIn } from "../../shops/pieces";
import type { Rect } from "../../shops/spots";
import type { Unit } from "../../shops/unit";
import { onMapOf } from "../../shops/units";

/** From this speed on, straight at it, a car goes through the wall of an upper floor. */
const THROUGH = 9;
/** Metres per second from which a car goes in through a shop window or a door. Through a wall: see `SORTS`. */
const WEAK = 8;
/** Seconds in which two walls, or two pieces of one, are the same blow. The second takes so much of the speed: the first had the rest. */
const [ONE_BLOW, SECOND] = [0.15, 0.55];
/** Metres to the next piece of the same wall, for who drives along it. */
const ALONG = 1.9;
/** The same as `ONE_BLOW`, for this car: slower it takes longer to the next piece. */
const sameBlow = (car: Box): number => Math.max(ONE_BLOW, ALONG / Math.max(1, speedOf(car)));
type Pair = readonly [number, number];
/** Whether a spot lies in a shop, or at most so many metres from it. */
function within(u: Unit, x: number, y: number, more: number): boolean {
  const [dx, dy] = [x - u.x, y - u.y];
  const [a, b] = [dx * u.ux + dy * u.uy, dy * u.ux - dx * u.uy];
  return a > -more && a < u.wide + more && b > -more && b < u.deep + more;
}

/**
 * What of a building or a fence gives way. Nobody asks it from `step`: `crash` of the town does for each car that moves, and an explosion.
 * **Which walls are one blow is with the car,** in `broke` and `walled`, so nothing of that is kept here. A page has the same class: what
 * its own car breaks goes up by way of `tearDown`.
 */
export class DriveIn {
  /** Whether houses and offices break too. They have no inside, so for now they do not (row 373). */
  fronts = false;
  constructor(private readonly town: Town) {}

  /** Through the low wall of an upper floor, and down. Only at speed. */
  over(car: Loose, w: Wall, driver: Guest | null): boolean {
    const { town } = this;
    const probe = { ...car };
    collide(probe, w);
    if (probe.x === car.x && probe.y === car.y) return false;
    // A moment later it is still in the wall it broke.
    if (town.now - car.broke < 0.8) return true;
    const into = Math.abs(car.vy * Math.cos(w.dir) - car.vx * Math.sin(w.dir));
    if (into < THROUGH) return false;
    car.broke = town.now;
    const { x, y, h, vx, vy } = car;
    town.show({ kind: "shatter", x, y, h, vx, vy, made: "wall" });
    [car.vx, car.vy] = [vx * 0.82, vy * 0.82];
    car.damage = Math.min(84, car.damage + 9);
    if (driver) driver.shake = Math.max(driver.shake, 0.3);
    return true;
  }

  /**
   * Fast enough against the outside of something you can walk into: what the nose hits breaks, and from then on that shop is
   * open to the street (feedback 187). Everything after that goes by `ram`. See docs/crime-or-die/driving-in.md.
   */
  breakIn(car: Loose, near: Nearby, driver: Guest | null) {
    const { town } = this;
    const big = car.mass > 5000;
    /** Metres per second that it takes. A shop window, or the door, gives way sooner than a wall. */
    const weak = WEAK / (big ? 2 : 1);
    const wall =
      town.breaks === "walls" ? SORTS.wall.breaks / (big ? 2 : 1) : Number.POSITIVE_INFINITY;
    if (town.breaks === "nothing" || Math.abs(car.h) > APART) return;
    // The walls of two shops against each other are one blow (feedback 360): the first one took the speed already.
    const again = town.now - car.walled < sameBlow(car);
    const less = again ? SECOND : 1;
    if (speedOf(car) < weak * less) return;
    const { stands } = town;
    const [c, s] = [Math.cos(car.dir), Math.sin(car.dir)];
    const ahead = (Math.sign(car.vx * c + car.vy * s) || 1) * (car.long / 2 + 0.3);
    const nose = [-0.45, 0, 0.45].map((k) => {
      const aside = k * car.wide;
      return [car.x + c * ahead - s * aside, car.y + s * ahead + c * aside] as const;
    });
    /** A step further on: that is where they have to fit. */
    const v = Math.hypot(car.vx, car.vy);
    const on = nose.map(([x, y]): Pair => [x + (car.vx / v) * 1.3, y + (car.vy / v) * 1.3]);
    /** The shops they hit, with what of them breaks. At the seam between two that is both of them. */
    const opens: { u: Unit; hits: Piece[]; stone: number }[] = [];
    const lies = (u: Unit, [x, y]: Pair): Pair => {
      const [dx, dy] = [x - u.x, y - u.y];
      return [dx * u.ux + dy * u.uy, dy * u.ux - dx * u.uy];
    };
    // A safehouse lies below its building: nobody drives into it.
    const shops = near.doors.filter((u) => !u.mall?.den);
    for (const u of shops) {
      const inRoom = nose.map((p) => lies(u, p));
      const at = (r: Rect, more: number) =>
        inRoom.some(
          ([a, b]) => a > r.a0 - more && a < r.a1 + more && b > r.b0 - more && b < r.b1 + more,
        );
      if (!at({ a0: 0, a1: u.wide, b0: 0, b1: u.deep }, 0.4) || stands.isOpen(u)) continue;
      const [va, vb] = [car.vx * u.ux + car.vy * u.uy, car.vy * u.ux - car.vx * u.uy];
      const { room, pieces } = stands.roomIn(u);
      /** How fast the car goes into this one, and not along it. */
      const into = (p: Rect) => Math.abs(p.a1 - p.a0 > p.b1 - p.b0 ? vb : va);
      const steel = SORTS.gate.breaks / (big ? 2 : 1);
      const needs = (p: Piece) => (p.pane ? weak : p.gate ? steel : wall) * less;
      const hits = pieces.filter((p) => p.wall && at(p, 0.25) && into(p) >= needs(p));
      // Right through the door there is nothing to break but the door.
      const doors = room.halls?.exits ?? [{ a: room.door, b: 0, da: 0, db: -1, half: room.half }];
      const enters = doors.some(({ a, b, da, db, half }) => {
        const [w, d] = db === 0 ? [0.7, half] : [half, 0.7];
        if (-(va * da + vb * db) < weak * less) return false;
        return at({ a0: a - w, a1: a + w, b0: b - d, b1: b + d }, 0);
      });
      if (hits.length === 0 && !enters) continue;
      const stone = Math.max(0, ...hits.filter((p) => !p.pane).map(into));
      opens.push({ u, hits, stone });
    }
    if (opens.length === 0) {
      if (this.fronts && v >= wall) this.bitesInto(car, near, driver, nose, wall);
      return;
    }
    // With a storeroom that nobody gets into right behind it, a wall is as hard as that of a house.
    const inOne = (r: Rect, [a, b]: Pair) => a > r.a0 && a < r.a1 && b > r.b0 && b < r.b1;
    const walls = near.wallsAt(car.h).filter((w) => !w.piece && !w.low && !w.bar);
    /** Of a mall or a hotel only what is its own, and not the plot of a shop in it. */
    const isIn = (u: Unit, p: Pair): boolean => {
      const at = lies(u, p);
      if (!inOne({ a0: 0, a1: u.wide, b0: 0, b1: u.deep }, at)) return false;
      return !(stands.roomIn(u).room.halls?.others ?? []).some((r) => inOne(r, at));
    };
    const free = on.every((p) => {
      const u = shops.find((o) => isIn(o, p));
      if (u) {
        if (!stands.isOpen(u) && !opens.some((o) => o.u === u)) return false;
        return !shutIn(stands.roomIn(u).room).some((r) => inOne(r, lies(u, p)));
      }
      // Past the corner of a building is the street again. And a strip along the shop is a part of its wall.
      return (
        opens.some((o) => within(o.u, p[0], p[1], STRIP)) ||
        !walls.some((w) => inBox(w, p[0], p[1]))
      );
    });
    if (!free) return;
    const { vx, vy } = car;
    for (const { u, hits } of opens) {
      town.tearDown(frontKey(u), car.x, car.y, vx, vy, "wall", driver);
      town.police.crime(driver, "wreck", car.x, car.y);
      for (const p of hits) {
        const [x, y] = onMapOf(u, (p.a0 + p.a1) / 2, (p.b0 + p.b1) / 2);
        town.tearDown(p.key, x, y, vx, vy, p.kind.name, driver);
      }
    }
    const stone = Math.max(...opens.map((o) => o.stone));
    const keeps = stone > 0 ? SORTS.wall.keeps : 0.88;
    const keep = (big ? Math.sqrt(keeps) : keeps) ** (again ? 0.3 : 1);
    [car.vx, car.vy, car.broke] = [vx * keep, vy * keep, town.now];
    if (stone > 0) car.walled = town.now;
    // A wall hurts as much as when it held (row 374), and glass is next to nothing.
    if (stone > 0) car.damage = Math.min(100, car.damage + (again ? 0 : harm(stone, car.mass, 0)));
    else car.damage = Math.min(84, car.damage + (big ? 3 : 5));
    driver?.bumped((1 - keep) * 16);
    if (driver) driver.shake = Math.max(driver.shake, 0.4);
    near.look(car.x, car.y);
  }
  /** An explosion right before the front of such a building does the same. */
  private blowsOpen(x: number, y: number, reach: number, by: Guest | null) {
    const { town } = this;
    const { stands } = town;
    const near = this.fronts ? town.nearTo(x, y) : null;
    if (!near || near.doors.some((u) => within(u, x, y, 1))) return;
    for (const h of near.houses) {
      const round = (h.width + h.depth) / 2 + reach;
      if (Math.abs(h.x - x) > round || Math.abs(h.y - y) > round || stands.garages.of(h)) continue;
      for (const n of bitesAt(h, stands.blocksOf(h), [[x, y]], reach, null)) {
        if (stands.taken.has(n)) continue;
        town.tearDown(n, x, y, 0, 0, "wall", by);
        town.police.crime(by, "wreck", x, y);
      }
    }
  }
  /** The same against a building that nobody can walk into: a bite out of its front, and behind that it is solid. */
  private bitesInto(
    car: Loose,
    near: Nearby,
    driver: Guest | null,
    nose: readonly (readonly [number, number])[],
    least: number,
  ) {
    const { town } = this;
    const { stands } = town;
    // Where a shop is, that decides: see above. Well before it, or a fast car would be here first.
    const free = nose.filter(([x, y]) => !near.doors.some((u) => within(u, x, y, 1.2)));
    if (free.length < nose.length) return;
    const { vx, vy } = car;
    for (const h of near.houses) {
      const round = (h.width + h.depth) / 2 + car.long;
      if (Math.abs(h.x - car.x) > round || Math.abs(h.y - car.y) > round) continue;
      // A car park has walls of its own.
      if (stands.garages.of(h)) continue;
      const names = bitesAt(h, stands.blocksOf(h), nose, 0.45, { vx, vy, least });
      const fresh = names.filter((n) => !stands.taken.has(n));
      if (fresh.length === 0) continue;
      for (const n of fresh) town.tearDown(n, car.x, car.y, vx, vy, "wall", driver);
      town.police.crime(driver, "wreck", car.x, car.y);
      const keep = car.mass > 5000 ? 0.8 : 0.6;
      [car.vx, car.vy, car.broke] = [vx * keep, vy * keep, town.now];
      // As every other wall (row 374).
      const into = Math.abs(vy * h.ux - vx * h.uy);
      const along = Math.abs(vx * h.ux + vy * h.uy);
      car.damage = Math.min(100, car.damage + harm(Math.max(into, along), car.mass, 0));
      driver?.bumped((1 - keep) * 16);
      if (driver) driver.shake = Math.max(driver.shake, 0.4);
      near.look(car.x, car.y);
      return;
    }
  }

  /** A car against the fences. Fast enough it goes through, and otherwise it stops there. */
  ram(car: Loose, near: Nearby, driver: Guest | null, hurt: (hard: number, other: number) => void) {
    const { town } = this;
    for (const p of near.panels) {
      if (Math.abs(p.x - car.x) + Math.abs(p.y - car.y) > car.long + p.long + 2) continue;
      // Jumping, it can pass over a low one. Down in a storm drain it passes below.
      if (car.h > p.kind.high - 0.2 || car.h < -1) continue;
      const probe = { ...car };
      collide(probe, p);
      if (probe.x === car.x && probe.y === car.y) continue;
      const [c, s] = [Math.cos(p.dir), Math.sin(p.dir)];
      let into = Math.abs(car.vy * c - car.vx * s);
      if (p.piece) {
        // A table also breaks when it is hit on its short side. A fence that long has none.
        const [dx, dy] = [car.x - p.x, car.y - p.y];
        const [on, off] = [Math.abs(dx * c + dy * s), Math.abs(dy * c - dx * s)];
        if (on - p.long / 2 > off - p.wide / 2) into = Math.abs(car.vx * c + car.vy * s);
      }
      const { breaks, heavy, keeps } = p.kind;
      const big = car.mass > 5000;
      /** A wall of a building that somebody drove into. */
      const stone = Boolean(p.piece && p.kind.solid);
      // The big door of a warehouse is a door.
      const may = p.kind === SORTS.gate ? town.breaks !== "nothing" : town.breaks === "walls";
      const holds = stone && !may;
      // Two pieces of one wall at the same time are one blow. A chair right before it is not a part of it.
      const since = town.now - (stone ? car.walled : car.broke);
      const again = Boolean(p.piece) && since < (stone ? sameBlow(car) : ONE_BLOW);
      const least = (big ? breaks / 2 : breaks) * (stone && again ? SECOND : 1);
      if (holds || (heavy && !big) || into < least) {
        hurt(collide(car, p), 0);
        continue;
      }
      let keep = big ? Math.sqrt(keeps) : keeps;
      if (again) keep **= 0.3;
      if (p.piece) car.broke = town.now;
      if (stone) car.walled = town.now;
      [car.vx, car.vy] = [car.vx * keep, car.vy * keep];
      // As in `breakIn`: a wall is a crash.
      if (stone) car.damage = Math.min(100, car.damage + (again ? 0 : harm(into, car.mass, 0)));
      else car.damage = Math.min(84, car.damage + (big ? 0.3 : (1 - keeps) * 8));
      driver?.bumped((1 - keeps) * 14);
      town.tearDown(p.key, p.x, p.y, car.vx, car.vy, p.kind.name, driver);
      if (driver) driver.shake = Math.min(0.35, driver.shake + 0.1);
    }
  }
  /**
   * An explosion takes what stands round it: in the shop it was in, or of the front of a shop when it was on the street. Then
   * that is open from now on, as if somebody drove into it.
   */
  wrecks(x: number, y: number, h: number, shop: number, size: number, by: Guest | null) {
    const { town } = this;
    const { stands } = town;
    if (isHall(shop) || stands.isDen(shop) || (shop === 0 && Math.abs(h) > APART)) return;
    if (shop === 0) this.blowsOpen(x, y, Math.min(3.9, size * 0.5) * 0.65, by);
    town.blows.blast(x, y, h, shop, size, by);
  }
}
