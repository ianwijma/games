/** One player on one road: runs the rules, the picture and the sound, and tells the page what it needs. */
import { copyOf, soundStore } from "@games/react";
import {
  CHAIN,
  createDrawer,
  createRoadSound,
  createScene,
  createShow,
  type Drawer,
  type Drive,
  drives,
  HOT,
  LOW,
  newDrive,
  type Scene,
  type Show,
  STEP,
  step,
  type Told,
  tap,
  timesOf,
} from "@games/road";
import { bestOn, dayOf, finish, type Game, type News, newGame, roadOf, type Trip } from "./game";
import { count, doneBy, GOALS, newTally, type Tally, textOf } from "./goals";
import { carOf, streetOf } from "./prizes";
import { readAll, readCalm, readSave, writeAll, writeCalm, writeSave } from "./store";

/** At most this many device pixels for one of the page. */
const SHARP = 2;
/** A picture that took longer than this (s) does not jump over the traffic: the game waits. */
const MOST = 0.1;
/** After a crash a tap is still meant for the car for so long (ms), and the panel comes after so long. */
export const TOO_SOON = 450;
export const LOOK_AT_IT = 1050;
/** After a rest it does not go at full speed at once, but in so many seconds. */
const PULLS_UP = 0.9;

/** `idle`: the computer drives, behind the panel. `rest`: you were away for a moment. */
export type Mode = "idle" | "drive" | "rest" | "over";
/** What only changes now and then. */
export interface Hud {
  mode: Mode;
  /** The panel is there: before a drive, and a moment after a crash. */
  panel: boolean;
  trip: Trip;
  game: Readonly<Game>;
  /** How the last drive went. */
  news: News | null;
  /** The day of the road of today, as the clock says now. */
  day: string;
  calm: boolean;
  /** Every car and every street can be taken. Only in a preview. */
  all: boolean;
}
/** What changes in every picture. */
export interface Moment {
  points: number;
  kmh: number;
  times: number;
  /** How much of the time for the next near miss is left, from 1 to 0. */
  fuse: number;
  /** How long the police stays, from 1 to 0. */
  hot: number;
  /** Metres to the line of your best drive, when it is close. */
  line: number | null;
}
/** Something that happened, to show for a moment. `side`: where, -1 left and 1 right. */
export interface Word {
  text: string;
  side: -1 | 0 | 1;
  big: boolean;
}

export interface Play {
  readonly hud: Hud;
  /** Calls when `hud` has changed. */
  watch(listener: () => void): () => void;
  onMoment(listener: (moment: Moment) => void): () => void;
  onWord(listener: (word: Word) => void): () => void;
  /** One lane to the left or the right. False: there is no lane there, or nobody drives. */
  tap(side: -1 | 1): boolean;
  /** A new drive. Without a trip: on the same road as the last one. */
  drive(trip?: "today" | "own"): void;
  rest(): void;
  goOn(): void;
  choose(what: "car" | "street", id: string): void;
  /** Everything at once, or only what you drove for. What you drove stays the same. */
  giveAll(all: boolean): void;
  setCalm(calm: boolean): void;
  startOver(): void;
  resize(width: number, height: number): void;
  /** For somebody who tells us what is wrong: the road as it looks now, and what the game knows. */
  picture(): HTMLCanvasElement | null;
  state(): Record<string, string | number | boolean>;
  dispose(): void;
}

const NEAR = ["Close", "Very close", "By a hair!"] as const;
const luck = () => Math.floor(Math.random() * 2 ** 32);

