/**
 * Shows a table with a dome on one page: the dome under your thumb and that of the others, the camera, and all the sounds.
 * What the host says is shown one thing after the other. So the screen around the table (`hud`) never knows more than what
 * you can see: a result is not there before the dome is up. What can be won, and what it all looks like, is up to the game.
 */
import type { Tune } from "@games/cards";
import {
  type Camera,
  createDesk,
  createStage,
  type Moment,
  type Point,
  type Scenery,
  type StageLook,
  type Tones,
} from "@games/stage";
import { between, cameraOf, type Shot } from "@games/wheels";
import type { Engine } from "../engine";
import { createDome, type DomeLook, type DomeScene } from "./draw";
import { RIM } from "./reveal";
import { createDomeShow } from "./show";
import { bumpOf, DOME_VOICES, type Dome, type DomeVoice, rattleOf } from "./sound";

/** What the picture has to know of a table. */
export interface DomeView {
  /**
   * - shake: it waits for `turn` to shake. open: for who opens it. told: that lies there now, and everybody looks.
   * - look: `turn` looks under it, and nobody else. judge: does somebody believe what they say?
   * - bet, guess: they decide something. over: nobody plays any more.
   */
  phase: "shake" | "bet" | "look" | "judge" | "guess" | "open" | "told" | "over";
  /** Who has the dome. And who opens it, when that is somebody else. */
  turn: number;
  judge: number | null;
  /** How many shakes there were. */
  n: number;
  /** What came to light under the dome, and how many come with the next lift. */
  opened: readonly number[];
  opens: number;
  /** What lies outside, for all to see. And whether it stayed there with the last shake. */
  out: number | null;
  stays: boolean;
  /** All three, for who looked. */
  mine: readonly number[] | null;
  /** What comes to light now, for who has hold of the dome. */
  next: readonly number[] | null;
}

/** What the screen around the table may know by now. */
export interface DomeHud<V> {
  /** While something moves it is the one from before that, also when the host is further. */
  view: V;
  /** The dome moves, or there is more to show: nobody can choose anything now. */
  busy: boolean;
  /** You can shake it, or open it. */
  shakes: boolean;
  lifts: boolean;
  /** Your thumb is on it now. Whatever hears that thumb has to stay until it lets go. */
  holds: boolean;
  /** You looked under it, and see all three. */
  looked: boolean;
}
/** What you do with your thumb. */
export interface DomeHands {
  shake(leave: boolean): void;
  hold(): void;
  lift(): void;
}
export interface DomePlay<V> {
  readonly hud: DomeHud<V>;
  watch(listener: () => void): () => void;
  see(view: V): void;
  resize(width: number, height: number, bars: { top: number; bottom: number }): void;
  /** Who hears what your thumb does. */
  hands(hands: DomeHands): void;
  /** The die that lies outside stays there with your next shake. */
  leave: boolean;
  /** Your thumb, in CSS pixels. False: there is nothing to take hold of. */
  grab(x: number, y: number, time: number): boolean;
  drag(x: number, y: number): void;
  release(time: number): void;
  /** The same without a thumb. */
  itself(): void;
  /** Where points are on the screen, for words that point at them. */
  where(places: readonly Point[]): (readonly [number, number])[];
  /** The camera does not move any more. */
  readonly rests: boolean;
  sound: { on: boolean; tap(): void; knock(): void };
  /** Draws it again, for who wants to copy the picture at once: what a graphics card drew is gone after it. */
  redraw(): boolean;
  dispose(): void;
}
export interface DomePlayOptions<V extends DomeView> {
  /** Your seat, or below 0 for who only looks. */
  own: number;
  calm: boolean;
  /** Which dome stands there. */
  kind(view: V | null): Dome;
  look: { stage: StageLook; dome: DomeLook; scenery: Scenery };
  shots: {
    /** The dome on its dish, with room for it to go up. The dice come to light in the order of this camera. */
    whole: Shot;
    /** The dice, when all of them are open. */
    close: Shot;
    /** With a die that lies in front of the dish. */
    front: Shot;
  };
  /** So high is what stands right below the dome, in CSS pixels. */
  below: number;
  /** What that sounds like. `before`: how it was until now. */
  tune?(view: V, before: V): Tune | null;
  /** So many people knock on the table now. */
  knocks?(view: V, before: V): number;
  /** From 0 to 1. */
  volume?: number;
}

