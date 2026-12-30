/**
 * A stall on the screen that runs: the steps, the picture and the sound of it. For a page of its own, and for a machine in
 * another game. It knows no turns, no stars and no money: it says what happens, and whoever asked for it does something with that.
 */
import {
  aside,
  type Camera,
  createDesk,
  createSharpness,
  createStage,
  type Desk,
  type Moment,
  type Note,
  type Screen,
  type Things,
} from "@games/stage";
import { type Engine, POSE } from "../engine";
import { back, type Quat, type Three, unit } from "../turn";
import {
  createCans,
  DENTS,
  type Dent,
  dentOf,
  FULL_LABEL,
  type ShownBall,
  type ShownCan,
  type ShownStall,
  type ShownWood,
} from "./draw";
import { COUNTER, type PlaceLook } from "./look";
import { CAN_VOICES, type CanVoice, heardOfCans } from "./sound";
import { along, createStall, type Hit, type Item, type Layout, type Stall } from "./stall";
import { BALLS, type BallName, GUNS, type GunName } from "./things";

/** Steps in a second, always. More of them for a slow picture, never longer ones. */
const STEPS = 60;
const FRAME = 1000 / STEPS;
/** More steps than this in one picture, and the stall goes slower instead of the phone. */
const CATCH_UP = 3;
const SHARP = 2;
/** The last can that wobbles: so slow, and at most so many seconds for one throw. */
const [SLOW, SLOW_FOR] = [0.35, 0.9];

/** What somebody throws, or shoots with. */
export type Tool = BallName | GunName;
const isBall = (tool: Tool): tool is BallName => tool in BALLS;
/** A place on the picture, in CSS pixels. */
export interface Spot {
  x: number;
  y: number;
}

export interface GalleryOptions {
  look: PlaceLook;
  layout: Layout;
  /** What lies ready on the counter. It is asked for every picture. */
  ready: () => { tool: Tool; many: number };
  /** After every step, with how many cans stood before it. */
  stepped?: (before: number) => void;
  /** The stall stays still, and there is no slow motion. */
  calm?: boolean;
  /** How loud, from 0 to 1. */
  volume?: number;
}
export interface Gallery {
  /** What stands and lies there now. */
  readonly stall: Stall;
  /** So many cans there were when it began. */
  readonly all: number;
  /** Seconds since the last throw. */
  readonly since: number;
  /** Switch it off with `on`, and play a tune of your own. It wakes up by itself when somebody touches the page. */
  readonly sound: Desk<CanVoice>;
  /** All lamps blink. Until the next `open`. */
  glad: boolean;
  /** Other things on the shelves, as in the beginning. */
  open(layout: Layout): void;
  /** Throws or shoots at this place on the picture. Whether somebody may is not asked here. */
  fire(tool: Tool, x: number, y: number): void;
  /** Where the middle of what stands there is: a ring to aim with begins there. */
  middle(): Spot;
  /** Just above the middle one of what lies ready. */
  counter(): Spot;
  /** CSS pixels, with what lies over it. */
  resize(screen: Screen): void;
  /** Draws it once more, for who wants to copy the canvas: it is empty after its frame. */
  paint(): void;
  dispose(): void;
}

/** Notes one after the other, as many seconds apart. */
export const tune = (
  notes: readonly number[],
  apart: number,
  seconds: number,
  loud: number,
): Note[] => notes.map((hz, i) => ({ hz, after: i * apart, seconds, loud }));

