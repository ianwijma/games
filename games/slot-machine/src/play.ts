/** One player at one machine: runs the rules, the drums, the lever, the coins, the picture and the sound. */
import { copyOf, soundStore } from "@games/react";
import {
  coinHits,
  createCoins,
  createDrums,
  createLever,
  createSharpness,
  createSlotDrawer,
  createSlotSound,
  createTunes,
  drumHits,
  humOf,
  leverHits,
  type Size,
  type SlotVoice,
  toneOf,
} from "@games/wheels/slots";
import { type Advice, advise } from "./advice";
import {
  canHold,
  canNudge,
  canPull,
  finished,
  type Game,
  hold,
  id,
  inBook,
  isOver,
  newGame,
  newRecords,
  nudge,
  PULLS,
  pull,
  type Records,
  ready,
  skip,
  tick,
  worth,
} from "./game";
import { BULBS, bulb, DRUM_SET, holdLamp, LAMP_COUNT, LINE_LAMP, siteLook } from "./look";
import { readSave, writeSave } from "./store";

/** At most this many device pixels for one of the page. */
const SHARP = 2;
/** Turns in which somebody new gets advice. */
export const LESSONS = 3;
/** With less height than this for its width, the board with the name would make the drums smaller. */
const LOW = 0.88;
/** The line above the machine with the turn and the coins, in CSS pixels. */
const HEAD = 34;

