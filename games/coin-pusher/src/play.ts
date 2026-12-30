import {
  createDrawer,
  createMotion,
  createSound,
  type Engine,
  type Note,
  type Paint,
  POSE,
  type Side,
  STEPS,
} from "@games/chip-pusher";
import { copyOf, soundStore } from "@games/react";
import {
  type Dice,
  drop,
  FLAPS,
  fell,
  type Game,
  GIFT_CARD,
  isFull,
  LANE,
  light,
  METER,
  type News,
  newGame,
  openPresent,
  type PresentName,
  refill,
  STOPS,
  TOKEN,
  TOWER,
  takeCard,
  takeGift,
  takeStop,
  takeToken,
  takeTower,
  towerDue,
  type Why,
  worth,
} from "./game";
import { createLights, FULL, RUN } from "./lights";
import { siteLook } from "./look";
import {
  type Best,
  endRun,
  newRun,
  type Push,
  pushDone,
  quotaOf,
  type Run,
  type Way,
} from "./quota";
import { beginOf, isOn, kitOf, laid, lanesOf, rulesOf, type Setup, sweepAt } from "./setup";
import { createSharpness } from "./sharpness";
import { readBest, readSave, writeBest, writeSave } from "./store";
import { PARTS, spin, takePrize, type WheelPart, wheelOf } from "./wheel";

/** Steps between two chips while the finger stays down. */
const STREAM = 10;
/** Steps that the shelf stands still after a press on Stop. */
export const STILL = 3 * STEPS;
/** Steps that the wheel turns, and that it then still stands there. And how often it goes around. */
export const TURNS = 4 * STEPS;
const STANDS = 1.5 * STEPS;
export const ROUNDS = 4;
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
  /** How many cards count for the next tower already. Null without towers. */
  tower: { cards: number; all: number } | null;
  /** The cards you won since the last full house. Null on a machine that does not show them. */
  hand: readonly number[] | null;
  /** Are the gaps at the sides closed? */
  flaps: boolean;
  /** The wheel, while it is there: where it stops, and which turn this is. */
  wheel: { parts: readonly WheelPart[]; to: number; turn: number } | null;
  /** No chips left: the button gives new ones. Not in a quota game. */
  empty: boolean;
  /** The round of a quota game, and the furthest you ever came. Null in the endless one. */
  run: (Run & { quota: number; best: Best | null; record: boolean }) | null;
}

/**
 * What is not about one thing that fell: a tower of so many chips, a present that is open, a wheel that stands
 * still, a whole push.
 */
export type More =
  | { what: "tower"; why: Why | "begin"; chips: number }
  | { what: "present"; name: PresentName }
  | { what: "wheel"; part: WheelPart }
  | ({ what: "push" } & Push);

