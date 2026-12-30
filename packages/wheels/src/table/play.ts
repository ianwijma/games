/**
 * Shows a roulette table on one page: the chips on the cloth, the camera that goes to the wheel, the ball, and all the sounds.
 * It knows the number as soon as the wheel spins, and it says nothing about it before the ball lies still: not in `hud`, not
 * in a light and not in a sound. How it looks says the game, and whose chips lie where.
 */
import { type Noise, soundOf, TUNES, type Tune } from "@games/cards";
import {
  type Colour,
  createDesk,
  type Made,
  type Point,
  type Scenery,
  type Screen,
  type Tones,
  type Triangles,
} from "@games/stage";
import { between, cameraOf, type Shot } from "../draw/camera";
import type { Round } from "../draw/round";
import { FIELDS, worth } from "../roulette/bets";
import { pocketOf, type Stuff, WHEEL } from "../roulette/bowl";
import { createWheelDrawer, type Plate, type WheelLook } from "../roulette/draw";
import { KNOCKS, loudOf, rolling, rollingAt } from "../roulette/sound";
import { onlyRolls, type Spin, seekSpin, type Throw, wheelAt } from "../roulette/spin";
import { CHIP, type Cloth, createChips, type Pile, type Stake } from "./chips";
import type { ClothPlan, Places } from "./cloth";
import { PACE } from "./pace";

/**
 * - table: chips go down. up: the camera goes to the wheel, and the ball rolls. told: it lies still.
 * - pays: back at the table, and the chips go to who won them.
 */
export type Stage = "table" | "up" | "told" | "pays";

/** What every page needs to show the same ball. */
export interface Roll {
  number: number;
  seed: number;
  thrown: Throw;
  /** When the ball is thrown, in milliseconds on the clock of `now`. */
  at: number;
}
/** What it needs to know of a table. */
export interface RouletteView {
  /** Every spin has a higher one. */
  round: number;
  /** bet: chips go down. spin: no more bets. Anything else: the cloth is empty. */
  phase: string;
  bets: readonly (readonly Stake[])[];
  roll: Roll | null;
}

/** Where a field is on the screen, in CSS pixels, where your stack stands on it, and where those of others do. */
export interface Cell {
  left: number;
  top: number;
  width: number;
  height: number;
  stack: { x: number; y: number };
  /** The first of them who bet on it stands on the first place, and so on: by seat, and then from the beginning again. */
  others: readonly { x: number; y: number }[];
}
/** What lies over the picture, at the top and the bottom, in CSS pixels. */
export interface Bars {
  top: number;
  bottom: number;
}
/** What the screen around the table may know by now. */
export interface RouletteHud<View> {
  /** While a spin is shown it is the one of that spin, also when the next round has begun already. */
  view: View;
  stage: Stage;
  /** The number, once the ball lies still. */
  number: number | null;
  cells: readonly Cell[];
}

export interface RoulettePlay<View> {
  readonly hud: RouletteHud<View> | null;
  watch(listener: () => void): () => void;
  /** `taps`: what you put down yourself in this round, one after the other. */
  see(view: View, taps?: readonly Stake[]): void;
  /** `cloth`: what lies over the picture while you bet, and `wheel`: while the ball rolls. */
  resize(width: number, height: number, bars: { cloth: Bars; wheel: Bars }): void;
  /** They have seen it: once the ball lies still, all that comes after it goes faster. */
  hurry(): void;
  sound: { on: boolean; tap(): void };
  /** Draws it once more, for who wants to copy the canvas right after. False: there is nothing yet. */
  again(): boolean;
  dispose(): void;
}

