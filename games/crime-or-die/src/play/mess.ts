/**
 * What a crash leaves behind: spots and trails of blood, pieces of wreckage that fly off burning, and
 * whoever is on fire. Only to look at: nothing here stops anybody. No screen.
 */
import { hash, unit } from "../map/index";

/** A flat mark on the ground. */
export interface Stain {
  x: number;
  y: number;
  dx: number;
  dy: number;
  long: number;
  wide: number;
  since: number;
  /** How high the ground is there. */
  h: number;
}
/** Something small that flies, and then lies there. */
export interface Bit {
  kind: "blood" | "wreck" | "spark" | "plank" | "mesh" | "leaf" | "paper";
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  /** Metres, and how it is turned. */
  size: number;
  turn: number;
  dice: number;
  since: number;
  /** How high the ground is there. `z` counts from it. */
  h: number;
}
/** A lamp that falls: from where, which way, and since when. */
export interface Pole {
  x: number;
  y: number;
  dx: number;
  dy: number;
  since: number;
  down: boolean;
}
/** Metres high, seconds until it lies there, and until its light is out. */
export const POLE = { high: 5.9, falls: 0.85, light: 1.2 } as const;
const MOST_POLES = 40;
interface Spot {
  x: number;
  y: number;
  z?: number;
  h?: number;
  low?: number;
}

/** Seconds a stain stays, a piece lies there, and that piece burns. */
export const [STAIN_LIFE, WRECK_LIFE, WRECK_BURNS] = [45, 16, 7];
const [MOST_STAINS, MOST_BITS] = [260, 110];
/** Seconds somebody flinches after a blow. */
export const FLINCH = 0.34;
/** Metres of trail wheels leave once they are wet, and metres between two marks. */
const [TRAIL, EVERY] = [16, 0.55];

export class Mess {
  readonly stains: Stain[] = [];
  readonly bits: Bit[] = [];
  /** Street lamps that fell over. They stay there. */
  readonly poles: Pole[] = [];
  /** Who burns, and until when. */
  readonly fires = new Map<Spot, number>();
  private readonly wet = new Map<object, { left: number; x: number; y: number }>();
  /** Those that lie in a pool already. */
  private readonly bled = new Set<object>();
  private thrown = 0;
  now = 0;

  private roll(): number {
    return unit(hash(this.thrown++, 7, 3, 71));
  }

  /** How high the ground is where it happens now. */
  floor = 0;
  private stain(s: Omit<Stain, "since" | "h">, h = this.floor) {
    this.stains.push({ ...s, h, since: this.now });
    if (this.stains.length > MOST_STAINS) this.stains.shift();
  }
  private bit(b: Omit<Bit, "since" | "dice" | "turn" | "h">) {
    const own = { since: this.now, dice: this.roll(), turn: this.roll() * 6.28, h: this.floor };
    this.bits.push({ ...b, ...own });
    if (this.bits.length > MOST_BITS) this.bits.shift();
  }

  /** Drops that fly on with somebody who is hit. */
  splash(x: number, y: number, vx: number, vy: number) {
    const v = Math.hypot(vx, vy) || 1;
    for (let k = 0; k < 7; k++) {
      const aside = (this.roll() - 0.5) * 5;
      const on = 0.25 + this.roll() * 0.45;
      this.bit({
        kind: "blood",
        x,
        y,
        z: 0.9,
        vx: vx * on - (vy / v) * aside,
        vy: vy * on + (vx / v) * aside,
        vz: 1 + this.roll() * 2.5,
        size: 0.1 + this.roll() * 0.1,
      });
    }
  }

