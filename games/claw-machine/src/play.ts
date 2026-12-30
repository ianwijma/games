import {
  createDrawer,
  createMotion,
  createSharpness,
  createSound,
  type Engine,
  type Note,
  STEPS,
  type Toy,
} from "@games/claw";
import { copyOf, soundStore } from "@games/react";
import {
  type Dice,
  fill,
  found,
  type Game,
  isRecord,
  newRun,
  type Over,
  overBy,
  played,
  type Run,
  type Way,
  type Win,
  win,
} from "./game";
import { createLights } from "./lights";
import { siteLook } from "./look";
import { clawOf, lowOf, type Setup } from "./setup";
import { readBest, readSave, readShelf, writeBest, writeSave, writeShelf } from "./store";
import { TOYS } from "./toys";

/** More steps than this in one picture, and the machine goes slower instead of the phone. */
const CATCH_UP = 3;
const SAVE_EVERY = 10_000;
/** At most this many device pixels for one of the page. */
const SHARP = 2;
/** So far you can lean over to look from the side, in radians. */
const LEAN = 0.42;
/** Steps after the last play before it says that it is over: first you see what you won. */
const REST = 100;
/** So many toys always lie within reach in a box that you play empty: else those in the corners come closer. */
const CLOSE = 3;
/** The last seconds to aim are heard, and seen. */
export const HURRY = 5;

/** What the screen around the machine shows. */
export interface Hud {
  /** How many different toys you have. */
  found: number;
  shelf: readonly number[];
  plays: number;
  /** The claw waits for you. */
  ready: boolean;
  /** Toys still fall in. */
  filling: boolean;
  /** Null when you play as long as you like. */
  run: Run | null;
  /** Toys in the box, when you play it empty. Else null: new ones keep coming. */
  toys: number | null;
  /** Seconds that you still have to aim. Null without a clock. */
  seconds: number | null;
  /** It is over, and why. */
  over: Over | null;
}

export interface Play {
  readonly hud: Hud;
  /** Calls when `hud` has changed. */
  watch(listener: () => void): () => void;
  onWin(listener: (win: Win) => void): () => void;
  /** The stick, from -1 to 1: `x` to the right, `y` down, to you. */
  steer(x: number, y: number): void;
  drop(): void;
  /** Leans over, so far more to the right (radians). */
  lean(by: number): void;
  /** Looks straight from the front again. */
  straight(): void;
  /** A new game on the same machine: a new box, and all plays again. Your shelf stays. */
  again(): void;
  /** Takes everything from your shelf, and starts again. */
  emptyShelf(): void;
  /** `bars`: how much of the top and the bottom lies under something else. */
  resize(width: number, height: number, bars: { top: number; bottom: number }): void;
  /** For somebody who tells us what is wrong: the machine as it looks now, and what the game knows. */
  picture(): HTMLCanvasElement | null;
  state(): Record<string, string | number | boolean>;
  dispose(): void;
}

const dice: Dice = (n) => Math.floor(Math.random() * n);
const shapes = TOYS.map((toy) => toy.shape);
/** The tag says the same as the kind here: a toy is worth what it is. */
const toysOf = (kinds: readonly number[]): Toy[] => kinds.map((kind) => ({ kind, tag: kind }));

const tune = (notes: readonly number[], apart: number, seconds: number, loud: number): Note[] =>
  notes.map((hz, i) => ({ hz, after: i * apart, seconds, loud }));
const AGAIN = tune([659, 880], 0.1, 0.22, 0.2);
const NEW = tune([523, 659, 784, 1047], 0.09, 0.3, 0.24);
const GOLD = tune([523, 659, 784, 1047, 1319, 1568, 2093], 0.085, 0.42, 0.26);
const END = tune([784, 659, 523], 0.14, 0.34, 0.2);
const TICK = tune([1175], 0, 0.05, 0.12);

/** A sheet lies over the machine, such as your shelf. Then nobody aims. */
const isCovered = () => document.querySelector("dialog[open]") !== null;

