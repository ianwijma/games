/**
 * The wheel on a page: a thumb can swing it, it ticks, and the camera comes closer for the last ticks. It also decides what the
 * page may say by now: a view that knows where the wheel stops waits here until everybody can see it.
 */
import { copyOf } from "@games/react";
import { createDesk, type Point } from "@games/stage";
import {
  createUprightDrawer,
  drag,
  feelOf,
  heardOf,
  LEATHER,
  letGo,
  PEGS,
  type Stand,
  type Swing,
  seekSwing,
  TICKS,
  type Tick,
  tremble,
  type UprightDrawer,
  wedgeOf,
} from "@games/wheels/upright";
import { goesPast, type Piece } from "./build";
import type { Action, View } from "./game";
import { wordsOn } from "./game";
import { LAST } from "./hand";
import {
  buildFace,
  colourOf,
  type Disc,
  handFace,
  inkOn,
  LOOK,
  paintFace,
  stayFace,
  type Wedge,
  wordsFace,
} from "./look";
import { type Hangs, hangsIn, LEAST, MOST, pegsOf, type Roll } from "./roll";
import { shareOf, timesIn } from "./stay";

/** What there is to see now, for everything around the picture. */
export interface Hud {
  /** The newest view that tells nothing too early. */
  view: View;
  /** The wheel turns, and nobody can see yet where it ends. */
  turns: boolean;
  /** Everybody can see where it ended: which swing that was. 0: none yet. */
  told: number;
  /** Somebody of this page has it in their hand. */
  held: boolean;
  /** What went past brought so far, in "Your wheel". */
  past: number;
  /** Goes up when a swing was too soft to count. */
  soft: number;
}
export interface Play {
  readonly hud: Hud | null;
  watch(listener: () => void): () => void;
  see(view: View): void;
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
  tune(which: "good" | "big" | "bad" | "tap" | "put"): void;
  sound: { on: boolean; tap(): void };
  picture(): HTMLCanvasElement | null;
  dispose(): void;
}

const { abs, atan2, exp, floor, hypot, max, min, PI, random, sign } = Math;
const mix = (a: number, b: number, part: number) => a + (b - a) * part;
const smooth = (t: number) => {
  const u = min(1, max(0, t));
  return u * u * (3 - 2 * u);
};
/** So many lamps go around: a wedge has all of those that are in it. */
const LAMPS = 48;
/** So long (seconds) what came out stays lit before the wheel looks as it does after it. */
const SHOWS = 1.5;
/** Milliseconds: over so many the speed of a finger is measured, and so long without a movement it still goes on. */
const [OVER, IDLE] = [80, 45] as const;
/** Milliseconds after which the room has not heard of a swing. */
const UNHEARD = 4000;

/** A finger on the wheel: which way it points, and where it wanted the wheel to be at the moments that it moved. */
interface Finger {
  id: number;
  angle: number;
  to: number;
  moved: number;
  was: { t: number; to: number }[];
}
/**
 * A phone says only now and then where a finger is, and often once less just before it lets go. One picture in which it seems to
 * stand still would stop the whole wheel, so for a moment it goes on as it went.
 */
function fingerNow({ to, was }: Finger): { to: number; speed: number } {
  const last = was[was.length - 1];
  const first = last && was.find((w) => last.t - w.t <= OVER);
  if (!last || !first || first === last) return { to, speed: 0 };
  const ago = performance.now() - last.t;
  const speed = (last.to - first.to) / max(0.008, (last.t - first.t) / 1000);
  return ago > IDLE ? { to, speed: 0 } : { to: to + (speed * max(0, ago)) / 1000, speed };
}

/** A swing that goes on. */
interface Turning {
  /** Null: this page swung it, and the room has not answered yet. */
  roll: Roll | null;
  from: Hangs;
  speed: number;
  it: Swing;
  /** It still looks for the wheel that ends where it has to. */
  seek: ReturnType<typeof seekSwing> | null;
  /** When it began: on the own clock of this page, or else on that of the server. */
  since: number | null;
  heard: number;
  told: boolean;
  /** Too soft to count. */
  soft: boolean;
}

