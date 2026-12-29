/** One player at one claw machine: the things, the lamps, the picture and the sound, sixty times a second. */
import {
  createDrawer,
  createMotion,
  createSound,
  type Engine,
  LAMPS,
  type Note,
  STEPS,
} from "@games/claw";
import { soundStore } from "@games/react";
import type { ClawView } from "../../casino/claw";
import { type PrizeId, prizeOf } from "../../casino/prizes";
import { loudNow } from "../loud";
import { type Kept, kindsOf, type Missed, startBox } from "./box";
import { BULBS, clawLook, LAMP, SCREENS } from "./look";

/** More steps than this in one picture, and the machine goes slower instead of the phone. */
const CATCH_UP = 3;
/** Milliseconds of one step. */
const FRAME = 1000 / STEPS;
/** At most so many device pixels for one of the page: it is all big pixels. */
const SHARP = 2;
/** So far they can lean over to look from the side, in radians. */
const LEAN = 0.42;
/** Steps that all lamps blink when something is theirs. */
const BLINKS = 130;
/** These do not clatter. The rest is hard, or full of something hard. */
const SOFT: ReadonlySet<PrizeId> = new Set<PrizeId>([
  ...(["bear", "bigbear", "teddy", "vest", "sandwich"] as const),
]);

const tune = (notes: readonly number[], apart: number, seconds: number, loud: number): Note[] =>
  notes.map((hz, n) => ({ hz, after: n * apart, seconds, loud }));
const WON = tune([784, 988, 1175, 1568, 1976], 0.08, 0.32, 0.28);
/** It hangs its head, but not for long. */
const MISSED = tune([330, 294, 247], 0.13, 0.22, 0.12);

/**
 * The boxes that somebody walked away from, by their number: everything lies there as they left it. The owner's device gives every
 * machine another number the next morning.
 */
const left = new Map<number, Kept>();
const MOST_LEFT = 12;

/** What the screen around the machine shows. */
export interface Hud {
  /** The claw waits for them. */
  ready: boolean;
  /** What came of the last play when nothing fell out. */
  missed: Missed | null;
}
export interface Play {
  readonly hud: Hud;
  /** How it stands now, says the owner's device. */
  hears(view: ClawView): void;
  /** The stick, from -1 to 1: `x` to the right, `y` down, to them. */
  steer(x: number, y: number): void;
  drop(): void;
  /** Leans over, so far more to the right (radians), or looks straight from the front again. */
  lean(by: number): void;
  straight(): void;
  /** `pixel`: how big its pixels are, 1 is usual. */
  resize(width: number, height: number, pixel: number): void;
  dispose(): void;
}

