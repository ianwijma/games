/** One player at one coin pusher: the coins, the lamps, the picture and the sound, sixty times a second. */
import {
  COINS,
  createDrawer,
  createMotion,
  createSound,
  type Engine,
  LAMPS,
  type Note,
  STEPS,
} from "@games/chip-pusher";
import { soundStore } from "@games/react";
import { METER } from "../../casino/pusher";
import type { PusherView } from "../../casino/pusherview";
import { loudNow } from "../loud";
import { type Pictures, streetLook } from "./look";
import { ALL_ON, type Kept, type News, RUNS, startPush } from "./push";
import { LAMP } from "./street";

/** More steps than this in one picture, and the machine goes slower instead of the phone. */
const CATCH_UP = 3;
/** Milliseconds of one step. */
const FRAME = 1000 / STEPS;
/** At most so many device pixels for one of the page: it is all big pixels. */
const SHARP = 2;
/** How much of the way a lamp goes in one step, and how many steps the lantern on a roof stays on. */
const [GLOWS, CALLED] = [0.36, 75] as const;

const tune = (notes: readonly number[], apart: number, seconds: number, loud: number): Note[] =>
  notes.map((hz, n) => ({ hz, after: n * apart, seconds, loud }));
const TUNES: Readonly<Partial<Record<News, readonly Note[]>>> = {
  window: tune([1319, 1760], 0.07, 0.2, 0.2),
  blue: tune([1175, 1568], 0.09, 0.22, 0.2),
  full: tune([1047, 1319, 1568, 2093], 0.11, 0.3, 0.24),
  thing: tune([784, 988, 1175, 1568, 1976, 2349], 0.09, 0.4, 0.32),
};

/**
 * The tables that somebody stood up from, by their number. So the coins lie there as they left them, and nobody gets a new
 * table by sitting down again. The owner's device gives every machine another number the next morning.
 */
const left = new Map<number, Kept>();
const MOST_LEFT = 12;

export interface Play {
  /** How it stands now, says the owner's device. */
  hears(view: PusherView): void;
  drop(): void;
  /** One after the other, until it is false. */
  stream(on: boolean): void;
  resize(width: number, height: number): void;
  /** The pictures of the things are there. */
  repaint(): void;
  dispose(): void;
}

export function startPlay(
  canvas: HTMLCanvasElement,
  engine: Engine,
  first: PusherView,
  say: (what: number, much: number) => boolean,
  pictures: () => Pictures,
): Play {
  let view = first;
  const push = startPush(engine, first, say, Math.random, left.get(first.seed));
  const { table } = push;
  const { machine, big } = first;
  let short = false;
  const look = streetLook({ machine, big, pot: () => view.pot, pictures, short: () => short });
  const drawer = createDrawer(canvas, look, table.facts);
  const motion = createMotion();
  motion.keep(table);

  const sound = createSound({
    volume: 0.7 * loudNow().all,
    ...(machine === "coins" && { voice: COINS }),
  });
  sound.on = soundStore.get();
  const quiet = soundStore.subscribe(() => {
    sound.on = soundStore.get();
  });
  const tap = () => sound.tap();
  document.addEventListener("pointerdown", tap);
  document.addEventListener("keydown", tap);
  // They touched something to sit down here.
  tap();

  // ---- the lamps
  const lamps: number[] = Array(LAMPS).fill(0);
  const called = { left: 0, right: 0 };
  const glow = (n: number, on: number) => {
    lamps[n] = (lamps[n] as number) + (on - (lamps[n] as number)) * GLOWS;
  };
  let steps = 0;
  const lights = () => {
    steps++;
    const { full } = push;
    // The light runs along the moon to the side where it comes from.
    const out = full ? ((full.steps - ALL_ON) / RUNS) * METER : 0;
    for (let n = 0; n < METER; n++) {
      const gone = (full?.from === "left" ? METER - 1 - n : n) < out;
      const on = full ? (gone ? 0 : 1) : Math.max(0, Math.min(1, push.lamps - n));
      glow(LAMP.moon + n, on);
    }
    // The window breathes, so you see that it is not just a light.
    const breath = 0.82 + 0.18 * Math.sin(steps * 0.07);
    for (let n = LAMP.window; n < LAMP.roof.left; n++) {
      glow(n, n - LAMP.window === push.lit ? breath : 0);
    }
    for (const side of ["left", "right"] as const) {
      called[side] = full?.from === side ? CALLED : Math.max(0, called[side] - 1);
      glow(LAMP.roof[side], called[side] > 0 ? 1 : 0);
    }
  };

  // ---- the hand
  let [streaming, wanted] = [false, false];
  const step = () => {
    if ((streaming || wanted) && push.drop()) wanted = false;
    const news = push.step();
    motion.keep(table);
    sound.hits(table.knocks);
    for (const what of news) {
      const own = TUNES[what];
      if (own) sound.notes(own);
    }
    lights();
  };

  // ---- the picture
  let [last, owed, frame] = [0, 0, 0];
  const draw = (part: number) =>
    drawer.draw({
      ...motion.between(part),
      ...{ slotX: push.slotAt(1 - part), next: push.next, lamps },
    });
  const paint = (now: number) => {
    frame = requestAnimationFrame(paint);
    owed += Math.min(now - last, 250);
    last = now;
    for (let ran = 0; owed >= FRAME && ran < CATCH_UP; ran++) {
      step();
      owed -= FRAME;
    }
    if (owed > FRAME) owed = 0;
    draw(Math.min(1, owed / FRAME));
  };
  frame = requestAnimationFrame((now) => {
    last = now;
    paint(now);
  });

  return {
    hears(next) {
      const { pot } = view;
      view = next;
      push.hears(next);
      if (next.pot !== pot) drawer.repaint("prize");
    },
    drop() {
      wanted = true;
    },
    stream(on) {
      streaming = on;
    },
    resize(width, height) {
      short = height < width * 1.3;
      drawer.resize({ width, height }, Math.min(devicePixelRatio || 1, SHARP));
    },
    repaint() {
      drawer.repaintPieces();
      drawer.repaint("prize");
    },
    dispose() {
      cancelAnimationFrame(frame);
      document.removeEventListener("pointerdown", tap);
      document.removeEventListener("keydown", tap);
      quiet();
      left.delete(first.seed);
      left.set(first.seed, push.keep());
      for (const old of [...left.keys()].slice(0, -MOST_LEFT)) left.delete(old);
      sound.dispose();
      drawer.dispose();
    },
  };
}
