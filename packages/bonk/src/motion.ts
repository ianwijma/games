/**
 * From the rules to a picture: where every head, cap, hammer and star is. The rules know only that somebody was hit; how a hammer
 * comes down, waits and springs back is here.
 */
import type { Point } from "@games/stage";
import type { BonkScene, Put, Turned } from "./draw/drawer";
import { GAP, STAIR, spotOf } from "./draw/machine";
import { CAP_AT, HAMMER, HEAD_HIGH, type Name } from "./draw/toys";
import type { Feel } from "./feel";
import { type Head, HOLES, type Round, smooth, type Told, type Who } from "./round";

/** Where the neck is when he is not out at all, and how far it comes up when all of him is. */
const DOWN = -17.5;
const RISE = 30;
export const neckAt = (up: number) => DOWN + RISE * up;

const ONE: Turned = [1, 0, 0, 0];
const about = (axis: 0 | 1 | 2, a: number): Turned => {
  const s = Math.sin(a / 2);
  return [Math.cos(a / 2), axis === 0 ? s : 0, axis === 1 ? s : 0, axis === 2 ? s : 0];
};
const then = (a: Turned, b: Turned): Turned => [
  a[0] * b[0] - a[1] * b[1] - a[2] * b[2] - a[3] * b[3],
  a[0] * b[1] + a[1] * b[0] + a[2] * b[3] - a[3] * b[2],
  a[0] * b[2] - a[1] * b[3] + a[2] * b[0] + a[3] * b[1],
  a[0] * b[3] + a[1] * b[2] - a[2] * b[1] + a[3] * b[0],
];
const turn = ([w, x, y, z]: Turned, [px, py, pz]: Point): Point => {
  const c: Point = [y * pz - z * py + w * px, z * px - x * pz + w * py, x * py - y * px + w * pz];
  return [
    px + 2 * (y * c[2] - z * c[1]),
    py + 2 * (z * c[0] - x * c[2]),
    pz + 2 * (x * c[1] - y * c[0]),
  ];
};
const plus = (a: Point, b: Point): Point => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

/** Skins, as light. */
const SKINS = [
  [0.86, 0.6, 0.44],
  [0.72, 0.44, 0.28],
  [0.4, 0.21, 0.12],
  [0.92, 0.69, 0.55],
  [0.56, 0.32, 0.19],
] as const;
const skinOf = (id: number) => SKINS[(id * 7) % SKINS.length] as (typeof SKINS)[number];
const CAPS: Record<Who, Name> = { cop: "cap", riot: "helmet", chief: "goldcap", nurse: "nursecap" };

/** Somebody who is no longer in the rules: he was hit, or he got out. */
interface Ghost {
  what: "hit" | "out" | "cured";
  hole: number;
  who: Who;
  id: number;
  up: number;
  t: number;
  grade: number;
  cap: boolean;
}
/** Something that flies and falls. */
interface Loose {
  what: Name;
  at: [number, number, number];
  speed: [number, number, number];
  turn: Turned;
  spin: readonly [axis: 0 | 1 | 2, fast: number];
  size: number;
  t: number;
  lasts: number;
  heavy: number;
  tint?: (typeof SKINS)[number];
}
interface Hammer {
  side: -1 | 1;
  t: number;
  hole: number;
  /** How high what it hits is, before and under the hammer. */
  from: number;
  to: number;
}

/** So long after the hit the hammer is back beside the machine. */
const BACK = 0.55;
/** How far it is lifted, in radians. */
const LIFT = 1.05;
/** You stand over them, so they look up at you. Under the hammer a head lies flatter. */
const LOOKS_UP = 0.44;

export interface MotionOptions {
  feel: Feel;
  /** No shaking, and nothing that bounces around. */
  calm?: boolean;
}

