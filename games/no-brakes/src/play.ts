/** One player on one road: what it is worth, what is kept, and what the page has to know. The road itself runs in `@games/road`. */
import { copyOf, soundStore } from "@games/react";
import { dayOf, doneGoals } from "@games/react/solo";
import { createRoad, type Drive, type Moment as RoadMoment, type Told } from "@games/road";
import { bestOn, finish, type Game, type News, newGame, roadOf, type Trip } from "./game";
import { count, GOALS, newTally, type Tally, textOf } from "./goals";
import { carOf, streetOf } from "./prizes";
import { readAll, readCalm, readSave, writeAll, writeCalm, writeSave } from "./store";

/** After a crash a tap is still meant for the car for so long (ms), and the panel comes after so long. */
export const TOO_SOON = 450;
export const LOOK_AT_IT = 1050;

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
export interface Moment extends RoadMoment {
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
  let game: Game = readSave(all);
  let panel = true;
  let trip: Trip = { street: game.street, day: null };
  let news: News | null = null;

  // ---- one drive
  let tally: Tally = newTally();
  let scraped = 0;
  /** Your furthest on this road, until you are past it. */
  let best: number | null = null;
  /** Goals that were told already in this drive. */
  let goals: number[] = [];
  let [ended, panelAt, seed] = [0, 0, 0];

  const over = (why: News["why"]) => {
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
  const stepped = (drive: Drive) => {
    scraped = count(tally, drive, drive.told, trip.day !== null, scraped);
    for (const t of drive.told) tell(t);
    if (best !== null && drive.far > best) {
      best = null;
      say("Further than ever!", 0, true);
      road.sound.tune("best");
    }
    if (drive.over) over(drive.over);
  };
  const newGoals = () => {
    for (const i of doneGoals(GOALS, tally, game.done)) {
      if (goals.includes(i)) continue;
      goals.push(i);
      const goal = GOALS[i];
      if (goal) say(`✓ ${textOf(goal)}`);
      road.sound.tune("goal");
    }
  };
  const pictured = (now: RoadMoment) => {
    if (road.mode === "drive") newGoals();
    const line = road.line === null ? null : road.line - road.drive.far;
    const moment: Moment = {
      ...now,
      line: line !== null && line > 0 && line < 500 ? Math.ceil(line / 10) * 10 : null,
    };
    for (const listener of moments) listener(moment);
    if (road.mode === "over" && !panel && performance.now() > panelAt) {
      panel = true;
      if (news && news.prizes.length > 0) road.sound.tune("new");
      else if (news?.record) road.sound.tune("best");
      changed();
    }
  };
  const road = createRoad(box, {
    ...{ street: streetOf(game.street).look, car: carOf(game.car).look, calm: readCalm() },
    ...{ stepped, pictured },
  });
  road.sound.on = soundStore.get();
  const quiet = soundStore.subscribe(() => {
    road.sound.on = soundStore.get();
    // The switch is a tap as well.
    road.sound.tap();
  });

  // ---- what the page knows
  const watchers = new Set<() => void>();
  const moments = new Set<(moment: Moment) => void>();
  const words = new Set<(word: Word) => void>();
  const read = (): Hud => ({
    ...{ mode: road.mode === "show" ? "idle" : road.mode, panel, trip, news, calm: road.calm, all },
    day: dayOf(new Date()),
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

  const wears = () => road.wears(streetOf(trip.street).look, carOf(game.car).look);
  /** Another car or street: the road behind the panel shows it at once. */
  const again = () => {
    trip = { street: game.street, day: null };
    wears();
    road.shows();
    changed();
  };
  const rest = () => {
    if (road.mode !== "drive") return;
    road.rest();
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
    tap: (side) => road.tap(side),
    drive(which) {
      if (road.mode === "drive" || road.mode === "rest") return;
      if (road.mode === "over" && performance.now() - ended < TOO_SOON) return;
      const day = dayOf(new Date());
      const today = which === "today" || (which === undefined && trip.day !== null);
      const fixed = roadOf(day);
      trip = today ? { street: fixed.street, day } : { street: game.street, day: null };
      panel = false;
      news = null;
      [tally, scraped, goals] = [newTally(), 0, []];
      seed = today ? fixed.seed : luck();
      const was = bestOn(game, trip);
      // A line right after the start is no line to go for.
      best = was && was.metres > 150 ? was.metres : null;
      road.line = best;
      wears();
      road.begins(seed);
      changed();
    },
    rest,
    goOn() {
      if (road.mode !== "rest") return;
      road.goOn();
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
      game = readSave(all);
      again();
    },
    setCalm(calm) {
      road.calm = calm;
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
    resize: (width, height) => road.resize(width, height),
    picture() {
      // Copied right away: this canvas is empty again after its frame.
      road.paint();
      return copyOf(road.canvas);
    },
    state() {
      const { far, points, speed, over: end, misses } = road.drive;
      return {
        ...{ mode: road.mode, street: trip.street, today: trip.day !== null, car: game.car },
        ...{ calm: road.calm, road: seed, metres: Math.floor(far), points: Math.floor(points) },
        ...{ kmh: Math.round(speed * 3.6), over: end ?? "no", drives: game.drives },
        ...{ driven: game.metres, goals: game.done.length, misses },
      };
    },
    dispose() {
      document.removeEventListener("visibilitychange", hidden);
      quiet();
      road.dispose();
    },
  };
}
