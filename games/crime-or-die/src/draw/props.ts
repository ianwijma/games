/**
 * What every small thing on the map is made of: flat pictures, solid boxes, or both, and the light it
 * gives. A solid is described from its own place, looking along its own direction.
 */
import { THINGS, type ThingKind, ZONES } from "../map/index";
import { type Colour, PATTERN, type Solids } from "./solids";
import { cellOf, type Picture } from "./sprites";

/** Which picture, its size in metres and how high it hangs above the ground. */
export interface SpriteLook {
  cell: number;
  width: number;
  depth: number;
  height: number;
  /** Sizes differ by this part, up and down. */
  vary: number;
  shadow: boolean;
  colours: Colour[];
}

export interface Prop {
  sprites?: SpriteLook[];
  /** `dice` is 0 to 1: the same thing always throws the same. */
  solids?: (s: Solids, dice: number) => void;
  /** Light on the ground: red, green, blue, strength, metres across, metres in front of it. */
  glow?: [number, number, number, number, number, number];
  /** So big that you see it from far away, like a crane. */
  big?: boolean;
}

const WHITE: Colour[] = [[255, 255, 255]];
const LEAVES: Colour[] = [
  [255, 255, 255],
  [225, 245, 215],
  [255, 235, 200],
];
const CARS: Colour[] = [
  [176, 52, 58],
  [206, 160, 74],
  [62, 92, 140],
  [150, 152, 164],
  [66, 116, 92],
  [96, 62, 118],
  [210, 204, 190],
];
const VANS: Colour[] = [
  [214, 210, 204],
  [214, 210, 204],
  [84, 110, 150],
  [168, 84, 62],
  [188, 156, 84],
];
const COATS: Colour[] = [
  [214, 116, 60],
  [74, 100, 172],
  [156, 62, 80],
  [82, 138, 112],
  [200, 176, 110],
];
const CLOTH: Colour[] = [
  [226, 84, 86],
  [66, 148, 196],
  [238, 176, 72],
  [94, 176, 134],
  [206, 104, 170],
  [240, 236, 226],
];
const DRUMS: Colour[] = [
  [66, 104, 150],
  [156, 74, 46],
  [96, 104, 88],
  [186, 146, 60],
];
const BOXES: Colour[] = [
  [172, 70, 52],
  [54, 100, 148],
  [72, 122, 92],
  [196, 142, 58],
  [128, 124, 136],
  [122, 66, 104],
];
const STEEL: Colour = [96, 92, 108];
const DARK: Colour = [38, 34, 46];
const GLASS: Colour = [54, 72, 96];
const CONCRETE: Colour = [136, 128, 142];
const YELLOW: Colour = [226, 168, 54];
const PAPER: Colour = [222, 214, 204];
const WOOD: Colour = [142, 104, 70];
const RED: Colour = [196, 62, 54];
const BEACON: Colour = [255, 70, 60];

/** One of a list, by dice. `k` gives another throw. */
const one = <T>(list: readonly T[], dice: number, k = 1): T =>
  list[Math.floor(((dice * 997 * k) % 1) * list.length)] as T;

const flat = (
  picture: Picture,
  width: number,
  depth: number,
  more: Partial<SpriteLook> = {},
): SpriteLook => ({
  cell: cellOf(picture),
  width,
  depth,
  height: 0.5,
  vary: 0,
  shadow: false,
  colours: WHITE,
  ...more,
});

const tree = (size: number, height: number, vary: number) =>
  flat("tree", size, size, { height, vary, shadow: true, colours: LEAVES });
