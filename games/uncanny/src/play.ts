import { copyOf, soundStore } from "@games/react";
import { wantsCalm } from "@games/react/solo";
import {
  aside,
  type Camera,
  createDesk,
  createSharpness,
  createStage,
  type Moment,
  type Note,
  type Things,
} from "@games/stage";
import { back, type Engine, POSE, type Quat, type Three, unit } from "@games/tumble";
import {
  along,
  type BallName,
  CAN_VOICES,
  createCans,
  createStall,
  DENTS,
  type Dent,
  dentOf,
  FULL_LABEL,
  GUNS,
  type GunName,
  type Hit,
  heardOfCans,
  type Item,
  type ShownBall,
  type ShownCan,
  type ShownStall,
  type ShownWood,
  type Stall,
} from "@games/tumble/cans";
import { canFire, canSwitch, fire, newRound, type Round, starsFor, type Tool } from "./game";
import { COUNTER, lookOf } from "./look";
import { type FullShelf, layoutOf } from "./shelves";

/** Steps in a second, always. More of them for a slow picture, never longer ones. */
const STEPS = 60;
const FRAME = 1000 / STEPS;
/** More steps than this in one picture, and the stall goes slower instead of the phone. */
const CATCH_UP = 3;
const SHARP = 2;
/** Seconds after the last can fell before it says so, and after the last ball before it gives up. */
const [GLAD, ENOUGH] = [0.6, 5];
/** The last can that wobbles: so slow, and at most so long for one throw. */
const [SLOW, SLOW_FOR] = [0.35, 0.9];

/** What the screen around the stall shows. */
export interface Hud {
  /** Turns that you still have, with the one that is going on. */
  turns: number;
  used: number;
  /** Shots that are left of this turn. 0: you may take something else. */
  shots: number;
  cans: number;
  all: number;
  tool: Tool;
  /** It is over: your stars, or how many cans still stand. */
  over: { stars: number } | { left: number } | null;
}
export interface Play {
  readonly hud: Hud;
  watch(listener: () => void): () => void;
  /** This shelf, from the start. */
  open(shelf: FullShelf): void;
  /** Throws or shoots at this place on the screen, in CSS pixels. */
  fire(x: number, y: number): void;
  take(tool: Tool): void;
  /** Where the middle of what stands there is on the screen: the ring begins there. */
  middle(): { x: number; y: number };
  /** Where the balls that are left lie on the screen: just above the middle one. */
  counter(): { x: number; y: number };
  resize(width: number, height: number, bars: { top: number; bottom: number }): void;
  picture(): HTMLCanvasElement | null;
  state(): Record<string, string | number | boolean>;
  dispose(): void;
}

const tune = (notes: readonly number[], apart: number, seconds: number, loud: number): Note[] =>
  notes.map((hz, i) => ({ hz, after: i * apart, seconds, loud }));
/** A bell more for every star, and one that says: not this time. */
const BELLS = [784, 988, 1319];
const LOST = tune([392, 330], 0.16, 0.28, 0.14);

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

type Scene = Moment & { stall: ShownStall };
/** Something of the light has to move, or lamps look painted. */
const lampsAt = (many: number, time: number, glad: boolean) =>
  Array.from({ length: many }, (_, i) =>
    glad
      ? (Math.floor(time * 7) + i) % 2
      : 0.55 + 0.45 * Math.max(0, Math.sin(time * 2.4 - i * 0.62)),
  );

