/**
 * The physics of loose things with flat sides, in the browser. The engine itself is Rust (`engine/`); this is
 * its other side, and the only file that knows how it writes things down. Centimetre, gram, second. x goes to
 * the right, y up, and z to the player.
 */
import type { Quat, Three } from "./turn";

/** What something is made of. */
export interface Stuff {
  /** Two things together: the root of the one times the other. */
  grip: number;
  /** How much of its speed it gets back, from 0 to 1. Two things together: the highest of the two. */
  bounce: number;
}
export interface Loose extends Stuff {
  /** Its middle. */
  at: Three;
  turn?: Quat;
  /** Gram. */
  weight: number;
  /** What holds back rolling and spinning, as a part of its size. Default 0: it is hard. */
  rolls?: number;
}
/** Whole sizes: over the width, up, and to the player. `round`: how round its edges are. */
export interface LooseBlock extends Loose {
  size: Three;
  round: number;
}
export interface LooseBall extends Loose {
  /** Half its width. */
  radius: number;
}
/** Whole sizes. Its own y goes from the bottom to the top. `round`: how round its rim is. */
export interface LooseCan extends Loose {
  wide: number;
  high: number;
  round: number;
  /** All of its weight is in its skin. Default false: it is full. */
  hollow?: boolean;
}
/** A block that never moves. It may be turned. */
export interface StillBlock extends Stuff {
  at: Three;
  size: Three;
  turn?: Quat;
}

/** Something came against something, at a place where it did not touch before. */
export interface Knock {
  /** How fast they came together, in centimetres a second. */
  speed: number;
  at: Three;
  /** The number of the thing. */
  thing: number;
  /** The other one: a thing, or something that stands still. Both by their number. */
  other: { thing: number } | { still: number };
}

/** Numbers of one thing in `poses`: x y z, its turn, how fast it goes, and how fast it turns. */
export const POSE = 13;

export interface World {
  /** Returns its number. Those of what stands still are a row of their own. */
  still(block: StillBlock): number;
  /** Returns its number. It may not begin inside another thing: two blocks deep in each other stay like that. */
  block(block: LooseBlock): number;
  ball(ball: LooseBall): number;
  can(can: LooseCan): number;
  /**
   * How far a straight line first comes against this thing: from here, `way` (one centimetre long). null: it does
   * not. For what is under a finger, or before a gun.
   */
  line(thing: number, from: Three, way: Three): number | null;
  /** Sets how fast it goes, and how fast it turns (radians a second). */
  kick(thing: number, go: Three, turn: Three): void;
  /** A push at a point in the world: gram times centimetres a second. */
  push(thing: number, at: Three, push: Three): void;
  remove(thing: number): void;
  /** One picture. After it, `knocks` is about this one. */
  frame(): void;
  readonly knocks: readonly Knock[];
  /** `POSE` numbers for every thing. Only good until the next call: copy what you keep. */
  poses(): Float32Array;
}

export interface Engine {
  /**
   * An empty world. The one before it is gone then: an engine has one at a time. `parts`: pictures in 1/60 of a
   * second. It is the same work and the same end, but you can look more often. Only with a fast ball or can the
   * end is another one.
   */
  open(parts?: 1 | 2 | 4): World;
}

/** What `engine/src/web.rs` offers. */
interface Exports {
  memory: WebAssembly.Memory;
  open(parts: number): void;
  still(...n: number[]): void;
  ball(...n: number[]): number;
  block(...n: number[]): number;
  can(...n: number[]): number;
  line(...n: number[]): number;
  kick(...n: number[]): void;
  push(...n: number[]): void;
  remove(thing: number): void;
  frame(): void;
  poses(): number;
  knock_count(): number;
  knocks(): number;
}

/** A file with nothing in it but one SIMD instruction. */
const SIMD = new Uint8Array([
  0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15,
  253, 98, 11,
]);
/** Can this browser run it? Not on iPhones before iOS 16.4. Ask before you show an empty table. */
export function canPlay(): boolean {
  try {
    return typeof WebAssembly === "object" && WebAssembly.validate(SIMD);
  } catch {
    return false;
  }
}

let file: Promise<WebAssembly.Module> | null = null;
/**
 * Gets the physics (about 44 KB) the first time, and only then. It fails when the file cannot be fetched, and
 * tries again the next time.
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

const STRAIGHT: Quat = [0, 0, 0, 1];

function engine(module: WebAssembly.Module): Engine {
  const w = new WebAssembly.Instance(module).exports as unknown as Exports;
  let now = 0;
  const floats = (at: number, many: number) => new Float32Array(w.memory.buffer, at, many);
  return {
    open(parts = 1) {
      const mine = ++now;
      w.open(parts);
      let [things, stills] = [0, 0];
      let knocks: Knock[] = [];
      const own = () => {
        if (mine !== now) throw new Error("This world is gone: the engine opened another one");
        return w;
      };
      return {
        still({ at, size, turn = STRAIGHT, grip, bounce }) {
          own().still(...at, ...size, ...turn, grip, bounce);
          return stills++;
        },
        block({ at, turn = STRAIGHT, size, round, weight, grip, bounce, rolls = 0 }) {
          own().block(...size, round, weight, grip, bounce, rolls, ...at, ...turn);
          return things++;
        },
        ball({ at, radius, weight, grip, bounce, rolls = 0 }) {
          own().ball(radius, weight, grip, bounce, rolls, ...at);
          return things++;
        },
        can({ at, turn = STRAIGHT, wide, high, round, hollow, weight, grip, bounce, rolls = 0 }) {
          const skin = hollow ? 1 : 0;
          own().can(wide, high, round, skin, weight, grip, bounce, rolls, ...at, ...turn);
          return things++;
        },
        line(thing, from, way) {
          const far = own().line(thing, ...from, ...way);
          return far < 0 ? null : far;
        },
        kick: (thing, go, turn) => own().kick(thing, ...go, ...turn),
        push: (thing, at, push) => own().push(thing, ...at, ...push),
        remove: (thing) => own().remove(thing),
        frame() {
          own().frame();
          const many = w.knock_count();
          knocks = [];
          if (many === 0) return;
          const n = floats(w.knocks(), many * 7);
          for (let i = 0; i < n.length; i += 7) {
            const [speed, x, y, z, thing, kind, other] = n.subarray(i, i + 7) as unknown as Seven;
            const at: Three = [x, y, z];
            knocks.push({
              ...{ speed, at, thing },
              other: kind === 0 ? { thing: other } : { still: other },
            });
          }
        },
        get knocks() {
          return knocks;
        },
        poses: () => floats(own().poses(), things * POSE),
      };
    },
  };
}
type Seven = [number, number, number, number, number, number, number];
