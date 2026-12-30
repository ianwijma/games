/**
 * A real ball in the wheel: it leaves the rim, rolls down, hits a pin, jumps over the frets and drops. One
 * ball and round things only, so it is small and very fast. The same start ends the same on every device.
 * Centimetres and seconds; x to the right, y up, z to the player. An angle grows clockwise, seen from above.
 */
import { BALL, FRETS, PINS, POCKETS, RINGS, type Stuff } from "./bowl";
import { cos, sin, TURN } from "./exact";

/** Steps in a second. */
export const STEPS = 1000;
/** Every so many steps the place of the ball is written down. */
export const EVERY = 4;
/** Closer to the middle than this, it needs all those steps. */
const NEAR = 31;
const GRAVITY = 981;

/**
 * How much of its speed it keeps when it hits something, how much grip there is, and what rolling costs. Chosen
 * so that it does what real balls were measured to do: after it touches the numbers it goes about 9 pockets
 * further, sometimes 40, with about 12 loud ticks in a second and a half.
 */
export const FEEL: Record<Stuff, { bounce: number; grip: number; drag: number }> = {
  wood: { bounce: 0.42, grip: 0.2, drag: 0.012 },
  ring: { bounce: 0.75, grip: 0.06, drag: 0.03 },
  pocket: { bounce: 0.78, grip: 0.05, drag: 0.02 },
  fret: { bounce: 0.9, grip: 0.03, drag: 0.012 },
  pin: { bounce: 0.6, grip: 0.12, drag: 0.012 },
};
/** A touch softer than this has no bounce in it. */
const SOFT = 7;

/** The slope as numbers: its steepness decides when the ball leaves the rim. */
const [HIGH_R, HIGH_Y] = RINGS.slope.from;
const [LOW_R, LOW_Y] = RINGS.slope.to;
const LONG = Math.sqrt((HIGH_R - LOW_R) ** 2 + (HIGH_Y - LOW_Y) ** 2);
/** The way straight up from the slope: so much to the middle, and so much up. */
const IN = (HIGH_Y - LOW_Y) / LONG;
const UP = (HIGH_R - LOW_R) / LONG;
/** Where the middle of the ball is when it rolls along the rim. */
export const RIM = { r: HIGH_R - BALL, y: HIGH_Y - (BALL * IN) / UP + BALL / UP } as const;
/** Slower than this (radians a second) it cannot stay up there. */
export const LEAVES = Math.sqrt((GRAVITY * IN) / UP / RIM.r);

const LINES = Object.values(RINGS).map(({ from, to, stuff, turns }) => {
  const [dr, dy] = [to[0] - from[0], to[1] - from[1]];
  return {
    ...{ r: from[0], y: from[1], dr, dy, l: dr * dr + dy * dy, turns, stuff },
    // Further in or out than this the ball cannot touch it.
    ...{ least: Math.min(from[0], to[0]) - BALL, most: Math.max(from[0], to[0]) + BALL },
  };
});
/** The frets, by their direction. Fret `k` is before pocket `k`. The first one is there twice. */
const EDGES = Array.from({ length: POCKETS + 1 }, (_, k) => {
  const a = (((k % POCKETS) - 0.5) * TURN) / POCKETS;
  return { c: cos(a), s: sin(a) };
});
/** The pins as lines with a thickness: from one end, and the way to the other. */
export const PIN_LINES = Array.from({ length: PINS.many }, (_, k) => {
  const a = ((k + 0.5) * TURN) / PINS.many;
  const [c, s] = [cos(a), sin(a)];
  const y = LOW_Y + ((PINS.at - LOW_R) * IN) / UP - PINS.sunk;
  // One lies along the round, the next one points up the slope.
  const [wx, wy, wz] = k % 2 === 1 ? [-s, 0, c] : [c * UP, IN, s * UP];
  const half = PINS.long;
  return {
    ...{ x: c * PINS.at - wx * half, y: y - wy * half, z: s * PINS.at - wz * half },
    ...{ dx: 2 * wx * half, dy: 2 * wy * half, dz: 2 * wz * half, l: 4 * half * half },
  };
});

/** How the ball leaves the rim. */
export interface Start {
  /** Where on the round, and how fast it goes round: more than 0. */
  angle: number;
  speed: number;
  /** Where the middle of pocket 0 is at that moment, and how fast the numbers turn: less than 0. */
  wheel: number;
  turn: number;
}
/** Something that is hit. */
export interface Knock {
  what: Stuff;
  /** Seconds after it left the rim. */
  at: number;
  /** How hard, in centimetres a second. */
  hard: number;
  x: number;
}
export interface Landed {
  pocket: number;
  /** Seconds from the rim until it lies still. */
  seconds: number;
}
export interface Track {
  /** x, y, z, every `EVERY` steps. */
  places: number[];
  knocks: Knock[];
}

