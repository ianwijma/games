/**
 * One limp body: thirteen points, held together by sticks that keep their length. A point remembers where it
 * was one step ago, and that is its speed (Verlet). It knows a floor and a few boxes, and nothing of the game.
 * Who gets one, and what it bleeds, is in `dolls.ts`. Why it works like this: docs/crime-or-die/ragdolls.md.
 *
 * Everything lies in flat arrays and a step makes nothing new, so a phone never has to clean up after it.
 */

/** The points, by their number. `L` is the side of `b` above zero, as in `draw/folk/figure.ts`. */
export const PART = {
  head: 0,
  shoulderL: 1,
  shoulderR: 2,
  elbowL: 3,
  elbowR: 4,
  handL: 5,
  handR: 6,
  hipL: 7,
  hipR: 8,
  kneeL: 9,
  kneeR: 10,
  footL: 11,
  footR: 12,
} as const;
export const PARTS = 13;
/** The four that make the trunk. */
const TRUNK = [PART.shoulderL, PART.shoulderR, PART.hipL, PART.hipR] as const;

/** Somebody who stands there: metres ahead, to the side and up, the same as they are drawn. */
const STAND: readonly (readonly [number, number, number])[] = [
  [0.02, 0, 1.62],
  [0, 0.4, 1.3],
  [0, -0.4, 1.3],
  [-0.02, 0.54, 1.07],
  [-0.02, -0.54, 1.07],
  [0.06, 0.54, 0.82],
  [0.06, -0.54, 0.82],
  [0, 0.16, 0.82],
  [0, -0.16, 0.82],
  [0.04, 0.16, 0.44],
  [0.04, -0.16, 0.44],
  [0.02, 0.16, 0.07],
  [0.02, -0.16, 0.07],
];
/** Metres round every point that nothing gets into, and how heavy it is in kilos. */
const ROUND = [0.19, 0.16, 0.16, 0.08, 0.08, 0.08, 0.08, 0.15, 0.15, 0.09, 0.09, 0.08, 0.08];
const KILOS = [6, 13, 13, 2.5, 2.5, 2, 2, 12, 12, 5, 5, 3, 3];
/** How hard the muscles of somebody who stays up pull every point back: the feet stand, the head swings. */
const PULL = [12, 15, 15, 11, 11, 9, 9, 26, 26, 36, 36, 48, 48];

const { head, shoulderL, shoulderR, elbowL, elbowR, handL, handR } = PART;
const { hipL, hipR, kneeL, kneeR, footL, footR } = PART;
/** The sticks. The trunk has all six between its four points, so it never folds. */
const STICKS: readonly (readonly [number, number])[] = [
  [shoulderL, shoulderR],
  [hipL, hipR],
  [shoulderL, hipL],
  [shoulderR, hipR],
  [shoulderL, hipR],
  [shoulderR, hipL],
  [head, shoulderL],
  [head, shoulderR],
  [shoulderL, elbowL],
  [elbowL, handL],
  [shoulderR, elbowR],
  [elbowR, handR],
  [hipL, kneeL],
  [kneeL, footL],
  [hipR, kneeR],
  [kneeR, footR],
];
/** Never closer together than this. Joints that bend only so far, for the price of a stick. */
const APART: readonly (readonly [number, number, number])[] = [
  [head, hipL, 0.66],
  [head, hipR, 0.66],
  [shoulderL, handL, 0.24],
  [shoulderR, handR, 0.24],
  [hipL, footL, 0.38],
  [hipR, footR, 0.38],
  [shoulderL, kneeL, 0.42],
  [shoulderR, kneeR, 0.42],
  [kneeL, kneeR, 0.17],
  [footL, footR, 0.15],
  [elbowL, shoulderR, 0.5],
  [elbowR, shoulderL, 0.5],
];

