/**
 * Dice that rattle under a dome. The engine only knows walls that stand still, so all of it is seen from inside the
 * dome: when that goes to the left, the dice are pushed to the right. It knows no numbers, and never needs one.
 */
import { DIE, isFlat } from "../dice/die";
import { type Engine, POSE, type World } from "../engine";
import { about, type Quat, type Three, times } from "../turn";

/** The inside of the dome, in centimetres: a round wall, a slanting part, and a flat top. The floor is at 0. */
export const INSIDE = { radius: 5.3, bend: 4.4, high: 6.6 } as const;
const [SIDES, SLANTS] = [20, 12];
/** Four looks in 1/60 s: a corner of a die goes fast in here. */
const RATE = 240;
/** At most so many looks for one picture: after a page was asleep it does not catch up. */
const MOST = 24;
/** So long they have to lie still before it counts, in seconds of the dice. */
const SURE = 0.1;
/**
 * The fastest that a die goes in here, and turns. Between two looks of the engine a faster one goes further than it is
 * wide, and can end up in another one. Two that are deep in each other stay like that.
 */
const [FASTEST, SPINS] = [330, 60];
/** Deeper in each other than this, and they are pulled apart. Their round edges are not counted, so 0 is too strict. */
const DEEP = 0.16;

export interface Body {
  at: Three;
  turn: Quat;
}
export interface Rattle {
  /** Centimetres a second. */
  hard: number;
  x: number;
  against: "floor" | "dome" | "die";
}

const dot = (a: Three, b: Three) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Three, b: Three): Three => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const axesOf = ([x, y, z, w]: Quat): Three[] => [
  [1 - 2 * (y * y + z * z), 2 * (x * y + w * z), 2 * (x * z - w * y)],
  [2 * (x * y - w * z), 1 - 2 * (x * x + z * z), 2 * (y * z + w * x)],
  [2 * (x * z + w * y), 2 * (y * z - w * x), 1 - 2 * (x * x + y * y)],
];
/** How deep two dice are in each other, and the shortest way out for the second one. Null: they are not. */
export function tangled(a: Body, b: Body): { deep: number; way: Three } | null {
  const [p, q] = [axesOf(a.turn), axesOf(b.turn)];
  const off: Three = [b.at[0] - a.at[0], b.at[1] - a.at[1], b.at[2] - a.at[2]];
  if (dot(off, off) > 3 * DIE.size * DIE.size) return null;
  let best: { deep: number; way: Three } | null = null;
  // Two boxes are apart when they are apart along one of their sides, or across two of their edges.
  for (const raw of [...p, ...q, ...p.flatMap((x) => q.map((y) => cross(x, y)))]) {
    const l = Math.sqrt(dot(raw, raw));
    if (l < 0.05) continue;
    const n: Three = [raw[0] / l, raw[1] / l, raw[2] / l];
    const wide = [...p, ...q].reduce((sum, x) => sum + Math.abs(dot(x, n)), 0) * (DIE.size / 2);
    const far = dot(off, n);
    const deep = wide - Math.abs(far);
    if (deep <= 0) return null;
    if (!best || deep < best.deep) best = { deep, way: far < 0 ? [-n[0], -n[1], -n[2]] : n };
  }
  return best;
}

