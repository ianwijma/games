/**
 * One whole spin: the ball is thrown, rolls along the rim, falls, and lies still in the number that was
 * drawn. Nobody steers it there. A wheel looks the same 37 times around, so a ball that rolls a hair less
 * easily ends in another pocket. This tries such balls, real ones from beginning to end, until one falls
 * in that number by itself. Every page finds the same one. Pure.
 */
import { EVERY, fall, type Knock, LEAVES, RIM, STEPS, type Track } from "./ball";
import { FRETS, pocketOf } from "./bowl";
import { cos, luck, sin, TURN } from "./exact";

/** What slows a ball on the rim: the wood always, and the air more when it goes fast. */
const [WOOD, AIR] = [0.12, 0.02];
/**
 * The balls that are tried leave the rim so many seconds earlier or later at most, because they roll a bit
 * less or more easily. In that time the ball and the numbers go past each other once, so every pocket is
 * within reach. With much less it is not: a real ball can be foretold a little.
 */
const EARLY = 0.66;
/** The longest and the shortest that a ball may jump over the numbers, in seconds. */
const [SHORTEST, LONGEST] = [0.9, 2.8];
/** The engine takes over a bit before the ball is slow enough to fall, so nothing jumps there. */
const OVER = 1.002;

/** How the ball is thrown. */
export interface Throw {
  /** Where on the round, and how fast it goes, in radians a second. */
  angle: number;
  speed: number;
  /** Where the middle of pocket 0 is at that moment, and how fast the numbers turn: less than 0. */
  wheel: number;
  turn: number;
}
export interface Place {
  x: number;
  y: number;
  z: number;
}
export interface Spin {
  /** Seconds from the throw: when it leaves the rim, touches the numbers, and lies still. */
  leaves: number;
  drops: number;
  lies: number;
  /** Everything it hits, in seconds from the throw. */
  knocks: readonly Knock[];
  /** Where the ball is. After it lies still it goes round with its number. */
  at(seconds: number): Place;
  /** How fast it goes round on the rim, in radians a second. After that 0. */
  speedAt(seconds: number): number;
  /** How many balls were tried. */
  tried: number;
}

/** Where the numbers are, so many seconds after the throw. */
export const wheelAt = ({ wheel, turn }: Throw, seconds: number): number => wheel + turn * seconds;

const EACH = EVERY / STEPS;
/** The ball on the rim until it is almost too slow. After `closed` seconds the friction is `more` times itself. */
function roll({ angle, speed }: Throw, closed: number, more: number) {
  const [angles, speeds] = [[angle], [speed]];
  let [a, v] = [angle, speed];
  while (v > LEAVES * OVER) {
    const by = angles.length * EACH > closed ? more : 1;
    // In the middle of the step it is a bit slower than at its beginning.
    const half = v - (WOOD + AIR * v * v) * by * (EACH / 2);
    v -= (WOOD + AIR * half * half) * by * EACH;
    a += half * EACH;
    angles.push(a);
    speeds.push(v);
  }
  return { angles, speeds, angle: a, speed: v, leaves: (angles.length - 1) * EACH };
}

/** Seconds that a ball with this speed stays on the rim. */
export const rollsFor = (speed: number): number =>
  roll({ angle: 0, speed, wheel: 0, turn: 0 }, Infinity, 1).leaves;

/**
 * Looks for a ball that falls in this number. It can take a while on a slow phone, so ask it for some tries
 * in every picture: there are seconds before the ball leaves the rim. `closed`: from so many seconds after
 * the throw nobody can bet any more, and until then the ball is the same for every number.
 */