type Voice = DomeVoice | "rail";
/** Knuckles on the wood of the table: that is how it shouts. */
const RAIL: Tones = {
  tones: [
    [172, 0.8, 0.03],
    [318, 0.5, 0.017],
    [905, 0.16, 0.006],
  ],
  tick: [0.22, 0.004, 0.7],
};
/** What it sounds like when it did not go your way. */
export const LOST: Tune = [
  [311, 0],
  [233, 0.16],
];
/** The first, second and third die that comes to light. Always the same tones, whatever it shows. */
const SEEN = [523, 659, 784] as const;
const SHARP = 2;
/** So many pixels of dragging open the dome for one die, and all the way. */
const [STEP, WAY] = [95, 170] as const;
/** Less than this is a tap: then it goes by itself. In pixels and in milliseconds. */
const [TAP, SHORT] = [22, 130] as const;
/** From so much of the way on it does not fall back. */
const ENOUGH = 0.7;
/** More than so many things to show: this page was away. It goes there at once. */
const BEHIND = 7;
/** So many seconds after its last goal the camera is nearly there. */
const SETTLES = 0.6;

const mix = (a: number, b: number, part: number) => a + (b - a) * part;
/** Who opens the dome. */
const openerOf = ({ judge, turn }: DomeView) => judge ?? turn;
/** Nothing moves between these two: only what stands around the table is different. */
const isSame = (a: DomeView, b: DomeView) =>
  a.n === b.n &&
  a.phase === b.phase &&
  a.turn === b.turn &&
  a.judge === b.judge &&
  a.out === b.out &&
  a.opened.length === b.opened.length;

