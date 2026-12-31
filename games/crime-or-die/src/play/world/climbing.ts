/**
 * Over a fence on foot, and off the edge of an elevated station down to the street (feedback 181). How a fence stops them is here too.
 * No screen.
 */
import { inBox, STEP } from "../../drive/car";
import type { FenceKind } from "../../drive/fencekind";
import { BARBED } from "../../people/health";
import { carOf } from "../guest";
import type { Panel } from "../kerb";
import { pushOut } from "../nearby";
import { Part } from "../part";
import { BODY } from "../shove";

/**
 * Off an elevated station: metres out at once and where they come down at the least, metres per second out and up, and which
 * part it hurts of falling from there.
 */
export const LEAP = { first: 0.9, out: 2.6, v: 4, up: 2.2, hurts: 0.45 } as const;

export class Climbing extends Part {
  /** Over a fence on foot: from where to where, and since how long. */
  climbing: {
    x: number;
    y: number;
    dx: number;
    dy: number;
    kind: FenceKind;
    t: number;
  } | null = null;
  /** Walks against a fence: it stops them. Over it they only go when they ask for it: `climbOver`. */
  fenced(x: number, y: number): [number, number] {
    let [px, py] = [x, y];
    for (const p of this.panelsAt(x, y)) [px, py] = pushOut(p, px, py, BODY * 0.8);
    return [px, py];
  }
  private panelsAt(x: number, y: number): Panel[] {
    if (Math.abs(this.me.hero.h) > 1) return [];
    return this.me.near.panels.filter((p) => Math.abs(p.x - x) + Math.abs(p.y - y) <= p.long + 3);
  }
  /** The fence right before them that they can climb, and which way over it. */
  private fenceAhead(): { panel: Panel; nx: number; ny: number } | null {
    const { hero } = this.me;
    const { climbing } = this;
    if (carOf(hero) || this.me.away || climbing || hero.swims) return null;
    if (hero.down > 0 || hero.z > 0 || this.me.machines.run) return null;
    for (const panel of this.panelsAt(hero.x, hero.y)) {
      if (panel.kind.climb === 0) continue;
      const [qx, qy] = pushOut(panel, hero.x, hero.y, BODY * 0.8 + 0.45);
      if (qx === hero.x && qy === hero.y) continue;
      // They have to look at it or walk against it, not along it. With a mouse those are two different things.
      const [nx, ny] = [-Math.sin(panel.dir), Math.cos(panel.dir)];
      const side = (hero.x - panel.x) * nx + (hero.y - panel.y) * ny;
      const at = [this.me.goes, [hero.dx, hero.dy] as const]
        .map(([dx, dy]) => dx * nx + dy * ny)
        .find((d) => Math.abs(d) >= 0.5 && d * side <= 0);
      if (at === undefined) continue;
      return { panel, nx: nx * Math.sign(at), ny: ny * Math.sign(at) };
    }
    return null;
  }
  canClimb(): boolean {
    return this.fenceAhead() !== null;
  }

  /** The edge of an elevated station right before them, with nothing but the street below. `down`: metres. */
  private ledge(): { dx: number; dy: number; down: number } | null {
    const { hero, travels, near } = this.me;
    if (!travels?.now || this.me.held || hero.down > 0 || hero.z > 0) return null;
    for (const [dx, dy] of [this.me.goes, [hero.dx, hero.dy] as const]) {
      const down = travels.ledge(hero, dx, dy);
      if (down === null) continue;
      const [x, y] = [hero.x + dx * LEAP.out, hero.y + dy * LEAP.out];
      // Some stations stand right against a house.
      if (!near.walls.some((w) => inBox(w, x, y, BODY))) return { dx, dy, down };
    }
    return null;
  }
  canLeap(): boolean {
    return this.ledge() !== null;
  }
  /** They jumped, so they come down better than somebody who was thrown. */
  leapt = false;
  /** Off the platform or the tracks, down to the street (feedback 181). */
  private leap(): boolean {
    const edge = this.ledge();
    const { hero, travels } = this.me;
    if (!edge || !travels) return false;
    const { dx, dy, down } = edge;
    travels.now = null;
    this.leapt = true;
    Object.assign(hero, {
      ...{ x: hero.x + dx * LEAP.first, y: hero.y + dy * LEAP.first, dx, dy, v: 0 },
      ...{ h: 0, z: down, vx: dx * LEAP.v, vy: dy * LEAP.v, vz: LEAP.up, down: 1.4, flails: true },
    });
    return true;
  }

  /** Starts to climb over the fence before them, or jumps off the edge they stand at. */
  climbOver(): boolean {
    if (this.leap()) return true;
    const ahead = this.fenceAhead();
    if (!ahead) return false;
    const { hero } = this.me;
    const { panel, nx, ny } = ahead;
    const side = Math.abs((hero.x - panel.x) * nx + (hero.y - panel.y) * ny);
    // Just as far behind it as somebody stands before it.
    const far = side + panel.wide / 2 + BODY + 0.35;
    [hero.dx, hero.dy] = [nx, ny];
    const { x, y } = hero;
    this.climbing = { x, y, dx: nx * far, dy: ny * far, kind: panel.kind, t: 0 };
    return true;
  }
  /** How far over a fence they are, from 0 to 1, or null when they do not climb. */
  get climbPart(): number | null {
    return this.climbing ? Math.min(1, this.climbing.t) : null;
  }
  /** How high on a fence they are, in metres. */
  above = 0;

  climb() {
    const { climbing: c } = this;
    const { hero } = this.me;
    if (!c) return;
    c.t += STEP / c.kind.climb;
    const t = Math.min(1, c.t);
    // Up, over the top, and down on the other side.
    const on = t < 0.55 ? 0.1 * (t / 0.55) : t < 0.75 ? 0.1 + ((t - 0.55) / 0.2) * 0.8 : 0.9;
    hero.x = c.x + c.dx * (t >= 1 ? 1 : on);
    hero.y = c.y + c.dy * (t >= 1 ? 1 : on);
    hero.v = 0;
    hero.steps += STEP * 3;
    this.above = c.kind.high * (t < 0.55 ? t / 0.55 : t < 0.75 ? 1 : (1 - t) * 4);
    if (t < 1) return;
    [this.climbing, this.above] = [null, 0];
    if (!c.kind.sharp) return;
    this.me.mess.splash(hero.x, hero.y, hero.dx * 2, hero.dy * 2);
    this.me.hurt(BARBED, "wire");
  }
}
