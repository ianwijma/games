import {
  createDrawer,
  createMotion,
  createSound,
  type Engine,
  type Note,
  type Paint,
  STEPS,
} from "@games/chip-pusher";
import { soundStore } from "@games/react";
import { type Dice, drop, fell, type Game, type News, newGame, refill, worth } from "./game";
import { siteLook } from "./look";
import { createSharpness } from "./sharpness";
import { readSave, writeSave } from "./store";

/** Steps between two chips while the finger stays down. */
const STREAM = 8;
/** The slot stays this far (cm) from the side walls. */
const MARGIN = 2;
/** More steps than this in one picture, and the table goes slower instead of the phone. */
const CATCH_UP = 3;
const SAVE_EVERY = 10_000;
/** At most this many device pixels for one of the page. */
const SHARP = 2;

/** What the screen around the table shows. */
export interface Hud {
  chips: number;
  worth: number;
  cards: number;
  jackpot: number;
  /** No chips left: the button gives new ones. */
  empty: boolean;
}

/** Something to show where it happened. */
export interface Notice {
  news: News;
  /** On the canvas, in CSS pixels. */
  x: number;
  y: number;
}

export interface Play {
  readonly hud: Hud;
  /** Calls when `hud` has changed. */
  watch(listener: () => void): () => void;
  onNotice(listener: (notice: Notice) => void): () => void;
  /** Moves the slot under this place on the canvas. */
  aim(x: number, y: number): void;
  /** Moves the slot by so many centimetres. */
  nudge(by: number): void;
  drop(): void;
  /** A chip again and again, until it is false. */
  stream(on: boolean): void;
  refill(): void;
  /** `bars`: how much of the top and the bottom lies under something else. */
  resize(width: number, height: number, bars: { top: number; bottom: number }): void;
  dispose(): void;
}

const dice: Dice = (n) => Math.floor(Math.random() * n);

/** The note of a chip that is won: a big one sounds higher. */
const NOTES = [784, 988, 1175, 1568, 2093] as const;
const VALUE_NOTE = new Map([1, 5, 25, 100, 500].map((value, i) => [value, NOTES[i] as number]));
const JACKPOT: readonly Note[] = [784, 988, 1175, 1568, 1976, 2349].map((hz, i) => ({
  hz,
  after: i * 0.09,
  seconds: 0.4,
  loud: 0.35,
}));

