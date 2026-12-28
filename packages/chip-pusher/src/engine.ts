/**
 * The table: physics in WebAssembly (`engine/`), and the only file that talks to it.
 *
 * It knows no rules and no money. A game gives every piece a number of its own (`tag`: a value, a
 * picture), and hears what happened to it. Centimetres; y is up, z comes to the player, the top of
 * the table is y = 0. One step is 1/60 s, always: run more steps, never longer ones.
 *
 * The same seed and the same calls give the same table, down to the last bit.
 */

/** Steps a second. */
export const STEPS = 60;

export interface TableOptions {
  /** Any whole number. Another one is another table. */
  seed: number;
  /** The tags of the chips that lie on it, up to 65,535. The first ones lie at the bottom. */
  chips: readonly number[];
  /** The tags of the cards that lie on those, face up. */
  cards?: readonly number[];
  /** 1 is 30 by 31 cm, for up to 1,000 chips. 1.6 takes 2,500 and 2.4 takes 5,000. */
  size?: number;
  /** A tray in front, where what you won falls down in sight. Without it, it falls out of sight. */
  tray?: boolean;
  /** Fewer looks a step. Only worth it from 2,500 chips on. */
  lighter?: boolean;
}

/** A piece left the table. `front`: won. `side`: lost. `taken`: it made room for a tower. */
export interface Fallen {
  what: "front" | "side" | "taken";
  tag: number;
  card: boolean;
  /** The number of this piece: no other one ever had it. */
  serial: number;
  x: number;
  y: number;
  z: number;
}

export type Stuff = "chip" | "card" | "floor" | "wall";

/** Two things hit each other: for the sound. */
export interface Knock {
  /** How fast they came together, in cm/s: 12 is hardly heard, 130 is a chip out of the slot. */
  speed: number;
  what: "chip" | "card";
  on: Stuff;
  x: number;
  y: number;
  z: number;
}

/** The measures of the machine, in centimetres. */
export interface Facts {
  /** The table goes from -halfWidth to halfWidth, and ends in front at `front`. */
  halfWidth: number;
  front: number;
  /** The wall at the back, above the shelf. */
  back: number;
  /** The side walls end here. From here to `front` is the gap. */
  wallEnd: number;
  /** The front of the shelf goes from `rest` to `rest + 2 * stroke` and back in four seconds. */
  rest: number;
  stroke: number;
  shelfTop: number;
  /** Null without a tray: its floor, how far it goes on from `front`, and how thick its walls are. */
  tray: { floor: number; deep: number; wall: number } | null;
  chip: { radius: number; height: number; bevel: number };
  card: { width: number; height: number; long: number };
}

/** How a tower is stacked: see `Build` in the engine. */
export type Stacked = "bricks" | "sloppy" | "stairs" | "stacks" | "crooked";
const STACKED: readonly Stacked[] = ["bricks", "sloppy", "stairs", "stacks", "crooked"];

/** Numbers per piece in `poses()`: x y z, the turn as x y z (its w is never negative), tag, kind. */
export const POSE = 8;
/** The last number of a pose. */
export const KIND = { none: -1, chip: 0, card: 1 } as const;

export interface Table {
  readonly facts: Facts;
  /** 1/60 of a second. After it, `fallen` and `knocks` are about this step. */
  step(): void;
  readonly fallen: readonly Fallen[];
  readonly knocks: readonly Knock[];
  /** A chip through the slot, at this place over the width. */
  drop(x: number, tag: number): void;
  /** Lays a card on the pile. `turn` in radians. */
  deal(card: { x: number; z: number; turn: number; faceDown: boolean; tag: number }): void;
  /** Many chips at once, spread over the shelf. */
  rain(tags: readonly number[]): void;
  /**
   * Towers next to each other on the table, six chips a layer. What had to make room is in `fallen`
   * until the next step. Crooked and loose stacks stand up to 35 layers, stairs and bricks to 55.
   */
  towers(options: { count: number; layers: number; how?: Stacked; tags: readonly number[] }): void;
  /** The shelf. */
  moving: boolean;
  /** Where the front of the shelf is now. */
  readonly shelfZ: number;
  /** Places for pieces, also the empty ones. */
  readonly places: number;
  /** `POSE` numbers for every place. Only good until the next call: copy what you keep. */
  poses(): Float32Array;
  /** The number of the piece in every place. Another number is another piece. Copy it as well. */
  serials(): Uint32Array;
  /** Pieces on the table: not those that fell. */
  readonly onTable: number;
  /** Pieces that are being worked out: what a step costs. */
  readonly awake: number;
  /** Everything on the table, as about 15 bytes a piece. */
  save(): Uint8Array<ArrayBuffer>;
  /** Equal numbers mean equal tables. */
  hash(): number;
}

