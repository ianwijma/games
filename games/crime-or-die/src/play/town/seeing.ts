/**
 * What you see happen: a bang, blood, glass, dogs that run off, and the blood under who lies there. It changes nobody, so a page does the same
 * with what it hears. The device of the owner replaces `show` and `dirty`: nobody looks there. What blood and pieces do is in `play/mess.ts`.
 */
import { STEP, speedOf } from "../../drive/car";
import type { Walker } from "../../traffic/walker";
import { STARS } from "../bang";
import type { Sight } from "../effects";
import type { Guest } from "../guest";
import type { Loose } from "../loose";
import { glide } from "../solid";
import { dogsOf } from "../strays";
import type { Town } from "../town";



  /**
   * Shows something. Whoever runs this for others passes it on as well. `_car`: what exploded. `_of`: whose
   * rocket it was.
   */
  export function show(town: Town, s: Sight, _car?: Loose, _of?: Guest) {
    const { mess } = town;
    const { x, y, h } = s;
    const before = mess.floor;
    mess.floor = h;
    if ("size" in s) {
      const { place } = mess;
      town.effects.push({ kind: s.kind, x, y, h, place, since: town.now, size: s.size });
      mess.noise(s.kind, x, y, s.size);
      if (s.kind === "blast") {
        if (s.size >= STARS) mess.wreckage(x, y, s.size);
        const { ragdolls } = town.systems;
        ragdolls.blast(x, y, s.size);
        for (const w of town.flow.people.walkers) {
          if (Math.hypot(w.x - x, w.y - y) < s.size) ragdolls.because(w, "blast");
        }
        for (const g of town.guests) g.shake = Math.min(0.9, g.shake + s.size / 24);
      }
    } else if ("made" in s) mess.shatter(x, y, s.vx, s.vy, s.made);
    else if (s.kind === "splash") {
      mess.splash(x, y, s.vx, s.vy);
      mess.noise("hit", x, y, Math.hypot(s.vx, s.vy));
    } else if (s.kind === "nick") {
      mess.nick(x, y, s.vx, s.vy);
      mess.noise("nick", x, y);
      // Whoever stands there, also on the page of somebody who only looks on.
      let [who, least] = [null as Walker | null, 1.2];
      for (const w of town.flow.people.walkers) {
        const far = Math.hypot(w.x - x, w.y - y);
        if (far < least && Math.abs(w.low - h) < 1) [who, least] = [w, far];
      }
      if (who) {
        mess.flinch(who);
        const { x: wx, y: wy, low, dx, dy } = who;
        town.systems.ragdolls.flinch(who, wx, wy, low, dx, dy, s.vx, s.vy);
      }
    } else if (s.kind === "dogs") {
      town.strays.loosen(s, town.now);
      mess.noise("dogs", x, y);
    } else mess.topple(x, y, s.vx, s.vy);
    mess.floor = before;
  }
  /** Whoever walks dogs lets go of them as soon as somebody hurts them. They never get them back. */
  export function unleash(town: Town, w: Walker, vx: number, vy: number) {
    const many = dogsOf(w);
    if (many === 0) return;
    w.look.item = "none";
    const { x, y, low: h, look } = w;
    town.show({ kind: "dogs", x, y, h, vx, vy, many, dice: look.dice });
  }
  /** A small one. */
  export function flash(town: Town, kind: "money" | "glass" | "shout" | "plunge", x: number, y: number, size = 1) {
    town.show({ kind, x, y, h: town.depth, size });
  }
  export function splash(town: Town, x: number, y: number, vx: number, vy: number, h: number) {
    town.show({ kind: "splash", x, y, h, vx, vy });
  }

  /** Blood under who lies there, and on the wheels that drive through it. */
  export function dirty(town: Town) {
    const { mess, flow } = town;
    const { ragdolls } = town.systems;
    mess.step(STEP);
    ragdolls.moves();
    town.strays.step(STEP, town.now, (s, dt) => glide(town, town.nearTo(s.x, s.y), s, s.h, dt));
    for (const w of flow.people.walkers) {
      mess.floor = w.low;
      if (w.state === "lie") {
        const { x, y, size } = ragdolls.pool(w) ?? { x: w.x, y: w.y, size: w.hurt ? 1.1 : 0.3 };
        mess.rests(w, x, y, size);
      } else if (w.state !== "fly") mess.gotUp(w);
    }
    if (mess.stains.length === 0) return;
    for (const c of town.loose) {
      const v = speedOf(c);
      mess.floor = c.h;
      if (v > 1) mess.tread(c, c.x, c.y, c.vx / v, c.vy / v, c.long, c.wide / 2 - 0.25);
    }
    mess.floor = 0;
    for (const b of flow.bodies) {
      if (b.v <= 1 || b.h >= 1 || (town.closest(b.x, b.y)?.far ?? Infinity) > 50) continue;
      mess.tread(b, b.x, b.y, b.dx, b.dy, b.long, b.wide / 2 - 0.25);
    }
  }