const TREE: Prop = { sprites: [tree(7, 5, 0.3)] };
const STREET_TREE: Prop = { sprites: [tree(5, 4.5, 0.15)] };
const PARK_TREE: Prop = { sprites: [tree(8.5, 6, 0.3)] };
const PALM: Prop = {
  sprites: [flat("palm", 6.4, 6.4, { height: 7, vary: 0.2, shadow: true, colours: LEAVES })],
  solids: (s) => s.beam([0.7, 0.2, 0], [0, 0, 6.8], 0.4, [112, 80, 54], PATTERN.plain, 0.6),
};
const BUSH: Prop = {
  sprites: [flat("bush", 2.4, 2.4, { height: 0.7, vary: 0.3, colours: LEAVES })],
};
const LAMP: Prop = {
  sprites: [flat("lamp", 1.6, 1.6, { height: 6 })],
  glow: [255, 176, 84, 120, 17, 1.5],
};
const BENCH: Prop = { sprites: [flat("bench", 2, 2, { height: 0.3 })] };
const CAR: Prop = { sprites: [flat("car", 4.5, 4.5, { height: 0.7, vary: 0.05, colours: CARS })] };
const VAN: Prop = { sprites: [flat("van", 5.6, 3.6, { height: 1.4, colours: VANS })] };
const PICKUP: Prop = { sprites: [flat("pickup", 5.2, 4, { height: 0.9, colours: CARS })] };
const TAXI: Prop = { sprites: [flat("taxi", 4.5, 4.5, { height: 0.7 })] };
/** Bigger than life, like in the mockups, or you would not see them. */
const PERSON: Prop = {
  sprites: [flat("person", 1.9, 1.9, { height: 1, vary: 0.1, colours: COATS })],
};
const TRASH: Prop = { sprites: [flat("trash", 1.9, 1.9, { height: 0.5, vary: 0.2 })] };
const PLANTER: Prop = {
  sprites: [flat("planter", 1.8, 1.8, { height: 0.7, colours: CLOTH })],
};

/** Which car stands in a zone: a taxi in town, a van in industry, a pick-up on the land. */
function carIn(zone: number, dice: number): Prop {
  const roll = (dice * 613) % 1;
  switch (ZONES[zone]) {
    case "downtown":
      return roll < 0.16 ? TAXI : roll < 0.28 ? VAN : CAR;
    case "industry":
      return roll < 0.45 ? VAN : roll < 0.7 ? PICKUP : CAR;
    case "countryside":
      return roll < 0.55 ? PICKUP : roll < 0.7 ? VAN : CAR;
    default:
      return roll < 0.12 ? VAN : roll < 0.24 ? PICKUP : roll < 0.28 ? TAXI : CAR;
  }
}
const LEISURE = ZONES.indexOf("leisure-coast");

/** Glass at the back and on one side, a lit poster on the other. */
const BUS_STOP: Prop = {
  solids: (s) => {
    s.box([-2, 2], [0.62, 0.74], [0, 2.4], GLASS);
    s.box([-1.4, 1], [0.1, 0.5], [0.4, 0.55], WOOD);
    s.box([1.9, 2.05], [-0.6, 0.7], [0.2, 2.3], [214, 232, 255], PATTERN.light);
    s.box([-2.2, 2.2], [-0.7, 0.85], [2.4, 2.6], [84, 92, 122]);
    s.box([-2.05, 2.05], [-0.55, 0.7], [2.6, 2.66], [116, 134, 168]);
  },
  glow: [190, 214, 255, 80, 9, 0],
};
const PHONE: Prop = {
  solids: (s, dice) => {
    const c = one([RED, [58, 92, 156], [70, 116, 96]] as Colour[], dice);
    s.box([-0.55, 0.55], [-0.55, 0.55], [0, 2.3], c);
    s.box([-0.45, 0.45], [-0.45, 0.45], [2.3, 2.55], [255, 236, 190], PATTERN.light);
  },
  glow: [255, 226, 170, 60, 6, 0],
};

const STREET: Record<string, Prop> = {
  "park-trees": PARK_TREE,
  "garden-trees": TREE,
  "street-trees": STREET_TREE,
  "park-bushes": BUSH,
  "garden-bushes": BUSH,
  "bus-stops": BUS_STOP,
  planters: PLANTER,
  "street-lamps": LAMP,
  benches: BENCH,
  "trash-bags": TRASH,
  "phone-booths": PHONE,
  manholes: { sprites: [flat("manhole", 1.1, 1.1, { height: 0.04 })] },
  bins: { sprites: [flat("bin", 0.9, 0.9, { height: 0.8 })] },
  mailboxes: {
    sprites: [flat("mailbox", 0.9, 0.9, { height: 1, colours: [DRUMS[0] as Colour, RED, PAPER] })],
  },
  "fire-hydrants": { sprites: [flat("hydrant", 0.9, 0.9, { height: 0.6 })] },
  people: PERSON,
};

/** What a street thing looks like, in the order of `THINGS`. */
export function thingProp(kind: number, zone: number, dice: number): Prop {
  const { setting } = THINGS[kind] as ThingKind;
  if (setting === "parked-cars") return carIn(zone, dice);
  if (setting === "street-trees" && zone === LEISURE && dice < 0.8) return PALM;
  return STREET[setting] as Prop;
}

