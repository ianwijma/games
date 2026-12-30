/** One player at one machine: what they have, how they do, and when the panel comes. The machine itself runs in `@games/bonk`. */
import {
  createBonk,
  type Dress,
  hammerOf,
  type Moment,
  type Mode as Runs,
  type Word,
} from "@games/bonk";
import { copyOf, soundStore } from "@games/react";
import { dayOf, doneGoals, wantsCalm } from "@games/react/solo";
import { bestOf, finish, type Game, kept, type News, newGame, readGame, todaysSeed } from "./game";
import { count, GOALS, newTally, type Tally, textOf } from "./goals";
import { MACHINES, take, type What } from "./prizes";

/** After the end a tap is still meant for a head for so long (ms), and the panel comes after so long. */
export const TOO_SOON = 500;
export const LOOK_AT_IT = 1300;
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
const MODES = { show: "idle", play: "play", rest: "rest", over: "over" } as const satisfies Record<
  Runs,
  Mode
>;

/** `switches`: whoever tries a preview may have everything at once. */
export function startPlay(box: HTMLElement, { switches = false } = {}): Play {
  let all = switches && allFlag.read() === true;
  let game = readGame(kept, all);
  let panel = true;
  let day: string | null = null;
  let news: News | null = null;

  // ---- what the page knows
  const watchers = new Set<() => void>();
  const moments = new Set<(moment: Moment) => void>();
  const words = new Set<(word: Word) => void>();
  const say = (text: string, how: Word["how"] = "small") => {
    for (const listener of words) listener({ text, at: null, how });
  };

  // ---- one round
  let tally: Tally = newTally();
  let [streak, best, beaten] = [0, 0, false];
  /** Goals that were told already in this round. */
  let goals: number[] = [];
  let [ended, panelAt] = [0, 0];

  const dressed = (): Dress => ({ hammer: hammerOf(game.own.hammer), hat: game.own.hat });
  const lookOf = () => MACHINES[game.own.machine].look;
  const bonk = createBonk(box, {
    ...{ look: lookOf(), dress: dressed(), calm: calmFlag.read() ?? wantsCalm() },
    helps: () => game.rounds < LEARNS,
    bulbs: (round) => (beaten ? 2 : Math.min(1, round.points / (best || FIRST_BEST))),
    buzz: (how) => {
      if (!bonk.calm) globalThis.navigator?.vibrate?.(how);
    },
    said: (word) => {
      for (const listener of words) listener(word);
    },
    happened(round, told) {
      streak = count(tally, round, told, day !== null, streak);
      if (!beaten && best > 0 && round.points > best) {
        beaten = true;
        say("Your best ever!", "big");
        bonk.sound.tune("best");
      }
      for (const i of doneGoals(GOALS, tally, game.done)) {
        if (goals.includes(i)) continue;
        goals.push(i);
        const goal = GOALS[i];
        if (goal) say(`✓ ${textOf(goal)}`);
        bonk.sound.tune("goal");
      }
    },
    over() {
      ended = performance.now();
      news = finish(game, day, tally);
      kept.write(game);
      panelAt = ended + LOOK_AT_IT;
      changed();
    },
    pictured(moment) {
      for (const listener of moments) listener(moment);
      if (bonk.mode !== "over" || panel || performance.now() < panelAt) return;
      panel = true;
      if (news && news.prizes.length > 0) bonk.sound.tune("new");
      changed();
    },
  });

  // ---- the picture
  let size: [width: number, height: number, covered: number] = [1, 1, 0];
  const redo = () => {
    const [width, height, covered] = size;
    bonk.resize({ width, height, top: panel ? 8 : HUD, bottom: Math.max(6, covered) });
  };
  let shown = JSON.stringify(game.own);
  const wear = () => {
    const wanted = JSON.stringify(game.own);
    if (shown === wanted) return;
    shown = wanted;
    bonk.wears(lookOf(), dressed());
  };

  const read = (): Hud => ({
    ...{ mode: MODES[bonk.mode], panel, day, news, all, calm: bonk.calm },
    ...{ now: dayOf(new Date()), game: { ...game, done: [...game.done] } },
  });
  let hud = read();
  const changed = () => {
    hud = read();
    for (const listener of watchers) listener();
  };

  // ---- sound
  const { sound } = bonk;
  sound.on = soundStore.get();
  const quiet = soundStore.subscribe(() => {
    sound.on = soundStore.get();
    // The switch is a tap as well.
    sound.tap();
  });

  const rest = () => {
    if (bonk.mode !== "play") return;
    bonk.rest();
    changed();
  };
  const hidden = () => document.visibilityState === "hidden" && rest();
  document.addEventListener("visibilitychange", hidden);
  /** The picture behind the panel shows a new choice at once. */
  const again = () => {
    day = null;
    wear();
    bonk.shows();
    changed();
  };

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
    tap: bonk.tap,
    bonk: bonk.bonk,
    slam: bonk.slam,
    play(which) {
      if (bonk.mode === "play" || bonk.mode === "rest") return;
      if (bonk.mode === "over" && performance.now() - ended < TOO_SOON) return;
      const now = dayOf(new Date());
      day = which === "today" || (which === undefined && day !== null) ? now : null;
      [panel, news] = [false, null];
      [tally, streak, goals, beaten] = [newTally(), 0, [], false];
      best = bestOf(game, day);
      const lesson = day === null && game.rounds === 0;
      bonk.begins(day === null ? luck() : todaysSeed(day), { lesson });
      redo();
      changed();
    },
    rest,
    goOn() {
      if (bonk.mode !== "rest") return;
      bonk.goOn();
      changed();
    },
    choose(what, id) {
      game.own = take(game.own, what, id, game.bonks, all);
      kept.write(game);
      again();
      if (what !== "hammer") return;
      const heard = { hole: 4, who: "cop", id: 0, up: 0.7, grade: 2, points: 0 } as const;
      // So you hear at once what it is.
      sound.play([{ what: "bonk", ...heard }], dressed().hammer.feel, 4);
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
      bonk.calm = next;
      calmFlag.write(next);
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
      size = [width, height, Math.max(0, covered)];
      redo();
    },
    picture() {
      // Copied right away: this canvas is empty again after its frame.
      bonk.paint();
      return copyOf(bonk.canvas);
    },
    state() {
      const { round } = bonk;
      const [ten, twenty, fifty, hundred] = round.grades;
      return {
        ...{ mode: MODES[bonk.mode], today: day !== null, seed: round.seed, calm: bonk.calm },
        ...{ ...game.own, seconds: Math.round(round.time), points: round.points },
        ...{ hearts: round.hearts, power: round.power, bonks: round.bonks, beside: round.whiffs },
        ...{ nurses: round.ouches, ten, twenty, fifty, hundred, big: round.slams },
        ...{ rounds: game.rounds, all: game.bonks },
      };
    },
    dispose() {
      document.removeEventListener("visibilitychange", hidden);
      quiet();
      bonk.dispose();
    },
  };
}
