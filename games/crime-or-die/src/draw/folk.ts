/**
 * What people look like from above: shoulders, a head with hair or a hat, and what they carry. Boxes, so
 * arms and legs really move and somebody who flies through the air turns over.
 */
import { type ArmId, armOf } from "../people/arms";
import type { Item, Look } from "../people/look";
import type { Tool } from "../people/temper";
import { LOOKS } from "./armlooks";
import { drawGun, GUNS } from "./arms";
import { type Colour, PATTERN, type Solids } from "./solids";

/** Who does not play has one of our guns, or something else to hit with. */
const NAMES: ReadonlySet<string> = new Set(GUNS.values());
const isGun = (tool: Tool): tool is Tool & ArmId => NAMES.has(tool);
/** Of the letters on their back, and on the roof of their cars. */
export const FBI_YELLOW: Colour = [255, 208, 50];

export interface Pose {
  x: number;
  y: number;
  dx: number;
  dy: number;
  /** How high above the ground. */
  z: number;
  /** Metres walked, for the legs, and metres per second. */
  steps: number;
  pace: number;
  state:
    | "stand"
    | "walk"
    | "run"
    // Runs for their life, with both arms in the air.
    | "panic"
    | "fly"
    | "flail"
    | "lie"
    | "hands"
    // The same, with a gun before their nose.
    | "surrender"
    | "sit"
    | "phone"
    | "kneel"
    | "climb"
    // At work: both hands on something, arms crossed, hands on the back, at a desk, and flat in a bed.
    | "busy"
    // Before a toilet, with both hands where you would expect them.
    | "relief"
    | "cross"
    | "cuffs"
    | "desk"
    | "sleep"
    // In a hospital: under a blanket, and on an operating table with more or less to see.
    | "bed"
    | "cloth"
    | "spot"
    | "open"
    // In the water, and in the sun on the deck of a boat.
    | "swim"
    | "sun"
    // Out of sight from somebody with a gun, as small as they can be.
    | "cower";
  /** For who climbs over a fence: how far they are, from 0 to 1. */
  part?: number;
  /** Seconds on the clock. */
  clock: number;
  /** Only the main boxes. */
  plain?: boolean;
  /** Hurt so badly that they wait for an ambulance. */
  out?: boolean;
  /** For a player: what is in their hands, by its number in `ARMS`, and the blow they deal now. */
  arm?: number;
  blow?: Blow | null;
  /** Something hit them just now: from 1 at that moment to 0. */
  flinch?: number;
  /** For who does not play and hits back: what with. */
  tool?: Tool;
  /** For a player in a hospital bed: their own colour, so you find them. */
  blanket?: Colour;
}
/** A blow, from 0 when it begins to 1, and with which hand. */
export interface Blow {
  part: number;
  side: 1 | -1;
}

const dark = (c: readonly [number, number, number], by = 0.75): Colour => [
  c[0] * by,
  c[1] * by,
  c[2] * by,
];
const TAN: Colour = [150, 108, 70];
const BLACK: Colour = [32, 28, 38];
const STEEL: Colour = [150, 152, 164];
const WHITE: Colour = [236, 232, 224];
const DOGS: Colour[] = [
  [196, 156, 104],
  [66, 50, 42],
  [226, 218, 204],
  [140, 92, 56],
];

function dog(s: Solids, a: number, b: number, k: number, steps: number) {
  const c = DOGS[k % DOGS.length] as Colour;
  const hop = Math.sin(steps * 5 + k) * 0.05;
  s.box([a - 0.3, a + 0.25], [b - 0.13, b + 0.13], [0.2, 0.48], c);
  s.box([a + 0.2 + hop, a + 0.45 + hop], [b - 0.1, b + 0.1], [0.34, 0.6], c);
  s.box([a - 0.48, a - 0.3], [b - 0.03 + hop, b + 0.03 + hop], [0.42, 0.52], c);
}

/** A dog that got loose, with its leash behind it. The spot and the direction are set already. */
export function drawStray(o: Solids, sort: number, steps: number) {
  dog(o, 0, 0, sort, steps);
  const c = DOGS[sort % DOGS.length] as Colour;
  // It gallops: the front legs and the back legs in turns.
  const leap = Math.sin(steps * 2.6 + sort);
  for (const b of [-0.09, 0.09]) {
    for (const a of [0.18 + leap * 0.16, -0.22 - leap * 0.16]) {
      o.box([a - 0.04, a + 0.04], [b - 0.04, b + 0.04], [0, 0.24], dark(c, 0.8));
    }
  }
  const drag = Math.sin(steps * 1.3 + sort) * 0.18;
  o.beam([0.18, 0, 0.5], [-0.55, drag * 0.5, 0.1], 0.035, BLACK as Colour);
  o.beam([-0.55, drag * 0.5, 0.05], [-1.15, drag, 0.05], 0.035, BLACK as Colour);
}

/** Draws one person. The spot and the direction come from the pose. */
export function drawPerson(s: Solids, l: Look, p: Pose) {
  if (p.state === "flail") flail(s.at(p.x, p.y, p.dx, p.dy, p.z), l, p.clock);
  else if (p.state === "lie" || p.state === "fly") tumble(s, l, p);
  else if (p.state === "kneel") kneel(s, l, p);
  else if (p.state === "cower") cower(s, l, p);
  else if (p.state === "climb") climb(s, l, p);
  else if (p.state === "swim") swims(s, l, p);
  else if (p.state === "sun") sunbathes(s.at(p.x, p.y, p.dx, p.dy, p.z), l, p.clock);
  else if (p.state === "sit" || p.state === "desk") seated(s, l, p);
  else if (p.state === "sleep") asleep(s.at(p.x, p.y, p.dx, p.dy, p.z), l, p);
  else if (p.state === "bed")
    tuckedIn(s.at(p.x, p.y, p.dx, p.dy, p.z), l, p.clock, p.blanket ?? WARD);
  else if (p.state === "cloth" || p.state === "spot" || p.state === "open")
    onTable(s.at(p.x, p.y, p.dx, p.dy, p.z), l, p.state, p.clock);
  else figure(s.at(p.x, p.y, p.dx, p.dy, p.z), l, p);
}

const FOAM: Colour = [214, 230, 242];
/** Metres they get further with one round of both arms: slowly, and when they are in a hurry. From this speed on they are. */
const [STROKE, CRAWLS, HURRY] = [1.7, 2.1, 2.4] as const;
/**
 * In the water, that lies at 0 here (feedback 296): flat on their belly, slowly with both arms at once and their legs as a frog,
 * fast with one arm after the other and legs that kick. Whoever stays where they are keeps their head up.
 */