const far = (i: number, j: number) => {
  const [a, b] = [STAND[i], STAND[j]] as [readonly number[], readonly number[]];
  return Math.hypot(
    (a[0] as number) - (b[0] as number),
    (a[1] as number) - (b[1] as number),
    (a[2] as number) - (b[2] as number),
  );
};
/** Per stick: its two points, its length, and which part of a mistake the first point takes. */
const LINKS = Float64Array.from(
  [
    ...STICKS.map(([i, j]) => [i, j, far(i, j)] as const),
    ...APART.map(([i, j, least]) => [i, j, least] as const),
  ].flatMap(([i, j, long]) => {
    const [a, b] = [1 / (KILOS[i] as number), 1 / (KILOS[j] as number)];
    return [i * 3, j * 3, long, a / (a + b)];
  }),
);
const FIRM = STICKS.length * 4;

const GRAVITY = 9.8;
/** Small steps make stiff sticks, more than many rounds of one big step do. */
export const SUBSTEPS = 2;
const ROUNDS = 2;
/** How rough the street is, and how much of a hard blow comes back. */
const [ROUGH, BOUNCE] = [0.62, 0.22];
/** Metres per second: slower than this nothing bounces, and no point ever goes faster than the other. */
const [DULL, FASTEST] = [1.6, 32];
/** Slower than this for so many seconds, and it lies still. */
const [STILL, QUIET] = [0.28, 0.3];

/** Numbers per box in `Doll.boxes`: middle, direction, half sizes, bottom, top, speed, and what it is. */
export const BOX = 11;
export const MOST_BOXES = 10;
/** What a box is. The front of a car is lower than the rest, so it takes somebody by the legs. */
export const [WALL, THING, CAR] = [0, 1, 2];
/** Metres round a car where somebody who lies flat still counts as under it. */
const UNDER = 0.3;

/**
 * What one body feels of another: balls between their points, and how thick they are. Arms and shins are left
 * out: nobody sees those go through each other, and they are most of the work.
 */
const BALLS: readonly (readonly [parts: readonly number[], thick: number])[] = [
  [[head], 0.19],
  [[shoulderL], 0.15],
  [[shoulderR], 0.15],
  [[shoulderL, shoulderR], 0.17],
  [[shoulderL, shoulderR, hipL, hipR], 0.17],
  [[hipL, hipR], 0.17],
  [[hipL, kneeL], 0.11],
  [[hipR, kneeR], 0.11],
];
/** Metres between two middles from where nothing of them touches. */
const TOUCH = 1.8;
/** How much of an overlap goes in one step, and metres it moves at most. More, and a pile begins to tremble. */
const [PARTS_AT, MOST_AT] = [0.4, 0.03];
/** How rough clothes are, and metres per second that wake up somebody who lay still. */
const [CLOTH, WAKES] = [0.15, 2.5];
/** Which part of its speed a body that touches another loses every step. */
const SOAKS = 0.08;
/** Metres from its spot that a body in a heap may lie: there is no room for all of them on the same one. */
const CROWDED = 1.3;
/** Seconds after which a body lies still, whatever still pushes it. From then on only a new blow moves it. */
export const ENOUGH = 7;

export type Mode =
  /** Nothing holds it up. */
  | "limp"
  /** Muscles keep them on their feet, but a blow goes through them. */
  | "flinch"
  /** Back on their feet. */
  | "rise";

export class Doll {
  /** Where every point is, and where it was one small step ago. Heights count from the street. */
  readonly p = new Float64Array(PARTS * 3);
  private readonly o = new Float64Array(PARTS * 3);
  private readonly from = new Float64Array(PARTS * 3);
  mode: Mode = "limp";
  /** Seconds in this mode. */
  age = 0;
  /** It lies still and costs nothing until something touches it. */
  asleep = false;
  private quiet = 0;
  /** Whom it lies on, and where that one was when it went to sleep. */
  on: Doll | null = null;
  /** Another body pushes against it. */
  private touches = false;
  private readonly bed = { x: 0, y: 0, z: 0 };
  /** The middle of every ball: see `BALLS`. */
  private readonly balls = new Float64Array(BALLS.length * 3);