/** Where the ball is, how fast it goes, and how it spins. */
export interface Rolling {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  wx: number;
  wy: number;
  wz: number;
}

/**
 * It touches something: `n` is the way from there to the middle of the ball, `deep` how far it is in it, and
 * `turn` how fast that turns. Gives how hard it was.
 */
function touch(
  b: Rolling,
  nx: number,
  ny: number,
  nz: number,
  deep: number,
  turn: number,
  what: Stuff,
): number {
  b.x += nx * deep;
  b.y += ny * deep;
  b.z += nz * deep;
  const cx = -nx * BALL;
  const cy = -ny * BALL;
  const cz = -nz * BALL;
  // The speed of the ball there, against what it touches.
  const rx = b.vx + b.wy * cz - b.wz * cy + turn * (b.z + cz);
  const ry = b.vy + b.wz * cx - b.wx * cz;
  const rz = b.vz + b.wx * cy - b.wy * cx - turn * (b.x + cx);
  const into = rx * nx + ry * ny + rz * nz;
  if (into >= 0) return 0;
  const hard = -into;
  const { bounce, grip, drag } = FEEL[what];
  const push = hard * (1 + (bounce * hard) / (hard + SOFT));
  const gx = rx - into * nx;
  const gy = ry - into * ny;
  const gz = rz - into * nz;
  const slip = Math.sqrt(gx * gx + gy * gy + gz * gz);
  let jx = 0;
  let jy = 0;
  let jz = 0;
  if (slip > 1e-9) {
    // Two sevenths of it stops a full ball from slipping. With less grip it slips on.
    const rub = -Math.min(grip * push, (slip * 2) / 7) / slip;
    jx = gx * rub;
    jy = gy * rub;
    jz = gz * rub;
  }
  b.vx += nx * push + jx;
  b.vy += ny * push + jy;
  b.vz += nz * push + jz;
  const k = 2.5 / (BALL * BALL);
  const wx = b.wx + (cy * jz - cz * jy) * k;
  const wy = b.wy + (cz * jx - cx * jz) * k + turn;
  const wz = b.wz + (cx * jy - cy * jx) * k;
  // What is lost of rolling, against the thing under it.
  const spin = Math.sqrt(wx * wx + wy * wy + wz * wz);
  const keeps = spin > 1e-9 ? Math.max(0, 1 - (drag * push * 2.5) / BALL / spin) : 1;
  b.wx = wx * keeps;
  b.wy = wy * keeps - turn;
  b.wz = wz * keeps;
  return hard;
}

/** Lets it fall. Null: it did not come to rest in a pocket within `most` seconds. */
export function fall(start: Start, most: number, track?: Track): Landed | null {
  const { turn } = start;
  const c0 = cos(start.angle);
  const s0 = sin(start.angle);
  const v0 = start.speed * RIM.r;
  // It rolls: where it touches the slope it stands still.
  const roll = v0 / BALL;
  const ball: Rolling = {
    ...{ x: RIM.r * c0, y: RIM.y, z: RIM.r * s0 },
    ...{ vx: -v0 * s0, vy: 0, vz: v0 * c0 },
    ...{ wx: roll * UP * c0, wy: roll * IN, wz: roll * UP * s0 },
  };
  return goOn(ball, { wheel: start.wheel, turn }, most, track);
}

/**
 * Lets this ball go on from where it is, until it lies still or `most` seconds are over. The ball that you
 * give is then where it came.
 */
