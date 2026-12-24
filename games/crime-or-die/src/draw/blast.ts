/**
 * Explosions, in a few looks to choose from. Each look works from the size of the blast, from a motorbike of
 * 5 metres to a tank full of fuel: a bigger one has more of everything, reaches higher and lasts longer. What
 * it shows follows from its age alone, so nothing is kept from one picture to the next.
 */
import { hash, unit } from "../map/index";
import type { Effect } from "../play/world";
import type { Flow } from "../traffic/flow";
import type { Life } from "./life";
import { type Colour, PATTERN, PUFF_ROOM, type Solids } from "./solids";

export const BLASTS = [
  { value: "classic", label: "Classic" },
  { value: "fireball", label: "Fireball" },
  { value: "black-cloud", label: "Black cloud" },
  { value: "high-voltage", label: "High voltage" },
] as const;
export type BlastLook = (typeof BLASTS)[number]["value"];
export const lookOfBlast = (value: unknown): BlastLook =>
  BLASTS.find((b) => b.value === value)?.value ?? "fireball";

const KEY = "crime-or-die:explosions";
/** The look somebody picked on this device. Storage can be blocked: then it is the usual one. */
export function readBlastLook(): BlastLook {
  try {
    return lookOfBlast(localStorage.getItem(KEY));
  } catch {
    return lookOfBlast(null);
  }
}
export function keepBlastLook(look: BlastLook) {
  try {
    localStorage.setItem(KEY, look);
  } catch {
    // Then it only holds until the page closes.
  }
}

/** Light that falls on everything around: streets, walls and roofs. Colours may be stronger than 1. */
export interface Flare {
  x: number;
  y: number;
  /** Metres above the street, and how far it reaches. */
  z: number;
  reach: number;
  hue: [number, number, number];
}
/** The graphics card takes this many at once. */
export const MOST_FLARES = 4;

export const FIRE: Colour[] = [
  [255, 244, 190],
  [255, 200, 80],
  [255, 130, 40],
  [214, 66, 30],
];
const WHITE: Colour = [255, 252, 236];
const BOLT: Colour = [186, 220, 255];

const { cos, sin, exp, min, max, round, sqrt, PI } = Math;
const TURN = PI * 2;

/** One blast at one moment. */
interface Cast {
  o: Solids;
  /** Metres from the middle to where it still pushes, and that as 0 for a motorbike and 1 for a fuel truck. */
  size: number;
  big: number;
  /** Seconds since the bang. */
  t: number;
  /** The same throw for the same blast every time, from 0 to 1. */
  dice: (k: number, what: number) => number;
  /** Less than 1 when many explode at once, or a phone cannot keep up. */
  share: number;
  /** Where whoever plays is, seen from the middle. */
  hero: { a: number; b: number };
}

/** Smoke is thin round whoever plays, or they would not see where they drive. */
function thinAt({ hero }: Cast, a: number, b: number, r: number): number {
  const d = Math.hypot(a - hero.a, b - hero.b) - r * 0.7;
  return min(1, max(0.12, (d - 1.5) / 5));
}

const bigness = (size: number) => min(1, max(0, (size - 5) / 30));
/** Where the smoke of all of them drifts to, in metres per second. */
const WIND = [1.1, 0.5] as const;

/**
 * One puff of fire or smoke, seen from above. `heat`: 1.2 is white, 0.6 orange, 0 only smoke. `left`: how much
 * of it is still there. `tone`: how light its smoke is, 0 is black.
 */
function puff(
  o: Solids,
  a: number,
  b: number,
  z: number,
  r: number,
  heat: number,
  left: number,
  tone: number,
) {
  if (left <= 0.02 || r <= 0) return;
  const c: Colour = [
    min(255, max(0, heat / 1.3) * 255),
    min(255, left * 255),
    min(255, tone * 255),
  ];
  const w = r * PUFF_ROOM;
  o.box([a - w, a + w], [b - w, b + w], [z, z + 0.05], c, PATTERN.blaze);
}

