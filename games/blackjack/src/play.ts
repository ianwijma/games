/**
 * Shows an evening on one page: takes every new view, lets the cards and chips go there in their own
 * time, and makes the sounds. It knows no rules, and it decides nothing.
 */
import {
  countOf,
  createShow,
  createTableDrawer,
  DEALER,
  gotOf,
  handId,
  type Noise,
  placesFor,
  putOf,
  type Said,
  seatOf,
  soundOf,
  TUNES,
  type Tune,
} from "@games/cards";
import { copyOf } from "@games/react";
import { createDesk, type Made, type Paint } from "@games/stage";
import { rulesOf, type View } from "./game";
import { bankPieces, scenery, siteLook } from "./look";

/** What the screen around the table needs to know. It says only what you can see on the table. */
export interface Hud {
  dealer: Said;
  /** By `handId`. */
  hands: Record<string, Said>;
  /** Cards or chips are still on their way. */
  moving: boolean;
  /** Your cards and that of the dealer lie there: you can choose. */
  ready: boolean;
  /** This round has an outcome, and you have seen it. */
  told: boolean;
  /** The chips in the tray, as far as you have seen it. */
  tray: number;
  /** The dealer turns over a card that a lot hangs on: a finger can do it too. */
  turning: boolean;
}

export interface Play {
  readonly hud: Hud;
  watch(listener: () => void): () => void;
  /** `restored`: it lay there already, so nothing moves. */
  see(view: View, restored?: boolean): void;
  resize(width: number, height: number, bars: { top: number; bottom: number }): void;
  /** Keeps an element at its place on the table: `dealer`, a `handId`, or `name` with a seat. */
  label(id: string, el: HTMLElement | null): void;
  /** A finger on the table: it turns the card that the dealer holds, or hurries when nobody waits. */
  press(y: number): void;
  drag(y: number): void;
  release(): void;
  sound: { on: boolean; tap(): void };
  /** For somebody who tells us what is wrong. */
  picture(): HTMLCanvasElement | null;
  dispose(): void;
}