export function goOn(
  b: Rolling,
  { wheel, turn }: { wheel: number; turn: number },
  most: number,
  track?: Track,
): Landed | null {
  let pocket = -1;
  let calm = 0;
  let t = 0;
  let lastWhat: Stuff | null = null;
  let lastAt = -1;
  const heard = (what: Stuff, hard: number) => {
    if (!track || hard <= 5 || (what === lastWhat && t - lastAt < 0.012)) return;
    track.knocks.push({ what, at: t, hard, x: b.x });
    lastWhat = what;
    lastAt = t;
  };

  const steps = Math.floor(most * STEPS);
  let step = 2;
  let r: number = RIM.r;
  for (let n = 0; n < steps; n += step) {
    if (track && n % EVERY === 0) track.places.push(b.x, b.y, b.z);
    // On the wood it does with steps twice as big.
    step = r > NEAR && n % 2 === 0 ? 2 : 1;
    const dt = step / STEPS;
    t = (n + step) / STEPS;
    b.vy -= GRAVITY * dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.z += b.vz * dt;

    r = Math.sqrt(b.x * b.x + b.z * b.z);
    // Out of the wheel. A normal throw does not do that, and then this is not the way to show.
    if (r > HIGH_R || b.y > 16) return null;
    const ox = b.x / r;
    const oz = b.z / r;
    for (let k = 0; k < LINES.length; k++) {
      const line = LINES[k] as (typeof LINES)[number];
      if (r < line.least || r > line.most) continue;
      const lr = r - line.r;
      const ly = b.y - line.y;
      let part = (lr * line.dr + ly * line.dy) / line.l;
      part = part < 0 ? 0 : Math.min(part, 1);
      const dr = lr - part * line.dr;
      const dy = ly - part * line.dy;
      const far = dr * dr + dy * dy;
      if (far >= BALL * BALL || far === 0) continue;
      const d = Math.sqrt(far);
      const n1 = dr / d;
      const hard = touch(b, n1 * ox, dy / d, n1 * oz, BALL - d, line.turns ? turn : 0, line.stuff);
      if (track) heard(line.stuff, hard);
    }

    if (r > PINS.at - 4 && r < PINS.at + 4) {
      for (let k = 0; k < PINS.many; k++) {
        const pin = PIN_LINES[k] as (typeof PIN_LINES)[number];
        const ax = b.x - pin.x;
        const ay = b.y - pin.y;
        const az = b.z - pin.z;
        let part = (ax * pin.dx + ay * pin.dy + az * pin.dz) / pin.l;
        part = part < 0 ? 0 : Math.min(part, 1);
        const dx = ax - part * pin.dx;
        const dy = ay - part * pin.dy;
        const dz = az - part * pin.dz;
        const far = dx * dx + dy * dy + dz * dz;
        const both = BALL + PINS.thick;
        if (far >= both * both || far === 0) continue;
        const d = Math.sqrt(far);
        const hard = touch(b, dx / d, dy / d, dz / d, both - d, 0, "pin");
        if (track) heard("pin", hard);
      }
    }

    if (r > FRETS.to + 1.2 || r < FRETS.from - 1.2 || b.y > FRETS.high + BALL) {
      pocket = -1;
      calm = 0;
      continue;
    }
    // As the wheel sees it.
    const wc = cos(wheel + turn * t);
    const ws = sin(wheel + turn * t);
    const x = b.x * wc + b.z * ws;
    const z = b.z * wc - b.x * ws;
    if (pocket < 0) {
      // It comes down here: the pocket whose middle points the most to the ball.
      let best = -Infinity;
      for (let k = 0; k < POCKETS; k++) {
        const p = EDGES[k] as (typeof EDGES)[number];
        const q = EDGES[k + 1] as (typeof EDGES)[number];
        const on = x * (p.c + q.c) + z * (p.s + q.s);
        if (on > best) {
          best = on;
          pocket = k;
        }
      }
    }
    for (let k = 0; k < 2; k++) {
      const p = EDGES[pocket] as (typeof EDGES)[number];
      const q = EDGES[pocket + 1] as (typeof EDGES)[number];
      if (p.c * z - p.s * x < 0) pocket = pocket === 0 ? POCKETS - 1 : pocket - 1;
      else if (q.c * z - q.s * x > 0) pocket = pocket === POCKETS - 1 ? 0 : pocket + 1;
      else break;
    }
    for (let k = 0; k < 2; k++) {
      const e = EDGES[pocket + k] as (typeof EDGES)[number];
      const along = x * e.c + z * e.s;
      const off = e.c * z - e.s * x;
      const top = FRETS.high - FRETS.thick;
      const da = along < FRETS.from ? along - FRETS.from : along > FRETS.to ? along - FRETS.to : 0;
      const dy = b.y > top ? b.y - top : 0;
      const far = da * da + dy * dy + off * off;
      const both = BALL + FRETS.thick;
      if (far >= both * both || far === 0) continue;
      const d = Math.sqrt(far);
      // Along the fret and off it, and then back to the room.
      const fx = (da * e.c - off * e.s) / d;
      const fz = (da * e.s + off * e.c) / d;
      const hard = touch(b, fx * wc - fz * ws, dy / d, fz * wc + fx * ws, both - d, turn, "fret");
      if (track) heard("fret", hard);
    }
    // Does it lie still in there?
    const ux = b.vx + turn * b.z;
    const uz = b.vz - turn * b.x;
    const low = b.y < BALL + 0.25 && r > FRETS.from && r < FRETS.to;
    calm = low && ux * ux + b.vy * b.vy + uz * uz < 9 ? calm + 1 : 0;
    if (calm > STEPS * 0.12) return { pocket, seconds: t - 0.12 };
  }
  return null;
}
