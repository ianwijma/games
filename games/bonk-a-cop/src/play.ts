/** One player at one machine: runs the rules, the picture and the sound, and tells the page what it needs. */
import {
  aimedAt,
  createDrawer,
  createMotion,
  createSound,
  type Drawer,
  type Dress,
  FULL,
  faceOf,
  hammerOf,
  hit,
  newHand,
  newRound,
  plays,
  type Round,
  SKILLS,
  STEP,
  slam,
  spotOf,
  step,
  type Told,
} from "@games/bonk";
import { copyOf, soundStore } from "@games/react";
import { dayOf, doneGoals, wantsCalm } from "@games/react/solo";
import { bestOf, finish, type Game, kept, type News, newGame, readGame, todaysSeed } from "./game";
import { count, GOALS, newTally, type Tally, textOf } from "./goals";
import { MACHINES, take, type What } from "./prizes";

/** At most this many device pixels for one of the page. */
const SHARP = 2;
/** A picture that took longer than this (s) does not jump: the game waits. */
const MOST = 0.1;
/** After the end a tap is still meant for a head for so long (ms), and the panel comes after so long. */
export const TOO_SOON = 500;
export const LOOK_AT_IT = 1300;
/** After a rest it does not go at full speed at once, but in so many seconds. */
const PULLS_UP = 0.9;
/** Points for all bulbs, for who has no record yet. */
const FIRST_BEST = 1000;
/** In so many rounds an arrow still points at the big button when it is loaded. */
const LEARNS = 3;
/** Room for what stands over the picture while you play (px). */
const HUD = 62;

/** `idle`: the computer plays, behind the panel. `rest`: you were away for a moment. */
export type Mode = "idle" | "play" | "rest" | "over";
/** What only changes now and then. */
export interface Hud {
  mode: Mode;
  /** The panel is there: before a round, and a moment after it. */
  panel: boolean;
  /** The day of a round of today. Null: one that is different every time. */
  day: string | null;
  /** What day it is now, for the button. */
  now: string;
  game: Readonly<Game>;
  /** How the last round went. */
  news: News | null;
  calm: boolean;
  /** Everything can be taken. Only in a preview. */
  all: boolean;
}
/** A place on the picture, in CSS pixels. */
interface Spot {
  x: number;
  y: number;
}
/** What changes in every picture. */
export interface Moment {
  points: number;
  hearts: number;
  /** How far the big one is loaded, from 0 to 1. */
  power: number;
  /** An arrow, and what to say about the thing that it points at. */
  hint: (Spot & { text: string; now: boolean; below: boolean }) | null;
}
/** Something that happened, to show for a moment. Without a place it belongs to all of it. */
export interface Word {
  text: string;
  at: Spot | null;
  how: "small" | "big" | "bad";
}

export interface Play {
  readonly hud: Hud;
  /** Calls when `hud` has changed. */
  watch(listener: () => void): () => void;
  onMoment(listener: (moment: Moment) => void): () => void;
  onWord(listener: (word: Word) => void): () => void;
  /** A finger on the picture, in CSS pixels: a head, or the big button. */
  tap(x: number, y: number): void;
  /** The hammer on that hole. */
  bonk(hole: number): void;
  slam(): void;
  /** A new round. Without a kind: the same as the last one. */
  play(which?: "today" | "own"): void;
  rest(): void;
  goOn(): void;
  choose(what: What, id: string): void;
  /** Everything at once, or only what you played for. What you played stays the same. */
  giveAll(all: boolean): void;
  setCalm(calm: boolean): void;
  startOver(): void;
  /** `covered`: so many pixels at the bottom lie under the panel. */
  resize(width: number, height: number, covered: number): void;
  /** For somebody who tells us what is wrong: the machine as it looks now, and what the game knows. */
  picture(): HTMLCanvasElement | null;
  state(): Record<string, string | number | boolean>;
  dispose(): void;
}

const luck = () => Math.floor(Math.random() * 2 ** 32);
const calmFlag = kept.flag("calm");
const allFlag = kept.flag("all");