export type Shaker = ReturnType<typeof createShaker>;
export function createShaker(engine: Engine, random: () => number = Math.random) {
  let world: World | null = null;
  let many = 0;
  let calm = 0;
  let left = 0;
  let was: Three = [0, 0, 0];
  const luck = (from: number, to: number) => from + random() * (to - from);

  function open(bodies: readonly Body[]) {
    const w = engine.open(4);
    const glass = { grip: 0.2, bounce: 0.42 };
    const { radius, bend, high } = INSIDE;
    // The floor is the first one: that is how a hit on it is known.
    w.still({ at: [0, -5, 0], size: [40, 10, 40], grip: 0.45, bounce: 0.34 });
    w.still({ at: [0, high + 5, 0], size: [40, 10, 40], ...glass });
    for (let k = 0; k < SIDES; k++) {
      const a = (k / SIDES) * Math.PI * 2;
      const far = radius + 5;
      w.still({
        at: [Math.cos(a) * far, 6, Math.sin(a) * far],
        size: [10, 24, 2 * radius * Math.tan(Math.PI / SIDES) * 1.5],
        turn: about([0, 1, 0], -a),
        ...glass,
      });
    }
    // Where the dome bends over to its top. Without it a die could stick out through the round glass.
    const far = radius - (high - bend) / 2 + 5 * Math.SQRT1_2;
    for (let k = 0; k < SLANTS; k++) {
      const a = (k / SLANTS) * Math.PI * 2;
      w.still({
        at: [Math.cos(a) * far, (high + bend) / 2 + 5 * Math.SQRT1_2, Math.sin(a) * far],
        size: [10, 8, 2 * radius * Math.tan(Math.PI / SLANTS) * 1.4],
        turn: times(about([0, 1, 0], -a), about([0, 0, 1], Math.PI / 4)),
        ...glass,
      });
    }
    const { size, ...stuff } = DIE;
    for (const { at, turn } of bodies) w.block({ ...stuff, size: [size, size, size], at, turn });
    world = w;
    many = bodies.length;
    calm = left = 0;
    was = [0, 0, 0];
  }
  const read = (): Body[] => {
    const p = world?.poses();
    if (!p) return [];
    const n = (k: number, i: number) => p[k * POSE + i] as number;
    return Array.from({ length: many }, (_, k) => ({
      at: [n(k, 0), n(k, 1), n(k, 2)] as const,
      turn: [n(k, 3), n(k, 4), n(k, 5), n(k, 6)] as const,
    }));
  };

  let pulled = 0;
  /** Pulls two that are deep in each other apart, and lets everything go on nearly as fast as it went. */
  function apart(all: readonly Body[], v: Three) {
    const at = all.map((b) => [...b.at] as [number, number, number]);
    let moved = false;
    for (let tries = 0; tries < 6; tries++) {
      let found = false;
      for (let a = 0; a < many; a++) {
        for (let b = a + 1; b < many; b++) {
          const [p, q] = [at[a], at[b]] as [[number, number, number], [number, number, number]];
          const [turnA, turnB] = [(all[a] as Body).turn, (all[b] as Body).turn];
          const one = tangled({ at: p, turn: turnA }, { at: q, turn: turnB });
          if (!one || one.deep < (moved ? 0.02 : DEEP)) continue;
          found = moved = true;
          for (const i of [0, 1, 2] as const) {
            p[i] -= (one.way[i] * (one.deep + 0.04)) / 2;
            q[i] += (one.way[i] * (one.deep + 0.04)) / 2;
          }
          // Not into the glass or the floor: there they would be stuck in something else.
          for (const x of [p, q]) {
            const far = Math.hypot(x[0], x[2]);
            const most = INSIDE.radius - 1.35;
            if (far > most) [x[0], x[2]] = [(x[0] * most) / far, (x[2] * most) / far];
            x[1] = Math.min(INSIDE.high - 1.7, Math.max(0.96, x[1]));
          }
        }
      }
      if (!found) break;
    }
    if (!moved || !world) return;
    pulled++;
    const p = Array.from(world.poses());
    open(all.map(({ turn }, k) => ({ at: at[k] as unknown as Three, turn })));
    was = v;
    for (let k = 0; k < many; k++) {
      const n = (i: number) => (p[k * POSE + i] as number) * 0.6;
      world?.kick(k, [n(7), n(8), n(9)], [n(10), n(11), n(12)]);
    }
  }
  const isOut = ({ at: [x, y, z] }: Body) =>
    !(Math.hypot(x, z) < INSIDE.radius + 0.6 && y > -0.4 && y < INSIDE.high + 0.6);

  return {
    /** These dice are in the dome now. They may not begin in each other. */
    open,
    /** Where they are, seen from the dome. */
    read,
    /** How often two of them had to be pulled apart. For the tests. */
    get pulled() {
      return pulled;
    },
    /** `dt`: seconds of the dice. `v`: how fast the dome goes now, in centimetres for every such second. */
    step(dt: number, v: Three): Rattle[] {
      const w = world;
      if (!w) return [];
      const heard: Rattle[] = [];
      left += dt * RATE;
      const frames = Math.min(MOST, Math.floor(left));
      left = frames === MOST ? 0 : left - frames;
      if (frames === 0) return heard;
      const push: Three = [
        (v[0] - was[0]) / frames,
        (v[1] - was[1]) / frames,
        (v[2] - was[2]) / frames,
      ];
      was = v;
      const pushes = Math.hypot(...push) > 0.001;
      for (let f = 0; f < frames; f++) {
        const p = Array.from(w.poses());
        let moves = false;
        for (let k = 0; k < many; k++) {
          const [vx = 0, vy = 0, vz = 0, wx = 0, wy = 0, wz = 0] = p.slice(
            k * POSE + 7,
            (k + 1) * POSE,
          );
          const go: Three = [vx - push[0], vy - push[1], vz - push[2]];
          const [fast, spins] = [Math.hypot(...go), Math.hypot(wx, wy, wz)];
          if (pushes || fast > FASTEST || spins > SPINS) {
            const g = Math.min(1, FASTEST / (fast || 1));
            const s = Math.min(1, SPINS / (spins || 1));
            w.kick(k, [go[0] * g, go[1] * g, go[2] * g], [wx * s, wy * s, wz * s]);
          }
          moves ||= vx * vx + vy * vy + vz * vz > 1 || wx * wx + wy * wy + wz * wz > 0.36;
        }
        calm = moves || pushes ? 0 : calm + 1;
        w.frame();
        for (const { speed: hard, at, other } of w.knocks) {
          const against = "thing" in other ? "die" : other.still === 0 ? "floor" : "dome";
          heard.push({ hard, x: at[0], against });
        }
      }
      const all = read();
      // Nobody ever saw one get out. If it does, it comes back in.
      if (all.some(isOut)) {
        open(all.map(({ turn }, k) => ({ at: [(k - (many - 1) / 2) * 3.2, 2.4, 0], turn })));
        was = v;
      } else apart(all, v);
      return heard;
    },
    get still() {
      return calm > SURE * RATE;
    },
    /** All of them flat on the floor? One that leans or lies on another one does not count in a casino either. */
    get counts() {
      return read().every(({ at, turn }) => isFlat(turn) && at[1] < DIE.size);
    },
    /** A tap against the dome, so that what leaned falls down. A real shaker does this at the end too. */
    nudge() {
      for (let k = 0; k < many; k++) {
        world?.kick(
          k,
          [luck(-30, 30), luck(60, 120), luck(-30, 30)],
          [luck(-14, 14), luck(-8, 8), luck(-14, 14)],
        );
      }
      calm = 0;
    },
  };
}