/** `switches`: whoever tries a preview may have everything at once. */
export function startPlay(box: HTMLElement, { switches = false } = {}): Play {
  let all = switches && readAll();
  let game: Game = readSave(undefined, all);
  let calm = readCalm();
  let mode: Mode = "idle";
  let panel = true;
  let trip: Trip = { street: game.street, day: null };
  let news: News | null = null;

  // ---- the picture
  let size: [number, number] = [1, 1];
  let shown = "";
  let canvas: HTMLCanvasElement;
  let drawer: Drawer;
  let scene: Scene;
  let show: Show;
  const redo = () => drawer.resize(...size, Math.min(globalThis.devicePixelRatio || 1, SHARP));
  /** Another street is another canvas: one whose graphics card was given back stays empty. */
  const paint = (street: string) => {
    if (shown === street) return;
    const fresh = document.createElement("canvas");
    const { look } = streetOf(street);
    const next = createDrawer(fresh, look);
    if (shown) {
      drawer.dispose();
      canvas.remove();
    }
    [canvas, drawer, shown] = [fresh, next, street];
    box.append(fresh);
    scene = createScene(look, carOf(game.car).look);
    redo();
  };

  // ---- sound
  const sound = createRoadSound();
  sound.on = soundStore.get();
  const quiet = soundStore.subscribe(() => {
    sound.on = soundStore.get();
    // The switch is a tap as well.
    sound.tap();
  });
  // An iPhone lets sound begin when the finger goes up, others when it comes down.
  const touch = () => sound.tap();
  const TOUCHES = ["pointerdown", "pointerup", "keydown"] as const;
  for (const name of TOUCHES) document.addEventListener(name, touch);

  // ---- what the page knows
  const watchers = new Set<() => void>();
  const moments = new Set<(moment: Moment) => void>();
  const words = new Set<(word: Word) => void>();
  const read = (): Hud => ({
    ...{ mode, panel, trip, news, calm, all, day: dayOf(new Date()) },
    game: { ...game, best: { ...game.best }, done: [...game.done] },
  });
  let hud = read();
  const changed = () => {
    hud = read();
    for (const listener of watchers) listener();
  };
  const say = (text: string, side: Word["side"] = 0, big = false) => {
    for (const listener of words) listener({ text, side, big });
  };

  // ---- one drive
  let drive: Drive;
  let tally: Tally = newTally();
  let scraped = 0;
  let best: number | null = null;
  let told: Told[] = [];
  /** Goals that were told already in this drive. */
  let goals: number[] = [];
  let [last, owed, pull, ended, panelAt] = [0, 0, 1, 0, 0];
  let road = 0;
  const start = (seed: number) => {
    paint(trip.street);
    road = seed;
    drive = newDrive(seed);
    show = createShow(LOW, { calm });
    [tally, scraped, goals, owed, pull] = [newTally(), 0, [], 0, 1];
    best = null;
  };
  const idle = () => {
    mode = "idle";
    trip = { street: game.street, day: null };
    start(luck());
    scene.best = null;
  };
  /** Another car or street: the road behind the panel shows it at once. */
  const again = () => {
    idle();
    scene.own = carOf(game.car).look;
    changed();
  };
  const over = (why: News["why"]) => {
    mode = "over";
    ended = performance.now();
    news = finish(game, trip, tally, why);
    writeSave(game);
    panelAt = ended + LOOK_AT_IT;
    changed();
  };
  const tell = (t: Told) => {
    if (t.what === "near") say(NEAR[t.grade - 1] as string, t.side, t.grade === 3);
    else if (t.what === "free") say("You got away!");
  };
  const steps = () => {
    while (owed >= STEP) {
      owed -= STEP;
      if (mode === "idle") {
        if (Math.round(drive.time / STEP) % 3 === 0) drives(drive);
        step(drive);
        told.push(...drive.told);
        continue;
      }
      step(drive);
      told.push(...drive.told);
      if (mode !== "drive") continue;
      scraped = count(tally, drive, drive.told, trip.day !== null, scraped);
      for (const t of drive.told) tell(t);
      if (best !== null && drive.far > best) {
        best = null;
        say("Further than ever!", 0, true);
        sound.tune("best");
      }
      if (drive.over) over(drive.over);
    }
  };
  const newGoals = () => {
    for (const i of doneBy(tally, game.done)) {
      if (goals.includes(i)) continue;
      goals.push(i);
      const goal = GOALS[i];
      if (goal) say(`✓ ${textOf(goal)}`);
      sound.tune("goal");
    }
  };

  // ---- pictures
  let frame = 0;
  const picture = (now: number) => {
    frame = requestAnimationFrame(picture);
    const took = Math.min(MOST, Math.max(0, (now - last) / 1000));
    last = now;
    if (mode === "rest" || took === 0) return;
    pull = Math.min(1, pull + took / PULLS_UP);
    const dt = took * pull * (2 - pull);
    owed += dt;
    told = [];
    steps();
    if (mode === "drive") newGoals();
    show.next(drive, told, dt);
    drawer.draw(scene.fill(drive, show, drive.over ? 0 : owed));
    if (mode === "idle") {
      if (drive.over || drive.time > 60) idle();
      return;
    }
    sound.play(drive, told, true);
    const line = scene.best === null ? null : scene.best - drive.far;
    const moment: Moment = {
      ...{ points: Math.floor(drive.points), times: timesOf(drive) },
      kmh: drive.over ? 0 : Math.round(drive.speed * 3.6),
      fuse: drive.chain > 0 ? Math.max(0, drive.left / CHAIN) : 0,
      hot: drive.hot / HOT,
      line: line !== null && line > 0 && line < 500 ? Math.ceil(line / 10) * 10 : null,
    };
    for (const listener of moments) listener(moment);
    if (mode === "over" && !panel && now > panelAt) {
      panel = true;
      if (news && news.prizes.length > 0) sound.tune("new");
      else if (news?.record) sound.tune("best");
      changed();
    }
  };

  idle();
  hud = read();
  frame = requestAnimationFrame((now) => {
    last = now;
    picture(now);
  });
  const rest = () => {
    if (mode !== "drive") return;
    mode = "rest";
    sound.hush();
    changed();
  };
  const hidden = () => document.visibilityState === "hidden" && rest();
  document.addEventListener("visibilitychange", hidden);

  return {
    get hud() {
      return hud;
    },
    watch(listener) {
      watchers.add(listener);
      return () => watchers.delete(listener);
    },
    onMoment(listener) {
      moments.add(listener);
      return () => moments.delete(listener);
    },
    onWord(listener) {
      words.add(listener);
      return () => words.delete(listener);
    },
    tap: (side) => mode === "drive" && tap(drive, side),
    drive(which) {
      if (mode === "drive" || mode === "rest") return;
      if (mode === "over" && performance.now() - ended < TOO_SOON) return;
      const day = dayOf(new Date());
      const today = which === "today" || (which === undefined && trip.day !== null);
      const fixed = roadOf(day);
      trip = today ? { street: fixed.street, day } : { street: game.street, day: null };
      mode = "drive";
      panel = false;
      news = null;
      start(today ? fixed.seed : luck());
      const was = bestOn(game, trip);
      // A line right after the start is no line to go for.
      best = was && was.metres > 150 ? was.metres : null;
      scene.best = best;
      changed();
    },
    rest,
    goOn() {
      if (mode !== "rest") return;
      mode = "drive";
      pull = 0;
      last = performance.now();
      changed();
    },
    choose(what, id) {
      const it = what === "car" ? carOf(id) : streetOf(id);
      if (all || it.at <= game.metres) game[what] = it.id;
      writeSave(game);
      news = null;
      again();
    },
    giveAll(next) {
      if (!switches) return;
      all = next;
      writeAll(all);
      // Without it you are back in what you have.
      writeSave(game);
      game = readSave(undefined, all);
      again();
    },
    setCalm(next) {
      calm = next;
      writeCalm(calm);
      changed();
    },
    startOver() {
      game = newGame();
      writeSave(game);
      news = null;
      panel = true;
      again();
    },
    resize(width, height) {
      size = [Math.max(1, width), Math.max(1, height)];
      redo();
    },
    picture() {
      // Copied right away: this canvas is empty again after its frame.
      drawer.draw(scene.fill(drive, show, 0));
      return copyOf(canvas);
    },
    state: () => ({
      ...{ mode, street: trip.street, today: trip.day !== null, car: game.car, calm },
      ...{ road, metres: Math.floor(drive.far), points: Math.floor(drive.points) },
      ...{ kmh: Math.round(drive.speed * 3.6), over: drive.over ?? "no", drives: game.drives },
      ...{ driven: game.metres, goals: game.done.length, misses: drive.misses },
    }),
    dispose() {
      cancelAnimationFrame(frame);
      document.removeEventListener("visibilitychange", hidden);
      for (const name of TOUCHES) document.removeEventListener(name, touch);
      quiet();
      sound.dispose();
      drawer.dispose();
      canvas.remove();
    },
  };
}
