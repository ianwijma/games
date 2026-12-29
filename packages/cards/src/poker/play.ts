/**
 * Shows a poker table on one page: takes every new view, lets the cards, chips and cups go there in their
 * own time, draws them, and makes the sounds. It knows no rules, and it decides nothing. How it looks and
 * what stands around it says the game.
 */
import { createDesk, createSharpness, type Made } from "@games/stage";
import { createTableDrawer, type TableScenery } from "../draw/drawer";
import type { TableLook } from "../draw/look";
import { lie, type Noise, type Pose } from "../motion/move";
import { onCard } from "../motion/shape";
import { soundOf, TUNES, type Tune } from "../sound";
import { type PokerPlaces, pokerPlaces } from "./places";
import { createPokerShow, type PokerPiece, type SeatSaid, type TableSaid } from "./show";
import { type PokerView, pokerSeat } from "./table";

/** What the screen around the table needs to know. It says only what you can see on the table. */
export interface PokerHud {
  /** Which table this is about (`momentOf`). Until it is yours, all of this is about the one before. */
  moment: string;
  /** By seat. */
  seats: Record<number, SeatSaid>;
  table: TableSaid;
  /** All that you need for the next choice lies there. */
  ready: boolean;
  /** Cards, chips or cups are still on their way. */
  moving: boolean;
  /** Your own cards lie face down, and a finger can lift them. */
  waits: boolean;
  /** You can read your own cards at this moment. */
  seen: boolean;
}

/** One name for each moment of an evening. */
export const momentOf = ({
  hand,
  step,
  phase,
  seats,
}: Pick<PokerView, "hand" | "step" | "phase"> & { seats: readonly { open: boolean }[] }): string =>
  [hand, step, phase, seats.filter((s) => s.open).length].join();

/** Where a card is on the screen. */
export interface PokerLies {
  card: number;
  /** One of your own two. */
  mine: boolean;
  corners: (readonly [x: number, y: number])[];
}

export interface PokerPlayOptions {
  look: TableLook;
  /** What stands on the table for these seats. */
  scenery(places: PokerPlaces, seats: readonly number[]): TableScenery;
  /** Your seat. Null: you only look. */
  own: number | null;
  /** Everybody at the table, you too. */
  seats: readonly number[];
  /** Nothing moves: for who does not want that. */
  calm: boolean;
  /** You lift your own cards. Else they turn over for you. */
  lift: boolean;
  /** Nobody else at the table waits, so a finger may hurry it. */
  alone: boolean;
  /** How loud, from 0 to 1. */
  volume?: number;
  /** Which chips there are at this table, the biggest first. */
  values?: readonly number[];
  /** How far a chip may lie turned, in radians. Usually any way round. */
  turns?: number;
  /** The picture is wider than it is high: see `pokerPlaces`. */
  low?: boolean;
}

export interface PokerPlay {
  readonly hud: PokerHud;
  watch(listener: () => void): () => void;
  /**
   * `slow`: the seats of computer players. They have chosen already, and take their time to show it.
   * `restored`: it lay there already, so nothing moves.
   */
  see(view: PokerView, slow: readonly number[], restored?: boolean): void;
  /** `bars`: what lies over the picture at the top and the bottom, in CSS pixels. */
  resize(width: number, height: number, bars?: { top: number; bottom: number }): void;
  /** Keeps an element at its place on the table: `pot`, `told`, or `name` with a seat. */
  label(id: string, el: HTMLElement | null): void;
  /** A finger on the table: it lifts your cards, or hurries when nobody else waits. */
  press(y: number): void;
  drag(y: number): void;
  release(): void;
  sound: { on: boolean; tap(): void };
  /** For somebody who explains the game: everything goes quicker, because you only look. */
  quick: boolean;
  /** Your own cards turn over, as if you had lifted them. */
  look(): void;
  /** These cards come up a bit, because it is about them. */
  raise(cards: readonly number[]): void;
  /** Every card that lies open, and your own two anyhow: where its corners are, in CSS pixels. */
  lies(): PokerLies[];
  /** Draws it once more, for who wants to copy the canvas right after. False: there is nothing yet. */
  again(): boolean;
  dispose(): void;
}

const KINDS: Noise[] = ["pull", "land", "turn", "chip", "felt", "slide", "sweep", "cup", "lift"];
/** How loud each kind is beside the others. */
const LEVEL: Record<Noise, number> = {
  ...{ pull: 0.3, land: 0.85, turn: 0.4, chip: 0.6, felt: 0.6, slide: 0.35, sweep: 0.3 },
  ...{ cup: 0.55, lift: 0.32 },
};
const voices = Object.fromEntries(
  KINDS.map((what): [Noise, Made] => [what, (rate, seed) => soundOf(what, rate, seed)]),
) as Record<Noise, Made>;