export interface Engine {
  /** A new table that somebody just filled. It takes a hundred chips before it gives one back. */
  open(options: TableOptions): Table;
  /**
   * A new table of size 1 that was played until it gives back what it gets: about 520 chips and three
   * cards, everything at rest. The tags are handed out one by one, and start again when there are
   * too few. This is the one to start a game with.
   */
  openPlayed(options: Omit<TableOptions, "size">): Table;
  /** A saved table, or null when these bytes are not one of this version: then open a fresh one. */
  load(bytes: Uint8Array, options?: { lighter?: boolean }): Table | null;
}

/** What `engine/src/web.rs` offers. */
interface Exports {
  memory: WebAssembly.Memory;
  input(bytes: number): number;
  open(
    seed: number,
    size: number,
    chips: number,
    cards: number,
    tray: number,
    lighter: number,
  ): void;
  open_played(seed: number, chips: number, cards: number, tray: number, lighter: number): void;
  load(bytes: number, lighter: number): number;
  save(): number;
  saved(): number;
  step(): void;
  moving(on: number): void;
  drop_chip(x: number, tag: number): void;
  deal(x: number, z: number, turn: number, faceDown: number, tag: number): void;
  rain(chips: number): void;
  towers(count: number, layers: number, how: number, tags: number): void;
  places(): number;
  poses(): number;
  serials(): number;
  event_count(): number;
  events(): number;
  knock_count(): number;
  knocks(): number;
  facts(): number;
  shelf_z(): number;
  on_table(): number;
  awake(): number;
  hash(): number;
}

/** A file with nothing in it but one SIMD instruction. */
const SIMD = new Uint8Array([
  0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15,
  253, 98, 11,
]);

/**
 * Can this browser run it? Not on iPhones before iOS 16.4. Ask before you show a table: an empty one
 * says nothing to a player.
 */
export function canPlay(): boolean {
  try {
    return typeof WebAssembly === "object" && WebAssembly.validate(SIMD);
  } catch {
    return false;
  }
}

let file: Promise<WebAssembly.Module> | null = null;

/**
 * Gets the physics (about 65 KB) the first time, and only then: call it when somebody opens a
 * pusher. It fails when the file cannot be fetched, and tries again the next time.
 */
export async function loadEngine(from?: Uint8Array<ArrayBuffer>): Promise<Engine> {
  if (from) return engine(await WebAssembly.compile(from));
  file ??= fetch(new URL("./engine.wasm", import.meta.url)).then(async (answer) => {
    if (!answer.ok) throw new Error(`The physics did not load (${answer.status})`);
    return WebAssembly.compile(await answer.arrayBuffer());
  });
  try {
    return engine(await file);
  } catch (error) {
    file = null;
    throw error;
  }
}

/** Every table is an instance of its own, with its own memory: it goes when nobody holds it. */
function engine(module: WebAssembly.Module): Engine {
  const start = () => new WebAssembly.Instance(module).exports as unknown as Exports;
  return {
    open({ seed, chips, cards = [], size = 1, tray = false, lighter = false }) {
      const w = start();
      write(w, [...chips, ...cards]);
      w.open(seed >>> 0, size, chips.length, cards.length, tray ? 1 : 0, lighter ? 1 : 0);
      return table(w, true);
    },
    openPlayed({ seed, chips, cards = [], tray = false, lighter = false }) {
      const w = start();
      write(w, [...chips, ...cards]);
      w.open_played(seed >>> 0, chips.length, cards.length, tray ? 1 : 0, lighter ? 1 : 0);
      return table(w, true);
    },
    load(bytes, { lighter = false } = {}) {
      const w = start();
      const at = w.input(bytes.length);
      new Uint8Array(w.memory.buffer, at, bytes.length).set(bytes);
      // The second byte of a save says whether the shelf moved (`save.rs`).
      const moves = ((bytes[1] ?? 0) & 2) > 0;
      return w.load(bytes.length, lighter ? 1 : 0) === 1 ? table(w, moves) : null;
    },
  };
}