const legs = (s: Solids, r: number, top: number, thick: number, c: Colour) => {
  for (const a of [-r, r]) {
    for (const b of [-r, r]) {
      s.box([a - thick / 2, a + thick / 2], [b - thick / 2, b + thick / 2], [0, top], c);
    }
  }
};

/** What a thing with its own place looks like, by its name in `SPOT`. */
export const SPOT_PROPS: Record<string, Prop> = {
  lamp: LAMP,
  bench: BENCH,
  tree: STREET_TREE,
  bush: BUSH,
  person: PERSON,
  tent: {
    sprites: [
      flat("tent", 4, 4, {
        height: 1.4,
        vary: 0.1,
        colours: [
          [86, 116, 160],
          [176, 96, 64],
          [104, 130, 84],
          [150, 140, 150],
        ],
      }),
    ],
  },
  fire: { sprites: [flat("fire", 1.5, 1.5, { height: 0.8 })], glow: [255, 130, 48, 190, 14, 0] },
  crate: { sprites: [flat("crate", 1.7, 1.7, { height: 0.8 })] },
  hatch: { sprites: [flat("hatch", 2.6, 2.6, { height: 0.1 })], glow: [96, 230, 160, 90, 8, 0] },
  fountain: {
    sprites: [flat("fountain", 10, 10, { height: 0.6 })],
    glow: [130, 180, 255, 70, 17, 0],
  },

  dumpster: {
    solids: (s, dice) => {
      const c = one(
        [
          [58, 104, 78],
          [54, 78, 118],
          [128, 76, 48],
        ] as Colour[],
        dice,
      );
      s.box([-1.1, 1.1], [-0.7, 0.7], [0, 1.25], c, PATTERN.ribs);
      s.box([-1, 1], [-0.6, 0.6], [1.25, 1.27], DARK);
      s.box([-1.12, 1.12], [-0.1, 0.72], [1.27, 1.4], DARK);
    },
  },
  trash: TRASH,
  barrel: { sprites: [flat("barrel", 1, 1, { height: 1, colours: DRUMS })] },
  pallet: { sprites: [flat("pallet", 1.6, 1.6, { height: 0.5 })] },
  container: {
    solids: (s, dice) => {
      const levels = dice < 0.5 ? 1 : dice < 0.86 ? 2 : 3;
      for (let k = 0; k < levels; k++) {
        const shift = ((dice * 31 * (k + 1)) % 1) * 0.5;
        const c = one(BOXES, dice, k + 1);
        s.box(
          [-6.1 + shift, 5.9 + shift],
          [-1.22, 1.22],
          [k * 2.6, k * 2.6 + 2.55],
          c,
          PATTERN.ribs,
        );
      }
    },
  },
  truck: {
    solids: (s, dice) => {
      s.box([-6, 5], [-1.05, 1.05], [0.4, 1], DARK);
      s.box([-6.2, 2.2], [-1.25, 1.25], [1, 3.9], one([PAPER, ...BOXES], dice), PATTERN.ribs);
      s.box([2.7, 5.2], [-1.2, 1.2], [0.5, 2.9], one(CARS, dice, 3));
      s.box([4.5, 5.25], [-1.05, 1.05], [1.8, 2.75], GLASS);
      s.box([5.2, 5.3], [-1, -0.6], [0.7, 1], [255, 240, 200], PATTERN.light);
      s.box([5.2, 5.3], [0.6, 1], [0.7, 1], [255, 240, 200], PATTERN.light);
    },
  },
  car: CAR,
  wreck: { sprites: [flat("wreck", 4.4, 4.4, { height: 0.6, vary: 0.1 })] },
  tyres: { sprites: [flat("tyres", 2.2, 2.2, { height: 0.7, vary: 0.2 })] },
  spool: { sprites: [flat("spool", 2.4, 2.4, { height: 1.2, vary: 0.15 })] },
  tank: {
    big: true,
    solids: (s, dice) => {
      const c = one([PAPER, CONCRETE, [150, 122, 104]] as Colour[], dice);
      s.round(0, 0, 6, [0, 9], c, PATTERN.planks);
      s.round(0, 0, 5.4, [9, 9.4], [184, 178, 180]);
      s.beam([6.2, -3, 0], [6.2, 3, 9], 0.8, DARK, PATTERN.plain, 0.3);
      s.box([-0.4, 0.4], [-0.4, 0.4], [9.4, 10], DARK);
    },
  },
  silo: {
    big: true,
    solids: (s) => {
      s.round(0, 0, 2.5, [0, 13], [168, 164, 172], PATTERN.ribs);
      s.round(0, 0, 1.7, [13, 14], [196, 190, 194]);
      s.box([-0.3, 0.3], [-0.3, 0.3], [14, 15], DARK);
    },
  },
  /** A tower crane that points somewhere else on every building site. */
  crane: {
    big: true,
    solids: (s, dice) => {
      s.box([-2.6, 2.6], [-2.6, 2.6], [0, 1], CONCRETE);
      s.box([-0.9, 0.9], [-0.9, 0.9], [1, 47], YELLOW, PATTERN.lattice);
      const angle = dice * Math.PI * 2;
      const [c, n] = [Math.cos(angle), Math.sin(angle)];
      const arm = (d: number, b: number, z: number) => [d * c - b * n, d * n + b * c, z] as const;
      s.beam(arm(0, 0, 48), arm(40, 0, 48), 1.6, YELLOW, PATTERN.lattice, 1.8);
      s.beam(arm(-13, 0, 47.6), arm(0, 0, 47.6), 1.8, YELLOW, PATTERN.lattice, 1);
      s.beam(arm(-13, 0, 46), arm(-9.5, 0, 46), 2.4, CONCRETE, PATTERN.plain, 3.4);
      s.box([-0.6, 0.6], [-0.6, 0.6], [48, 54], YELLOW, PATTERN.lattice);
      s.beam(arm(0, 0, 54), arm(27, 0, 49), 0.25, DARK);
      s.beam(arm(-11, 0, 48), arm(0, 0, 54), 0.25, DARK);
      s.beam(arm(1, 1.7, 45.6), arm(3, 1.7, 45.6), 1.6, GLASS, PATTERN.plain, 2.2);
      const hook = arm(18 + dice * 14, 0, 0);
      s.beam([hook[0], hook[1], 14], [hook[0], hook[1], 47], 0.2, DARK);
      s.box([hook[0] - 1.5, hook[0] + 1.5], [hook[1] - 1, hook[1] + 1], [12.5, 14], WOOD);
      s.box([-0.35, 0.35], [-0.35, 0.35], [54, 54.7], BEACON, PATTERN.light);
    },
  },
  digger: {
    solids: (s) => {
      for (const b of [-1.2, 1.2])
        s.box([-2, 1.9], [b - 0.35, b + 0.35], [0, 0.9], DARK, PATTERN.ribs);
      s.box([-2.1, 1.4], [-1.3, 1.3], [0.9, 2.2], YELLOW);
      s.box([-0.2, 1.3], [0.1, 1.25], [2.2, 3.1], GLASS);
      s.beam([1.2, -0.5, 2], [3.4, -0.5, 4], 0.5, YELLOW);
      s.beam([3.3, -0.5, 4], [4.8, -0.5, 1.2], 0.4, YELLOW);
      s.box([4.2, 5.1], [-1.1, 0.1], [0.1, 1], STEEL);
    },
  },
  pipes: { sprites: [flat("pipes", 6, 2.6, { height: 0.9 })] },
  cone: { sprites: [flat("cone", 0.9, 0.9, { height: 0.7 })] },
  vent: { sprites: [flat("vent", 2, 1.2, { height: 0.05 })], glow: [200, 200, 230, 50, 5, 0] },

  /** A harbour crane. It faces the sea, with its arm out over the ship. */
  gantry: {
    big: true,
    solids: (s, dice) => {
      const c = one([[62, 118, 170], RED, YELLOW, [86, 142, 122]] as Colour[], dice);
      legs(s, 8, 24, 1.5, c);
      for (const b of [-8, 8]) s.beam([-8, b, 12], [8, b, 12], 1, c);
      for (const a of [-8, 8]) {
        s.beam([a, -8, 23], [a, 8, 23], 1.4, c, PATTERN.plain, 2);
        s.beam([a, -8, 2], [a, 8, 2], 1, DARK);
      }
      s.beam([-15, 0, 26.5], [36, 0, 26.5], 3, c, PATTERN.lattice, 2.6);
      s.beam([2, 0, 26], [4, 0, 39], 1, c);
      s.beam([4, 0, 39], [33, 0, 27.6], 0.35, DARK);
      s.beam([-14, 0, 27.6], [4, 0, 39], 0.35, DARK);
      s.box([-14, -6], [-2.6, 2.6], [27.8, 31], PAPER, PATTERN.ribs);
      const load = 14 + dice * 14;
      s.box([load - 2, load + 2], [-1.6, 1.6], [24, 25.2], DARK);
      s.box([load - 1.2, load + 1.2], [-6, 6], [13, 15.6], one(BOXES, dice, 3), PATTERN.ribs);
      for (const b of [-4, 4]) s.beam([load, b, 15.6], [load, b, 24], 0.2, DARK);
      s.box([3.6, 4.4], [-0.4, 0.4], [39, 39.8], BEACON, PATTERN.light);
    },
    glow: [255, 214, 150, 110, 34, 0],
  },
  /** At a quay, with the bow in its own direction. Two kinds: full of containers, or with cranes. */
  ship: {
    big: true,
    solids: (s, dice) => {
      const hull = one(
        [
          [126, 48, 46],
          [40, 58, 92],
          [44, 44, 54],
          [54, 92, 84],
        ] as Colour[],
        dice,
      );
      const long = dice < 0.62 ? 38 : 22;
      s.box([-50, long], [-9, 9], [0, 6], hull);
      s.box([long, long + 7], [-6.8, 6.8], [0, 6.4], hull);
      s.box([long + 7, long + 13], [-3.6, 3.6], [0, 6.8], hull);
      s.box([-49, long - 0.5], [-8.3, 8.3], [6, 6.3], [112, 78, 66], PATTERN.planks);
      s.box([-47, -38], [-7.4, 7.4], [6, 17], PAPER, PATTERN.windows);
      s.box([-45, -40], [-9.6, 9.6], [17, 20], PAPER, PATTERN.windows);
      s.box([-49.4, -47.4], [-2, 2], [6, 19], hull);
      s.box([-42.8, -42.2], [-0.3, 0.3], [20, 25], STEEL);
      if (long > 30) {
        for (let row = 0; row < 5; row++) {
          for (let k = 0; k < 6; k++) {
            const roll = (dice * 53 + row * 0.37 + k * 0.61) % 1;
            const high = 6.3 + Math.floor(roll * 4.2) * 2.6;
            if (high < 7) continue;
            const a = -35 + row * 14;
            const c = one(BOXES, roll, 1);
            s.box([a, a + 12.2], [-8 + k * 2.7, -5.5 + k * 2.7], [6.3, high], c, PATTERN.ribs);
          }
        }
      } else {
        for (const a of [-32, -16, 0]) {
          s.box([a, a + 11], [-5, 5], [6.3, 7.6], STEEL, PATTERN.ribs);
          s.box([a + 12.4, a + 13.6], [-0.6, 0.6], [6.3, 19], YELLOW);
          s.beam([a + 13, 0, 18], [a + 3, 6, 14], 0.7, YELLOW);
        }
      }
    },
  },
  boat: { sprites: [flat("boat", 7.6, 2.9, { height: 0.6, vary: 0.2, colours: CLOTH })] },
  bollard: { sprites: [flat("bollard", 0.9, 0.9, { height: 0.6 })] },
  towel: { sprites: [flat("towel", 2.5, 1.3, { height: 0.05, vary: 0.08, colours: CLOTH })] },
  parasol: {
    sprites: [flat("parasol", 3.1, 3.1, { height: 2.2, vary: 0.12, shadow: true, colours: CLOTH })],
  },
  lifeguard: {
    solids: (s) => {
      legs(s, 1, 2, 0.25, WOOD);
      s.box([-1.6, 1.6], [-1.6, 1.6], [2, 2.25], WOOD, PATTERN.planks);
      s.box([-1.1, 1.1], [-1.1, 1.1], [2.25, 4.2], RED, PATTERN.stripes);
      s.box([-1.6, 1.8], [-1.5, 1.5], [4.2, 4.5], PAPER);
      s.beam([-1.4, 0, 2.1], [-4.2, 0, 0.1], 1, WOOD, PATTERN.planks, 0.2);
    },
  },
  kiosk: {
    solids: (s, dice) => {
      const c = one(CLOTH, dice);
      s.box([-2.4, 2.4], [-1.6, 1.6], [0, 2.8], PAPER, PATTERN.planks);
      s.box([-2, 2], [1.6, 1.68], [1, 2.2], [255, 206, 130], PATTERN.light);
      s.box([-2.8, 2.8], [-2, 2.6], [2.8, 3.1], c, PATTERN.stripes);
    },
    glow: [255, 200, 120, 120, 13, 0],
  },
  palm: PALM,
  rock: { sprites: [flat("rock", 2.6, 2.6, { height: 0.5, vary: 0.45, colours: LEAVES })] },
  /** A big wheel, standing in its own direction. */
  wheel: {
    big: true,
    solids: (s) => {
      const [r, hub, parts] = [17, 20, 16];
      const at = (k: number, b: number, d = r) => {
        const angle = (k / parts) * Math.PI * 2;
        return [Math.cos(angle) * d, b, hub + Math.sin(angle) * d] as const;
      };
      for (const b of [-3.4, 3.4]) {
        for (const a of [-9, 9]) s.beam([a, b, 0], [0, b * 0.6, hub], 0.7, PAPER);
      }
      s.box([-0.8, 0.8], [-2.4, 2.4], [hub - 0.8, hub + 0.8], RED);
      for (let k = 0; k < parts; k++) {
        const neon: Colour = k % 2 ? [255, 96, 180] : [120, 210, 255];
        for (const b of [-1.7, 1.7]) {
          s.beam(at(k, b), at(k + 1, b), 0.45, neon, PATTERN.light);
          s.beam([0, b, hub], at(k, b), 0.2, PAPER);
        }
        const [a, , z] = at(k, 0);
        s.box([a - 1, a + 1], [-1.1, 1.1], [z - 2.4, z - 0.4], one(CLOTH, k / parts + 0.01, 7));
      }
    },
    glow: [255, 130, 210, 170, 60, 0],
  },
  lighthouse: {
    big: true,
    solids: (s) => {
      for (let k = 0; k < 5; k++) {
        s.round(0, 0, 4.4 - k * 0.4, [k * 5, k * 5 + 5], k % 2 ? RED : PAPER);
      }
      s.round(0, 0, 3.7, [25, 25.6], DARK);
      s.round(0, 0, 1.9, [25.6, 28.4], [255, 240, 190], PATTERN.light);
      s.round(0, 0, 2.3, [28.4, 29.4], RED);
      s.box([-11, -4], [-3, 3], [0, 3.4], PAPER, PATTERN.planks);
      s.box([-11.4, -3.6], [-3.4, 3.4], [3.4, 3.8], [150, 70, 54]);
    },
    glow: [255, 236, 170, 200, 90, 0],
  },
  lounger: { sprites: [flat("lounger", 2.2, 1, { height: 0.4, colours: CLOTH })] },

  stall: {
    sprites: [flat("stall", 3.6, 2.6, { height: 2.4, colours: CLOTH })],
    glow: [255, 200, 120, 70, 7, 0],
  },
  planter: PLANTER,
  statue: {
    solids: (s) => {
      s.box([-1.6, 1.6], [-1.6, 1.6], [0, 0.5], CONCRETE);
      s.box([-0.9, 0.9], [-0.9, 0.9], [0.5, 2.6], [158, 150, 162]);
      s.box([-0.35, 0.35], [-0.5, 0.5], [2.6, 4.6], [92, 132, 118]);
      s.box([-0.25, 0.25], [-0.25, 0.25], [4.6, 5.1], [92, 132, 118]);
      s.beam([0, 0.4, 4.3], [1.3, 0.7, 5.2], 0.25, [92, 132, 118]);
    },
  },
  table: { sprites: [flat("table", 2.1, 2, { height: 0.8 })] },
  trampoline: { sprites: [flat("trampoline", 3.4, 3.4, { height: 0.8, shadow: true })] },
  shed: {
    solids: (s, dice) => {
      const c = one([WOOD, [104, 84, 72], [98, 116, 104]] as Colour[], dice);
      s.box([-1.5, 1.5], [-1.1, 1.1], [0, 1.9], c, PATTERN.planks, 2.3);
      s.beam([-1.7, 0, 2], [1.7, 0, 2.42], 2.5, [84, 72, 78], PATTERN.ribs, 0.12);
    },
  },
  /** Swings, a little tower and a slide. */
  playset: {
    solids: (s, dice) => {
      const c = one(CLOTH, dice);
      for (const b of [-0.9, 0.9]) s.beam([-2.6, b, 0], [-2.6, 0, 2.4], 0.2, RED);
      s.beam([-2.6, 0, 2.4], [0.6, 0, 2.4], 0.22, RED);
      for (const a of [-1.8, -0.7]) s.box([a - 0.3, a + 0.3], [-0.2, 0.2], [0.5, 0.6], DARK);
      s.box([0.6, 1.9], [-0.7, 0.7], [0, 1.5], WOOD, PATTERN.planks);
      s.box([0.5, 2], [-0.85, 0.85], [2.7, 2.9], c, PATTERN.stripes);
      for (const b of [-0.6, 0.6]) s.box([0.65, 0.8], [b - 0.08, b + 0.08], [1.5, 2.7], WOOD);
      s.beam([1.9, 0, 1.5], [3.9, 0, 0.1], 0.8, YELLOW, PATTERN.plain, 0.15);
    },
  },
  clothesline: { sprites: [flat("clothesline", 3.6, 3, { height: 1.7 })] },
  wheelie: {
    sprites: [
      flat("wheelie", 0.9, 0.8, {
        height: 1,
        colours: [
          [62, 108, 82],
          [92, 92, 102],
          [66, 88, 132],
        ],
      }),
    ],
  },
  hoop: { sprites: [flat("hoop", 1.8, 1.8, { height: 3 })] },
  pump: {
    solids: (s) => {
      s.box([-0.4, 0.4], [-0.35, 0.35], [0, 1.5], RED);
      s.box([-0.35, 0.35], [-0.3, 0.3], [1.5, 1.8], [255, 246, 220], PATTERN.light);
    },
  },
  canopy: {
    big: true,
    solids: (s, dice) => {
      const c = one([RED, [52, 116, 168], [70, 138, 96]] as Colour[], dice);
      for (const a of [-3.4, 3.4]) s.box([a - 0.3, a + 0.3], [-0.3, 0.3], [0, 4.6], PAPER);
      s.box([-8, 8], [-4.6, 4.6], [4.6, 5.4], c);
      s.box([-8.1, 8.1], [-4.7, 4.7], [4.75, 5], [255, 244, 214], PATTERN.light);
      s.box([-7.5, 7.5], [-4.1, 4.1], [5.4, 5.5], PAPER, PATTERN.planks);
    },
    glow: [255, 240, 206, 190, 34, 0],
  },
  bales: { sprites: [flat("bales", 1.8, 1.5, { height: 1.2, vary: 0.1 })] },
  tractor: {
    solids: (s, dice) => {
      const c = one([[70, 128, 66], RED, [62, 96, 150]] as Colour[], dice);
      for (const b of [-1.05, 1.05]) {
        s.box([-1.9, -0.3], [b - 0.25, b + 0.25], [0, 1.6], DARK);
        s.box([1.1, 2], [b * 0.8 - 0.18, b * 0.8 + 0.18], [0, 0.9], DARK);
      }
      s.box([-0.3, 2.1], [-0.5, 0.5], [0.6, 1.6], c);
      s.box([-1.6, -0.2], [-0.75, 0.75], [0.7, 2.4], GLASS);
      s.box([-1.7, -0.1], [-0.85, 0.85], [2.4, 2.6], c);
    },
  },
  windmill: {
    big: true,
    solids: (s, dice) => {
      s.round(0, 0, 3.6, [0, 6], PAPER, PATTERN.planks);
      s.round(0, 0, 3, [6, 12], PAPER, PATTERN.planks);
      s.round(0, 0, 2.6, [12, 14], [112, 66, 52]);
      s.beam([0, 0, 12.6], [3.8, 0, 12.6], 0.6, DARK);
      for (let k = 0; k < 4; k++) {
        const angle = dice * 1.5 + 0.35 + (k * Math.PI) / 2;
        const tip = [3.8, Math.cos(angle) * 11, 12.6 + Math.sin(angle) * 11] as const;
        s.beam([3.8, 0, 12.6], tip, 0.5, WOOD, PATTERN.lattice, 1.7);
      }
    },
  },
  grave: { sprites: [flat("grave", 2.1, 1.1, { height: 0.5 })] },
};