function swims(s: Solids, l: Look, p: Pose) {
  const bob = Math.sin(p.clock * 1.8 + l.dice * 9) * 0.03;
  const o = s.at(p.x, p.y, p.dx, p.dy, p.z + bob);
  const [top, legs, skin] = [dark(l.top, 0.9), dark(l.legs, 0.8), l.skin as Colour];
  const w = 0.23 * l.size;
  /** From a shoulder to a hand. Below the water there is nothing to see of it. */
  const arm = (side: number, a: number, b: number, z: number) => {
    if (z < -0.08) return;
    const hand = Math.max(0.03, z);
    const y = side * b;
    o.beam([0.18, side * w, 0.1], [a, y, hand], 0.13, dark(l.top, 0.95));
    o.box([a - 0.07, a + 0.09], [y - 0.07, y + 0.07], [hand - 0.02, hand + 0.09], skin);
  };
  if (p.pace < 0.35) {
    // On the spot: shoulders above the water, and hands that go to and fro on top of it.
    const turn = Math.sin(p.clock * 3.4 + l.dice * 7);
    o.box([-0.14, 0.14], [-w - 0.03, w + 0.03], [0, 0.2], top);
    for (const side of [1, -1]) arm(side, 0.26 + turn * 0.16, 0.58, 0.05);
    for (let k = 0; k < 3; k++) {
      const [way, far] = [k * 2.1 + p.clock * 0.7, 0.72 + ((p.clock * 0.35 + k / 3) % 1) * 0.5];
      const [a, b] = [Math.cos(way) * far, Math.sin(way) * far];
      o.box([a - 0.09, a + 0.09], [b - 0.09, b + 0.09], [0.01, 0.04], FOAM);
    }
    head(s.at(p.x, p.y, p.dx, p.dy, p.z + bob - 1.2), l, 0.02, p);
    return;
  }
  const fast = p.pace > HURRY;
  const round = (p.steps / (fast ? CRAWLS : STROKE)) * Math.PI * 2;
  o.box([-0.52, 0.24], [-w, w], [0.01, 0.17], top);
  if (fast) {
    for (const side of [1, -1]) {
      // Over the water to the front, and below it back again.
      const way = round + (side > 0 ? 0 : Math.PI);
      const [a, z] = [0.24 + Math.cos(way) * 0.62, Math.sin(way) * 0.5];
      arm(side, a, 0.28 + Math.max(0, Math.sin(way)) * 0.14, z);
      if (Math.cos(way) > 0.75 && z < 0.2) {
        o.box([a - 0.12, a + 0.14], [side * 0.3 - 0.13, side * 0.3 + 0.13], [0.02, 0.1], FOAM);
      }
      const kick = Math.sin(round * 3 + side * 1.57);
      o.beam([-0.5, side * 0.1, 0.07], [-1.22, side * 0.12, 0.05 + kick * 0.1], 0.16, legs);
      const splash = Math.max(0, kick) * 0.24;
      o.box([-1.5, -1.24], [side * 0.14 - 0.1, side * 0.14 + 0.1], [0.02, 0.06 + splash], FOAM);
    }
  } else {
    // Hands together to the front, and then wide to the sides: that is when the legs close.
    const open = 0.5 - 0.5 * Math.cos(round);
    const reach = 0.86 - open * 0.62;
    for (const side of [1, -1]) {
      arm(side, reach, 0.12 + Math.sin(open * Math.PI) * 0.5 + open * 0.12, 0.05);
      const wide = Math.sin(open * Math.PI) * 0.3;
      const [knee, foot] = [side * (0.13 + wide), side * (0.1 + wide * 0.6)];
      o.beam([-0.5, side * 0.1, 0.05], [-0.82, knee, 0.04], 0.16, legs);
      o.beam([-0.82, knee, 0.04], [-1.2, foot, 0.03], 0.14, legs);
    }
  }
  // Two lines on the water that fan out behind the shoulders.
  for (const side of [1, -1]) {
    o.beam([0.42, side * 0.3, 0.02], [-0.7, side * (fast ? 0.86 : 0.66), 0.02], 0.06, FOAM);
  }
  head(s.at(p.x, p.y, p.dx, p.dy, p.z + bob - 1.34), l, 0.42, p);
}

/** Over a fence: hand over hand up, flat on the belly across the top, and down on the other side. */
function climb(s: Solids, l: Look, p: Pose) {
  const [top, legs, skin] = [l.top as Colour, l.legs as Colour, l.skin as Colour];
  const sleeve = dark(l.top, 0.9);
  const o = s.at(p.x, p.y, p.dx, p.dy, p.z);
  const w = 0.5 * l.size;
  const t = p.part ?? 0;
  const limb = (
    side: number,
    from: readonly [number, number, number],
    to: readonly [number, number, number],
    thick: number,
    c: Colour,
    end: Colour,
  ) => {
    o.beam([from[0], side * from[1], from[2]], [to[0], side * to[1], to[2]], thick, c);
    const [a, b, z] = [to[0], side * to[1], to[2]];
    o.box([a - 0.09, a + 0.09], [b - 0.09, b + 0.09], [z - 0.05, z + 0.12], end);
  };
  if (t > 0.5 && t < 0.78) {
    // Across the top, one leg after the other swings over.
    const swing = (t - 0.5) / 0.28;
    o.box([-0.35, 0.35], [-0.25, 0.25], [0.1, 0.4], top);
    for (const side of [1, -1]) {
      limb(side, [0.25, 0.24, 0.3], [0.62, 0.42, 0.08], 0.16, sleeve, skin);
      const over = side > 0 ? swing : swing * 0.4;
      limb(
        side,
        [-0.3, 0.14, 0.26],
        [-0.95 + over * 0.9, 0.3 + over * 0.45, 0.2],
        0.2,
        legs,
        BLACK,
      );
    }
    head(s.at(p.x + p.dx * 0.42, p.y + p.dy * 0.42, p.dx, p.dy, p.z - 1.2), l, 0.1, p);
    return;
  }
  const down = t >= 0.78;
  // Up: hands and knees take turns. Down: they hang on to the top behind them.
  const beat = Math.sin(t * 34);
  o.box([-0.2, 0.14], [-w, w], [0.72, 1.34], top);
  for (const side of [1, -1]) {
    const turn = beat * side;
    if (down) limb(side, [-0.05, w, 1.25], [-0.5, w - 0.05, 1.55], 0.16, sleeve, skin);
    else limb(side, [0.05, w, 1.25], [0.46, w - 0.06, 1.45 + turn * 0.28], 0.16, sleeve, skin);
    const knee = down ? 0.05 : 0.12 + Math.max(0, turn) * 0.3;
    const out = down ? 0.2 : 0.26 + Math.max(0, turn) * 0.24;
    limb(side, [-0.06, 0.13, 0.76], [knee, out, 0.16 + Math.max(0, turn) * 0.3], 0.2, legs, BLACK);
  }
  head(s.at(p.x, p.y, p.dx, p.dy, p.z - 0.06), l, down ? -0.1 : 0.04, p);
}

/** On a chair, a bench or the edge of a bed. At a desk both hands lie on it, and they type. */
function seated(s: Solids, l: Look, p: Pose) {
  const [top, legs, skin] = [l.top as Colour, l.legs as Colour, l.skin as Colour];
  const o = s.at(p.x, p.y, p.dx, p.dy, p.z);
  const w = 0.47 * l.size;
  for (const side of [0.15, -0.15]) {
    o.box([-0.1, 0.42], [side - 0.09, side + 0.09], [0.44, 0.6], legs);
    o.box([0.3, 0.46], [side - 0.09, side + 0.09], [0, 0.44], legs);
    o.box([0.32, 0.54], [side - 0.09, side + 0.09], [0, 0.12], BLACK);
  }
  // Breathing, and at a desk a bit forward.
  const lean = p.state === "desk" ? 0.07 : Math.sin(p.clock * 1.4 + l.dice * 9) * 0.012;
  o.box([-0.2 + lean, 0.16 + lean], [-w, w], [0.5, 1.08], top);
  for (const side of [1, -1]) {
    const tap = p.state === "desk" ? Math.sin(p.clock * 9 + side * 1.4 + l.dice * 7) * 0.04 : 0;
    const hand: [number, number, number] =
      p.state === "desk" ? [0.5 + tap, side * 0.16, 0.84] : [0.32, side * 0.24, 0.66];
    o.beam([lean, side * w * 0.95, 0.96], hand, 0.15, dark(l.top, 0.9));
    const [a, b, z] = hand;
    o.box([a - 0.07, a + 0.09], [b - 0.07, b + 0.07], [z - 0.04, z + 0.08], skin);
  }
  head(s.at(p.x, p.y, p.dx, p.dy, p.z - 0.34), l, 0.04 + lean, p);
}

/**
 * On a bike, measured from the middle of it: they sit `a` metres ahead, and hold something `far` metres before them. That is
 * null for who has a gun in their hands: see `gunner`.
 */
export function astride(o: Solids, l: Look, a: number, far: number | null) {
  const [top, legs, skin] = [l.top as Colour, l.legs as Colour, l.skin as Colour];
  const w = 0.42 * l.size;
  for (const side of [1, -1]) {
    // Around the tank, with their feet on the pegs.
    o.beam([a - 0.05, side * 0.16, 0.86], [a + 0.36, side * 0.3, 0.76], 0.2, legs);
    o.beam([a + 0.36, side * 0.3, 0.76], [a + 0.16, side * 0.3, 0.3], 0.16, legs);
    o.box([a + 0.06, a + 0.34], [side * 0.3 - 0.08, side * 0.3 + 0.08], [0.2, 0.32], BLACK);
  }
  o.box([a - 0.2, a + 0.16], [-w, w], [0.84, 1.42], top);
  if (far !== null) {
    for (const side of [1, -1]) {
      const [x, y] = [a + far, side * 0.32];
      o.beam([a, side * w * 0.95, 1.24], [x, y, 1.1], 0.15, dark(l.top, 0.9));
      o.box([x - 0.08, x + 0.08], [y - 0.08, y + 0.08], [1.04, 1.18], skin);
    }
  }
  head(o, l, a + 0.04, {});
}

/** On their back on a bed, with a blanket up to the chin. The head lies where they look. */
function asleep(o: Solids, l: Look, p: Pose) {
  const skin = l.skin as Colour;
  const breath = Math.sin(p.clock * 1.3 + l.dice * 9) * 0.02;
  const z = 0.52;
  o.box([0.5, 0.86], [-0.18, 0.18], [z, z + 0.3], skin);
  o.box([0.68, 0.92], [-0.2, 0.2], [z, z + 0.33], l.head === "bald" ? skin : (l.hair as Colour));
  o.box([0.1, 0.5], [-0.26, 0.26], [z, z + 0.24 + breath], l.top as Colour);
  o.box([-0.86, 0.26], [-0.33, 0.33], [z, z + 0.28 + breath], [112, 122, 140]);
  o.box([0.14, 0.28], [-0.34, 0.34], [z, z + 0.3 + breath], [206, 212, 224]);
}