export function createMotion(options: MotionOptions) {
  let { feel, calm = false } = options;
  let ghosts: Ghost[] = [];
  let loose: Loose[] = [];
  /** Heads that are hit and stay, such as one with a helmet: seconds since. */
  const dents = new Map<number, number>();
  const flash = new Array<number>(HOLES).fill(0);
  const hammers: [Hammer, Hammer] = [-1, 1].map((side) => ({
    ...{ side, t: 9, hole: 4, from: 0, to: 0 },
  })) as [Hammer, Hammer];
  let last = 1;
  let shake = { size: 0, t: 9 };
  let now = 0;
  /** Another turn for every star. It is only for the eye. */
  let nth = 0;

  /** How high the head is of what it was, so many seconds after the tap. `stays`: he springs back up. */
  const squashAt = (t: number, stays: boolean, low = feel.squash): number => {
    const s = t - feel.swing;
    if (s < 0) return 1;
    if (s < 0.025) return mix(1, low, s / 0.025);
    if (s < feel.stop) return low;
    const k = s - feel.stop;
    if (stays) return 1 + (low - 1) * Math.exp(-k * 14) * Math.cos(k * (18 + 22 * feel.spring));
    // On his way down he gets long and thin again: he has to fit through the hole.
    return mix(low, 1.12, smooth(k / 0.09));
  };

  const swing = (hole: number, from: number, to: number) => {
    const column = hole % 3;
    const wanted = column === 0 ? 0 : column === 2 ? 1 : 1 - last;
    const busy = (k: number) => (hammers[k as 0] as Hammer).t < feel.swing + feel.stop + 0.03;
    const k = busy(wanted) ? 1 - wanted : wanted;
    last = k;
    Object.assign(hammers[k as 0], { t: 0, hole, from, to });
  };
  const jump = (size: number) => {
    if (calm) return;
    if (size > shake.size * Math.exp(-shake.t * 11)) shake = { size, t: -feel.swing };
  };
  const stars = (at: Point, count: number, fast: number, size = 1) => {
    for (let k = 0; k < count; k++) {
      const a = ((k + (nth % 3) / 3) / count) * Math.PI * 2;
      loose.push({
        ...{ what: "star", at: [at[0] + Math.cos(a) * 4, at[1], at[2] + Math.sin(a) * 4] },
        speed: [
          Math.cos(a) * 46 * fast,
          (34 + 22 * ((k * 7 + nth) % 3)) * fast,
          Math.sin(a) * 46 * fast,
        ],
        ...{ turn: about(2, a), spin: [2, 9], size, t: -feel.swing, lasts: 0.55, heavy: 170 },
      });
    }
    nth++;
  };

  const fly = (what: Name, hole: number, up: number, how: Partial<Loose>) => {
    const spot = spotOf(hole);
    loose.push({
      ...{ what, at: [spot[0], spot[1] + neckAt(up) + CAP_AT * feel.squash + 1, spot[2]] },
      ...{ speed: [(nth++ % 2 ? 1 : -1) * 7, 118, 6], turn: ONE, spin: [0, -7], size: 1 },
      ...{ t: -(feel.swing + feel.stop * 0.6), lasts: 0.75, heavy: 380 },
      ...how,
    });
  };

  const hear = (told: Told) => {
    if (told.what === "peek" || told.what === "over") return;
    if (told.what === "shock") {
      for (let k = 0; k < HOLES; k++) if (k !== told.hole) dents.set(k, 0.02);
      return jump(Math.max(1.4, feel.shake * 2));
    }
    const { hole } = told;
    const [x, y, z] = spotOf(hole);
    if (told.what === "gone") return;
    if (told.what === "whiff") {
      swing(hole, 3, 0.4);
      return jump(feel.shake * 0.35);
    }
    if (told.what === "out" || told.what === "cured") {
      const who = told.what === "cured" ? "nurse" : told.who;
      ghosts.push({ what: told.what, hole, who, id: told.id, up: 1, t: 0, grade: 0, cap: true });
      flash[hole] = 1;
      if (told.what === "out") jump(1.2);
      return;
    }
    const { up, id } = told;
    const neck = neckAt(up);
    const top = Math.max(1, neck + HEAD_HIGH);
    const low = Math.max(0.6, neck + HEAD_HIGH * feel.squash);
    swing(hole, top, low);
    flash[hole] = 1;
    if (told.what === "helmet") {
      dents.set(hole, 0);
      const side = hole % 3 === 0 ? -1 : hole % 3 === 2 ? 1 : nth % 2 ? 1 : -1;
      fly("helmet", hole, up, {
        ...{ at: [x, y + neck + 8, z], speed: [side * 62, 128, 34], spin: [2, -side * 9] },
        ...{ lasts: 1.3, heavy: 300 },
      });
      stars([x, y + low + 2, z], 3, 0.8, 0.8);
      return jump(feel.shake * 0.8);
    }
    const grade = told.what === "bonk" ? told.grade : 0;
    const who = told.what === "bonk" ? told.who : "nurse";
    const cap = feel.cap && who !== "riot";
    ghosts.push({ what: "hit", hole, who, id, up, t: 0, grade, cap: !cap && who !== "riot" });
    if (cap) fly(CAPS[who], hole, up, {});
    const many = feel.stars === 0 ? 0 : feel.stars + grade * 3;
    if (told.what === "bonk" && many > 0)
      stars([x, y + low + 2, z], many, 1 + grade * 0.16, 1 + grade * 0.12);
    jump(feel.shake * (1 + grade * 0.45));
  };

  const head = (
    put: Put,
    at: Point,
    who: Who,
    id: number,
    high: number,
    lean: Turned,
    face: "awake" | "scared" | "out",
    cap: Name | null,
    /** How far he looks up, in radians. */
    looks = LOOKS_UP,
  ) => {
    // What it loses in height goes to the sides.
    const wide = high < 1 ? 1 / Math.sqrt(high) : 1 - (high - 1) * 0.6;
    const size: Point = [wide, high, wide];
    const way = then(lean, about(0, -looks));
    put(`${who}body`, at, lean, size);
    put(who, at, way, size, skinOf(id));
    put(face === "awake" && who === "nurse" ? "kind" : face, at, way, size);
    if (cap) {
      const on: Point = [0, CAP_AT * high, -0.9 * wide];
      put(cap, plus(at, turn(way, on)), way, [wide, Math.sqrt(high), wide]);
    }
  };

  const alive = (put: Put, round: Round, hole: number, it: Head) => {
    const { who, up, age, id } = it;
    const [x, y, z] = spotOf(hole);
    const dent = dents.get(hole);
    const high = dent === undefined ? 1 : squashAt(dent, true, it.who === "riot" ? 0.7 : 0.8);
    const climbs = round.way === "climb";
    // He climbs with one arm and then the other, and at the end he can hardly wait.
    const pull = climbs ? Math.sin(age * (5 + it.speed * 14)) : Math.sin(age * 9 + id);
    const near = climbs ? smooth((up - 0.8) / 0.12) : 0;
    const restless = near * Math.sin(age * 38) * 0.05;
    const lean = calm
      ? ONE
      : then(
          about(2, pull * (climbs ? 0.07 : 0.045) + restless),
          about(0, climbs ? 0.03 * pull : -0.03),
        );
    const neck = y + neckAt(up) + (climbs && !calm ? Math.abs(pull) * 0.5 : 0);
    head(
      put,
      [x, neck, z],
      who,
      id,
      high,
      lean,
      "awake",
      who !== "riot" || it.helmet ? CAPS[who] : null,
    );
    if (climbs && up > 0.42) {
      const grip = smooth((up - 0.42) / 0.06);
      for (const s of [-1, 1]) {
        // The nurse waves: she only wants to get out.
        const waves = who === "nurse" && s > 0;
        const lift = waves ? 11 + Math.max(0, neckAt(up)) * 0.6 : 0;
        const beat = waves && !calm ? Math.sin(now * 13) * 0.5 : 0;
        put(
          "hand",
          [x + s * (waves ? 7.8 : 5.4), y + mix(-2.5, 1.1, grip) + lift, z + 5.4],
          then(about(2, waves ? 0.4 + beat : -s * 0.25), about(1, -s * 0.5)),
          [1, waves ? 1.3 : 1, 1],
        );
      }
    }
  };

  const ghost = (put: Put, it: Ghost) => {
    const [x, y, z] = spotOf(it.hole);
    if (it.what === "hit") {
      const { swing, stop } = feel;
      const high = squashAt(it.t, false);
      const k = it.t - swing - stop;
      const neck = neckAt(it.up);
      const falls = k <= 0 ? 0 : smooth(k / 0.17) ** 1.3;
      const at: Point = [x, y + mix(neck, Math.min(neck, DOWN) - 3, falls), z];
      const face = it.t < swing ? "scared" : "out";
      const cap = it.cap || it.t < swing ? CAPS[it.who] : null;
      // While both stand still he shivers a bit: you see the hit, not a picture that hangs.
      const shivers = !calm && k < 0 && it.t > swing ? Math.sin(it.t * 260) * 0.28 : 0;
      head(
        put,
        [at[0] + shivers, at[1], at[2]],
        it.who,
        it.id,
        high,
        ONE,
        face,
        it.who === "riot" ? null : cap,
        it.t < swing ? LOOKS_UP : LOOKS_UP * 0.6,
      );
      // Stars turn around over the hole that he went into.
      if (k > 0.1 && k < 0.75 && feel.stars > 0 && !calm) {
        const size = 0.55 * smooth((0.75 - k) / 0.2) * smooth((k - 0.1) / 0.08);
        for (let n = 0; n < 3; n++) {
          const a = k * 8 + (n / 3) * Math.PI * 2;
          put(
            "star",
            [x + Math.cos(a) * 5.2, y + 5 + Math.sin(a * 2) * 0.6, z + Math.sin(a) * 5.2],
            about(1, a),
            [size, size, size],
          );
        }
      }
      return;
    }
    // Out he jumps, over the side of the machine.
    const side = it.hole % 3 === 0 ? -1 : it.hole % 3 === 2 ? 1 : it.id % 2 ? 1 : -1;
    const t = it.t;
    const slow = it.what === "cured" ? 0.8 : 1;
    const at: Point = [
      x + side * t * 62 * slow,
      y + neckAt(1) + t * 96 * slow - t * t * 190 * slow,
      z + t * 16,
    ];
    const lean = then(about(2, -side * t * 2.6 * slow), about(1, side * 0.5));
    head(put, at, it.who, it.id, 1.06, lean, "awake", it.who === "riot" ? null : CAPS[it.who]);
    if (it.what === "cured") {
      const size = smooth(t / 0.12) * 1.5;
      put("heart", [x, y + 16 + t * 22, z], about(1, Math.sin(t * 5) * 0.6), [size, size, size]);
    }
  };

  const hammer = (put: Put, it: Hammer) => {
    const { swing, stop, spring } = feel;
    const { side, t } = it;
    const [hx, hy, hz] = spotOf(it.hole);
    const s = t - swing;
    /** Where the grip is for a hammer whose head is at that place, lifted so far. */
    const held = (at: Point, lift: number, yaw: number) => {
      const way = then(about(1, yaw), about(0, lift));
      const [gx, gy, gz] = turn(way, [0, 0, -HAMMER.long]);
      return { at: [at[0] - gx, at[1] - gy, at[2] - gz] as Point, way };
    };
    const yaw = side * 0.62;
    const float = calm ? 0 : Math.sin(now * 2.2 + side) * 0.8;
    // Beside the machine it waits, half out of the picture.
    const rest = {
      x: side * (GAP * 1.5 + 6),
      y: 21 + float,
      z: GAP * 0.9,
      lift: LIFT,
      yaw: side * 0.35,
    };
    let flat = 1;
    let [lift, y] = [0, 0];
    const half = HAMMER.high / 2;
    if (s < 0) {
      // It gets faster and faster on its way down.
      const k = (t / swing) ** 2;
      lift = LIFT * 0.92 * (1 - k);
      y = mix(it.from + 5, it.to, k);
    } else {
      flat =
        s < stop ? 0.8 : 1 - 0.2 * Math.exp(-(s - stop) * 20) * Math.cos((s - stop) * 34 * spring);
      const k = Math.max(0, s - stop);
      lift =
        LIFT * 0.8 * (1 - Math.exp(-k * 13)) + spring * 0.4 * Math.sin(k * 26) * Math.exp(-k * 8);
      y = it.to + 9 * (1 - Math.exp(-k * 12));
    }
    const back = smooth((s - stop - 0.12) / (BACK - 0.12));
    const middle: Point = [
      mix(hx, rest.x, back),
      mix(hy + y + half * flat, rest.y, back),
      mix(hz, rest.z, back),
    ];
    const { at, way } = held(middle, mix(lift, rest.lift, back), mix(yaw, rest.yaw, back));
    put("hammer", at, way, [2 - flat, flat, 1]);
  };

  return {
    set feel(next: Feel) {
      feel = next;
    },
    set calm(next: boolean) {
      calm = next;
    },
    /** What happened since the last picture. */
    hear(told: readonly Told[]) {
      for (const one of told) hear(one);
    },
    /** So many seconds further. */
    next(dt: number) {
      now += dt;
      shake.t += dt;
      for (const it of hammers) it.t += dt;
      for (const it of ghosts) it.t += dt;
      ghosts = ghosts.filter(
        ({ what, t }) => t < (what === "hit" ? feel.swing + feel.stop + 0.8 : 1),
      );
      for (const [hole, t] of dents) {
        if (t > 1) dents.delete(hole);
        else dents.set(hole, t + dt);
      }
      for (let k = 0; k < HOLES; k++) flash[k] = (flash[k] as number) * Math.exp(-dt * 7);
      for (const it of loose) {
        it.t += dt;
        if (it.t < 0) continue;
        it.speed[1] -= it.heavy * dt;
        for (const k of [0, 1, 2] as const) it.at[k] += it.speed[k] * dt;
        it.turn = then(about(it.spin[0], it.spin[1] * dt), it.turn);
      }
      loose = loose.filter(({ t, lasts }) => t < lasts);
    },
    clear() {
      ghosts = [];
      loose = [];
      dents.clear();
      for (const it of hammers) it.t = 9;
      shake = { size: 0, t: 9 };
    },
    scene(round: Round): BonkScene {
      const s = shake.t;
      const size = s < 0 ? 0 : shake.size * Math.exp(-s * 13);
      return {
        shake: size < 0.01 ? [0, 0] : [Math.sin(s * 71) * size * 0.6, -Math.cos(s * 83) * size],
        lamps: flash.map((lit, hole) => Math.min(1, Math.max(lit, lampOf(round, hole, now)))),
        fill(put) {
          for (const [hole, it] of round.heads.entries()) if (it) alive(put, round, hole, it);
          for (const it of ghosts) ghost(put, it);
          for (const it of hammers) hammer(put, it);
          for (const { what, at, turn, size, t, lasts } of loose) {
            if (t < 0) continue;
            const now = size * smooth((lasts - t) / 0.15);
            put(what, at, turn, [now, now, now]);
          }
        },
      };
    },
  };
}
export type Motion = ReturnType<typeof createMotion>;

