/**
 * The big wheel on a page: a thumb can swing it, it ticks, and the camera comes closer for the last ticks. It also decides what the
 * page may say by now: a view that knows where the wheel stops waits here until everybody can see it. What is on the wheel, what it
 * does for somebody, and how it looks, is up to the game.
 */
import { createDesk, type Point, type Tones } from "@games/stage";
import { createUprightDrawer, type UprightDrawer, type UprightLook } from "./draw";
import { LEATHER, PEGS, tremble } from "./leather";
import { heardOf, TICKS } from "./sound";
import { type Hangs, hangsIn, LEAST, MOST, pegsOf, type Swung } from "./swung";
import {
  drag,
  type Feel,
  feelOf,
  letGo,
  type Stand,
  type Swing,
  seekSwing,
  type Tick,
  wedgeOf,
} from "./turn";

/** A swing that everybody heard of. */
export interface WheelRoll extends Swung {
  /** The first one is 1. */
  id: number;
  /** Whose hand it was. */
  seat: number;
  /** When it was let go, on the clock of `now`, in ms. */
  at: number;
}
/** What the picture has to know of a view. */
export interface WheelState {
  /** Where it hangs when nobody swings it. */
  hangs: Hangs;
  /** The last swing, or null. */
  roll: WheelRoll | null;
  /** The view knows how that one ended. */
  over: boolean;
  /** Nothing is drawn, so it has to go round once: only then every wedge is within reach. */
  round?: boolean;
  /** What it stopped on is lit for a moment, before the wheel looks as it does in this view. */
  shows?: boolean;
  /** Nothing is lit any more. */
  dark?: boolean;
}

/** What there is to see now, for everything around the picture. */
export interface WheelHud<V> {
  /** The newest view that tells nothing too early. */
  view: V;
  /** The wheel turns, and nobody can see yet where it ends. */
  turns: boolean;
  /** Everybody can see where it ended: which swing that was. 0: none yet. */
  told: number;
  /** Somebody of this page has it in their hand. */
  held: boolean;
  /** What went past brought so far, see `passing`. */
  past: number;
  /** Goes up when a swing was too soft to count. */
  soft: number;
}
export type WheelTune = "good" | "big" | "bad" | "tap" | "put" | "chip";
/** How close the camera is: so many times, with this height where it was. The middle of the wheel is 0, and its top 51. */
export interface WheelShot {
  zoom: number;
  y: number;
}
export interface WheelPlay<V> {
  readonly canvas: HTMLCanvasElement;
  readonly hud: WheelHud<V> | null;
  watch(listener: () => void): () => void;
  see(view: V): void;
  /** Whether this page may take the wheel now. */
  may: boolean;
  /** Swings it by itself, for a button and the keyboard. Between 0 and 1: how hard. Null: as it comes. */
  swing(hard: number | null): void;
  /** Hears which wedge somebody taps, as long as the wheel is not there to be swung. */
  onWedge(listener: ((wedge: number) => void) | null): void;
  /** These places are lit, for where something can go. */
  mark(wedges: readonly number[]): void;
  /** Around the leather, the wheel or a wedge, as corners in CSS pixels. */
  around(what: "leather" | "wheel" | number): readonly (readonly [number, number])[];
  /** The wheel stands still halfway, or goes on. Only for a page that is alone. */
  hold(still: boolean): void;
  resize(width: number, height: number, bars: { top: number; bottom: number }): void;
  /** A tune of the game itself. */
  tune(which: WheelTune): void;
  sound: { on: boolean; tap(): void };
  /** Draws it again, for who wants to copy the picture at once: what a graphics card drew is gone after it. */
  redraw(): boolean;
  dispose(): void;
}
export interface WheelPlayOptions<V, W> {
  seat: number;
  calm: boolean;
  /** Nobody else is there: a lesson. Then it only has a clock of its own. */
  alone?: boolean;
  look: UprightLook;
  read(view: V): WheelState;
  /** What is on every wedge, from the first one on. */
  faces(view: V): readonly W[];
  /** Paints all of them as one long strip, see `UprightFace`. */
  paint(ctx: CanvasRenderingContext2D, faces: readonly W[], pegs: readonly number[]): void;
  /** How heavy it is, with so many wedges. */
  feel?(stops: number): Feel;
  /**
   * It leaves a hand at least with so many times the speed of the finger. Usually 0: a heavy wheel comes behind it, and leaves with the
   * speed that it has by then. In a small picture every swipe is short, and a quick flick would never be hard enough.
   */
  flick?: number;
  /** The clock of `roll.at`, in ms. */
  now(): number;
  /** Tells everybody that this page swung it. It answers false when that did not count. */
  swings(speed: number, from: Hangs, view: V): Promise<unknown>;
  /** For who counts what goes past under the leather, while it turns. */
  passing?: { starts(view: V): void; brings(wedge: number): number };
  /** What this view sounds like, when it is there to be seen. */
  tune?(view: V, before: V): WheelTune | null;
  /** How the camera stands when nothing turns, and for the last ticks. */
  shot?(view: V): WheelShot;
  close?: WheelShot;
  /** From 0 to 1. */
  volume?: number;
}