/** Burned ground. It still glows a bit in the beginning. */
function scorch({ o, size, t }: Cast, lasts = 9.5) {
  if (t > lasts) return;
  const left = min(1, (lasts - t) / 2);
  puff(o, 0, 0, 0.06, size * 0.36, 0.3 * exp(-t * 0.9), left, 0.055);
}

/** The first moment: everything white, with rays that shoot out of it. */
function burst({ o, size, t, big, dice }: Cast, colour: Colour = WHITE) {
  const lasts = 0.1 + 0.05 * big;
  if (t > lasts) return;
  const p = t / lasts;
  puff(o, 0, 0, 1 + size * 0.2, size * (0.5 + 0.2 * p), 1.3, 1, 0.2);
  puff(o, 0, 0, 1.2 + size * 0.2, size * (0.42 + 0.1 * p), 1.3, 1, 0.5);
  const rays = 9 + round(6 * big);
  for (let k = 0; k < rays; k++) {
    const angle = ((k + 0.8 * dice(k, 70)) / rays) * TURN;
    const [near, far] = [size * 0.3, size * (0.5 + 0.55 * dice(k, 71)) * (0.7 + 0.5 * p)];
    const z = 1.4 + size * 0.2;
    o.beam(
      [cos(angle) * near, sin(angle) * near, z],
      [cos(angle) * far, sin(angle) * far, z],
      size * 0.035 * (1 - 0.6 * p),
      colour,
      PATTERN.light,
    );
  }
}

/** Dust and air that race away over the street. */
function shock({ o, size, t, big, dice, share }: Cast, tone: number, heat = 0) {
  const lasts = 0.5 + 0.35 * big;
  if (t > lasts) return;
  const p = t / lasts;
  const far = size * (0.25 + 0.85 * (1 - (1 - p) ** 3));
  const count = round((12 + 16 * big) * share);
  for (let k = 0; k < count; k++) {
    const angle = ((k + dice(k, 60) * 0.7) / count) * TURN;
    const r = size * (0.08 + 0.07 * dice(k, 61)) * (1 + p);
    puff(o, cos(angle) * far, sin(angle) * far, 0.35, r, heat * (1 - p), 0.8 * (1 - p), tone);
  }
}

/** Burning pieces in an arc, with a tail of fire and smoke behind them. */
function chunks({ o, size, t, big, dice, share }: Cast, count: number, tone: number) {
  const many = round(count * share);
  for (let k = 0; k < many; k++) {
    const angle = dice(k, 40) * TURN;
    const out = size * (0.45 + 0.75 * dice(k, 41));
    const up = 7 + 5 * dice(k, 42) + 6 * big;
    // Until it is back on the ground.
    const air = (2 * up) / 9.8;
    for (let n = 0; n < 6; n++) {
      const at = t - n * 0.055;
      if (at <= 0 || at > air) continue;
      const p = at / air;
      const far = (out * p) / (0.75 + 0.25 * p);
      const z = 0.6 + up * at - 4.9 * at * at;
      const r = (0.75 + 0.9 * big) * (1 - n * 0.09) * (1 - 0.3 * p);
      const left = n === 0 ? 1 : 0.85 - n * 0.13;
      puff(o, cos(angle) * far, sin(angle) * far, z, r, 1.15 - n * 0.21 - p * 0.3, left, tone);
    }
  }
}