/** A straight line from the eye through a place on the screen. */
export function lineOf(camera: Camera, x: number, y: number, width: number, height: number) {
  const m = (i: number) => camera.matrix[i] as number;
  const [sx, sy] = [(x / width) * 2 - 1, 1 - (y / height) * 2];
  // Where both of these are nothing it is on that place of the screen: so the line is square to the two of them.
  const row = (r: 0 | 1, s: number): Three => [
    m(r) - s * m(3),
    m(4 + r) - s * m(7),
    m(8 + r) - s * m(11),
  ];
  const [a, b] = [row(0, sx), row(1, sy)];
  const c: Three = [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
  const l = Math.hypot(...c) * (c[2] > 0 ? -1 : 1);
  const from: Three = [camera.eye[0], camera.eye[1], camera.eye[2]];
  return { from, way: [c[0] / l, c[1] / l, c[2] / l] as Three };
}
/** A direction in the world, as somebody sees it who is turned like that. */
function turnBack(q: Quat, [x, y, z]: Three): Three {
  const [a, b, c, w] = back(q);
  const [tx, ty, tz] = [2 * (b * z - c * y), 2 * (c * x - a * z), 2 * (a * y - b * x)];
  return [
    x + w * tx + (b * tz - c * ty),
    y + w * ty + (c * tx - a * tz),
    z + w * tz + (a * ty - b * tx),
  ];
}
/** Something of the light has to move, or lamps look painted. */
const lampsAt = (many: number, time: number, glad: boolean) =>
  Array.from({ length: many }, (_, i) =>
    glad
      ? (Math.floor(time * 7) + i) % 2
      : 0.55 + 0.45 * Math.max(0, Math.sin(time * 2.4 - i * 0.62)),
  );
type Scene = Moment & { stall: ShownStall };

/** It fails when there is no WebGL 2. */
export function createGallery(
  canvas: HTMLCanvasElement,
  engine: Engine,
  options: GalleryOptions,
): Gallery {
  const { stepped = () => {}, calm: still = false, volume = 1, ready } = options;
  const { look, parts, forms, signs, show, lamps } = options.look;
  const stage = createStage<Scene>(
    canvas,
    look,
    {
      ...{ parts, show, ...(forms && { forms }), ...(signs && { signs }) },
      reach: { from: [-70, -92, -66], to: [70, 116, 90] },
    },
    (gl): Things<Scene> => {
      const cans = createCans(gl);
      return { load: (scene) => cans.set(scene.stall), shade: cans.shade, draw: cans.draw };
    },
  );
  // Measured: 42 cans and an iron ball reach 0.96 of what a speaker can do. At 0.9 they went over it.
  const sound = createDesk({ voices: CAN_VOICES, volume: 0.55 * volume, wide: 60 });
  const tap = () => sound.tap();
  document.addEventListener("pointerdown", tap);
  document.addEventListener("keydown", tap);

  let stall: Stall = createStall(engine, options.layout);
  let all = stall.left;
  let was = stall.poses();
  /** The dents of every can, by its number. */
  let dents = new Map<number, Dent[]>();
  let [owed, hold, since, slowed, shake, time] = [0, 0, 0, 0, 0, 0];
  let glad = false;
  /** Balls that hit something already. */
  const struck = new Set<number>();

  // ---- the picture
  let screen: Screen | null = null;
  const sharpness = createSharpness(Math.min(devicePixelRatio || 1, SHARP));
  const redo = () => screen && stage.resize(screen, sharpness.dots);
  const labelOf = (i: number, { what }: Item) =>
    what === "full" ? FULL_LABEL : (what === "drink" ? 3 : 0) + (i % 3);
  const lying = (): ShownBall[] => {
    const { tool, many } = ready();
    const what = isBall(tool) ? tool : tool === "cork" ? "cork" : "shell";
    const radius = what === "golf" ? 2.15 : what === "cork" || what === "shell" ? 2 : 4;
    // Closer together when there are many: the narrowest phone still shows them all.
    const apart = Math.min(10.5, 66 / Math.max(1, many - 1));
    return Array.from({ length: many }, (_, i) => ({
      ...{ what, radius, turn: unit([0.2, 0.3 * i, -0.15, 1]) },
      at: [(i - (many - 1) / 2) * apart, COUNTER.y + radius, COUNTER.z] as Three,
    }));
  };
  /** Everything as it is `part` of the way from the step before to the last one. */
  const shown = (part: number): ShownStall => {
    const is = stall.poses();
    const cans: ShownCan[] = [];
    const woods: ShownWood[] = [];
    const balls: ShownBall[] = lying();
    for (const [i, item] of stall.items.entries()) {
      const o = i * POSE;
      const known = o + POSE <= was.length;
      const n = (k: number) => {
        const now = is[o + k] as number;
        return known ? (was[o + k] as number) + (now - (was[o + k] as number)) * part : now;
      };
      const at: Three = [n(0), n(1), n(2)];
      // Two turns of one sixtieth of a second are so close that a straight line does.
      const turn = unit([n(3), n(4), n(5), n(6)]);
      if (item.can) {
        cans.push({
          ...{ what: item.what as ShownCan["what"], at, turn, label: labelOf(i, item) },
          // The words look at you, more or less.
          ...{ around: 0.25 + (((i * 7) % 5) - 2) * 0.022, dents: dents.get(i) ?? [] },
        });
      } else if (item.ball) balls.push({ what: item.what as BallName, at, turn });
      else woods.push({ what: item.what as ShownWood["what"], at, turn });
    }
    return { cans, woods, balls };
  };
  const draw = (part: number) => {
    const camera =
      shake > 0.0004 ? aside(stage.camera, Math.sin(time * 67) * shake, [0, 0, 0]) : undefined;
    const lit = lampsAt(lamps, time, glad);
    stage.draw({ stall: shown(part), lamps: lit, ...(camera && { camera }) });
  };

  // ---- what happens
  const dent = (i: number, at: Three, speed: number) => {
    const item = stall.items[i];
    if (!item?.can) return;
    const deep = dentOf(speed, item.what as ShownCan["what"]);
    if (deep < 0.12) return;
    const p = stall.poses();
    const n = (k: number) => p[i * POSE + k] as number;
    const local = turnBack([n(3), n(4), n(5), n(6)], [at[0] - n(0), at[1] - n(1), at[2] - n(2)]);
    const own = dents.get(i) ?? [];
    own.push({ at: local, deep });
    // Only the deepest ones are kept.
    own.sort((a, b) => b.deep - a.deep).length = Math.min(own.length, DENTS);
    dents.set(i, own);
  };
  const felt = (hits: readonly Hit[], slow: number) => {
    sound.hits((room) => heardOfCans(hits, stall.items, slow).slice(0, room));
    for (const { speed, at, items } of hits) {
      for (const i of items) dent(i, at, speed);
      const ball = items.find((i) => stall.items[i]?.ball);
      if (ball === undefined || items.length < 2 || speed < 400 || struck.has(ball)) continue;
      // The first touch: time stands still for a moment, and the stall shakes.
      struck.add(ball);
      if (still) continue;
      hold = 2.5;
      shake = Math.min(0.012, 0.003 + speed / 260000);
    }
  };
  const step = (slow: number) => {
    was = stall.poses();
    const before = stall.left;
    felt(stall.step(), slow);
    time += 1 / STEPS;
    since += 1 / STEPS;
    stepped(before);
  };

  /** The last can wobbles: will it fall? */
  const wobbles = () => {
    if (stall.left !== 1 || since < 0.1 || slowed > SLOW_FOR || still) return false;
    const i = stall.items.findIndex((item) => item.can && !item.down);
    const p = stall.poses();
    const n = (k: number) => p[i * POSE + k] as number;
    return Math.hypot(n(7), n(8), n(9)) > 20;
  };
  let [last, frame] = [0, 0];
  const picture = (now: number) => {
    frame = requestAnimationFrame(picture);
    const took = Math.min(now - last, 250);
    last = now;
    if (sharpness.saw(took)) redo();
    const slow = wobbles() ? SLOW : 1;
    if (slow < 1) slowed += took / 1000;
    if (hold > 0) hold -= took / FRAME;
    else owed += took * slow;
    let ran = 0;
    while (owed >= FRAME && ran < CATCH_UP) {
      step(slow);
      owed -= FRAME;
      ran++;
    }
    if (owed > FRAME) owed = 0;
    shake *= Math.exp(-took / 70);
    draw(Math.min(1, owed / FRAME));
  };
  frame = requestAnimationFrame((now) => {
    last = now;
    picture(now);
  });

  return {
    get stall() {
      return stall;
    },
    get all() {
      return all;
    },
    get since() {
      return since;
    },
    sound,
    get glad() {
      return glad;
    },
    set glad(on) {
      glad = on;
    },
    open(layout) {
      stall = createStall(engine, layout);
      all = stall.left;
      was = stall.poses();
      dents = new Map();
      struck.clear();
      [owed, hold, since, slowed] = [0, 0, 0, 0];
      glad = false;
    },
    fire(tool, x, y) {
      if (!screen) return;
      const { from, way } = lineOf(stage.camera, x, y, screen.width, screen.height);
      // Nothing there: then through the middle of the shelf.
      const to = stall.first(from, way)?.at ?? along(from, way, -from[2] / way[2]);
      [since, slowed] = [0, 0];
      if (isBall(tool)) {
        stall.throwBall(tool, to);
        sound.hits(() => [{ what: "air", loud: 0.16, x: to[0] }]);
        return;
      }
      const loud = tool === "shot" ? 0.9 : 0.6;
      sound.hits(() => [{ what: tool, loud, x: 0 }]);
      const speed = tool === "shot" ? 520 : 640;
      const hits = stall.shoot(GUNS[tool], from, to);
      felt(
        hits.map(({ item, at }) => ({ speed, at, items: [item] })),
        1,
      );
    },
    middle() {
      const high = stall.items.filter((i) => i.can).map((i) => i.from[1]);
      const y = high.length > 0 ? (Math.min(...high) + Math.max(...high)) / 2 : 10;
      return stage.camera.onScreen([0, y, 4]);
    },
    counter: () => stage.camera.onScreen([0, COUNTER.y + 8.5, COUNTER.z]),
    resize(next) {
      screen = next;
      redo();
    },
    paint: () => draw(1),
    dispose() {
      cancelAnimationFrame(frame);
      document.removeEventListener("pointerdown", tap);
      document.removeEventListener("keydown", tap);
      sound.dispose();
      stage.dispose();
    },
  };
}