/** The ring around a hole tells what you have to know: soon out, or now on the beat. */
function lampOf(round: Round, hole: number, now: number): number {
  const head = round.heads[hole];
  if (!head) return 0;
  if (round.way === "climb") {
    if (head.who === "nurse") return 0;
    if (head.up > 0.86) return 0.55 + 0.45 * Math.sin(now * 30);
    return smooth((head.up - 0.35) / 0.5) * 0.55;
  }
  if (round.plan.way === "beat") {
    if (head.who === "nurse") return 0;
    const to = head.until - round.time;
    return to < 0 ? 1 : smooth(1 - to / round.plan.beat) ** 2;
  }
  return 0;
}

/** Points of a hole that a finger may mean: the hole itself, and the face of who looks out. */
export const aimsOf = (round: Round, hole: number): Point[] => {
  const [x, y, z] = spotOf(hole);
  const head = round.heads[hole];
  const top = head ? neckAt(head.up) + 7 : 0;
  return top > 1
    ? [
        [x, y, z],
        [x, y + top / 2, z],
        [x, y + top, z],
      ]
    : [[x, y, z]];
};
/** The middle of the deck, for words that belong to all of it. */
export const MIDDLE: Point = [0, STAIR, 0];

/**
 * Which hole does this finger mean? The closest one, and somebody who looks out pulls a finger that lands in between. `most`: the
 * share of the way to an empty hole that still counts as his.
 */
export function aimedAt(
  round: Round,
  x: number,
  y: number,
  onScreen: (p: Point) => { x: number; y: number },
  pull = 0.62,
): number {
  let [best, near] = [0, Number.POSITIVE_INFINITY];
  for (let hole = 0; hole < HOLES; hole++) {
    let far = Number.POSITIVE_INFINITY;
    for (const p of aimsOf(round, hole)) {
      const at = onScreen(p);
      far = Math.min(far, Math.hypot(at.x - x, at.y - y));
    }
    const head = round.heads[hole];
    // Nobody is helped to hit the nurse.
    if (head && head.who !== "nurse") far *= pull;
    if (far < near) [best, near] = [hole, far];
  }
  return best;
}
