/**
 * From the rules to a picture: where every head, cap, hammer and star is. The rules know only that somebody was hit; how a hammer
 * comes down, waits and springs back is here.
 */
import type { Point } from "@games/stage";
import type { BonkScene, Put, Tint } from "./draw/drawer";
import { LONG } from "./draw/handles";
import { hatHigh } from "./draw/hats";
import { BULBS, BUTTON, BUTTON_LEANS, DEEP, GAP, HOLE, STAIR, spotOf } from "./draw/machine";
import { CAP_AT, type Dress, HEAD_HIGH, type Name, type Worth } from "./draw/toys";
import { about, both, ONE, type Turned, turn } from "./draw/turns";
import {
  BANDS,
  bandOf,
  FULL,
  type Grade,
  type Head,
  HOLES,
  type Round,
  smooth,
  type Told,
  type Who,
} from "./round";

/** Where the neck is when he is not out at all, and how far it comes up when all of him is. */
const DOWN = -17.5;
const RISE = 30;
export const neckAt = (up: number) => DOWN + RISE * up;

const plus = (a: Point, b: Point): Point => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

/** Skins, as light. */
const SKINS: readonly Tint[] = [
  [0.86, 0.6, 0.44],
  [0.72, 0.44, 0.28],
  [0.4, 0.21, 0.12],
  [0.92, 0.69, 0.55],
  [0.56, 0.32, 0.19],
];
const skinOf = (id: number) => SKINS[(id * 7) % SKINS.length] as Tint;
/** What somebody is worth, as a colour. The number beside it says the same. */
const WORTH_TINTS: readonly Tint[] = [
  [0.62, 0.55, 0.38],
  [1, 0.7, 0.1],
  [1, 0.3, 0.02],
  [1, 0.05, 0.02],
];
const HERS: Tint = [1, 0.2, 0.36];
const CAPS: Record<Who, Name> = { cop: "cap", riot: "helmet", chief: "goldcap", nurse: "nursecap" };