  /** Where it has to go: the spot everybody agrees on, how fast that moves, and which way they look. */
  readonly root = { x: 0, y: 0, vx: 0, vy: 0, dx: 1, dy: 0, moves: false };
  /** The floor under it: its height at the middle of the trunk, and how it slopes. */
  readonly floor = { z: 0, gx: 0, gy: 0 };
  /** What it can hit. `count` of them count. */
  readonly boxes = new Float64Array(BOX * MOST_BOXES);
  count = 0;

  /** The middle of the trunk, and its speed. */
  x = 0;
  y = 0;
  z = 0;
  vx = 0;
  vy = 0;
  vz = 0;

  /** The hardest blow of the last step: against the floor, and against something upright. */
  readonly fell = { v: 0, part: 0 };
  readonly hit = { v: 0, part: 0, nx: 0, ny: 0, what: WALL };

  /** On their feet at the root, moving along with it. */
  stand() {
    const { p, o, root } = this;
    for (let i = 0; i < PARTS; i++) this.pose(i, p, i * 3);
    const h = 1 / 60 / SUBSTEPS;
    for (let k = 0; k < p.length; k += 3) {
      o[k] = (p[k] as number) - root.vx * h;
      o[k + 1] = (p[k + 1] as number) - root.vy * h;
      o[k + 2] = p[k + 2] as number;
    }
    this.asleep = false;
    this.on = null;
    [this.quiet, this.age] = [0, 0];
    this.measure(h);
  }
  /** Where point `i` of somebody who stands at the root is. */
  private pose(i: number, out: Float64Array, k: number) {
    const { x, y, dx, dy } = this.root;
    const [a, b, z] = STAND[i] as readonly [number, number, number];
    out[k] = x + a * dx - b * dy;
    out[k + 1] = y + a * dy + b * dx;
    out[k + 2] = z + this.floor.z;
  }

  become(mode: Mode) {
    if (mode === "rise") this.from.set(this.p);
    [this.mode, this.age, this.asleep, this.quiet] = [mode, 0, false, 0];
  }

  /** Pushes one point, in metres per second. */
  push(i: number, vx: number, vy: number, vz: number) {
    const { o } = this;
    const h = 1 / 60 / SUBSTEPS;
    const k = i * 3;
    o[k] = (o[k] as number) - vx * h;
    o[k + 1] = (o[k + 1] as number) - vy * h;
    o[k + 2] = (o[k + 2] as number) - vz * h;
    [this.asleep, this.quiet] = [false, 0];
  }
  /**
   * Turns all of it: `over` radians per second head over heels along `(ux, uy)`, with the head going forwards,
   * and `round` like a top.
   */
  spin(ux: number, uy: number, over: number, round: number) {
    const { p, x, y, z } = this;
    for (let i = 0; i < PARTS; i++) {
      const k = i * 3;
      const [ex, ey] = [(p[k] as number) - x, (p[k + 1] as number) - y];
      const up = (p[k + 2] as number) - z;
      const along = ex * ux + ey * uy;
      this.push(i, ux * over * up - ey * round, uy * over * up + ex * round, -over * along);
    }
  }
  /** Everything at once, without any speed: the spot everybody agrees on jumped. */
  shift(dx: number, dy: number, dz: number) {
    const { p, o } = this;
    for (let k = 0; k < p.length; k += 3) {
      p[k] = (p[k] as number) + dx;
      o[k] = (o[k] as number) + dx;
      p[k + 1] = (p[k + 1] as number) + dy;
      o[k + 1] = (o[k + 1] as number) + dy;
      p[k + 2] = (p[k + 2] as number) + dz;
      o[k + 2] = (o[k + 2] as number) + dz;
    }
    [this.x, this.y, this.z] = [this.x + dx, this.y + dy, this.z + dz];
  }

