/**
 * A stall with cans on its shelves, and what you throw at them: physics only. It knows no rules, and no picture. The
 * same layout and the same throws give the same end on every device, to the last bit: so only + - * / and the square
 * root in here.
 */
import { type Engine, POSE } from "../engine";
import type { Three } from "../turn";
import {
  BALLS,
  type BallName,
  type Gun,
  LIGHTEST,
  THINGS,
  type ThingName,
  TIN,
  WOOD,
} from "./things";

/** Where something stands. Its middle is half its height above `y`. */
export interface Stand {
  what: ThingName;
  x: number;
  /** What it stands on. */
  y: number;
  z?: number;
}
export interface Shelf {
  x: number;
  /** Its top. */
  y: number;
  wide: number;
  deep: number;
}
export interface Layout {
  shelves: readonly Shelf[];
  things: readonly Stand[];
  /** How far its two sides are from the middle. Default: so far away that nobody sees them. */
  sides?: number;
}
/** How thick a shelf is. */
export const THICK = 3;

/** Something loose. Its place in `items` is its number in the engine. */
export interface Item {
  what: ThingName | BallName;
  can: boolean;
  ball: boolean;
  from: Three;
  /** It fell over, or off its shelf. Once it is down it stays down. */
  down: boolean;
}
export interface Hit {
  /** Centimetres a second. */
  speed: number;
  at: Three;
  /** The numbers of what met: one when it came against something that stands still. */
  items: readonly number[];
}

/** Where the ball leaves your hand: at your shoulder, and a bit to the side that you throw to. */
export const HAND = { y: 16, z: 200, aside: 0.3 } as const;
/** Lower than this lies what has nothing to do with it any more. */
const GONE = -45;
/** It fell this far: off its shelf. */
const FELL = 14;
const G = 981;

/** The floor, and what hangs at the back. */
export const [FLOOR, BACK] = [-90, -60] as const;
const ROOM = [
  { at: [0, FLOOR - 15, 0], size: [800, 30, 800], grip: 0.5, bounce: 0.3 },
  { at: [0, 90, BACK - 20], size: [800, 420, 40], grip: 0.6, bounce: 0.05 },
] as const;
const SIDES = 130;

/** So far from a place, that way. */
export const along = ([x, y, z]: Three, [a, b, c]: Three, far: number): Three => [
  x + a * far,
  y + b * far,
  z + c * far,
];
const highOf = (what: ThingName) => {
  const t = THINGS[what];
  return t.can ? t.high : t.size[1];
};

export interface Stall {
  readonly items: readonly Item[];
  /** Cans that still stand. */
  readonly left: number;
  /** A ball that flies through this place. Returns its number. */
  throwBall(ball: BallName, to: Three): number;
  /** A shot from the eye at this place. Gives what it hit, and where. */
  shoot(gun: Gun, eye: Three, to: Three): { item: number; at: Three }[];
  /** What a straight line comes to first. Balls do not count. */
  first(from: Three, way: Three): { item: number; at: Three } | null;
  /** 1/60 of a second. */
  step(): Hit[];
  /** Nothing moves any more that could still change something. */
  readonly calm: boolean;
  /** `POSE` numbers for every item. A copy. */
  poses(): Float32Array;
}

export function createStall(engine: Engine, layout: Layout): Stall {
  const world = engine.open();
  for (const wall of ROOM) world.still(wall);
  const beside = (layout.sides ?? SIDES) + 20;
  for (const x of [-beside, beside]) {
    world.still({ at: [x, 90, 100], size: [40, 420, 600], grip: 0.6, bounce: 0.05 });
  }
  for (const { x, y, wide, deep } of layout.shelves) {
    world.still({ at: [x, y - THICK / 2, 0], size: [wide, THICK, deep], grip: 0.35, bounce: 0.3 });
  }
  const items: Item[] = [];
  for (const { what, x, y, z = 0 } of layout.things) {
    const thing = THINGS[what];
    const at: Three = [x, y + highOf(what) / 2, z];
    const weight = thing.weight;
    if (thing.can) world.can({ ...TIN, ...thing, weight, at });
    else world.block({ ...WOOD, size: [...thing.size], weight, at });
    items.push({ what, can: thing.can, ball: false, from: at, down: false });
  }
  let poses = world.poses().slice();
  const p = (i: number, k: number) => poses[i * POSE + k] as number;
  /** How upright it stands: 1 is straight up, 0 lies on its side. */
  const upright = (i: number) => 1 - 2 * (p(i, 3) * p(i, 3) + p(i, 5) * p(i, 5));
  const fast = (i: number) => p(i, 7) * p(i, 7) + p(i, 8) * p(i, 8) + p(i, 9) * p(i, 9);
  const isDown = (i: number, { from }: Item) =>
    Math.abs(upright(i)) < 0.5 || p(i, 1) < from[1] - FELL;

  const first: Stall["first"] = (from, way) => {
    let best: { item: number; far: number } | null = null;
    for (const [item, { ball }] of items.entries()) {
      const far = ball ? null : world.line(item, from, way);
      if (far !== null && (!best || far < best.far)) best = { item, far };
    }
    if (!best) return null;
    const { item, far } = best;
    return { item, at: along(from, way, far) };
  };

  return {
    items,
    get left() {
      return items.filter((i) => i.can && !i.down).length;
    },
    throwBall(name, [x, wanted, z]) {
      const ball = BALLS[name];
      let y = wanted;
      // At the edge of a shelf, or just above it: the ball goes over it, as anybody would throw it.
      for (const shelf of layout.shelves) {
        const over = shelf.y + ball.radius + 0.4;
        const beside = Math.abs(x - shelf.x) > shelf.wide / 2 + ball.radius;
        if (!beside && y > shelf.y - THICK - 1 && y < over) y = over;
      }
      const at: Three = [x * HAND.aside, HAND.y, HAND.z];
      const [dx, dy, dz] = [x - at[0], y - at[1], z - at[2]];
      const t = Math.sqrt(dx * dx + dz * dz) / ball.speed;
      const i = world.ball({ ...ball, at });
      world.kick(i, [dx / t, (dy + 0.5 * G * t * t) / t, dz / t], [-14, 0, 0]);
      items.push({ what: name, can: false, ball: true, from: at, down: false });
      poses = world.poses().slice();
      return i;
    },
    shoot({ push, pieces }, eye, [x, y, z]) {
      const hits: { item: number; at: Three }[] = [];
      for (const [aside, up] of pieces) {
        const d: Three = [x + aside - eye[0], y + up - eye[1], z - eye[2]];
        const long = Math.sqrt(d[0] * d[0] + d[1] * d[1] + d[2] * d[2]);
        const way: Three = [d[0] / long, d[1] / long, d[2] / long];
        const hit = first(eye, way);
        if (!hit) continue;
        const thing = THINGS[(items[hit.item] as Item).what as ThingName];
        const much = Math.min(push, thing.weight * LIGHTEST);
        world.push(hit.item, hit.at, [way[0] * much, way[1] * much, way[2] * much]);
        hits.push(hit);
      }
      return hits;
    },
    first,
    step() {
      world.frame();
      poses = world.poses().slice();
      for (const [i, item] of items.entries()) {
        if (item.can && !item.down && isDown(i, item)) item.down = true;
      }
      return world.knocks.map(({ speed, at, thing, other }) => ({
        ...{ speed, at },
        items: "thing" in other ? [thing, other.thing] : [thing],
      }));
    },
    get calm() {
      return items.every((_, i) => p(i, 1) < GONE || fast(i) < 9);
    },
    poses: () => poses,
  };
}