/**
 * One player at one machine: runs the physics, the rules, the picture and the sound. It goes on with what was
 * saved, or begins when there is nothing.
 */
export function startPlay(canvas: HTMLCanvasElement, engine: Engine, setup: Setup, way: Way): Play {
  const saved = readSave(way);
  const runs = () => (way === "plays" ? newRun(readBest(setup.level)) : null);
  const game: Game = { ...readShelf(), run: saved ? saved.run : runs() };
  const [claw, low] = [clawOf(setup), lowOf(setup)];
  const fresh = () => {
    const toys = toysOf(fill(game, [], setup.toys, dice));
    return engine.open({ seed: dice(2 ** 32), shapes, toys, claw });
  };
  let box = (saved && engine.load(saved.box, { seed: dice(2 ** 32), shapes, claw })) ?? fresh();
  const drawer = createDrawer(canvas, siteLook(), box.facts);
  let motion = createMotion();
  motion.keep(box);

  // ---- sound
  const sound = createSound({
    isHard: (kind) => TOYS[kind]?.rarity === "gold" || TOYS[kind]?.shape.grip !== 0.55,
  });
  sound.on = soundStore.get();
  const quiet = soundStore.subscribe(() => {
    sound.on = soundStore.get();
    // The switch is a tap as well.
    sound.tap();
  });
  const tap = () => sound.tap();
  document.addEventListener("pointerdown", tap);
  document.addEventListener("keydown", tap);

  // ---- what the page knows
  const watchers = new Set<() => void>();
  const winners = new Set<(win: Win) => void>();
  /** Steps that you aim now. They count from when you first move the claw: who only looks loses nothing. */
  let [aimed, aiming] = [0, false];
  const waits = () => box.phase === "steer" && !box.pouring;
  const ended = () => (waits() ? overBy(game.run, box.left, setup.refill) : null);
  /** What can change at any step. */
  const now = () => ({
    ready: waits() && !ended(),
    filling: box.pouring,
    seconds: setup.clock > 0 ? setup.clock - Math.floor(aimed / STEPS) : null,
    over: box.since > REST ? ended() : null,
  });
  const read = (): Hud => ({
    ...now(),
    found: found(game),
    shelf: [...game.shelf],
    plays: game.plays,
    run: game.run && { ...game.run },
    toys: setup.refill ? null : box.left,
  });
  let hud = read();
  const changed = () => {
    hud = read();
    for (const listener of watchers) listener();
  };

  // ---- the hand
  let [stickX, stickY] = [0, 0];
  let [lean, leaning] = [0, 0];
  const steer = () => {
    // Up on the stick is away from you, also when you look from the side.
    const [s, c] = [Math.sin(lean), Math.cos(lean)];
    box.stick(stickX * c + stickY * s, stickY * c - stickX * s);
  };

  const lights = createLights();
  /** The kinds in the box now. */
  const inBox = () => {
    const poses = box.poses();
    const first = poses.length - box.places * 9;
    return Array.from({ length: box.places }, (_, i) => poses[first + i * 9 + 7] as number).filter(
      (kind) => kind >= 0,
    );
  };
  const step = () => {
    leaning += (lean - leaning) * 0.18;
    steer();
    box.step();
    motion.keep(box);
    const poses = box.poses();
    sound.step(box, { rail: poses[6] as number, rope: poses[7] as number });
    for (const { kind } of box.fallen) {
      const news = win(game, kind);
      // At once: who closes the page after a record has it.
      if (game.run) writeBest(setup.level, game.run.won);
      lights.win();
      const gold = TOYS[kind]?.rarity === "gold";
      sound.notes(gold ? GOLD : news.fresh ? NEW : AGAIN);
      for (const listener of winners) listener(news);
      changed();
    }
    const { ready } = now();
    if (ready) {
      // Only between two plays: nobody wants a toy on the claw.
      if (setup.refill && box.left <= low)
        box.pour(toysOf(fill(game, inBox(), setup.toys - box.left, dice)));
      if (!setup.refill && !hud.ready) box.nudge(CLOSE);
      if (setup.clock > 0) tickOn();
    }
    const next = now();
    if ((Object.keys(next) as (keyof typeof next)[]).some((key) => next[key] !== hud[key])) {
      if (next.over && !hud.over) sound.notes(game.run && isRecord(game.run) ? GOLD : END);
      changed();
    }
    lights.step(!ready);
  };
  const drop = () => {
    if (ended() || !box.drop()) return;
    played(game);
    [aimed, aiming] = [0, false];
    changed();
  };
  const tickOn = () => {
    aiming ||= stickX !== 0 || stickY !== 0;
    if (!aiming || isCovered()) return;
    aimed++;
    const left = setup.clock - aimed / STEPS;
    if (left <= 0) return drop();
    if (left <= HURRY && aimed % STEPS === 0) sound.notes(TICK);
  };

  // ---- pictures
  const FRAME = 1000 / STEPS;
  let [last, owed, frame, savedAt] = [0, 0, 0, 0];
  const save = () => {
    writeShelf(game);
    writeSave(way, { box: box.save(), toys: box.left, setup, run: game.run });
  };
  const again = () => {
    box = fresh();
    motion = createMotion();
    motion.keep(box);
    game.run = runs();
    [aimed, aiming] = [0, false];
    changed();
  };
  let size: Parameters<Play["resize"]> | null = null;
  const sharpness = createSharpness(Math.min(devicePixelRatio || 1, SHARP));
  const redo = () => {
    if (!size) return;
    const [width, height, bars] = size;
    drawer.resize({ width, height, ...bars }, sharpness.dots);
  };
  /** `part`: how far it is from the step before to the last one. */
  const draw = (part: number) =>
    drawer.draw({
      ...motion.between(part),
      lamps: lights.all,
      lean: Math.abs(leaning) < 0.002 ? 0 : leaning,
    });
  const picture = (now: number) => {
    frame = requestAnimationFrame(picture);
    const took = now - last;
    last = now;
    if (sharpness.saw(took)) redo();
    owed += Math.min(took, 250);
    let ran = 0;
    while (owed >= FRAME && ran < CATCH_UP) {
      step();
      owed -= FRAME;
      ran++;
    }
    if (owed > FRAME) owed = 0;
    draw(Math.min(1, owed / FRAME));
    if (now - savedAt > SAVE_EVERY) {
      savedAt = now;
      save();
    }
  };
  frame = requestAnimationFrame((now) => {
    last = now;
    savedAt = now;
    picture(now);
  });
  // A phone may close the page at any time after it went out of sight.
  const hidden = () => document.visibilityState === "hidden" && save();
  document.addEventListener("visibilitychange", hidden);
  window.addEventListener("pagehide", save);

  return {
    get hud() {
      return hud;
    },
    watch(listener) {
      watchers.add(listener);
      return () => watchers.delete(listener);
    },
    onWin(listener) {
      winners.add(listener);
      return () => winners.delete(listener);
    },
    steer(x, y) {
      [stickX, stickY] = [x, y];
    },
    drop,
    lean(by) {
      lean = Math.max(-LEAN, Math.min(LEAN, lean + by));
    },
    straight() {
      lean = 0;
    },
    again,
    emptyShelf() {
      game.shelf.fill(0);
      game.plays = 0;
      again();
    },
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
      ...{ found: hud.found, plays: game.plays, won: game.shelf.reduce((a, b) => a + b, 0) },
      ...{ inBox: box.left, phase: box.phase, pouring: box.pouring },
      ...{ ...setup, way, playsLeft: game.run?.left ?? -1 },
    }),
    dispose() {
      cancelAnimationFrame(frame);
      document.removeEventListener("visibilitychange", hidden);
      window.removeEventListener("pagehide", save);
      document.removeEventListener("pointerdown", tap);
      document.removeEventListener("keydown", tap);
      quiet();
      save();
      sound.dispose();
      drawer.dispose();
    },
  };
}