/** Glowing splinters: thin lines that point the way they fly. */
function sparks({ o, size, t, big, dice, share }: Cast, count: number, pale: Colour) {
  const many = round(count * share);
  for (let k = 0; k < many; k++) {
    const angle = dice(k, 50) * TURN;
    const [v, up] = [size * (1.1 + 2.2 * dice(k, 51)), 4 + 9 * dice(k, 52) + 5 * big];
    const lasts = 0.45 + 0.9 * dice(k, 53) + 0.4 * big;
    if (t > lasts) continue;
    // The air slows them down.
    const at = (s: number): [number, number, number] => {
      const far = (v * (1 - exp(-2.6 * s))) / 2.6;
      return [cos(angle) * far, sin(angle) * far, max(0.1, 0.8 + up * s - 4.9 * s * s)];
    };
    const p = t / lasts;
    const colour = p < 0.35 ? pale : p < 0.7 ? (FIRE[1] as Colour) : (FIRE[2] as Colour);
    const thick = (0.14 + 0.14 * big) * (1 - 0.5 * p);
    o.beam(at(max(0, t - 0.07 - 0.04 * big)), at(t), thick, colour, PATTERN.light);
  }
}

/** A ball of fire that turns into smoke: `heat` at the start, `fire` and `smoke` in seconds. */
interface Ball {
  count: number;
  fire: number;
  smoke: number;
  /** How wide it gets and how high it rises, as a part of the size. */
  wide: number;
  rise: number;
  /** How big one puff is, as a part of the size. */
  puffs: number;
  heat: number;
  tone: number;
  /** How much the smoke still glows from inside. */
  embers: number;
}
function ball(c: Cast, b: Ball, from = 0, x = 0, y = 0, part = 1, salt = 0) {
  const { o, big, dice } = c;
  const size = c.size * part;
  const count = max(4, round(b.count * c.share * part));
  for (let k = 0; k < count; k++) {
    const [u, v, w] = [dice(k, salt), dice(k, salt + 1), dice(k, salt + 2)];
    // The outside comes last, so it seems to boil.
    const t = c.t - from - 0.16 * w * b.fire;
    if (t < 0) continue;
    const p = t / b.fire;
    const old = max(0, t - b.fire) / b.smoke;
    if (old >= 1) continue;
    const angle = (k * 0.618 + 0.1 * v) * TURN;
    const out = 1 - exp((-11 * (t + 0.03)) / (0.7 + b.fire * 0.5));
    const core = sqrt((k + 0.5) / count);
    const far = size * b.wide * core * (out + 0.16 * p);
    const r = size * b.puffs * (0.72 + 0.56 * v) * (0.35 + 0.65 * out) * (1 + 0.5 * old);
    // The middle rises highest: a mushroom, when it is big enough.
    const lift = size * b.rise * (1 - 0.8 * core) * (1 - exp(-1.5 * t));
    const z = 0.5 + r * 0.35 + lift + t * (0.7 + 1.1 * big) * (0.6 + 0.8 * w);
    const cooling = max(0, b.heat - p * (b.heat - b.embers) - 0.2 * core * min(1, p));
    const heat = p < 1 ? cooling : b.embers * (1 - old) ** 2;
    const [px, py] = [
      x + cos(angle) * far + WIND[0] * t * (0.3 + old),
      y + sin(angle) * far + WIND[1] * t * (0.3 + old),
    ];
    // While it burns it hides everything. After that you want to see where you are.
    const thin = p < 0.8 ? 1 : 1 - min(1, (p - 0.8) * 2) * (1 - thinAt(c, px, py, r));
    // The shader takes its rough edge from the tone too, so it stays the same for one puff.
    puff(o, px, py, z, r, heat, min(1, (1 - old) * 1.5) * thin, b.tone + 0.07 * v);
  }
}

/** A ring of light that races out over the street, and is gone at once. */
function ring({ o, size, t, big }: Cast) {
  const lasts = 0.26 + 0.2 * big;
  if (t > lasts) return;
  const p = t / lasts;
  const far = size * (0.35 + 0.9 * (1 - (1 - p) ** 2));
  const thick = size * 0.07 * (1 - p) + 0.1;
  const at = (k: number): [number, number, number] => [
    cos((k / 28) * TURN) * far,
    sin((k / 28) * TURN) * far,
    0.5,
  ];
  for (let k = 0; k < 28; k++) o.beam(at(k), at(k + 1.1), thick, BOLT, PATTERN.light, 0.2);
}