export function startPlay(
  canvas: HTMLCanvasElement,
  engine: Engine,
  first: ClawView,
  say: (what: number, much: number) => boolean,
  /** The `hud` changed. */
  changed: () => void,
): Play {
  const kinds = kindsOf(first.kind);
  const play = startBox(engine, first, say, left.get(first.seed));
  const { box } = play;
  let pixel = 1;
  const look = clawLook(first.kind, kinds, () => pixel);
  const drawer = createDrawer(canvas, look, box.facts);
  const motion = createMotion();
  motion.keep(box);

  const sound = createSound({
    volume: 0.8 * loudNow().all,
    isHard: (kind) => {
      const prize = kinds[kind] ?? -1;
      return prize >= 0 && !SOFT.has(prizeOf(prize).id as PrizeId);
    },
  });
  sound.on = soundStore.get();
  const quiet = soundStore.subscribe(() => {
    sound.on = soundStore.get();
  });
  const tap = () => sound.tap();
  document.addEventListener("pointerdown", tap);
  document.addEventListener("keydown", tap);
  // They touched something to stand here.
  tap();

  // ---- the lamps
  const lamps: number[] = Array(LAMPS).fill(0);
  let [steps, blinks] = [0, 0];
  const glow = (n: number, on: number, fast = 0.3) => {
    lamps[n] = (lamps[n] as number) + (on - (lamps[n] as number)) * fast;
  };
  const lights = (busy: boolean) => {
    steps += busy ? 2 : 1;
    if (blinks > 0) blinks--;
    const beat = Math.floor(blinks / 9) % 2;
    for (let n = 0; n < BULBS; n++) {
      // One light runs along them, and faster while the claw is at work.
      const at = (steps / 9) % BULBS;
      const far = Math.min(Math.abs(n - at), BULBS - Math.abs(n - at));
      glow(LAMP.bulbs + n, blinks > 0 ? (n + beat) % 2 : 0.4 + 0.6 * Math.max(0, 1 - far / 2));
    }
    // The police only looks up when something goes.
    const turn = Math.floor(steps / 10) % 2;
    for (const k of [0, 1]) glow(LAMP.roof + k, blinks > 0 && turn === k ? 1 : 0.12);
    for (let k = 0; k < SCREENS; k++) {
      // Somebody plays there.
      const flash = Math.sin(steps * 0.021 * (k + 2)) * Math.sin(steps * 0.013 + k * 1.7);
      glow(LAMP.screens + k, 0.6 + 0.3 * flash, 0.12);
    }
  };

  // ---- the hand
  let [stickX, stickY] = [0, 0];
  let [lean, leaning] = [0, 0];
  let hud: Hud = { ready: play.ready, missed: null };
  const show = (next: Hud) => {
    if (next.ready === hud.ready && next.missed === hud.missed) return;
    hud = next;
    changed();
  };
  const step = () => {
    leaning += (lean - leaning) * 0.18;
    // Up on the stick is away from them, also when they look from the side.
    const [s, c] = [Math.sin(lean), Math.cos(lean)];
    box.stick(stickX * c + stickY * s, stickY * c - stickX * s);
    const news = play.step();
    motion.keep(box);
    const poses = box.poses();
    sound.step(box, { rail: poses[6] as number, rope: poses[7] as number });
    let { missed } = hud;
    for (const what of news) {
      if (what === "out") {
        blinks = BLINKS;
        sound.notes(WON);
      } else {
        missed = what;
        sound.notes(MISSED);
      }
    }
    const ready = play.ready;
    lights(!ready);
    show({ ready, missed });
  };

  // ---- the picture
  let [last, owed, frame] = [0, 0, 0];
  const paint = (now: number) => {
    frame = requestAnimationFrame(paint);
    owed += Math.min(now - last, 250);
    last = now;
    for (let ran = 0; owed >= FRAME && ran < CATCH_UP; ran++) {
      step();
      owed -= FRAME;
    }
    if (owed > FRAME) owed = 0;
    drawer.draw({
      ...motion.between(Math.min(1, owed / FRAME)),
      lamps,
      lean: Math.abs(leaning) < 0.002 ? 0 : leaning,
    });
  };
  frame = requestAnimationFrame((now) => {
    last = now;
    paint(now);
  });

  return {
    get hud() {
      return hud;
    },
    hears: play.hears,
    steer(x, y) {
      [stickX, stickY] = [x, y];
    },
    drop() {
      if (play.drop()) show({ ready: false, missed: null });
    },
    lean(by) {
      lean = Math.max(-LEAN, Math.min(LEAN, lean + by));
    },
    straight() {
      lean = 0;
    },
    resize(width, height, next) {
      pixel = next;
      drawer.resize({ width, height }, Math.min(devicePixelRatio || 1, SHARP));
    },
    dispose() {
      cancelAnimationFrame(frame);
      document.removeEventListener("pointerdown", tap);
      document.removeEventListener("keydown", tap);
      quiet();
      left.delete(first.seed);
      left.set(first.seed, play.keep());
      for (const old of [...left.keys()].slice(0, -MOST_LEFT)) left.delete(old);
      sound.dispose();
      drawer.dispose();
    },
  };
}
