/**
 * All that moves, shines and sounds on one machine: the drums, the lever, the coins and the lamps, on a clock of its
 * own. It knows no rules and no money: a game says where the drums stop and what is paid, and hears when the lever went
 * over and when the last drum stands still. The game on the site and the casinos of Crime or Die both have it.
 */
import { createSharpness } from "@games/stage";
import { createCoins } from "./coins";
import { createSlotDrawer } from "./draw";
import { createDrums } from "./drums";
import type { Kind } from "./kind";
import { createLever } from "./lever";
import {
  BULBS,
  bulb,
  drumSetOf,
  holdLamp,
  LINE_LAMP,
  type LookOptions,
  lampCount,
  lookOf,
} from "./look";
import {
  coinHits,
  createSlotSound,
  createTunes,
  drumHits,
  humOf,
  JACKPOT_SECONDS,
  jackpotTune,
  leverHits,
  type Size,
  type SlotVoice,
  toneOf,
} from "./sound";

/** At most this many device pixels for one of the page. */
const SHARP = 2;
/** Seconds that the lamps run for a win of that size, and until the next turn. */
const PARTY = [0.5, 1.1, 2.2, 3.6] as const;
const WAIT = [0.85, 0.95, 1.8, 3] as const;
/** After the last drum locked it is still for so long, and then the jackpot goes off. */
export const HUSH = 0.45;

/** What the show asks of its game, and tells it. */
export interface ShowGame {
  /** The lever may go over now. */
  open(): boolean;
  /** It went over. */
  pulled(): void;
  /** The last drum stands still. */
  rest(): void;
  /** Once for every picture, when all the rest is done. */
  step?(): void;
}
export interface ShowOptions extends LookOptions {
  /** The place of every drum that is on the line. */
  at: readonly number[];
  held: readonly boolean[];
  /** Somebody who does not want movement. */
  calm: () => boolean;
  luck?: () => number;
  volume?: number;
  /** CSS pixels at the top that stay free, for the words that lie there. */
  head?: number;
}

export interface SlotShow {
  /** Seconds that this page was looked at. */
  readonly now: number;
  /** The drums turn, or the last one still bounces. */
  readonly turning: boolean;
  readonly sound: ReturnType<typeof createSlotSound>;
  /** Runs this so many seconds later. */
  after(seconds: number, run: () => void): void;
  /** Turns the drums that have a place, and leaves those with null. */
  turn(to: readonly (number | null)[]): void;
  /** `true`: this drum is held, and its lamp is on. */
  hold(held: readonly boolean[]): void;
  nudge(drum: number, way: 1 | -1): void;
  /** Lights the line, and everything else gets darker. */
  spot(on: boolean): void;
  /** Pays so many coins, with a tune and lamps that go with the size. How long it takes until the next turn. */
  pay(coins: number, size: Size): { coins: number; all: number };
  /** The jackpot goes off, after a moment of silence. How long all of it takes. `bang`: when it goes off. */
  jackpot(bang: () => void): number;
  /** So many squares can be ticked now. */
  chime(squares: number): void;
  hit(what: SlotVoice, loud: number, x?: number, pitch?: number): void;
  /** What a tap on the button of a drum sounds like. */
  key(drum: number, on: boolean): void;
  /** The tray is empty again. */
  sweep(): void;
  drag(pixels: number): void;
  letGo(): void;
  pull(): void;
  resize(width: number, height: number): void;
  /** In CSS pixels of the canvas: the middle of a drum in a row (1 is above the line), and how wide a drum is. */
  drum(drum: number, row?: number): { x: number; y: number; wide: number };
  lever(): { x: number; y: number };
  /** Draws it once more, for who wants a copy of the canvas. */
  draw(): void;
  dispose(): void;
}

export const buzz = (pattern: number | number[]) => {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    // It is only a feeling.
  }
};

