/**
 * All of a table where cards are bent open, on one page: what lies there, the big card in a hand, and all the sounds. It takes
 * every new view of a game, and lets the cards and chips go there in their own time. What is around it on the page may only
 * believe `hud`: that never says what the cards on this page have not shown yet. It knows no rules: a game says what there is
 * to see (`lay`), and hears what a finger does (`asks`).
 */
import { createDesk, createSharpness, type Made, type Paint, type Tones } from "@games/stage";
import { HIDDEN } from "../cards";
import { createTableDrawer, type TableScenery } from "../draw/drawer";
import type { TableLook } from "../draw/look";
import { CARD } from "../motion/card";
import type { Noise, Spot } from "../motion/move";
import { soundOf, type Tune } from "../sound";
import { afterEdges, type Edges, LONG, LONGSIDE, SHORT, surePips, WIDE } from "./bend";
import type { May } from "./count";
import type { Known } from "./face";
import { createHeld, type Stage as HeldStage, type Place } from "./held";
import { createTableShow, type Scene } from "./show";
import { PAPER_VOICES, type PaperNoise } from "./sound";

/** The card that is in a hand now. */
export interface InHand {
  /** As it is called in the scene. */
  id: string;
  /** Where it lies on the table before that. */
  at: Spot;
  may: May;
  suit: number;
  /** Null: this page does not know it. */
  card: number | null;
  /** Bent by you, and so far that it opens. */
  yours: boolean;
  opens: boolean;
  /** This page knows all that it may see, so it does not have to ask when you look at an edge. */
  known: boolean;
  /** What everybody has seen of it. */
  edges: Edges;
}
export interface Lay {
  scene: Scene;
  hand: InHand | null;
}