/** `switches`: whoever tries a preview may have everything at once. */
export function startPlay(box: HTMLElement, { switches = false } = {}): Play {
  let all = switches && allFlag.read() === true;
  let game = readGame(kept, all);
  let calm = calmFlag.read() ?? wantsCalm();
  let mode: Mode = "idle";
  let panel = true;
  let day: string | null = null;
  let news: News | null = null;

  // ---- the picture
  let size: [width: number, height: number, covered: number] = [1, 1, 0];
  const dressed = (): Dress => ({ hammer: hammerOf(game.own.hammer), hat: game.own.hat });
  let dress = dressed();
  let shown = "";
  let canvas: HTMLCanvasElement;
  let drawer: Drawer;
  const redo = () => {
    const [width, height, covered] = size;
    const top = mode === "idle" || panel ? 8 : HUD;
    const screen = { width, height, top, bottom: Math.max(6, covered) };
    drawer.resize(screen, Math.min(globalThis.devicePixelRatio || 1, SHARP));
  };
  /** Another machine, hammer or hat is another canvas: one whose graphics card was given back stays empty. */
  const paint = () => {
    const { hammer, hat, machine } = game.own;
    const wanted = `${hammer} ${hat} ${machine}`;
    if (shown === wanted) return;
    const fresh = document.createElement("canvas");
    const next = createDrawer(fresh, MACHINES[machine].look, dressed());
    if (shown) {
      drawer.dispose();
      canvas.remove();
    }
    [canvas, drawer, shown, dress] = [fresh, next, wanted, dressed()];
    motion.dress = dress;
    box.append(fresh);
    redo();
  };
  const motion = createMotion({ dress, calm });

  // ---- sound
  const sound = createSound();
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
  /** An iPhone has none for a page. */
  const buzz = (how: number | number[]) => {
    if (!calm) globalThis.navigator?.vibrate?.(how);
  };

  // ---- what the page knows
  const watchers = new Set<() => void>();
  const moments = new Set<(moment: Moment) => void>();
  const words = new Set<(word: Word) => void>();
  const read = (): Hud => ({
    ...{ mode, panel, day, news, calm, all, now: dayOf(new Date()) },
    game: { ...game, done: [...game.done] },
  });
  let hud = read();
  const changed = () => {
    hud = read();
    for (const listener of watchers) listener();
  };
  const say = (text: string, at: Spot | null = null, how: Word["how"] = "small") => {
    for (const listener of words) listener({ text, at, how });
  };

  // ---- one round
  let round: Round = newRound(luck());
  let hand = newHand(SKILLS.used, luck());
  let tally: Tally = newTally();
  let streak = 0;
  let best = 0;
  let beaten = false;
  /** Goals that were told already in this round. */
  let goals: number[] = [];
  let [last, owed, pull, ended, panelAt] = [0, 0, 1, 0, 0];
  const start = (seed: number, lesson = false) => {
    paint();
    motion.clear();
    round = newRound(seed, { lesson });
    [tally, streak, goals, beaten, owed, pull] = [newTally(), 0, [], false, 0, 1];
  };
  const idle = () => {
    mode = "idle";
    day = null;
    hand = newHand(SKILLS.used, luck());
    start(luck());
  };
  const over = () => {
    mode = "over";
    ended = performance.now();
    news = finish(game, day, tally);
    kept.write(game);
    panelAt = ended + LOOK_AT_IT;
    changed();
  };

  /** Above the place of a hole. */
  const above = (hole: number, high: number): Spot => {
    const [x, y, z] = spotOf(hole);
    return drawer.onScreen([x, y + high, z]);
  };
  const tell = (t: Told) => {
    switch (t.what) {
      case "bonk":
        buzz(t.grade > 1 ? 22 : 12);
        if (t.grade === 3) say(`Just in time! +${t.points}`, above(t.hole, 14), "big");
        else say(`+${t.points}`, above(t.hole, 12), t.grade === 2 ? "big" : "small");
        break;
      case "helmet":
        buzz(18);
        say("Once more!", above(t.hole, 14));
        break;
      case "ouch":
        buzz([30, 40, 30]);
        say(t.points < 0 ? `Not her! ${t.points}` : "Not her!", above(t.hole, 14), "bad");
        break;
      case "out":
        buzz([60, 30, 60]);
        say("He got out!", above(t.hole, 24), "bad");
        break;
      case "cured":
        say(t.heart ? "Thank you! A heart" : `Thank you! +${t.points}`, above(t.hole, 24), "big");
        break;
      case "slam": {
        buzz([0, 280, 90]);
        const { hits, points } = t;
        const many = hits.length === 1 ? "One" : `${hits.length} at once`;
        setTimeout(() => say(`${many}! +${points}`, null, "big"), 300);
        break;
      }
      case "wave":
        say("Faster!");
        break;
      case "begins":
        say("Now for real!", null, "big");
        break;
    }
  };
  /** Everything that happened goes to the picture, the ear and the page. */
  const told = () => {
    const all = round.told;
    if (all.length === 0) return;
    round.told = [];
    motion.hear(all);
    if (mode === "idle") return;
    sound.play(all, dress.hammer.feel, round.row);
    streak = count(tally, round, all, day !== null, streak);
    for (const t of all) tell(t);
  };
  /** The rules go on for so many seconds. */
  const goes = (dt: number) => {
    if (mode === "over") return;
    owed += dt;
    while (owed >= STEP) {
      owed -= STEP;
      if (mode === "idle") plays(round, hand);
      step(round);
    }
    told();
    if (mode !== "play") return;
    streak = count(tally, round, [], day !== null, streak);
    if (!beaten && best > 0 && round.points > best) {
      beaten = true;
      say("Your best ever!", null, "big");
      sound.tune("best");
    }
    for (const i of doneGoals(GOALS, tally, game.done)) {
      if (goals.includes(i)) continue;
      goals.push(i);
      const goal = GOALS[i];
      if (goal) say(`✓ ${textOf(goal)}`);
      sound.tune("goal");
    }
    if (round.over) over();
  };
  /** On to this very moment. A tap counts from when it came, not from the next picture. */
  const goOnTo = (now: number) => {
    const took = Math.min(MOST, Math.max(0, (now - last) / 1000));
    last = now;
    if (mode === "rest" || took === 0) return 0;
    pull = Math.min(1, pull + took / PULLS_UP);
    const dt = took * pull * (2 - pull);
    goes(dt);
    return dt;
  };

  const hint = (): Moment["hint"] => {
    const { lesson } = round;
    if (lesson) {
      const head = round.heads[4];
      if (!head) return null;
      const at = drawer.onScreen(faceOf(4, head.up));
      const under = above(4, 0);
      const here = { x: at.x, y: Math.max(at.y, under.y) + 44, below: true };
      if (lesson.about === "nurse")
        return { ...here, now: false, text: "Not her! Let her out, and she gives you a heart" };
      if (head.up >= 0.87) return { ...here, now: true, text: "Now! He is worth 100" };
      const again = lesson.tries > 1;
      return {
        ...here,
        now: false,
        text: again
          ? "Too early. Wait until it says 100"
          : "Wait… the higher he climbs, the more he is worth",
      };
    }
    if (round.power === FULL && round.slams === 0 && game.rounds < LEARNS) {
      const at = drawer.onScreen([0, -3, 36]);
      return {
        x: at.x,
        y: at.y - 40,
        now: true,
        below: false,
        text: "Push it: it hits everybody!",
      };
    }
    return null;
  };

  // ---- pictures
  let frame = 0;
  /** Of the movement that the rules went on already, because of a tap. */
  let ahead = 0;
  const bulbs = () => {
    if (mode === "idle") return 2;
    if (beaten) return 2;
    return Math.min(1, round.points / (best || FIRST_BEST));
  };
  const picture = () => {
    frame = requestAnimationFrame(picture);
    const now = performance.now();
    const dt = goOnTo(now) + ahead;
    ahead = 0;
    if (mode === "rest") return;
    motion.next(dt);
    drawer.draw(motion.scene(round, bulbs()));
    if (mode === "idle") {
      if (round.over || round.time > 70) idle();
      return;
    }
    const moment: Moment = {
      ...{ points: round.points, hearts: round.hearts, power: round.power / FULL },
      hint: mode === "play" ? hint() : null,
    };
    for (const listener of moments) listener(moment);
    if (mode === "over" && !panel && now > panelAt) {
      panel = true;
      if (news && news.prizes.length > 0) sound.tune("new");
      changed();
    }
  };

  paint();
  idle();
  hud = read();
  last = performance.now();
  frame = requestAnimationFrame(picture);
  const rest = () => {
    if (mode !== "play") return;
    mode = "rest";
    changed();
  };
  const hidden = () => document.visibilityState === "hidden" && rest();
  document.addEventListener("visibilitychange", hidden);
  /** Something that you do, in between two pictures. */
  const does = (what: () => void) => {
    if (mode !== "play") return;
    ahead += goOnTo(performance.now());
    if (mode !== "play" || round.over) return;
    what();
    told();
  };
  /** The picture behind the panel shows a new choice at once. */
  const again = () => {
    idle();
    changed();
  };

  const api: Play = {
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
    tap(x, y) {
      if (mode !== "play") return;
      // The panel at the front belongs to the button: you do not have to hit it exactly.
      const edge = drawer.onScreen([0, 0, 33]).y;
      if (y > edge) return api.slam();
      api.bonk(aimedAt(round, x, y, drawer.onScreen));
    },
    bonk: (hole) => does(() => hit(round, hole)),
    slam: () => does(() => slam(round)),
    play(which) {
      if (mode === "play" || mode === "rest") return;
      if (mode === "over" && performance.now() - ended < TOO_SOON) return;
      const now = dayOf(new Date());
      day = which === "today" || (which === undefined && day !== null) ? now : null;
      mode = "play";
      panel = false;
      news = null;
      start(day === null ? luck() : todaysSeed(day), day === null && game.rounds === 0);
      best = bestOf(game, day);
      last = performance.now();
      redo();
      changed();
    },
    rest,
    goOn() {
      if (mode !== "rest") return;
      mode = "play";
      pull = 0;
      last = performance.now();
      changed();
    },
    choose(what, id) {
      game.own = take(game.own, what, id, game.bonks, all);
      kept.write(game);
      again();
      if (what === "hammer") {
        const feel = dress.hammer.feel;
        const heard = { hole: 4, who: "cop", id: 0, up: 0.7, grade: 2, points: 0 } as const;
        // So you hear at once what it is.
        sound.play([{ what: "bonk", ...heard }], feel, 4);
      }
    },
    giveAll(next) {
      if (!switches) return;
      all = next;
      allFlag.write(all);
      // Without it you are back in what you have.
      kept.write(game);
      game = readGame(kept, all);
      again();
    },
    setCalm(next) {
      calm = next;
      motion.calm = calm;
      calmFlag.write(calm);
      changed();
    },
    startOver() {
      game = newGame();
      kept.write(game);
      news = null;
      panel = true;
      again();
    },
    resize(width, height, covered) {
      size = [Math.max(1, width), Math.max(1, height), Math.max(0, covered)];
      redo();
    },
    picture() {
      // Copied right away: this canvas is empty again after its frame.
      drawer.draw(motion.scene(round, bulbs()));
      return copyOf(canvas);
    },
    state: () => ({
      ...{ mode, today: day !== null, seed: round.seed, calm, ...game.own },
      ...{ seconds: Math.round(round.time), points: round.points, hearts: round.hearts },
      ...{ power: round.power, bonks: round.bonks, beside: round.whiffs, nurses: round.ouches },
      ...{ ten: round.grades[0], twenty: round.grades[1], fifty: round.grades[2] },
      ...{ hundred: round.grades[3], big: round.slams, rounds: game.rounds, all: game.bonks },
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
  return api;
}