const { abs, atan2, exp, floor, hypot, max, min, PI, random, sign } = Math;
const mix = (a: number, b: number, part: number) => a + (b - a) * part;
const smooth = (t: number) => {
  const u = min(1, max(0, t));
  return u * u * (3 - 2 * u);
};
/** So many lamps go around: a wedge has all of those that are in it. */
const LAMPS = 48;
/** So long (seconds) what it stopped on stays lit before the wheel looks as it does after it. */
const SHOWS = 1.7;
/** Milliseconds: over so many the speed of a finger is measured, and so long without a movement it still goes on. */
const [OVER, IDLE] = [80, 45] as const;
/** Milliseconds after which nobody has heard of a swing. */
const UNHEARD = 4000;
const WHOLE: WheelShot = { zoom: 1, y: 0 };
const CLOSE: WheelShot = { zoom: 2.1, y: 47 };
/** Clay on clay: a dry click. */
const CLAY: Tones = {
  tones: [
    [2350, 0.42, 0.016],
    [3820, 0.34, 0.011],
    [5900, 0.2, 0.007],
    [1180, 0.2, 0.012],
  ],
  tick: [0.3, 0.002, 0.2],
};
const NOTES = {
  good: [523, 659, 784].map((hz, k) => ({ hz, after: k * 0.09, loud: 0.16, seconds: 0.22 })),
  big: [523, 659, 784, 1047, 1319].map((hz, k) => ({
    ...{ hz, after: k * 0.1, loud: 0.2, seconds: 0.4 },
  })),
  bad: [196, 185, 147, 98].map((hz, k) => ({ hz, after: k * 0.16, loud: 0.3, seconds: 0.3 })),
  tap: [{ hz: 420, loud: 0.12, seconds: 0.05 }],
  put: [
    { hz: 330, loud: 0.2, seconds: 0.08 },
    { hz: 494, loud: 0.2, after: 0.07, seconds: 0.12 },
  ],
} as const;

/** A finger on the wheel: which way it points, and where it wanted the wheel to be at the moments that it moved. */
interface Finger {
  id: number;
  angle: number;
  to: number;
  moved: number;
  was: { t: number; to: number }[];
}
/** How fast a finger goes at this moment, in turns a second. 0: it stands still. */
function speedOf({ was }: Finger, now: number): number {
  const last = was[was.length - 1];
  const first = last && was.find((w) => last.t - w.t <= OVER);
  if (!last || !first || first === last || now - last.t > IDLE) return 0;
  return (last.to - first.to) / max(0.008, (last.t - first.t) / 1000);
}
/**
 * A phone says only now and then where a finger is, and often once less just before it lets go. One picture in which it seems to
 * stand still would stop the whole wheel, so for a moment it goes on as it went.
 */
function fingerNow(finger: Finger): { to: number; speed: number } {
  const now = performance.now();
  const speed = speedOf(finger, now);
  const ago = max(0, now - (finger.was[finger.was.length - 1]?.t ?? now));
  return { to: finger.to + (speed * ago) / 1000, speed };
}

/** A swing that goes on. */
interface Turning {
  /** Null: this page swung it, and nobody has answered yet. */
  roll: WheelRoll | null;
  from: Hangs;
  speed: number;
  it: Swing;
  /** It still looks for the wheel that ends where it has to. */
  seek: ReturnType<typeof seekSwing> | null;
  /** When it began: on the own clock of this page, or else on that of `now`. */
  since: number | null;
  heard: number;
  told: boolean;
  /** Too soft to count. */
  soft: boolean;
}

