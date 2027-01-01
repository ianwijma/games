/**
 * What the vehicle that they are in does besides driving: the button for it, the water of a fire engine, and the arm of a digger. Cranes
 * and forks: `features/docks/player.ts`. No screen.
 */
import { inBox, STEP } from "../../drive/car";
import type { Jet } from "../../traffic/brigade";
import { APART } from "../height";
import type { Loose } from "../loose";
import { Part } from "../part";
import type { Wish } from "../world";

export class Special extends Part {
  /** The water of their own cannon, when they shoot with it. */
  jet: Jet | null = null;
  /** What the vehicle they are in can do besides driving. */
  special(): string | null {
    const { car } = this.me.hero;
    if (this.me.machines.run) return this.me.machines.holds ? "Let go" : null;
    if (!car) return null;
    const { name } = car.vehicle;
    // With the cheat everything has it. What the machine itself does still happens too.
    if (this.me.bottles.wild) return "Nitro";
    if (name === "fire-engine") return "Water";
    const { nitro } = this.me;
    if (nitro) return nitro.burns || nitro.wait === 0 ? "Nitro" : `Nitro in ${nitro.wait}`;
    return name === "moleclaw" ? "Swing" : this.me.machines.liftOf(car);
  }

  private wasSpecial = false;
  /** The button for what a machine does, once for every push. */
  act(wish: Wish) {
    const { machines, hero } = this.me;
    const pushed = wish.special === true && !this.wasSpecial;
    this.wasSpecial = wish.special === true;
    this.me.jet = null;
    if (machines.run) {
      if (pushed) machines.letGo();
      return;
    }
    if (!hero.car) {
      machines.letGo();
      return;
    }
    if (pushed) this.me.bottles.boosts();
    if (pushed && machines.liftOf(hero.car)) machines.lift(hero.car);
    machines.follow(hero.car);
    if (hero.car.vehicle.name === "moleclaw") this.swing(hero.car, pushed);
    const cannon = hero.car.vehicle.name === "fire-engine" && hero.car.damage < 100;
    if (wish.special && cannon) this.me.jet = this.me.town.systems.fire.spray(hero.car);
  }

  /** The arm of a digger goes round once and takes along whatever stands there. */
  private swing(car: Loose, pushed: boolean) {
    if (car.arm === undefined) {
      if (!pushed || car.damage >= 100) return;
      car.arm = 0;
    }
    const before = car.arm;
    car.arm += 4.6 * STEP;
    if (car.arm >= Math.PI * 2) {
      car.arm = undefined;
      return;
    }
    // Every tenth of a turn is close enough for something as wide as a bucket.
    if (Math.floor(before * 5) === Math.floor(car.arm * 5)) return;
    const { town } = this.me;
    const [c, s] = [Math.cos(car.dir + car.arm), Math.sin(car.dir + car.arm)];
    const [vx, vy] = [-s * 13, c * 13];
    for (const out of [3.2, 5]) {
      const [x, y] = [car.x + c * out, car.y + s * out];
      for (const w of this.me.flow.people.walkers) {
        if (Math.hypot(w.x - x, w.y - y) > 1.3 || Math.abs(w.low - car.h) > APART) continue;
        town.knockDown(w, vx, vy, false);
      }
      for (const k of this.me.near.kerbs) {
        const far = Math.hypot(k.x - x, k.y - y);
        if (far > 3.4 || Math.abs(k.h - car.h) > APART) continue;
        if (k.what === "car") town.unpark(k);
        else if (k.what === "loose" && far < 1.5) town.smash(k, vx, vy);
      }
      for (const b of [...this.me.flow.bodies]) {
        if (Math.abs(b.h - car.h) > APART) continue;
        if (b.vehicle && b.kind !== "tram" && Math.hypot(b.x - x, b.y - y) < b.long / 2 + 1) {
          town.outOfTraffic(b);
        }
      }
      for (const o of this.me.loose) {
        if (o === car || Math.abs(o.h - car.h) > APART || !inBox(o, x, y, 0.8)) continue;
        town.shove(o, vx, vy, this.me);
        town.flash("glass", x, y);
        this.me.shake = Math.max(this.me.shake, 0.16);
      }
    }
  }
}
