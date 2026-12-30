/**
 * Shows an evening on one page: the table, the card in a hand, and all the sounds. It takes every new view, and lets the
 * cards and chips go there in their own time. What is around it on the page may only believe `hud`: that never says what
 * the cards on this page have not shown yet.
 */
import {
  afterEdges,
  CARD,
  createHeld,
  createTableDrawer,
  createTableShow,
  type Edges,
  type HeldStage,
  HIDDEN,
  LINES,
  LONG,
  LONGSIDE,
  type May,
  type Noise,
  PAPER_VOICES,
  type PaperNoise,
  type Place,
  SHORT,
  type Spot,
  siteLook,
  soundOf,
  surePips,
  TUNES,
  type Tune,
  WIDE,
} from "@games/cards/baccarat";
import { createDesk, createSharpness, type Made, type Paint, type Tones } from "@games/stage";
import type { Action, View } from "./game";
import { type InHand, layOf, SIGHT } from "./lay";
import { sceneryOf } from "./look";

/** What the screen around the table may know by now. */
export interface Hud {
  view: View;
  /** What the card in a hand can still be. Null: there is none. */
  may: May | null;
  /** That card is in your own hand, and waits for you. */
  yours: boolean;
  held: HeldStage;
  /** Cards or chips are on their way. */
  moving: boolean;
  /** Another number: everything is in another place on the screen. */
  sized: number;
}
export interface Play {
  readonly hud: Hud;
  watch(listener: () => void): () => void;
  /** `rest`: it lay there already. */
  see(view: View, rest?: boolean): void;
  /** `bars`: what lies over the picture at the top and the bottom, in CSS pixels. */
  resize(width: number, height: number, bars: { top: number; bottom: number }): void;
  /** Where a place of the table is on the screen, in CSS pixels. */
  where(spot: Spot): { x: number; y: number };
  /** Where the card in your hand lies, as a box in CSS pixels. */
  readonly card: { left: number; top: number; width: number; height: number };
  /** A finger on the card, in CSS pixels. False: there is nothing to hold there. */
  press(x: number, y: number): boolean;
  move(x: number, y: number): void;
  release(): void;
  tap(): void;
  /** You chose this place for the card in your hand, so it goes there when it may. */
  sound: { on: boolean; tap(): void };
  picture(): HTMLCanvasElement | null;
  dispose(): void;
}
export interface PlayOptions {
  /** Your seat, or -1: you only watch. */
  own: number;
  /** Paints in millimetres, 63 by 88. */
  cardBack: Paint;
  /** Nothing moves: for who does not want that. */
  calm: boolean;
  /** False: the table did not take it. */
  does(action: Action): Promise<boolean>;
}

const NOISES: Noise[] = ["pull", "land", "turn", "chip", "felt", "slide", "sweep"];
const LEVEL: Partial<Record<Noise, number>> = {
  ...{ pull: 0.3, land: 0.85, turn: 0.4, chip: 0.6, felt: 0.6, slide: 0.35, sweep: 0.3 },
};
const voices: Record<Noise | PaperNoise, Tones | Made> = {
  ...(Object.fromEntries(
    NOISES.map((what): [Noise, Made] => [what, (rate, seed) => soundOf(what, rate, seed)]),
  ) as Record<Noise, Made>),
  ...PAPER_VOICES,
};
const SHARP = 2;
/** So many views behind, and the page goes there at once: it was away. */
const BEHIND = 4;
/** An open card stays in the hand for a moment, so all of you can see it. */
const LOOKS = 0.34;
/** Two pips that come in sight are so far apart, in seconds. */
const PIP_BY_PIP = 0.075;