/** Tags, as the input of the next call. */
function write(w: Exports, tags: readonly number[]) {
  const at = w.input(tags.length * 2);
  // Not a Uint16Array: the place need not be even.
  const view = new DataView(w.memory.buffer, at, tags.length * 2);
  for (const [i, tag] of tags.entries()) view.setUint16(i * 2, tag, true);
}

const floats = (w: Exports, at: number, count: number) =>
  new Float32Array(w.memory.buffer, at, count);

const WHAT = ["front", "side", "taken"] as const;
const STUFF: readonly Stuff[] = ["chip", "card", "floor", "wall"];

function readFacts(w: Exports): Facts {
  const n = [...floats(w, w.facts(), 17)] as number[];
  const at = (i: number) => n[i] as number;
  return {
    halfWidth: at(0),
    front: at(1),
    back: at(2),
    wallEnd: at(3),
    rest: at(4),
    stroke: at(5),
    shelfTop: at(6),
    tray: at(9) > 0 ? { floor: at(8), deep: at(9), wall: at(10) } : null,
    chip: { radius: at(11), height: at(12) * 2, bevel: at(13) },
    card: { width: at(14) * 2, height: at(15) * 2, long: at(16) * 2 },
  };
}

function table(w: Exports, moves: boolean): Table {
  const facts = readFacts(w);
  let fallen: Fallen[] = [];
  let knocks: Knock[] = [];
  let moving = moves;

  const hear = () => {
    const [events, hits] = [w.event_count(), w.knock_count()];
    fallen = [];
    knocks = [];
    if (events > 0) {
      const n = floats(w, w.events(), events * 7);
      for (let i = 0; i < n.length; i += 7) {
        const [what, tag, card, serial, x, y, z] = n.subarray(i, i + 7) as unknown as Seven;
        fallen.push({ what: WHAT[what] ?? "side", tag, card: card > 0, serial, x, y, z });
      }
    }
    if (hits > 0) {
      const n = floats(w, w.knocks(), hits * 6);
      for (let i = 0; i < n.length; i += 6) {
        const [speed, x, y, z, what, on] = n.subarray(i, i + 6) as unknown as Six;
        knocks.push({ speed, x, y, z, what: what > 0 ? "card" : "chip", on: STUFF[on] ?? "wall" });
      }
    }
  };

  return {
    facts,
    step() {
      w.step();
      hear();
    },
    get fallen() {
      return fallen;
    },
    get knocks() {
      return knocks;
    },
    drop: (x, tag) => w.drop_chip(x, tag),
    deal: ({ x, z, turn, faceDown, tag }) => w.deal(x, z, turn, faceDown ? 1 : 0, tag),
    rain(tags) {
      write(w, tags);
      w.rain(tags.length);
    },
    towers({ count, layers, how = "crooked", tags }) {
      write(w, tags);
      w.towers(count, layers, STACKED.indexOf(how), tags.length);
      hear();
    },
    get moving() {
      return moving;
    },
    set moving(on) {
      moving = on;
      w.moving(on ? 1 : 0);
    },
    get shelfZ() {
      return w.shelf_z();
    },
    get places() {
      return w.places();
    },
    poses: () => floats(w, w.poses(), w.places() * POSE),
    serials: () => new Uint32Array(w.memory.buffer, w.serials(), w.places()),
    get onTable() {
      return w.on_table();
    },
    get awake() {
      return w.awake();
    },
    save() {
      const size = w.save();
      return new Uint8Array(w.memory.buffer, w.saved(), size).slice() as Uint8Array<ArrayBuffer>;
    },
    hash: () => w.hash() >>> 0,
  };
}

type Six = [number, number, number, number, number, number];
type Seven = [number, number, number, number, number, number, number];