/** A finger that only holds lifts them so far: enough to read them. The rest is for dragging up. */
const HELD = 0.86;
/** So far (px) a finger goes up to leave them open. */
const REACH = 120;
/** From here on you can read them. */
const READS = 0.6;
/** Alone, with a finger on the table, everything goes so many times faster. */
const HURRY = 3;
/** At most so many device pixels for one of the page. */
const SHARP = 2;

/** How long a computer player seems to think, in seconds. Never by what they chose: they have no idea. */
export function thinks(seat: number, turn: number): number {
  const v = Math.sin(seat * 127.1 + turn * 311.7) * 43758.5453;
  return 0.5 + (v - Math.floor(v)) * 2.1;
}

/** It fails when there is no WebGL 2. */
export function createPokerPlay(canvas: HTMLCanvasElement, options: PokerPlayOptions): PokerPlay {
  const { own, seats, calm, lift, alone, volume, values, turns, low = false } = options;
  const places = pokerPlaces(own, seats, low);
  const drawer = createTableDrawer(canvas, options.look, options.scenery(places, seats));
  const desk = createDesk({ voices, wide: 30, ...(volume !== undefined && { volume }) });
  const chips = { ...(values && { values }), ...(turns && { turns }) };
  const show = createPokerShow(own, { lift, low, ...chips });
  const sharpness = createSharpness(Math.min(SHARP, globalThis.devicePixelRatio || 1));
  let size = { width: 1, height: 1, top: 0, bottom: 0 };

  let view: PokerView | null = null;
  let slow: readonly number[] = [];
  /** What the show has seen: computer players who still "think" have not chosen in there. */
  let shown = "";
  /** The time of the table, in seconds. */
  let clock = 1;
  let heard = clock;
  let told = true;
  const finger = { down: false, from: 0, up: 0, peek: 0 };
  const labels = new Map<string, HTMLElement>();
  const listeners = new Set<() => void>();
  const read = (): PokerHud => ({
    moment: view ? momentOf(view) : "",
    seats: Object.fromEntries(seats.map((seat) => [seat, show.seat(seat, clock)])),
    table: show.table(clock),
    ready: clock >= show.ready,
    moving: clock < show.until,
    waits: own !== null && show.waits(clock),
    seen: own !== null && (finger.peek > READS || show.seat(own, clock).cards.length === 2),
  });
  let hud = read();
  let known = "";

  // Fonts may come in after the cards were painted.
  let gone = false;
  document.fonts?.ready.then(() => !gone && drawer.repaintPieces()).catch(() => {});

  const tune = (notes: Tune) =>
    desk.notes(notes.map(([hz, after]) => ({ hz, after, seconds: 0.24, loud: 0.13 })));

  /** The table as it looks now: somebody whom the computer plays takes a moment to choose. */
  function push(restored = false) {
    if (!view) return;
    const { hand, step, phase } = view;
    const turn = hand * 10 + step * 2 + (phase === "follow" ? 1 : 0);
    const still = calm || restored;
    const table: PokerView = {
      ...view,
      seats: view.seats.map((s) => {
        const later = s.chose && slow.includes(s.seat) && !still;
        return later && clock < show.ready + thinks(s.seat, turn) ? { ...s, chose: false } : s;
      }),
    };
    const text = `${turn}.${phase}.${table.seats.map((s) => `${Number(s.chose)}${Number(s.open)}`)}`;
    if (!restored && text === shown) return;
    shown = text;
    if (still) show.rest(table, clock);
    else show.next(table, clock);
  }

  function lifts(dt: number) {
    if (!show.waits(clock)) {
      finger.peek = 0;
      return;
    }
    // Hold to look, let go and they lie down again. All the way up, and they stay open.
    const to = finger.down ? HELD + (1 - HELD) * Math.min(1, finger.up / REACH) : 0;
    finger.peek = calm ? to : finger.peek + (to - finger.peek) * Math.min(1, dt * 12);
    if (!finger.down || finger.up < REACH) return;
    show.look(clock);
    finger.down = false;
  }

  /** Everybody has seen who won: a tune when it was you. */
  function tell() {
    if (told || !view || !show.table(clock).told) return;
    told = true;
    const mine = own === null ? null : pokerSeat(view, own);
    if (mine && mine.got > mine.put) tune(mine.got > 25 * view.unit ? TUNES.natural : TUNES.won);
  }

  function put() {
    // On a small phone the names at the far side would go under the bar at the top.
    const highest = size.top > 0 ? size.top + 20 : 0;
    for (const [id, el] of labels) {
      const at =
        id === "pot"
          ? places.worth
          : id === "told"
            ? places.told
            : places.name(Number(id.slice(4)));
      const { x, y } = drawer.onScreen(at.x, at.z);
      el.style.transform = `translate(${x.toFixed(1)}px, ${Math.max(highest, y).toFixed(1)}px)`;
      if (!id.startsWith("name")) continue;
      const wide = drawer.onScreen(at.x + places.chair, at.z).x - x;
      el.style.setProperty("--chair", `${Math.max(44, wide - 3).toFixed(0)}px`);
    }
  }

  /** The cards that it is about, and how far each of them has come up by now, from 0 to 1. */
  let about: readonly number[] = [];
  const raised = new Map<number, number>();
  let quick = false;
  function raises(dt: number) {
    for (const card of about) if (!raised.has(card)) raised.set(card, 0);
    for (const [card, up] of raised) {
      const to = about.includes(card) ? 1 : 0;
      const next = calm ? to : up + (to - up) * Math.min(1, dt * 11);
      if (to === 0 && next < 0.01) raised.delete(card);
      else raised.set(card, next);
    }
  }
  /** Face up on the table: whoever looks can see which one it is. */
  const isOpen = ({ kind, face, pose }: PokerPiece) =>
    kind === "card" && face >= 0 && Math.cos(pose.roll) > 0.9 && pose.peel === 0;
  const pieces = () =>
    show.at(clock, finger.peek).map((piece) => {
      const up = raised.get(piece.face);
      if (up === undefined || !isOpen(piece)) return piece;
      const { x, y, z, size: big } = piece.pose;
      // Up is also away from you on the screen, so it comes to you as much: else it goes under a name.
      const to = { x, y: y + 1.4 * up, z: z + 1.5 * up, size: big * (1 + 0.05 * up) };
      return { ...piece, pose: { ...piece.pose, ...to } };
    });
  const corners = (pose: Pose): PokerLies["corners"] =>
    (
      [
        [-0.5, -0.5],
        [0.5, -0.5],
        [0.5, 0.5],
        [-0.5, 0.5],
      ] as const
    ).map(([u, v]) => {
      const [x, y, z] = onCard(pose, u, v, 1);
      const on = drawer.onScreen(x, z, y);
      return [on.x, on.y] as const;
    });

  const measure = () => drawer.resize(size, sharpness.dots);
  let last = performance.now();
  let frame = 0;
  const draw = (now: number) => {
    frame = requestAnimationFrame(draw);
    const took = Math.max(0, now - last);
    const dt = Math.min(0.05, took / 1000);
    last = now;
    if (!view) return;
    if (sharpness.saw(took)) measure();
    const hurries = alone && finger.down && !show.waits(clock) && clock < show.until;
    clock += dt * (hurries || quick ? HURRY : 1);
    push();
    lifts(dt);
    raises(dt);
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
    drawer.draw({ pieces: pieces(), hush: calm ? 0 : show.hush(clock) });
    put();
    news();
  };
  /** Tells the screen around it what can be seen now, when that is something else than before. */
  function news() {
    hud = read();
    const text = JSON.stringify(hud);
    if (text === known) return;
    known = text;
    for (const listener of listeners) listener();
  }
  frame = requestAnimationFrame(draw);

  return {
    get hud() {
      return hud;
    },
    watch(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    see(next, computer, restored = false) {
      const first = view === null;
      const ended = next.phase === "show" && (view?.phase !== "show" || view.hand !== next.hand);
      view = next;
      slow = computer;
      push(restored || first);
      if (restored || first) told = true;
      else if (ended) told = false;
      news();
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
      Object.assign(finger, { down: true, from: y, up: 0 });
    },
    drag(y) {
      if (finger.down) finger.up = Math.max(0, finger.from - y);
    },
    release() {
      finger.down = false;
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
    get quick() {
      return quick;
    },
    set quick(next) {
      quick = next;
    },
    look: () => show.look(clock),
    raise(cards) {
      about = [...cards];
    },
    lies() {
      if (!view) return [];
      const mine = own === null ? [] : (pokerSeat(view, own)?.cards ?? []);
      const open = pieces().filter(isOpen);
      const out = open.map(({ face, pose }) => ({
        ...{ card: face, mine: mine.includes(face), corners: corners(pose) },
      }));
      if (own === null || out.some((o) => o.mine)) return out;
      // Face down they do not say which ones they are, but they do lie there.
      const down = mine.map((card, k) => ({
        ...{ card, mine: true, corners: corners(lie(places.card(own, k))) },
      }));
      return [...out, ...down];
    },
    again() {
      if (!view) return false;
      drawer.draw({ pieces: show.at(clock) });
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
