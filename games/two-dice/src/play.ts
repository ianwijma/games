/**
 * Shows an evening on one page: the dice in your hand and in the air, the chips on the cloth, the camera, and all the
 * sounds. It knows the numbers as soon as the dice are out of a hand, and says nothing about them before they lie still:
 * not in `hud`, not in a light and not in a sound.
 */
import { type Noise, soundOf, TUNES, type Tune } from "@games/cards";
import { copyOf } from "@games/react";
import { createDesk, type Made, type Point, type Tones } from "@games/stage";
import {
  type Against,
  createDiceShow,
  DICE_VOICES,
  type Engine,
  HAND,
  heardOf,
  type Swipe,
  TABLE,
  type Thrown,
} from "@games/tumble";
import { betChips, type Chip, createChips, onChips } from "./chips";
import { BETS, CHIP, puckAt } from "./cloth";
import { createDrawer, createEye } from "./draw";
import type { Roll, View } from "./game";
import { closeTo, colourOf, PRINT, WHOLE } from "./look";
import { smallest } from "./odds";
import type { Cloth } from "./print";

/** Where something is on the screen, in CSS pixels. */
export interface Cell {
  left: number;
  top: number;
  width: number;
  height: number;
}
/** What the screen around the table may know by now. */
export interface Hud {
  /** While dice fly it is the one from before the throw, also when the host is further. */
  view: View;
  /** Dice are in the air: nobody can say anything about them. */
  flies: boolean;
  /** The two dice that lie there, once they do. */
  eyes: readonly [number, number] | null;
  /** The fields of the cloth. */
  cells: readonly Cell[];
  /** The dice that wait for you, for words that point at them. */
  dice: { x: number; y: number };
}
export interface Play {
  readonly hud: Hud;
  watch(listener: () => void): () => void;
  see(view: View): void;
  resize(width: number, height: number, bars: { top: number; bottom: number }): void;
  /** An element with a child for every chip that says something: `data-x` and `data-z` say where on the cloth. */
  marks(el: HTMLElement | null): void;
  /** Where these places are in the picture that was drawn last, in CSS pixels. For who points at them. */
  where(places: readonly Point[]): (readonly [x: number, y: number])[];
  /** The middle of each die. */
  readonly dice: readonly Point[];
  /** The camera is about where it wants to be. */
  readonly rests: boolean;
  /** Your hand, in CSS pixels. False: the dice are not yours now. */
  take(x: number, y: number): boolean;
  move(x: number, y: number, time: number): void;
  /** Lets go. Gives what the others need to see it, or null when there is nothing in your hand. */
  letGo(time: number): Sent | null;
  /** The same without a finger: they shake for a moment, and go. */
  throwNow(): Promise<Sent | null>;
  /** The table did not take this throw. */
  refused(): void;
  sound: { on: boolean; tap(): void; knock(): void };
  /** For somebody who tells us what is wrong. */
  picture(): HTMLCanvasElement | null;
  dispose(): void;
}
export interface Sent {
  n: number;
  thrown: Thrown;
  /** Milliseconds until the dice lie still. */
  takes: number;
}

type Voice = Against | Noise | "rail";
/** All that a flat chip does. */
const NOISES: Noise[] = ["chip", "felt", "slide"];
/** Knuckles on the wood of the edge: that is how a craps table shouts. */
const RAIL: Tones = {
  tones: [
    [172, 0.8, 0.03],
    [318, 0.5, 0.017],
    [905, 0.16, 0.006],
  ],
  tick: [0.22, 0.004, 0.7],
};
const voices: Record<Voice, Tones | Made> = {
  ...DICE_VOICES,
  ...(Object.fromEntries(
    NOISES.map((what): [Noise, Made] => [what, (rate, seed) => soundOf(what, rate, seed)]),
  ) as Record<Noise, Made>),
  rail: RAIL,
};
const LEVEL: Partial<Record<Noise, number>> = { chip: 0.5, felt: 0.5, slide: 0.35 };
const SHARP = 2;
/** So high is the big number with its words, in CSS pixels. */
const NUMBER = 122;
/** So many seconds after it began to move the camera is nearly there. */
const SETTLES = 0.65;
/** A finger that hardly moves, or that goes to you, throws like this. */
const SOFTLY = 190;