/** What just happened, in big letters. */
export interface Shout {
  words: string;
  small: string;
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
  /** The coins that were counted out by now. */
  coins: number;
  /** The drums turn, or the coins fall: nothing can be chosen. */
  busy: boolean;
  /** Squares that are on the line. */
  ready: readonly number[];
  /** Squares of a line that was made just now. */
  lines: readonly number[];
  shout: Shout | null;
  advice: Advice | null;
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
const buzz = (ms: number) => {
  try {
    navigator.vibrate?.(ms);
  } catch {
    // It is only a feeling.
  }
};
const sizeOf = (coins: number): Size => (coins >= 100 ? 3 : coins >= 25 ? 2 : coins >= 10 ? 1 : 0);
/** Seconds that the lamps run for a win of that size, and until the next turn. */
const PARTY = [0.5, 1.1, 2.2, 3.6] as const;
const WAIT = [0.85, 0.95, 1.8, 3] as const;

/** `place`: how big the machine may be when it starts, in CSS pixels. It fails when a browser cannot draw in 3D. */
export function startPlay(
  canvas: HTMLCanvasElement,
  place: { width: number; height: number },
): Play {
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
  const saved = readSave();
  let records = saved?.records ?? newRecords();
  let game = saved?.game ?? newGame(records.book, luck);
  let lessons = saved?.lessons ?? LESSONS;
  let fresh: number[] = [];

  const name = place.height - HEAD >= place.width * LOW;
  const drawer = createSlotDrawer(canvas, DRUM_SET, siteLook({ name }));
  const { size } = drawer;
  const drums = createDrums(game.at, size.places);
  const lever = createLever();
  const coins = createCoins(size.tray, luck);
  const tunes = createTunes(luck);

  // ---- sound
  const sound = createSlotSound();
  sound.on = soundStore.get();
  const quiet = soundStore.subscribe(() => {
    sound.on = soundStore.get();
    // The switch is a tap as well.
    sound.tap();
  });
  const tapped = () => sound.tap();
  document.addEventListener("pointerdown", tapped);
  document.addEventListener("keydown", tapped);
  const hit = (what: SlotVoice, loud: number, x = 0, pitch?: number) =>
    sound.hits((room) => (room > 0 ? [{ what, loud, x, ...(pitch ? { pitch } : {}) }] : []));

  // ---- the clock: seconds that this page was looked at
  let now = 0;
  const later: { at: number; run: () => void }[] = [];
  const after = (seconds: number, run: () => void) => later.push({ at: now + seconds, run });

  // ---- what the page knows
  const watchers = new Set<() => void>();
  const placed = new Set<() => void>();
  let [paying, end, shout]: [boolean, End | null, Shout | null] = [false, null, null];
  let lines: readonly number[] = [];
  /** The counter goes along with the coins. */
  let count = { from: game.coins, to: game.coins, since: 0, until: 0 };
  const counted = () => {
    const { from, to, since, until } = count;
    if (now >= until) return to;
    return Math.round(from + ((to - from) * (now - since)) / (until - since));
  };
  /** Advice takes some milliseconds to work out. What you hold changes nothing in it, so a tap does not wait. */
  let asked: { about: string; advice: Advice | null } = { about: "", advice: null };
  const advised = () => {
    const about = JSON.stringify([game.card, game.ticked, game.at, game.pulls, game.nudges]);
    if (asked.about !== about) asked = { about, advice: advise(game) };
    return asked.advice;
  };
  const read = (): Hud => {
    const busy = drums.turning || paying;
    const teach = !busy && !end && lessons > 0;
    return {
      ...{ game, records, busy, lines, shout, end, coins: counted() },
      ready: busy ? [] : ready(game),
      advice: teach ? advised() : null,
      first: teach && lessons === LESSONS && game.turn === 1 && game.pulls === PULLS,
    };
  };
  let hud = read();
  const changed = () => {
    hud = read();
    for (const listener of watchers) listener();
  };
  let discarded = false;
  const save = () => {
    if (!discarded) writeSave({ game: isOver(game) ? null : game, records, lessons });
  };
  const set = (next: Game) => {
    game = next;
    save();
    changed();
  };

  // ---- light
  let [row, rowTo, dim, dimTo] = [0, 0, 0, 0];
  const held = game.held.map(Number);
  let party = { until: 0, size: 0 as Size };
  let shake = 0;
  const lamps = Array<number>(LAMP_COUNT).fill(0);
  const bulbs = (i: number) => {
    if (now < party.until) {
      if (party.size === 0) return 0.6;
      return Math.sin(now * (party.size > 1 ? 16 : 9) - i * 1.1) > 0 ? 1 : 0.12;
    }
    return canPull(game) && !hud.busy ? 0.3 + 0.2 * Math.sin(now * 2 - i * 0.7) : 0.1;
  };

  // ---- the game
  const turnOver = () => {
    paying = false;
    lines = [];
    shout = null;
    [rowTo, dimTo] = [0, 0];
    if (isOver(game)) {
      const best = records.best;
      records = finished(records, game);
      end = { game, record: game.coins > best, fresh };
      save();
    }
    changed();
  };
  const pulled = () => {
    const before = game;
    game = pull(game, luck);
    if (game === before) return;
    const turns = game.at.map((place, i) => (game.held[i] ? null : place));
    drums.turn(turns, now, { luck });
    save();
    changed();
  };

  // ---- pictures
  const near = (a: number, b: number, seconds: number, rate: number) =>
    a + (b - a) * (1 - Math.exp(-seconds * rate));
  const step = (seconds: number) => {
    now += seconds;
    for (let i = later.length - 1; i >= 0; i--) {
      const timer = later[i] as (typeof later)[number];
      if (timer.at > now) continue;
      later.splice(i, 1);
      timer.run();
    }
    const open = !hud.busy && !end && canPull(game);
    const news = lever.step(seconds, open);
    sound.hits((room) => leverHits(news, lever.at, size.lever.foot[0]).slice(0, room));
    if (news.pulled) {
      buzz(14);
      if (!calm.matches) shake = 1;
      pulled();
    }
    const turned = drums.look(now);
    sound.hits((room) => drumHits(turned, size.drumX, size.drums).slice(0, room));
    sound.hum(...humOf(turned.speed));
    for (const { left } of turned.locked) {
      buzz(left === 0 ? 12 : 7);
      if (left === 0 && !calm.matches) shake = Math.max(shake, 0.45);
    }
    if (turned.rest) {
      changed();
      if (hud.ready.length > 0) sound.notes([{ hz: toneOf(hud.ready.length + 2), loud: 0.2 }]);
    }
    const hits = coins.hits(now);
    if (hits.length > 0) sound.hits((room) => coinHits(hits).slice(0, room));
    if (hud.coins !== counted()) changed();

    row = near(row, rowTo, seconds, 18);
    dim = near(dim, dimTo, seconds, 14);
    for (const [i, on] of game.held.entries()) {
      held[i] = near(held[i] as number, on ? 1 : 0, seconds, 22);
      lamps[holdLamp(i)] = held[i] as number;
    }
    lamps[LINE_LAMP] = drums.turning ? 0.25 : 0.85;
    for (let i = 0; i < BULBS; i++) {
      // A lamp does not go on or off at once.
      lamps[bulb(i)] = near(lamps[bulb(i)] as number, bulbs(i), seconds, 30);
    }
    shake = Math.max(0, shake - seconds * 6);
  };
  const draw = () => {
    const pulse = 0.82 + 0.18 * Math.sin(now * 9);
    drawer.draw({
      drums: game.at.map((_, i) => {
        const { turned, smear } = drums.at(i, now);
        const own = { turned, smear: calm.matches ? 0 : smear, held: held[i] as number };
        return { ...own, lit: [0, row * pulse, 0] as const };
      }),
      ...{ dim, lever: lever.at, coins: coins.stands(now), lamps },
    });
    const [x, y] = [Math.sin(now * 90) * shake * 1.5, Math.cos(now * 70) * shake * 4];
    canvas.style.transform = shake > 0 ? `translate(${x}px, ${y}px)` : "";
  };
  let screen: Parameters<Play["resize"]> | null = null;
  const sharpness = createSharpness(Math.min(devicePixelRatio || 1, SHARP));
  const redo = () => {
    if (!screen) return;
    const [width, height] = screen;
    drawer.resize({ width, height, top: HEAD }, sharpness.dots);
  };
  let [last, frame] = [0, 0];
  const picture = (at: number) => {
    frame = requestAnimationFrame(picture);
    const took = at - last;
    last = at;
    if (sharpness.saw(took)) redo();
    // Away for a while: the game waits.
    step(Math.min(took, 100) / 1000);
    draw();
  };
  frame = requestAnimationFrame((at) => {
    last = at;
    picture(at);
  });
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
    drag: (pixels) => lever.hold(pixels),
    letGo: () => lever.letGo(),
    pull: () => lever.pull(),
    hold(drum) {
      if (hud.busy || !canHold(game)) return;
      set(hold(game, drum));
      hit("key", 0.45, size.drumX(drum), game.held[drum] ? 1 : 0.8);
    },
    nudge(drum, way) {
      if (hud.busy || !canNudge(game)) return;
      drums.nudge(drum, way, now);
      after(0.075, () => hit("lock", 0.5, size.drumX(drum), 1.35));
      set(nudge(game, drum, way));
    },
    tick(square) {
      if (hud.busy || !hud.ready.includes(square)) return;
      const pays = worth(game, square);
      const task = game.card[square] as number;
      if (records.book[task] === 0) fresh = [...fresh, task];
      records = inBook(records, task);
      const from = game.coins;
      game = tick(game, square);
      if (lessons > 0) lessons--;
      paying = true;
      hit("stamp", 0.9);
      [rowTo, dimTo] = [1, 1];
      const big = pays.full ? 3 : pays.lines.length > 0 ? 2 : sizeOf(pays.coins);
      after(0.18, () => {
        sound.notes(tunes(big));
        party = { until: now + PARTY[big], size: big };
        const seconds = coins.spit(Math.min(80, pays.coins), now + 0.1);
        count = { from, to: game.coins, since: now, until: now + Math.max(0.3, seconds - 0.4) };
        lines = pays.lines.flat();
        const small = `${pays.coins} coins`;
        if (pays.full) shout = { words: "Full card!", small };
        else if (pays.lines.length > 1) shout = { words: `${pays.lines.length} lines!`, small };
        else if (pays.lines.length === 1) shout = { words: "A line!", small };
        changed();
        after(WAIT[big], turnOver);
      });
      save();
      changed();
    },
    skip() {
      if (hud.busy || end || game.pulls === PULLS) return;
      if (lessons > 0) lessons--;
      game = skip(game);
      hit("key", 0.4, 0, 0.7);
      turnOver();
      save();
    },
    next() {
      if (paying) return;
      coins.clear();
      game = newGame(records.book, luck, game.at);
      count = { from: 0, to: 0, since: 0, until: 0 };
      [end, fresh] = [null, []];
      hit("key", 0.45);
      save();
      changed();
    },
    teach() {
      lessons = LESSONS;
      save();
      changed();
    },
    resize(...next) {
      screen = next;
      redo();
      for (const listener of placed) listener();
    },
    drum(drum, row = 0) {
      const [x, y] = [size.drumX(drum), size.rowY(row)];
      const at = drawer.onScreen([x, y, -1]);
      const [l, r] = [-1, 1].map((side) => drawer.onScreen([x + (side * size.wide) / 2, 0, -1]).x);
      return { ...at, wide: (r as number) - (l as number) };
    },
    lever: () => drawer.onScreen([size.lever.foot[0], 6, -3]),
    picture() {
      // Copied right away: this canvas is empty again after its frame.
      draw();
      return copyOf(canvas);
    },
    state: () => ({
      ...{ game: id, turn: game.turn, pulls: game.pulls, nudges: game.nudges, coins: game.coins },
      ...{
        line: game.at.join(" "),
        held: game.held.map(Number).join(""),
        card: game.card.join(" "),
      },
      ...{ ticked: game.ticked.map(Number).join(""), turning: drums.turning, paying },
      ...{ cards: records.cards, best: records.best },
    }),
    discard() {
      discarded = true;
    },
    dispose() {
      cancelAnimationFrame(frame);
      document.removeEventListener("visibilitychange", hidden);
      window.removeEventListener("pagehide", save);
      document.removeEventListener("pointerdown", tapped);
      document.removeEventListener("keydown", tapped);
      quiet();
      save();
      sound.dispose();
      drawer.dispose();
    },
  };
}
