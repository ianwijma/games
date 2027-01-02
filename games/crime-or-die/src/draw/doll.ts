/** Somebody limp, drawn from the points of their ragdoll: every limb is a bar between two of them. */
import type { Look } from "../people/look";
import { type LimpBody, PART } from "../play/limp";
import { type Colour, PATTERN, type Solids } from "./solids";

const BLACK: Colour = [32, 28, 38];
const HATS = new Set<Look["head"]>([
  "cap",
  "beanie",
  "hardhat",
  "helmet",
  "party",
  "chef",
  "sunhat",
  "boiler",
]);
const dark = (c: readonly number[], by: number): Colour => [
  (c[0] as number) * by,
  (c[1] as number) * by,
  (c[2] as number) * by,
];

type Point = [number, number, number];
const { head, shoulderL, shoulderR, elbowL, elbowR, handL, handR } = PART;
const { hipL, hipR, kneeL, kneeR, footL, footR } = PART;
const ARMS = [
  [shoulderL, elbowL, handL],
  [shoulderR, elbowR, handR],
] as const;
const LEGS = [
  [hipL, kneeL, footL],
  [hipR, kneeR, footR],
] as const;

/** `stars`: they lie there, and get up again by themselves. */
export function drawDoll(s: Solids, l: Look, d: LimpBody, plain: boolean, stars: number | null) {
  const { p, x, y } = d;
  const o = s.at(x, y, 1, 0, 0);
  const at = (i: number): Point => [
    (p[i * 3] as number) - x,
    (p[i * 3 + 1] as number) - y,
    p[i * 3 + 2] as number,
  ];
  const between = (a: Point, b: Point, t: number): Point => [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];
  const [top, legs, skin] = [l.top as Colour, l.legs as Colour, l.skin as Colour];
  const sleeve = dark(l.top, 0.9);
  /** Nothing of them sticks through the floor, which can lie below the street. */
  const least = Math.min(0, d.floor.z);
  /** A small block round a point. */
  const knob = ([a, b, z]: Point, r: number, c: Colour) =>
    o.box([a - r, a + r], [b - r, b + r], [Math.max(least, z - r), z + r], c);

  const shoes: Colour = l.kind.name === "nurse" ? [236, 232, 224] : BLACK;
  if (!plain) {
    for (const [hip, knee, foot] of LEGS) {
      const [a, b, c] = [at(hip), at(knee), at(foot)];
      o.beam(a, b, 0.21, legs);
      o.beam(b, c, 0.18, legs);
      knob(c, 0.1, shoes);
    }
  }
  // The trunk is two thick bars side by side, with the shoulders and the hips across.
  const [sl, sr, hl, hr] = [at(shoulderL), at(shoulderR), at(hipL), at(hipR)];
  const wide = 0.32 * l.size;
  o.beam(between(hl, hr, 0.12), between(sl, sr, 0.22), wide, top, PATTERN.plain, 0.26);
  o.beam(between(hr, hl, 0.12), between(sr, sl, 0.22), wide, top, PATTERN.plain, 0.26);
  o.beam(between(sl, sr, 0.02), between(sr, sl, 0.02), 0.27, top, PATTERN.plain, 0.24);
  if (!plain) {
    o.beam(hl, hr, 0.22, legs, PATTERN.plain, 0.2);
    for (const [shoulder, elbow, hand] of ARMS) {
      const [a, b, c] = [at(shoulder), at(elbow), at(hand)];
      o.beam(a, b, 0.16, sleeve);
      o.beam(b, c, 0.14, sleeve);
      knob(c, 0.085, skin);
    }
  }
  // The hair is on the far side of the neck, whichever way that points.
  const skull = at(head);
  const neck = between(sl, sr, 0.5);
  const up: Point = [skull[0] - neck[0], skull[1] - neck[1], skull[2] - neck[2]];
  const long = Math.hypot(...up) || 1;
  const [ux, uy, uz] = [up[0] / long, up[1] / long, up[2] / long];
  knob(skull, 0.19, skin);
  const hair = HATS.has(l.head) ? l.thing : l.head === "bald" ? l.skin : l.hair;
  const far: Point = [skull[0] + ux * 0.1, skull[1] + uy * 0.1, skull[2] + uz * 0.1 + 0.03];
  knob(far, 0.195, hair as Colour);
  if (stars === null) return;
  for (let k = 0; k < 4; k++) {
    const angle = stars * 3 + (k * Math.PI) / 2;
    const [a, b] = [skull[0] + Math.cos(angle) * 0.55, skull[1] + Math.sin(angle) * 0.55];
    const z = d.floor.z + 1;
    o.box([a - 0.08, a + 0.08], [b - 0.08, b + 0.08], [z, z + 0.12], [255, 224, 90], PATTERN.light);
  }
}