export function createPlay(
  canvas: { table: HTMLCanvasElement; hand: HTMLCanvasElement },
  options: PlayOptions & { view: View },
): Play {
  const { own, calm, cardBack, does } = options;
  const { mode } = options.view.config;
  const drawer = createTableDrawer(canvas.table, siteLook(cardBack), sceneryOf(mode));
  const desk = createDesk<Noise | PaperNoise>({ voices, wide: 26 });
  const show = createTableShow();
  const sharpness = createSharpness(Math.min(SHARP, globalThis.devicePixelRatio || 1));
  const held = createHeld(canvas.hand, {
    // The same painting, but a centimetre is ten times as big as a millimetre.
    back: (ctx) => {
      ctx.scale(0.1, 0.1);
      cardBack(ctx);
    },
    calm,
    onEdge: looksAt,
    onWants: wantsOpen,
  });

  const listeners = new Set<() => void>();
  /** The newest view, what is on its way, what the table goes to, and what this page has shown. */
  let latest = options.view;
  const queue: View[] = [];
  let goal = options.view;
  let shown = options.view;
  let hand: InHand | null = null;
  /** What this page saw of the card in its hand, when nobody has to be asked. */
  let bits: Edges = 0;
  /** Your own cards that you have bent open in the dark. */
  const looked = new Set<number>();
  /** The card in the hand has to open, and then go to its place. */
  let opens = false;
  let clock = 1;
  let heard = clock;
  let until = 0;
  let openSince = 0;
  let read: Edges = 0;
  let sized = 0;
  let size = { width: 1, height: 1, top: 0, bottom: 0 };
  let over = false;
  document.fonts?.ready.then(() => !over && drawer.repaintPieces()).catch(() => {});

  const tune = (notes: Tune) =>
    desk.notes(notes.map(([hz, after]) => ({ hz, after, seconds: 0.24, loud: 0.13 })));

  // ---- the hand

  const idOf = (key: string) => Number(key.slice(1));
  /** Where a card on the table is on the screen, and how big. */
  function placeOf({ x, z, y = 0, size: one = 1 }: Spot): Place {
    const half = (CARD.long / 2) * one;
    const at = drawer.onScreen(x, z, y);
    return { ...at, height: drawer.onScreen(x, z + half, y).y - drawer.onScreen(x, z - half, y).y };
  }
  function homeOf(): Place {
    const { z, long } = SIGHT[mode].hand;
    const [from, to] = [drawer.onScreen(0, z - long / 2).y, drawer.onScreen(0, z + long / 2).y];
    const room = Math.max(120, to - from);
    // On a narrow screen there has to be some table beside it for a thumb.
    const height = Math.min(room, ((size.width - 56) * LONG) / WIDE);
    return { x: size.width / 2, y: (from + to) / 2, height };
  }
  function looksAt(edge: typeof SHORT | typeof LONGSIDE) {
    if (!hand) return;
    if (!hand.known) {
      void does({ type: "bend", step: latest.step, edge });
      return;
    }
    bits = (bits | edge) as Edges;
    held.know({ may: afterEdges(hand.may[0] ?? 0, bits), suit: hand.suit });
    tell();
  }
  function wantsOpen() {
    if (!hand) return;
    if (!hand.known) {
      void does({ type: "open", step: latest.step }).then((good) => good || held.relax());
      return;
    }
    if (hand.card !== null) held.know({ card: hand.card, may: hand.may });
  }
  /** What is known of the card in the hand from now on. */
  function takes(next: InHand) {
    hand = next;
    bits = 0;
    read = 0;
    show.lift(next.id);
    const may = next.known ? afterEdges(0, 0) : next.may;
    held.take(
      { id: next.id, may, suit: next.suit, card: null, yours: next.yours, opens: next.opens },
      placeOf(next.at),
    );
    if (!next.known) follows(next);
  }
  /** Somebody else bends it: on this page it goes to the edge that they look at. */
  function follows(next: InHand) {
    const more = next.edges & ~bits;
    bits = next.edges;
    held.know({ may: next.may, suit: next.suit });
    if (!next.yours && more !== 0) held.lift((more & LONGSIDE) !== 0 ? LONGSIDE : SHORT);
  }

  // ---- from one view to the next

  /** The table is still busy with the last one. */
  const busy = () =>
    clock < until || opens || held.stage === "falls" || held.stage === "leaves" || isOpenInHand();
  /** You opened it yourself, and it waits in your hand until it has a place. */
  const isOpenInHand = () => held.stage === "open" && !(hand?.known && phaseWaits());
  const phaseWaits = () => goal.phase === "lay";

  function apply(view: View) {
    const before = goal;
    goal = view;
    const { scene, hand: next } = layOf(view, own, looked);
    const now = held.grip?.id;
    if (now !== undefined && now !== next?.id) {
      const lies = scene.cards.find((c) => c.id === now);
      if (!lies) held.drop();
      else if (lies.card === HIDDEN) held.leave(placeOf(lies.at));
      else {
        held.know({ card: lies.card });
        opens = true;
        if (held.stage !== "open") held.open();
        openSince = 0;
      }
    }
    if (calm) show.rest(scene, clock);
    else until = show.next(scene, clock);
    if (next && next.id === hand?.id && held.grip && !next.known) {
      hand = next;
      follows(next);
    }
    if (calm) until = clock;
    if (!opens && !turns(before, view)) shows(view);
  }
  /** Cards turn over on the table: what they are is only said when they lie there. */
  const turns = (before: View, view: View) => clock < until && faces(view) !== faces(before);
  const faces = (view: View) =>
    layOf(view, own, looked).scene.cards.filter((c) => c.card !== HIDDEN).length;

  function rests(view: View) {
    goal = view;
    queue.length = 0;
    opens = false;
    held.drop();
    hand = null;
    show.rest(layOf(view, own, looked).scene, clock);
    until = clock;
    shown = view;
    tell();
  }
  /** From now on the page may say what this view has. */
  function shows(view: View) {
    const before = shown;
    shown = view;
    if (before !== view) sounds(before, view);
    tell();
  }
  function sounds(before: View, view: View) {
    const { phase, gains, nines, bank } = view;
    if (phase === "dare" && before.phase !== "dare" && bank.wins > 0) tune(TUNES.draw);
    if (before.phase === "dare" && phase === "look" && bank.banco !== null) tune(TUNES.together);
    const ends = phase === "told" || phase === "hold";
    if (!ends || before.phase === phase) return;
    const won = gains[own] ?? 0;
    const great = nines.wins[own] === LINES.length || (phase === "told" && bank.wins > 1);
    if (won > 0) tune(great ? TUNES.natural : TUNES.won);
    else if (view.squeeze.road.at(-1) === 2 || bank.end === "tie") tune(TUNES.draw);
  }

  function steps() {
    // The card in the hand lies open: everybody sees it, and then it goes where it belongs.
    if (opens && held.stage === "open") {
      if (openSince === 0) {
        openSince = clock;
        desk.hits(() => [{ what: "land", x: 0, loud: 0.8 }]);
        shows(goal);
      }
      if (clock - openSince >= (calm ? 0 : LOOKS)) {
        const id = held.grip?.id ?? "";
        const lies = layOf(goal, own, looked).scene.cards.find((c) => c.id === id);
        opens = false;
        if (lies) held.leave(placeOf(lies.at));
        else held.drop();
      }
    } else if (!opens && held.stage === "open" && hand?.known && !phaseWaits()) {
      // One of your own two, that nobody else sees.
      looked.add(idOf(hand.id));
      desk.hits(() => [{ what: "land", x: 0, loud: 0.7 }]);
      const { scene, hand: next } = layOf(goal, own, looked);
      show.next(scene, clock);
      opens = true;
      openSince = clock;
      if (!next) void does({ type: "looked", step: goal.step });
      tell();
    } else if (!opens && held.stage === "open" && openSince === 0) {
      openSince = clock;
      desk.hits(() => [{ what: "land", x: 0, loud: 0.8 }]);
      tell();
    }
  }
  let gone: string | null = null;
  function rounds(dt: number) {
    const before = held.grip?.id ?? null;
    held.frame(dt);
    gone = held.grip ? null : before;
    // It is back on the table.
    if (gone !== null) {
      show.lay(gone, clock);
      openSince = 0;
      hand = null;
    }
    steps();
    if (queue.length > BEHIND) {
      const last = queue.at(-1);
      if (last) rests(last);
    }
    const next = !busy() && queue.shift();
    if (next) apply(next);
    if (shown !== goal && !opens && clock >= until) shows(goal);
    if (held.stage === "none" && !busy()) {
      const { hand: waits } = layOf(goal, own, looked);
      const there = waits && show.thereAt(waits.id);
      if (waits && there != null && there <= clock) takes(waits);
    }
  }
  /** A soft tick for every pip that comes in sight: one, two, three. */
  function pips() {
    const now = held.reads;
    if (now === 0 || (read & now) !== 0 || !held.grip) return;
    read = (read | now) as Edges;
    const { may } = held.grip;
    const [x, y] = [-1.5, 2.9];
    const many = surePips(may).filter((dot) => (now === LONGSIDE ? dot[0] === x : dot[1] === y));
    for (const k of many.keys()) {
      setTimeout(
        () => desk.hits(() => [{ what: "pip", x: 0, loud: 0.5, pitch: 1 + k * 0.09 }]),
        k * PIP_BY_PIP * 1000,
      );
    }
  }

  // ---- what the page around it may know

  let hud: Hud = read_();
  function read_(): Hud {
    const { grip, stage } = held;
    return {
      ...{ view: shown, held: stage, moving: clock < until || opens, sized },
      may: grip && stage !== "leaves" ? grip.may : null,
      yours: grip?.yours === true && stage === "held",
    };
  }
  let known = "";
  function tell() {
    const next = read_();
    const text = [next.held, next.moving, next.sized, next.yours, next.may?.join("."), shown.step];
    const key = text.join();
    if (key === known && next.view === hud.view) return;
    known = key;
    hud = next;
    for (const listener of listeners) listener();
  }

  const measure = () => {
    drawer.resize(size, sharpness.dots);
    held.resize(size, sharpness.dots, homeOf());
  };
  const paint = () => drawer.draw({ pieces: show.at(clock) });
  let last = performance.now();
  let frame = 0;
  const draw = (now: number) => {
    frame = requestAnimationFrame(draw);
    const took = Math.max(0, now - last);
    const dt = Math.min(0.05, took / 1000);
    last = now;
    if (sharpness.saw(took)) measure();
    clock += dt;
    rounds(dt);
    pips();
    desk.hits((room) =>
      show
        .heard(heard, clock)
        .slice(0, room)
        .map(({ what, loud, pitch, x }) => ({
          ...{ what, x, loud: loud * (LEVEL[what] ?? 0.5) },
          ...(pitch !== undefined && { pitch }),
        })),
    );
    heard = clock;
    const { speed, stage } = held;
    desk.goes("paper", {
      loud: stage === "held" || stage === "falls" ? Math.min(0.16, speed * 0.012) : 0,
      pitch: 0.8 + Math.min(0.5, speed * 0.02),
    });
    paint();
    tell();
  };
  frame = requestAnimationFrame(draw);
  rests(options.view);

  return {
    get hud() {
      return hud;
    },
    watch(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    see(view, rest = false) {
      if (view === latest && !rest) return;
      latest = view;
      if (rest) rests(view);
      else queue.push(view);
    },
    resize(width, height, { top, bottom }) {
      size = { width, height, top, bottom };
      measure();
      sized++;
      tell();
    },
    where: ({ x, z, y = 0 }) => drawer.onScreen(x, z, y),
    get card() {
      const { x, y, height } = held.home;
      const width = (height * WIDE) / LONG;
      return { left: x - width / 2, top: y - height / 2, width, height };
    },
    press: (x, y) => held.press(x, y),
    move: (x, y) => held.move(x, y),
    release: () => held.release(),
    tap: () => held.tap(),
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
      // What a graphics card drew is gone after the picture: so draw it again, and copy it at once.
      const both = document.createElement("canvas");
      [both.width, both.height] = [canvas.table.width, canvas.table.height];
      const ctx = both.getContext("2d");
      if (!ctx || both.width === 0) return null;
      paint();
      ctx.drawImage(canvas.table, 0, 0);
      if (held.grip) {
        held.frame(0);
        ctx.drawImage(canvas.hand, 0, 0);
      }
      return both;
    },
    dispose() {
      over = true;
      cancelAnimationFrame(frame);
      listeners.clear();
      desk.dispose();
      held.dispose();
      drawer.dispose();
    },
  };
}
