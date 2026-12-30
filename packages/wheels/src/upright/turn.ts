/**
 * A heavy wheel that stands upright, with pegs around it and a strip of leather at the top. The leather hangs
 * between two pegs. A peg that comes along bends it, and lets go at its tip, or does not get that far and is
 * pushed back. One number moves, so this is all the physics there is. Turns and seconds. Pure, and the same on
 * every device to the last bit: only + - * / and the square root.
 *
 * What it has to do was measured in recordings of three real wheels (`docs/money-wheel/README.md`).
 */
import { luck } from "../roulette/exact";

/** What it is like to turn it. Everything is counted in stops: the way from one peg to the next. */
export interface Feel {
  /** So many stops go around. The pegs may stand somewhere else, but the feel is as if they were these. */
  stops: number;
  /** How much speed it loses, in stops a second every second. A real heavy wheel: 1.1. A light one: 5. */
  slows: number;
  /** Which part of that goes into the leather. The rest is the axle. */
  leather: number;
  /** How much of what the leather took it gives back when it pushes a peg away. */
  gives: number;
  /** The part of a stop in which a peg has the leather in its way. Measured: 0.41, at two wheels. */
  touch: number;
  /** What slows it more when it goes fast, so that a hard swing does not take half a minute. */
  air: number;
  /** How much speed a hand can give it, in turns a second every second. Less is heavier. */
  hand: number;
}

/** Where it stands. */
export interface Stand {
  /** The place on the rim under the leather, in turns since ever. It grows when the wheel turns to the left. */
  at: number;
  /** Turns a second. */
  speed: number;
  /** The tip of the leather is between this peg and the next one, counted since ever. */
  peg: number;
}

/** The leather meets a peg (`tap`, louder when it goes faster), or lets go of one (`slip`, always as loud). */
export interface Tick {
  what: "tap" | "slip";
  at: number;
  /** Stops a second. */
  speed: number;
  peg: number;
}

/** Seconds of one step. A peg at full speed takes ten of them. */
export const STEP = 1 / 1000;
/** Every so many steps of a swing are kept. */
const KEEP = 4;
/** Slower than this it stands, when nothing pushes it. In stops a second. */
const CREEP = 0.02;
/** Nothing takes longer. */
const LONGEST = 40;

/** Where a peg stands since ever: number 0 is the first one, and after a whole turn they come again. */
export function pegAt(pegs: readonly number[], n: number): number {
  const all = pegs.length;
  const round = Math.floor(n / all);
  return round + (pegs[n - round * all] as number);
}
/** The wedge that this peg begins: number `k` is between peg `k` and the next one. */
export const wedgeOf = (pegs: readonly number[], peg: number): number =>
  peg - Math.floor(peg / pegs.length) * pegs.length;

/** Pegs at equal distances. */
export const evenly = (many: number): number[] => Array.from({ length: many }, (_, k) => k / many);

/** A wheel that hangs still with the leather in the middle of this wedge. */
export function standIn(pegs: readonly number[], wedge: number, part = 0.5): Stand {
  const from = pegAt(pegs, wedge);
  return { at: from + (pegAt(pegs, wedge + 1) - from) * part, speed: 0, peg: wedge };
}

/** How far the leather is bent, from -1 to 1. More than 0: by a peg that goes to the left. */
export function bendOf(
  pegs: readonly number[],
  { stops, touch }: Feel,
  { at, peg }: Stand,
): number {
  const next = at - pegAt(pegs, peg + 1);
  if (next > 0) return Math.min(1, (next * stops) / touch);
  const last = at - pegAt(pegs, peg);
  return last < 0 ? Math.max(-1, (last * stops) / touch) : 0;
}

/**
 * One step on, in place. `pull`: what else pushes it, such as a hand, in turns a second every second. `loose`: how
 * easily it turns at speed, 1 is as `feel` says. It never changes the last ticks. True when it stands still.
 */