/** Something to show where it happened. */
export interface Notice {
  news: News | More;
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
const CARD_WON = tune([988, 1319, 1568], 0.08, 0.28, 0.26);
/** The machine rumbles while a tower comes up, and then it is there. */
const TOWER_COMES = tune([98, 104, 110, 117, 123, 131, 139, 147], 0.22, 0.3, 0.4);
const TOWER_STANDS = tune([784, 1047, 1319, 1568], 0.1, 0.4, 0.3);
const PRESENT_OPENS = tune([1047, 1175, 1319, 1568, 2093], 0.06, 0.3, 0.26);
/** A big push, a new round, and the end. */
const COMBO = tune([659, 880, 1319], 0.07, 0.25, 0.26);
const ROUND = tune([784, 988, 1175, 1568, 1175, 1568], 0.1, 0.35, 0.32);
const OVER = tune([523, 440, 349, 262], 0.2, 0.45, 0.3);
/** A duck, more or less. */
const QUACK = tune([622, 466, 622, 440], 0.13, 0.1, 0.35);
/** The brake of the shelf, and when it lets go. */
const BRAKE = tune([196, 147], 0.05, 0.12, 0.4);
const LET_GO = tune([147, 196], 0.05, 0.1, 0.25);
const TOKEN_WON = tune([1319, 1568, 1976, 2637], 0.07, 0.35, 0.3);
/** The boards at the sides slide out, and back. */
const FLAPS_CLOSE = tune([165, 220, 294], 0.08, 0.15, 0.35);
const FLAPS_OPEN = tune([294, 220, 165], 0.08, 0.15, 0.25);
/** A click for every part of the wheel that goes by, slower and slower as it turns (`Wheel.tsx`). */
const CLICKS: Note[] = Array.from({ length: ROUNDS * PARTS }, (_, i) => ({
  hz: 1400,
  after: (1 - (1 - (i + 0.5) / (ROUNDS * PARTS)) ** (1 / 3)) * (TURNS / STEPS),
  seconds: 0.04,
  loud: 0.12,
}));
const WHEEL_STANDS = tune([1047, 1319, 1568], 0.08, 0.35, 0.28);
/** Every lamp sounds a little higher than the one before, so you hear how far it is. */
const lampNote = (lit: number): Note => ({ hz: 440 * 2 ** (lit / 16), seconds: 0.1, loud: 0.1 });

/** One player at one table: runs the physics, the rules, the picture and the sound. */
export function startPlay(
  canvas: HTMLCanvasElement,
  engine: Engine,
  cardBack: Paint,
  setup: Setup,
  way: Way = "endless",
): Play {
  const kit = kitOf(setup);
  const rules = rulesOf(setup);
  const saved = readSave(way);
  // `setup` is the one of the save. What lies there also loads on a machine that got other parts since.
  const kept = saved && engine.load(saved.table, { kit });
  const begin = beginOf(setup);
  const fresh = newGame(dice, rules, begin);
  if (way === "quota") fresh.game.run = newRun();
  const game: Game = saved && kept ? saved.game : fresh.game;
  const { chips, cards } = fresh.table;
  const table =
    kept ?? engine.openPlayed({ seed: dice(2 ** 32), chips, cards: laid(setup, cards), kit });
  const { facts } = table;
  const drawer = createDrawer(
    canvas,
    siteLook({ setup, jackpot: () => worth(game.pot), hand: () => game.hand, cardBack }),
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
  // Also when this game was saved while it stood still. Only a tower that comes up makes it wait.
  table.moving = !table.rising;
  // A save of the table does not know this.
  table.flaps = game.flaps > 0;

  const parts = wheelOf(rules);
  /** The wheel that is there now, and for how many steps already. */
  let wheel: Hud["wheel"] = null;
  let turning = 0;

  // ---- what the page knows
  const watchers = new Set<() => void>();
  const noticers = new Set<(notice: Notice) => void>();
  let best = readBest();
  let record = false;
  const read = (): Hud => ({
    chips: game.rack.length,
    worth: worth(game.rack),
    cards: game.cards,
    jackpot: worth(game.pot),
    lamps: setup.lamps ? { lit: Math.floor(game.lit / rules.each), all: METER } : null,
    stops: setup.stop ? { left: game.stops, all: STOPS, still: still > 0 } : null,
    tower: rules.towers ? { cards: Math.min(TOWER.cards, game.toTower), all: TOWER.cards } : null,
    hand: isOn(setup, "hand") ? [...game.hand] : null,
    flaps: game.flaps > 0,
    wheel,
    empty: game.rack.length === 0,
    run: game.run && { ...game.run, quota: quotaOf(game.run.round), best, record },
  });
  let hud = read();
  const changed = () => {
    const before = hud;
    hud = read();
    if (hud.jackpot !== before.jackpot) drawer.repaint("jackpot");
    if (hud.hand && hud.hand.length !== before.hand?.length) drawer.repaint("hand");
    for (const listener of watchers) listener();
  };
  const tell = (news: Notice["news"], at: Parameters<typeof drawer.onScreen>[0]) => {
    const place = drawer.onScreen(at);
    for (const listener of noticers) listener({ news, ...place });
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
    // Not while a tower comes: the shelf stands still already, and a stop would be wasted.
    if (!setup.stop || still > 0 || table.rising || !takeStop(game)) return;
    still = STILL;
    table.moving = false;
    sound.notes(BRAKE);
    changed();
  };
  const stillStep = () => {
    if (still === 0 || --still > 0) return;
    table.moving = !table.rising;
    sound.notes(LET_GO);
    changed();
  };

  // ---- the tower
  /** Chips that went over the front since the shelf was all the way back. */
  let pushed = 0;
  /** A tower that waits until there is room for it. */
  let due: Why | "begin" | null = !kept && begin === "tower" ? "begin" : null;
  let rose = table.rising;
  /** Does one still stand there? Chips that lie on each other by themselves never get this high. */
  const stands = () => {
    const { lift, chip } = facts;
    if (!lift) return false;
    const poses = table.poses();
    let high = 0;
    for (let i = 0; i < poses.length; i += POSE) {
      const [x, y, z, , , , , kind] = poses.subarray(i, i + POSE) as unknown as number[];
      const far = Math.hypot((x as number) - lift.x, (z as number) - lift.z);
      if ((kind as number) >= 0 && far < 4 && (y as number) > chip.height * 11) high++;
    }
    return high > 6;
  };
  const tower = () => {
    if (due === null || table.rising || stands()) return;
    const tags = takeTower(game, due, dice);
    if (!table.raise({ tags, top: { kind: 0, tag: 0 } })) return;
    table.moving = false;
    sound.notes(TOWER_COMES);
    const { lift } = facts;
    if (lift) tell({ what: "tower", why: due, chips: tags.length }, [lift.x, 4, lift.z]);
    due = null;
    changed();
  };
  // ---- the rounds of a quota game
  /** The chips of this push: all of them, also what a tower pushed off. And pushes in a row with none. */
  let combo: number[] = [];
  let calm = 0;
  const countPush = () => {
    const push = pushDone(game, combo, dice);
    // Not over yet while there is still something to come.
    const more = combo.length > 0 || game.spins.length > 0 || game.owed.length > 0;
    calm = more ? 0 : calm + 1;
    combo = [];
    if (push) {
      if (push.round !== null) sound.notes(ROUND);
      else if (push.times > 1) sound.notes(COMBO);
      tell({ what: "push", ...push }, [0, 0, facts.front]);
      changed();
    }
    // The furthest is kept in every push: whoever leaves in the middle came as far as that.
    if (game.run && writeBest(game.run)) {
      record = best !== null;
      best = { round: game.run.round, points: game.run.points };
    }
    if (endRun(game, calm)) {
      sound.notes(OVER);
      changed();
    }
  };

  /** The shelf is all the way back: what fell since the last time fell in one push. */
  const pushEnds = () => {
    countPush();
    due ??= towerDue(game, pushed, rules);
    pushed = 0;
    tower();
  };
  const towerStep = () => {
    // What a tower pushes over the edge is yours, but it is no push of the shelf: a tower would call the next.
    if (table.rising || rose) pushed = 0;
    if (rose && !table.rising) {
      table.moving = still === 0;
      sound.notes(TOWER_STANDS);
    }
    rose = table.rising;
  };
  const present = (front: boolean, at: Parameters<typeof drawer.onScreen>[0]) => {
    if (!front) return;
    const { name, rain } = openPresent(game, dice, rules);
    sound.notes(name === "A rubber duck" ? QUACK : PRESENT_OPENS);
    closeFlaps();
    if (rain.length > 0) table.rain(rain);
    tell({ what: "present", name }, at);
  };

  // ---- the side flaps
  /** When a prize said so. */
  const closeFlaps = () => {
    if (game.flaps === 0 || table.flaps) return;
    table.flaps = true;
    sound.notes(FLAPS_CLOSE);
  };
  const flapsStep = () => {
    if (game.flaps === 0 || --game.flaps > 0) return;
    table.flaps = false;
    sound.notes(FLAPS_OPEN);
    changed();
  };

  // ---- the wheel
  const wheelStep = () => {
    const to = game.spins[0];
    if (!wheel) {
      if (to === undefined) return;
      wheel = { parts, to, turn: steps };
      turning = 0;
      sound.notes(CLICKS);
      changed();
    }
    turning++;
    if (turning === TURNS) {
      const prize = takePrize(game, dice, rules);
      if (!prize) return;
      sound.notes(WHEEL_STANDS);
      if (prize.rain.length > 0) table.rain(prize.rain);
      if (prize.part.what === "token") tokenComes();
      closeFlaps();
      tell({ what: "wheel", part: prize.part }, [0, 0, facts.front]);
      changed();
    } else if (turning >= TURNS + STANDS) {
      wheel = null;
      changed();
    }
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
    const tag = takeCard(game, dice, rules);
    // You always see that it is a gift card.
    const faceDown = tag !== GIFT_CARD && Math.random() < 0.3;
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
    // The last one is gone: a new one comes along.
    if (takeToken(game, rules)) tokenComes();
  };
  const throwIn = (tags: readonly number[]) => {
    if (!setup.dispensers) table.rain(tags);
    else for (const tag of tags) table.dispense({ from, kind: "chip", tag });
    came();
  };
  const tokenComes = () => throwIn([TOKEN]);
  const chipsCome = (tags: readonly number[]) => {
    if (setup.lamps) sound.notes(BLUE_LAMP);
    if (tags.length === 0) return changed();
    throwIn(tags);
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
      cards: rules.towers ? game.toTower : 0,
      flaps: game.flaps / FLAPS,
    });
  };
  // On a new table there is one from the start.
  if (!kept && game.tokens > 0) tokenComes();