  /**
   * The deck that it lies on moved on: all of it goes along, also when it lies still, and turns round its own middle. So it does not
   * notice anything of it, and nothing wakes up.
   */
  carried(dx: number, dy: number, turned: number) {
    const { x, y, bed, boxes } = this;
    const [c, s] = [Math.cos(turned), Math.sin(turned)];
    const all = [this.p, this.o, this.from, this.balls];
    for (const list of all) {
      for (let k = 0; k < list.length; k += 3) {
        const [ex, ey] = [(list[k] as number) - x, (list[k + 1] as number) - y];
        list[k] = x + dx + ex * c - ey * s;
        list[k + 1] = y + dy + ex * s + ey * c;
      }
    }
    // What stands round it stands on the same deck.
    for (let k = 0; k < this.count * BOX; k += BOX) {
      const [ex, ey] = [(boxes[k] as number) - x, (boxes[k + 1] as number) - y];
      [boxes[k], boxes[k + 1]] = [x + dx + ex * c - ey * s, y + dy + ex * s + ey * c];
      const [ux, uy] = [boxes[k + 2] as number, boxes[k + 3] as number];
      [boxes[k + 2], boxes[k + 3]] = [ux * c - uy * s, ux * s + uy * c];
    }
    [bed.x, bed.y] = [bed.x + dx, bed.y + dy];
    [this.x, this.y] = [x + dx, y + dy];
  }

  /** One step of `dt` seconds. */
  step(dt: number) {
    this.age += dt;
    this.fell.v = 0;
    this.hit.v = 0;
    if (this.asleep) return;
    if (this.mode === "rise") {
      this.lift();
      return;
    }
    const h = dt / SUBSTEPS;
    if (this.mode === "limp") this.steer(dt, h);
    for (let n = 0; n < SUBSTEPS; n++) {
      this.move(h);
      for (let k = 0; k < ROUNDS; k++) this.hold();
      this.touchFloor(h);
      if (this.count > 0) this.touchBoxes(h, n);
    }
    this.measure(h);
    if (this.mode === "limp") this.settle(dt, h);
  }

  /** Bit by bit from how they lay to how they stand. */
  private lift() {
    const { p, o, from, age } = this;
    const t = Math.min(1, age / RISE);
    for (let i = 0; i < PARTS; i++) {
      const k = i * 3;
      this.pose(i, o, k);
      // The feet find the ground first, and the head comes up last.
      const late = ((STAND[i] as readonly number[])[2] as number) * 0.22;
      const own = Math.min(1, Math.max(0, (t - late) / (1 - late)));
      const part = own * own * (3 - 2 * own);
      for (let n = k; n < k + 3; n++) {
        p[n] = (from[n] as number) + ((o[n] as number) - (from[n] as number)) * part;
      }
    }
    o.set(p);
    this.measure(1);
  }

  /** Towards the spot everybody agrees on. It moves the whole body, so it never bends a limb. */
  private steer(dt: number, h: number) {
    const { root, o } = this;
    const [ex, ey] = [root.x - this.x, root.y - this.y];
    const off = Math.hypot(ex, ey);
    if (off > 7) this.shift(ex, ey, 0);
    else if (root.moves || off > (this.touches ? CROWDED - 0.2 : 0.45)) {
      const most = Math.min(1, (6 * dt) / Math.max(0.01, off));
      const part = Math.min(most, 1 - Math.exp(-(root.moves ? 3.5 : 4.5) * dt));
      this.shift(ex * part, ey * part, 0);
    }
    if (!root.moves) return;
    // The same speed too, or it would lie down while the other still slides.
    const part = (1 - Math.exp(-7 * dt)) * h;
    const [px, py] = [(root.vx - this.vx) * part, (root.vy - this.vy) * part];
    for (let k = 0; k < o.length; k += 3) {
      o[k] = (o[k] as number) - px;
      o[k + 1] = (o[k + 1] as number) - py;
    }
  }

