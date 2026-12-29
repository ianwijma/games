import {
  createDrawer,
  createMotion,
  createSound,
  type Engine,
  type Note,
  type Paint,
  type Side,
  STEPS,
} from "@games/chip-pusher";
import { copyOf, soundStore } from "@games/react";
import {
  type Dice,
  drop,
  fell,
  type Game,
  isFull,
  LANE,
  light,
  METER,
  type News,
  newGame,
  refill,
  STOPS,
  takeCard,
  takeGift,
  takeStop,
  worth,
} from "./game";
import { createLights, FULL, RUN } from "./lights";
import { siteLook } from "./look";
import { kitOf, lanesOf, rulesOf, type Setup, sweepAt } from "./setup";
import { createSharpness } from "./sharpness";
import { readSave, writeSave } from "./store";

/** Steps between two chips while the finger stays down. */
const STREAM = 10;
/** Steps that the shelf stands still after a press on Stop. */
export const STILL = 3 * STEPS;
/** The slot stays this far (cm) from the side walls. */
const MARGIN = 2;
/** Steps that a lane stays lit when no chip comes through. */
const LANE_STAYS = 8 * STEPS;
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
  /** How far the next card is, for whoever cannot see the lamps. Null when the machine does not say. */
  lamps: { lit: number; all: number } | null;
  /** How often you can still stop the shelf, and whether it stands still now. Null without that button. */
  stops: { left: number; all: number; still: boolean } | null;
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
  /** The slot follows your finger. Not when it goes by itself. */
  readonly aims: boolean;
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
  /** Stops the shelf for `STILL` steps. Does nothing when it stands still already, or cannot. */
  stop(): void;
  refill(): void;
  /** `bars`: how much of the top and the bottom lies under something else. */
  resize(width: number, height: number, bars: { top: number; bottom: number }): void;
  /** For somebody who tells us what is wrong: the machine as it looks now, and what the game knows. */
  picture(): HTMLCanvasElement | null;
  state(): Record<string, string | number | boolean>;
  /** From now on this game is not kept: somebody starts a new one. */
  discard(): void;
  dispose(): void;
}

const dice: Dice = (n) => Math.floor(Math.random() * n);

/** The note of a chip that is won: a big one sounds higher. */
const NOTES = [784, 988, 1175, 1568, 2093] as const;
const VALUE_NOTE = new Map([1, 5, 25, 100, 500].map((value, i) => [value, NOTES[i] as number]));
const tune = (notes: readonly number[], apart: number, seconds: number, loud: number): Note[] =>
  notes.map((hz, i) => ({ hz, after: i * apart, seconds, loud }));
const JACKPOT = tune([784, 988, 1175, 1568, 1976, 2349], 0.09, 0.4, 0.35);
const METER_FULL = tune([1047, 1319, 1568, 2093], 0.11, 0.3, 0.24);
const BLUE_LAMP = tune([1175, 1568], 0.09, 0.22, 0.2);
const LIT_LANE = tune([1319, 1760], 0.07, 0.2, 0.22);
/** The brake of the shelf, and when it lets go. */
const BRAKE = tune([196, 147], 0.05, 0.12, 0.4);
const LET_GO = tune([147, 196], 0.05, 0.1, 0.25);
/** Every lamp sounds a little higher than the one before, so you hear how far it is. */
const lampNote = (lit: number): Note => ({ hz: 440 * 2 ** (lit / 16), seconds: 0.1, loud: 0.1 });