/** What the screen around the table may know by now. */
export interface BendHud<V> {
  view: V;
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
export interface BendPlay<V> {
  readonly hud: BendHud<V>;
  watch(listener: () => void): () => void;
  /** `rest`: it lay there already. */
  see(view: V, rest?: boolean): void;
  /** `bars`: what lies over the picture at the top and the bottom, in CSS pixels. */
  resize(width: number, height: number, bars?: { top: number; bottom: number }): void;
  /** Where a place of the table is on the screen, in CSS pixels. */
  where(spot: Spot): { x: number; y: number };
  /** Where the card in your hand lies, as a box in CSS pixels. */
  readonly card: { left: number; top: number; width: number; height: number };
  /** A finger on the card, in CSS pixels. False: there is nothing to hold there. */
  press(x: number, y: number): boolean;
  move(x: number, y: number): void;
  release(): void;
  tap(): void;
  sound: { on: boolean; tap(): void };
  picture(): HTMLCanvasElement | null;
  dispose(): void;
}
export interface BendPlayOptions<V> {
  view: V;
  look: TableLook;
  scenery: TableScenery;
  /** The back of the big card. In millimetres, 63 by 88, as that of the look. */
  back: Paint;
  /** Its face, when it is not the usual one. In centimetres. */
  face?: (known: Known) => Paint;
  /** Which chips there are, the biggest first. The look has a painting for each of them. */
  values?: readonly number[];
  /** Nothing moves: for who does not want that. */
  calm: boolean;
  /** Where the card in your hand lies: its middle on the cloth, how long it is there, and what stays free beside it in pixels. */
  hand: { x?: number; z: number; long: number; beside: number };
  /** What there is to see now, out of a view and nothing else. `looked`: your own cards that you have bent open in the dark. */
  lay(view: V, looked: ReadonlySet<string>): Lay;
  /** An open card stays in your hand until it has a place. */
  waits?(view: V): boolean;
  /**
   * Another text: the game is a step further. Of views with the same text only the newest one is shown when the table is busy, so a
   * game may send as many as it likes.
   */
  keyOf(view: V): string | number;
  asks: {
    /** You begin to look at this edge of a card that this page does not know. */
    edge(id: string, edge: typeof SHORT | typeof LONGSIDE): void;
    /** You bent it so far that it wants to fall open. False: it may not. */
    open(id: string): Promise<boolean>;
    /** You have seen all your own cards. */
    looked(): void;
  };
  /** The little tune when this view comes after that one. */
  tune?(view: V, before: V): Tune | null;
  /** From 0 to 1. */
  volume?: number;
  /** Dots for a pixel of the page at most. */
  sharp?: number;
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

export function createBendPlay<V>(
  canvas: { table: HTMLCanvasElement; hand: HTMLCanvasElement },
  options: BendPlayOptions<V>,
): BendPlay<V> {
  const { calm, back, asks, keyOf, volume = 1 } = options;
  const drawer = createTableDrawer(canvas.table, options.look, options.scenery);
  const desk = createDesk<Noise | PaperNoise>({ voices, wide: 26 });
  const show = createTableShow(options.values);
  const sharpness = createSharpness(
    Math.min(options.sharp ?? SHARP, globalThis.devicePixelRatio || 1),
  );
  const held = createHeld(canvas.hand, {
    // The same painting, but a centimetre is ten times as big as a millimetre.
    back: (ctx) => {
      ctx.scale(0.1, 0.1);
      back(ctx);
    },
    ...(options.face && { face: options.face }),
    ...{ calm, onEdge: looksAt, onWants: wantsOpen },
  });

  const listeners = new Set<() => void>();
  /** The newest view, what is on its way, what the table goes to, and what this page has shown. */
  let latest = options.view;
  const queue: V[] = [];
  let goal = options.view;
  let shown = options.view;
  let hand: InHand | null = null;
  /** What this page saw of the card in its hand, when nobody has to be asked. */
  let bits: Edges = 0;
  /** Your own cards that you have bent open in the dark. */
  const looked = new Set<string>();
  const layOf = (view: V) => options.lay(view, looked);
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
    desk.notes(notes.map(([hz, after]) => ({ hz, after, seconds: 0.24, loud: 0.13 * volume })));
  const lands = (loud: number) => desk.hits(() => [{ what: "land", x: 0, loud: loud * volume }]);

  // ---- the hand

  /** Where a card on the table is on the screen, and how big. */
  function placeOf({ x, z, y = 0, size: one = 1 }: Spot): Place {
    const half = (CARD.long / 2) * one;
    const at = drawer.onScreen(x, z, y);
    return { ...at, height: drawer.onScreen(x, z + half, y).y - drawer.onScreen(x, z - half, y).y };
  }
  function homeOf(): Place {
    const { x = 0, z, long, beside } = options.hand;
    const [from, to] = [drawer.onScreen(x, z - long / 2), drawer.onScreen(x, z + long / 2)];
    const room = Math.max(120, to.y - from.y);
    // On a narrow screen there has to be some table beside it for a thumb.
    const height = Math.min(room, ((size.width - beside * 2) * LONG) / WIDE);
    return { x: drawer.onScreen(x, z).x, y: (from.y + to.y) / 2, height };
  }
  function looksAt(edge: typeof SHORT | typeof LONGSIDE) {
    if (!hand) return;
    if (!hand.known) {
      asks.edge(hand.id, edge);
      return;
    }
    bits = (bits | edge) as Edges;
    held.know({ may: afterEdges(hand.may[0] ?? 0, bits), suit: hand.suit });
    tell();
  }
  function wantsOpen() {
    if (!hand) return;
    const { id, card, may } = hand;
    if (!hand.known) {
      // It may be another card by the time that somebody says no.
      void asks.open(id).then((good) => good || (hand?.id === id && held.relax()));
      return;
    }
    if (card !== null) held.know({ card, may });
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

  const phaseWaits = () => options.waits?.(goal) ?? false;
  /** You opened it yourself, and it waits in your hand until it has a place. */
  const isOpenInHand = () => held.stage === "open" && !(hand?.known && phaseWaits());
  /** The table is still busy with the last one. */
  const busy = () =>
    clock < until || opens || held.stage === "falls" || held.stage === "leaves" || isOpenInHand();

  function apply(view: V) {
    const before = goal;
    goal = view;
    const { scene, hand: next } = layOf(view);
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
  const turns = (before: V, view: V) => clock < until && faces(view) !== faces(before);
  const faces = (view: V) => layOf(view).scene.cards.filter((c) => c.card !== HIDDEN).length;

  function rests(view: V) {
    goal = view;
    queue.length = 0;
    opens = false;
    held.drop();
    hand = null;
    show.rest(layOf(view).scene, clock);
    until = clock;
    shown = view;
    tell();
  }
  /** From now on the page may say what this view has. */
  function shows(view: V) {
    const before = shown;
    shown = view;
    const notes = before === view ? null : options.tune?.(view, before);
    if (notes) tune(notes);
    tell();
  }

  function steps() {
    // The card in the hand lies open: everybody sees it, and then it goes where it belongs.
    if (opens && held.stage === "open") {
      if (openSince === 0) {
        openSince = clock;
        lands(0.8);
        shows(goal);
      }
      if (clock - openSince >= (calm ? 0 : LOOKS)) {
        const id = held.grip?.id ?? "";
        const lies = layOf(goal).scene.cards.find((c) => c.id === id);
        opens = false;
        if (lies) held.leave(placeOf(lies.at));
        else held.drop();
      }
    } else if (!opens && held.stage === "open" && hand?.known && !phaseWaits()) {
      // One of your own two, that nobody else sees.
      looked.add(hand.id);
      lands(0.7);
      const { scene, hand: next } = layOf(goal);
      show.next(scene, clock);
      opens = true;
      openSince = clock;
      if (!next) asks.looked();
      tell();
    } else if (!opens && held.stage === "open" && openSince === 0) {
      openSince = clock;
      lands(0.8);
      tell();
    }
  }
  function rounds(dt: number) {
    const before = held.grip?.id ?? null;
    held.frame(dt);
    // It is back on the table.
    if (!held.grip && before !== null) {
      show.lay(before, clock);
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
      const { hand: waits } = layOf(goal);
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
        () => desk.hits(() => [{ what: "pip", x: 0, loud: 0.5 * volume, pitch: 1 + k * 0.09 }]),
        k * PIP_BY_PIP * 1000,
      );
    }
  }

  // ---- what the page around it may know

  let hud: BendHud<V> = now_();
  function now_(): BendHud<V> {
    const { grip, stage } = held;
    return {
      // The big card goes to its place on the table as well: until it is there it lies over the middle.
      ...{ view: shown, held: stage, sized },
      moving: clock < until || opens || stage === "leaves",
      may: grip && stage !== "leaves" ? grip.may : null,
      yours: grip?.yours === true && stage === "held",
    };
  }
  let known = "";
  function tell() {
    const next = now_();
    const text = [
      next.held,
      next.moving,
      next.sized,
      next.yours,
      next.may?.join("."),
      keyOf(shown),
    ];
    const key = text.join();
    if (key === known && next.view === hud.view) return;
    known = key;
    hud = next;
    for (const listener of listeners) listener();
  }

  const measure = () => {
    drawer.resize(size, sharpness.dots);
    // A look of big pixels has them in the big card too.
    const { pixels } = options.look;
    held.resize(size, pixels ? 1 / pixels.size : sharpness.dots, homeOf());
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
          ...{ what, x, loud: loud * (LEVEL[what] ?? 0.5) * volume },
          ...(pitch !== undefined && { pitch }),
        })),
    );
    heard = clock;
    const { speed, stage } = held;
    desk.goes("paper", {
      loud: stage === "held" || stage === "falls" ? Math.min(0.16, speed * 0.012) * volume : 0,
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
      const last = queue.at(-1);
      if (rest) rests(view);
      else if (last !== undefined && keyOf(last) === keyOf(view)) queue[queue.length - 1] = view;
      else queue.push(view);
    },
    resize(width, height, { top, bottom } = { top: 0, bottom: 0 }) {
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
      ctx.drawImage(canvas.table, 0, 0, both.width, both.height);
      if (held.grip) {
        held.frame(0);
        ctx.drawImage(canvas.hand, 0, 0, both.width, both.height);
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