/** On their back in the sun, on the deck of a boat: in what they swim in, with their hands behind their head. */
function sunbathes(o: Solids, l: Look, clock: number) {
  const skin = l.skin as Colour;
  const breath = Math.sin(clock * 1.2 + l.dice * 9) * 0.015;
  const cloth = l.thing as Colour;
  o.box([-0.9, 0.86], [-0.34, 0.34], [0, 0.03], towelOf(l));
  for (const b of [-0.12, 0.12]) o.box([-0.84, -0.12], [b - 0.08, b + 0.08], [0.03, 0.16], skin);
  o.box([-0.2, 0.02], [-0.2, 0.2], [0.03, 0.2], cloth);
  o.box([0.02, 0.42], [-0.21, 0.21], [0.03, 0.2 + breath], skin);
  if (l.dice < 0.55) o.box([0.24, 0.36], [-0.215, 0.215], [0.1, 0.22 + breath], cloth);
  for (const b of [-1, 1]) {
    o.beam([0.38, b * 0.2, 0.1], [0.56, b * 0.4, 0.08], 0.1, skin);
    o.beam([0.56, b * 0.4, 0.08], [0.72, b * 0.14, 0.06], 0.1, skin);
  }
  headOnPillow(o, l, 0.05);
  // Sunglasses.
  o.box([0.54, 0.6], [-0.13, 0.13], [0.33, 0.36], BLACK);
}
const TOWELS: readonly Colour[] = [
  [232, 226, 214],
  [228, 112, 96],
  [92, 164, 206],
  [244, 196, 92],
];
const towelOf = (l: Look): Colour =>
  TOWELS[Math.floor(((l.dice * 97) % 1) * TOWELS.length)] as Colour;

/** The head of who lies on their back, at the end they look at. */
function headOnPillow(o: Solids, l: Look, z: number) {
  const [skin, hair] = [l.skin as Colour, l.hair as Colour];
  o.box([0.44, 0.78], [-0.17, 0.17], [z, z + 0.28], skin);
  if (l.head === "bandage") {
    // Only the nose and two eyes look out.
    o.box([0.42, 0.81], [-0.2, 0.2], [z, z + 0.32], [246, 246, 250]);
    o.box([0.5, 0.56], [-0.04, 0.04], [z + 0.32, z + 0.35], skin);
    for (const b of [-0.09, 0.09])
      o.box([0.59, 0.63], [b - 0.03, b + 0.03], [z + 0.32, z + 0.34], BLACK);
    return;
  }
  o.box([0.62, 0.84], [-0.19, 0.19], [z, z + 0.3], l.head === "bald" ? skin : hair);
  if (l.head === "long") o.box([0.44, 0.8], [-0.24, 0.24], [z, z + 0.08], hair);
}
/** The blanket of who lives there by now. */
const WARD: Colour = [116, 190, 192];
/** In a hospital bed: a blanket up to the chest, and both arms on top of it. */
function tuckedIn(o: Solids, l: Look, clock: number, blanket: Colour) {
  const breath = Math.sin(clock * 1.3 + l.dice * 9) * 0.02;
  const z = 0.68;
  headOnPillow(o, l, z + 0.06);
  o.box([0.08, 0.44], [-0.27, 0.27], [z, z + 0.24 + breath], l.top as Colour);
  o.box([-0.84, 0.22], [-0.36, 0.36], [z, z + 0.27 + breath], blanket);
  o.box([0.12, 0.24], [-0.37, 0.37], [z, z + 0.29 + breath], [240, 244, 248]);
  for (const s of [1, -1]) {
    o.beam([0.34, s * 0.27, z + 0.24], [-0.04, s * 0.2, z + 0.32], 0.12, l.top as Colour);
    o.box(
      [-0.12, 0],
      [s * 0.2 - 0.06, s * 0.2 + 0.06],
      [z + 0.28, z + 0.4 + breath],
      l.skin as Colour,
    );
  }
}
const [CLOTH, FOLD, BLOOD]: Colour[] = [
  [56, 156, 118],
  [40, 124, 92],
  [168, 16, 24],
];
/** Under a green cloth with a hole in it. How much there is to see through that is not the same in every theatre. */
function onTable(o: Solids, l: Look, much: "cloth" | "spot" | "open", clock: number) {
  const breath = Math.sin(clock * 1.1 + l.dice * 9) * 0.015;
  const z = 0.92;
  headOnPillow(o, l, z);
  o.box([0.36, 0.44], [-0.3, 0.3], [z, z + 0.42], FOLD as Colour);
  o.box([-0.92, 0.38], [-0.42, 0.42], [z, z + 0.24 + breath], CLOTH as Colour);
  for (const a of [-0.62, -0.38])
    o.box([a, a + 0.03], [-0.42, 0.42], [z + 0.24, z + 0.26 + breath], FOLD as Colour);
  // A mask, and a hose to the machine.
  o.box([0.46, 0.6], [-0.09, 0.09], [z + 0.28, z + 0.36], [214, 238, 246]);
  o.beam([0.52, 0.06, z + 0.34], [0.9, 0.3, z + 0.2], 0.05, [190, 214, 224]);
  if (much === "cloth") return;
  const top = z + 0.25 + breath;
  const red = BLOOD as Colour;
  if (much === "spot") {
    o.box([-0.16, 0.08], [-0.12, 0.12], [top, top + 0.02], l.skin as Colour);
    o.round(-0.04, 0, 0.06, [top + 0.02, top + 0.035], red);
    return;
  }
  // As much as with the guns: over the cloth, over the edge, and on the floor on both sides.
  o.box([-0.24, 0.14], [-0.18, 0.18], [top, top + 0.02], red);
  o.box([-0.15, 0.06], [-0.1, 0.1], [top + 0.02, top + 0.03], [92, 6, 14]);
  const beat = Math.max(0, Math.sin(clock * 7)) * 0.035;
  o.round(-0.05, 0.01, 0.07 + beat, [top + 0.03, top + 0.07], [216, 36, 52]);
  const drops: [number, number, number][] = [
    [-0.36, 0.22, 0.09],
    [0.2, -0.26, 0.07],
    [-0.44, -0.16, 0.06],
    [0.1, 0.3, 0.05],
    [-0.02, -0.32, 0.08],
  ];
  for (const [a, b, r] of drops) o.round(a, b, r, [top, top + 0.012], red);
  const floor: [number, number, number][] = [
    [-0.1, 0.72, 0.3],
    [0.24, 0.94, 0.15],
    [-0.46, 0.9, 0.12],
    [-0.02, -0.7, 0.24],
    [-0.5, -0.86, 0.16],
    [0.36, -0.98, 0.1],
  ];
  for (const [a, b, r] of floor) o.round(a, b, r, [0.012, 0.02], [138, 14, 22]);
}

/** What the arms of somebody at work do. */
function workingArms(
  o: Solids,
  l: Look,
  state: "busy" | "cross" | "cuffs" | "relief",
  clock: number,
) {
  const w = 0.5 * l.size;
  const [skin, sleeve] = [l.skin as Colour, dark(l.top, 0.9)];
  const t = clock * 5 + l.dice * 9;
  /** Where a hand is, for the one side or the other. */
  const hands: Record<typeof state, (side: number) => [number, number, number]> = {
    busy: (side) => [
      0.44 + Math.sin(t + side) * 0.05,
      side * 0.17 + Math.cos(t * 0.7) * 0.05,
      1.02,
    ],
    cross: (side) => [0.24, -side * 0.2, 1.12 + side * 0.05],
    cuffs: (side) => [-0.27, side * 0.07, 0.9],
    relief: (side) => [0.2, side * 0.07, 0.84],
  };
  for (const side of [1, -1]) {
    const shoulder: [number, number, number] = [0, side * w * 0.95, 1.26];
    const hand = hands[state](side);
    o.beam(shoulder, hand, 0.16, sleeve);
    const [a, b, z] = hand;
    o.box([a - 0.08, a + 0.08], [b - 0.08, b + 0.08], [z - 0.06, z + 0.09], skin);
  }
  if (state === "cuffs") o.box([-0.33, -0.23], [-0.13, 0.13], [0.96, 1.02], [222, 228, 240]);
}

