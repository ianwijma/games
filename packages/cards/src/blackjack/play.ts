/**
 * Shows a table of blackjack on one page: takes every new view, lets the cards and chips go there in
 * their own time, draws them, and makes the sounds. It knows no money but what lies there, and it
 * decides nothing. How it looks and what stands around it says the game.
 */
import { createDesk, createSharpness, type Made } from "@games/stage";
import { createTableDrawer, type TableScenery } from "../draw/drawer";
import type { TableLook } from "../draw/look";
import { CHIP } from "../motion/chip";
import type { Noise } from "../motion/move";
import { soundOf, TUNES, type Tune } from "../sound";
import { countOf } from "./count";
import { type Layout, type Places, placesFor } from "./places";
import { createShow, DEALER, handId, type Said, type Shown, type Shows } from "./show";
import { gotOf, type Phase, putOf, seatOf, type TableView } from "./table";

/** What the screen around the table needs to know. It says only what you can see on the table. */
export interface Hud {
  /**
   * What the rest of this is about. A new view is on the page a moment before the table knows of it: ask `hasSeen`
   * before you tell how a round ended.
   */
  round: number;
  phase: Phase;
  dealer: Said;
  /** By `handId`. */
  hands: Record<string, Said>;
  /** Cards or chips are still on their way. */
  moving: boolean;
  /** Your cards and that of the dealer lie there: you can choose. */
  ready: boolean;
  /** This round has an outcome, and you have seen it. */
  told: boolean;
  /** The chips in the tray of the dealer, as far as you have seen it. */
  tray: number;
  /** The dealer turns over a card that a lot hangs on: a finger can do it too. */
  turning: boolean;
}

/**
 * How far the end of a round was shown. `told`: the outcome lies there to be read. `settled`: nothing moves
 * any more, and the chips are where they belong. Before the end of a round it is only about what moves.
 */
export function hasSeen(
  hud: Pick<Hud, "round" | "phase" | "told" | "moving"> | null,
  { round, phase }: Pick<TableView, "round" | "phase">,
): { told: boolean; settled: boolean } {
  if (!hud) return { told: false, settled: false };
  if (phase !== "paid") return { told: false, settled: !hud.moving };
  const knows = hud.phase === "paid" && hud.round === round;
  return { told: knows && hud.told, settled: knows && hud.told && !hud.moving };
}

/** How it stands now. */
export interface Stands {
  table: TableView;
  rules: Shows;
  /** What the dealer has left, and what they began with. */
  tray: number;
  bank: number;
  /** Something ends with this round, such as the bank: then a win sounds bigger. */
  ends?: boolean;
}

export interface PlayOptions {
  look: TableLook;
  /** Which table it is, so where everything lies. Default: the narrow one of a small screen. */
  layout?: Layout;
  /** What stands on the table for these seats. */
  scenery(places: Places, own: number | null, seats: readonly number[]): TableScenery;
  /** The chips in front of the dealer, for the part that is left of them, from 0 to 1. */
  bank?(part: number): Shown[];
  /** Your seat. Null: you only look. */
  own: number | null;
  /** Everybody at the table, you too. */
  seats: readonly number[];
  /** Nothing moves: for who does not want that. */
  calm: boolean;
  /** How loud, from 0 to 1. */
  volume?: number;
  /** Which chips there are at this table, the biggest first. */
  values?: readonly number[];
  /** How far a chip may lie turned, in radians. Usually any way round. */
  turns?: number;
  /** The label of the dealer stands beside the cards: in a low picture friends come too close to their corner. */
  beside?: boolean;
}

export interface Play {
  readonly hud: Hud;
  watch(listener: () => void): () => void;
  /** `restored`: it lay there already, so nothing moves. */
  see(next: Stands, restored?: boolean): void;
  resize(width: number, height: number, bars?: { top: number; bottom: number }): void;
  /**
   * Keeps an element at its place on the table: `dealer`, `hidden`, a `handId`, `bet` with a `handId` (right beside
   * those chips), or `name` with a seat.
   */
  label(id: string, el: HTMLElement | null): void;
  /** A finger on the table: it turns the card that the dealer holds, or hurries when nobody waits. */
  press(y: number): void;
  drag(y: number): void;
  release(): void;
  sound: { on: boolean; tap(): void };
  /** Paints a sign of the scenery again, because what it says has changed. */
  repaint(sign: string): void;
  /** Draws it once more, for who wants to copy the canvas right after. False: there is nothing yet. */
  again(): boolean;
  dispose(): void;
}

/** The place of the hidden card, for a label. */
export const HIDDEN_CARD = "hidden";

const KINDS: Noise[] = ["pull", "land", "turn", "chip", "felt", "slide", "sweep"];
/** How loud each kind is beside the others. What is not in here is of another game. */
const LEVEL: Partial<Record<Noise, number>> = {
  ...{ pull: 0.3, land: 0.85, turn: 0.4, chip: 0.6, felt: 0.6, slide: 0.35, sweep: 0.3 },
};
const voices = Object.fromEntries(
  KINDS.map((what): [Noise, Made] => [what, (rate, seed) => soundOf(what, rate, seed)]),
) as Record<Noise, Made>;

