/** What a page says 30 times a second: where its player is, what they drive and work with, and what they did. */
import type { Turned } from "../../drive/heft";
import type { Gear } from "../../people/arms";
import { byte, FAR, FAST, flag, isBag, isGear, num, part, readTilt, word } from "./checks";
import { POSES, type Pose, type PoseState } from "./pose";
import { isReport, type Report } from "./report";

/** The car somebody drives, as their own device has it. */
export interface Wheels {
  /** What it is: see `refs` in `city.ts`. */
  ref: string;
  x: number;
  y: number;
  dir: number;
  vx: number;
  vy: number;
  spin: number;
  h: number;
  vh: number;
  steer: number;
  braking: boolean;
  /** Its nitro burns. */
  burst: boolean;
  /** Its lamps are off. */
  dim: boolean;
  damage: number;
  /** How often it got better, as this device knows. Damage of before the last time does not count. */
  mends: number;
  /** How it is turned in space, when it does not stand straight. */
  tilt: Turned | null;
  /** The digger's arm, when it swings. */
  arm: number | null;
  trailer: { x: number; y: number; dir: number } | null;
}
/** The crane somebody works or the forklift they drive, and what they lifted with it. */
export interface Rig {
  /** The key of the crane. Empty: it is a forklift, or the big grabber of the harbour. */
  crane: string;
  /** Where the hook hangs: on the crane, and on the map. */
  turn: number;
  out: number;
  high: number;
  x: number;
  y: number;
  load: {
    ref: string;
    x: number;
    y: number;
    h: number;
    dir: number;
    vx: number;
    vy: number;
  } | null;
}

export interface Controls {
  /** Null: this device is not in the city yet. */
  p: Pose | null;
  w: Wheels | null;
  /** Null: they work no crane, and nothing is on their forks. */
  k: Rig | null;
  /** What they have to hit and shoot with, and how many bullets. Null: this device does not know yet. */
  g: Gear | null;
  /** This device needs the file of the city: see `levels.ts`. */
  want: boolean;
  /** With Random: which city this device is in, counted from 1. Left out: the first. */
  city?: number;
  /** Metres from the middle of their screen to its sides, so the town lives where they look. */
  see: [number, number];
  /** Only on the deck of a ferry: the moment that `p` and `w` are about, because in the time that a message takes it goes on. */
  at?: number;
  /** The number of the first of `r`, counted from 1. All that the town has not confirmed yet. */
  n: number;
  r: Report[];
}
export const NEUTRAL: Controls = {
  ...{ p: null, w: null, k: null, g: null, want: false },
  ...{ see: [60, 40], n: 1, r: [] },
};
/** More than this is never waiting: older ones would be about a town that moved on. */
export const MOST_REPORTS = 60;

const fine = (v: number) => Math.round(v * 1000) / 1000;
/** Three decimals are a millimetre. More only costs bytes. */
export function packControls(c: Controls): Controls {
  const { p, w, k, see, n, r } = c;
  const slim = <T extends object>(o: T): T =>
    Object.fromEntries(
      Object.entries(o).map(([k, v]) => [k, typeof v === "number" ? fine(v) : v]),
    ) as T;
  return {
    p: p && slim(p),
    w: w && { ...slim(w), trailer: w.trailer && slim(w.trailer) },
    k: k && { ...slim(k), load: k.load && slim(k.load) },
    g: c.g,
    want: c.want,
    see: [Math.round(see[0]), Math.round(see[1])],
    ...(c.at === undefined ? {} : { at: fine(c.at) }),
    n,
    r: r.map((one) => one.map((v) => (typeof v === "number" ? fine(v) : v)) as Report),
  };
}