/** One place, and one shelf after the other in it. `cleared` hears what you did, and `calm` keeps the stall from shaking. */
export function startPlay(
  canvas: HTMLCanvasElement,
  engine: Engine,
  first: FullShelf,
  options: { tool: Tool; cleared: (stars: number) => void },
): Play {
  const { look, parts, forms, signs, show, lamps } = lookOf(first.place.id);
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
  const still = wantsCalm();

  // ---- sound
  // Measured: 42 cans and an iron ball reach 0.96 of what a speaker can do. At 0.9 they went over it.
  const desk = createDesk({ voices: CAN_VOICES, volume: 0.55, wide: 60 });
  desk.on = soundStore.get();
  const quiet = soundStore.subscribe(() => {
    desk.on = soundStore.get();
    // The switch is a tap as well.
    desk.tap();
  });
  const tap = () => desk.tap();
  document.addEventListener("pointerdown", tap);
  document.addEventListener("keydown", tap);

  // ---- one go
  let shelf = first;
  let stall: Stall = createStall(engine, layoutOf(shelf));
  let round: Round = newRound(shelf.best);
  let tool = options.tool;
  let all = stall.left;
  let was = stall.poses();
  /** The dents of every can, by its number. */
  let dents = new Map<number, Dent[]>();
  let hud: Hud;
  let [owed, hold, since, slowed, glad, shake, time] = [0, 0, 0, 0, 0, 0, 0];
  let over: Hud["over"] = null;
  /** Balls that hit something already. */
  const struck = new Set<number>();

  const watchers = new Set<() => void>();
  const read = (): Hud => ({
    ...{ turns: round.turns + (round.shots > 0 ? 1 : 0), used: round.used, shots: round.shots },
    ...{ cans: stall.left, all, tool, over },
  });
  hud = read();
  const changed = () => {
    hud = read();
    for (const listener of watchers) listener();
  };
  const open = (next: FullShelf) => {
    shelf = next;
    stall = createStall(engine, layoutOf(shelf));
    round = newRound(shelf.best);
    all = stall.left;
    was = stall.poses();
    dents = new Map();
    struck.clear();
    [owed, hold, since, slowed, glad] = [0, 0, 0, 0, 0];
    over = null;
    changed();
  };

  // ---- the picture
  let size: Parameters<Play["resize"]> | null = null;
  const sharpness = createSharpness(Math.min(devicePixelRatio || 1, SHARP));
  const redo = () => {
    if (!size) return;
    const [width, height, bars] = size;
    stage.resize({ width, height, ...bars }, sharpness.dots);
  };
  const labelOf = (i: number, { what }: Item) =>
    what === "full" ? FULL_LABEL : (what === "drink" ? 3 : 0) + (i % 3);
  /** What lies ready on the counter: one for every turn that is left. */
  const ready = (): ShownBall[] => {
    const many = round.turns;
    const own =
      tool.kind === "ball" ? (tool.id as BallName) : tool.id === "cork" ? "cork" : "shell";
    const radius = own === "golf" ? 2.15 : own === "cork" || own === "shell" ? 2 : 4;
    // Closer together when there are many: the narrowest phone still shows them all.
    const apart = Math.min(10.5, 66 / Math.max(1, many - 1));
    return Array.from({ length: many }, (_, i) => ({
      ...{ what: own, radius, turn: unit([0.2, 0.3 * i, -0.15, 1]) },
      at: [(i - (many - 1) / 2) * apart, COUNTER.y + radius, COUNTER.z] as Three,
    }));
  };
  /** Everything as it is `part` of the way from the step before to the last one. */
  const shown = (part: number): ShownStall => {
    const is = stall.poses();
    const cans: ShownCan[] = [];
    const woods: ShownWood[] = [];
    const balls: ShownBall[] = ready();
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
    const lit = lampsAt(lamps, time, glad > 0 && over !== null);
    stage.draw({ stall: shown(part), lamps: lit, ...(camera && { camera }) });
  };

  // ---- what happens
  const dent = (i: number, at: Three, speed: number) => {
    const item = stall.items[i];
    if (!item?.can) return;
    const deep = dentOf(speed, item.what as ShownCan["what"]);
    if (deep < 0.12) return;
    const p = stall.poses().subarray(i * POSE, i * POSE + 7);
    const [x, y, z, ...q] = p as unknown as [
      number,
      number,
      number,
      number,
      number,
      number,
      number,
    ];
    const local = turnBack(q as unknown as Quat, [at[0] - x, at[1] - y, at[2] - z]);
    const own = dents.get(i) ?? [];
    own.push({ at: local, deep });
    // Only the deepest ones are kept.
    own.sort((a, b) => b.deep - a.deep).length = Math.min(own.length, DENTS);
    dents.set(i, own);
  };
  const felt = (hits: readonly Hit[], slow: number) => {
    desk.hits((room) => heardOfCans(hits, stall.items, slow).slice(0, room));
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
    if (over) return;
    if (stall.left === 0) {
      glad += 1 / STEPS;
      if (glad > GLAD) {
        const stars = starsFor(shelf.best, round.used);
        over = { stars };
        desk.notes(tune(BELLS.slice(0, stars), 0.17, 0.42, 0.22));
        options.cleared(stars);
        changed();
        return;
      }
    } else if (!canFire(round) && (since > ENOUGH || (since > 0.8 && stall.calm))) {
      over = { left: stall.left };
      desk.notes(LOST);
      changed();
      return;
    }
    if (stall.left !== before) changed();
  };

  let [last, frame] = [0, 0];
  /** The last can wobbles: will it fall? */
  const wobbles = () => {
    if (over || stall.left !== 1 || since < 0.1 || slowed > SLOW_FOR || still) return false;
    const i = stall.items.findIndex((item) => item.can && !item.down);
    const v = stall.poses().subarray(i * POSE + 7, i * POSE + POSE);
    return Math.hypot(v[0] as number, v[1] as number, v[2] as number) > 20;
  };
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
    get hud() {
      return hud;
    },
    watch(listener) {
      watchers.add(listener);
      return () => watchers.delete(listener);
    },
    open,
    fire(x, y) {
      if (over || !size || !canFire(round)) return;
      const { from, way } = lineOf(stage.camera, x, y, size[0], size[1]);
      // Nothing there: then through the middle of the shelf.
      const to = stall.first(from, way)?.at ?? along(from, way, -from[2] / way[2]);
      fire(round, tool);
      [since, slowed] = [0, 0];
      if (tool.kind === "ball") {
        stall.throwBall(tool.id as BallName, to);
        desk.hits(() => [{ what: "air", loud: 0.16, x: to[0] }]);
      } else {
        const gun = tool.id as GunName;
        desk.hits(() => [{ what: gun, loud: gun === "shot" ? 0.9 : 0.6, x: 0 }]);
        const hits = stall.shoot(GUNS[gun], from, to);
        felt(
          hits.map(({ item, at }) => ({ speed: gun === "shot" ? 520 : 640, at, items: [item] })),
          1,
        );
      }
      changed();
    },
    take(next) {
      if (!canSwitch(round) || next.id === tool.id) return;
      tool = next;
      changed();
    },
    middle() {
      const high = stall.items.filter((i) => i.can).map((i) => i.from[1]);
      const y = high.length > 0 ? (Math.min(...high) + Math.max(...high)) / 2 : 10;
      return stage.camera.onScreen([0, y, 4]);
    },
    counter: () => stage.camera.onScreen([0, COUNTER.y + 8.5, COUNTER.z]),
    resize(...next) {
      size = next;
      redo();
    },
    picture() {
      // Copied right away: this canvas is empty again after its frame.
      draw(1);
      return copyOf(canvas);
    },
    state: () => ({
      ...{ place: shelf.place.id, shelf: shelf.name, tool: tool.id, turnsUsed: round.used },
      ...{ turnsLeft: round.turns, shots: round.shots, standing: stall.left, cans: all },
    }),
    dispose() {
      cancelAnimationFrame(frame);
      document.removeEventListener("pointerdown", tap);
      document.removeEventListener("keydown", tap);
      quiet();
      desk.dispose();
      stage.dispose();
    },
  };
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