export interface RoulettePlayOptions<View> {
  /** Your seat, or -1. */
  own: number;
  /** Nothing moves: for who does not want that. */
  calm: boolean;
  /** The clock that `Roll.at` is about, in milliseconds. */
  now(): number;
  plan: ClothPlan;
  look: WheelLook;
  /** What stands around the wheel. `plates`: whose name is on every number. With a sign `cloth`. */
  scenery(plates: () => readonly (Plate | null)[]): Scenery;
  /** How you look at the cloth, and at the whole wheel. They need as many points as each other. */
  shots: { cloth: Shot; wheel(screen: Screen): Shot };
  shapes: { chip: Triangles; marker: Triangles };
  /** The colour of a chip of somebody. */
  dye(seat: number, worth: number): Colour;
  pile: Pile;
  /** Whose name is on every number. Without it there are no names. */
  plates?(view: View): readonly (Plate | null)[];
  /** What this spin brings you. Without it: what your chips are worth. */
  gained?(view: View): number;
  /** How loud, from 0 to 1. */
  volume?: number;
}

type Voice = Stuff | Noise | "rolling";
const NOISES: Noise[] = ["chip", "felt", "slide"];
const voices = {
  ...KNOCKS,
  ...Object.fromEntries(
    NOISES.map((what): [Noise, Made] => [what, (rate, seed) => soundOf(what, rate, seed)]),
  ),
  rolling,
} as Record<Voice, Tones | Made>;
const LEVEL: Partial<Record<Noise, number>> = { chip: 0.55, felt: 0.55, slide: 0.4 };

/** So much closer it comes when the ball leaves the rim. */
const CLOSE = 2;
/** How fast the wheel turns when nobody looks. */
const TURN = -1.7;
const SHARP = 2;
/** So many times faster it goes for who has seen it. */
const HURRY = 3;

const mix = (a: number, b: number, part: number) => a + (b - a) * part;
const smooth = (t: number) => {
  const u = Math.min(1, Math.max(0, t));
  return u * u * (3 - 2 * u);
};
const total = (bets: readonly Stake[]) => bets.reduce((sum, [, much]) => sum + much, 0);

/** One spin, as this page shows it. */
interface Showing<View> {
  view: View;
  roll: Roll;
  /** Seconds since the throw. */
  t: number;
  seek: ReturnType<typeof seekSpin> | null;
  spin: Spin;
  settled: boolean;
  told: boolean;
  hurries: boolean;
}