/** One player at one table: runs the physics, the rules, the picture and the sound. */
export function startPlay(canvas: HTMLCanvasElement, engine: Engine, cardBack: Paint): Play {
  const saved = readSave();
  const kept = saved && engine.load(saved.table);
  const fresh = newGame(dice);
  const game: Game = saved && kept ? saved.game : fresh.game;
  const table = kept ?? engine.openPlayed({ seed: dice(2 ** 32), ...fresh.table, tray: true });
  const { facts } = table;
  const drawer = createDrawer(
    canvas,
    siteLook({ jackpot: () => worth(game.pot), cardBack }),
    facts,
  );
  const motion = createMotion();
  motion.keep(table);

  // ---- sound
  const sound = createSound();
  sound.on = soundStore.get();
  const quiet = soundStore.subscribe(() => {
    sound.on = soundStore.get();
    // The switch is a tap as well.
    sound.tap();
  });
  const tap = () => sound.tap();
  document.addEventListener("pointerdown", tap);
  document.addEventListener("keydown", tap);
  /** Steps until the next note: a row of chips is one sound, not ten. */
  let rest = 0;

  // ---- what the page knows
  const watchers = new Set<() => void>();
  const noticers = new Set<(notice: Notice) => void>();
  const read = (): Hud => ({
    chips: game.rack.length,
    worth: worth(game.rack),
    cards: game.cards,
    jackpot: worth(game.pot),
    empty: game.rack.length === 0,
  });
  let hud = read();
  const changed = () => {
    const before = hud.jackpot;
    hud = read();
    if (hud.jackpot !== before) drawer.repaint("jackpot");
    for (const listener of watchers) listener();
  };

  // ---- the slot
  const reach = facts.halfWidth - MARGIN;
  let slotX = 0;
  const aimAt = (x: number) => {
    slotX = Math.max(-reach, Math.min(reach, x));
  };
  let streaming = false;
  let sinceDrop = STREAM;
  const dropOne = () => {
    const next = drop(game, dice);
    if (!next) return;
    sinceDrop = 0;
    table.drop(slotX, next.chip);
    if (next.card !== null) {
      table.deal({
        x: (Math.random() - 0.5) * (facts.halfWidth * 2 - 12),
        z: facts.rest - 6 + Math.random() * 2,
        turn: (Math.random() - 0.5) * 1.6,
        faceDown: Math.random() < 0.3,
        tag: next.card,
      });
    }
    changed();
  };

  const step = () => {
    table.step();
    motion.keep(table);
    sound.hits(table.knocks);
    sinceDrop++;
    rest--;
    if (streaming && sinceDrop >= STREAM) dropOne();
    let best = 0;
    for (const { what, card, tag, x, y, z } of table.fallen) {
      const news = fell(game, { front: what === "front", card, tag });
      if (news.what === "jackpot") sound.notes(JACKPOT);
      if (news.what === "won") best = Math.max(best, news.value);
      const at = drawer.onScreen([x, y, z]);
      for (const listener of noticers) listener({ news, ...at });
    }
    if (table.fallen.length > 0) changed();
    const hz = VALUE_NOTE.get(best);
    if (hz && rest <= 0) {
      sound.notes([{ hz, seconds: 0.16, loud: 0.16 }]);
      rest = 5;
    }
  };

  // ---- pictures
  const FRAME = 1000 / STEPS;
  let [last, owed, frame, savedAt] = [0, 0, 0, 0];
  const save = () => writeSave(game, table.save());
  let size: Parameters<Play["resize"]> | null = null;
  const sharpness = createSharpness(Math.min(devicePixelRatio || 1, SHARP));
  const redo = () => {
    if (!size) return;
    const [width, height, bars] = size;
    drawer.resize({ width, height, ...bars }, sharpness.dots);
  };
  const picture = (now: number) => {
    frame = requestAnimationFrame(picture);
    const took = now - last;
    last = now;
    if (sharpness.saw(took)) redo();
    owed += Math.min(took, 250);
    let steps = 0;
    while (owed >= FRAME && steps < CATCH_UP) {
      step();
      owed -= FRAME;
      steps++;
    }
    if (owed > FRAME) owed = 0;
    drawer.draw({
      ...motion.between(Math.min(1, owed / FRAME)),
      slotX,
      // The next chip slides in when the last one is gone.
      next: sinceDrop > 5 ? (game.rack[0] ?? null) : null,
    });
    if (now - savedAt > SAVE_EVERY) {
      savedAt = now;
      save();
    }
  };
  frame = requestAnimationFrame((now) => {
    last = now;
    savedAt = now;
    picture(now);
  });
  // A phone may close the page at any time after it went out of sight.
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
    onNotice(listener) {
      noticers.add(listener);
      return () => noticers.delete(listener);
    },
    aim: (x, y) => aimAt(drawer.slotUnder(x, y)),
    nudge: (by) => aimAt(slotX + by),
    drop: dropOne,
    stream(on) {
      streaming = on;
    },
    refill() {
      if (refill(game)) changed();
    },
    resize(...next) {
      size = next;
      redo();
    },
    dispose() {
      cancelAnimationFrame(frame);
      document.removeEventListener("visibilitychange", hidden);
      window.removeEventListener("pagehide", save);
      document.removeEventListener("pointerdown", tap);
      document.removeEventListener("keydown", tap);
      quiet();
      save();
      sound.dispose();
      drawer.dispose();
    },
  };
}
