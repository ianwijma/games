/**
 * When somebody gets violent in a shop: who goes down, lies there and gets up again, who hears it, and who ran out of which door. What each
 * of them does about it is in `nerves.ts` and `comings.ts`, and for who has work to do in `shift.ts`. No screen.
 */
import type { Trouble } from "../../people/temper";
import { LOUD, forget, type Leaver, type Scare } from "../comings";
import { DAZED, HURT, hasDuty, type Foe, type Haste, type Person } from "../person";
import type { Point } from "../spots";
import type { ThisShop } from "./shop";

/** Metres from which who has a round minds a blow. */
const BESIDE = 7;

  /** Number so much goes down, pushed this way. `hurts`: for longer. `foe`: who did that. */
  export function floor(inside: ThisShop, n: number, vx: number, vy: number, hurts: boolean, burns: boolean, foe: Foe | null = null) {
    const p = inside.people[n];
    if (!p || p.down > 0 || p.gone) return;
    const { ux, uy } = inside.unit;
    // They slide as far as on the street, but nobody flies through a shop.
    const [va, vb] = [(vx * ux + vy * uy) * 0.8, (vy * ux - vx * uy) * 0.8];
    const down = hurts ? HURT : DAZED;
    forget(p);
    Object.assign(p, { down, hurt: hurts, va, vb, v: 0, path: [], rush: 0, grudge: foe });
    if (burns) p.burns = 5;
    // Who stands beside them sees that.
    inside.panic(p, hurts ? "kill" : "blow", foe);
  }
  /** Number so much went down when nobody looked in here, and lies there for so many seconds more. */
  export function lay(inside: ThisShop, n: number, seconds: number) {
    const p = inside.people[n];
    if (!p || p.down > 0) return;
    // By the clock of this page they left already.
    if (p.gone) Object.assign(p, { ...inside.browse(), gone: false });
    forget(p);
    Object.assign(p, { down: seconds, hurt: true, v: 0, path: [], rush: 0 });
  }
  /** A blow that leaves them standing: they turn to who did it, and what they do then depends on who they are. */
  export function stagger(inside: ThisShop, n: number, vx: number, vy: number, foe: Foe | null = null) {
    const p = inside.people[n];
    if (!p || p.down > 0 || p.gone) return;
    const { ux, uy } = inside.unit;
    const v = Math.hypot(vx, vy) || 1;
    [p.da, p.db] = [-(vx * ux + vy * uy) / v, -(vy * ux - vx * uy) / v];
    inside.panic(p, "blow", foe);
    if (hasDuty(p)) return inside.shift.hit(p);
    if (!inside.nerves.hit(p, foe)) return;
    // Out they go, and not past who did it.
    forget(p);
    inside.comings.hurries(p, { a: p.a + p.da, b: p.b + p.db }, 0.5);
  }
  /**
   * Something bad happens there, or it burns. From a fire everybody runs. Of anything else only who is close enough notices it,
   * and not everybody runs then: see `nerves.ts`. `foe`: who did it. `haste`: whether one of them tells the police once they are
   * outside.
   */
  export function panic(inside: ThisShop, 
    at: Point,
    what: Trouble | "fire" = "shot",
    foe: Foe | null = null,
    haste: Haste = "calls",
  ) {
    const scare = { at: { a: at.a, b: at.b }, what, foe, haste };
    inside.comings.scares(scare);
    hear(inside, scare, at);
    if (what === "blow") inside.nerves.calls(at);
  }
  /** `who`: it happens to this one, so that is not about somebody else. */
  export function hear(inside: ThisShop, scare: Scare, who: Point | null = null) {
    const { at, what, foe, haste } = scare;
    for (const p of inside.people) {
      if (p.down > 0 || p === who || p.gone || p.up) continue;
      if (hasDuty(p)) {
        // In a hospital a blow is for who stands beside it, and a bang for everybody.
        const beside = !at || Math.hypot(p.a - at.a, p.b - at.b) < BESIDE;
        if (LOUD.has(what) || beside) inside.shift.startle(p, at ?? p, what === "fire");
        continue;
      }
      const busy = p.rush > 0 || p.hides !== undefined || p.exit !== undefined;
      const all = what === "fire" || !at;
      if (all || inside.nerves.runsFrom(p, { what, at, foe, haste }, busy)) {
        inside.comings.startles(p, scare);
      }
    }
  }
  /** Who went out of a door since somebody asked last. */
  export function leavers(inside: ThisShop): Leaver[] {
    const out = inside.comings.left.splice(0);
    // Visitors of a hospital, who have a round. From another floor they only got to the stairs.
    for (const p of inside.shift.ran.splice(0)) {
      const { from } = p.duty.crew;
      if (from.b > 0) continue;
      const { doors } = inside.comings;
      const off = doors.map((d) => Math.hypot(d.a - from.a, d.b - from.b));
      const door = off.indexOf(Math.min(...off));
      const { turn } = p.duty;
      out.push({ who: -1 - inside.people.indexOf(p), trip: turn, door, haste: "calls" });
    }
    return out;
  }

  /** Whoever lies there slides on a bit, and gets up when it is time. */
  export function lies(inside: ThisShop, p: Person, dt: number) {
    p.down = Math.max(0, p.down - dt);
    const v = Math.hypot(p.va, p.vb);
    if (v > 0) {
      const next = Math.max(0, v - 7 * dt);
      const { grid } = inside.room;
      const [a, b] = [p.a + p.va * dt, p.b + p.vb * dt];
      const free = grid.at(grid.col(a), grid.row(b)) !== 1;
      if (free) [p.a, p.b] = [a, b];
      const keep = free ? next / v : 0;
      [p.va, p.vb] = [p.va * keep, p.vb * keep];
    }
    if (p.down > 0) return;
    if (hasDuty(p)) return p.hurt ? inside.shift.replace(p) : inside.shift.up(p);
    // Not the same one: somebody else comes in, and has not seen a thing.
    if (p.hurt) return inside.comings.replaces(p);
    // Up again. And then they hit back, stare at who did it, or are gone as fast as they can.
    Object.assign(p, { va: 0, vb: 0, wait: 0 });
    const { grudge = null } = p;
    p.grudge = null;
    if (inside.nerves.hit(p, grudge)) inside.comings.hurries(p);
  }