  const step = () => {
    const shelfWas = table.shelfZ;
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
    let loudest = 0;
    for (const { what, kind, tag, x, y, z } of table.fallen) {
      const front = what === "front";
      if (typeof kind === "number") {
        present(front, [x, y, z]);
        continue;
      }
      const news = fell(game, { front, card: kind === "card", tag }, rules);
      if (news.what === "jackpot") sound.notes(JACKPOT);
      if (news.what === "card" || news.what === "gift") sound.notes(CARD_WON);
      if (news.what === "gift") spin(game, dice);
      if (news.what === "token") sound.notes(TOKEN_WON);
      if (news.what === "won") {
        loudest = Math.max(loudest, news.value);
        pushed++;
        combo.push(tag);
      }
      tell(news, [x, y, z]);
    }
    const back = facts.rest + 0.02;
    if (shelfWas > back && table.shelfZ <= back) pushEnds();
    towerStep();
    if (table.fallen.length > 0 || game.lit !== before) changed();
    const hz = VALUE_NOTE.get(loudest);
    if (hz && rest <= 0) {
      const lamp = setup.lamps && game.lit > before ? [lampNote(game.lit / rules.each)] : [];
      sound.notes([{ hz, seconds: 0.16, loud: 0.16 }, ...lamp]);
      rest = 5;
    }
    meterStep();
    wheelStep();
    flapsStep();
    stillStep();
  };