/** Lightning from the fire down to a spot on the street, with a new path a few times every second. */
function bolt(c: Cast, k: number, count: number, step: number, reach: number) {
  const roll = (n: number) => c.dice(k * 31 + n, 200 + (step % 40));
  // To all sides, and never twice to the same.
  const angle = ((k + 0.8 * roll(0)) / count + c.dice(step, 92)) * TURN;
  const far = reach * (0.6 + 0.4 * roll(1));
  const joints = 5 + round(4 * c.big);
  // It begins above the fire, or you would not see it.
  const high = 2 + c.size * 0.42;
  const thick = 0.16 + c.size * 0.012;
  let from: [number, number, number] = [0, 0, high];
  for (let n = 1; n <= joints; n++) {
    const part = n / joints;
    const side = (roll(n + 1) - 0.5) * far * 0.36 * (n === joints ? 0.3 : 1);
    const to: [number, number, number] = [
      cos(angle) * far * part - sin(angle) * side,
      sin(angle) * far * part + cos(angle) * side,
      0.3 + high * (1 - part ** 2),
    ];
    // A pale heart in a blue light.
    c.o.beam(from, [to[0], to[1], to[2] - 0.05], thick * 2.4, [96, 140, 255], PATTERN.light, 0.05);
    c.o.beam(
      [from[0], from[1], from[2] + 0.1],
      [to[0], to[1], to[2] + 0.1],
      thick,
      WHITE,
      PATTERN.light,
      0.05,
    );
    from = to;
  }
}
/** Seconds between two paths of the lightning. */
const FLICKER = 0.055;
/** Which bolts there are at this moment: many at first, then a crackle now and then. */
function boltsAt({ t, big, dice }: Pick<Cast, "t" | "big" | "dice">): number {
  const step = Math.floor(t / FLICKER);
  if (t < 0.5 + 0.3 * big) return 2 + round(4 * big + 2 * dice(step, 90));
  if (t > 1.8 + 1.6 * big) return 0;
  return dice(step, 91) < 0.4 ? 1 + round(1.4 * big) : 0;
}

/** When the later bangs of a big one come, where, and how big each is. */
function pops({ size, big, dice }: Pick<Cast, "size" | "big" | "dice">) {
  const count = round(4.4 * big);
  return Array.from({ length: count }, (_, k) => {
    const angle = dice(k, 80) * TURN;
    const far = size * (0.12 + 0.24 * dice(k, 81));
    const from = 0.28 + k * 0.24 + 0.12 * dice(k, 82);
    return { from, x: cos(angle) * far, y: sin(angle) * far, part: 0.42 + 0.2 * dice(k, 83) };
  });
}

/** Everything of the older look, as it always was. */
function classic({ o, size, t }: Cast, life: Life, e: Effect) {
  // A black star stays on the road for a while.
  if (t < 8) {
    const r = size * 0.34;
    for (let k = 0; k < 4; k++) {
      const [c, n] = [cos(k * 0.785), sin(k * 0.785)];
      o.beam(
        [-c * r, -n * r, 0.04],
        [c * r, n * r, 0.04],
        r * 0.34,
        [22, 18, 26],
        PATTERN.plain,
        0.05,
      );
    }
  }
  if (t < 0.75) {
    const grow = 1 - (1 - t / 0.75) ** 3;
    const r = size * 0.62 * grow;
    const pale = min(3, Math.floor(t * 6));
    for (let k = 0; k < 3; k++) {
      const own = FIRE[min(3, pale + k)] as Colour;
      const high = [0.2 + k * r * 0.22, 0.4 + r * (0.3 + k * 0.24)] as const;
      o.round(0, 0, r * (1 - k * 0.24), high, own, PATTERN.light);
    }
    for (let k = 0; k < 14; k++) {
      const angle = k * 0.449 + e.x;
      const far = size * grow * (0.7 + ((k * 37) % 10) * 0.045);
      const z = sin((t / 0.75) * 3) * (2 + (k % 4));
      const [a, b] = [cos(angle) * far, sin(angle) * far];
      const own = FIRE[1 + (k % 3)] as Colour;
      o.box([a - 0.3, a + 0.3], [b - 0.3, b + 0.3], [z, z + 0.5], own, PATTERN.light);
    }
  }
  if (t > 0.25 && t < 4.5) {
    // Then smoke that rises and drifts away.
    for (let k = 0; k < 9; k++) {
      const own = min(1, (t - 0.25 - k * 0.05) / 4);
      if (own <= 0 || own >= 1) continue;
      const angle = k * 2.4;
      const far = size * (0.12 + own * 0.3);
      const r = size * 0.2 * (1 - own) + 0.3;
      const tone = 34 + own * 60;
      const z = 1 + own * 12 + (k % 3);
      const [a, b] = [cos(angle) * far + own * 3, sin(angle) * far + own];
      o.round(a, b, r, [z, z + r], [tone, tone, tone + 8]);
    }
  }
  if (t < 1.4) life.glow(e.x, e.y, size * 3.4, [255, 170, 80, round(255 * (1 - t / 1.4))]);
}