  /** A few drops, from a blow that does not knock them over. Just enough to see that it landed. */
  nick(x: number, y: number, vx: number, vy: number) {
    const v = Math.hypot(vx, vy) || 1;
    for (let k = 0; k < 4; k++) {
      const [on, aside] = [0.6 + this.roll() * 1.4, (this.roll() - 0.5) * 2.4];
      const [ux, uy] = [vx / v, vy / v];
      this.bit({
        ...{ kind: "blood" as const, x, y, z: 1.35 },
        ...{ vx: ux * on - uy * aside, vy: uy * on + ux * aside, vz: 0.8 + this.roll() * 1.2 },
        size: 0.06 + this.roll() * 0.05,
      });
    }
  }
  /** Who was hit just now, and when. */
  private readonly winces = new Map<object, number>();
  /** Somebody flinches: for people on the street, in a shop, and whoever plays. */
  flinch(who: object) {
    if (this.winces.size > 60) this.winces.clear();
    this.winces.set(who, this.now);
  }
  /** How much they flinch now: from 1 right after the blow to 0. */
  flinching(who: object): number {
    const t = this.now - (this.winces.get(who) ?? Number.NEGATIVE_INFINITY);
    return t < FLINCH ? 1 - t / FLINCH : 0;
  }

  /** Somebody comes to rest: a small pool under them, once. */
  rests(who: object, x: number, y: number) {
    if (this.bled.has(who)) return;
    this.bled.add(who);
    const turn = this.roll() * 6.28;
    const [dx, dy] = [Math.cos(turn), Math.sin(turn)];
    this.stain({ x, y, dx, dy, long: 1.1 + this.roll() * 0.5, wide: 0.8 });
    this.stain({ x: x + dy * 0.5, y: y - dx * 0.5, dx: dy, dy: -dx, long: 0.7, wide: 0.6 });
  }
  gotUp(who: object) {
    this.bled.delete(who);
  }
  private last = { x: 0, y: 0 };
  /** Somebody rolls over the ground: a spot now and then, not a line. */
  smear(x: number, y: number, vx: number, vy: number) {
    if (Math.hypot(x - this.last.x, y - this.last.y) < 0.7) return;
    this.last = { x, y };
    const v = Math.hypot(vx, vy) || 1;
    const long = 0.35 + this.roll() * 0.45;
    this.stain({ x, y, dx: vx / v, dy: vy / v, long, wide: 0.18 + this.roll() * 0.2 });
  }

  /** Something on wheels passes. Through a pool its wheels get wet, and draw two lines that fade. */
  tread(what: object, x: number, y: number, dx: number, dy: number, long: number, half: number) {
    let w = this.wet.get(what);
    for (const s of this.stains) {
      // Fresh pools only, not the lines of another car.
      if (s.long < 1 || this.now - s.since > 20) continue;
      const [ex, ey] = [s.x - x, s.y - y];
      if (Math.abs(ex * dx + ey * dy) > long / 2 || Math.abs(ey * dx - ex * dy) > half + 0.4)
        continue;
      w = { left: TRAIL, x: w?.x ?? x, y: w?.y ?? y };
      this.wet.set(what, w);
      break;
    }
    if (!w) return;
    const gone = Math.hypot(x - w.x, y - w.y);
    if (gone < EVERY) return;
    [w.x, w.y] = [x, y];
    w.left -= gone;
    if (w.left <= 0) {
      this.wet.delete(what);
      return;
    }
    const wide = 0.06 + 0.14 * (w.left / TRAIL);
    const back = -long * 0.3;
    for (const side of [-half, half]) {
      this.stain({
        x: x + dx * back - dy * side,
        y: y + dy * back + dx * side,
        dx,
        dy,
        long: Math.min(0.95, gone),
        wide,
      });
    }
  }

  /** Something a car drives through flies apart, on with that car. `what` is what it was made of. */
  shatter(x: number, y: number, vx: number, vy: number, what: string) {
    const leaves = what === "hedge" || what === "thick" || what === "plants";
    const wood = what === "picket" || what === "boards" || what === "wood";
    const count = leaves ? 10 : what === "bags" ? 9 : 7;
    for (let k = 0; k < count; k++) {
      const [on, aside] = [0.5 + this.roll() * 0.6, (this.roll() - 0.5) * 6];
      this.bit({
        kind: leaves ? "leaf" : wood ? "plank" : what === "bags" ? "paper" : "mesh",
        x: x + (this.roll() - 0.5) * 2,
        y: y + (this.roll() - 0.5) * 2,
        z: 0.4 + this.roll(),
        vx: vx * on + aside,
        vy: vy * on - aside,
        vz: 2 + this.roll() * 4,
        size: leaves || what === "bags" ? 0.14 + this.roll() * 0.12 : 0.3 + this.roll() * 0.35,
      });
    }
  }

