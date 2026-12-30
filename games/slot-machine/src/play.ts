/** One player at one machine: the rules, what is kept, and the machine that shows it. */
import { copyOf, soundStore } from "@games/react";
import {
  type Advice,
  advise,
  canHold,
  canNudge,
  canPull,
  createSlotShow,
  finished,
  type Game,
  grown,
  type Helps,
  HUSH,
  hasJackpot,
  hold,
  inBook,
  isOver,
  jokerHelps,
  type Kind,
  newGame,
  newRecords,
  nudge,
  PULLS,
  pull,
  type Records,
  ready,
  type Size,
  skip,
  takeJackpot,
  tick,
  worth,
} from "@games/wheels/slots";
import { JOKERS, readSave, writeSave } from "./store";
import { type Rigged, rig, TESTING } from "./testing";

/** A tap so soon after it says what a joker is was meant for something else. */
const READ = 0.7;
/** Turns in which somebody new gets advice. */
export const LESSONS = 3;
/** With less height than this for its width, the board with the name would make the drums smaller. */
const LOW = 0.88;
/** The line above the machine with the turn, the jackpot and the coins, in CSS pixels. */
const HEAD = 34;

/** What just happened, in big letters. */
export interface Shout {
  words: string;
  small: string;
  jackpot?: boolean;
}
/** A card that is over. */
export interface End {
  game: Game;
  /** Better than every card before it. */
  record: boolean;
  /** Tasks that you never did before this card. */
  fresh: number[];
}

/** What the page around the machine shows. */
export interface Hud {
  game: Game;
  records: Records;
  /** The coins that were counted out by now, with a jackpot. */
  coins: number;
  /** The drums turn, or the coins fall: nothing can be chosen. */
  busy: boolean;
  /** Squares that are on the line. */
  ready: readonly number[];
  /** Squares of a line that was made just now. */
  lines: readonly number[];
  shout: Shout | null;
  advice: Advice | null;
  /** A joker that makes a square ready, for who does not know yet what it is. A tap anywhere takes it away. */
  joker: Helps | null;
  /** Somebody never pulled the lever yet. */
  first: boolean;
  end: End | null;
}

export interface Play {
  readonly hud: Hud;
  /** Calls when `hud` has changed. */
  watch(listener: () => void): () => void;
  /** Calls when the machine has another place on the page. */
  onPlace(listener: () => void): () => void;
  /** A finger went so far down since it took the lever. */
  drag(pixels: number): void;
  letGo(): void;
  /** The button: the lever goes by itself. */
  pull(): void;
  hold(drum: number): void;
  nudge(drum: number, way: 1 | -1): void;
  tick(square: number): void;
  skip(): void;
  /** Another card. Your book stays. */
  next(): void;
  /** Advice for the next turns, also for who had it before. */
  teach(): void;
  /** Only in a test version: what the next pull is. */
  rig(what: Rigged): void;
  resize(width: number, height: number): void;
  /** In CSS pixels of the canvas: the middle of a drum in a row (1 is above the line), and how wide a drum is. */
  drum(drum: number, row?: number): { x: number; y: number; wide: number };
  lever(): { x: number; y: number };
  /** For somebody who tells us what is wrong. */
  picture(): HTMLCanvasElement | null;
  state(): Record<string, string | number | boolean>;
  /** From now on this game is not kept: somebody starts a new one. */
  discard(): void;
  dispose(): void;
}

const luck = () => Math.random();
const total = (g: Game) => g.coins + g.jackpot;
const sizeOf = (coins: number): Size => (coins >= 100 ? 3 : coins >= 25 ? 2 : coins >= 10 ? 1 : 0);