/** Fire above all: it boils up, hangs over the street and rains burning pieces. */
function fireball(c: Cast) {
  const { big } = c;
  scorch(c);
  shock(c, 0.3, 0.5);
  ball(c, {
    count: 13 + 27 * big,
    fire: 0.95 + 1.3 * big,
    smoke: 1.8 + 2.4 * big,
    wide: 0.54,
    rise: 0.34,
    puffs: 0.27,
    heat: 1.3,
    tone: 0.13,
    embers: 0.32,
  });
  for (const p of pops(c)) {
    const small = { count: 9, fire: 0.5, smoke: 0.9, wide: 0.4, rise: 0.3, puffs: 0.24 };
    ball(c, { ...small, heat: 1.3, tone: 0.13, embers: 0.3 }, p.from, p.x, p.y, p.part, 20);
  }
  chunks(c, 5 + 11 * big, 0.12);
  sparks(c, 8 + 16 * big, WHITE);
  burst(c);
}

/** A short hard bang, and then a fat black cloud that keeps on burning inside. */
function blackCloud(c: Cast) {
  const { big } = c;
  scorch(c);
  shock(c, 0.16);
  // The fire below it is the last to go.
  ball(
    c,
    {
      count: 7 + 9 * big,
      fire: 1.3 + 1.6 * big,
      smoke: 1,
      wide: 0.26,
      rise: 0.06,
      puffs: 0.17,
      heat: 1.25,
      tone: 0.05,
      embers: 0.5,
    },
    0,
    0,
    0,
    1,
    10,
  );
  ball(c, {
    count: 16 + 30 * big,
    fire: 0.42 + 0.6 * big,
    smoke: 3.6 + 4 * big,
    wide: 0.5,
    rise: 0.5,
    puffs: 0.23,
    heat: 1.05,
    tone: 0.04,
    embers: 0.42,
  });
  for (const p of pops(c)) {
    const small = { count: 8, fire: 0.34, smoke: 1.6, wide: 0.4, rise: 0.4, puffs: 0.26 };
    ball(c, { ...small, heat: 1.2, tone: 0.05, embers: 0.4 }, p.from, p.x, p.y, p.part, 20);
  }
  chunks(c, 4 + 8 * big, 0.04);
  sparks(c, 6 + 12 * big, WHITE);
  burst(c);
}