function readPose(v: unknown): Pose | null {
  if (!isBag(v)) return null;
  const { x, y, h, z, dir, v: speed, state, shop, burns, sprays, helmet } = v;
  if (!num(x, FAR) || !num(y, FAR) || !num(h, 200) || !num(z, 200)) return null;
  if (!num(dir, 1000) || !num(speed, FAST) || !num(shop, 0xffffffff)) return null;
  if (!POSES.includes(state as PoseState)) return null;
  if (!flag(burns) || !flag(sprays) || !flag(helmet)) return null;
  const { health, armour, left, arm, blows, sound } = v;
  if (!part(health) || !part(armour) || !part(left)) return null;
  if (!byte(arm) || !byte(blows) || !byte(sound)) return null;
  const own = { burns, sprays, helmet, health, armour, left, arm, blows, sound };
  return { x, y, h, z, dir, v: speed, state: state as PoseState, shop, ...own };
}
function readWheels(v: unknown): Wheels | null {
  if (!isBag(v)) return null;
  const { ref, x, y, dir, vx, vy, spin, h, vh, steer, braking, burst, damage, mends } = v;
  const { arm, trailer: t, dim } = v;
  if (!word(ref) || !num(x, FAR) || !num(y, FAR) || !num(dir, 10_000)) return null;
  if (!num(vx, FAST) || !num(vy, FAST) || !num(spin, 60) || !num(h, 200)) return null;
  if (!num(vh, FAST) || !num(steer, 10) || !flag(braking) || !flag(burst)) return null;
  if (!flag(dim)) return null;
  if (!num(damage, 100) || damage < 0 || !num(mends, 255)) return null;
  if (!(arm === null || num(arm, 10))) return null;
  let trailer: Wheels["trailer"] = null;
  if (t !== null) {
    if (!isBag(t) || !num(t.x, FAR) || !num(t.y, FAR) || !num(t.dir, 10_000)) return null;
    trailer = { x: t.x, y: t.y, dir: t.dir };
  }
  const tilt = v.tilt === null ? null : readTilt(v.tilt);
  if (tilt === undefined) return null;
  const own = { ref, x, y, dir, vx, vy, spin, h, vh, steer };
  return { ...own, braking, burst, dim, damage, mends, tilt, arm, trailer };
}

function readRig(v: unknown): Rig | null {
  if (!isBag(v)) return null;
  const { crane, turn, out, high, x, y, load } = v;
  if (!word(crane) || !num(turn, 10_000) || !num(out, 100) || !num(high, 200)) return null;
  if (!num(x, FAR) || !num(y, FAR)) return null;
  const own = { crane, turn, out, high, x, y };
  if (load === null) return { ...own, load };
  if (!isBag(load)) return null;
  const { ref, x: lx, y: ly, h, dir, vx, vy } = load;
  if (!word(ref) || !num(lx, FAR) || !num(ly, FAR) || !num(h, 200)) return null;
  if (!num(dir, 10_000) || !num(vx, FAST) || !num(vy, FAST)) return null;
  return { ...own, load: { ref, x: lx, y: ly, h, dir, vx, vy } };
}

/** What a page sent, or null when anything about it is wrong. */
export function parseControls(raw: unknown): Controls | null {
  if (!isBag(raw)) return null;
  const { p, w, k, see, n, r } = raw;
  const pose = p === null ? null : readPose(p);
  if (p !== null && !pose) return null;
  const wheels = w === null ? null : readWheels(w);
  if (w !== null && !wheels) return null;
  const rig = k === null ? null : readRig(k);
  if (k !== null && !rig) return null;
  if (!Array.isArray(see) || see.length !== 2 || !see.every((v) => num(v, 5000) && v >= 0)) {
    return null;
  }
  if (!num(n, 1e9) || !Number.isInteger(n) || n < 1) return null;
  if (!Array.isArray(r) || r.length > MOST_REPORTS || !r.every(isReport)) return null;
  const g = raw.g ?? null;
  if (g !== null && !isGear(g)) return null;
  const { city } = raw;
  if (city !== undefined && (!num(city, 1e6) || !Number.isInteger(city))) return null;
  const { at } = raw;
  if (at !== undefined && !num(at, 1e9)) return null;
  const own = { p: pose, w: wheels, k: rig, g, want: raw.want === true };
  const where = { ...(city === undefined ? {} : { city }), ...(at === undefined ? {} : { at }) };
  return { ...own, ...where, see: [see[0] as number, see[1] as number], n, r };
}