export function createWheelPlay<V, W>(
  holder: HTMLElement,
  options: WheelPlayOptions<V, W>,
): WheelPlay<V> {
  const { seat, calm, alone = false, look: looks, read, passing } = options;
  const { close = CLOSE, flick = 0 } = options;
  const canvas = document.createElement("canvas");
  holder.append(canvas);
  const feelFor = options.feel ?? feelOf;
  let faces: readonly W[] = [];
  let pegs = pegsOf(24);
  let feel = feelFor(24);
  const drawer: UprightDrawer = createUprightDrawer(canvas, looks, {
    fields: LAMPS,
    paint: (ctx) => options.paint(ctx, faces, pegs),
  });
  const desk = createDesk({ voices: { ...TICKS, chip: CLAY }, volume: options.volume ?? 0.9 });
  let stand: Stand = { ...hangsIn(24, 0), speed: 0 };
  let clock = 0;
  let turning: Turning | null = null;
  let finger: Finger | null = null;
  let still = false;
  let may = false;
  /** The newest view, and what the page may know of it. */
  let latest: V | null = null;
  let hud: WheelHud<V> | null = null;
  const listeners = new Set<() => void>();
  /** A face that comes when what is lit has been seen. */
  let later: { faces: readonly W[]; at: number } | null = null;
  let painted = "";
  /** `until`: so long it is worth looking at, on the clock of this page. */
  let lit: { wedges: readonly number[]; until: number } = { wedges: [], until: 0 };
  let marks: readonly number[] = [];
  let tapped: ((wedge: number) => void) | null = null;
  /** Where everybody said last that it hangs. */
  let hung = Number.NaN;
  let slip = { at: -9, side: 1 };
  const eye = { zoom: 0, y: 0 };
  const [bars, barsNow] = [
    { top: 0, bottom: 0 },
    { top: -1, bottom: 0 },
  ];

  const tell = (more: Partial<WheelHud<V>>) => {
    if (!hud) return;
    hud = { ...hud, ...more };
    for (const each of listeners) each();
  };
  const dark = () => {
    lit = { wedges: [], until: 0 };
  };
  const tune = (which: WheelTune) => {
    if (which === "chip") desk.hits(() => [{ what: "chip", loud: 0.5, x: 0 }]);
    else desk.notes(NOTES[which]);
  };

  function paintNow(next: readonly W[]) {
    const key = JSON.stringify(next);
    later = null;
    if (key === painted) return;
    painted = key;
    faces = next;
    if (pegs.length !== next.length) {
      pegs = pegsOf(next.length);
      feel = feelFor(next.length);
    }
    drawer.repaint();
  }

  /** Shows the newest view, unless it knows something that nobody can see yet. */
  function offer() {
    const view = latest;
    if (!view) return;
    const state = read(view);
    if (state.roll && state.over && turning && !turning.told && !turning.soft) return;
    const before = hud?.view;
    hud = hud ? { ...hud, view } : { view, turns: false, told: 0, held: false, past: 0, soft: 0 };
    const to = state.hangs;
    // Only when somebody else moved it. Where your own hand left it after a push that did not count, it stays.
    if (!turning && !finger && to.at !== hung) stand = { ...to, speed: 0 };
    if (!turning) hung = to.at;
    const next = options.faces(view);
    // What it stopped on is seen first. Many views can come in that time, and none of them makes it longer.
    if (state.shows && before && clock < lit.until) later = { faces: next, at: lit.until };
    else {
      if (state.dark || state.shows) dark();
      paintNow(next);
    }
    const sounds = before && options.tune?.(view, before);
    if (sounds) tune(sounds);
    for (const each of listeners) each();
  }

  // ---- swinging
  const begins = (from: Hangs, speed: number, more: Partial<Turning>) => {
    finger = null;
    dark();
    if (later) paintNow(later.faces);
    const start = { ...from, speed };
    turning = {
      ...{ roll: null, from, speed, it: letGo(start, pegs, feel), seek: null },
      ...{ since: clock, heard: 0, told: false, soft: false },
      ...more,
    };
    if (latest) passing?.starts(latest);
    tell({ turns: !turning.soft, held: false, past: 0 });
  };
  /** A swing that everybody hears of. The one of this page goes on as it was, and only looks for its end now. */
  function hears(roll: WheelRoll) {
    const { drawn, from, speed } = roll;
    const start = { ...from, speed };
    const seek = drawn ? seekSwing(start, pegs, feel, drawn) : null;
    const own = turning && !turning.roll && !turning.soft && roll.seat === seat ? turning : null;
    // The table can have done it for somebody who was just too late: then that is the one.
    if (own && abs(own.speed - speed) < 1e-6) {
      Object.assign(own, { roll, seek });
      return;
    }
    begins(from, speed, { roll, seek, since: alone ? clock : null });
  }
  function throws(speed: number) {
    const view = latest;
    if (!view) return;
    const from = { at: stand.at, peg: stand.peg };
    begins(from, speed, {});
    const own = turning;
    // By hand it has to go round once: that is known at once, because nothing is drawn.
    if (read(view).round && own && own.it.turns < 1) {
      own.soft = true;
      tell({ turns: false, soft: (hud?.soft ?? 0) + 1 });
      return;
    }
    may = false;
    /** It did not count: then it was only a push. */
    const only = () => {
      if (turning !== own || !own || own.roll || own.soft) return;
      own.soft = true;
      tell({ turns: false });
      offer();
    };
    void options.swings(speed, from, view).then((ok) => {
      if (ok === false) only();
      // What came too late is not answered at all. Without this the page would wait for it.
      else setTimeout(only, UNHEARD);
    });
  }

  const hear = (tick: Tick) => {
    desk.hits(() => [heardOf(tick)]);
    if (tick.what === "slip") slip = { at: clock, side: stand.speed > 0 ? -1 : 1 };
  };
  /** Other wedges came under the leather. */
  function passes(before: number) {
    if (!turning || turning.soft || !passing) return;
    const way = stand.peg < before ? -1 : 1;
    let brings = 0;
    for (let peg = before; peg !== stand.peg; peg += way) {
      brings += passing.brings(wedgeOf(pegs, peg + way));
    }
    if (brings === 0) return;
    const past = (hud?.past ?? 0) + brings;
    if (brings > 0)
      desk.notes([{ hz: 620 * 2 ** ((floor(past) % 24) / 24), loud: 0.07, seconds: 0.06 }]);
    tell({ past });
  }
  const seconds = (own: Turning) =>
    own.since === null ? max(0, (options.now() - (own.roll?.at ?? 0)) / 1000) : clock - own.since;

  function step(dt: number) {
    if (finger) {
      const { to, speed } = fingerNow(finger);
      const news: Tick[] = [];
      drag(stand, pegs, feel, { to, speed, seconds: dt }, (what, peg) =>
        news.push({ what, peg, at: 0, speed: abs(stand.speed) * feel.stops }),
      );
      for (const tick of news) hear(tick);
      return;
    }
    const own = turning;
    if (!own) return;
    if (own.seek) {
      const found = own.seek.look(10);
      if (found) [own.it, own.seek] = [found, null];
    }
    const t = seconds(own);
    const { it } = own;
    const before = stand.peg;
    stand = it.at(t);
    for (; own.heard < it.ticks.length; own.heard++) {
      const tick = it.ticks[own.heard] as Tick;
      if (tick.at > t) break;
      // Who comes in halfway does not hear all of it at once.
      if (tick.at > t - 0.1) hear(tick);
    }
    if (stand.peg !== before) passes(before);
    // Without an answer nobody knows how it ends, so nothing is said about it.
    const ready = own.roll !== null && own.seek === null;
    if (!own.told && ready && t > min(it.sure + 0.12, it.lasts)) {
      own.told = true;
      lit = { wedges: [it.wedge], until: clock + SHOWS };
      tell({ turns: false, told: own.roll?.id ?? 0 });
      offer();
    }
    if (t > it.lasts && (own.told || own.soft)) {
      turning = null;
      if (latest && !own.soft) {
        // After a swing it hangs where everybody says that it hangs.
        const to = read(latest).hangs;
        if (abs(to.at - stand.at) < 2) stand = { ...to, speed: 0 };
        hung = to.at;
        offer();
      }
    }
  }
  function look(dt: number) {
    let part = 0;
    if (turning && !turning.seek && !turning.soft && !calm) {
      part = smooth((3.6 - (turning.it.sure - seconds(turning))) / 1.6);
      if (turning.told) part *= 1 - smooth((seconds(turning) - turning.it.sure - 1.1) / 0.5);
    }
    const rest = (hud && options.shot?.(hud.view)) ?? WHOLE;
    if (eye.zoom === 0) Object.assign(eye, rest);
    const by = 1 - exp(-dt * (part > 0 ? 3.4 : 5));
    eye.zoom = mix(eye.zoom, mix(rest.zoom, close.zoom, part), by);
    eye.y = mix(eye.y, mix(rest.y, close.y, part), by);
    if (barsNow.top < 0) Object.assign(barsNow, bars);
    const slide = calm ? 1 : 1 - exp(-dt * 7);
    barsNow.top = mix(barsNow.top, bars.top, slide);
    barsNow.bottom = mix(barsNow.bottom, bars.bottom, slide);
    if (later && clock > later.at) {
      paintNow(later.faces);
      dark();
    }
  }
  const lamps = () => {
    const all = new Array<number>(LAMPS).fill(0);
    const light = (wedge: number, much: number) => {
      const [from, to] = [pegs[wedge] ?? 0, pegs[wedge + 1] ?? 1];
      for (let f = 0; f < LAMPS; f++) {
        const at = (f + 0.5) / LAMPS;
        if (at >= from && at < to) all[f] = max(all[f] ?? 0, much);
      }
    };
    for (const wedge of marks) light(wedge, 0.32 + (calm ? 0 : 0.12 * Math.sin(clock * 4)));
    for (const wedge of lit.wedges) light(wedge, 1);
    return all;
  };
  const draw = () =>
    drawer.draw({
      ...{ stand, pegs, lit: lamps(), zoom: eye.zoom || 1, to: [0, eye.y, 0], side: 0.1 },
      swings: calm ? 0 : tremble(slip.side, clock - slip.at),
      bars: { top: barsNow.top, bottom: barsNow.bottom },
    });

  let size = "";
  let screen = { width: 0, height: 0 };
  let last = performance.now();
  let frame = 0;
  /** Everything goes on until this moment. How long that was, in seconds. */
  const goesOn = (now: number): number => {
    const dt = max(0, min(0.25, (now - last) / 1000));
    last = max(last, now);
    if (!still && dt > 0) {
      clock += dt;
      step(dt);
    }
    return dt;
  };
  const loop = (now: number) => {
    frame = requestAnimationFrame(loop);
    if (screen.width === 0) {
      last = now;
      return;
    }
    look(goesOn(now));
    draw();
  };
  frame = requestAnimationFrame(loop);
  // The numbers are painted once: again when their font came in later.
  document.fonts?.ready.then(() => drawer.repaint()).catch(() => {});

  // ---- the hand
  /** Clockwise from the top in turns, and how far from the middle: 1 is the edge. */
  const angleOf = (x: number, y: number) => {
    const [middle, edge] = [drawer.onScreen([0, 0, 3]), drawer.onScreen([51, 0, 3])];
    const [dx, dy] = [x - middle.x, y - middle.y];
    return {
      angle: atan2(dx, -dy) / (PI * 2),
      far: hypot(dx, dy) / max(1, hypot(edge.x - middle.x, edge.y - middle.y)),
    };
  };
  const placeOf = (e: PointerEvent) => {
    const { left, top } = holder.getBoundingClientRect();
    return angleOf(e.clientX - left, e.clientY - top);
  };
  const isFree = () => !finger && !(turning && !turning.told && !turning.soft);
  const takes = (e: PointerEvent) => {
    desk.tap();
    const { angle, far } = placeOf(e);
    if (tapped && !may) {
      if (far > 0.95 || far < 0.2) return;
      const at = stand.at + angle;
      const place = at - floor(at);
      tapped(pegs.reduce((best, peg, k) => (place >= peg ? k : best), 0));
      return;
    }
    if (!may || !isFree()) return;
    if (far > 1.25 || far < 0.12) return;
    // What happened before this belongs to the wheel, and not to the finger.
    goesOn(performance.now());
    turning = null;
    try {
      holder.setPointerCapture(e.pointerId);
    } catch {
      // Only a real finger can be captured.
    }
    finger = {
      id: e.pointerId,
      angle,
      to: stand.at,
      moved: 0,
      was: [{ t: e.timeStamp, to: stand.at }],
    };
    tell({ held: true });
  };
  const moves = (e: PointerEvent) => {
    if (finger?.id !== e.pointerId) return;
    const { angle } = placeOf(e);
    let by = angle - finger.angle;
    by -= Math.round(by);
    finger.angle = angle;
    // The wheel goes to the right: the place under the leather goes back.
    finger.to -= by;
    finger.moved += abs(by);
    finger.was.push({ t: e.timeStamp, to: finger.to });
    if (finger.was.length > 40) finger.was.shift();
  };
  const lets = (e: PointerEvent) => {
    if (finger?.id !== e.pointerId) return;
    // On a slow phone much of a swipe comes after the last picture. That counts too.
    goesOn(performance.now());
    const { moved } = finger;
    const flicked = flick * speedOf(finger, e.timeStamp);
    const leaves = abs(flicked) > abs(stand.speed) ? flicked : stand.speed;
    const speed = max(-MOST, min(MOST, leaves));
    finger = null;
    if (may && abs(speed) >= LEAST) {
      throws(speed);
      return;
    }
    // Too soft: it goes on for a bit, and that does not count.
    begins({ at: stand.at, peg: stand.peg }, speed || 1e-4, { soft: true });
    tell({ held: false, turns: false, soft: (hud?.soft ?? 0) + (moved > 0.02 ? 1 : 0) });
  };
  holder.addEventListener("pointerdown", takes);
  holder.addEventListener("pointermove", moves);
  holder.addEventListener("pointerup", lets);
  holder.addEventListener("pointercancel", lets);

  return {
    canvas,
    get hud() {
      return hud;
    },
    watch(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    see(view) {
      const before = latest;
      latest = view;
      if (!before) paintNow(options.faces(view));
      const { roll, over } = read(view);
      const known = turning?.roll?.id ?? hud?.told ?? 0;
      // In a new game the numbers begin again.
      if (roll && roll.id !== known && (roll.id > known || roll.seat !== seat)) {
        // Who comes in later sees how it ended, and not the whole swing again.
        if (alone || (turning && !turning.roll) || !over) hears(roll);
        else if (hud) hud = { ...hud, told: roll.id };
      }
      offer();
      // Who comes in when it has ended knows that too.
      if (!before && roll && !turning) tell({ told: roll.id });
    },
    get may() {
      return may;
    },
    set may(next) {
      may = next;
    },
    swing(hard) {
      if (!may || !isFree()) return;
      const speed = hard === null ? 0.9 + random() * 0.5 : mix(LEAST + 0.12, MOST, hard);
      throws(speed * (hard === null ? sign(random() - 0.5) || 1 : -1));
    },
    onWedge(listener) {
      tapped = listener;
    },
    mark(wedges) {
      marks = wedges;
    },
    around(what) {
      const dots = (points: readonly Point[]) =>
        points.map((p) => {
          const { x, y } = drawer.onScreen(p);
          return [x, y] as const;
        });
      if (what === "leather") {
        const { top, long, from, to } = LEATHER;
        const low = top - long - 3;
        return dots([
          [-4, top + 3, to],
          [4, top + 3, to],
          [4, low, from],
          [-4, low, from],
        ]);
      }
      const ring = (from: number, to: number, r: number, many: number) =>
        Array.from({ length: many + 1 }, (_, k): Point => {
          const a = (from + ((to - from) * k) / many) * PI * 2;
          return [Math.sin(a) * r, Math.cos(a) * r, 2];
        });
      if (what === "wheel") return dots(ring(0, 1, 52, 32));
      const [from, to] = [(pegs[what] ?? 0) - stand.at, (pegs[what + 1] ?? 1) - stand.at];
      return dots([...ring(from, to, PEGS.ring - 2, 5), ...ring(to, from, 12, 2)]);
    },
    hold(next) {
      still = next && alone;
    },
    resize(width, height, next) {
      Object.assign(bars, next);
      screen = { width, height };
      const dots = min(2.5, devicePixelRatio || 1);
      if (size === `${width} ${height} ${dots}`) return;
      size = `${width} ${height} ${dots}`;
      drawer.resize({ width, height }, dots);
    },
    tune,
    sound: {
      get on() {
        return desk.on;
      },
      set on(next) {
        desk.on = next;
      },
      tap: () => desk.tap(),
    },
    redraw() {
      if (screen.width === 0) return false;
      draw();
      return true;
    },
    dispose() {
      cancelAnimationFrame(frame);
      listeners.clear();
      for (const [name, run] of [
        ["pointerdown", takes],
        ["pointermove", moves],
        ["pointerup", lets],
        ["pointercancel", lets],
      ] as const) {
        holder.removeEventListener(name, run);
      }
      desk.dispose();
      drawer.dispose();
      canvas.remove();
    },
  };
}