/** `place`: how big the machine may be when it starts, in CSS pixels. It fails when a browser cannot draw in 3D. */
export function startPlay(
  kind: Kind,
  canvas: HTMLCanvasElement,
  place: { width: number; height: number },
): Play {
  const m = kind.machine;
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
  const saved = readSave(kind);
  let records = saved?.records ?? newRecords(m);
  let game = saved?.game ?? newGame(m, records.book, luck);
  let lessons = saved?.lessons ?? LESSONS;
  let jokers = saved?.jokers ?? JOKERS;
  let fresh: number[] = [];
  let rigged: Rigged | null = null;

  const show = createSlotShow(
    canvas,
    kind,
    {
      open: () => !hud.busy && !end && canPull(game),
      pulled: () => pulled(),
      rest() {
        if (jackpot()) return;
        changed();
        show.chime(hud.ready.length);
      },
      step: () => void (hud.coins !== counted() && changed()),
    },
    {
      ...{ at: game.at, held: game.held, calm: () => calm.matches, luck, head: HEAD },
      name: place.height - HEAD >= place.width * LOW,
    },
  );
  const { sound, after } = show;
  sound.on = soundStore.get();
  const quiet = soundStore.subscribe(() => {
    sound.on = soundStore.get();
    // The switch is a tap as well.
    sound.tap();
  });
  const tapped = () => {
    sound.tap();
    heard();
  };
  document.addEventListener("pointerdown", tapped);
  document.addEventListener("keydown", tapped);

  // ---- what the page knows
  const watchers = new Set<() => void>();
  const placed = new Set<() => void>();
  let [paying, end, shout]: [boolean, End | null, Shout | null] = [false, null, null];
  let lines: readonly number[] = [];
  /** The counter goes along with the coins. */
  let count = { from: total(game), to: total(game), since: 0, until: 0 };
  const counted = () => {
    const { from, to, since, until } = count;
    if (show.now >= until) return to;
    return Math.round(from + ((to - from) * Math.max(0, show.now - since)) / (until - since));
  };
  /** Advice takes some milliseconds to work out. What you hold changes nothing in it, so a tap does not wait. */
  let asked: { about: string; advice: Advice | null } = { about: "", advice: null };
  const advised = () => {
    const { card, ticked, at, pulls, nudges, hit } = game;
    const about = JSON.stringify([card, ticked, at, pulls, nudges, hit]);
    if (asked.about !== about) asked = { about, advice: advise(m, game, records.pot) };
    return asked.advice;
  };
  /** Once in a turn it says what a joker is: in which turn it last did, and since when it does now. */
  let told = { turn: 0, since: 0 };
  const read = (): Hud => {
    const busy = show.turning || paying;
    const teach = !busy && !end && lessons > 0;
    const says = !busy && !end && jokers > 0 && told.turn !== game.turn;
    const joker = says ? jokerHelps(m, game) : null;
    return {
      ...{ game, records, busy, lines, shout, end, joker, coins: counted() },
      ready: busy ? [] : ready(m, game),
      // One thing at a time.
      advice: teach && !joker ? advised() : null,
      first: teach && lessons === LESSONS && game.turn === 1 && game.pulls === PULLS,
    };
  };
  let hud = read();
  const changed = () => {
    const before = hud.joker;
    hud = read();
    show.hold(game.held);
    if (hud.joker && !before) told.since = show.now;
    for (const listener of watchers) listener();
  };
  let discarded = false;
  const save = () => {
    const kept = isOver(game) ? null : game;
    if (!discarded) writeSave(kind, { game: kept, records, lessons, jokers });
  };
  /** Somebody taps: they know now what a joker is. */
  const heard = () => {
    if (!hud.joker || show.now - told.since < READ) return;
    told = { turn: game.turn, since: show.now };
    jokers--;
    save();
    changed();
  };
  const set = (next: Game) => {
    game = next;
    save();
    changed();
  };

  // ---- the game
  const turnOver = () => {
    paying = false;
    lines = [];
    shout = null;
    show.spot(false);
    if (isOver(game)) {
      const best = records.best;
      records = finished(records, game);
      end = { game, record: game.coins > best, fresh };
      save();
    }
    changed();
  };
  /** Pays the jackpot when it lies on the line. It is yours at once, also when you close the page in the middle. */
  const jackpot = (): boolean => {
    if (!hasJackpot(m, game)) return false;
    const { pot } = records;
    const [from, bang] = [total(game), show.now + HUSH];
    ({ game, records } = takeJackpot(m, game, records));
    paying = true;
    count = { from, to: from + pot, since: bang + 0.6, until: bang + 4.9 };
    save();
    show.spot(true);
    const lasts = show.jackpot(() => {
      shout = { words: "Jackpot!", small: `${pot.toLocaleString("en")} coins`, jackpot: true };
      changed();
    });
    after(lasts, () => {
      // The turn goes on: what lies there may be good for a square too.
      [paying, shout] = [false, null];
      show.spot(false);
      changed();
    });
    changed();
    return true;
  };
  const pulled = () => {
    const before = game;
    game = pull(m, game, luck);
    if (game === before) return;
    if (TESTING && rigged) {
      game = rig(m, game, rigged, luck);
      rigged = null;
    }
    records = grown(m, records);
    show.turn(game.at.map((place, i) => (game.held[i] ? null : place)));
    save();
    changed();
  };
  // The page was closed while the drums still turned.
  if (hasJackpot(m, game)) {
    paying = true;
    after(0.8, jackpot);
    hud = read();
  }

  const hidden = () => document.visibilityState === "hidden" && save();
  document.addEventListener("visibilitychange", hidden);
  window.addEventListener("pagehide", save);

  return {
    get hud() {
      return hud;
    },
    watch(listener) {
      watchers.add(listener);
      return () => watchers.delete(listener);
    },
    onPlace(listener) {
      placed.add(listener);
      return () => placed.delete(listener);
    },
    ...{ drag: show.drag, letGo: show.letGo, pull: show.pull, drum: show.drum, lever: show.lever },
    hold(drum) {
      if (hud.busy || !canHold(game)) return;
      set(hold(game, drum));
      show.key(drum, game.held[drum] === true);
    },
    nudge(drum, way) {
      if (hud.busy || !canNudge(game)) return;
      show.nudge(drum, way);
      const next = nudge(m, game, drum, way);
      // Nobody can tick a square in the moment before it goes off.
      if (hasJackpot(m, next)) {
        paying = true;
        after(0.3, jackpot);
      }
      set(next);
    },
    tick(square) {
      if (hud.busy || !hud.ready.includes(square)) return;
      const pays = worth(m, game, square);
      const task = game.card[square] as number;
      if (records.book[task] === 0) fresh = [...fresh, task];
      records = inBook(records, task);
      const from = total(game);
      game = tick(m, game, square);
      if (lessons > 0) lessons--;
      paying = true;
      show.hit("stamp", 0.9);
      show.spot(true);
      const big = pays.full ? 3 : pays.lines.length > 0 ? 2 : sizeOf(pays.coins);
      after(0.18, () => {
        const lasts = show.pay(pays.coins, big);
        const until = show.now + Math.max(0.3, lasts.coins - 0.4);
        count = { from, to: total(game), since: show.now, until };
        lines = pays.lines.flat();
        const small = `${pays.coins} coins`;
        if (pays.full) shout = { words: "Full card!", small };
        else if (pays.lines.length > 1) shout = { words: `${pays.lines.length} lines!`, small };
        else if (pays.lines.length === 1) shout = { words: "A line!", small };
        changed();
        after(lasts.all, turnOver);
      });
      save();
      changed();
    },
    skip() {
      if (hud.busy || end || game.pulls === PULLS) return;
      if (lessons > 0) lessons--;
      game = skip(game);
      show.hit("key", 0.4, 0, 0.7);
      turnOver();
      save();
    },
    next() {
      if (paying) return;
      show.sweep();
      game = newGame(m, records.book, luck, game.at);
      told = { turn: 0, since: show.now };
      count = { from: 0, to: 0, since: 0, until: 0 };
      [end, fresh] = [null, []];
      show.hit("key", 0.45);
      save();
      changed();
    },
    teach() {
      [lessons, jokers] = [LESSONS, JOKERS];
      told = { turn: 0, since: show.now };
      save();
      changed();
    },
    rig(what) {
      if (!TESTING) return;
      rigged = what;
      if (what !== "joker") return;
      // Also for who knows by now what a joker is.
      jokers = Math.max(1, jokers);
      told = { turn: 0, since: show.now };
    },
    resize(width, height) {
      show.resize(width, height);
      for (const listener of placed) listener();
    },
    picture() {
      // Copied right away: this canvas is empty again after its frame.
      show.draw();
      return copyOf(canvas);
    },
    state: () => ({
      ...{ game: kind.id, turn: game.turn, pulls: game.pulls, nudges: game.nudges },
      ...{ coins: game.coins, jackpot: game.jackpot, pot: records.pot },
      ...{ line: game.at.join(" "), held: game.held.map(Number).join("") },
      ...{ card: game.card.join(" "), ticked: game.ticked.map(Number).join("") },
      ...{ turning: show.turning, paying, cards: records.cards, best: records.best },
    }),
    discard() {
      discarded = true;
    },
    dispose() {
      document.removeEventListener("visibilitychange", hidden);
      window.removeEventListener("pagehide", save);
      document.removeEventListener("pointerdown", tapped);
      document.removeEventListener("keydown", tapped);
      quiet();
      save();
      show.dispose();
    },
  };
}