/** On their knees beside somebody, both hands at work, with a first-aid bag next to them. */
function kneel(s: Solids, l: Look, p: Pose) {
  const [top, legs, skin] = [l.top as Colour, l.legs as Colour, l.skin as Colour];
  const o = s.at(p.x, p.y, p.dx, p.dy, p.z);
  const w = 0.5 * l.size;
  // Two pushes a second.
  const push = Math.sin(p.clock * 12 + l.dice * 6) * 0.07;
  o.box([-0.62, 0.12], [0.05, 0.27], [0, 0.24], legs);
  o.box([-0.62, 0.12], [-0.27, -0.05], [0, 0.24], legs);
  o.box([-0.74, -0.6], [-0.27, 0.27], [0, 0.2], BLACK);
  o.box([-0.2, 0.2], [-w, w], [0.24, 0.92], top);
  for (const side of [1, -1]) {
    o.beam([0.1, side * w, 0.8], [0.62 + push, side * 0.12, 0.44 - push], 0.16, dark(l.top, 0.9));
  }
  o.box([0.56 + push, 0.76 + push], [-0.15, 0.15], [0.36 - push, 0.5 - push], skin);
  if (!p.plain) {
    o.box([-0.1, 0.4], [w + 0.3, w + 0.66], [0, 0.34], [206, 44, 44]);
    o.box([0.06, 0.24], [w + 0.33, w + 0.63], [0.34, 0.37], WHITE);
    o.box([-0.04, 0.34], [w + 0.42, w + 0.54], [0.34, 0.37], WHITE);
  }
  head(s.at(p.x, p.y, p.dx, p.dy, p.z - 0.5), l, 0.14, p);
}

/** On their knees with their head down and both arms over it. They shake a bit. */
function cower(s: Solids, l: Look, p: Pose) {
  const [top, legs, skin] = [l.top as Colour, l.legs as Colour, l.skin as Colour];
  const shake = Math.sin(p.clock * 31 + l.dice * 40) * 0.012;
  const o = s.at(p.x, p.y, p.dx, p.dy, p.z);
  const w = 0.46 * l.size;
  o.box([-0.5, 0.14], [0.03, 0.27], [0, 0.26], legs);
  o.box([-0.5, 0.14], [-0.27, -0.03], [0, 0.26], legs);
  if (!p.plain) o.box([-0.62, -0.48], [-0.25, 0.25], [0, 0.18], BLACK);
  // The back slopes down to the front.
  o.box([-0.42, -0.06], [-w + shake, w + shake], [0.26, 0.78], top);
  o.box([-0.06, 0.22], [-w + shake, w + shake], [0.2, 0.66], dark(l.top, 0.94));
  head(s.at(p.x, p.y, p.dx, p.dy, p.z - 1.06), l, 0.34 + shake, p);
  for (const side of [1, -1]) {
    const elbow = [0.44, side * (w + 0.02), 0.62 + shake] as [number, number, number];
    o.beam([0.06, side * w, 0.62], elbow, 0.15, dark(l.top, 0.86));
    o.beam(elbow, [0.3, side * 0.09, 0.84 + shake], 0.13, dark(l.top, 0.86));
    const hand = [side * 0.1 - 0.08, side * 0.1 + 0.08] as [number, number];
    o.box([0.2, 0.36], hand, [0.78 + shake, 0.9 + shake], skin);
  }
}

/** Somebody upright, on the spot where `o` was put and looking along its direction. */
/** Hands that hit: one fist shoots out while the other covers the chin. */
function boxer(o: Solids, l: Look, { part, side }: Blow, knife = false) {
  const w = 0.5 * l.size;
  // Out in a flash, and back a bit slower.
  const k = Math.sin(Math.min(1, part * 1.5) ** 0.7 * Math.PI);
  for (const s of [1, -1] as const) {
    const out = s === side ? 0.24 + 0.62 * k : 0.24;
    const b = s * (s === side ? w * (1 - 0.75 * k) : w * 0.6);
    o.beam([0, s * w, 1.22], [out, b, 1.28], 0.18, dark(l.top, 0.9));
    o.box([out - 0.06, out + 0.16], [b - 0.12, b + 0.12], [1.18, 1.42], l.skin as Colour);
    if (!knife || s !== 1) continue;
    o.box([out + 0.14, out + 0.24], [b - 0.05, b + 0.05], [1.26, 1.36], BLACK);
    o.box([out + 0.24, out + 0.56], [b - 0.045, b + 0.045], [1.28, 1.34], [226, 232, 244]);
  }
}
const [WOOD, GRIP]: Colour[] = [
  [204, 156, 98],
  [70, 46, 40],
];
/** Both hands on a bat. Without a blow it rests on the shoulder, with one it comes round from the side. */
function batter(o: Solids, l: Look, blow: Blow | null, swing: number) {
  const w = 0.5 * l.size;
  const [skin, sleeve] = [l.skin as Colour, dark(l.top, 0.9)];
  /** From the right shoulder to far over the left. It goes fast in the middle, where it lands. */
  const turn = (part: number) => {
    const t = Math.min(1, part / 0.62);
    return 2.1 - 3.5 * (t * t * (3 - 2 * t));
  };
  const from = (angle: number, r: number): readonly [number, number] => [
    Math.cos(angle) * r,
    Math.sin(angle) * r,
  ];
  if (!blow) {
    const a = 0.16 + swing * 0.08;
    o.beam([0, w, 1.2], [a, w * 0.75, 1.1], 0.17, sleeve);
    o.beam([0, -w, 1.2], [-swing * 0.15, -w - 0.04, 0.85], 0.17, sleeve);
    o.box([a - 0.09, a + 0.1], [w * 0.75 - 0.1, w * 0.75 + 0.1], [1.04, 1.24], skin);
    o.beam([a, w * 0.75, 1.1], [a - 0.3, w + 0.12, 1.5], 0.09, GRIP as Colour);
    o.beam([a - 0.3, w + 0.12, 1.5], [a - 0.85, w + 0.34, 1.86], 0.16, WOOD as Colour);
    return;
  }
  const angle = turn(blow.part);
  const [ha, hb] = from(angle * 0.6, 0.46);
  for (const s of [1, -1]) o.beam([0.02, s * w * 0.9, 1.22], [ha, hb, 1.16], 0.17, sleeve);
  o.box([ha - 0.12, ha + 0.12], [hb - 0.12, hb + 0.12], [1.06, 1.28], skin);
  const [c, s] = from(angle, 1);
  const along = (r: number): [number, number, number] => [ha + c * r, hb + s * r, 1.18];
  o.beam(along(0), along(0.35), 0.09, GRIP as Colour);
  o.beam(along(0.35), along(1.15), 0.17, WOOD as Colour);
  // A pale streak where it just was.
  if (blow.part > 0.55) return;
  for (let k = 1; k <= 5; k++) {
    const old = turn(Math.max(0, blow.part - k * 0.03));
    const [a, b] = from(old * 0.6, 0.46);
    const [x, y] = from(old, 1);
    const r = 0.06 - k * 0.008;
    const [ex, ey] = [a + x * 1.08, b + y * 1.08];
    o.box([ex - r * 2, ex + r * 2], [ey - r * 2, ey + r * 2], [1.16, 1.22], [236, 232, 248]);
  }
}

