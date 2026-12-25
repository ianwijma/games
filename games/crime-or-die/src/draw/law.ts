/** What the police bring into the picture: their lights on the street, and a phone over the head of who calls them. */
import type { Loose } from "../play/town";
import type { World } from "../play/world";
import type { Life } from "./life";
import type { Mark } from "./minimap";
import { type Colour, PATTERN, type Solids } from "./solids";

const [RED, BLUE]: [Colour, Colour] = [
  [255, 60, 56],
  [70, 120, 255],
];
/** The blue of the police on the minimap: their circle, and where they are. */
export const LAW: Colour = [96, 156, 255];

/** Their lights on a loose car, as `Life.car` does it for what drives in the traffic. */
export function drawSiren(life: Life, { x, y, dir, h }: Loose, clock: number) {
  const red = Math.sin(clock * 11) > 0;
  const [dx, dy] = [Math.cos(dir), Math.sin(dir)];
  const [r, g, b] = red ? RED : BLUE;
  life.glow(x + dx * 1.5, y + dy * 1.5, 15, [r, g, b, red ? 150 : 170], h);
}

/** A phone in the air over somebody who calls. It lies flat: you look at it from above. `z`: metres above the ground. */
export function drawCall(s: Solids, x: number, y: number, z: number, clock: number) {
  const up = z + Math.sin(clock * 5) * 0.1;
  const o = s.at(x, y, 1, 0);
  const flat = (a: number, b: number, a1: number, b1: number, k: number, c: Colour) =>
    o.box([a, a1], [b, b1], [up + k * 0.05, up + k * 0.05 + 0.05], c, PATTERN.light);
  flat(-0.78, -0.78, 0.78, 0.78, 0, [23, 16, 31]);
  // It rings: from red to dark and back, slower than three times in a second.
  const dim = 0.72 + 0.28 * Math.sin(clock * 9);
  flat(-0.64, -0.64, 0.64, 0.64, 1, [235 * dim, 52 * dim, 50 * dim]);
  const white: Colour = [255, 246, 240];
  flat(-0.48, -0.24, 0.48, 0, 2, white);
  flat(-0.48, -0.24, -0.2, 0.3, 2, white);
  flat(0.2, -0.24, 0.48, 0.3, 2, white);
}

/** Everybody of the police that whoever plays can see close by, for the minimap. */
export function lawMarks({ town, flow, loose }: World): Mark[] {
  const at = (o: { x: number; y: number }): Mark => ({ x: o.x, y: o.y, colour: LAW, kind: "law" });
  return [
    ...loose.filter((c) => town.hasSiren(c)).map(at),
    ...flow.bodies.filter((b) => b.vehicle?.name === "patrol" && b.stop !== null).map(at),
    ...flow.people.walkers
      .filter((w) => w.kind.name === "officer" && w.state === "work")
      .map((w) => at(w)),
  ];
}
