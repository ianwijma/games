/**
 * The box: physics in WebAssembly (`engine/`), and the only file that talks to it.
 *
 * It knows no rules, no money and no prizes. A game says what its toys are made of and gives every toy a
 * number of its own (`tag`), and hears which one fell in the hole. Centimetres; y is up, z comes to the
 * player, the floor of the box is y = 0. One step is 1/60 s, always: run more steps, never longer ones.
 *
 * The same seed and the same calls give the same box, down to the last bit, on every device.
 */
import type { Point } from "@games/stage";

/** Steps a second. */
export const STEPS = 60;

/** A ball, or a rod with round ends when it has a `b`. */
export interface Limb {
  a: Point;
  b?: Point;
  /** Half as thick as it is. */
  r: number;
}

/** Something with flat sides and round edges. */
export interface Block {
  /** The middle of it. */
  at: Point;
  /** How wide, high and deep it is, with its edges. */
  size: Point;
  /** How round its edges are: at least 0.4, and at most half of the thinnest side. */
  r: number;
  /** How far it leans to the left, in radians, as the player sees it. */
  lean?: number;
}

/** What one kind of toy is made of. The middle of it is about 0, 0, 0, and it looks at the player. */
export interface ToyShape {
  /** Limbs and blocks: at most 200 together. Nothing may stick out further than 14 cm. */
  limbs: readonly Limb[];
  /** What has flat sides. With one of these in it, a box works about twice as hard. */
  blocks?: readonly Block[];
  /** Grams. */
  weight: number;
  /** 0.55 is plush, 0.35 is rubber. What has less slips out of the claw sooner. */
  grip: number;
  /** How much it holds back when it rolls. 0.08 is plush, 0.03 a ball. Without it, it turns out of the claw. */
  rolls: number;
}

/** A toy in the box: which shape, by its place in the list, and the number that the game gives it. */
export interface Toy {
  kind: number;
  /** Up to 65,535. */
  tag: number;
}

export interface BoxOptions {
  /** Any whole number. Another one is another pile. */
  seed: number;
  /** What a toy can be: at most 200. */
  shapes: readonly ToyShape[];
  toys: readonly Toy[];
  /** The pile lies there already. Default: the toys fall in while you watch. */
  full?: boolean;
  claw?: ClawSetup;
}

/** The claw of a box, from the first play to the last. Not in a save: say it again when you load one. */
export interface ClawSetup {
  /** How hard it grabs. Default 1: half of the plays win. With 0.4 it is a third, with 1.8 six in ten. */
  grab?: number;
  /** How fast it goes with the stick and to the hole. Default 1, that is 24 cm/s. */
  pace?: number;
}

/** What the claw does now. `steer`: it waits for the player. */
export type Phase = "steer" | "down" | "shut" | "up" | "home" | "open";
const PHASES: readonly Phase[] = ["steer", "down", "shut", "up", "home", "open"];

/** A toy fell in the hole. */
export interface Fallen extends Toy {
  /** The number of this toy: no other one ever had it. */
  serial: number;
}

/** Two things came together: for the sound. */
export interface Knock {
  /** In cm/s. 12 is hardly heard, 300 is a toy that falls in from above. */
  speed: number;
  /** The kind of the toy, or null when the claw itself hit a wall. */
  kind: number | null;
  on: "toy" | "floor" | "glass" | "claw";
  x: number;
  y: number;
  z: number;
}
const ON: readonly Knock["on"][] = ["toy", "floor", "glass", "claw"];

/** The measures, in centimetres. */
export interface Facts {
  /** The box goes from -halfWidth to halfWidth, and from -halfDepth to halfDepth. */
  halfWidth: number;
  halfDepth: number;
  /** The hole is in the corner in front on the left. It ends here, with glass around it that is so high. */
  hole: { x: number; z: number; rim: number; thick: number; bottom: number };
  /** How high the rail is. */
  rail: number;
  /** Where the claw hangs above the hole, and how far it can go. */
  home: { x: number; z: number };
  reach: { x: number; back: number; front: number };
  /** The shortest that the rope is, and how far above the middle of the claw it is tied. */
  rope: { short: number; tied: number };
  /** The middle of the claw, and its fingers. */
  claw: readonly (readonly Required<Limb>[])[];
}

/** Numbers in `poses()` before the first pose, and for each: x y z, the turn as x y z w, the kind and the tag. */
export const HEAD = 8;
export const POSE = 9;

