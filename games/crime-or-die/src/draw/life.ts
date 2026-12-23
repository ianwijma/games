/** Everything alive on the streets as boxes for the graphics card: cars, people and traffic lights. */

import { HITCH } from "../drive/vehicles";
import { heightAt, ROAD, type Terrain } from "../map/index";
import type { Body, Flow } from "../traffic/flow";
import { lightOf } from "../traffic/junctions";
import { drawCart } from "./carts";
import { drawPerson } from "./folk";
import { type Bounds, Packer } from "./gl";
import { drawLeft, drawRound } from "./rounds";
import { type Colour, PATTERN, Solids } from "./solids";
import { drawTrailer, drawVehicle } from "./vehicles";

const LIGHTS: Record<"green" | "amber" | "red", Colour> = {
  green: [70, 255, 140],
  amber: [255, 190, 50],
  red: [255, 60, 50],
};

/** From higher than this only the main boxes of a car are drawn, and no people. In metres of map on screen. */
const [PLAIN_CARS, PLAIN_FOLK, NO_FOLK, NO_CARTS] = [420, 150, 520, 300];

export class Life {
  readonly solids: Solids;
  readonly glows = new Packer();
  /** Whoever is in a shop. That has light and a floor of its own, `level` metres high. */
  readonly inner = new Solids(() => this.level);
  level = 0;
  /** How much light the lamps give, from 0 at noon to 1 at night. */
  dark = 1;
  constructor(terrain: Terrain) {
    this.solids = new Solids((x, y) => heightAt(terrain, x, y));
  }

  /** Works out one picture. `now` in seconds, `height` is how many metres fit on the screen. */
  fill(flow: Flow, now: number, view: Bounds, height: number, people: boolean) {
    this.solids.out.clear();
    this.inner.out.clear();
    this.glows.clear();
    const part = flow.part(now);
    const on = (x: number, y: number, more: number) =>
      x > view.x0 - more && x < view.x1 + more && y > view.y0 - more && y < view.y1 + more;
    for (const b of flow.bodies) {
      if (b.car && on(b.x, b.y, 14)) this.car(b, part, now, height > PLAIN_CARS);
    }
    for (const r of flow.rounds.at(now, view.x0 - 40, view.y0 - 40, view.x1 + 40, view.y1 + 40)) {
      const under = r.boat ? flow.rounds.under(r) : null;
      drawRound(this, r, now, height > PLAIN_CARS, under);
    }
    for (const r of flow.rounds.left) if (on(r.x, r.y, 12)) drawLeft(this, r);
    if (height < NO_CARTS) {
      const { carts } = flow;
      for (const c of carts.near(view.x0 - 4, view.y0 - 4, view.x1 + 4, view.y1 + 4)) {
        drawCart(this, c, carts.smashed.has(c.key), now, people && height < PLAIN_FOLK);
      }
    }
    if (height < 700) this.signals(flow, now, on);
    if (!people || height > NO_FOLK) return;
    const plain = height > PLAIN_FOLK;
    for (const w of flow.people.walkers) {
      if (!on(w.x, w.y, 3)) continue;
      const pose = {
        x: w.px + (w.x - w.px) * part,
        y: w.py + (w.y - w.py) * part,
        dx: w.dx,
        dy: w.dy,
        z: w.pz + (w.z - w.pz) * part,
        steps: w.steps + w.v * (part - 1) * 0.1,
        pace: w.v,
        clock: now,
        plain,
      };
      const state =
        w.state === "fly" || w.state === "lie"
          ? w.state
          : w.state === "flee" || w.state === "dodge" || w.kind.runs
            ? "run"
            : w.v > 0.1
              ? "walk"
              : "stand";
      drawPerson(this.solids, w.look, { ...pose, state });
    }
  }