export function stepOn(
  it: Stand,
  pegs: readonly number[],
  feel: Feel,
  { pull = 0, loose = 1, dt = STEP }: { pull?: number; loose?: number; dt?: number } = {},
  heard?: (what: Tick["what"], peg: number) => void,
): boolean {
  const { stops, slows, leather, gives, touch, air } = feel;
  const speed = it.speed * stops;
  const fast = speed < 0 ? -speed : speed;
  // The leather: a spring that takes a fixed amount for every peg.
  const next = (it.at - pegAt(pegs, it.peg + 1)) * stops;
  const last = (it.at - pegAt(pegs, it.peg)) * stops;
  const bent = next > 0 ? next : last < 0 ? last : 0;
  const stiff = (2 * leather * slows) / (touch * touch);
  let spring = -stiff * bent;
  // What comes back is less than what went in: leather is no steel.
  if (bent * speed < 0) spring *= gives;
  const axle = slows * (1 - leather);
  // At speed no two swings are the same. In the last ticks they are.
  const quick = fast < 6 ? fast / 6 : 1;
  const own = axle + slows * (loose - 1) * quick;
  const drag = (own > axle * 0.1 ? own : axle * 0.1) + air * loose * fast * fast;
  const push = spring + pull * stops;
  const hard = push < 0 ? -push : push;
  if (fast < CREEP && hard <= axle) {
    it.speed = 0;
    return true;
  }
  const way = fast < CREEP ? (push < 0 ? -1 : 1) : speed < 0 ? -1 : 1;
  let now = speed + (push - way * drag) * dt;
  // What only slows it cannot turn it around.
  if (now * way < 0 && push * way >= 0) now = 0;
  it.speed = now / stops;
  const before = bent !== 0;
  it.at += it.speed * dt;
  const on = (it.at - pegAt(pegs, it.peg + 1)) * stops;
  const back = (it.at - pegAt(pegs, it.peg)) * stops;
  if (on > touch) {
    it.peg += 1;
    heard?.("slip", it.peg);
  } else if (back < -touch) {
    heard?.("slip", it.peg);
    it.peg -= 1;
  } else if (!before && (on > 0 || back < 0)) heard?.("tap", on > 0 ? it.peg + 1 : it.peg);
  return false;
}

/**
 * The feel of the game, for a wheel with so many stops: `slows` as a real heavy wheel. The leather is as long on every
 * wheel, so with fewer stops a peg has it in its way for a smaller part of one.
 */
export const feelOf = (stops: number, own: Partial<Feel> = {}): Feel => ({
  ...{ stops, slows: 1.05, leather: 0.68, gives: 0.75, air: 0.017, hand: 9 },
  touch: Math.min(0.5, (0.41 * stops) / 24),
  ...own,
});

/** One whole swing, from letting go until it hangs still. */
export interface Swing {
  /** Seconds until it stands. */
  lasts: number;
  /**
   * From here on everybody can see where it ends: it was pushed back by a peg, or it stands. What the leather gives back is
   * always less than what the next peg asks, so it never goes over one any more. Say nothing before this.
   */
  sure: number;
  /** The wedge that the leather points at then. */
  wedge: number;
  ticks: readonly Tick[];
  /** How it stands, so many seconds after letting go. */
  at(seconds: number): Stand;
  end: Stand;
  /** How many turns it made, whatever the way. */
  turns: number;
  /** How many wheels were tried. */
  tried: number;
}