/** Both hands on a gun, straight ahead. It jumps back with every shot. How each is held is in `armlooks.ts`. */
export function gunner(o: Solids, l: Look, id: ArmId, blow: Blow | null) {
  const w = 0.5 * l.size;
  const [skin, sleeve] = [l.skin as Colour, dark(l.top, 0.9)];
  const { held = "long", steady = false, worn } = LOOKS[id] ?? {};
  // First of all, so it is there however they hold it.
  worn?.(o);
  if (held === "throws") {
    // One arm back over the shoulder, and then forwards. What they throw is gone from there.
    const swing = blow ? Math.min(1, blow.part * 5) : 0;
    const hand: [number, number, number] = blow
      ? [-0.3 + swing * 0.95, w * 0.7, 1.7 - swing * 0.35]
      : [0.26, w * 0.85, 1.16];
    o.beam([0, -w, 1.2], [0.06, -w - 0.04, 0.85], 0.17, sleeve);
    o.beam([0, w * 0.95, 1.24], hand, 0.17, sleeve);
    const [a, b, z] = hand;
    o.box([a - 0.1, a + 0.1], [b - 0.1, b + 0.1], [z - 0.06, z + 0.12], skin);
    if (!blow || swing < 0.6) drawGun(o, id, a, b, z + 0.04);
    return;
  }
  const back = blow && !steady ? 0.13 * Math.max(0, 1 - blow.part * 2.2) : 0;
  if (held === "shoulder") {
    // It lies on the shoulder, with both hands under it.
    for (const s of [1, -1]) o.beam([0, s * w * 0.95, 1.24], [0.42 - back, 0.2, 1.3], 0.17, sleeve);
    o.box([0.32 - back, 0.52 - back], [0.1, 0.32], [1.2, 1.36], skin);
    drawGun(o, id, -0.5 - back * 2, 0.24, 1.44);
    return;
  }
  if (held === "hip") {
    // On the hip, one hand behind it and one on top. It trembles, and the barrels go round one place for every shot.
    const [kick, turn] = [back * 0.35, ((blow?.part ?? 0) * Math.PI) / 3];
    o.beam([0, w * 0.95, 1.22], [0.16 - kick, 0.3, 0.98], 0.17, sleeve);
    o.beam([0, -w * 0.95, 1.22], [0.46 - kick, 0.12, 1.08], 0.17, sleeve);
    o.box([0.08 - kick, 0.26 - kick], [0.2, 0.4], [0.9, 1.06], skin);
    o.box([0.38 - kick, 0.56 - kick], [0.04, 0.24], [1.04, 1.18], skin);
    drawGun(o, id, 0.2 - kick, 0.24, 0.86, 1, turn);
    return;
  }
  const long = held === "long";
  // A long one lies against the shoulder, with one hand further along it.
  const [near, far] = long ? [0.22 - back, 0.56 - back] : [0.46 - back, 0.46 - back];
  const b = long ? 0.14 : 0;
  o.beam([0, w * 0.95, 1.24], [near, b + 0.05, 1.16], 0.17, sleeve);
  o.beam([0, -w * 0.95, 1.24], [far, b - 0.05, 1.16], 0.17, sleeve);
  for (const a of long ? [near, far] : [near]) {
    o.box([a - 0.09, a + 0.09], [b - 0.11, b + 0.11], [1.06, 1.22], skin);
  }
  drawGun(o, id, long ? 0.14 - back : near + 0.02, b, 1.2);
}

export function figure(
  o: Solids,
  l: Look,
  p: Pick<
    Pose,
    "steps" | "pace" | "state" | "clock" | "plain" | "arm" | "blow" | "flinch" | "tool"
  >,
) {
  const { size } = l;
  /** How far back a blow throws them: the shoulders a bit, and the head twice as far. */
  const back = (p.flinch ?? 0) * 0.17;
  const panic = p.state === "panic";
  const swing = p.pace > 0.1 ? Math.sin(p.steps * (p.state === "run" || panic ? 2.6 : 3.6)) : 0;
  const run = p.state === "run" || panic || l.kind.runs === true;
  const [top, legs] = [l.top as Colour, l.legs as Colour];
  const w = 0.5 * size;
  const shoes: Colour = l.kind.name === "nurse" ? WHITE : BLACK;
  const riding = l.item === "wheelchair" || l.item === "board";
  if (!p.plain) {
    const reach = (run ? 0.42 : 0.28) * swing;
    if (riding) o.box([-0.1, 0.4], [-0.2, 0.2], [0.35, 0.6], legs);
    else {
      o.box([-0.12 + reach, 0.2 + reach], [0.06, 0.26], [0, 0.8], legs);
      o.box([-0.12 - reach, 0.2 - reach], [-0.26, -0.06], [0, 0.8], legs);
      o.box([0.1 + reach, 0.3 + reach], [0.06, 0.26], [0, 0.14], shoes);
      o.box([0.1 - reach, 0.3 - reach], [-0.26, -0.06], [0, 0.14], shoes);
    }
  }
  // Shoulders, and arms that swing against the legs.
  o.box([-0.19 - back, 0.19 - back], [-w, w], [0.8, 1.42], top);
  const { tool } = p;
  const mine = p.arm === undefined ? undefined : GUNS.get(p.arm);
  const gun = tool && isGun(tool) ? tool : mine;
  const swings = tool === "bat" || (p.arm !== undefined && armOf(p.arm).swings);
  if (tool === "cane") {
    // Round and round with it, at whatever is there.
    const turn = Math.sin(p.clock * 11) * 1.5;
    const hand: [number, number, number] = [0.42, w * 0.3, 1.2];
    for (const s of [1, -1]) o.beam([0, s * w * 0.95, 1.24], hand, 0.17, dark(l.top, 0.9));
    const end = [0.42 + Math.cos(turn) * 1.25, w * 0.3 + Math.sin(turn) * 1.25, 1.05] as const;
    o.beam(hand, [end[0], end[1], end[2]], 0.06, WHITE as Colour);
  } else if (back > 0.02 && !p.arm && !p.blow) {
    // Both hands up before the face.
    for (const s of [1, -1]) {
      o.beam([-back, s * w * 0.95, 1.24], [0.26 - back, s * 0.16, 1.46], 0.17, dark(l.top, 0.9));
      const at = 0.28 - back;
      o.box(
        [at - 0.08, at + 0.09],
        [s * 0.15 - 0.09, s * 0.15 + 0.09],
        [1.4, 1.6],
        l.skin as Colour,
      );
    }
  } else if (gun) gunner(o, l, gun, p.blow ?? null);
  else if (swings) batter(o, l, p.blow ?? null, swing);
  else if (p.blow || tool) {
    // Without a blow they hold up their fists.
    const blow = p.blow ?? { part: 1, side: 1 as const };
    // A knife is always in the same hand.
    boxer(o, l, tool === "knife" ? { ...blow, side: 1 } : blow, tool === "knife");
  } else if (
    p.state === "busy" ||
    p.state === "cross" ||
    p.state === "cuffs" ||
    p.state === "relief"
  ) {
    workingArms(o, l, p.state, p.clock);
  } else if (!p.plain) {
    const arm = p.state === "hands" ? null : swing * (run ? 0.3 : 0.17);
    for (const side of [1, -1]) {
      const [b0, b1] = side > 0 ? [w - 0.02, w + 0.13] : [-w - 0.13, -w + 0.02];
      if (p.state === "surrender" || panic) {
        // Wide, or from above you would only see two dots. Who runs waves them, each in its own time.
        const wave = panic ? Math.sin(p.clock * 11 + side * 1.4 + l.dice * 9) : 0;
        const high = 1.82 + (panic ? wave * 0.14 : Math.sin(p.clock * 9 + side) * 0.05);
        const [on, out] = [0.14 + wave * 0.2, side * (w + 0.34 - wave * 0.1)];
        o.beam([0.02, side * w, 1.3], [on, out, high], 0.15, top);
        const hand = [out - 0.09, out + 0.09] as [number, number];
        o.box([on - 0.08, on + 0.1], hand, [high, high + 0.16], l.skin as Colour);
        continue;
      }
      if (arm === null) {
        o.box([0.05, 0.22], [b0, b1], [1.3, 2], top);
        o.box([0.03, 0.24], [b0, b1], [2, 2.15], l.skin as Colour);
        continue;
      }
      const holds = (l.item === "phone" || p.state === "phone") && side > 0;
      const a = holds ? 0.24 : -arm * side;
      o.box([a - 0.13, a + 0.15], [b0, b1], [0.85, 1.36], dark(l.top, 0.9));
      o.box(
        [a + (holds ? 0.1 : -0.05), a + (holds ? 0.28 : 0.13)],
        [b0, b1],
        [holds ? 1.1 : 0.74, holds ? 1.25 : 0.88],
        l.skin as Colour,
      );
    }
  }
  head(o, l, 0.02 - back * 2, p);
  // Whoever fights drops what they carry, and so does who runs with both hands in the air.
  if (!p.plain && !tool && !(panic && DROPS.has(l.item))) item(o, l, p, swing);
}
/** What somebody lets go of when they run for their life. */
const DROPS: ReadonlySet<Item> = new Set([
  ...(["case", "phone", "bags", "cup", "foodbag", "map", "towel", "icecream", "camera"] as const),
]);
const WORN: ReadonlySet<Item> = new Set(["none", "backpack", "skates"]);
/** How somebody runs away: most of them wave their arms, but nobody does with a pram or a dog. */
export const fleeOf = ({ item: carries, dice }: Look): "panic" | "run" =>
  dice < 0.75 && (DROPS.has(carries) || WORN.has(carries)) ? "panic" : "run";