  private move(h: number) {
    const { p, o, mode, age } = this;
    const most = FASTEST * h;
    const held = mode === "flinch";
    const drop = GRAVITY * h * h * (held ? 0.15 : 1);
    const target = this.from;
    if (held) for (let i = 0; i < PARTS; i++) this.pose(i, target, i * 3);
    // Weak right after the blow, and then they catch themselves.
    const firm = held ? 0.55 + Math.min(1.2, age * 2.6) : 0;
    for (let i = 0, k = 0; i < PARTS; i++, k += 3) {
      const [x, y, z] = [p[k] as number, p[k + 1] as number, p[k + 2] as number];
      let dx = (x - (o[k] as number)) * 0.9985;
      let dy = (y - (o[k + 1] as number)) * 0.9985;
      let dz = (z - (o[k + 2] as number)) * 0.9985 - drop;
      if (held) {
        const w = (PULL[i] as number) * firm * h;
        const [pull, slow] = [w * w, 1 - Math.min(1, 1.1 * w)];
        dx = dx * slow + ((target[k] as number) - x) * pull;
        dy = dy * slow + ((target[k + 1] as number) - y) * pull;
        dz = dz * slow + ((target[k + 2] as number) - z) * pull;
      }
      const v = dx * dx + dy * dy + dz * dz;
      if (v > most * most) {
        const less = most / Math.sqrt(v);
        dx *= less;
        dy *= less;
        dz *= less;
      }
      o[k] = x;
      o[k + 1] = y;
      o[k + 2] = z;
      p[k] = x + dx;
      p[k + 1] = y + dy;
      p[k + 2] = z + dz;
    }
  }

  /** Every stick back to its own length. The heavy end moves less. */
  private hold() {
    const { p } = this;
    for (let n = 0; n < LINKS.length; n += 4) {
      const [i, j] = [LINKS[n] as number, LINKS[n + 1] as number];
      const long = LINKS[n + 2] as number;
      const dx = (p[j] as number) - (p[i] as number);
      const dy = (p[j + 1] as number) - (p[i + 1] as number);
      const dz = (p[j + 2] as number) - (p[i + 2] as number);
      const now = dx * dx + dy * dy + dz * dz;
      if (n >= FIRM && now >= long * long) continue;
      const is = Math.sqrt(now) || 1e-6;
      const off = (is - long) / is;
      const a = off * (LINKS[n + 3] as number);
      const b = off - a;
      p[i] = (p[i] as number) + dx * a;
      p[i + 1] = (p[i + 1] as number) + dy * a;
      p[i + 2] = (p[i + 2] as number) + dz * a;
      p[j] = (p[j] as number) - dx * b;
      p[j + 1] = (p[j + 1] as number) - dy * b;
      p[j + 2] = (p[j + 2] as number) - dz * b;
    }
  }

  private touchFloor(h: number) {
    const { p, o, floor, fell } = this;
    for (let i = 0, k = 0; i < PARTS; i++, k += 3) {
      const [x, y, z] = [p[k] as number, p[k + 1] as number, p[k + 2] as number];
      const at = floor.z + floor.gx * (x - this.x) + floor.gy * (y - this.y) + (ROUND[i] as number);
      if (z >= at) continue;
      let [dx, dy, dz] = [x - (o[k] as number), y - (o[k + 1] as number), z - (o[k + 2] as number)];
      if (dz < 0) {
        const v = -dz / h;
        if (v > fell.v) [fell.v, fell.part] = [v, i];
        // What it presses on the street with also slows it down.
        const slides = Math.sqrt(dx * dx + dy * dy);
        const less = slides > 0 ? Math.max(0, 1 + (ROUGH * dz) / slides) : 0;
        dx *= less;
        dy *= less;
        dz = v > DULL ? -dz * BOUNCE : 0;
      }
      p[k + 2] = at;
      o[k] = x - dx;
      o[k + 1] = y - dy;
      o[k + 2] = at - dz;
    }
  }