/** Lets it go, and waits. `loose`: see `stepOn`. */
export function letGo(from: Stand, pegs: readonly number[], feel: Feel, loose = 1): Swing {
  const it: Stand = { at: from.at, speed: from.speed, peg: from.peg };
  const [places, tips]: [number[], number[]] = [[it.at], [it.peg]];
  const ticks: Tick[] = [];
  let n = 0;
  const heard = (what: Tick["what"], peg: number) =>
    ticks.push({ what, at: (n + 1) * STEP, speed: Math.abs(it.speed) * feel.stops, peg });
  const how = { loose };
  let sure = 0;
  while (n < LONGEST / STEP) {
    const still = stepOn(it, pegs, feel, how, heard);
    n++;
    if (sure === 0 && (still || it.speed * from.speed <= 0)) sure = n * STEP;
    if (n % KEEP === 0) {
      places.push(it.at);
      tips.push(it.peg);
    }
    if (still) break;
  }
  places.push(it.at);
  tips.push(it.peg);
  const lasts = n * STEP;
  const each = KEEP * STEP;
  return {
    ...{ lasts, sure: sure || lasts, ticks, end: it, tried: 1 },
    wedge: wedgeOf(pegs, it.peg),
    turns: Math.abs(it.at - from.at),
    at(t) {
      const i = Math.max(0, t) / each;
      const k = Math.floor(i);
      if (k >= places.length - 1 || t >= lasts) return { ...it };
      const [a, b] = [places[k] as number, places[k + 1] as number];
      return { at: a + (b - a) * (i - k), speed: (b - a) / each, peg: tips[k] as number };
    },
  };
}

/** Only where it ends, for who tries many. */
function ends(from: Stand, pegs: readonly number[], feel: Feel, loose: number): number {
  const it: Stand = { at: from.at, speed: from.speed, peg: from.peg };
  const how = { loose };
  for (let n = 0; n < LONGEST / STEP; n++) if (stepOn(it, pegs, feel, how)) break;
  return wedgeOf(pegs, it.peg);
}

/**
 * A swing that ends in the wedge that was drawn. Nobody steers it, and nobody chooses how close it comes to the
 * next one: an axle never turns exactly as easily twice, so this lets such wheels go, real ones from beginning to
 * end, until one of them stops there by itself. In `wide` it says how different they are.
 */
export function seekSwing(
  from: Stand,
  pegs: readonly number[],
  feel: Feel,
  { wedge, seed }: { wedge: number; seed: number },
) {
  const dice = luck(seed);
  let tried = 0;
  return {
    /** Tries so many. Null: not yet. */
    look(tries: number): Swing | null {
      for (let n = 0; n < tries; n++) {
        tried++;
        // Far away wedges need another wheel than close ones: look wider when it takes long.
        const wide = Math.min(0.8, WIDE * (1 + Math.floor(tried / 150) * 0.35));
        const loose = 1 + (dice() * 2 - 1) * wide;
        if (ends(from, pegs, feel, loose) !== wedge) continue;
        return { ...letGo(from, pegs, feel, loose), tried };
      }
      return null;
    },
  };
}
/** So much more or less than normal the axle and the air slow it at speed. */
export const WIDE = 0.22;

/** The same in one go. */
export function findSwing(
  from: Stand,
  pegs: readonly number[],
  feel: Feel,
  how: { wedge: number; seed: number },
): Swing {
  const seek = seekSwing(from, pegs, feel, how);
  for (;;) {
    const swing = seek.look(50);
    if (swing) return swing;
  }
}

/**
 * A hand on the wheel. It is heavy: it comes after your finger a bit later, and when you let go it has its own
 * speed and not that of your finger. The pegs go on ticking under it. In place, for a whole picture.
 */
export function drag(
  it: Stand,
  pegs: readonly number[],
  feel: Feel,
  { to, speed, seconds }: { to: number; speed: number; seconds: number },
  heard?: (what: Tick["what"], peg: number) => void,
): void {
  const steps = Math.max(1, Math.round(seconds / STEP));
  const most = feel.hand;
  for (let n = 0; n < steps; n++) {
    // Where the finger is at this moment of the picture.
    const at = to - speed * (steps - n) * STEP;
    const want = GRIP * GRIP * (at - it.at) + 2 * GRIP * (speed * (1 - LAGS) - it.speed);
    // A hand is only so strong. A finger that goes faster slides over the wood.
    const pull = want > most ? most : want < -most ? -most : want;
    stepOn(it, pegs, feel, { pull }, heard);
  }
}
/** How firmly a hand holds it. */
const GRIP = 36;
/** Which part of the speed of the finger it does not know of: so much it comes behind. */
const LAGS = 0.45;