export interface Box {
  readonly facts: Facts;
  /** 1/60 of a second. After it, `fallen` and `knocks` are about this step. */
  step(): void;
  readonly fallen: readonly Fallen[];
  readonly knocks: readonly Knock[];
  /** The stick, from -1 to 1: `x` to the right, `z` to the player. */
  stick(x: number, z: number): void;
  /** Lets the claw down. False when it is busy, or toys still fall in. */
  drop(): boolean;
  /** More toys from above. */
  pour(toys: readonly Toy[]): void;
  /**
   * Between two plays: when fewer than `least` toys lie within reach, those that do not are blown to the
   * middle. For a box that has to get empty: a ball rolls into a corner, and no claw gets it there.
   */
  nudge(least: number): void;
  readonly phase: Phase;
  /** Steps since this phase began. */
  readonly since: number;
  readonly pouring: boolean;
  /** Does the claw have a toy with it, high above the pile? */
  readonly holds: boolean;
  /** Toys in the box, with those that are on their way. */
  readonly left: number;
  /** Places for toys, also the empty ones. */
  readonly places: number;
  /**
   * `HEAD` numbers: the rail, the end of the rope at the claw, how fast the rail goes and the rope gets
   * longer. Then `POSE` numbers for every part of the claw and for every place. Only good until the next
   * call: copy what you keep.
   */
  poses(): Float32Array;
  /** The number of the toy in every place. Another number is another toy. Copy it as well. */
  serials(): Uint32Array;
  /** All toys and how they lie, about 32 bytes each. The claw hangs above the hole again after it. */
  save(): Uint8Array<ArrayBuffer>;
  /** Equal numbers mean equal boxes. */
  hash(): number;
  /** The deepest that two things are in each other. For tests. */
  overlap(): number;
}

export interface Engine {
  open(options: BoxOptions): Box;
  /**
   * A saved box, or null when these bytes are not one of this version, or have a shape that is not there.
   * `only`: which toys are still in it, when some went since.
   */
  load(
    bytes: Uint8Array,
    options: Pick<BoxOptions, "seed" | "shapes" | "claw"> & { only?: (toy: Toy) => boolean },
  ): Box | null;
}

/** The bytes of a box without some of its toys. How they lie in there: `engine/src/save.rs`. */
function without(bytes: Uint8Array, only: (toy: Toy) => boolean): Uint8Array {
  const parts = [bytes.subarray(0, 1)];
  for (let at = 1; at + 4 <= bytes.length; ) {
    const size = bytes[at + 3] === 0 ? 4 : 32;
    const [kind = 0, low = 0, high = 0] = bytes.subarray(at, at + 3);
    if (only({ kind, tag: low + high * 256 })) parts.push(bytes.subarray(at, at + size));
    at += size;
  }
  return Uint8Array.from(parts.flatMap((part) => [...part]));
}

/** What `engine/src/web.rs` offers. */
interface Exports {
  memory: WebAssembly.Memory;
  input(bytes: number): number;
  kind(limbs: number, mass: number, grip: number, rolls: number): void;
  open(seed: number, toys: number, full: number): void;
  load(seed: number, bytes: number): number;
  save(): number;
  saved(): number;
  pour(toys: number): void;
  claw(grab: number, pace: number): void;
  nudge(least: number): void;
  step(): void;
  stick(x: number, z: number): void;
  drop_claw(): number;
  phase(): number;
  since(): number;
  pouring(): number;
  left(): number;
  holds(): number;
  overlap(): number;
  places(): number;
  poses(): number;
  serials(): number;
  fell_count(): number;
  fell(): number;
  knock_count(): number;
  knocks(): number;
  facts(): number;
  hash(): number;
}

/** A file with nothing in it but one SIMD instruction. */
const SIMD = new Uint8Array([
  0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15,
  253, 98, 11,
]);

/** Can this browser run it? Not on iPhones before iOS 16.4. Ask before you show an empty box. */
export function canPlay(): boolean {
  try {
    return typeof WebAssembly === "object" && WebAssembly.validate(SIMD);
  } catch {
    return false;
  }
}

let file: Promise<WebAssembly.Module> | null = null;