const KINDS: Noise[] = ["pull", "land", "turn", "chip", "felt", "slide", "sweep"];
/** How loud each kind is beside the others. */
const LEVEL: Record<Noise, number> = {
  ...{ pull: 0.3, land: 0.85, turn: 0.4, chip: 0.6, felt: 0.6, slide: 0.35, sweep: 0.3 },
  // There are no cups on this table: those are for poker.
  ...{ cup: 0, lift: 0 },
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
const SHARP = 2;

export function createPlay(
  canvas: HTMLCanvasElement,
  options: { cardBack: Paint; own: number; seats: readonly number[]; calm: boolean },
): Play {
  const { own, seats, calm } = options;
  const places = placesFor(own < 0 ? null : own, seats);
  const drawer = createTableDrawer(
    canvas,
    siteLook(options.cardBack),
    scenery(places, own < 0 ? null : own, seats),
  );
  const desk = createDesk({ voices, wide: 30 });
  const show = createShow(own < 0 ? null : own);

  let view: View | null = null;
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
    ...{ dealer: nobody, hands: {}, moving: false, ready: false, told: true, tray: 0 },
    turning: false,
  };
  let known = "";

  // Fonts may come in after the cards were painted.
  let gone = false;
  document.fonts?.ready.then(() => !gone && drawer.repaintPieces()).catch(() => {});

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
    for (const { seat, hands: all } of view?.table.seats ?? []) {
      for (const n of all.keys()) hands[handId(seat, n)] = said(handId(seat, n));
    }
    const dealer = said(DEALER);
    const mine = view ? seatOf(view.table, own) : null;
    const lies = (mine?.hands ?? []).every(
      (hand, n) => (hands[handId(own, n)]?.cards.length ?? 0) >= hand.cards.length,
    );
    return {
      ...{ dealer, hands, tray, told, moving: clock < show.until },
      ready: view?.table.phase === "turn" && dealer.cards.length > 0 && lies,
      turning: !calm && show.turning(clock) !== null,
    };
  };

  /** The dealer has shown it all: what does that mean for you? */
  function tell() {
    if (told || !view || view.table.phase !== "paid") return;
    const { table } = view;
    if (show.said(DEALER, clock).cards.length < table.dealer.length) return;
    const all = table.seats.filter((s) => s.hands.length > 0);
    const seen = all.every((s) =>
      s.hands.every((_, n) => show.said(handId(s.seat, n), clock).outcome !== null),
    );
    if (!seen) return;
    told = true;
    tray = view.tray;
    const mine = seatOf(table, own);
    if (!mine || mine.hands.length === 0 || gotOf(mine) <= putOf(mine)) return;
    const over = countOf(table.dealer).sum > 21;
    const together = over && seats.length > 1 && all.every((s) => gotOf(s) > putOf(s));
    if (mine.hands.some((h) => h.outcome === "natural") || view.stage !== "play") {
      tune(TUNES.natural);
    } else tune(together ? TUNES.together : TUNES.won);
  }

  function put() {
    // On the lower left corner of the first card, where nothing is printed.
    const dealer = places.dealer(0, Math.max(2, show.said(DEALER, clock).cards.length));
    for (const [id, el] of labels) {
      const big = dealer.size ?? 1;
      let [x, z] = [dealer.x - 2.4 * big, dealer.z + 4.1 * big];
      if (id.startsWith("name")) {
        const at = places.bet(Number(id.slice(4)), 0, 1);
        [x, z] = [at.x, at.z + 2.3];
      } else if (id !== DEALER) {
        const [seat = 0, hand = 0] = id.split(".").map(Number);
        const many = Math.max(1, view ? (seatOf(view.table, seat)?.hands.length ?? 1) : 1);
        const cards = Math.max(2, show.said(id, clock).cards.length);
        const spot = places.card(seat, hand, many, 0, seat === own ? cards : 1);
        const size = spot.size ?? 1;
        // Yours stands at the corner of your cards, so it never lies on your chips.
        x = spot.x - (seat === own ? 2.2 * size : 0);
        z = spot.z - (seat === own ? 5.3 : 5.4) * size;
      }
      const at = drawer.onScreen(x, z);
      el.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px)`;
    }
  }

  let last = performance.now();
  let frame = 0;
  const draw = (now: number) => {
    frame = requestAnimationFrame(draw);
    const dt = Math.min(0.05, Math.max(0, now - last) / 1000);
    last = now;
    if (!view) return;
    tick(dt);
    desk.hits((room) =>
      show
        .heard(heard, clock)
        .slice(0, room)
        .map(({ what, loud, pitch, x }) => ({
          ...{ what, x, loud: loud * LEVEL[what] },
          ...(pitch !== undefined && { pitch }),
        })),
    );
    heard = clock;
    tell();
    // The stacks get lower in steps, as fast as the chips go.
    const part = view.bank > 0 ? tray / view.bank : 0;
    bank += (part - bank) * Math.min(1, dt * 9);
    if (Math.abs(part - bank) < 0.004) bank = part;
    const pieces = [...bankPieces(bank), ...show.at(clock)];
    drawer.draw({ pieces, hush: calm ? 0 : show.hush(clock) });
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
      const rules = rulesOf(next);
      const before = view;
      view = next;
      const fresh = next.table.phase === "paid" && next.table.round !== before?.table.round;
      const ended = next.table.phase === "paid" && before?.table.phase !== "paid";
      if (restored || calm || !before) {
        show.rest(next.table, clock, rules);
        tray = next.tray;
        told = true;
        if (restored || !before) bank = next.bank > 0 ? tray / next.bank : 0;
        return;
      }
      show.next(next.table, clock, rules);
      if (ended || fresh) told = false;
      else if (next.table.phase !== "paid") {
        // The next round, or another dealer: then nothing of the last one is still to be told.
        tray = next.tray;
        told = true;
      }
    },
    resize(width, height, bars) {
      drawer.resize({ width, height, ...bars }, Math.min(SHARP, devicePixelRatio || 1));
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
    picture() {
      if (!view) return null;
      // What a graphics card drew is gone after the picture: so draw it again, and copy it at once.
      drawer.draw({ pieces: [...bankPieces(bank), ...show.at(clock)] });
      return copyOf(canvas);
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