  // ---- pictures
  const FRAME = 1000 / STEPS;
  let [last, owed, frame, savedAt] = [0, 0, 0, 0];
  let discarded = false;
  const save = () => {
    if (!discarded) writeSave(way, { game, table: table.save(), setup });
  };
  let size: Parameters<Play["resize"]> | null = null;
  const sharpness = createSharpness(Math.min(devicePixelRatio || 1, SHARP));
  const redo = () => {
    if (!size) return;
    const [width, height, bars] = size;
    drawer.resize({ width, height, ...bars }, sharpness.dots);
  };
  /** `part`: how far it is from the step before to the last one. */
  const draw = (part: number) => {
    // The next chip slides in when the last one is gone.
    const next = sinceDrop > 5 ? (game.rack[0] ?? null) : null;
    drawer.draw({
      ...motion.between(part),
      slotX: slotAt(1 - part),
      next,
      nextSize: next === null ? 0 : kit.chips?.of(next),
      lamps: lights.all,
    });
  };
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
      // In a quota game no chips is the end.
      if (game.run === null && refill(game)) changed();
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
      ...{ way, round: game.run?.round ?? 0, points: game.run?.points ?? 0 },
      ...{ chips: hud.chips, worth: hud.worth, jackpot: hud.jackpot, cards: game.cards },
      // `gifts` is a part of the setup, so the blue lamps that are on have another name.
      ...{ lit: game.lit, blue: game.gifts, stops: game.stops, still: still > 0 },
      ...{ toTower: game.toTower, won: game.hand.join(" "), rising: table.rising },
      // `hand`, `token` and `flaps` are parts of the setup as well.
      ...{ tokens: game.tokens, owed: game.owed.join(" "), spins: game.spins.join(" ") },
      ...{ closed: game.flaps },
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
