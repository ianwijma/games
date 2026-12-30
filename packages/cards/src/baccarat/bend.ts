/**
 * A card that lies face down and is bent open from any edge or corner: how it goes, and how far it may go. Pure.
 * Centimetres from the middle of the card, x to the right and y to you.
 *
 * It rolls over a stick that lies across the way of your finger. `way`: from the edge that you hold to the middle.
 * `fold`: how far the stick is from that edge.
 *
 * **Nothing shows before it may.** A page knows of a card only what it can be (`may`), and a pip that is not sure stays
 * out of sight. So nobody can see that it is a 6 while everybody else still thinks that it can be an 8.
 */
import { CARD } from "../motion/card";
import { KINDS, type May, PICTURE } from "./count";

export const [WIDE, LONG] = [CARD.width, CARD.long] as const;
/** How thick the stick is: its radius. */
export const ROLL = 0.6;
/** So far behind the fold the paper stands straight up, and from there on you see its face. */
const STANDS = (Math.PI / 2) * ROLL;
/** Half as wide as a pip is. */
export const PIP = 0.6;
/** An eye looks from your side, so it sees a bit under the bend before the paper stands up. */
const SPARE = 0.4;

export type Way = readonly [x: number, y: number];
export type Dot = readonly [x: number, y: number];

const [X, TOP, QUARTER, CENTRE] = [1.5, 2.9, 0.97, 1.45] as const;
const four = (x: number, y: number): Dot[] => [
  [-x, -y],
  [x, -y],
  [-x, y],
  [x, y],
];
const CORNERS = four(X, TOP);
const MIDDLES: Dot[] = [
  [-X, 0],
  [X, 0],
];
const QUARTERS = four(X, QUARTER);
const [UP, DOWN]: [Dot, Dot] = [
  [0, -CENTRE],
  [0, CENTRE],
];
/** Where the pips are, by kind. A picture has a frame instead. */
export const PIPS: readonly (readonly Dot[])[] = [
  [],
  [[0, 0]],
  [
    [0, -TOP],
    [0, TOP],
  ],
  [
    [0, -TOP],
    [0, 0],
    [0, TOP],
  ],
  CORNERS,
  [...CORNERS, [0, 0]],
  [...CORNERS, ...MIDDLES],
  [...CORNERS, ...MIDDLES, UP],
  [...CORNERS, ...MIDDLES, UP, DOWN],
  [...CORNERS, ...QUARTERS, [0, 0]],
  [...CORNERS, ...QUARTERS, UP, DOWN],
];
const has = (kind: number, [x, y]: Dot): boolean =>
  (PIPS[kind] ?? []).some((pip) => pip[0] === x && pip[1] === y);
/** Every place where some card has a pip. */
const PLACES: readonly Dot[] = [
  ...new Map(PIPS.flat().map((dot): [string, Dot] => [String(dot), dot])).values(),
];
/** These say which card it is. Nobody sees them before it falls open. */
export const SECRET = PLACES.filter(([x, y]) => x === 0 && Math.abs(y) < TOP);

// ---- what an edge tells

/** Which edges somebody has seen: 1 the short one, 2 the long one, 3 both. */
export type Edges = 0 | 1 | 2 | 3;
export const [SHORT, LONGSIDE] = [1, 2] as const;
/** The short edge: nothing is an ace, one pip in the middle a 2 or 3, two pips 4 to ten, and a line is a picture. */
const shortOf = (kind: number): string =>
  kind === PICTURE ? "line" : kind === 1 ? "none" : kind <= 3 ? "one" : "two";
/** The long edge: no pips is 1 to 3, two 4 or 5, three 6 to 8, four 9 or ten, and a line is a picture. */
const longOf = (kind: number): string =>
  kind === PICTURE ? "line" : kind <= 3 ? "none" : kind <= 5 ? "two" : kind <= 8 ? "three" : "four";
/** What a card can still be for who has seen these edges of it. `kind`: what it is, or any that looks the same there. */
export const afterEdges = (kind: number, edges: Edges): May =>
  KINDS.filter(
    (each) =>
      ((edges & SHORT) === 0 || shortOf(each) === shortOf(kind)) &&
      ((edges & LONGSIDE) === 0 || longOf(each) === longOf(kind)),
  );
/** What can be drawn of a card that can be all of these: only what they all have. */
export const surePips = (may: May): readonly Dot[] =>
  PLACES.filter((dot) => may.length > 0 && may.every((kind) => has(kind, dot))).filter(
    (dot) => may.length === 1 || !SECRET.includes(dot),
  );
/** It has a line around it: sure, sure not, or nobody knows. */
export const hasLine = (may: May): boolean | null =>
  may.every((kind) => kind === PICTURE) ? true : may.includes(PICTURE) ? null : false;

// ---- how it bends

/** How far a point of the card is from the edge that is held. It lies face down, so its left is on the right. */
export const depthOf = ([dx, dy]: Way, [x, y]: Dot): number =>
  -x * dx + y * dy + spanOf([dx, dy]) / 2;