/** Blue-white and crackling: lightning over the wreck, and a rain of sparks. */
function highVoltage(c: Cast) {
  const { big, t, size } = c;
  scorch(c);
  ring(c);
  shock(c, 0.3);
  ball(c, {
    count: 10 + 17 * big,
    fire: 0.55 + 0.8 * big,
    smoke: 2 + 2 * big,
    wide: 0.42,
    rise: 0.26,
    puffs: 0.23,
    heat: 1.3,
    tone: 0.09,
    embers: 0.3,
  });
  sparks(c, 30 + 50 * big, BOLT);
  chunks(c, 2 + 4 * big, 0.08);
  const step = Math.floor(t / FLICKER);
  const bolts = boltsAt(c);
  for (let k = 0; k < bolts; k++) bolt(c, k, bolts, step, size * (t < 0.5 ? 1.05 : 0.8));
  burst(c, BOLT);
}

const diceOf = (e: Effect) => {
  const seed = round(e.x * 8) * 31 + round(e.y * 8);
  return (k: number, what: number) => unit(hash(seed, k, what, 77));
};

export function drawBlast(
  life: Life,
  flow: Flow,
  e: Effect,
  now: number,
  look: BlastLook,
  share: number,
  hero: { x: number; y: number },
) {
  const h = e.h ?? 0;
  const t = now - e.since;
  if (t < 0) return;
  const o = life.layer(flow, e.x, e.y, h).at(e.x, e.y, 1, 0, h);
  const own = { a: hero.x - e.x, b: hero.y - e.y };
  const { size } = e;
  const c: Cast = { o, size, big: bigness(size), t, dice: diceOf(e), share, hero: own };
  if (look === "classic") return classic(c, life, e);
  if (look === "fireball") fireball(c);
  else if (look === "black-cloud") blackCloud(c);
  else highVoltage(c);
}

/**
 * The light of all blasts at this moment, the strongest first. `calm` is for who does not want flashes: then it
 * swells and fades instead. `dark` is 1 at night and 0 at noon.
 */
export function flaresOf(
  effects: readonly Effect[],
  now: number,
  look: BlastLook,
  calm: boolean,
  dark: number,
): Flare[] {
  if (look === "classic") return [];
  const list: Flare[] = [];
  // In the sun a fire does not light up much.
  const sun = 0.3 + 0.7 * dark;
  for (const e of effects) {
    if (e.kind !== "blast") continue;
    const t = now - e.since;
    const big = bigness(e.size);
    const lasts = 2.4 + 3 * big;
    if (t < 0 || t > lasts) continue;
    const dice = diceOf(e);
    const step = Math.floor(t / FLICKER);
    // A bang, and what is left of the light while the fire dies down.
    const bang = (s: number, fade: number) => (s < 0 ? 0 : exp(-max(0, s - 0.05) / fade));
    let fire = 6.5 * bang(t, 0.22 + 0.3 * big) + 3.2 * bang(t, 0.9 + 0.9 * big);
    let blue = 0;
    if (look === "high-voltage") {
      fire *= 0.6;
      // The later crackles light up only a little: a whole screen that flickers is no fun.
      const crackles = !calm && boltsAt({ t, big, dice }) > 0;
      blue = 6 * bang(t, 0.12 + 0.1 * big) + (crackles ? 0.8 : 0);
    } else {
      if (look === "black-cloud") fire = 7.5 * bang(t, 0.15 + 0.16 * big) + 2.6 * bang(t, 1 + big);
      for (const p of pops({ size: e.size, big, dice })) fire += 4 * bang(t - p.from, 0.12);
    }
    if (calm) {
      fire = min(1.6, fire) * min(1, t * 4);
      blue = min(0.8, blue) * min(1, t * 4);
    } else fire *= 0.86 + 0.28 * dice(step, 95);
    fire *= min(1, (lasts - t) * 2) * sun;
    blue *= sun;
    list.push({
      x: e.x,
      y: e.y,
      z: (e.h ?? 0) + 2 + e.size * 0.16,
      reach: 16 + e.size * 3.1,
      hue: [fire + blue * 0.55, fire * 0.56 + blue * 0.8, fire * 0.2 + blue * 1.15],
    });
  }
  list.sort((a, b) => b.hue[0] + b.hue[2] - a.hue[0] - a.hue[2]);
  return list.slice(0, MOST_FLARES);
}