  /** `n`: which small step this is, because a car drives on in between. */
  private touchBoxes(h: number, n: number) {
    const { p, o, boxes, hit } = this;
    for (let b = 0; b < this.count * BOX; b += BOX) {
      const [vx, vy] = [boxes[b + 8] as number, boxes[b + 9] as number];
      const bx = (boxes[b] as number) + vx * h * n;
      const by = (boxes[b + 1] as number) + vy * h * n;
      const [c, s] = [boxes[b + 2] as number, boxes[b + 3] as number];
      const [half, wide] = [boxes[b + 4] as number, boxes[b + 5] as number];
      const [low, top] = [boxes[b + 6] as number, boxes[b + 7] as number];
      const what = boxes[b + 10] as number;
      const [mx, my] = [this.x - bx, this.y - by];
      // Nothing of a body is further than this from its middle.
      if (Math.abs(mx * c + my * s) > half + 1.4 || Math.abs(my * c - mx * s) > wide + 1.4)
        continue;
      // Who lies under a car stays under it. A knee that comes up in there would be put on the roof at once, and
      // the sticks would shoot the rest after it.
      const flat = this.z - this.floor.z < 0.6;
      const [ma, md] = [Math.abs(mx * c + my * s), Math.abs(my * c - mx * s)];
      if (what === CAR && flat && ma < half + UNDER && md < wide + UNDER) continue;
      for (let i = 0, k = 0; i < PARTS; i++, k += 3) {
        const [x, y, z] = [p[k] as number, p[k + 1] as number, p[k + 2] as number];
        const r = ROUND[i] as number;
        const [ex, ey] = [x - bx, y - by];
        const [a, d] = [ex * c + ey * s, ey * c - ex * s];
        const [oa, od] = [half + r - Math.abs(a), wide + r - Math.abs(d)];
        if (oa <= 0 || od <= 0 || z < low) continue;
        const roof = what === CAR && a > half * 0.38 ? low + (top - low) * 0.52 : top;
        const oz = roof + r - z;
        if (oz <= 0) continue;
        let [nx, ny, nz] = [0, 0, 0];
        if (oz < oa && oz < od) nz = 1;
        else if (oa < od) [nx, ny] = a > 0 ? [c, s] : [-c, -s];
        else [nx, ny] = d > 0 ? [-s, c] : [s, -c];
        const deep = nz ? oz : Math.min(oa, od);
        let dx = x - (o[k] as number) - vx * h;
        let dy = y - (o[k + 1] as number) - vy * h;
        let dz = z - (o[k + 2] as number);
        const into = dx * nx + dy * ny + dz * nz;
        if (into < 0) {
          const v = -into / h;
          if (nz === 0 && v > hit.v) {
            hit.v = v;
            hit.part = i;
            hit.nx = nx;
            hit.ny = ny;
            hit.what = what;
          }
          const back = v > DULL ? 1 + BOUNCE : 1;
          dx -= into * back * nx;
          dy -= into * back * ny;
          dz -= into * back * nz;
          const less = 1 - Math.min(0.3, (ROUGH * v) / 40);
          dx *= less;
          dy *= less;
          dz *= less;
        }
        p[k] = x + nx * deep;
        p[k + 1] = y + ny * deep;
        p[k + 2] = z + nz * deep;
        o[k] = (p[k] as number) - dx - vx * h;
        o[k + 1] = (p[k + 1] as number) - dy - vy * h;
        o[k + 2] = (p[k + 2] as number) - dz;
      }
    }
  }

  private measure(h: number) {
    const { p, o } = this;
    let [x, y, z, vx, vy, vz] = [0, 0, 0, 0, 0, 0];
    for (const i of TRUNK) {
      const k = i * 3;
      x += p[k] as number;
      y += p[k + 1] as number;
      z += p[k + 2] as number;
      vx += (p[k] as number) - (o[k] as number);
      vy += (p[k + 1] as number) - (o[k + 1] as number);
      vz += (p[k + 2] as number) - (o[k + 2] as number);
    }
    this.x = x / 4;
    this.y = y / 4;
    this.z = z / 4;
    this.vx = vx / 4 / h;
    this.vy = vy / 4 / h;
    this.vz = vz / 4 / h;
  }

