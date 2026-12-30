/**
 * A machine on the screen that runs: the steps, the pictures and the sound of it. For a page of its own, and for a machine in
 * another game. It knows no goals, no records and no money: it says what happens, and whoever asked for it does something with that.
 */
import type { Point, Screen } from "@games/stage";
import { newHand, plays, SKILLS } from "./bot";
import { createDrawer, type Drawer } from "./draw/drawer";
import { type BonkLook, spotOf } from "./draw/machine";
import type { Dress } from "./draw/toys";
import { aimedAt, createMotion, faceOf } from "./motion";
import { FULL, hit, newRound, type Round, STEP, slam, step, type Told } from "./round";
import { createSound, type Sound } from "./sound";
import { feltOf, type Says, saysOf } from "./words";

/** At most this many device pixels for one of the page. */
const SHARP = 2;
/** A picture that took longer than this (s) does not jump: the game waits. */
const MOST = 0.1;
/** After a rest it does not go at full speed at once, but in so many seconds. */
const PULLS_UP = 0.9;
/** So long (s) the computer plays before it begins again. */
const SHOWS = 70;
/** From this height on he is worth all of it: then an arrow says "Now!". */
const RIPE = 0.87;

/** `show`: the computer plays, to have something to look at. `rest`: somebody was away for a moment. */
export type Mode = "show" | "play" | "rest" | "over";
/** A place on the picture, in CSS pixels. */
export interface Spot {
  x: number;
  y: number;
}
/** Something that happened, to show for a moment. Without a place it belongs to all of it. */
export interface Word {
  text: string;
  at: Spot | null;
  how: Says["how"];
}
/** An arrow, and what to say about the thing that it points at. */
export interface Hint extends Spot {
  text: string;
  /** This very moment. */
  now: boolean;
  below: boolean;
}
/** What changes in every picture. */
export interface Moment {
  points: number;
  hearts: number;
  /** How far the big one is loaded, from 0 to 1. */
  power: number;
  hint: Hint | null;
}

export interface BonkOptions {
  look: BonkLook;
  dress: Dress;
  /** No shaking, and nothing that bounces around. */
  calm?: boolean;
  volume?: number;
  /** An arrow points at the big button when it is loaded, as long as nobody pushed it in this round. */
  helps?: () => boolean;
  /** How many bulbs are on, from 0 to 1. Above 1 they run around. */
  bulbs?: (round: Round) => number;
  /** After every step and every tap of somebody who plays. `told`: all that happened, and that can be nothing. */
  happened?: (round: Round, told: readonly Told[]) => void;
  /** They lost their last heart. It comes after `happened`. */
  over?: (round: Round) => void;
  /** After every picture while somebody plays, and after the end. */
  pictured?: (moment: Moment) => void;
  said?: (word: Word) => void;
  /** Milliseconds to buzz, to rest, to buzz. An iPhone has none for a page. */
  buzz?: (how: number[]) => void;
}
export interface Bonk {
  readonly mode: Mode;
  readonly round: Round;
  /** Switch it off with `on`, and play a tune of your own. It wakes up by itself when somebody touches the page. */
  readonly sound: Sound;
  readonly canvas: HTMLCanvasElement;
  calm: boolean;
  /** Another machine, hammer or hat, at once. */
  wears(look: BonkLook, dress: Dress): void;
  /** The computer plays until somebody begins. */
  shows(): void;
  /** Somebody begins: the same seed brings the same policemen. With a `lesson` one of them waits first. */
  begins(seed: number, how?: { lesson?: boolean }): void;
  /** A finger on the picture, in CSS pixels: a head, or the big button. */
  tap(x: number, y: number): void;
  /** The hammer on that hole. */
  bonk(hole: number): void;
  slam(): void;
  rest(): void;
  goOn(): void;
  /** CSS pixels, with what lies over it. */
  resize(screen: Screen): void;
  /** Where something of the machine is on the picture. */
  onScreen(point: Point): Spot;
  /** Draws it once more, for who wants to copy the canvas: it is empty after its frame. */
  paint(): void;
  dispose(): void;
}