function head(o: Solids, l: Look, a: number, p: Pick<Pose, "plain">) {
  const [skin, hair] = [l.skin as Colour, l.hair as Colour];
  const r = 0.21;
  o.box([a - r, a + r], [-r + 0.02, r - 0.02], [1.42, 1.76], skin);
  if (p.plain) {
    o.box([a - r, a + r], [-r, r], [1.7, 1.86], l.head === "bald" ? skin : hair);
    return;
  }
  // The nose says which way somebody looks.
  o.box([a + r, a + r + 0.07], [-0.05, 0.05], [1.55, 1.63], skin);
  const cap = (c: Colour, peak: number, more = 0.02) => {
    o.box([a - r - more, a + r + more], [-r - more, r + more], [1.7, 1.86], c);
    if (peak > 0) o.box([a + r, a + r + peak], [-r + 0.03, r - 0.03], [1.71, 1.76], dark(c, 0.8));
  };
  const thing = l.thing as Colour;
  switch (l.head) {
    case "hair":
      o.box([a - r - 0.02, a + r - 0.06], [-r, r], [1.62, 1.84], hair);
      break;
    case "long":
      o.box([a - r - 0.08, a + r - 0.07], [-r - 0.03, r + 0.03], [1.45, 1.84], hair);
      break;
    case "bun":
      o.box([a - r - 0.02, a + r - 0.06], [-r, r], [1.62, 1.82], hair);
      o.box([a - r - 0.16, a - r + 0.04], [-0.1, 0.1], [1.66, 1.88], hair);
      break;
    case "bald":
      o.box([a - r - 0.02, a - 0.02], [-r - 0.02, r + 0.02], [1.56, 1.68], hair);
      break;
    case "cap":
      cap(thing, 0.17);
      break;
    case "beanie":
      cap(dark(l.thing, 0.8), 0);
      break;
    case "band":
      o.box([a - r - 0.02, a + r - 0.05], [-r, r], [1.66, 1.84], hair);
      o.box([a - r - 0.03, a + r + 0.03], [-r - 0.03, r + 0.03], [1.6, 1.68], thing);
      break;
    case "sunhat":
      o.round(a, 0, 0.42, [1.72, 1.78], [226, 196, 132]);
      o.round(a, 0, 0.21, [1.78, 1.92], [236, 210, 150]);
      o.round(a, 0, 0.23, [1.78, 1.82], thing);
      break;
    case "hardhat":
      o.round(a, 0, 0.29, [1.7, 1.76], [240, 190, 50]);
      o.round(a, 0, 0.23, [1.76, 1.92], [250, 206, 70]);
      o.box([a - 0.22, a + 0.22], [-0.04, 0.04], [1.92, 1.95], [220, 166, 40]);
      break;
    case "chef":
      o.round(a, 0, 0.22, [1.72, 1.95], WHITE as Colour);
      o.round(a, 0, 0.3, [1.95, 2.15], WHITE as Colour);
      break;
    case "helmet":
      o.round(a, 0, 0.27, [1.6, 1.9], thing);
      break;
    case "party":
      o.round(a, 0, 0.2, [1.76, 1.92], thing);
      o.round(a, 0, 0.11, [1.92, 2.1], WHITE as Colour);
      o.round(a, 0, 0.06, [2.1, 2.2], [255, 220, 90], PATTERN.light);
      break;
    case "drivercap":
      // A stiff cap with a shiny peak and a badge.
      o.round(a, 0, 0.28, [1.74, 1.88], [28, 44, 104]);
      o.box([a + r - 0.02, a + r + 0.16], [-r, r], [1.7, 1.75], BLACK);
      o.box([a + 0.16, a + 0.26], [-0.06, 0.06], [1.86, 1.92], [250, 206, 70]);
      break;
    case "firehelmet":
      // Red, with a wide brim that runs out over the neck, and a yellow ridge from front to back.
      o.round(a - 0.05, 0, 0.35, [1.7, 1.76], [176, 34, 30]);
      o.round(a, 0, 0.26, [1.76, 1.94], [214, 44, 38]);
      o.box([a - 0.24, a + 0.24], [-0.05, 0.05], [1.94, 1.99], [250, 206, 70]);
      o.box([a + 0.2, a + 0.29], [-0.09, 0.09], [1.78, 1.92], [250, 206, 70]);
      break;
    case "patrolcap":
      // White on top, so you see from far away who that is.
      o.round(a, 0, 0.29, [1.74, 1.8], [22, 26, 46]);
      o.round(a, 0, 0.27, [1.8, 1.89], [238, 240, 246]);
      o.box([a + r - 0.02, a + r + 0.17], [-r, r], [1.7, 1.75], BLACK);
      o.box([a + 0.16, a + 0.27], [-0.07, 0.07], [1.8, 1.92], [250, 206, 70]);
      break;
    case "fbicap":
      // Black with a yellow front: from above nobody takes them for the police.
      cap([20, 20, 25], 0.19, 0.03);
      o.box([a + 0.02, a + r + 0.02], [-r + 0.05, r - 0.05], [1.86, 1.89], FBI_YELLOW);
      break;
    case "armyhelmet":
    case "medichelmet":
      o.round(a, 0, 0.28, [1.66, 1.78], [70, 80, 48]);
      o.round(a, 0, 0.25, [1.78, 1.93], [88, 100, 58]);
      if (l.head === "medichelmet") {
        // A red cross on white: that one helps the others up.
        o.box([a - 0.17, a + 0.17], [-0.17, 0.17], [1.93, 1.95], [240, 240, 236]);
        o.box([a - 0.14, a + 0.14], [-0.05, 0.05], [1.95, 1.97], [206, 44, 48]);
        o.box([a - 0.05, a + 0.05], [-0.14, 0.14], [1.95, 1.97], [206, 44, 48]);
      } else {
        o.box([a - 0.12, a + 0.02], [-0.16, -0.02], [1.93, 1.94], [58, 66, 40]);
        o.box([a - 0.02, a + 0.14], [0.03, 0.16], [1.93, 1.94], [116, 120, 76]);
      }
      break;
    case "ghillie":
      // Leaves and rags all over it, wider than their head.
      o.round(a, 0, 0.36, [1.66, 1.76], [96, 104, 54]);
      o.round(a + 0.03, 0.05, 0.27, [1.76, 1.86], [126, 122, 70]);
      o.box([a - 0.36, a - 0.16], [-0.14, 0.02], [1.7, 1.82], [74, 82, 44]);
      o.box([a - 0.08, a + 0.1], [0.2, 0.38], [1.7, 1.82], [74, 82, 44]);
      break;
    case "hood":
      cap(dark(l.top, 0.9), 0, 0.04);
      break;
    case "bandage":
      // White all round, with a pin. The nose still looks out.
      o.box([a - r - 0.03, a + r + 0.03], [-r - 0.03, r + 0.03], [1.44, 1.88], [246, 246, 250]);
      for (const b of [-0.1, 0.06])
        o.box([a - r - 0.03, a + r + 0.03], [b, b + 0.03], [1.88, 1.89], [206, 212, 224]);
      o.box([a + r, a + r + 0.1], [-0.05, 0.05], [1.55, 1.63], skin);
      break;
    case "pan":
      // Down to the ears, with the handle to the back.
      o.round(a, 0, 0.3, [1.6, 1.92], [74, 78, 92]);
      o.round(a, 0, 0.24, [1.92, 1.95], [104, 110, 126]);
      o.box([a - 0.86, a - 0.28], [-0.05, 0.05], [1.78, 1.86], [40, 40, 50]);
      break;
    case "cone":
      // The square foot of it lies on their shoulders. It does not come off.
      o.box([a - 0.34, a + 0.34], [-0.34, 0.34], [1.5, 1.56], [226, 88, 26]);
      o.round(a, 0, 0.25, [1.56, 1.8], [250, 112, 36]);
      o.round(a, 0, 0.18, [1.8, 2], WHITE as Colour);
      o.round(a, 0, 0.1, [2, 2.2], [250, 112, 36]);
      break;
  }
}