  /** Doors, wheels and plates, thrown out of an explosion. */
  wreckage(x: number, y: number, size: number) {
    const count = Math.round(Math.min(26, 8 + size * 0.75));
    for (let k = 0; k < count; k++) {
      const angle = (k / count) * 6.28 + this.roll();
      const v = 5 + this.roll() * (5 + size * 0.45);
      this.bit({
        kind: "wreck",
        x: x + Math.cos(angle),
        y: y + Math.sin(angle),
        z: 0.8,
        vx: Math.cos(angle) * v,
        vy: Math.sin(angle) * v,
        vz: 5 + this.roll() * 7,
        size: 0.3 + this.roll() * 0.55,
      });
    }
  }

  /** A street lamp that is hit falls over, away from what hit it. Its light flickers and goes out. */
  topple(x: number, y: number, vx: number, vy: number) {
    const v = Math.hypot(vx, vy) || 1;
    this.poles.push({ x, y, dx: vx / v, dy: vy / v, since: this.now, down: false });
    if (this.poles.length > MOST_POLES) this.poles.shift();
    this.sparks(x, y, 0.4, 8);
  }
  /** A bullet hits something hard. */
  ping(x: number, y: number, h: number) {
    const before = this.floor;
    this.floor = h;
    this.sparks(x, y, 0.9, 3);
    this.floor = before;
  }
  private sparks(x: number, y: number, z: number, count: number) {
    for (let k = 0; k < count; k++) {
      const [angle, v] = [this.roll() * 6.28, 1.5 + this.roll() * 4];
      const [vx, vy] = [Math.cos(angle) * v, Math.sin(angle) * v];
      const own = { x, y, z, vx, vy, vz: 1 + this.roll() * 4, size: 0.05 + this.roll() * 0.05 };
      this.bit({ kind: "spark", ...own });
    }
  }

  ignite(who: Spot, seconds: number) {
    this.fires.set(who, this.now + seconds);
  }
  burns(who: Spot): boolean {
    return (this.fires.get(who) ?? 0) > this.now;
  }

  step(dt: number) {
    this.now += dt;
    for (const p of this.poles) {
      const t = this.now - p.since;
      // The wires hang loose for a moment, and once more when the lamp hits the ground.
      if (t < POLE.falls && this.roll() < dt * 14) this.sparks(p.x, p.y, 0.5, 3);
      if (p.down || t < POLE.falls) continue;
      p.down = true;
      this.sparks(p.x + p.dx * POLE.high, p.y + p.dy * POLE.high, 0.2, 14);
    }
    for (let k = this.bits.length - 1; k >= 0; k--) {
      const b = this.bits[k] as Bit;
      const flies = b.z > 0 || b.vz > 0;
      if (!flies) {
        if (this.now - b.since > WRECK_LIFE) this.bits.splice(k, 1);
        continue;
      }
      b.vz -= 9.8 * dt;
      b.z += b.vz * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.turn += (3 + b.dice * 9) * dt;
      if (b.z > 0) continue;
      b.z = 0;
      if (b.kind === "blood") {
        const v = Math.hypot(b.vx, b.vy) || 1;
        const long = b.size * (1.6 + v * 0.18);
        const spot = { x: b.x, y: b.y, dx: b.vx / v, dy: b.vy / v };
        this.stain({ ...spot, long, wide: b.size * 1.3 }, b.h);
        this.bits.splice(k, 1);
      } else if (b.kind === "spark") {
        this.bits.splice(k, 1);
      } else if (b.vz < -3) {
        // One bounce.
        [b.vx, b.vy, b.vz] = [b.vx * 0.45, b.vy * 0.45, -b.vz * 0.3];
      } else [b.vx, b.vy, b.vz] = [0, 0, 0];
    }
    while (this.stains[0] && this.now - this.stains[0].since > STAIN_LIFE) this.stains.shift();
    for (const [who, until] of this.fires) if (until < this.now) this.fires.delete(who);
  }
}