/** From the edge that is held to the last corner. */
export const spanOf = ([dx, dy]: Way): number => WIDE * Math.abs(dx) + LONG * Math.abs(dy);
/** So deep a line lies in the card. */
const LINE = 0.55;

/**
 * How far it can be bent while nothing shows that `may` leaves open. The pips in the middle never show, also not when
 * it can only be one thing.
 */
export function farthest(way: Way, may: May): number {
  const open = PLACES.filter(
    (dot) => SECRET.includes(dot) || new Set(may.map((kind) => has(kind, dot))).size > 1,
  );
  const pips = Math.min(...open.map((dot) => depthOf(way, dot))) - PIP - SPARE;
  return Math.max(0, hasLine(may) === null ? Math.min(pips, LINE - SPARE) : pips) + STANDS;
}
/** The edge that a finger looks at when it bends this way. A corner tells what the short edge does. */
export const edgeOf = ([dx, dy]: Way): typeof SHORT | typeof LONGSIDE =>
  Math.abs(dx) > 2 * Math.abs(dy) ? LONGSIDE : SHORT;

/** How far the edge has come when so much of the card is off the table. */
const comes = (off: number) =>
  off < Math.PI * ROLL ? off - ROLL * Math.sin(off / ROLL) : 2 * off - Math.PI * ROLL;
/** And the other way round: how much is off the table when the edge came so far. */
export function lifted(far: number): number {
  if (far <= 0) return 0;
  if (far >= Math.PI * ROLL) return (far + Math.PI * ROLL) / 2;
  let [low, high] = [0, Math.PI * ROLL];
  for (let k = 0; k < 24; k++) {
    const middle = (low + high) / 2;
    if (comes(middle) < far) low = middle;
    else high = middle;
  }
  return low;
}

/** Closer to a corner than this, a finger holds the corner. */
const CORNER = 1.5;
/** The place on the edge that a finger takes hold of. */
export function grab([x, y]: Dot): Dot {
  const [w, l] = [WIDE / 2, LONG / 2];
  const [cx, cy] = [Math.max(-w, Math.min(w, x)), Math.max(-l, Math.min(l, y))];
  const [toSide, toEnd] = [w - Math.abs(cx), l - Math.abs(cy)];
  const side = toSide <= toEnd;
  return [
    side || toSide < CORNER ? Math.sign(cx || 1) * w : cx,
    !side || toEnd < CORNER ? Math.sign(cy || 1) * l : cy,
  ];
}

/** So far askew it can be bent, in radians: from an edge, and from a corner. */
const [ASKEW, ROUND] = [0.5, 0.86] as const;
/** Held at `hold`, with the finger at `to`: which way it bends, and how far the finger wants it. */
export function follow(hold: Dot, to: Dot): { way: Way; wants: number } {
  const [dx, dy] = [to[0] - hold[0], to[1] - hold[1]];
  const far = Math.hypot(dx, dy);
  const inwards = (at: number, half: number) => (Math.abs(at) > half - 0.01 ? -Math.sign(at) : 0);
  const [side, end] = [inwards(hold[0], WIDE / 2), inwards(hold[1], LONG / 2)];
  const straight = Math.atan2(end, side);
  const turn = Math.atan2(dy, dx) - straight;
  const off = Math.atan2(Math.sin(turn), Math.cos(turn));
  if (Math.abs(off) > Math.PI / 2 || far < 0.05) {
    return { way: [Math.cos(straight), Math.sin(straight)], wants: 0 };
  }
  // The first millimetres say nothing yet about where it goes.
  const most = side !== 0 && end !== 0 ? ROUND : ASKEW;
  const askew = Math.max(-most, Math.min(most, off)) * Math.min(1, far / 1.2);
  const way: Way = [Math.cos(straight + askew), Math.sin(straight + askew)];
  // `depthOf` looks at the face, so the point is turned round.
  return { way, wants: depthOf(way, [-hold[0], hold[1]]) + lifted(far) };
}

/**
 * Where a point of the card is when it is bent, and which way its face looks there: x and y as above, and up. The
 * shader does the same.
 */
export function bentAt(way: Way, fold: number, [x, y]: Dot): { at: Point3; face: Point3 } {
  const depth = depthOf(way, [x, y]);
  // On the table its left is on the right.
  const [px, py] = [-x, y];
  const off = fold - depth;
  if (off <= 0) return { at: [px, 0, py], face: [0, -1, 0] };
  const angle = Math.min(off / ROLL, Math.PI);
  const along = off > Math.PI * ROLL ? fold + off - Math.PI * ROLL : fold - ROLL * Math.sin(angle);
  const moved = along - depth;
  const [s, c] = [Math.sin(angle), Math.cos(angle)];
  return {
    at: [px + way[0] * moved, ROLL * (1 - c), py + way[1] * moved],
    face: [-way[0] * s, -c, -way[1] * s],
  };
}
type Point3 = readonly [x: number, up: number, y: number];
/** Where your eye is above the card. */
export const EYE: Point3 = [0, 26, 9];