/** Somebody who is no longer in the rules: he was hit, or he got out. */
interface Ghost {
  what: "hit" | "out" | "cured";
  hole: number;
  who: Who;
  id: number;
  up: number;
  t: number;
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
}
interface Swing {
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
/** The big one: how much bigger, how long everybody sees it coming, and how long it lies there. */
const BIG = { size: 3, swing: 0.3, stop: 0.22 } as const;

export interface MotionOptions {
  dress: Dress;
  /** No shaking, and nothing that bounces around. */
  calm?: boolean;
}

export function createMotion(options: MotionOptions) {
  let { calm = false } = options;
  let tool = options.dress.hammer;
  let feel = tool.feel;
  /** How far the hat of an ordinary policeman sticks out above his head. */
  let hat = hatHigh(options.dress.hat);
  let ghosts: Ghost[] = [];
  let loose: Loose[] = [];
  /** Heads that are hit and stay, such as one with a helmet: seconds since. */
  const dents = new Map<number, number>();
  /** How lit a ring still is after a hit. */
  const flash = new Array<number>(HOLES).fill(0);
  /** What it said in front of every hole, and for how long. */
  const said = Array.from({ length: HOLES }, () => ({ worth: 0, t: 9 }));
  const swings: [Swing, Swing] = [-1, 1].map((side) => ({
    ...{ side, t: 9, hole: 4, from: 0, to: 0 },
  })) as [Swing, Swing];
  let big = 9;
  let last = 1;
  let shake = { size: 0, t: 9, slow: 13 };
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

  const strike = (hole: number, from: number, to: number) => {
    const column = hole % 3;
    const wanted = column === 0 ? 0 : column === 2 ? 1 : 1 - last;
    const busy = (k: number) => (swings[k as 0] as Swing).t < feel.swing + feel.stop + 0.03;
    const k = busy(wanted) ? 1 - wanted : wanted;
    last = k;
    Object.assign(swings[k as 0], { t: 0, hole, from, to });
  };
  const jump = (size: number, after = feel.swing, slow = 13) => {
    if (calm) return;
    if (size > shake.size * Math.exp(-shake.t * 11)) shake = { size, t: -after, slow };
  };
  const stars = (at: Point, count: number, fast: number, size = 1, after = feel.swing) => {
    for (let k = 0; k < count; k++) {
      const a = ((k + (nth % 3) / 3) / count) * Math.PI * 2;
      // Every other one is something of the hammer itself.
      const what = tool.bit && k % 2 === 0 ? "bit" : "star";
      loose.push({
        ...{ what, at: [at[0] + Math.cos(a) * 4, at[1], at[2] + Math.sin(a) * 4] },
        speed: [
          Math.cos(a) * 46 * fast,
          (34 + 22 * ((k * 7 + nth) % 3)) * fast,
          Math.sin(a) * 46 * fast,
        ],
        ...{ turn: about(2, a), spin: [2, 9], size, t: -after, lasts: 0.55, heavy: 170 },
      });
    }
    nth++;
  };
  const fly = (what: Name, hole: number, up: number, how: Partial<Loose>, later = 0) => {
    const spot = spotOf(hole);
    loose.push({
      ...{ what, at: [spot[0], spot[1] + neckAt(up) + CAP_AT * feel.squash + 1, spot[2]] },
      ...{ speed: [(nth++ % 2 ? 1 : -1) * 7, 118, 6], turn: ONE, spin: [0, -7], size: 1 },
      ...{ t: -(later + feel.swing + feel.stop * 0.6), lasts: 0.75, heavy: 380 },
      ...how,
    });
  };
  /** The helmet goes over the side of the machine. */
  const helmetFlies = (hole: number, up: number, later = 0) => {
    const [x, y, z] = spotOf(hole);
    const side = hole % 3 === 0 ? -1 : hole % 3 === 2 ? 1 : nth % 2 ? 1 : -1;
    const how: Partial<Loose> = {
      ...{ at: [x, y + neckAt(up) + 8, z], speed: [side * 62, 128, 34], spin: [2, -side * 9] },
      ...{ lasts: 1.3, heavy: 300 },
    };
    fly("helmet", hole, up, how, later);
  };

  const goes = (
    hit: { hole: number; who: Who; id: number; up: number; grade: Grade },
    later = 0,
  ) => {
    const { hole, who, id, up, grade } = hit;
    const [x, y, z] = spotOf(hole);
    ghosts.push({ what: "hit", hole, who, id, up, t: -later });
    if (who !== "riot") fly(CAPS[who], hole, up, {}, later);
    else if (later > 0) helmetFlies(hole, up, later);
    flash[hole] = 1;
    if (who === "nurse" || feel.stars === 0) return;
    const low = Math.max(0.6, neckAt(up) + HEAD_HIGH * feel.squash);
    const many = feel.stars + grade * 3;
    stars([x, y + low + 2, z], many, 1 + grade * 0.16, 1 + grade * 0.12, feel.swing + later);
  };

  const hear = (told: Told) => {
    switch (told.what) {
      case "shock":
        for (let k = 0; k < HOLES; k++) if (k !== told.hole) dents.set(k, 0.02);
        return jump(Math.max(1.4, feel.shake * 2));
      case "whiff":
        strike(told.hole, 3, 0.4);
        return jump(feel.shake * 0.35);
      case "out":
      case "cured": {
        const { hole, id } = told;
        const who = told.what === "cured" ? "nurse" : told.who;
        ghosts.push({ what: told.what, hole, who, id, up: 1, t: 0 });
        flash[hole] = 1;
        if (told.what === "out") jump(1.2, 0);
        return;
      }
      case "slam": {
        big = 0;
        const later = BIG.swing - feel.swing;
        for (const hit of told.hits) goes(hit, later);
        return jump(3.4, BIG.swing, 7);
      }
      case "bonk":
      case "ouch":
      case "helmet": {
        const { hole, up } = told;
        const neck = neckAt(up);
        const low = Math.max(0.6, neck + HEAD_HIGH * feel.squash);
        strike(hole, Math.max(1, neck + HEAD_HIGH), low);
        if (told.what === "helmet") {
          dents.set(hole, 0);
          flash[hole] = 1;
          helmetFlies(hole, up);
          const [x, y, z] = spotOf(hole);
          stars([x, y + low + 2, z], 3, 0.8, 0.8);
          return jump(feel.shake * 0.8);
        }
        const hit = told.what === "bonk" ? told : { ...told, who: "nurse", grade: 0 };
        goes(hit as Parameters<typeof goes>[0]);
        return jump(feel.shake * (1 + (told.what === "bonk" ? told.grade : 0) * 0.45));
      }
    }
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
    const way = both(lean, about(0, -looks));
    put(`${who}body`, at, lean, size);
    put(who, at, way, size, skinOf(id));
    put(face === "awake" && who === "nurse" ? "kind" : face, at, way, size);
    if (cap) {
      const on: Point = [0, CAP_AT * high, -0.9 * wide];
      put(cap, plus(at, turn(way, on)), way, [wide, Math.sqrt(high), wide]);
    }
  };

  const alive = (put: Put, hole: number, it: Head) => {
    const { who, up, age, id } = it;
    const [x, y, z] = spotOf(hole);
    const dent = dents.get(hole);
    const high = dent === undefined ? 1 : squashAt(dent, true, who === "riot" ? 0.7 : 0.8);
    // He climbs with one arm and then the other, and at the end he can hardly wait.
    const pull = Math.sin(age * (5 + it.speed * 14));
    const near = smooth((up - 0.8) / 0.12);
    const restless = near * Math.sin(age * 38) * 0.05;
    const lean = calm ? ONE : both(about(2, pull * 0.07 + restless), about(0, 0.03 * pull));
    const neck = y + neckAt(up) + (calm ? 0 : Math.abs(pull) * 0.5);
    // Who sees the big one come down looks up at it. It takes everybody but the nurse.
    const cap = who !== "riot" || it.helmet ? CAPS[who] : null;
    head(put, [x, neck, z], who, id, high, lean, "awake", cap);
    if (up <= 0.42) return;
    const grip = smooth((up - 0.42) / 0.06);
    for (const s of [-1, 1]) {
      // The nurse waves: she only wants to get out.
      const waves = who === "nurse" && s > 0;
      const lift = waves ? 11 + Math.max(0, neckAt(up)) * 0.6 : 0;
      const beat = waves && !calm ? Math.sin(now * 13) * 0.5 : 0;
      put(
        "hand",
        [x + s * (waves ? 7.8 : 5.4), y + mix(-2.5, 1.1, grip) + lift, z + 5.4],
        both(about(2, waves ? 0.4 + beat : -s * 0.25), about(1, -s * 0.5)),
        [1, waves ? 1.3 : 1, 1],
      );
    }
  };

  /** What he is worth: the ring around his hole fills up, and a number beside him says it. */
  const tells = (put: Put, hole: number, it: Head | null) => {
    const [x, y, z] = spotOf(hole);
    const at: Point = [x, y + 0.42, z];
    const size: Point = [HOLE + 0.35, HOLE + 0.35, HOLE + 0.35];
    const lit = flash[hole] as number;
    const tag = said[hole] as { worth: number; t: number };
    if (lit > 0.04) put("gauge", at, ONE, size, [1, 0.86, 0.5], Math.min(1, lit * 1.4));
    if (!it) {
      tag.worth = 0;
      return;
    }
    const hers = it.who === "nurse";
    const grade = bandOf(it.up);
    const worth = hers ? 1 : BANDS[grade].worth * (it.who === "chief" ? 2 : 1);
    if (worth !== tag.worth) Object.assign(tag, { worth, t: 0 });
    const pops = 1 + (tag.worth > 20 && !calm ? 0.55 : 0.25) * Math.exp(-tag.t * 9);
    // At the very end it blinks: he is about to jump.
    const blinks = grade === 3 && !hers && !calm ? 0.72 + 0.28 * Math.sin(now * 30) : 1;
    const tint = (hers ? HERS : (WORTH_TINTS[grade] as Tint)).map(
      (v) => v * blinks,
    ) as unknown as Tint;
    if (lit <= 0.04) put("gauge", at, ONE, size, tint, Math.min(1, it.up));
    // Above whatever he has on his head, turned to you. She has a heart there: she is worth something in another way.
    const over = CAP_AT + (it.who === "cop" ? hat : 5) + 2.6;
    const tagAt: Point = [
      x,
      y + Math.max(2, neckAt(it.up) + Math.cos(LOOKS_UP) * over),
      z - Math.sin(LOOKS_UP) * over,
    ];
    const leans = about(0, -0.8);
    if (hers) {
      const beats = 0.72 * (1 + (calm ? 0 : 0.14 * Math.sin(now * 9)));
      put("heart", tagAt, leans, [beats, beats, beats * 0.7]);
    } else put(`n${worth as Worth}`, tagAt, leans, [pops * 0.95, pops * 0.95, 1], tint);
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
      const before = it.t < swing;
      const cap = before && (it.who !== "riot" || it.t < -0.01) ? CAPS[it.who] : null;
      // While both stand still he shivers a bit: you see the hit, not a picture that hangs.
      const shivers = !calm && k < 0 && !before ? Math.sin(it.t * 260) * 0.28 : 0;
      head(
        put,
        [at[0] + shivers, at[1], at[2]],
        it.who,
        it.id,
        high,
        ONE,
        before ? "scared" : "out",
        cap,
        before ? LOOKS_UP : LOOKS_UP * 0.6,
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
    const { t } = it;
    const slow = it.what === "cured" ? 0.8 : 1;
    const at: Point = [
      x + side * t * 62 * slow,
      y + neckAt(1) + t * 96 * slow - t * t * 190 * slow,
      z + t * 16,
    ];
    const lean = both(about(2, -side * t * 2.6 * slow), about(1, side * 0.5));
    head(put, at, it.who, it.id, 1.06, lean, "awake", it.who === "riot" ? null : CAPS[it.who]);
    if (it.what === "cured") {
      const size = smooth(t / 0.12) * 1.5;
      put("heart", [x, y + 16 + t * 22, z], about(1, Math.sin(t * 5) * 0.6), [size, size, size]);
    }
  };

  /** Where the grip is for a hammer whose head is at that place, lifted so far. */
  const held = (at: Point, lift: number, yaw: number, size = 1) => {
    const way = both(about(1, yaw), about(0, lift));
    const [gx, gy, gz] = turn(way, [0, 0, -LONG * size]);
    return { at: [at[0] - gx, at[1] - gy, at[2] - gz] as Point, way };
  };
  const hammer = (put: Put, it: Swing) => {
    const { swing, stop, spring } = feel;
    const { side, t } = it;
    const [hx, hy, hz] = spotOf(it.hole);
    const s = t - swing;
    const yaw = side * 0.62;
    const float = calm ? 0 : Math.sin(now * 2.2 + side) * 0.8;
    // Beside the machine it waits, half out of the picture.
    const rest = { x: side * (GAP * 1.5 + 6), y: 21 + float, z: DEEP * 0.8, yaw: side * 0.35 };
    let flat = 1;
    let [lift, y] = [0, 0];
    const half = tool.high / 2;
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
    const { at, way } = held(middle, mix(lift, LIFT, back), mix(yaw, rest.yaw, back));
    put("hammer", at, way, [2 - flat, flat, 1]);
  };
  /** Half down as long as it is not loaded. Then it jumps up and gives light. */
  const button = (put: Put, full: boolean) => {
    const lies = about(0, Math.PI / 2 - BUTTON_LEANS);
    if (!full) return put("button", BUTTON, lies, [1, big < 0.35 ? 0.25 : 0.5, 1]);
    const beats = calm ? 1 : 0.85 + 0.15 * Math.sin(now * 14);
    put("buttonlit", BUTTON, lies, [1, 1.05, 1], [beats, 0.16 * beats, 0.05 * beats]);
  };
  /** The big one comes from behind the machine, and goes there again. In front of it it would be in your face. */
  const giant = (put: Put) => {
    const { size: whole, swing, stop } = BIG;
    const s = big - swing;
    if (s > stop + 0.4) return;
    // It hangs for a moment, so everybody sees it, and then it falls.
    const k = s < 0 ? smooth((big / swing - 0.3) / 0.7) ** 1.6 : 1;
    const up = s > stop ? smooth((s - stop) / 0.38) : 0;
    const off = Math.max(1 - k, up);
    const size = whole * (1 - off * 0.35) * (1 - up * 0.6);
    const flat = s >= 0 && s < stop ? 0.82 : 1;
    const y = STAIR + 5 + off * 26 + (tool.high / 2) * size * flat;
    const { at, way } = held([0, y, 2 - off * 46], off * 0.35, 0.5, size);
    put("hammer", at, way, [size * (2 - flat), size * flat, size]);
  };

  return {
    /** Another hammer in your hand. The drawer needs it too. */
    set dress(next: Dress) {
      tool = next.hammer;
      feel = tool.feel;
      hat = hatHigh(next.hat);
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
      big += dt;
      shake.t += dt;
      for (const it of swings) it.t += dt;
      for (const it of ghosts) it.t += dt;
      for (const it of said) it.t += dt;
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
        it.turn = both(about(it.spin[0], it.spin[1] * dt), it.turn);
      }
      loose = loose.filter(({ t, lasts }) => t < lasts);
    },
    clear() {
      ghosts = [];
      loose = [];
      dents.clear();
      flash.fill(0);
      big = 9;
      for (const it of swings) it.t = 9;
      shake = { size: 0, t: 9, slow: 13 };
    },
    /** `bulbs`: how far you are to your record, from 0 to 1. Above 1 they run around: that is a party. */
    scene(round: Round, bulbs = 0): BonkScene {
      const s = shake.t;
      const size = s < 0 ? 0 : shake.size * Math.exp(-s * shake.slow);
      return {
        shake: size < 0.01 ? [0, 0] : [Math.sin(s * 71) * size * 0.6, -Math.cos(s * 83) * size],
        lamps: Array.from({ length: BULBS + FULL }, (_, k) => {
          const runs = (k + Math.floor(calm ? 0 : now * 9)) % 3 === 0 ? 1 : 0.15;
          if (k < BULBS) return bulbs > 1 ? runs : smooth(bulbs * BULBS - k);
          if (round.power === FULL) return calm ? 1 : 0.65 + 0.35 * Math.sin(now * 14);
          return k - BULBS < round.power ? 1 : 0;
        }),
        fill(put) {
          for (const [hole, it] of round.heads.entries()) {
            if (it) alive(put, hole, it);
            tells(put, hole, it);
          }
          for (const it of ghosts) ghost(put, it);
          for (const it of swings) hammer(put, it);
          giant(put);
          button(put, round.power === FULL);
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

/** Points of a hole that a finger may mean: the hole itself, and the face of who looks out. */
const aimsOf = (round: Round, hole: number): Point[] => {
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
/** Where the face of somebody is, for an arrow that points at him. */
export const faceOf = (hole: number, up: number): Point => {
  const [x, y, z] = spotOf(hole);
  return [x, y + Math.max(0, neckAt(up) + 7), z];
};

/** So much closer does somebody who looks out count, when a finger lands in between. */
const PULL = 0.62;
/**
 * Which hole does this finger mean? The closest one, and somebody who looks out pulls a finger that lands in between. Never the
 * nurse: nobody is helped to hit her.
 */
export function aimedAt(
  round: Round,
  x: number,
  y: number,
  onScreen: (p: Point) => { x: number; y: number },
): number {
  let [best, near] = [0, Number.POSITIVE_INFINITY];
  for (let hole = 0; hole < HOLES; hole++) {
    let far = Number.POSITIVE_INFINITY;
    for (const p of aimsOf(round, hole)) {
      const at = onScreen(p);
      far = Math.min(far, Math.hypot(at.x - x, at.y - y));
    }
    const head = round.heads[hole];
    if (head && head.who !== "nurse") far *= PULL;
    if (far < near) [best, near] = [hole, far];
  }
  return best;
}
