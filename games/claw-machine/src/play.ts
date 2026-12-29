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
import { type Dice, FULL, fill, found, type Game, LOW, newGame, type Win, win } from "./game";
import { createLights } from "./lights";
import { siteLook } from "./look";
import { readSave, writeSave } from "./store";
import { TOYS } from "./toys";

/** More steps than this in one picture, and the machine goes slower instead of the phone. */
const CATCH_UP = 3;
const SAVE_EVERY = 10_000;
/** At most this many device pixels for one of the page. */
const SHARP = 2;
/** So far you can lean over to look from the side, in radians. */
const LEAN = 0.42;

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
  /** Takes out all toys and fills the box again. Your shelf stays. */
  refill(): void;
  /** `bars`: how much of the top and the bottom lies under something else. */
  resize(width: number, height: number, bars: { top: number; bottom: number }): void;
  /** For somebody who tells us what is wrong: the machine as it looks now, and what the game knows. */
  picture(): HTMLCanvasElement | null;
  state(): Record<string, string | number | boolean>;
  /** From now on this game is not kept: somebody starts a new one. */
  discard(): void;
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

/** One player at one machine: runs the physics, the rules, the picture and the sound. */
export function startPlay(canvas: HTMLCanvasElement, engine: Engine): Play {
  const saved = readSave();
  const game: Game = saved?.game ?? newGame();
  const fresh = () =>
    engine.open({ seed: dice(2 ** 32), shapes, toys: toysOf(fill(game, [], FULL, dice)) });
  /** What lies in the box, as places in `TOYS`. Kept here: the box only tells what falls out. */
  let box = (saved && engine.load(saved.box, { seed: dice(2 ** 32), shapes })) ?? fresh();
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
  const read = (): Hud => ({
    found: found(game),
    shelf: [...game.shelf],
    plays: game.plays,
    ready: box.phase === "steer" && !box.pouring,
    filling: box.pouring,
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
      lights.win();
      const gold = TOYS[kind]?.rarity === "gold";
      sound.notes(gold ? GOLD : news.fresh ? NEW : AGAIN);
      for (const listener of winners) listener(news);
      changed();
    }
    const ready = box.phase === "steer" && !box.pouring;
    // Only between two plays: nobody wants a toy on the claw.
    if (ready && box.left <= LOW) box.pour(toysOf(fill(game, inBox(), FULL - box.left, dice)));
    if (ready !== hud.ready || box.pouring !== hud.filling) changed();
    lights.step(!ready);
  };

  // ---- pictures
  const FRAME = 1000 / STEPS;
  let [last, owed, frame, savedAt] = [0, 0, 0, 0];
  let discarded = false;
  const save = () => {
    if (!discarded) writeSave(game, box.save());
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
    drop() {
      if (!box.drop()) return;
      game.plays++;
      changed();
    },
    lean(by) {
      lean = Math.max(-LEAN, Math.min(LEAN, lean + by));
    },
    straight() {
      lean = 0;
    },
    refill() {
      box = fresh();
      motion = createMotion();
      motion.keep(box);
      changed();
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
    }),
    discard() {
      discarded = true;
    },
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