/** It fails when a browser cannot draw in 3D. The canvas has to be new. */
export function createSlotShow(
  canvas: HTMLCanvasElement,
  kind: Kind,
  game: ShowGame,
  { at, held: holds, calm, luck = Math.random, volume, head = 0, ...options }: ShowOptions,
): SlotShow {
  const m = kind.machine;
  const drawer = createSlotDrawer(canvas, drumSetOf(m), lookOf(kind, options));
  const { size } = drawer;
  const drums = createDrums(at, size.places);
  const lever = createLever();
  const coins = createCoins(size.tray, luck);
  const tunes = createTunes(luck);
  const sound = createSlotSound(volume === undefined ? {} : { volume });
  const hit: SlotShow["hit"] = (what, loud, x = 0, pitch) =>
    sound.hits((room) => (room > 0 ? [{ what, loud, x, ...(pitch ? { pitch } : {}) }] : []));

  // ---- the clock
  let now = 0;
  const later: { at: number; run: () => void }[] = [];
  const after = (seconds: number, run: () => void) => void later.push({ at: now + seconds, run });

  // ---- light
  let [row, rowTo, dim, dimTo] = [0, 0, 0, 0];
  let kept = [...holds];
  const held = kept.map(Number);
  let party = { until: 0, size: 0 as Size };
  let shake = 0;
  const lamps = Array<number>(lampCount(m)).fill(0);
  const bulbs = (i: number) => {
    if (now < party.until) {
      if (party.size === 0) return 0.6;
      return Math.sin(now * (party.size > 1 ? 16 : 9) - i * 1.1) > 0 ? 1 : 0.12;
    }
    return game.open() ? 0.3 + 0.2 * Math.sin(now * 2 - i * 0.7) : 0.1;
  };

  // ---- pictures
  const near = (a: number, b: number, seconds: number, rate: number) =>
    a + (b - a) * (1 - Math.exp(-seconds * rate));
  const step = (seconds: number) => {
    now += seconds;
    for (let i = later.length - 1; i >= 0; i--) {
      const timer = later[i] as (typeof later)[number];
      if (timer.at > now) continue;
      later.splice(i, 1);
      timer.run();
    }
    const news = lever.step(seconds, game.open());
    sound.hits((room) => leverHits(news, lever.at, size.lever.foot[0]).slice(0, room));
    if (news.pulled) {
      buzz(14);
      if (!calm()) shake = 1;
      game.pulled();
    }
    const turned = drums.look(now);
    sound.hits((room) => drumHits(turned, size.drumX, size.drums).slice(0, room));
    sound.hum(...humOf(turned.speed));
    for (const { left } of turned.locked) {
      buzz(left === 0 ? 12 : 7);
      if (left === 0 && !calm()) shake = Math.max(shake, 0.45);
    }
    if (turned.rest) game.rest();
    const hits = coins.hits(now);
    if (hits.length > 0) sound.hits((room) => coinHits(hits).slice(0, room));
    game.step?.();

    row = near(row, rowTo, seconds, 18);
    dim = near(dim, dimTo, seconds, 14);
    for (const [i, on] of kept.entries()) {
      held[i] = near(held[i] as number, on ? 1 : 0, seconds, 22);
      lamps[holdLamp(i)] = held[i] as number;
    }
    lamps[LINE_LAMP] = drums.turning ? 0.25 : 0.85;
    for (let i = 0; i < BULBS; i++) {
      // A lamp does not go on or off at once.
      lamps[bulb(i)] = near(lamps[bulb(i)] as number, bulbs(i), seconds, 30);
    }
    shake = Math.max(0, shake - seconds * 6);
  };
  const draw = () => {
    const pulse = 0.82 + 0.18 * Math.sin(now * 9);
    drawer.draw({
      drums: at.map((_, i) => {
        const { turned, smear } = drums.at(i, now);
        const own = { turned, smear: calm() ? 0 : smear, held: held[i] as number };
        return { ...own, lit: [0, row * pulse, 0] as const };
      }),
      ...{ dim, lever: lever.at, coins: coins.stands(now), lamps },
    });
    const [x, y] = [Math.sin(now * 90) * shake * 1.5, Math.cos(now * 70) * shake * 4];
    canvas.style.transform = shake > 0 ? `translate(${x}px, ${y}px)` : "";
  };
  let screen: [width: number, height: number] | null = null;
  const sharpness = createSharpness(Math.min(devicePixelRatio || 1, SHARP));
  const redo = () => {
    if (!screen) return;
    const [width, height] = screen;
    drawer.resize({ width, height, top: head }, sharpness.dots);
  };
  let [last, frame] = [0, 0];
  const picture = (time: number) => {
    frame = requestAnimationFrame(picture);
    const took = time - last;
    last = time;
    if (sharpness.saw(took)) redo();
    // Away for a while: the machine waits.
    step(Math.min(took, 100) / 1000);
    draw();
  };
  frame = requestAnimationFrame((time) => {
    last = time;
    picture(time);
  });

  return {
    get now() {
      return now;
    },
    get turning() {
      return drums.turning;
    },
    sound,
    ...{ after, hit, draw },
    turn: (to) => drums.turn(to, now, { luck }),
    hold(next) {
      kept = [...next];
    },
    nudge(drum, way) {
      drums.nudge(drum, way, now);
      after(0.075, () => hit("lock", 0.5, size.drumX(drum), 1.35));
    },
    spot(on) {
      [rowTo, dimTo] = on ? [1, 1] : [0, 0];
    },
    pay(much, big) {
      sound.notes(tunes(big));
      party = { until: now + PARTY[big], size: big };
      return { coins: coins.spit(Math.min(80, much), now + 0.1), all: WAIT[big] };
    },
    jackpot(bang) {
      after(HUSH, () => {
        sound.notes(jackpotTune());
        hit("trip", 1);
        buzz([60, 50, 60, 50, 180]);
        if (!calm()) shake = 1.6;
        party = { until: now + JACKPOT_SECONDS, size: 3 };
        coins.rain(calm() ? 60 : 160, now + 0.2, size.halfHeight + 9, 4.6);
        bang();
      });
      return HUSH + JACKPOT_SECONDS;
    },
    chime(squares) {
      if (squares > 0) sound.notes([{ hz: toneOf(squares + 2), loud: 0.2 }]);
    },
    key: (drum, on) => hit("key", 0.45, size.drumX(drum), on ? 1 : 0.8),
    sweep: () => coins.clear(),
    drag: (pixels) => lever.hold(pixels),
    letGo: () => lever.letGo(),
    pull: () => lever.pull(),
    resize(...next) {
      screen = next;
      redo();
    },
    drum(drum, row = 0) {
      const [x, y] = [size.drumX(drum), size.rowY(row)];
      const place = drawer.onScreen([x, y, -1]);
      const [l, r] = [-1, 1].map((side) => drawer.onScreen([x + (side * size.wide) / 2, 0, -1]).x);
      return { ...place, wide: (r as number) - (l as number) };
    },
    lever: () => drawer.onScreen([size.lever.foot[0], 6, -3]),
    dispose() {
      cancelAnimationFrame(frame);
      sound.dispose();
      drawer.dispose();
    },
  };
}
