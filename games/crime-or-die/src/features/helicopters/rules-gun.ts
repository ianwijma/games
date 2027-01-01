/**
 * The gun of the attack helicopter that the army sends (feedback 231). Its bullets come down on one spot in the street. That
 * spot goes after whom it sees, a bit slower than somebody runs: first only red, so they know, and then a burst. Whoever keeps
 * running stays ahead of it, and under a roof or a tree it does nothing. The helicopter of the police has no gun. Every number
 * is a first guess, to be tuned by playing. See docs/crime-or-die/army.md. No screen.
 */
import { carOf, type Guest } from "../../play/guest";
import type { Headquarters } from "../../play/headquarters";
import type { Flying } from "./types";

/** Seconds that the spot is only red, that a burst lasts, and from there to the next time. */
export const [AIMS, BURST, RESTS] = [0.9, 1.6, 3.4] as const;
/** Metres per second of the spot: after somebody on foot, who runs 7, and after a car. */
export const [AFTER_FOOT, AFTER_CAR] = [6, 17] as const;
/** Metres from who it is after to where the spot begins: on the side of the helicopter. */
const BEGINS = 4.5;
/** Seconds between two bullets, and metres from the middle of the spot that they land. */
const [EVERY, WIDE] = [0.12, 0.8];
/** Metres from a bullet that it still hits somebody. */
export const TOUCH = 0.9;
/** What one bullet costs somebody of their 100, and a car. */
export const [HURTS, DENTS] = [3, 3] as const;

export class Gunship {
  /** Seconds of what it does now, and until the next bullet. */
  private t = RESTS / 2;
  private bullet = 0;
  constructor(private readonly police: Pick<Headquarters, "town" | "dice">) {}

  /** Every step. `who`: whom it sees now, or null. */
  tick(own: Flying, who: Guest | null, dt: number) {
    if (!who) {
      if (own.gun !== "off") [own.gun, this.t] = ["off", RESTS / 2];
      return;
    }
    const at = carOf(who.hero) ?? who.hero;
    this.t -= dt;
    if (own.gun === "off") {
      if (this.t > 0) return;
      const [dx, dy] = [own.x - at.x, own.y - at.y];
      const far = Math.hypot(dx, dy) || 1;
      [own.gx, own.gy] = [at.x + (dx / far) * BEGINS, at.y + (dy / far) * BEGINS];
      [own.gun, this.t] = ["aims", AIMS];
      return;
    }
    this.creeps(own, at, carOf(who.hero) ? AFTER_CAR : AFTER_FOOT, dt);
    if (own.gun === "fires") this.fires(own, dt);
    if (this.t > 0) return;
    if (own.gun === "aims") {
      [own.gun, this.t, this.bullet] = ["fires", BURST, 0];
      this.police.town.bang(own.gx, own.gy);
    } else [own.gun, this.t] = ["off", RESTS * (0.8 + this.police.dice() * 0.4)];
  }
  private creeps(own: Flying, to: { x: number; y: number }, fast: number, dt: number) {
    const [dx, dy] = [to.x - own.gx, to.y - own.gy];
    const far = Math.hypot(dx, dy);
    if (far < 0.01) return;
    const step = Math.min(far, fast * dt);
    own.gx += (dx / far) * step;
    own.gy += (dy / far) * step;
  }
  private fires(own: Flying, dt: number) {
    const { police } = this;
    this.bullet -= dt;
    if (this.bullet > 0) return;
    this.bullet += EVERY;
    const [way, far] = [police.dice() * Math.PI * 2, Math.sqrt(police.dice()) * WIDE];
    police.town.systems.helicopters.rains(
      own.gx + Math.cos(way) * far,
      own.gy + Math.sin(way) * far,
    );
  }
}
