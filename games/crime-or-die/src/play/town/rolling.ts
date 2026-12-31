/**
 * Coming down and rolling out: how hard a car lands, one that has weight on its springs or on its roof, and one with nobody at the wheel,
 * until it stands still or somebody has to tidy it up. How the springs work is in `drive/heft.ts`. No screen.
 */
import { HANDS_OFF, STEP, collide, drive, harm, speedOf, type Box } from "../../drive/car";
import { isGliding } from "../../drive/drift";
import { giveHeft, hasHeft, heave, isSettled } from "../../drive/heft";
import { isBoat } from "../../drive/vehicles";
import { APART } from "../height";
import type { Loose } from "../loose";
import { CLOSE } from "../nearby";
import { fellIn, isSinking } from "../sinking";
import { bobs } from "../spills";
import { isShip } from "../vessel";
import type { Town } from "../town";



  /** Follows the ground, falls and comes down. The springs take most of a landing. */
  export function land(town: Town, car: Loose, fx: number, fy: number) {
    const hard = town.floors.settle(car, fx, fy);
    if (car.trailer) Object.assign(car.trailer, { h: car.h });
    lands(town, car, hard);
  }
  /**
   * One step of a car that has weight: over the ground as `go` says, and otherwise through the air or over its
   * roof. `steers`: which way whoever sits in it rolls it back.
   */
  export function heaves(town: Town, car: Loose, go: () => void, steers = 0) {
    const f = car.heft ?? giveHeft(car);
    const { landed, hit } = heave(car, f, (x, y, h) => town.floors.at(x, y, h), go, steers);
    lands(town, car, landed);
    if (hit < 3) return;
    // Its roof, its side or a bumper on the street.
    const driver = town.driverOf(car);
    driver?.bumped(hit);
    car.damage = Math.min(100, car.damage + harm(hit * 0.8, car.mass, 0) * 0.5);
    if (driver) driver.shake = Math.max(driver.shake, Math.min(0.5, hit * 0.05));
    if (hit > 5) town.flash("glass", car.x, car.y);
    town.grinds(car);
  }
  /** Sparks where it scrapes. Only for who looks. */
  export function grinds(town: Town, car: Loose) {
    town.mess.ping(car.x, car.y, car.h);
    town.mess.noise("scrape", car.x, car.y, 1, car.h);
  }
  function lands(town: Town, car: Loose, hard: number) {
    if (hard < 5) return;
    const driver = town.driverOf(car);
    if (hard > 6 && !driver) town.crush(car, hard);
    // From as high as a crane nothing drives on.
    const deep = hard > 9 ? (hard - 9) ** 1.5 * 5 : 0;
    car.damage = Math.min(100, car.damage + harm(hard * 0.8, car.mass, 0) * 0.5 + deep);
    if (driver) driver.shake = Math.max(driver.shake, Math.min(0.5, hard * 0.03));
  }

  /** Somebody else drives it, but it was hit a moment ago and moves by itself on this page. */
  export function reels(town: Town, _car: Loose): boolean {
    return false;
  }
  /** A car nobody sits in: it rolls out, and slides when it was pushed sideways. */
  export function roll(town: Town, car: Loose) {
    car.idle += STEP;
    const { guest, far } = town.closest(car.x, car.y) ?? { guest: null, far: Infinity };
    if (far > 260 && car.idle > 20 && !town.stays(car)) {
      town.remove(car);
      return;
    }
    if (bobs(car)) {
      town.drifts(car);
      return;
    }
    if (fellIn(car)) {
      town.depths.floats(car);
      return;
    }
    if (isBoat(car)) {
      // A wreck explodes first, and then it goes under.
      if (isSinking(car)) town.goesUnder(car);
      if (isShip(car) ? speedOf(car) > 0.05 || Math.abs(car.spin) > 0.02 : isGliding(car)) {
        town.sails(car, HANDS_OFF);
      } else if (isShip(car)) [car.vx, car.vy, car.spin] = [0, 0, 0];
      else town.drifts(car);
      return;
    }
    const flies = town.floors.flies(car);
    // What falls straight down stands still too, until it lands.
    const falls = car.vh < -0.5;
    const quiet = speedOf(car) < 0.05 && Math.abs(car.spin) < 0.02;
    if (quiet && isSettled(car)) car.heft = null;
    // On its roof it has no wheels on the ground, but it does lie still.
    if (quiet && (car.heft ? car.heft.still > 0.6 : !flies && !falls)) {
      [car.vx, car.vy, car.spin] = [0, 0, 0];
      return;
    }
    if (car.heft || (flies && hasHeft(car))) town.heave(car, () => town.slide(car, 7));
    else {
      const from = { x: car.x, y: car.y };
      town.slide(car, flies ? 0 : 7);
      if (car.trailer) drive(car, HANDS_OFF, 1);
      town.land(car, from.x, from.y);
    }
    if (car.wild && speedOf(car) < 3) car.wild = false;
    if (guest && far < CLOSE) {
      // With nobody at the wheel it runs into everything.
      if (car.wild) town.crash(car);
      for (const w of guest.near.wallsAt(car.h)) {
        car.damage = Math.min(100, car.damage + harm(collide(car, w), car.mass, 0));
      }
      for (const o of town.loose) {
        if (o === car || town.driverOf(o) || town.isHeld(o)) continue;
        // What comes down from high up lands on it, instead of pushing it aside.
        if (car.vh < -5 || o.vh < -5) continue;
        if (Math.abs(o.h - car.h) < APART) collide(car, o);
      }
    }
  }

  /** Friction of something that lies or stands on its tyres. */
  export function slide(town: Town, b: Box, slow: number) {
    const [c, s] = [Math.cos(b.dir), Math.sin(b.dir)];
    let [u, v] = [b.vx * c + b.vy * s, b.vy * c - b.vx * s];
    const less = (much: number, by: number) =>
      Math.abs(much) < by ? 0 : much - Math.sign(much) * by;
    u = less(u, slow * 0.5 * STEP);
    v = less(v, slow * 2 * town.grip * STEP);
    [b.vx, b.vy] = [u * c - v * s, u * s + v * c];
    b.spin = less(b.spin * Math.exp(-1.6 * STEP), 1.5 * STEP);
    b.x += b.vx * STEP;
    b.y += b.vy * STEP;
    b.dir += b.spin * STEP;
  }