  private car(b: Body, part: number, now: number, plain: boolean) {
    const { vehicle } = b;
    if (!vehicle) return;
    const s = b.was + (b.s - b.was) * part;
    const spot = { x: 0, y: 0 };
    /** Puts what follows on two spots of its way, `half` metres before and after its middle. */
    const lay = (at: number, half: number): [number, number, number, number] => {
      b.locate(at - half, spot);
      const [px, py] = [spot.x, spot.y];
      b.locate(at + half, spot);
      const len = Math.hypot(spot.x - px, spot.y - py) || 1;
      const [dx, dy] = [(spot.x - px) / len, (spot.y - py) / len];
      const [x, y] = [(spot.x + px) / 2, (spot.y + py) / 2];
      this.solids.at(x, y, dx, dy);
      return [x, y, dx, dy];
    };
    const dress = { colour: b.colour, dice: b.dice, braking: b.braking, clock: now, plain };
    const { long } = vehicle;
    // With a trailer the middle of the whole thing lies far behind the lorry.
    const front = b.trailer ? s + b.long / 2 - long / 2 : s;
    if (b.trailer) {
      lay(front - HITCH.behind - HITCH.middle, 4.5);
      drawTrailer(this.solids, b.trailer, dress);
    }
    const [x, y, dx, dy] = lay(front, long * 0.3);
    drawVehicle(this.solids, vehicle, dress);
    if (plain) return;
    this.beams(x, y, dx, dy, long, b.braking);
  }

  /** A round pool of light. The last number is how strong it is, up to 255. */
  glow(x: number, y: number, wide: number, [r, g, b, much]: [number, number, number, number]) {
    this.glows.f(x, y, 1, 0, wide, wide, 0);
    this.glows.b(r, g, b, much);
  }

  /** The light in front of a car, and the red behind it. */
  beams(x: number, y: number, dx: number, dy: number, long: number, braking: boolean) {
    const g = this.glows;
    const { dark } = this;
    const a = long / 2 + 5;
    if (dark > 0.05) {
      g.f(x + dx * a, y + dy * a, dx, dy, 13, 6.5, 0);
      g.b(255, 226, 160, 105 * dark);
    }
    g.f(x - dx * (long / 2 + 0.8), y - dy * (long / 2 + 0.8), dx, dy, 3.4, 3.4, 0);
    g.b(255, 40, 30, (braking ? 170 : 60) * (braking ? 0.3 + 0.7 * dark : dark));
  }

  private signals(flow: Flow, now: number, on: (x: number, y: number, more: number) => boolean) {
    for (const j of flow.lights()) {
      if (!on(j.x, j.y, j.reach)) continue;
      for (const arm of j.arms) {
        const { line } = arm.stretch;
        const s = arm.end === 0 ? arm.stop : line.long - arm.stop;
        const spot = { x: 0, y: 0 };
        line.locate(s, spot);
        const { light } = lightOf(j, arm.group, now);
        // It stands on the right for who drives in, and looks at them.
        const [dx, dy] = [-arm.dx, -arm.dy];
        const off = arm.stretch.half + 0.6;
        const [x, y] = [spot.x - dy * off, spot.y + dx * off];
        const o = this.solids.at(x, y, dx, dy);
        const reach = arm.stretch.road === ROAD.street ? 2.4 : 4.6;
        o.box([-0.1, 0.1], [-0.1, 0.1], [0, 5.4], [46, 42, 56]);
        o.box([-0.08, 0.08], [-reach, 0], [5.3, 5.45], [46, 42, 56]);
        for (const b of [-reach, 0]) {
          o.box([-0.22, 0.22], [b - 0.55, b + 0.55], [5.2, 5.62], [28, 25, 36]);
          (["red", "amber", "green"] as const).forEach((c, k) => {
            const lit = c === light;
            const at = b - 0.36 + k * 0.36;
            o.box(
              [-0.15, 0.15],
              [at - 0.15, at + 0.15],
              [5.62, 5.7],
              lit ? LIGHTS[c] : [54, 48, 60],
              lit ? PATTERN.light : 0,
            );
          });
        }
        const [r, g, b] = LIGHTS[light];
        this.glows.f(x + dy * reach, y - dx * reach, 1, 0, 6, 6, 0);
        this.glows.b(r, g, b, 25 + 65 * this.dark);
      }
    }
  }
}