/** One player at one table: runs the physics, the rules, the picture and the sound. */
export function startPlay(
  canvas: HTMLCanvasElement,
  engine: Engine,
  cardBack: Paint,
  setup: Setup,
): Play {
  const kit = kitOf(setup);
  const rules = rulesOf(setup);
  const saved = readSave();
  // What is saved lies on the machine as it is now, also when it got other parts since.
  const kept = saved && engine.load(saved.table, { kit });
  const fresh = newGame(dice, rules);
  const game: Game = saved && kept ? saved.game : fresh.game;
  const table = kept ?? engine.openPlayed({ seed: dice(2 ** 32), ...fresh.table, kit });
  const { facts } = table;
  const drawer = createDrawer(
    canvas,
    siteLook({ setup, jackpot: () => worth(game.pot), cardBack }),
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

  /** Steps that the shelf still stands still. */
  let still = 0;
  // Also when this game was saved while it stood still.
  table.moving = true;

  // ---- what the page knows
  const watchers = new Set<() => void>();
  const noticers = new Set<(notice: Notice) => void>();
  const read = (): Hud => ({
    chips: game.rack.length,
    worth: worth(game.rack),
    cards: game.cards,
    jackpot: worth(game.pot),
    lamps: setup.lamps ? { lit: Math.floor(game.lit / rules.each), all: METER } : null,
    stops: setup.stop ? { left: game.stops, all: STOPS, still: still > 0 } : null,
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
  let steps = 0;
  /** `ago`: so many steps ago. */
  const slotAt = (ago: number) => (setup.sweep ? sweepAt(steps - ago) * reach : slotX);
  const aimAt = (x: number) => {
    slotX = Math.max(-reach, Math.min(reach, x));
  };
  let streaming = false;
  let sinceDrop = STREAM;
  const dropOne = () => {
    const chip = drop(game, rules);
    if (chip === null) return;
    sinceDrop = 0;
    table.drop(slotAt(0), chip);
    changed();
  };

  // ---- the shelf
  const stop = () => {
    if (!setup.stop || still > 0 || !takeStop(game)) return;
    still = STILL;
    table.moving = false;
    sound.notes(BRAKE);
    changed();
  };
  const stillStep = () => {
    if (still === 0 || --still > 0) return;
    table.moving = true;
    sound.notes(LET_GO);
    changed();
  };

  // ---- the lamps, and the prizes they are for
  const lights = createLights();
  const lanes = setup.lane && setup.lamps ? lanesOf(facts) : [];
  let lane = lanes.length > 0 ? dice(lanes.length) : null;
  let laneSince = 0;
  const nextLane = () => {
    if (lane === null) return;
    // Another one, never the same.
    lane = (lane + 1 + dice(lanes.length - 1)) % lanes.length;
    laneSince = 0;
  };
  /** Steps since the last lamp went on, until the card comes. */
  let full: number | null = null;
  let from: Side = dice(2) === 0 ? "left" : "right";
  // Without dispensers everything falls on the shelf from above.
  const cardComes = () => {
    const tag = takeCard(game, dice);
    const faceDown = Math.random() < 0.3;
    if (setup.dispensers) table.dispense({ from, kind: "card", tag, faceDown });
    else {
      table.deal({
        x: (Math.random() - 0.5) * (facts.halfWidth * 2 - 12),
        z: facts.rest - 6 + Math.random() * 2,
        turn: (Math.random() - 0.5) * 1.6,
        faceDown,
        tag,
      });
    }
    came();
  };
  const chipsCome = (tags: readonly number[]) => {
    if (setup.lamps) sound.notes(BLUE_LAMP);
    if (tags.length === 0) return changed();
    if (!setup.dispensers) table.rain(tags);
    else for (const tag of tags) table.dispense({ from, kind: "chip", tag });
    came();
  };
  /** Something came from this side: the next time it is the other one. */
  const came = () => {
    lights.call(from);
    from = from === "left" ? "right" : "left";
    changed();
  };
  const meterStep = () => {
    if (full !== null) {
      if (++full >= (setup.lamps ? FULL + RUN : 1)) {
        full = null;
        cardComes();
      }
    } else if (isFull(game, rules)) {
      full = 0;
      if (setup.lamps) sound.notes(METER_FULL);
    } else {
      const chips = takeGift(game, dice, rules);
      if (chips) chipsCome(chips);
    }
    if (++laneSince > LANE_STAYS) nextLane();
    lights.step({
      lit: setup.lamps ? game.lit / rules.each : 0,
      full: setup.lamps && full !== null ? { steps: full, from } : null,
      lane,
    });
  };

  const step = () => {
    table.step();
    steps++;
    motion.keep(table);
    sound.hits(table.knocks);
    sinceDrop++;
    rest--;
    if (streaming && sinceDrop >= STREAM) dropOne();
    const before = game.lit;
    for (const { x } of table.through) {
      const at = lanes.findIndex((way) => x >= way.from && x < way.to);
      if (at < 0 || at !== lane) continue;
      light(game, LANE, rules);
      sound.notes(LIT_LANE);
      nextLane();
    }
    let best = 0;
    for (const { what, kind, tag, x, y, z } of table.fallen) {
      const news = fell(game, { front: what === "front", card: kind === "card", tag }, rules);
      if (news.what === "jackpot") sound.notes(JACKPOT);
      if (news.what === "won") best = Math.max(best, news.value);
      const at = drawer.onScreen([x, y, z]);
      for (const listener of noticers) listener({ news, ...at });
    }
    if (table.fallen.length > 0 || game.lit !== before) changed();
    const hz = VALUE_NOTE.get(best);
    if (hz && rest <= 0) {
      const lamp = setup.lamps && game.lit > before ? [lampNote(game.lit / rules.each)] : [];
      sound.notes([{ hz, seconds: 0.16, loud: 0.16 }, ...lamp]);
      rest = 5;
    }
    meterStep();
    stillStep();
  };

  // ---- pictures
  const FRAME = 1000 / STEPS;
  let [last, owed, frame, savedAt] = [0, 0, 0, 0];
  let discarded = false;
  const save = () => {
    if (!discarded) writeSave(game, table.save());
  };
  let size: Parameters<Play["resize"]> | null = null;
  const sharpness = createSharpness(Math.min(devicePixelRatio || 1, SHARP));
  const redo = () => {
    if (!size) return;
    const [width, height, bars] = size;
    drawer.resize({ width, height, ...bars }, sharpness.dots);
  };
  /** `part`: how far it is from the step before to the last one. */
  const draw = (part: number) =>
    drawer.draw({
      ...motion.between(part),
      slotX: slotAt(1 - part),
      // The next chip slides in when the last one is gone.
      next: sinceDrop > 5 ? (game.rack[0] ?? null) : null,
      lamps: lights.all,
    });
  const picture = (now: number) => {
    frame = requestAnimationFrame(picture);
    const took = now - last;
    last = now;
    if (sharpness.saw(took)) redo();
    owed += Math.min(took, 250);
    let ran = 0;
    while (owed >= FRAME && ran < CATCH_UP) {
      step();
      owed -= FRAME;
      ran++;
    }
    if (owed > FRAME) owed = 0;
    draw(Math.min(1, owed / FRAME));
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
    aims: !setup.sweep,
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
    stop,
    refill() {
      if (refill(game)) changed();
    },
    resize(...next) {
      size = next;
      redo();
    },
    picture() {
      // Copied right away: this canvas is empty again after its frame.
      draw(1);
      return copyOf(canvas);
    },
    state: () => ({
      ...setup,
      ...{ chips: hud.chips, worth: hud.worth, jackpot: hud.jackpot, cards: game.cards },
      // `gifts` is a part of the setup, so the blue lamps that are on have another name.
      ...{ lit: game.lit, blue: game.gifts, stops: game.stops, still: still > 0 },
      ...{ onTable: table.onTable, steps },
    }),
    discard() {
      discarded = true;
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