  /** Once nothing of it moves it goes to sleep. */
  private settle(dt: number, h: number) {
    const { p, o, root } = this;
    let most = 0;
    for (let k = 0; k < p.length; k += 3) {
      const dx = (p[k] as number) - (o[k] as number);
      const dy = (p[k + 1] as number) - (o[k + 1] as number);
      const dz = (p[k + 2] as number) - (o[k + 2] as number);
      most = Math.max(most, dx * dx + dy * dy + dz * dz);
    }
    const off = Math.hypot(root.x - this.x, root.y - this.y);
    if (this.touches && !root.moves) {
      this.nestle(dt, off);
      return;
    }
    const slow = Math.sqrt(most) / h < STILL && this.z - this.floor.z < 0.6;
    // Against a kerb it can twitch for ever, or never get to its spot. After a while that is enough.
    const still = !root.moves && ((slow && off < 0.6) || this.age > ENOUGH);
    this.quiet = still ? this.quiet + dt : 0;
    if (this.quiet < QUIET) return;
    this.asleep = true;
    o.set(p);
  }
  /**
   * Going to sleep against somebody else. Pushed from two sides they never stop trembling, so what counts is
   * whether they really get anywhere: a look at where every point is, three times a second.
   */
  private nestle(dt: number, off: number) {
    const { p, o, from } = this;
    // Two bodies soak up a lot. Falling is left alone.
    for (let k = 0; k < p.length; k++) {
      if (k % 3 === 2 && (p[k] as number) < (o[k] as number)) continue;
      o[k] = (o[k] as number) + ((p[k] as number) - (o[k] as number)) * SOAKS;
    }
    this.quiet += dt;
    if (this.quiet < QUIET) return;
    this.quiet = 0;
    let most = 0;
    for (let k = 0; k < p.length; k++) {
      most = Math.max(most, Math.abs((p[k] as number) - (from[k] as number)));
    }
    from.set(p);
    if (this.age < ENOUGH && (off > CROWDED || most > 0.045)) return;
    this.asleep = true;
    o.set(p);
    if (this.on) Object.assign(this.bed, { x: this.on.x, y: this.on.y, z: this.on.z });
  }
  /** Whoever they slept on is not there any more, or gets up. */
  get sags(): boolean {
    const { on, bed } = this;
    if (!this.asleep || !on) return false;
    return on.mode !== "limp" || Math.hypot(on.x - bed.x, on.y - bed.y, on.z - bed.z) > 0.12;
  }
  wake() {
    // From the start again, or it would be old enough to stop halfway through a fall.
    [this.asleep, this.quiet, this.on, this.age] = [false, 0, null, 0];
  }

  // --- Lying on each other ---