export function createDomePlay<V extends DomeView>(
  canvas: HTMLCanvasElement,
  engine: Engine,
  options: DomePlayOptions<V>,
): DomePlay<V> {
  const { own, calm, look: looks_, shots, below, volume = 0.85 } = options;
  const wide = looks_.stage.view.wide as number;
  const stage = createStage<Moment & DomeScene>(canvas, looks_.stage, looks_.scenery, (gl) => {
    const dome = createDome(gl, looks_.dome);
    return {
      load: (scene) => dome.set(scene),
      shade: (lay) => dome.shade(lay),
      draw: (lay) => dome.draw(lay),
    };
  });
  let screen = { width: 1, height: 1 };
  let bars = { top: 0, bottom: 0 };
  const barsNow = { top: -1, bottom: 0 };
  let camera: Camera = stage.camera;
  const look = (shot: Shot, room: typeof bars) => cameraOf(shot, wide, { ...screen, ...room });
  const show = createDomeShow(engine, {
    eye: () => look(show?.outside ? shots.front : shots.whole, bars).eye,
  });
  const desk = createDesk<Voice>({
    voices: { ...DOME_VOICES, rail: RAIL },
    ...{ volume, wide: 16 },
  });
  const listeners = new Set<() => void>();

  /** What is shown, and what comes after it. */
  let now: V | null = null;
  const queue: V[] = [];
  /** The last shake that was begun on this page. */
  let shaken = 0;
  /** What was told to the host already: which die of which shake. */
  let told = "";
  let held = "";
  let looked = false;
  let does: DomeHands = { shake() {}, hold() {}, lift() {} };
  let hud: DomeHud<V> | null = null;
  let [near, front, glow] = [0, 0, 0];
  let [clock, moved] = [1, 0];
  let finger: { x: number; y: number; far: number; at: number } | null = null;

  const tune = (notes: Tune, loud = 0.13) =>
    desk.notes(notes.map(([hz, after]) => ({ hz, after, seconds: 0.24, loud })));
  const isOpener = (view: V) => view.phase === "open" && openerOf(view) === own;
  const looks = (view: V) => view.phase === "look" && view.turn === own;
  /** The host is further than this already. */
  const isLate = (view: V) =>
    queue.some((v) => v.n > view.n || v.opened.length > view.opened.length);
  const calmly = () => calm || document.hidden;
  const canShake = () =>
    now?.phase === "shake" && now.turn === own && queue.length === 0 && !show.busy;

  function tell() {
    if (!now) return;
    const next: DomeHud<V> = {
      view: now,
      busy: queue.length > 0 || show.busy || show.held,
      shakes: canShake(),
      lifts: show.lifts && (isOpener(now) || (looks(now) && !looked)),
      holds: finger !== null,
      looked: looked && looks(now),
    };
    const names = Object.keys(next) as (keyof DomeHud<V>)[];
    const same = hud && names.every((k) => hud?.[k] === next[k]);
    if (same) return;
    hud = next;
    for (const listener of listeners) listener();
  }

  // ---------------------------------------------------------------- what the host said, one after the other

  /** At once, without a way to it: who comes in later, was away, or wants no movement. */
  function place(view: V) {
    show.lay(view.opened, view.out);
    shaken = view.n;
  }
  /** Is this what lies there now? If not, it begins to move there. */
  function arrives(view: V): boolean {
    const was = now;
    if (!was || calmly() || view.n > was.n + 1) {
      if (
        !was ||
        view.n > was.n ||
        view.opened.length > show.opened ||
        (view.out !== null) !== show.outside
      ) {
        place(view);
      }
      return true;
    }
    if (view.n > was.n) {
      if (shaken === view.n) return true;
      if (show.openness > 0.01) show.close();
      else {
        shaken = view.n;
        show.shake(false, view.stays);
      }
      return false;
    }
    if (view.out !== null && !show.outside && view.phase !== "shake") {
      show.slidesOut(looks(was) ? (was.mine?.indexOf(view.out) ?? 0) : 0, view.out);
      return false;
    }
    const more = view.opened.slice(show.opened);
    if (more.length > 0 && !looks(was)) {
      if (!show.lifts) show.opens(more.length, false);
      else show.drop(true);
      show.light(more);
      return false;
    }
    return true;
  }
  /** It is there: now the screen may know it, and something new can begin. */
  function adopts(view: V) {
    const was = now;
    now = view;
    const { phase, opened, opens, next, mine, n } = view;
    if (phase === "shake" && show.openness > 0.01) show.close();
    if (phase === "look" && was?.phase !== "look") {
      looked = false;
      if (looks(view) && mine) {
        // What lies outside is the first one, and it is seen already.
        const hidden = view.out === null ? mine : mine.slice(1);
        show.opens(hidden.length, true);
        show.light(hidden);
      } else if (!calmly()) show.peeks(true);
    }
    if (phase === "judge" && was?.phase === "look") show.close();
    if (isOpener(view)) {
      const key = `${n}.${opened.length}`;
      if (!show.lifts && told !== key && show.opened === opened.length) show.opens(opens, true);
      if (next) show.light(next);
    }
    if (was) sounds(view, was);
  }
  function sounds(view: V, was: V) {
    const many = Math.min(3, options.knocks?.(view, was) ?? 0);
    for (let k = 0; k < many; k++) setTimeout(knock, k * 90);
    const notes = own < 0 ? null : options.tune?.(view, was);
    if (notes) tune(notes);
  }
  function goes() {
    if (queue.length > BEHIND) {
      const last = queue.at(-1) as V;
      queue.length = 0;
      place(last);
      now = null;
      queue.push(last);
    }
    while (queue.length > 0 && !show.busy && !show.held) {
      const view = queue[0] as V;
      if (!arrives(view)) return;
      queue.shift();
      adopts(view);
    }
  }
  const knock = () =>
    desk.hits((room) =>
      room > 1
        ? [
            { what: "rail", loud: 0.5, x: Math.random() * 12 - 6 },
            { what: "rail", loud: 0.36, x: Math.random() * 12 - 6, pitch: 1.06 },
          ]
        : [],
    );

  // ---------------------------------------------------------------- every picture

  function step(dt: number) {
    const kind = options.kind(now);
    const opened = show.opened;
    const { rattles, bumps } = show.step(dt);
    if (rattles.length > 0) {
      desk.hits((room) => rattleOf(rattles, kind).slice(0, room));
      if (rattles.some((r) => r.hard > 190)) navigator.vibrate?.(6);
    }
    for (const bump of bumps) {
      desk.hits((room) => (room > 0 ? [bumpOf(bump, kind)] : []));
      if (bump.what === "down") navigator.vibrate?.(14);
    }
    if (show.opened > opened && now) {
      const all = show.opened + (show.outside ? 1 : 0);
      tune([[SEEN[Math.min(2, all - 1)] ?? 784, 0]], 0.11);
      navigator.vibrate?.(10);
      if (looks(now)) looked = true;
      // This was it: the next die needs a new touch.
      finger = null;
      const key = `${now.n}.${now.opened.length}`;
      if (isOpener(now) && told !== key) {
        told = key;
        // It took too long, and the table did it already.
        if (!isLate(now)) does.lift();
      }
    }
    goes();
    const all = now?.phase === "told" && show.allOpen;
    glow = mix(glow, all && !show.busy ? 1 : 0, 1 - Math.exp(-dt * 7));
    const goals = [show.allOpen && !show.outside ? 1 : 0, show.outside ? 1 : 0] as const;
    if (Math.abs(near - goals[0]) + Math.abs(front - goals[1]) > 0.04) moved = clock;
    const by = calm ? 1 : 1 - Math.exp(-dt * 6);
    near = mix(near, goals[0], by);
    front = mix(front, goals[1], by);
  }
  function paint(dt: number) {
    if (barsNow.top < 0 || calm) Object.assign(barsNow, bars);
    if (Math.abs(barsNow.bottom - bars.bottom) > 3) moved = clock;
    const by = 1 - Math.exp(-dt * 9);
    barsNow.top = mix(barsNow.top, bars.top, by);
    barsNow.bottom = mix(barsNow.bottom, bars.bottom, by);
    const shot = between(between(shots.whole, shots.front, front), shots.close, near);
    camera = look(shot, { top: barsNow.top + 4, bottom: barsNow.bottom + below });
    stage.draw({
      ...{ dice: show.dice, dish: show.dish, dome: show.dome, glow, camera },
      kind: options.kind(now),
    });
  }
  let last = performance.now();
  let frame = 0;
  const draw = (time: number) => {
    frame = requestAnimationFrame(draw);
    const dt = Math.min(0.05, Math.max(0.001, (time - last) / 1000));
    last = time;
    clock += dt;
    step(dt);
    paint(dt);
    tell();
  };
  frame = requestAnimationFrame(draw);

  /** So many pixels is one centimetre, in the middle of the dish. */
  const scale = () => Math.max(4, camera.onScreen([1, 2, 0]).x - camera.onScreen([0, 2, 0]).x);
  /** The host has to know that you have hold of it: only then it says what comes. */
  function holds() {
    if (!now || !isOpener(now)) return;
    const key = `${now.n}.${now.opened.length}`;
    if (held === key) return;
    held = key;
    does.hold();
  }
  function hasShaken() {
    if (!now) return;
    shaken = now.n + 1;
    if (!isLate(now)) does.shake(play.leave && now.out !== null);
  }

  const play: DomePlay<V> = {
    get hud() {
      return hud as DomeHud<V>;
    },
    leave: false,
    watch(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    see(view) {
      const last = queue.at(-1);
      // A clock that runs is no reason to fall behind.
      if (last && isSame(last, view)) queue[queue.length - 1] = view;
      else queue.push(view);
      // What comes now goes past the queue: your thumb waits for it, and holds up everything else.
      const same = now?.n === view.n && now.opened.length === view.opened.length;
      if (same && view.next) show.light(view.next);
      // Right away when nothing moves, or the screen thinks for one picture that something does.
      goes();
      tell();
    },
    resize(width, height, next) {
      screen = { width, height };
      bars = next;
      moved = clock;
      stage.resize(screen, Math.min(SHARP, devicePixelRatio || 1));
      tell();
    },
    hands(hands) {
      does = hands;
    },
    grab(x, y, time) {
      if (finger) return false;
      if (canShake()) show.shake(true, play.leave && now?.out !== null);
      else if (hud?.lifts) holds();
      else return false;
      finger = { x, y, far: 0, at: time };
      return true;
    },
    drag(x, y) {
      if (!finger) return;
      const [dx, dy] = [x - finger.x, finger.y - y];
      finger.far = Math.max(finger.far, Math.hypot(dx, dy));
      // The screen stands up, so your thumb goes up and a bit to the back at the same time.
      if (show.held) show.move((dx / scale()) * 1.15, (dy / scale()) * 1.05);
      else {
        const whole = now !== null && (looks(now) || now.opens > 1);
        show.lift(dy / (whole ? WAY : STEP));
      }
    },
    release(time) {
      if (!finger) return;
      const tap = finger.far < TAP || time - finger.at < SHORT;
      finger = null;
      if (show.held) {
        show.letGo(tap);
        hasShaken();
      } else show.drop(tap || show.reached > ENOUGH);
    },
    itself() {
      if (finger) return;
      if (canShake()) {
        show.shake(true, play.leave && now?.out !== null);
        show.letGo(true);
        hasShaken();
      } else if (hud?.lifts) {
        holds();
        show.drop(true);
      }
    },
    where: (places) =>
      places.map((p) => {
        const { x, y } = camera.onScreen(p);
        return [x, y] as const;
      }),
    get rests() {
      return calm || (clock - moved > SETTLES && !show.busy);
    },
    sound: {
      get on() {
        return desk.on;
      },
      set on(next) {
        desk.on = next;
      },
      tap: () => desk.tap(),
      knock,
    },
    redraw() {
      if (!now) return false;
      paint(0);
      return true;
    },
    dispose() {
      cancelAnimationFrame(frame);
      listeners.clear();
      desk.dispose();
      stage.dispose();
    },
  };
  return play;
}

/** A ring around the dish on the table, for words that point at the dome. */
export const domeRing = (): Point[] =>
  Array.from({ length: 24 }, (_, k): Point => {
    const a = (k / 24) * Math.PI * 2;
    // Behind it is the dome itself, which stands higher.
    const back = Math.sin(a) < 0;
    return [Math.cos(a) * (RIM + 0.4), back ? 5.4 : 0, Math.sin(a) * (back ? 3 : RIM + 0.9)];
  });