export function createPlay(
  holder: HTMLElement,
  options: {
    seat: number;
    calm: boolean;
    /** Nobody else is there: a lesson. Then it only has a clock of its own. */
    alone: boolean;
    names(): readonly string[];
    serverNow(): number;
    send(action: Action): Promise<unknown>;
  },
): Play {
  const { seat, calm, alone } = options;
  const canvas = document.createElement("canvas");
  holder.append(canvas);
  let faces: readonly Wedge[] = [];
  let pegs = pegsOf(24);
  let feel = feelOf(24);
  const drawer: UprightDrawer = createUprightDrawer(canvas, LOOK, {
    fields: LAMPS,
    paint: (ctx) => paintFace(ctx, faces, pegs),
  });
  const desk = createDesk({ voices: TICKS, volume: 0.9 });
  let stand: Stand = { ...hangsIn(24, 0), speed: 0 };
  let clock = 0;
  let turning: Turning | null = null;
  let finger: Finger | null = null;
  let still = false;
  let may = false;
  /** The newest view, and what the page may know of it. */
  let latest: View | null = null;
  let hud: Hud | null = null;
  const listeners = new Set<() => void>();
  /** A face that comes when what is lit has been seen. */
  let later: { faces: readonly Wedge[]; at: number } | null = null;
  let painted = "";
  let lit: { wedges: readonly number[]; much: number } = { wedges: [], much: 0 };
  let marks: readonly number[] = [];
  let tapped: ((wedge: number) => void) | null = null;
  /** What goes past, counted while it turns, on a copy of the wheel. */
  let counted: (Piece | null)[] = [];
  /** Where the room said last that it hangs. */
  let hung = Number.NaN;
  let slip = { at: -9, side: 1 };
  const eye = { zoom: 1, y: 0 };
  const [bars, barsNow] = [
    { top: 0, bottom: 0 },
    { top: -1, bottom: 0 },
  ];

  const tell = (more: Partial<Hud>) => {
    if (!hud) return;
    hud = { ...hud, ...more };
    for (const each of listeners) each();
  };

  // ---- what a view says of the wheel of this page
  const rollIn = (view: View): Roll | null =>
    view.owns
      ? (view.owns[seat]?.roll ?? null)
      : view.hand
        ? (view.hand.rolls[seat] ?? null)
        : view.roll;
  /** The room is further than this swing, so the view knows how it ended. */
  const isOver = (view: View): boolean =>
    view.owns ? (view.owns[seat]?.brought ?? null) !== null : view.phase !== "turns";
  const hangsOf = (view: View): Hangs => (view.owns ? view.owns[seat]?.hangs : null) ?? view.hangs;

  function facesOf(view: View): readonly Wedge[] {
    const { config, chairs, stay, hand, owns, round } = view;
    if (stay) return stayFace(stay.wedges, timesIn(round, config.rounds) * shareOf(chairs.length));
    if (owns) return buildFace(owns[max(0, seat)]?.build.wedges ?? []);
    if (!hand) return wordsFace(wordsOn(config.words), config.words.length);
    const discs = new Map<number, Disc[]>();
    // You first, so you can always see where you are.
    const order = [...hand.ends.keys()].sort((a, b) => Number(b === seat) - Number(a === seat));
    for (const s of view.phase === "rest" || view.phase === "over" ? order : []) {
      const end = hand.ends[s];
      if (end === null || end === undefined) continue;
      const colour = colourOf(s);
      const text = (options.names()[s] ?? "?").slice(0, 1).toUpperCase();
      discs.set(end, [...(discs.get(end) ?? []), { colour, ink: inkOn(colour), text }]);
    }
    return handFace(hand.gold, round >= config.throws ? LAST : 1, discs);
  }
  function paintNow(next: readonly Wedge[]) {
    const key = JSON.stringify(next);
    later = null;
    if (key === painted) return;
    painted = key;
    faces = next;
    if (pegs.length !== next.length) {
      pegs = pegsOf(next.length);
      feel = feelOf(next.length);
    }
    drawer.repaint();
  }

  /** Shows the newest view, unless it knows something that nobody can see yet. */
  function offer() {
    const view = latest;
    if (!view) return;
    const roll = rollIn(view);
    if (roll && isOver(view) && turning && !turning.told && !turning.soft) return;
    const before = hud?.view;
    const fresh = !before;
    hud = hud ? { ...hud, view } : { view, turns: false, told: 0, held: false, past: 0, soft: 0 };
    const to = hangsOf(view);
    // Only when the room moved it. Where your own hand left it after a push that did not count, it stays.
    if (!turning && !finger && to.at !== hung) stand = { ...to, speed: 0 };
    if (!turning) hung = to.at;
    const next = facesOf(view);
    // What it stopped on is seen first, and only then it turns red.
    const shows = view.stay?.said?.what === "prize" && view.phase === "choose" && !fresh;
    if (shows) later = { faces: next, at: clock + SHOWS };
    else {
      // In "Your wheel" it stays lit until something new is on it.
      const own = view.owns?.[seat];
      const seen = view.owns
        ? !!own?.brought && own.offers === null
        : view.phase === "swing" && view.stay?.said?.what !== "again";
      if (seen) dark();
      paintNow(next);
    }
    for (const each of listeners) each();
  }
  const dark = () => {
    lit = { wedges: [], much: 0 };
  };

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
    const own = latest?.owns?.[seat]?.build.wedges;
    counted = (own ?? []).map((piece) => piece && { ...piece });
    tell({ turns: !turning.soft, held: false, past: 0 });
  };
  /** A swing that everybody hears of. The one of this page goes on as it was, and only looks for its end now. */
  function hears(roll: Roll) {
    const { drawn, from, speed } = roll;
    const start = { ...from, speed };
    const seek = drawn ? seekSwing(start, pegs, feel, drawn) : null;
    if (turning && !turning.roll && !turning.soft && roll.seat === seat) {
      Object.assign(turning, { roll, seek });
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
    if (view.hand && own && own.it.turns < 1) {
      own.soft = true;
      tell({ turns: false, soft: (hud?.soft ?? 0) + 1 });
      return;
    }
    may = false;
    const action: Action = { type: "swing", step: view.step, speed, from };
    /** The room did not want it: then it was only a push. */
    const only = () => {
      if (turning !== own || !own || own.roll || own.soft) return;
      own.soft = true;
      tell({ turns: false });
    };
    void options.send(action).then((ok) => {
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
    if (!turning || turning.soft || counted.length === 0) return;
    const way = stand.peg < before ? -1 : 1;
    let brings = 0;
    for (let peg = before; peg !== stand.peg; peg += way) {
      brings += goesPast(counted, wedgeOf(pegs, peg + way));
    }
    if (brings === 0) return;
    const past = (hud?.past ?? 0) + brings;
    if (brings > 0)
      desk.notes([{ hz: 620 * 2 ** ((floor(past) % 24) / 24), loud: 0.07, seconds: 0.06 }]);
    tell({ past });
  }
  const seconds = (own: Turning) =>
    own.since === null
      ? max(0, (options.serverNow() - (own.roll?.at ?? 0)) / 1000)
      : clock - own.since;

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
    // Without an answer of the room nobody knows how it ends, so nothing is said about it.
    const ready = own.roll !== null && own.seek === null;
    if (!own.told && ready && t > min(it.sure + 0.12, it.lasts)) {
      own.told = true;
      lit = { wedges: [it.wedge], much: 1 };
      tell({ turns: false, told: own.roll?.id ?? 0 });
      offer();
    }
    if (t > it.lasts && (own.told || own.soft)) {
      turning = null;
      if (latest && !own.soft) {
        // After a swing it hangs where the room says that it hangs.
        const to = hangsOf(latest);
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
    const by = 1 - exp(-dt * (part > 0 ? 3.4 : 5));
    eye.zoom = mix(eye.zoom, mix(1, 2.1, part), by);
    eye.y = mix(eye.y, part * 47, by);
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
    for (const wedge of lit.wedges) light(wedge, lit.much);
    return all;
  };
  const draw = () =>
    drawer.draw({
      ...{ stand, pegs, lit: lamps(), zoom: eye.zoom, to: [0, eye.y, 0], side: 0.1 },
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
    if (!may || finger || (turning && !turning.told && !turning.soft)) return;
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
    const speed = max(-MOST, min(MOST, stand.speed));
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

  const TUNES = {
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

  return {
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
      if (!before) paintNow(facesOf(view));
      const roll = rollIn(view);
      const known = turning?.roll?.id ?? hud?.told ?? 0;
      // In a new game the numbers begin again.
      if (roll && roll.id !== known && (roll.id > known || roll.seat !== seat)) {
        const ago = options.serverNow() - roll.at;
        // Who comes in later sees how it ended, and not the whole swing again.
        if (alone || (turning && !turning.roll) || ago < roll.sure) hears(roll);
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
      if (!may || finger || (turning && !turning.told && !turning.soft)) return;
      const speed = hard === null ? 0.9 + random() * 0.5 : mix(LEAST + 0.12, MOST, hard);
      // It goes on the way that it went the last time.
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
    tune: (which) => desk.notes(TUNES[which]),
    sound: {
      get on() {
        return desk.on;
      },
      set on(next) {
        desk.on = next;
      },
      tap: () => desk.tap(),
    },
    picture() {
      if (screen.width === 0) return null;
      // What a graphics card drew is gone after the picture: so draw it again, and copy it at once.
      draw();
      return copyOf(canvas);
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