/**
 * Gets the physics (about 57 KB) the first time, and only then: call it when somebody opens a machine. It
 * fails when the file cannot be fetched, and tries again the next time.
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

/** Every box is an instance of its own, with its own memory: it goes when nobody holds it. */
function engine(module: WebAssembly.Module): Engine {
  const start = (shapes: readonly ToyShape[]) => {
    const w = new WebAssembly.Instance(module).exports as unknown as Exports;
    for (const { limbs, blocks = [], weight, grip, rolls } of shapes) {
      const numbers = [
        ...limbs.flatMap(({ a, b = a, r }) => [...a, ...b, r]),
        ...blocks.flatMap(({ at, size, r, lean = 0 }) => [
          ...[...at, ...size, r],
          ...[0, 0, Math.sin(lean / 2), Math.cos(lean / 2)],
        ]),
      ];
      const at = w.input(numbers.length * 4);
      const view = new DataView(w.memory.buffer, at, numbers.length * 4);
      for (const [k, n] of numbers.entries()) view.setFloat32(k * 4, n, true);
      w.kind(limbs.length, weight, grip, rolls);
    }
    return w;
  };
  const ready = (w: Exports, { grab = 1, pace = 1 }: ClawSetup = {}) => {
    w.claw(grab, pace);
    return box(w);
  };
  return {
    open({ seed, shapes, toys, full = false, claw }) {
      const w = start(shapes);
      write(w, toys);
      w.open(seed >>> 0, toys.length, full ? 1 : 0);
      return ready(w, claw);
    },
    load(saved, { seed, shapes, only, claw }) {
      const bytes = only ? without(saved, only) : saved;
      const w = start(shapes);
      const at = w.input(bytes.length);
      new Uint8Array(w.memory.buffer, at, bytes.length).set(bytes);
      return w.load(seed >>> 0, bytes.length) === 1 ? ready(w, claw) : null;
    },
  };
}

/** Toys, as the input of the next call. */
function write(w: Exports, toys: readonly Toy[]) {
  const at = w.input(toys.length * 4);
  // Not a Uint16Array: the place need not be even.
  const view = new DataView(w.memory.buffer, at, toys.length * 4);
  for (const [i, { kind, tag }] of toys.entries()) {
    view.setUint16(i * 4, kind, true);
    view.setUint16(i * 4 + 2, tag, true);
  }
}

const floats = (w: Exports, at: number, count: number) =>
  new Float32Array(w.memory.buffer, at, count);

function readFacts(w: Exports): Facts {
  let at = w.facts();
  /** The next number. The order is that of `facts` in `web.rs`. */
  const next = () => {
    at += 4;
    return floats(w, at - 4, 1)[0] as number;
  };
  const list = <T>(count: number, one: () => T) => Array.from({ length: count }, one);
  const point = (): Point => [next(), next(), next()];
  const [halfWidth, halfDepth] = [next(), next()];
  const [x, z, rim, thick, bottom] = [next(), next(), next(), next(), next()];
  return {
    ...{ halfWidth, halfDepth, hole: { x, z, rim, thick, bottom }, rail: next() },
    home: { x: next(), z: next() },
    reach: { x: next(), back: next(), front: next() },
    rope: { short: next(), tied: next() },
    claw: list(next(), () => list(next(), () => ({ a: point(), b: point(), r: next() }))),
  };
}

function box(w: Exports): Box {
  const facts = readFacts(w);
  let fallen: Fallen[] = [];
  let knocks: Knock[] = [];
  return {
    facts,
    step() {
      w.step();
      const [fell, hits] = [w.fell_count(), w.knock_count()];
      fallen = [];
      knocks = [];
      if (fell > 0) {
        const n = floats(w, w.fell(), fell * 3);
        for (let i = 0; i < n.length; i += 3) {
          const [kind, tag, serial] = n.subarray(i, i + 3) as unknown as [number, number, number];
          fallen.push({ kind, tag, serial });
        }
      }
      if (hits > 0) {
        const n = floats(w, w.knocks(), hits * 6);
        for (let i = 0; i < n.length; i += 6) {
          const [speed, x, y, z, kind, on] = n.subarray(i, i + 6) as unknown as Six;
          knocks.push({ speed, x, y, z, kind: kind < 0 ? null : kind, on: ON[on] ?? "glass" });
        }
      }
    },
    get fallen() {
      return fallen;
    },
    get knocks() {
      return knocks;
    },
    stick: (x, z) => w.stick(x, z),
    drop: () => w.drop_claw() === 1,
    pour(toys) {
      write(w, toys);
      w.pour(toys.length);
    },
    nudge: (least) => w.nudge(least),
    get phase() {
      return PHASES[w.phase()] ?? "steer";
    },
    get since() {
      return w.since();
    },
    get pouring() {
      return w.pouring() === 1;
    },
    get holds() {
      return w.holds() === 1;
    },
    get left() {
      return w.left();
    },
    get places() {
      return w.places();
    },
    poses: () => floats(w, w.poses(), HEAD + (facts.claw.length + w.places()) * POSE),
    serials: () => new Uint32Array(w.memory.buffer, w.serials(), w.places()),
    save() {
      const size = w.save();
      return new Uint8Array(w.memory.buffer, w.saved(), size).slice() as Uint8Array<ArrayBuffer>;
    },
    hash: () => w.hash() >>> 0,
    overlap: () => w.overlap(),
  };
}

type Six = [number, number, number, number, number, number];