/** It fails when there is no WebGL 2. */
export function createRoulettePlay<View extends RouletteView>(
  canvas: HTMLCanvasElement,
  options: RoulettePlayOptions<View>,
): RoulettePlay<View> {
  const { own, calm, plan, look, shots, dye, pile, volume } = options;
  const [wx, wy, wz] = plan.wheel;
  let plates: readonly (Plate | null)[] = [];
  let [stacks, marker]: (Round | null)[] = [null, null];
  const drawer = createWheelDrawer(
    canvas,
    look,
    options.scenery(() => plates),
    {
      at: plan.wheel,
      more(make) {
        stacks = make(options.shapes.chip, { gloss: 0.06 });
        marker = make(options.shapes.marker);
        return [stacks, marker];
      },
    },
  );
  const desk = createDesk<Voice>({ voices, wide: 60, ...(volume !== undefined && { volume }) });
  const chips = createChips({ me: own, plan, pile });
  const listeners = new Set<() => void>();

  let latest: View | null = null;
  let tapped: readonly Stake[] = [];
  let showing: Showing<View> | null = null;
  /** The last round that was shown to its end. */
  let shown = 0;
  let hud: RouletteHud<View> | null = null;
  let known = "";
  let cells: Cell[] = [];
  let clock = 1;
  let wheel = 0.4;
  let screen: Screen = { width: 1, height: 1 };
  let bars: { cloth: Bars; wheel: Bars } = {
    cloth: { top: 0, bottom: 0 },
    wheel: { top: 0, bottom: 0 },
  };
  const eye = { zoom: 1, x: 0, y: 0, z: 0 };
  let mark: { at: Point; from: number } | null = null;

  // Fonts may come in after the numbers were painted.
  let gone = false;
  document.fonts?.ready
    .then(() => {
      if (gone) return;
      drawer.repaintNumbers();
      drawer.repaint("cloth");
    })
    .catch(() => {});

  const tune = (notes: Tune) =>
    desk.notes(notes.map(([hz, after]) => ({ hz, after, seconds: 0.24, loud: 0.13 })));

  /** The names on the cloth and in the pockets. Only painted when there is a new one. */
  function names(view: View) {
    const next = options.plates?.(view);
    if (!next || JSON.stringify(next) === JSON.stringify(plates)) return;
    plates = next;
    drawer.plates(WHEEL.map((n) => next[n] ?? null));
    drawer.repaint("cloth");
  }
  function gained(view: View, { number }: Roll): number {
    if (options.gained) return options.gained(view);
    const bets = view.bets[own] ?? [];
    return bets.reduce((sum, [field, much]) => sum + much * worth(field, number), 0);
  }

  function tell() {
    const view = showing?.view ?? latest;
    if (!view) return;
    const { t, spin } = showing ?? { t: 0, spin: null };
    let stage: Stage = "table";
    if (spin) {
      const back = calm ? PACE.back : PACE.home;
      stage = t < spin.lies ? "up" : t < spin.lies + back ? "told" : "pays";
    }
    // The next round has not begun yet: its table is still that of the last one.
    else if (view.phase === "spin") stage = "pays";
    const number = stage === "told" || stage === "pays" ? (view.roll?.number ?? null) : null;
    const text = `${stage} ${number} ${view.phase} ${view.round}`;
    if (hud && text === known && hud.view === view && hud.cells === cells) return;
    known = text;
    hud = { view, stage, number, cells };
    for (const listener of listeners) listener();
  }

  const clothOf = ({ bets }: View): Cloth => ({ bets, taps: tapped });
  /** The table as it is now, when no spin is shown. */
  function lay(view: View, moves: boolean) {
    names(view);
    mark = null;
    // Between the end of the show and the next round the cloth is empty.
    const cloth: Cloth = view.phase === "bet" ? clothOf(view) : { bets: [] };
    if (moves && !calm) chips.next(cloth, clock);
    else chips.rest(cloth, clock);
  }

  function begins(view: View, roll: Roll) {
    const { thrown, number, seed } = roll;
    showing = {
      ...{ view, roll, t: (options.now() - roll.at) / 1000 },
      ...{ settled: false, told: false, hurries: false },
      ...{ seek: seekSpin(thrown, { number, seed, closed: 0 }), spin: onlyRolls(thrown) },
    };
    names(view);
    mark = null;
    // After a reload in the middle of it the chips lie there already.
    if (showing.t > 0 || calm) chips.rest(clothOf(view), clock);
    else chips.next(clothOf(view), clock);
  }
  /** More is known about the spin that is shown, or somebody put one more chip down. */
  function goesOn(now: Showing<View>, view: View) {
    const other = JSON.stringify(view.bets) !== JSON.stringify(now.view.bets);
    now.view = view;
    // The same ball, but a page may know better by now when it was thrown.
    now.roll = view.roll ?? now.roll;
    if (!other || now.settled) return;
    if (calm) chips.rest(clothOf(view), clock);
    else chips.next(clothOf(view), clock);
  }

  function step(dt: number) {
    const now = showing;
    if (!now) {
      wheel += TURN * dt;
      desk.goes("rolling", { loud: 0 });
      return;
    }
    const before = now.t;
    let jumps = false;
    if (now.hurries && now.told) now.t += dt * HURRY;
    else {
      // It follows the clock of the table, and only jumps when it is really off.
      const right = (options.now() - now.roll.at) / 1000;
      now.t += dt;
      const off = right - now.t;
      jumps = Math.abs(off) > 0.35;
      now.t += jumps ? off : off * Math.min(1, dt * 2);
    }
    if (now.seek) {
      // A few balls in every picture. With the end of the rim in sight there is no more time for that.
      const until = performance.now() + (now.t > now.spin.leaves - 1.5 ? 200 : 4);
      do {
        const found = now.seek.look(2);
        if (!found) continue;
        now.spin = found;
        now.seek = null;
      } while (now.seek && performance.now() < until);
    }
    const { spin, view, roll, t } = now;
    wheel = wheelAt(roll.thrown, calm ? spin.leaves : t);
    if (!jumps) {
      desk.hits((room) =>
        spin.knocks
          .filter(({ at }) => at > before && at <= t)
          .slice(0, room)
          .map((knock) => ({ what: knock.what, loud: loudOf(knock) * 0.8, x: knock.x })),
      );
    }
    const speed = t < 0 ? 0 : t < spin.leaves ? spin.speedAt(t) : t < spin.drops ? 2.9 : 0;
    desk.goes("rolling", { ...rollingAt(speed), x: speed > 0 ? spin.at(t).x : 0 });

    if (t >= spin.lies && !now.told) {
      now.told = true;
      const got = gained(view, roll);
      const put = total(view.bets[own] ?? []);
      // A party only for more than you put down.
      if (!jumps && got > put) tune(got > put * 3 ? TUNES.natural : TUNES.won);
    }
    if (t >= spin.lies + PACE.pays && !now.settled) {
      now.settled = true;
      if (calm) chips.rest({ bets: [] }, clock);
      else chips.settle((field) => worth(field, roll.number) > 0, clock);
      // Beside the number, so you can still read it.
      const { x, z } = (plan.places[roll.number] as Places).own;
      mark = { at: [x, 0, z], from: clock };
    }
    if (t >= spin.lies + PACE.done) {
      showing = null;
      shown = view.round;
      // From here on the table is that of the round that has begun in the meantime.
      if (latest) see(latest, tapped);
    }
  }

  /** Where the camera is on its way from the cloth to the wheel, from 0 to 1. */
  function up(): number {
    if (!showing) return 0;
    const { t, spin } = showing;
    if (calm) return t > PACE.there && t < spin.lies + PACE.back ? 1 : 0;
    const there = smooth((t - PACE.up) / (PACE.there - PACE.up));
    return there * (1 - smooth((t - spin.lies - PACE.back) / (PACE.home - PACE.back)));
  }
  function shot(dt: number, part: number): Shot {
    let [zoom, x, y, z] = [1, 0, 0, 0];
    if (showing && !calm) {
      const { t, spin } = showing;
      const near = smooth((t - spin.leaves - 0.4) / Math.max(0.6, spin.drops - spin.leaves));
      const ball = spin.at(Math.max(0, t));
      zoom = mix(1, CLOSE, near);
      [x, y, z] = [ball.x * near * 0.86, near * 2, ball.z * near * 0.86];
    }
    const by = 1 - Math.exp(-dt * 7);
    eye.zoom = mix(eye.zoom, zoom, by);
    eye.x = mix(eye.x, x, by);
    eye.y = mix(eye.y, y, by);
    eye.z = mix(eye.z, z, by);
    const whole = shots.wheel(screen);
    const close: Shot = {
      tilt: whole.tilt,
      at: [wx + eye.x, wy + eye.y, wz + eye.z],
      show: whole.show.map(([a, b, c]): Point => [a / eye.zoom, b / eye.zoom, c / eye.zoom]),
    };
    return part <= 0 ? shots.cloth : part >= 1 ? close : between(shots.cloth, close, part);
  }
  /** What lights up on the wheel: the numbers that you win with, and in the end only the one. */
  function lit(): number[] {
    if (!showing) return [];
    const { t, spin, view, roll } = showing;
    if (t >= spin.lies) return WHEEL.map((_, k) => (k === pocketOf(roll.number) ? 1 : 0));
    const mine = view.bets[own] ?? [];
    return WHEEL.map((n) => (n > 0 && mine.some(([f]) => FIELDS[f]?.has(n)) ? 0.42 : 0));
  }
  function paint(dt: number) {
    const part = up();
    stacks?.set(
      chips.at(clock).map(({ seat, worth, pose }) => ({
        at: [pose.x, pose.y + (CHIP.thick / 2) * pose.size, pose.z] as Point,
        ...{ angle: pose.turn, lean: pose.lean, leans: pose.leans, size: pose.size },
        dye: dye(seat, worth),
      })),
    );
    const falls = mark ? Math.max(0, 1 - (clock - mark.from) / 0.28) : 0;
    marker?.set(mark ? [{ at: [mark.at[0], falls * falls * 16, mark.at[2]] }] : []);
    const { t, spin } = showing ?? { t: 0, spin: null };
    // Who wants no movement sees the ball when it lies there.
    const ball = spin && (!calm || t >= spin.lies) ? spin.at(calm ? spin.leaves : t) : null;
    drawer.draw({
      ...{ wheel, ball: calm && spin && ball ? spin.at(t) : ball, lit: lit() },
      shot: shot(dt, part),
      bars: {
        top: mix(bars.cloth.top, bars.wheel.top, part),
        bottom: mix(bars.cloth.bottom, bars.wheel.bottom, part),
      },
    });
  }

  let last = performance.now();
  let frame = 0;
  let heard = clock;
  const draw = (now: number) => {
    frame = requestAnimationFrame(draw);
    const dt = Math.min(0.05, Math.max(0, now - last) / 1000);
    last = now;
    if (!latest) return;
    clock += dt;
    step(dt);
    desk.hits((room) =>
      chips
        .heard(heard, clock)
        .slice(0, room)
        .map(({ what, loud, x, pitch }) => ({
          ...{ what, x, loud: loud * (LEVEL[what] ?? 0.4) },
          ...(pitch !== undefined && { pitch }),
        })),
    );
    heard = clock;
    tell();
    paint(dt);
  };
  frame = requestAnimationFrame(draw);

  function see(view: View, taps: readonly Stake[] = []) {
    const first = latest === null;
    latest = view;
    tapped = taps;
    const { phase, roll, round } = view;
    // Everybody was quick: the next ball rolls already, so the last one is over.
    if (showing && roll && round > showing.view.round) showing = null;
    if (showing) {
      if (phase === "spin" && round === showing.view.round) goesOn(showing, view);
      return;
    }
    if (phase === "spin" && roll && round > shown) begins(view, roll);
    else lay(view, !first);
    tell();
  }

  return {
    get hud() {
      return hud;
    },
    watch(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    see,
    resize(width, height, next) {
      screen = { width, height };
      bars = next;
      drawer.resize(screen, Math.min(SHARP, devicePixelRatio || 1));
      const camera = cameraOf(shots.cloth, look.view.wide, { ...screen, ...bars.cloth });
      cells = plan.boxes.map(({ x0, x1, z0, z1 }, field) => {
        const corners = [x0, x1].flatMap((x) => [z0, z1].map((z) => camera.onScreen([x, 0, z])));
        const [xs, ys] = [corners.map((c) => c.x), corners.map((c) => c.y)];
        const [left, top] = [Math.min(...xs), Math.min(...ys)];
        const { own: at, others } = plan.places[field] as Places;
        const { sizes } = plan;
        return {
          ...{ left, top, width: Math.max(...xs) - left, height: Math.max(...ys) - top },
          // On the top chip of a stack of three. A higher one is only a few dots off.
          stack: camera.onScreen([at.x, 3 * CHIP.thick * sizes.own, at.z]),
          others: others.map((o) => camera.onScreen([o.x, CHIP.thick * sizes.others, o.z])),
        };
      });
      tell();
    },
    hurry() {
      if (showing) showing.hurries = true;
    },
    sound: {
      get on() {
        return desk.on;
      },
      set on(next) {
        desk.on = next;
      },
      tap: () => desk.tap(),
    },
    again() {
      if (latest) paint(0);
      return latest !== null;
    },
    dispose() {
      gone = true;
      cancelAnimationFrame(frame);
      listeners.clear();
      desk.dispose();
      drawer.dispose();
    },
  };
}