export function seekSpin(
  thrown: Throw,
  { number, seed, closed }: { number: number; seed: number; closed: number },
) {
  const dice = luck(seed);
  const wanted = pocketOf(number);
  const left = roll(thrown, Infinity, 1).leaves - closed;
  const hair = Math.min(0.35, EARLY / Math.max(0.1, left));
  let tried = 0;
  return {
    /** Null: not yet. */
    look(tries: number): Spin | null {
      for (let n = 0; n < tries; n++) {
        tried++;
        // The first one is as it was thrown.
        // When it takes this long, the number is hard to reach from here: then look a bit wider.
        const wide = tried > 300 ? hair * 1.8 : hair;
        const more = tried === 1 ? 1 : 1 + (dice() * 2 - 1) * wide;
        const rim = roll(thrown, closed, more);
        const start = {
          ...{ angle: rim.angle, speed: rim.speed, turn: thrown.turn },
          wheel: wheelAt(thrown, rim.leaves),
        };
        const end = fall(start, 9);
        if (end?.pocket !== wanted) continue;
        const track: Track = { places: [], knocks: [] };
        fall(start, 9, track);
        const onto = track.knocks.find((k) => k.what !== "pin" && k.what !== "wood")?.at ?? 0;
        const jumps = end.seconds - onto;
        // Some fall in at once and some never stop. After many tries any of them will do.
        if ((jumps < SHORTEST || jumps > LONGEST) && tried < 400) continue;
        return whole(thrown, rim, track, { onto, seconds: end.seconds, tried });
      }
      return null;
    },
  };
}
/** The same in one go. */
export function findSpin(thrown: Throw, how: Parameters<typeof seekSpin>[1]): Spin {
  const seek = seekSpin(thrown, how);
  for (;;) {
    const spin = seek.look(100);
    if (spin) return spin;
  }
}

/**
 * The ball as long as nobody can know where it ends, not even this page: it only rolls. The one of
 * `seekSpin` is at the same place until `closed`. It never lies still.
 */
export function onlyRolls(thrown: Throw): Spin {
  const rim = roll(thrown, Infinity, 1);
  const { angles, speeds, leaves } = rim;
  return {
    ...{ leaves, drops: Infinity, lies: Infinity, knocks: [], tried: 0 },
    at: (t) => onRim(angles, t),
    speedAt: (t) => (t < leaves ? (speeds[Math.floor(Math.max(0, t) / EACH)] as number) : 0),
  };
}
function onRim(angles: readonly number[], t: number): Place {
  const i = Math.min(Math.max(0, t) / EACH, angles.length - 1);
  const n = Math.floor(i);
  const a = angles[n] as number;
  const now = a + ((angles[n + 1] ?? a) - a) * (i - n);
  return { x: RIM.r * Math.cos(now), y: RIM.y, z: RIM.r * Math.sin(now) };
}

function whole(
  thrown: Throw,
  { angles, speeds, leaves }: ReturnType<typeof roll>,
  { places, knocks }: Track,
  { onto, seconds, tried }: { onto: number; seconds: number; tried: number },
): Spin {
  const last = places.length / 3 - 1;
  const place = (i: number): Place => ({
    ...{ x: places[i * 3] as number, y: places[i * 3 + 1] as number },
    z: places[i * 3 + 2] as number,
  });
  // How it lies in its pocket, as the wheel sees it.
  const rest = place(last);
  const [c, s] = around(-wheelAt(thrown, leaves + last * EACH));
  const [rx, rz] = [rest.x * c - rest.z * s, rest.z * c + rest.x * s];
  return {
    leaves,
    drops: leaves + onto,
    lies: leaves + seconds,
    knocks: knocks.map((k) => ({ ...k, at: leaves + k.at })),
    tried,
    at(t) {
      if (t < leaves) return onRim(angles, t);
      const i = (t - leaves) / EACH;
      const n = Math.floor(i);
      if (n < last) {
        const [a, b, part] = [place(n), place(n + 1), i - n];
        return {
          ...{ x: a.x + (b.x - a.x) * part, y: a.y + (b.y - a.y) * part },
          z: a.z + (b.z - a.z) * part,
        };
      }
      const [c, s] = around(wheelAt(thrown, t));
      return { x: rx * c - rz * s, y: rest.y, z: rz * c + rx * s };
    },
    speedAt(t) {
      return t < leaves ? (speeds[Math.floor(Math.max(0, t) / EACH)] as number) : 0;
    },
  };
}
const around = (angle: number) => [cos(angle), sin(angle)] as const;

/** Where a ball lies in this number: for a page that did not see it fall. */
export function restIn(number: number, wheel: number): Place {
  const a = wheel + (pocketOf(number) * TURN) / 37;
  const r = FRETS.to - 1.2;
  return { x: r * cos(a), y: 1.05, z: r * sin(a) };
}