const smooth = (t: number) => {
  const u = Math.min(1, Math.max(0, t));
  return u * u * (3 - 2 * u);
};
const mix = (a: number, b: number, part: number) => a + (b - a) * part;

export function createPlay(
  canvas: HTMLCanvasElement,
  engine: Engine,
  options: { own: number; calm: boolean },
): Play {
  const { own, calm } = options;
  let cloth: Cloth | null = null;
  const drawer = createDrawer(
    canvas,
    () =>
      cloth ?? {
        ...{ mode: "number", point: null, chip: 10, sum: null },
        ...{ lit: [], kept: [], turns: 0 },
      },
  );
  const desk = createDesk<Voice>({ voices, wide: 26 });
  const show = createDiceShow(engine);
  const chips = createChips(own);
  const eye = createEye();
  const listeners = new Set<() => void>();

  let latest: View | null = null;
  /** What is shown while dice fly: how it was before them. */
  let held: View | null = null;
  /** The last throw that went on this page, and whether we know its numbers. */
  let gone = 0;
  let eyes: readonly [number, number] | null = null;
  let landed = true;
  /** The dice wait at the front, and not where they came to rest. */
  let front = true;
  /** When a computer player has the dice in the hand, or 0. */
  let shakes = 0;
  /** What stands on the chips. */
  let marks: HTMLElement | null = null;
  let hud: Hud | null = null;
  let cells: Cell[] = [];
  let clock = 1;
  let glow = 0;
  /** How close the camera is to the dice that lie there. */
  let near = 0;
  /** How much it looks at the print, and how far that lies up then: so the dice that wait are free of your buttons. */
  let flat = 0;
  let lift = 0;
  /** What the camera goes to, and since when. It only begins when the table has a size. */
  let wanted = WHOLE;
  let turned = Number.POSITIVE_INFINITY;
  let puck: { at: Point; from: Point } | null = null;
  let puckTime = 0;
  let close = closeTo([[0, 0, 0]]);
  let screen = { width: 1, height: 1 };
  let bars = { top: 0, bottom: 0 };
  const barsNow = { top: -1, bottom: 0 };
  /** Your finger, and where it was in the last moments. */
  let finger: { x: number; y: number } | null = null;
  let trail: { t: number; x: number; z: number }[] = [];
  let alone: { until: number; done: () => void } | null = null;
  let over = false;

  // Fonts may come in after the cloth was painted.
  document.fonts?.ready.then(() => !over && drawer.fonts()).catch(() => {});

  const tune = (notes: Tune) =>
    desk.notes(notes.map(([hz, after]) => ({ hz, after, seconds: 0.24, loud: 0.13 })));
  /** Between your last throw and the dice that lie still, that is what counts. */
  const shown = (): View | null => (landed ? latest : held);
  const isMine = (view: View | null) =>
    view !== null && view.phase === "throw" && view.thrower === own && landed;

  function tell() {
    const view = shown();
    if (!view) return;
    const flies = !landed;
    const lies = landed && eyes && view.phase !== "throw" ? eyes : null;
    const [a, b] = show.dice;
    const at = drawer.onScreen([
      ((a?.at[0] ?? 0) + (b?.at[0] ?? 0)) / 2,
      1,
      ((a?.at[2] ?? 0) + (b?.at[2] ?? 0)) / 2,
    ]);
    const dice = { x: Math.round(at.x), y: Math.round(at.y) };
    if (
      hud &&
      hud.view === view &&
      hud.flies === flies &&
      hud.eyes === lies &&
      hud.cells === cells &&
      Math.abs(hud.dice.x - dice.x) + Math.abs(hud.dice.y - dice.y) < 3
    ) {
      return;
    }
    hud = { view, flies, eyes: lies, cells, dice };
    for (const listener of listeners) listener();
  }

  /** What lies on the cloth now. */
  function chipsOf({ config, bets, on, pots }: View): Chip[] {
    if (config.mode === "number") return betChips(bets, own);
    return config.mode === "jump" ? onChips(on, pots, own) : [];
  }
  /** The table as it is now, when no dice fly. */
  function lay(view: View, before: View | null) {
    const sum = view.phase === "throw" || !view.roll ? null : view.roll.eyes[0] + view.roll.eyes[1];
    const next: Cloth = {
      ...{ mode: view.config.mode, point: view.point, chip: smallest(view.config.each), sum },
      ...{ lit: view.lit, kept: view.kept, turns: view.turns },
    };
    if (JSON.stringify(next) !== JSON.stringify(cloth)) {
      cloth = next;
      drawer.repaint();
    }
    const list = chipsOf(view);
    // What is gone after a 7 is lost, but for who was on the 7: that comes home.
    const lost = (id: string) => {
      const [seat = 0] = id.split(".").map(Number);
      return (view.losses[seat] ?? 0) > 0 && (view.gains[seat] ?? 0) === 0;
    };
    if (!before || calm) chips.rest(list, clock);
    else chips.next(list, lost, clock);
    const stands = view.point === null ? null : puckAt(view.point);
    if (!stands) puck = null;
    else if (!puck || puck.at[0] !== stands.x) {
      const at: Point = [stands.x, 0, stands.z];
      puck = { at, from: before && !calm ? [stands.x + 6, 5, stands.z + 9] : at };
      puckTime = clock;
    }
  }
  function sounds(view: View, before: View) {
    const shouts = view.shouts.filter((s, k) => s !== null && before.shouts[k] === null).length;
    for (let k = 0; k < Math.min(3, shouts); k++) setTimeout(knock, k * 90);
    if (view.phase !== "told" || before.phase === "told") return;
    const [won, lost] = [view.gains[own] ?? 0, view.losses[own] ?? 0];
    const full = view.config.mode === "board" && view.kept.length === 6;
    if (full) tune(TUNES.natural);
    else if (won > lost) tune(won >= view.config.each ? TUNES.natural : TUNES.won);
  }
  const knock = () =>
    desk.hits((room) =>
      room > 1
        ? [
            { what: "rail", loud: 0.5, x: Math.random() * 20 - 10 },
            { what: "rail", loud: 0.36, x: Math.random() * 20 - 10, pitch: 1.06 },
          ]
        : [],
    );

  function flies(thrown: Thrown, numbers: Roll["eyes"] | null) {
    held = latest;
    landed = false;
    front = false;
    eyes = numbers;
    show.go(thrown, numbers);
    const { flight } = show;
    if (flight) close = closeTo([0, 1].map((die) => flight.at(die, Number.POSITIVE_INFINITY).at));
  }

  function see(view: View) {
    const before = latest;
    latest = view;
    const { roll, phase } = view;
    if (roll && roll.n > gone) {
      gone = roll.n;
      const now = phase === "roll" || phase === "told";
      if (before && now && !calm) {
        flies(roll.thrown, roll.eyes);
        held = before;
      } else {
        // Later than the throw, or for who wants no movement: they lie there.
        eyes = roll.eyes;
        landed = phase !== "roll";
        if (landed) lies(roll);
        else held = before ?? { ...view, roll: null };
      }
    } else if (roll && roll.n === gone && !landed) {
      // Our own throw comes back with its numbers.
      if (!eyes) {
        eyes = roll.eyes;
        show.tell(roll.eyes);
      } else if (calm && phase !== "roll") {
        landed = true;
        lies(roll);
      }
    }
    if (landed) settles(view, before);
    tell();
  }
  /** The dice of this throw lie there, without a way to it. */
  function lies(roll: Roll) {
    show.lay(roll.eyes);
    close = closeTo(show.dice.map((die) => die.at));
    front = false;
  }
  /** What the throw did, and what is asked now. */
  function settles(view: View, before: View | null) {
    lay(view, before);
    if (before) sounds(view, before);
    const { phase } = view;
    const asks = phase === "throw" || phase === "bet" || phase === "choose";
    // To the front for who throws next, and off the chips.
    if (asks && !front && show.state === "lies") {
      show.fetch();
      front = true;
    }
    const guest = view.chairs[view.thrower]?.guest !== null;
    if (phase !== "throw") shakes = 0;
    // A computer player takes them, and shakes.
    else if (guest && !calm && before?.phase !== "throw") shakes = clock + 0.36;
  }

  /** Where the camera wants to be. */
  function goal(): { shot: typeof WHOLE; fast: number } {
    const view = shown();
    if (!view || calm) return { shot: view?.phase === "bet" ? PRINT : WHOLE, fast: 6 };
    if (!landed) {
      const { flight, time } = show;
      const part = flight ? time / flight.seconds : 0;
      // It leaves for the dice when they are on their way, and is there when they lie still.
      return part > 0.3 ? { shot: close, fast: 2 + 5 * smooth(part) } : { shot: WHOLE, fast: 7 };
    }
    // Also as long as the host has not said what they did.
    if (view.phase === "told" || view.phase === "roll") return { shot: close, fast: 7 };
    if (view.phase === "bet" || view.phase === "choose") return { shot: PRINT, fast: 4.5 };
    return { shot: WHOLE, fast: 5 };
  }

  function step(dt: number) {
    if (shakes > 0 && clock >= shakes && latest?.phase === "throw") {
      show.take(null);
      shakes = 0;
    }
    if (finger) show.take(drawer.under(finger.x, finger.y, HAND) as Point);
    if (alone && clock >= alone.until) {
      const { done } = alone;
      alone = null;
      done();
    }
    const hits = show.step(dt);
    if (hits.length > 0) desk.hits((room) => heardOf(hits).slice(0, room));
    if (!landed && !calm && show.state === "lies") {
      landed = true;
      navigator.vibrate?.(12);
      const before = held;
      held = null;
      if (latest) settles(latest, before);
    }
    const decides = shown()?.phase === "told" && landed;
    glow = mix(glow, decides ? 0.7 : 0, 1 - Math.exp(-dt * 8));
  }
  function paint(dt: number) {
    const { shot, fast } = goal();
    if (shot !== wanted) [wanted, turned] = [shot, clock];
    if (calm) eye.jump(shot);
    else eye.go(shot, fast, dt);
    if (barsNow.top < 0 || calm) Object.assign(barsNow, bars);
    const by = 1 - Math.exp(-dt * 8);
    barsNow.top = mix(barsNow.top, bars.top, by);
    barsNow.bottom = mix(barsNow.bottom, bars.bottom, by);
    // The number stands over the lower part, so close by the dice lie above that.
    const goes = calm ? 1 : 1 - Math.exp(-dt * fast);
    near = mix(near, shot === close ? 1 : 0, goes);
    flat = mix(flat, shot === PRINT ? 1 : 0, goes);
    const room = { top: barsNow.top, bottom: barsNow.bottom + near * NUMBER + flat * lift };
    const falls = puck ? smooth((clock - puckTime) / 0.3) : 1;
    drawer.draw({
      ...{ dice: show.dice, glow, shot: eye.shot, bars: room },
      chips: chips.at(clock).map(({ seat, pose }) => ({
        at: [pose.x, pose.y, pose.z] as Point,
        ...{ angle: pose.turn, lean: pose.lean, leans: pose.leans, size: pose.size },
        dye: colourOf(seat),
      })),
      puck: puck && [
        mix(puck.from[0], puck.at[0], falls),
        mix(puck.from[1], puck.at[1], falls * falls),
        mix(puck.from[2], puck.at[2], falls),
      ],
    });
  }

  /** What stands on the chips goes along with the camera. A die that rolls over it is above it, so then it is gone. */
  function place() {
    for (const mark of marks?.children ?? []) {
      if (!(mark instanceof HTMLElement)) continue;
      const [x, z] = [Number(mark.dataset.x), Number(mark.dataset.z)];
      const p = drawer.onScreen([x, CHIP.thick, z]);
      mark.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`;
      const under = show.dice.some(({ at }) => Math.hypot(at[0] - x, at[2] - z) < 2.4);
      mark.style.opacity = under ? "0" : "1";
    }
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
        .map((hit) => ({ ...hit, loud: hit.loud * (LEVEL[hit.what] ?? 0.4) })),
    );
    heard = clock;
    paint(dt);
    place();
    tell();
  };
  frame = requestAnimationFrame(draw);

  /** This hand opens. The dice fly at once: their numbers come later. */
  function release(swipe: Swipe): Sent | null {
    if (!latest || !isMine(latest)) return null;
    const thrown = show.offer(swipe);
    const n = latest.thrown + 1;
    const takes = Math.round(show.lasts(thrown) * 1000) + 60;
    gone = n;
    if (calm) landed = false;
    else flies(thrown, null);
    held = latest;
    return { n, thrown, takes };
  }
  /** How fast the finger goes, as centimetres a second on the table. */
  function swipeOf(time: number): Swipe {
    const [from, to] = [trail[0], trail.at(-1)];
    const softly = { aside: Math.random() * 0.24 - 0.12, speed: SOFTLY };
    if (!from || !to || to.t <= from.t || time - to.t > 80) return softly;
    const [vx, vz] = [to.x - from.x, to.z - from.z].map((d) => (d / (to.t - from.t)) * 1000) as [
      number,
      number,
    ];
    const fast = Math.hypot(vx, vz);
    // A tap, a soft one, or one to the wrong side is a throw too.
    if (fast < 25 || vz > 0) return softly;
    return { aside: vx / fast, speed: 90 + fast * 1.7 };
  }

  return {
    get hud() {
      return hud as Hud;
    },
    watch(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    see,
    resize(width, height, next) {
      screen = { width, height };
      bars = next;
      turned = clock;
      drawer.resize(screen, Math.min(SHARP, devicePixelRatio || 1));
      const free = drawer.look(PRINT, bars);
      const back = free.onScreen([0, 0, BETS[3]?.z0 ?? 0]).y - bars.top - 6;
      const under = free.onScreen([0, 0, TABLE.deep - 2.8]).y - (height - bars.bottom) + 8;
      // Only when they fit whole. It lies in the middle, so it takes twice as much.
      lift = under > 0 && under <= back ? under * 2 : 0;
      const camera = drawer.look(PRINT, { ...bars, bottom: bars.bottom + lift });
      cells = BETS.map(({ x0, x1, z0, z1 }) => {
        const all = [x0, x1].flatMap((x) => [z0, z1].map((z) => camera.onScreen([x, 0, z])));
        const [xs, ys] = [all.map((c) => c.x), all.map((c) => c.y)];
        const [left, top] = [Math.min(...xs), Math.min(...ys)];
        return { left, top, width: Math.max(...xs) - left, height: Math.max(...ys) - top };
      });
      tell();
    },
    marks(el) {
      marks = el;
    },
    where: (places) =>
      places.map((place) => {
        const { x, y } = drawer.onScreen(place);
        return [x, y] as const;
      }),
    get dice() {
      return show.dice.map((die) => die.at);
    },
    get rests() {
      // It can have a new goal already that no picture was drawn of.
      return calm || (goal().shot === wanted && clock - turned > SETTLES);
    },
    take(x, y) {
      if (!isMine(latest) || alone) return false;
      finger = { x, y };
      trail = [];
      return true;
    },
    move(x, y, time) {
      if (!finger) return;
      finger = { x, y };
      const [px, , pz] = drawer.under(x, y, HAND);
      trail.push({ t: time, x: px, z: pz });
      while (trail.length > 2 && time - (trail[0]?.t ?? 0) > 90) trail.shift();
    },
    letGo(time) {
      if (!finger) return null;
      finger = null;
      return release(swipeOf(time));
    },
    throwNow() {
      if (!isMine(latest) || finger || alone) return Promise.resolve(null);
      show.take(null);
      const speed = 200 + Math.random() * 150;
      const aside = Math.random() * 0.5 - 0.25;
      return new Promise((resolve) => {
        alone = { until: clock + (calm ? 0 : 0.5), done: () => resolve(release({ aside, speed })) };
      });
    },
    refused() {
      // Only when it is still ours: the throw of somebody else may be here already.
      if (landed || eyes) return;
      landed = true;
      gone = latest?.roll?.n ?? 0;
      show.stop();
      if (latest) see(latest);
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
      if (!latest) return null;
      // What a graphics card drew is gone after the picture: so draw it again, and copy it at once.
      paint(0);
      return copyOf(canvas);
    },
    dispose() {
      over = true;
      cancelAnimationFrame(frame);
      listeners.clear();
      desk.dispose();
      drawer.dispose();
    },
  };
}
