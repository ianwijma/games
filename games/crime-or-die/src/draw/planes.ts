/** Planes that land, taxi and take off: the same ones as on the stands, with a shadow, lights and a tug. */
import { heightAt } from "../map/terrain";
import type { Terrain } from "../map/types";
import type { Plane } from "../traffic/planes";
import { CITY } from "./props-city";
import { type Colour, PATTERN, type Solids } from "./solids";

const SHADE: Colour = [24, 22, 34];
const RED: Colour = [255, 60, 50];
const GREEN: Colour = [70, 255, 130];
const WHITE: Colour = [255, 250, 230];

export function drawPlane(s: Solids, p: Plane, clock: number, terrain: Terrain) {
  const land = heightAt(terrain, p.x, p.y);
  const z = p.ground + p.z - land;
  const own = p.small ? CITY.propplane : CITY.jet;
  own.solids?.(s.at(p.x, p.y, p.dx, p.dy, z), p.dice);
  const o = s.at(p.x, p.y, p.dx, p.dy, z);
  const [half, wing, nose, high] = p.small ? [5.6, -0.4, 3.3, 2.3] : [18, -7, 18.6, 4.4];
  if (p.what !== "parked") {
    // Red on the left, green on the right, a white flash, and the landing lights in front.
    o.box([wing - 0.3, wing + 0.3], [-half - 0.3, -half], [high, high + 0.4], RED, PATTERN.light);
    o.box([wing - 0.3, wing + 0.3], [half, half + 0.3], [high, high + 0.4], GREEN, PATTERN.light);
    if ((clock * 1.1) % 1 < 0.12) {
      for (const b of [-half, half]) {
        o.box(
          [wing - 0.9, wing - 0.3],
          [b - 0.4, b + 0.4],
          [high, high + 0.5],
          WHITE,
          PATTERN.light,
        );
      }
    }
    if (p.what !== "push") {
      for (const b of [-0.5, 0.5]) {
        o.box([nose, nose + 0.4], [b - 0.25, b + 0.25], [1.6, 2.1], WHITE, PATTERN.light);
      }
    }
    if (p.small) {
      // The propeller is a blur.
      const [c, d] = [Math.cos(clock * 40), Math.sin(clock * 40)];
      o.beam([3.55, -c, 1.35 - d], [3.55, c, 1.35 + d], 0.14, SHADE);
    }
  }
  if (p.what === "push") {
    // A tug at the nose.
    o.box([nose + 0.6, nose + 4.4], [-1.2, 1.2], [0.3, 1.4], [240, 196, 60]);
    o.box([nose + 2.4, nose + 3.4], [-0.9, 0.9], [1.4, 2.2], [60, 80, 110]);
  }
  if (z < 4) return;
  // In the air it leaves its shadow behind on the ground, smaller and thinner the higher it is.
  const k = Math.max(0.35, 1 - z / 260);
  const g = s.at(p.x + z * 0.35, p.y + z * 0.35, p.dx, p.dy, 0);
  g.box([-nose * k, nose * k], [-half * 0.12 * k, half * 0.12 * k], [0.05, 0.09], SHADE);
  g.box(
    [(wing - half * 0.22) * k, (wing + half * 0.3) * k],
    [-half * k, half * k],
    [0.05, 0.08],
    SHADE,
  );
}