/** As the holes lie: three rows of letters on the left, or a block of numbers. By where a key is, not by what is on it. */
export const KEYS: Readonly<Record<string, number>> = {
  ...{ KeyZ: 0, KeyX: 1, KeyC: 2, KeyA: 3, KeyS: 4, KeyD: 5, KeyQ: 6, KeyW: 7, KeyE: 8 },
  ...{ Numpad1: 0, Numpad2: 1, Numpad3: 2, Numpad4: 3, Numpad5: 4, Numpad6: 5 },
  ...{ Numpad7: 6, Numpad8: 7, Numpad9: 8 },
  ...{ Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3, Digit5: 4, Digit6: 5 },
  ...{ Digit7: 6, Digit8: 7, Digit9: 8 },
};

const TOUCHES = ["pointerdown", "pointerup", "keydown"] as const;
const luck = () => Math.floor(Math.random() * 2 ** 32);

/** Puts a canvas in `box`. It fails when there is no WebGL 2. */
export function createBonk(box: HTMLElement, options: BonkOptions): Bonk {
  const { helps = () => false, happened = () => {}, over = () => {}, buzz = () => {} } = options;
  const { bulbs = () => 0, pictured = () => {}, said = () => {} } = options;
  let { look, dress, calm = false } = options;
  let mode: Mode = "show";
  let screen: Screen = { width: 1, height: 1 };
  let canvas: HTMLCanvasElement;
  let drawer: Drawer | null = null;
  let round: Round = newRound(luck());
  let hand = newHand(SKILLS.used, luck());
  let [last, owed, pull, frame] = [0, 0, 1, 0];
  /** Of the movement that the rules went on already, because of a tap. */
  let ahead = 0;
  const timers = new Set<ReturnType<typeof setTimeout>>();
  const motion = createMotion({ dress, calm });
  const sound = createSound({ volume: options.volume });

  const redo = () => drawer?.resize(screen, Math.min(globalThis.devicePixelRatio || 1, SHARP));
  /** Something else to look at is another canvas: one whose graphics card was given back stays empty. */
  const put = () => {
    const fresh = document.createElement("canvas");
    const next = createDrawer(fresh, look, dress);
    if (drawer) {
      drawer.dispose();
      canvas.remove();
    }
    [canvas, drawer] = [fresh, next];
    motion.dress = dress;
    box.append(fresh);
    redo();
  };
  const onScreen = (point: Point): Spot => drawer?.onScreen(point) ?? { x: 0, y: 0 };
  const above = (hole: number, high: number): Spot => {
    const [x, y, z] = spotOf(hole);
    return onScreen([x, y + high, z]);
  };
  const start = (seed: number, lesson = false) => {
    motion.clear();
    round = newRound(seed, { lesson });
    [owed, pull, ahead] = [0, 1, 0];
    last = performance.now();
  };

  const say = (t: Told) => {
    const felt = feltOf(t);
    if (felt) buzz(felt);
    const says = saysOf(t);
    if (!says) return;
    const { text, how, at, after = 0 } = says;
    const now = () => said({ text, how, at: at && above(...at) });
    if (after === 0) return now();
    const timer = setTimeout(() => {
      timers.delete(timer);
      now();
    }, after * 1000);
    timers.add(timer);
  };
  /** Everything that happened goes to the picture, the ear and the page. */
  const tells = () => {
    const all = round.told;
    round.told = [];
    if (all.length > 0) motion.hear(all);
    if (mode !== "play") return;
    sound.play(all, dress.hammer.feel, round.row);
    for (const t of all) say(t);
    happened(round, all);
    if (!round.over) return;
    mode = "over";
    over(round);
  };
  /** On to this very moment. A tap counts from when it came, not from the next picture. */
  const goOnTo = (now: number) => {
    const took = Math.min(MOST, Math.max(0, (now - last) / 1000));
    last = now;
    if (mode === "rest" || took === 0) return 0;
    pull = Math.min(1, pull + took / PULLS_UP);
    const dt = took * pull * (2 - pull);
    if (mode === "over") return dt;
    owed += dt;
    while (owed >= STEP) {
      owed -= STEP;
      if (mode === "show") plays(round, hand);
      step(round);
    }
    tells();
    return dt;
  };

  const hint = (): Hint | null => {
    const { lesson } = round;
    if (lesson) {
      const head = round.heads[4];
      if (!head) return null;
      const at = onScreen(faceOf(4, head.up));
      const here = { x: at.x, y: Math.max(at.y, above(4, 0).y) + 44, below: true };
      if (lesson.about === "nurse")
        return { ...here, now: false, text: "Not her! Let her out, and she gives you a heart" };
      if (head.up >= RIPE) return { ...here, now: true, text: "Now! He is worth 100" };
      const again = lesson.tries > 1;
      return {
        ...{ ...here, now: false },
        text: again
          ? "Too early. Wait until it says 100"
          : "Wait… the higher he climbs, the more he is worth",
      };
    }
    if (round.power < FULL || round.slams > 0 || !helps()) return null;
    const { x, y } = onScreen([0, -3, 36]);
    return { x, y: y - 40, now: true, below: false, text: "Push it: it hits everybody!" };
  };

  const paint = () => drawer?.draw(motion.scene(round, mode === "show" ? 2 : bulbs(round)));
  const picture = () => {
    frame = requestAnimationFrame(picture);
    const dt = goOnTo(performance.now()) + ahead;
    ahead = 0;
    if (mode === "rest") return;
    motion.next(dt);
    paint();
    if (mode === "show") {
      if (round.over || round.time > SHOWS) bonk.shows();
      return;
    }
    pictured({
      ...{ points: round.points, hearts: round.hearts, power: round.power / FULL },
      hint: mode === "play" ? hint() : null,
    });
  };
  /** Something that somebody does, in between two pictures. */
  const does = (what: () => void) => {
    if (mode !== "play") return;
    ahead += goOnTo(performance.now());
    if (mode !== "play") return;
    what();
    tells();
  };

  const bonk: Bonk = {
    get mode() {
      return mode;
    },
    get round() {
      return round;
    },
    get canvas() {
      return canvas;
    },
    get calm() {
      return calm;
    },
    set calm(next) {
      calm = next;
      motion.calm = next;
    },
    sound,
    wears(nextLook, nextDress) {
      [look, dress] = [nextLook, nextDress];
      put();
    },
    shows() {
      mode = "show";
      hand = newHand(SKILLS.used, luck());
      start(luck());
    },
    begins(seed, { lesson = false } = {}) {
      mode = "play";
      start(seed, lesson);
    },
    tap(x, y) {
      if (mode !== "play") return;
      // The panel at the front belongs to the button: you do not have to hit it exactly.
      if (y > onScreen([0, 0, 33]).y) bonk.slam();
      else bonk.bonk(aimedAt(round, x, y, onScreen));
    },
    bonk: (hole) => does(() => hit(round, hole)),
    slam: () => does(() => slam(round)),
    rest() {
      if (mode === "play") mode = "rest";
    },
    goOn() {
      if (mode !== "rest") return;
      mode = "play";
      pull = 0;
      last = performance.now();
    },
    resize(next) {
      screen = { ...next, width: Math.max(1, next.width), height: Math.max(1, next.height) };
      redo();
    },
    onScreen,
    paint,
    dispose() {
      cancelAnimationFrame(frame);
      for (const timer of timers) clearTimeout(timer);
      for (const name of TOUCHES) document.removeEventListener(name, touch);
      sound.dispose();
      drawer?.dispose();
      canvas.remove();
    },
  };
  // This is what fails without WebGL 2, so nothing has to be put back then.
  put();
  bonk.shows();
  // An iPhone lets sound begin when the finger goes up, others when it comes down.
  const touch = () => sound.tap();
  for (const name of TOUCHES) document.addEventListener(name, touch);
  frame = requestAnimationFrame(picture);
  return bonk;
}