/** The part of the time in which a tense card shows only its edge. After that it falls by itself. */
const EDGE = 0.69;
/** So far (px) a finger goes to turn it over. */
const REACH = 170;
/** Alone, with a finger on the table, everything goes so many times faster. */
const HURRY = 3;
/** At most so many device pixels for one of the page. */
const SHARP = 2;

/** It fails when there is no WebGL 2. */
export function createPlay(canvas: HTMLCanvasElement, options: PlayOptions): Play {
  const { own, seats, calm, look, scenery, bank: bankPieces = () => [] } = options;
  const { layout = placesFor } = options;
  const places = layout(own, seats);
  const drawer = createTableDrawer(canvas, look, scenery(places, own, seats));
  const { volume, values, turns } = options;
  const desk = createDesk({ voices, wide: 30, ...(volume !== undefined && { volume }) });
  const show = createShow(own, values, turns, layout);
  const sharpness = createSharpness(Math.min(SHARP, globalThis.devicePixelRatio || 1));
  let size = { width: 1, height: 1, top: 0, bottom: 0 };

  let now: Stands | null = null;
  /** The time of the table, in seconds. It can stand still under a finger, or go faster. */
  let clock = 1;
  let heard = clock;
  let tray = 0;
  let told = true;
  let bank = 1;
  const finger = { down: false, holds: false, from: 0, part: 0 };
  const labels = new Map<string, HTMLElement>();
  const listeners = new Set<() => void>();
  const nobody: Said = { cards: [], outcome: null };
  let hud: Hud = {
    ...{ round: -1, phase: "bet", dealer: nobody, hands: {}, tray: 0 },
    ...{ moving: false, ready: false, told: true, turning: false },
  };
  let known = "";

  // Fonts may come in after the cards were painted.
  let gone = false;
  document.fonts?.ready.then(() => !gone && drawer.repaintPieces()).catch(() => {});

  const mineIn = (table: TableView) => (own === null ? null : seatOf(table, own));
  const tune = (notes: Tune) =>
    desk.notes(notes.map(([hz, after]) => ({ hz, after, seconds: 0.24, loud: 0.13 })));

  /** Lets time go by. A finger that holds a tense card is its clock. */
  function tick(dt: number) {
    const turning = calm ? null : show.turning(clock);
    if (!turning) {
      finger.part = 0;
      finger.holds = false;
      const hurries = finger.down && seats.length === 1 && clock < show.until;
      clock += dt * (hurries ? HURRY : 1);
      return;
    }
    const edge = (turning.until - turning.at) * EDGE;
    const went = clock - turning.at;
    if (!finger.holds || went >= edge) {
      clock += dt;
      return;
    }
    clock = Math.max(turning.at + 0.001, turning.at + Math.min(1, finger.part) * edge);
  }

  const read = (): Hud => {
    const said = (id: string) => show.said(id, clock);
    const hands: Record<string, Said> = {};
    for (const { seat, hands: all } of now?.table.seats ?? []) {
      for (const n of all.keys()) hands[handId(seat, n)] = said(handId(seat, n));
    }
    const dealer = said(DEALER);
    const mine = now && mineIn(now.table);
    const lies = (mine?.hands ?? []).every(
      (hand, n) => (hands[handId(own ?? -1, n)]?.cards.length ?? 0) >= hand.cards.length,
    );
    return {
      ...{ round: now?.table.round ?? -1, phase: now?.table.phase ?? "bet" },
      ...{ dealer, hands, tray, told, moving: clock < show.until },
      ready: now?.table.phase === "turn" && dealer.cards.length > 0 && lies,
      turning: !calm && show.turning(clock) !== null,
    };
  };

  /** The dealer has shown it all: what does that mean for you? */
  function tell() {
    if (told || !now || now.table.phase !== "paid") return;
    const { table } = now;
    if (show.said(DEALER, clock).cards.length < table.dealer.length) return;
    const all = table.seats.filter((s) => s.hands.length > 0);
    const seen = all.every((s) =>
      s.hands.every((_, n) => show.said(handId(s.seat, n), clock).outcome !== null),
    );
    if (!seen) return;
    told = true;
    tray = now.tray;
    const mine = mineIn(table);
    if (!mine || mine.hands.length === 0 || gotOf(mine) <= putOf(mine)) return;
    const over = countOf(table.dealer).sum > 21;
    const together = over && seats.length > 1 && all.every((s) => gotOf(s) > putOf(s));
    if (mine.hands.some((h) => h.outcome === "natural") || now.ends) tune(TUNES.natural);
    else tune(together ? TUNES.together : TUNES.won);
  }

  /** Where on the table a label belongs. */
  function spotOf(id: string): [x: number, z: number] {
    const cards = Math.max(2, show.said(DEALER, clock).cards.length);
    if (id === DEALER) {
      const { x, z, size: big = 1 } = places.dealer(0, cards);
      // On the lower left corner of the first card nothing is printed.
      return options.beside ? [x - 3.2 * big - 2.6, z] : [x - 2.4 * big, z + 4.1 * big];
    }
    if (id === HIDDEN_CARD) {
      const { x, z } = places.dealer(1, cards);
      return [x, z];
    }
    if (id.startsWith("name")) {
      const seat = Number(id.slice(4));
      const own = places.name?.(seat);
      if (own) return [own.x, own.z];
      const { x, z } = places.bet(seat, 0, 1);
      return [x, z + 2.3];
    }
    const chips = id.startsWith("bet");
    const [seat = 0, hand = 0] = (chips ? id.slice(3) : id).split(".").map(Number);
    const many = Math.max(1, now ? (seatOf(now.table, seat)?.hands.length ?? 1) : 1);
    if (chips) {
      const { x, z, size: big = 1 } = places.bet(seat, hand, many);
      return [x + CHIP.radius * big + 0.7, z];
    }
    const lie = Math.max(2, show.said(id, clock).cards.length);
    const mine = seat === own;
    const sum = mine ? null : places.sum?.(seat, hand, many);
    if (sum) return [sum.x, sum.z];
    const { x, z, size: big = 1 } = places.card(seat, hand, many, 0, mine ? lie : 1);
    // Yours stands at the corner of your cards, so it never lies on your chips.
    return mine ? [x - 2.2 * big, z - 5.3 * big] : [x, z - 5.4 * big];
  }
  function put() {
    for (const [id, el] of labels) {
      const at = drawer.onScreen(...spotOf(id));
      el.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px)`;
    }
  }

  const measure = () => drawer.resize(size, sharpness.dots);
  const scene = () => [...bankPieces(bank), ...show.at(clock)];
  let last = performance.now();
  let frame = 0;
  const draw = (time: number) => {
    frame = requestAnimationFrame(draw);
    const took = Math.max(0, time - last);
    const dt = Math.min(0.05, took / 1000);
    last = time;
    if (!now) return;
    if (sharpness.saw(took)) measure();
    tick(dt);
    desk.hits((room) =>
      show
        .heard(heard, clock)
        .slice(0, room)
        .map(({ what, loud, pitch, x }) => ({
          ...{ what, x, loud: loud * (LEVEL[what] ?? 0) },
          ...(pitch !== undefined && { pitch }),
        })),
    );
    heard = clock;
    tell();
    // The stacks get lower in steps, as fast as the chips go.
    const part = now.bank > 0 ? tray / now.bank : 0;
    bank += (part - bank) * Math.min(1, dt * 9);
    if (Math.abs(part - bank) < 0.004) bank = part;
    drawer.draw({ pieces: scene(), hush: calm ? 0 : show.hush(clock) });
    put();
    hud = read();
    const text = JSON.stringify(hud);
    if (text === known) return;
    known = text;
    for (const listener of listeners) listener();
  };
  frame = requestAnimationFrame(draw);

  return {
    get hud() {
      return hud;
    },
    watch(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    see(next, restored = false) {
      const before = now;
      now = next;
      const { table, rules } = next;
      const fresh = table.phase === "paid" && table.round !== before?.table.round;
      const ended = table.phase === "paid" && before?.table.phase !== "paid";
      if (restored || calm || !before) {
        show.rest(table, clock, rules);
        tray = next.tray;
        told = true;
        if (restored || !before) bank = next.bank > 0 ? tray / next.bank : 0;
        return;
      }
      show.next(table, clock, rules);
      if (ended || fresh) told = false;
      else if (table.phase !== "paid") {
        // The next round, or another dealer: then nothing of the last one is still to be told.
        tray = next.tray;
        told = true;
      }
    },
    resize(width, height, { top, bottom } = { top: 0, bottom: 0 }) {
      size = { width, height, top, bottom };
      measure();
    },
    label(id, el) {
      if (el) labels.set(id, el);
      else labels.delete(id);
    },
    press(y) {
      finger.down = true;
      const turning = calm ? null : show.turning(clock);
      if (!turning) return;
      const edge = (turning.until - turning.at) * EDGE;
      // It goes on from where the dealer had it.
      finger.part = Math.min(1, (clock - turning.at) / edge);
      finger.from = y + finger.part * REACH;
      finger.holds = finger.part < 1;
    },
    drag(y) {
      if (finger.holds) finger.part = Math.max(0, (finger.from - y) / REACH);
    },
    release() {
      // The dealer goes on with it.
      Object.assign(finger, { down: false, holds: false });
    },
    sound: {
      get on() {
        return desk.on;
      },
      set on(next) {
        desk.on = next;
      },
      tap: () => desk.tap(),
    },
    repaint: drawer.repaint,
    again() {
      if (!now) return false;
      drawer.draw({ pieces: scene() });
      return true;
    },
    dispose() {
      gone = true;
      cancelAnimationFrame(frame);
      listeners.clear();
      labels.clear();
      desk.dispose();
      drawer.dispose();
    },
  };
}