function item(o: Solids, l: Look, p: Pick<Pose, "steps" | "clock">, swing: number) {
  const w = 0.5 * l.size;
  const c = l.thing as Colour;
  switch (l.item) {
    case "case":
      o.box(
        [-0.24 + swing * 0.15, 0.24 + swing * 0.15],
        [w + 0.1, w + 0.24],
        [0.3, 0.68],
        [92, 62, 46],
      );
      break;
    case "phone":
      o.box([0.36, 0.5], [w - 0.02, w + 0.1], [1.14, 1.3], [170, 214, 255], PATTERN.light);
      break;
    case "camera":
      o.box([0.18, 0.36], [-0.12, 0.12], [1.12, 1.28], BLACK as Colour);
      o.box([-0.38, -0.18], [-0.22, 0.22], [0.9, 1.36], c);
      break;
    case "backpack":
      o.box([-0.52, -0.18], [-0.3, 0.3], [0.85, 1.5], c);
      o.box([-0.5, -0.24], [-0.36, 0.36], [1.5, 1.68], dark(l.thing));
      break;
    case "bags":
      for (const side of [1, -1]) {
        const [b0, b1] = side > 0 ? [w + 0.08, w + 0.36] : [-w - 0.36, -w - 0.08];
        o.box([-0.2, 0.14], [b0, b1], [0.3, 0.76], side > 0 ? c : [240, 204, 96]);
      }
      break;
    case "stick":
      o.beam([0.3, w + 0.08, 0.95], [0.42 + swing * 0.1, w + 0.1, 0], 0.05, TAN as Colour);
      break;
    case "cane": {
      const side = Math.sin(p.clock * 4) * 0.5;
      o.beam([0.25, 0.2, 0.95], [1.35, side, 0.03], 0.05, WHITE as Colour);
      break;
    }
    case "wheelchair":
      for (const b of [-0.42, 0.42])
        o.box([-0.32, 0.32], [b - 0.05, b + 0.05], [0, 0.68], BLACK as Colour);
      o.box([-0.32, 0.3], [-0.34, 0.34], [0.4, 0.52], STEEL as Colour);
      o.box([-0.42, -0.3], [-0.34, 0.34], [0.5, 1.2], BLACK as Colour);
      break;
    case "board":
      o.box([-0.45, 0.5], [-0.14, 0.14], [0.08, 0.16], c);
      break;
    case "dog":
      dog(o, 0.95, 0.42, Math.floor(l.dice * 7), p.steps);
      o.beam([0.2, w, 0.95], [0.9, 0.42, 0.45], 0.03, BLACK as Colour);
      break;
    case "dogs":
      for (let k = 0; k < 5; k++) {
        const [a, b] = [1.2 + (k % 2) * 0.55 + Math.sin(p.clock * 2 + k * 2) * 0.12, (k - 2) * 0.5];
        dog(o, a, b, k, p.steps);
        o.beam([0.2, w * 0.6, 0.95], [a, b, 0.45], 0.03, c);
      }
      break;
    case "pram":
      o.box([0.4, 1.15], [-0.24, 0.24], [0.45, 0.85], c);
      o.box([0.4, 0.8], [-0.27, 0.27], [0.85, 1.12], dark(l.thing, 0.8));
      // Somebody small and furry looks out.
      o.box([0.85, 1.02], [-0.08, 0.08], [0.85, 0.98], TAN as Colour);
      for (const a of [0.5, 1.05])
        for (const b of [-0.27, 0.27])
          o.box([a - 0.12, a + 0.12], [b - 0.03, b + 0.03], [0, 0.24], BLACK as Colour);
      break;
    case "cup":
      o.box([0.26, 0.38], [-w - 0.06, -w + 0.06], [1.1, 1.3], WHITE as Colour);
      break;
    case "plank":
      o.box([-1.3, 1.5], [w - 0.02, w + 0.2], [1.42, 1.5], [196, 154, 96]);
      break;
    case "broom": {
      const push = Math.sin(p.clock * 3) * 0.2;
      o.beam([0.1, 0.15, 1.1], [1 + push, 0.15, 0.1], 0.05, TAN as Colour);
      o.box([0.95 + push, 1.12 + push], [-0.25, 0.55], [0, 0.16], [120, 84, 52]);
      break;
    }
    case "boxes":
      o.box([0.2, 0.72], [-0.32, 0.32], [0.9, 1.25], [186, 140, 92]);
      o.box([0.24, 0.66], [-0.26, 0.26], [1.25, 1.55], [172, 126, 82]);
      break;
    case "foodbag":
      o.box([-0.72, -0.18], [-0.32, 0.32], [0.85, 1.5], c);
      o.box([-0.6, -0.3], [-0.14, 0.14], [1.5, 1.52], WHITE as Colour);
      break;
    case "tray":
      o.round(0.45, w * 0.8, 0.26, [1.4, 1.44], STEEL as Colour);
      for (const [a, b] of [
        [0.38, 0.08],
        [0.55, -0.06],
      ] as const)
        o.box(
          [a - 0.05, a + 0.05],
          [w * 0.8 + b - 0.05, w * 0.8 + b + 0.05],
          [1.44, 1.62],
          [240, 190, 90],
        );
      break;
    case "rope":
      o.round(-0.05, w * 0.7, 0.24, [1.42, 1.52], [206, 178, 120]);
      break;
    case "towel":
      o.box([-0.22, 0.12], [-w - 0.05, -w + 0.2], [1.42, 1.5], c, PATTERN.stripes);
      break;
    case "surfboard":
      o.box([-1.05, 1.15], [w, w + 0.14], [0.75, 1.3], c);
      break;
    case "icecream":
      o.box([0.3, 0.42], [w - 0.06, w + 0.06], [1.1, 1.24], [208, 158, 92]);
      o.box([0.27, 0.45], [w - 0.09, w + 0.09], [1.24, 1.4], c);
      break;
    case "golfbag":
      o.beam([-0.3, -0.3, 0.6], [-0.3, 0.35, 1.55], 0.24, c);
      break;
    case "guitar":
      o.box([0.18, 0.32], [-0.35, 0.2], [0.85, 1.2], [176, 104, 54]);
      o.box([0.2, 0.28], [0.2, 0.9], [1.05, 1.13], TAN as Colour);
      o.box([1, 1.5], [-0.5, 0.5], [0, 0.12], BLACK as Colour);
      o.box([1.1, 1.4], [-0.36, 0.36], [0.12, 0.14], [230, 180, 70]);
      break;
    case "suitcase":
      o.box([-1.05, -0.7], [0.12, 0.56], [0.08, 0.7], c);
      o.beam([-0.1, w, 0.85], [-0.75, 0.34, 0.95], 0.04, STEEL as Colour);
      break;
    case "medkit":
      // A band that lights up over the shoulders, and a bag with a cross.
      o.box([-0.2, 0.2], [-w * 0.55, -w * 0.3], [1.42, 1.45], [236, 240, 190], PATTERN.light);
      o.box([-0.2, 0.2], [w * 0.3, w * 0.55], [1.42, 1.45], [236, 240, 190], PATTERN.light);
      o.box([-0.22, 0.22], [w + 0.1, w + 0.38], [0.4, 0.8], WHITE);
      o.box([-0.13, 0.13], [w + 0.2, w + 0.28], [0.8, 0.83], [214, 40, 44]);
      o.box([-0.04, 0.04], [w + 0.12, w + 0.36], [0.8, 0.83], [214, 40, 44]);
      break;
    case "airtank":
      // Bands that light up right across the shoulders, and a bottle of air on the back.
      for (const at of [-w * 0.72, w * 0.72]) {
        o.box([-0.2, 0.2], [at - 0.05, at + 0.05], [1.42, 1.45], [232, 255, 120], PATTERN.light);
      }
      o.round(-0.36, 0, 0.17, [0.72, 1.5], [250, 206, 70]);
      o.box([-0.44, -0.28], [-0.05, 0.05], [1.5, 1.6], STEEL as Colour);
      break;
    case "badge":
      // White bars on the shoulders, a badge on the chest, and a radio.
      for (const at of [-w * 0.74, w * 0.74]) {
        o.box([-0.17, 0.17], [at - 0.07, at + 0.07], [1.42, 1.45], [238, 240, 246]);
      }
      o.box([0.18, 0.22], [w * 0.2, w * 0.5], [1.18, 1.32], [250, 206, 70]);
      o.box([0.02, 0.16], [-w * 0.62, -w * 0.36], [1.42, 1.52], BLACK);
      break;
    case "fbi":
      // Three yellow letters on their back, as wide as they are. A vest over the jacket, and a radio.
      o.box([-0.17, 0.17], [-w * 0.72, w * 0.72], [1.42, 1.44], [44, 46, 56]);
      for (const at of [-w * 0.46, 0, w * 0.46]) {
        o.box([-0.24, -0.09], [at - w * 0.16, at + w * 0.16], [1.42, 1.46], FBI_YELLOW);
      }
      o.box([0.04, 0.16], [-w * 0.6, -w * 0.38], [1.44, 1.52], BLACK);
      break;
    case "webbing":
      // Straps, a pack on the back, and pouches in front.
      for (const at of [-w * 0.42, w * 0.42]) {
        o.box([-0.2, 0.2], [at - 0.06, at + 0.06], [1.42, 1.45], [56, 62, 38]);
      }
      o.box([-0.4, -0.18], [-w * 0.6, w * 0.6], [0.95, 1.42], [70, 76, 46]);
      break;
    case "redcross":
      o.box([-0.42, -0.18], [-w * 0.66, w * 0.66], [0.95, 1.44], [240, 240, 236]);
      o.box([-0.33, -0.27], [-0.17, 0.17], [1.44, 1.46], [206, 44, 48]);
      o.box([-0.39, -0.2], [-0.05, 0.05], [1.44, 1.46], [206, 44, 48]);
      break;
    case "umbrella":
      o.round(0.05, 0, 0.72, [2, 2.08], c);
      o.round(0.05, 0, 0.42, [2.08, 2.18], dark(l.thing, 0.86));
      o.round(0.05, 0, 0.1, [2.18, 2.3], BLACK as Colour);
      break;
    case "flag":
      o.beam([0.15, w, 1.2], [0.2, w, 2.5], 0.05, STEEL as Colour);
      o.box([-0.35, 0.2], [w - 0.03, w + 0.03], [2.1, 2.5], [240, 196, 60]);
      o.box([-0.35, 0.2], [w - 0.18, w + 0.18], [2.5, 2.53], [240, 196, 60]);
      break;
    case "drip":
      o.beam([0.36, w, 0.05], [0.36, w, 1.86], 0.05, STEEL as Colour);
      o.box([0.18, 0.54], [w - 0.18, w + 0.18], [0.02, 0.08], STEEL as Colour);
      o.box([0.28, 0.44], [w - 0.03, w + 0.2], [1.6, 1.9], [206, 236, 246]);
      o.beam([0.36, w + 0.1, 1.6], [0.1, w * 0.8, 1.1], 0.03, [236, 180, 180]);
      break;
    case "sickbed":
      pushed(o, "bed", l, p.clock);
      break;
    case "trolley":
      pushed(o, "empty", l, p.clock);
      break;
    case "cage":
      o.box([0.42, 1.22], [-0.36, 0.36], [0.12, 0.2], STEEL as Colour);
      o.box([0.48, 1.16], [-0.3, 0.3], [0.2, 1.1], [240, 242, 246]);
      o.box([0.56, 0.9], [-0.2, 0.16], [1.1, 1.3], [120, 170, 214]);
      for (const a of [0.44, 1.2])
        o.box([a - 0.03, a + 0.03], [-0.36, 0.36], [0.2, 1.5], STEEL as Colour);
      for (const b of [-0.35, 0.35])
        o.box([0.42, 1.22], [b - 0.02, b + 0.02], [1.42, 1.5], STEEL as Colour);
      break;
    case "flowers":
      o.box([0.26, 0.38], [w - 0.12, w + 0.02], [0.96, 1.26], [86, 150, 84]);
      for (const [a, b, c] of FLOWERS) o.round(0.32 + a, w - 0.05 + b, 0.08, [1.26, 1.38], c);
      break;
    case "balloons":
      // They pull at their strings, each a bit differently.
      for (const [k, [a, b, c]] of FLOWERS.entries()) {
        const [sa, sb] = [Math.sin(p.clock * 1.3 + k * 2) * 0.06, Math.cos(p.clock + k) * 0.06];
        const [x, y] = [0.3 + a * 3 + sa, w + 0.25 + b * 3 + sb];
        o.beam([0.3, w, 1.1], [x, y, 2.2], 0.02, WHITE as Colour);
        o.round(x, y, 0.2, [2.2 + k * 0.05, 2.5 + k * 0.05], c);
        o.round(x + 0.06, y + 0.06, 0.05, [2.5 + k * 0.05, 2.52 + k * 0.05], WHITE as Colour);
      }
      break;
    default:
      break;
  }
}
const FLOWERS: [number, number, Colour][] = [
  [0.08, 0.06, [240, 96, 130]],
  [-0.07, 0.05, [250, 210, 80]],
  [0.02, -0.08, [246, 246, 250]],
  [-0.06, -0.07, [186, 110, 230]],
];
/** What a porter pushes before them: a bed with somebody in it, or a trolley. */
function pushed(o: Solids, what: "bed" | "empty", l: Look, clock: number) {
  const [from, to] = [0.42, 2.5];
  const w = what === "bed" ? 0.48 : 0.38;
  for (const a of [from + 0.14, to - 0.14])
    for (const b of [-w + 0.08, w - 0.08])
      o.box([a - 0.07, a + 0.07], [b - 0.04, b + 0.04], [0, 0.16], BLACK as Colour);
  o.box([from, to], [-w, w], [0.44, 0.52], STEEL as Colour);
  o.box([from + 0.05, to - 0.05], [-w + 0.05, w - 0.05], [0.52, 0.66], WHITE as Colour);
  if (what === "empty") {
    for (const a of [1, 1.7]) o.box([a, a + 0.07], [-w, w], [0.66, 0.68], [240, 130, 40]);
    o.box([from + 0.1, from + 0.44], [-0.26, 0.26], [0.66, 0.76], [246, 248, 252]);
    return;
  }
  // The head is at the side of who pushes: that is who they look up at.
  const breath = Math.sin(clock * 1.3 + l.dice * 9) * 0.02;
  o.box([from + 0.06, from + 0.48], [-0.3, 0.3], [0.66, 0.76], [246, 248, 252]);
  o.box([from + 0.12, from + 0.44], [-0.17, 0.17], [0.74, 1.02], [214, 166, 128]);
  o.box([from + 0.1, from + 0.28], [-0.19, 0.19], [0.74, 1.05], [84, 62, 50]);
  o.box([from + 0.56, to - 0.08], [-w + 0.06, w - 0.06], [0.66, 0.94 + breath], WARD);
  o.box([from + 0.52, from + 0.66], [-w + 0.05, w - 0.05], [0.66, 0.96 + breath], [240, 244, 248]);
}

