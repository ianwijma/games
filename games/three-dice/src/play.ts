/**
 * Shows an evening on one page: the dome under your thumb and that of the others, the camera, and all the sounds. What the
 * host says is shown one thing after the other. So the screen around the table (`hud`) never knows more than what you can
 * see: a result is not there before the dome is up.
 */
import { TUNES, type Tune } from "@games/cards";
import { copyOf } from "@games/react";
import {
  type Camera,
  createDesk,
  createStage,
  type Moment,
  type Point,
  type Tones,
} from "@games/stage";
import type { Engine } from "@games/tumble";
import {
  bumpOf,
  createDome,
  createDomeShow,
  DOME_VOICES,
  type DomeScene,
  type DomeVoice,
  RIM,
  rattleOf,
} from "@games/tumble/dome";
import { between, cameraOf, type Shot } from "@games/wheels";
import { openerOf, type View } from "./game";
import { CLOSE, DOME_LOOK, FRONT, LOOK, SCENERY, WHOLE } from "./look";

/** What the screen around the table may know by now. */
export interface Hud {
  /** While something moves it is the one from before that, also when the host is further. */
  view: View;
  /** The dome moves, or there is more to show: nobody can choose anything now. */
  busy: boolean;
  /** You can shake it, or open it. */
  shakes: boolean;
  lifts: boolean;
  /** Your thumb is on it now. Whatever hears that thumb has to stay until it lets go. */
  holds: boolean;
  /** liar: you have it open, and see all three. */
  looked: boolean;
}
/** What you do with your thumb. */
export interface Hands {
  shake(leave: boolean): void;
  hold(): void;
  lift(): void;
}
export interface Play {
  readonly hud: Hud;
  watch(listener: () => void): () => void;
  see(view: View): void;
  resize(width: number, height: number, bars: { top: number; bottom: number }): void;
  /** Who hears what your thumb does. */
  hands(hands: Hands): void;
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
  picture(): HTMLCanvasElement | null;
  dispose(): void;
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
const LOST: Tune = [
  [311, 0],
  [233, 0.16],
];
/** The first, second and third die that comes to light. Always the same tones, whatever it shows. */
const SEEN = [523, 659, 784] as const;
const SHARP = 2;
/** So high are the big number and its words, in CSS pixels. */
const NUMBER = 66;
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

export function createPlay(
  canvas: HTMLCanvasElement,
  engine: Engine,
  options: { own: number; calm: boolean },
): Play {
  const { own, calm } = options;
  const stage = createStage<Moment & DomeScene>(canvas, LOOK, SCENERY, (gl) => {
    const dome = createDome(gl, DOME_LOOK);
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
  const look = (shot: Shot, room: typeof bars) =>
    cameraOf(shot, LOOK.view.wide as number, { ...screen, ...room });
  const show = createDomeShow(engine, {
    eye: () => look(show?.outside ? FRONT : WHOLE, bars).eye,
  });
  const desk = createDesk<Voice>({
    voices: { ...DOME_VOICES, rail: RAIL },
    volume: 0.85,
    wide: 16,
  });
  const listeners = new Set<() => void>();

  /** What is shown, and what comes after it. */
  let now: View | null = null;
  const queue: View[] = [];
  /** The last shake that was begun on this page. */
  let shaken = 0;
  /** What was told to the host already: which die of which shake. */
  let told = "";
  let held = "";
  let looked = false;
  let does: Hands = { shake() {}, hold() {}, lift() {} };
  let hud: Hud | null = null;
  let [near, front, glow] = [0, 0, 0];
  let [clock, moved] = [1, 0];
  let finger: { x: number; y: number; far: number; at: number } | null = null;

  const tune = (notes: Tune, loud = 0.13) =>
    desk.notes(notes.map(([hz, after]) => ({ hz, after, seconds: 0.24, loud })));
  const isOpener = (view: View) => view.phase === "open" && openerOf(view) === own;
  const looks = (view: View) => view.phase === "look" && view.turn === own;
  /** The host is further than this already. */
  const isLate = (view: View) =>
    queue.some((v) => v.n > view.n || v.opened.length > view.opened.length);
  const calmly = () => calm || document.hidden;
  const canShake = () =>
    now?.phase === "shake" && now.turn === own && queue.length === 0 && !show.busy;

  function tell() {
    if (!now) return;
    const next: Hud = {
      view: now,
      busy: queue.length > 0 || show.busy || show.held,
      shakes: canShake(),
      lifts: show.lifts && (isOpener(now) || (looks(now) && !looked)),
      holds: finger !== null,
      looked: looked && looks(now),
    };
    const same = hud && (Object.keys(next) as (keyof Hud)[]).every((k) => hud?.[k] === next[k]);
    if (same) return;
    hud = next;
    for (const listener of listeners) listener();
  }

  // ---------------------------------------------------------------- what the host said, one after the other

  /** At once, without a way to it: who comes in later, was away, or wants no movement. */
  function place(view: View) {
    show.lay(view.opened, view.out);
    shaken = view.n;
  }
  /** Is this what lies there now? If not, it begins to move there. */
  function arrives(view: View): boolean {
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
        show.shake(false, view.left);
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
  function adopts(view: View) {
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
  function sounds(view: View, was: View) {
    const shouts = view.shouts.filter((on, s) => on && !was.shouts[s] && s !== own).length;
    for (let k = 0; k < Math.min(3, shouts); k++) setTimeout(knock, k * 90);
    if (view.phase !== "told" || was.phase === "told" || own < 0) return;
    const { config, gains, verdict, still, opened, out, row, judge, said } = view;
    if (opened.length + (out === null ? 0 : 1) < 3) return;
    const got = gains[own] ?? 0;
    if (config.mode === "open") {
      if (got >= config.each * 3) tune(TUNES.natural);
      else if (got > config.each) tune(TUNES.won);
      else if (got === 0) tune(LOST);
    } else if (config.mode === "liar") {
      if (verdict?.loser === own) tune(LOST);
      else if (judge === own || said?.seat === own) tune(TUNES.natural);
    } else if (row.length > 1) {
      if (got > 0) tune(TUNES.won);
      else if (was.still[own] && !still[own]) tune(LOST);
    }
  }
  function goes() {
    if (queue.length > BEHIND) {
      const last = queue.at(-1) as View;
      queue.length = 0;
      place(last);
      now = null;
      queue.push(last);
    }
    while (queue.length > 0 && !show.busy && !show.held) {
      const view = queue[0] as View;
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
    const kind = now?.config.dome ?? "glass";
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
    const shot = between(between(WHOLE, FRONT, front), CLOSE, near);
    camera = look(shot, { top: barsNow.top + 4, bottom: barsNow.bottom + NUMBER });
    stage.draw({
      ...{ dice: show.dice, dish: show.dish, dome: show.dome, glow, camera },
      kind: now?.config.dome ?? "glass",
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

  const play: Play = {
    get hud() {
      return hud as Hud;
    },
    leave: false,
    watch(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    see(view) {
      queue.push(view);
      // What comes now goes past the queue: your thumb waits for it, and holds up everything else.
      const same = now?.n === view.n && now.opened.length === view.opened.length;
      if (same && view.next) show.light(view.next);
      if (now === null || calmly()) goes();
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
    picture() {
      if (!now) return null;
      // What a graphics card drew is gone after the picture: so draw it again, and copy it at once.
      paint(0);
      return copyOf(canvas);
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