  /** Works out its balls. Before `press`, once per step. */
  round() {
    const { p, balls } = this;
    if (!this.asleep) [this.on, this.touches] = [null, false];
    BALLS.forEach(([parts], n) => {
      for (let e = 0; e < 3; e++) {
        let sum = 0;
        for (const i of parts) sum += p[i * 3 + e] as number;
        balls[n * 3 + e] = sum / parts.length;
      }
    });
  }
  /** Moves one ball without giving it speed, and then changes its speed. In metres, and metres per small step. */
  private nudge(
    n: number,
    nx: number,
    ny: number,
    nz: number,
    far: number,
    vx: number,
    vy: number,
    vz: number,
  ) {
    const { p, o, balls } = this;
    const [x, y, z] = [nx * far, ny * far, nz * far];
    for (const i of (BALLS[n] as (typeof BALLS)[number])[0]) {
      const k = i * 3;
      p[k] = (p[k] as number) + x;
      p[k + 1] = (p[k + 1] as number) + y;
      p[k + 2] = (p[k + 2] as number) + z;
      o[k] = (o[k] as number) + x - vx;
      o[k + 1] = (o[k + 1] as number) + y - vy;
      o[k + 2] = (o[k + 2] as number) + z - vz;
    }
    balls[n * 3] = (balls[n * 3] as number) + x;
    balls[n * 3 + 1] = (balls[n * 3 + 1] as number) + y;
    balls[n * 3 + 2] = (balls[n * 3 + 2] as number) + z;
  }
  /** How far a ball went in the last small step, along one axis. */
  private goes(n: number, e: number): number {
    const [parts] = BALLS[n] as (typeof BALLS)[number];
    let sum = 0;
    for (const i of parts) sum += (this.p[i * 3 + e] as number) - (this.o[i * 3 + e] as number);
    return sum / parts.length;
  }
  /**
   * Two bodies push each other away. Who sleeps or gets up does not give way, so the other lies on them. `wakes`:
   * a hard blow may wake a sleeper.
   */
  static press(a: Doll, b: Doll, wakes: boolean) {
    const [mx, my, mz] = [a.x - b.x, a.y - b.y, a.z - b.z];
    if (mx * mx + my * my + mz * mz > TOUCH * TOUCH) return;
    const gives = (d: Doll) => (d.asleep || d.mode === "rise" ? 0 : 1);
    let [ga, gb] = [gives(a), gives(b)];
    if (ga + gb === 0) return;
    const h = 1 / 60 / SUBSTEPS;
    // A bit more up than aside, or they would only push each other away over the street.
    const over = mz >= 0 ? 0.12 : -0.12;
    for (let i = 0; i < BALLS.length; i++) {
      for (let j = 0; j < BALLS.length; j++) {
        const thick = (BALLS[i]?.[1] as number) + (BALLS[j]?.[1] as number);
        const dx = (a.balls[i * 3] as number) - (b.balls[j * 3] as number);
        const dy = (a.balls[i * 3 + 1] as number) - (b.balls[j * 3 + 1] as number);
        const dz = (a.balls[i * 3 + 2] as number) - (b.balls[j * 3 + 2] as number);
        const now = dx * dx + dy * dy + dz * dz;
        if (now >= thick * thick) continue;
        [a.touches, b.touches] = [true, true];
        const up = dz + over;
        const long = Math.sqrt(dx * dx + dy * dy + up * up) || 1;
        const [nx, ny, nz] = [dx / long, dy / long, up / long];
        const [vx, vy, vz] = [
          a.goes(i, 0) - b.goes(j, 0),
          a.goes(i, 1) - b.goes(j, 1),
          a.goes(i, 2) - b.goes(j, 2),
        ];
        const into = vx * nx + vy * ny + vz * nz;
        if (wakes && -into / h > WAKES) {
          for (const d of [a, b]) if (d.asleep && d.mode === "limp") d.wake();
          [ga, gb] = [gives(a), gives(b)];
        }
        const [sa, sb] = [ga / (ga + gb), gb / (ga + gb)];
        const far = Math.min(MOST_AT, (thick - Math.sqrt(now)) * PARTS_AT);
        // They do not go further into each other, and drag each other along a bit.
        const stop = into < 0 ? -into * (1 - CLOTH) : 0;
        const drag = into < 0 ? CLOTH : 0;
        const [ex, ey, ez] = [nx * stop - vx * drag, ny * stop - vy * drag, nz * stop - vz * drag];
        if (ga) a.nudge(i, nx, ny, nz, far * sa, ex * sa, ey * sa, ez * sa);
        if (gb) b.nudge(j, nx, ny, nz, -far * sb, -ex * sb, -ey * sb, -ez * sb);
        if (nz > 0.35 && ga) a.on = b;
        else if (nz < -0.35 && gb) b.on = a;
      }
    }
  }

  /** How far the worst stick is from its own length, as a part of it. For tests. */
  get strain(): number {
    const { p } = this;
    let most = 0;
    for (let n = 0; n < FIRM; n += 4) {
      const [i, j, long] = [LINKS[n] as number, LINKS[n + 1] as number, LINKS[n + 2] as number];
      const is = Math.hypot(
        (p[j] as number) - (p[i] as number),
        (p[j + 1] as number) - (p[i + 1] as number),
        (p[j + 2] as number) - (p[i + 2] as number),
      );
      most = Math.max(most, Math.abs(is - long) / long);
    }
    return most;
  }
}
/** Seconds to get back on their feet, and seconds of a flinch. */
export const [RISE, FLINCHES] = [0.55, 0.5];