/** Head first through the air: the arms go round like windmills, and the legs kick. */
function flail(o: Solids, l: Look, clock: number) {
  const [top, legs, skin] = [l.top as Colour, l.legs as Colour, l.skin as Colour];
  o.box([-0.35, 0.35], [-0.27, 0.27], [0.1, 0.38], top);
  o.box([0.35, 0.74], [-0.19, 0.19], [0.12, 0.48], skin);
  o.box([0.44, 0.78], [-0.21, 0.21], [0.2, 0.5], l.head === "bald" ? skin : (l.hair as Colour));
  for (const side of [1, -1]) {
    // Not the same at both sides, or it looks like swimming.
    const turn = clock * 15 + (side > 0 ? 0 : 2.2);
    const [on, out, up] = [Math.cos(turn), 0.62 + 0.16 * Math.sin(turn), Math.sin(turn)];
    const hand: [number, number, number] = [0.2 + on * 0.55, side * out, 0.3 + up * 0.28];
    o.beam([0.2, side * 0.24, 0.24], hand, 0.15, top);
    const [a, b, z] = hand;
    o.box([a - 0.09, a + 0.09], [b - 0.09, b + 0.09], [z, z + 0.14], skin);
    const kick = Math.sin(clock * 13 + (side > 0 ? 0 : Math.PI));
    o.beam(
      [-0.3, side * 0.13, 0.24],
      [-0.98 + Math.abs(kick) * 0.14, side * (0.26 + kick * 0.16), 0.22 + kick * 0.2],
      0.19,
      legs,
    );
  }
}

/** Turning over through the air, or flat on the ground with stars round the head. */
function tumble(s: Solids, l: Look, p: Pose) {
  const flat = p.state === "lie";
  const turn = flat ? 0 : p.clock * 9 + l.dice * 6;
  const [c, d] = [Math.cos(turn), Math.sin(turn)];
  const o = s.at(p.x, p.y, p.dx * c - p.dy * d, p.dy * c + p.dx * d, p.z);
  const [top, legs, skin] = [l.top as Colour, l.legs as Colour, l.skin as Colour];
  o.box([-0.35, 0.35], [-0.27, 0.27], [0.06, 0.34], top);
  o.box([0.35, 0.74], [-0.19, 0.19], [0.06, 0.42], skin);
  o.box([0.5, 0.78], [-0.21, 0.21], [0.1, 0.44], l.head === "bald" ? skin : (l.hair as Colour));
  for (const side of [1, -1]) {
    o.beam([0.25, side * 0.2, 0.18], [0.55, side * 0.75, 0.14], 0.15, top);
    o.beam([-0.3, side * 0.12, 0.18], [-1.05, side * 0.42, 0.14], 0.19, legs);
  }
  // No stars for who does not get up again by themselves.
  if (!flat || p.plain || p.out) return;
  for (let k = 0; k < 4; k++) {
    const angle = p.clock * 3 + (k * Math.PI) / 2;
    const [a, b] = [0.6 + Math.cos(angle) * 0.55, Math.sin(angle) * 0.55];
    o.box([a - 0.08, a + 0.08], [b - 0.08, b + 0.08], [1, 1.12], [255, 224, 90], PATTERN.light);
  }
}
