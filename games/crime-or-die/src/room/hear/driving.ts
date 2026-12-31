/** What they do with a car: in and out of it, and what it runs into. */
import { hang, harm, harmAfloat } from "../../drive/car";
import { isBoat } from "../../drive/vehicles";
import { TICK } from "../clock";
import type { Handlers, Hears } from "../handler";
import { BELIEVED, REACH, SILENT } from "../reach";
import type { Visitor } from "../visitor";

const knocks: Hears<"run" | "push"> = (host, v, r) => {
  const { town } = host;
  const w = host.walker(v, r[1]);
  if (!w) return;
  if (r[0] === "run") town.runDown(w, r[2], r[3], v, r[4]);
  else town.knockDown(w, r[2], r[3], r[4]);
};

export const DRIVING = {
  in(host, v, r) {
    const { town } = host;
    const { hero } = v;
    const car = host.find(v, r[1]);
    // Somebody else was first, or it exploded: `near.car` tells them they are not in it.
    if (!car || car.damage >= 100 || town.isHeld(car)) return;
    const driver = town.driverOf(car) as Visitor | null;
    if (driver) {
      // Whoever sits beside a driver whose connection is gone can take over.
      if (hero.rides !== car || driver.silent < SILENT) return;
      driver.hero.car = null;
    } else if (hero.rides !== car && !town.hasSeat(car)) return;
    town.board(v, car);
    Object.assign(hero, { car, rides: null });
  },
  along(host, v, r) {
    const { town } = host;
    const { hero } = v;
    const car = r[1].startsWith("c:") ? host.find(v, r[1]) : null;
    // It is full, or gone: `near.along` tells them.
    if (!car || car.damage >= 100 || town.isHeld(car) || hero.car) return;
    if (town.hasSeat(car)) town.rideAlong(v, car);
  },
  off(_host, v) {
    const { hero } = v;
    hero.rides = null;
  },
  out(_host, v, r) {
    const { hero } = v;
    const { car } = hero;
    if (!car) return;
    const [, x, y, dir, vx, vy, spin, h, damage, wild] = r;
    Object.assign(car, { x, y, dir, vx, vy, spin, h, wild, idle: 0 });
    car.damage = Math.max(car.damage, damage);
    hero.car = null;
  },
  pull(host, v, r) {
    host.find(v, r[1]);
  },
  hit(host, v, r) {
    const { town } = host;
    const { hero } = v;
    const target = host.find(v, r[1]);
    const { car } = hero;
    if (!car || !target || target === car) return;
    // For a moment their car is where it was when they hit it.
    const { x, y, dir, vx, vy, spin, damage } = car;
    const [, , ax, ay, adir, avx, avy, aspin, when, ...other] = r;
    Object.assign(car, { x: ax, y: ay, dir: adir, vx: avx, vy: avy, spin: aspin });
    // And so is the other one: where they saw it. Nobody else drives it, so whoever hits it decides. What
    // cannot be true, such as a car from another street, counts as it is here.
    const [ox, oy, odir, ovx, ovy, ospin] = other;
    const free = !town.driverOf(target) && !town.isHeld(target);
    const seen = free && Math.hypot(ox - target.x, oy - target.y) < BELIEVED;
    if (seen) Object.assign(target, { x: ox, y: oy, dir: odir, vx: ovx, vy: ovy, spin: ospin });
    town.meet(car, target, () => {});
    Object.assign(car, { x, y, dir, vx, vy, spin, damage });
    if (seen) town.catchUp(target, host.time - when);
  },
  ram(host, v, r) {
    const { town } = host;
    const { hero } = v;
    const target = host.find(v, r[1]);
    const { car } = hero;
    const driver = target && (town.driverOf(target) as Visitor | null);
    if (!car || !target || !driver || driver === v) return;
    if (Math.hypot(car.x - target.x, car.y - target.y) > BELIEVED + car.long) return;
    const [, , dvx, dvy, dspin, hard] = r;
    const before = target.damage;
    const much = isBoat(car) && isBoat(target) ? harmAfloat : harm;
    target.damage = Math.min(100, before + much(hard, target.mass, car.mass));
    target.by = v;
    if (target.damage - before > 4) {
      const hit = { what: "dent", much: (target.damage - before) * 3 };
      town.harms(v, hit, target.x, target.y);
    }
    // Only their own page moves what somebody drives, so that has to hear what it did to them.
    town.events.push({ k: "ram", to: driver.id, car: car.id, dvx, dvy, dspin, hard });
  },
  shove(host, v, r) {
    const { town } = host;
    const target = host.find(v, r[1]);
    if (target && !town.driverOf(target)) town.shove(target, r[2], r[3], v);
  },
  batter(host, v, r) {
    const { town } = host;
    const { hero } = v;
    const tram = host.body(r[1].slice(2));
    if (tram?.kind !== "tram" || Math.hypot(tram.x - hero.x, tram.y - hero.y) > REACH) return;
    town.batter(tram, r[2], v, hero.x, hero.y);
  },
  run: knocks,
  push: knocks,
  drop(host, v) {
    const { town } = host;
    const { hero } = v;
    if (hero.car) town.uncouple(hero.car);
  },
  hook(host, v, r) {
    const { town } = host;
    const { hero } = v;
    const t = town.trailers.find((o) => o.id === r[1]);
    const { car } = hero;
    if (!t || !car || car.trailer) return;
    town.trailers.splice(town.trailers.indexOf(t), 1);
    hang(car, t.kind, t.dir);
  },
  jump(host, v, r) {
    const { town } = host;
    const { hero } = v;
    const seconds = r[1] / 10;
    const now = host.ticks * TICK;
    // Nobody flies while they stand on the ground: two jumps can never overlap.
    if (!hero.car || town.driverOf(hero.car) !== v || now - v.leapt < seconds * 0.8) return;
    v.leapt = now;
    v.tally.jump = Math.max(v.tally.jump, Math.round(r[1]));
    town.jumped(v, seconds);
  },
} satisfies Partial<Handlers>;
