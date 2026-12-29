/**
 * Where every point of a card or a chip is, for a pose. A picture that is drawn on the graphics card
 * does the same in its shader. Pure.
 */
import { CARD } from "./card";
import { abs, cos, mix, PI, type Pose, sin } from "./move";

type Three = [x: number, y: number, z: number];

/** How tight a card is rolled when it is turned over from its edge, in centimetres. */
export const ROLL = 1.5;

/**
 * A point of a card: `u` over its width and `v` over its length, both from -0.5 to 0.5, and `up`: on
 * which side of the middle of its thickness, from -1 (the back) to 1 (the face).
 */
export function onCard(pose: Pose, u: number, v: number, up: number): Three {
  const { size } = pose;
  const thick = (CARD.thick / 2) * up;
  let [x, y, z] = [u * CARD.width, thick, v * CARD.long];
  if (pose.peel > 0) {
    // It lies half turned round, so what is near you is the far side of the card itself.
    [x, y, z] = peeled(pose.peel, x, -z, thick);
    z = -z;
  } else {
    if (abs(pose.bend) > 0.0001) {
      // A piece of a circle, with the middle of the card on its lowest point.
      const round = CARD.width / pose.bend;
      const a = x / round;
      [x, y] = [(round - y) * sin(a), round - (round - y) * cos(a)];
    }
    const [s, c] = [sin(pose.roll), cos(pose.roll)];
    [x, y] = [x * c - y * s, x * s + y * c];
  }
  const [s, c] = [sin(pose.turn), cos(pose.turn)];
  return [
    pose.x + (x * c + z * s) * size,
    pose.y + (y + CARD.thick / 2) * size,
    pose.z + (z * c - x * s) * size,
  ];
}

/**
 * It lies face down, and is rolled over a stick from the edge near you to the other side. Meanwhile it
 * comes to you, so it ends where it began. The stick gets thinner, so it ends flat.
 */
function peeled(part: number, x: number, z: number, thick: number): Three {
  const round = ROLL * (1 - part ** 6);
  const whole = CARD.long + PI * round;
  /** From the edge near you: where the card leaves the table, and this point. */
  const [fold, own] = [part * whole, CARD.long / 2 - z];
  const nearest = CARD.long / 2 + part * whole;
  // Face down: what is up on the card looks down.
  const out = -thick;
  // Its left and right change places, as with every card that is turned over.
  const side = -x;
  if (own >= fold) return [side, out, nearest - own];
  const [rolled, wide] = [fold - own, round - out];
  const a = rolled / round;
  if (a < PI) return [side, round - wide * cos(a), nearest - fold + wide * sin(a)];
  return [side, 2 * round - out, nearest - fold - (rolled - PI * round)];
}

/** A point of a chip: x and z on its radius, y from the middle of its thickness, all in centimetres. */
export function onChip(pose: Pose, thick: number, x: number, y: number, z: number): Three {
  const [s, c] = [sin(pose.turn), cos(pose.turn)];
  const [px, pz] = [x * c + z * s, z * c - x * s];
  // It leans to one side: around a line through its middle.
  const [ls, lc] = [sin(pose.leans), cos(pose.leans)];
  const along = px * lc + pz * ls;
  const [ts, tc] = [sin(pose.lean), cos(pose.lean)];
  const moved = along * tc + y * ts - along;
  return [
    pose.x + (px + moved * lc) * pose.size,
    pose.y + (y * tc - along * ts + thick / 2) * pose.size,
    pose.z + (pz + moved * ls) * pose.size,
  ];
}

/** Halfway between two poses, for a hand that follows a finger. */
export function between(a: Pose, b: Pose, part: number): Pose {
  const out = { ...b };
  for (const key of Object.keys(out) as (keyof Pose)[]) out[key] = mix(a[key], b[key], part);
  return out;
}
