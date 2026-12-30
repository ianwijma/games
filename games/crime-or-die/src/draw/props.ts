/**
 * What every small thing on the map is made of: flat pictures, solid boxes, or both, and the light it
 * gives. A solid is described from its own place, looking along its own direction.
 */
import {
  colourOf,
  DEAR,
  mooredBy,
  type Rgb,
  TRUCKS,
  trafficIn,
  type Vehicle,
  vehicleOf,
} from "../drive/vehicles";
import {
  type Mooring,
  type SpotName,
  THINGS,
  type ThingKind,
  ZONES,
  type ZoneName,
} from "../map/index";
import { kindFor, type Look, lookOf } from "../traffic/folk";
import { figure } from "./folk";
import {
  BEACON,
  BOXES,
  CLOTH,
  CONCRETE,
  DARK,
  flat,
  LEAVES,
  legs,
  one,
  PAPER,
  type Prop,
  RED,
  STEEL,
  WOOD,
  YELLOW,
} from "./palette";
import { CITY } from "./props-city";
import { FUNFAIR } from "./props-fun";
import { HARBOUR } from "./props-harbour";
import { LANDMARKS } from "./props-landmarks";
import { NATURE } from "./props-nature";
import { PLACES } from "./props-places";
import { QUAYS } from "./props-quays";
import { ROOFS, SHOPS } from "./props-shops";
import { drawOffRound } from "./rounds";
import { type Colour, PATTERN, type Solids } from "./solids";
import { drawVehicle } from "./vehicles";

const COATS: Colour[] = [
  [214, 116, 60],
  [74, 100, 172],
  [156, 62, 80],
  [82, 138, 112],
  [200, 176, 110],
];
const DRUMS: Colour[] = [
  [66, 104, 150],
  [156, 74, 46],
  [96, 104, 88],
  [186, 146, 60],
];

const tree = (size: number, height: number, vary: number) =>
  flat("tree", size, size, { height, vary, shadow: true, colours: LEAVES });
/** A plain trunk, up into the leaves. You see it when a tree is not right below you. */
const trunk =
  (high: number, thick: number): NonNullable<Prop["solids"]> =>
  (s) => {
    const t = thick / 2;
    s.box([-t, t], [-t, t], [0, high], [112, 78, 52]);
  };
const TREE: Prop = { sprites: [tree(7, 5, 0.3)], solids: trunk(4.8, 0.55) };
const STREET_TREE: Prop = { sprites: [tree(5, 4.5, 0.15)], solids: trunk(4.3, 0.5) };
const PARK_TREE: Prop = { sprites: [tree(8.5, 6, 0.3)], solids: trunk(5.8, 0.65) };
const PALM: Prop = {
  sprites: [flat("palm", 6.4, 6.4, { height: 7, vary: 0.2, shadow: true, colours: LEAVES })],
  solids: (s) => s.beam([0.7, 0.2, 0], [0, 0, 6.8], 0.4, [112, 80, 54], PATTERN.plain, 0.6),
};
const BUSH: Prop = {
  sprites: [flat("bush", 2.4, 2.4, { height: 0.7, vary: 0.3, colours: LEAVES })],
};
const LAMP: Prop = {
  sprites: [flat("lamp", 1.6, 1.6, { height: 6 })],
  solids: (s) => {
    s.box([-0.09, 0.09], [-0.09, 0.09], [0, 5.9], [92, 90, 104]);
    s.box([-0.2, 0.2], [-0.2, 0.2], [0, 0.5], [70, 68, 82]);
  },
  glow: [255, 176, 84, 120, 17, 1.5],
};
const BENCH: Prop = { sprites: [flat("bench", 2, 2, { height: 0.3 })] };
/** A person as a picture, for the many who wait in the metro. */
export const PERSON_PICTURE = flat("person", 1.5, 1.5, { height: 1, vary: 0.1, colours: COATS });
const TRASH: Prop = { sprites: [flat("trash", 1.9, 1.9, { height: 0.5, vary: 0.2 })] };
const PLANTER: Prop = {
  sprites: [flat("planter", 1.8, 1.8, { height: 0.7, colours: CLOTH })],
};

const again = (dice: number, k: number) => (dice * 613 * k) % 1;
/** The longest car that fits in a parking place along the kerb. */
const PARKS = 5.7;

/** Which car stands in a zone. The same one every time for the same dice. */
export function parkedIn(zone: ZoneName, dice: number): { vehicle: Vehicle; colour: Rgb } {
  const vehicle = trafficIn(zone, PARKS, 12, [again(dice, 1), again(dice, 3)]);
  return { vehicle, colour: colourOf(vehicle, again(dice, 7)) };
}
/** A parked vehicle: only its main boxes, because there are very many, unless somebody wants all of it. */
const standing = (which: (dice: number) => { vehicle: Vehicle; colour: Rgb }): Prop => ({
  solids: (s, dice, rich) => {
    const { vehicle, colour } = which(dice);
    drawVehicle(s, vehicle, { colour, dice, plain: !rich });
  },
});
/** A booth between the lanes with a roof of its own, and at both kerbs a pillar with a lantern. `kerb`: metres from the booth to those. */
const guardpost = (kerb: number): Prop => ({
  solids: (s) => {
    s.box([-3.4, 3.4], [-0.95, 0.95], [0, 0.2], CONCRETE);
    s.box([-1.5, 1.5], [-0.7, 0.7], [0.2, 1.2], PAPER);
    s.box([-1.5, 1.5], [-0.7, 0.7], [1.2, 2.3], [92, 128, 140]);
    s.gable([-1.9, 1.9], [-1.05, 1.05], [2.3, 3.2], [62, 104, 84]);
    for (const b of [-kerb, kerb]) {
      s.box([-0.55, 0.55], [b - 0.55, b + 0.55], [0, 2.6], PAPER);
      s.box([-0.7, 0.7], [b - 0.7, b + 0.7], [2.6, 2.8], CONCRETE);
      s.round(0, b, 0.36, [2.8, 3.5], [255, 236, 190], PATTERN.light);
    }
  },
  glow: [255, 226, 170, 130, 15, 0],
});
const CARS_IN = ZONES.map((zone) => standing((dice) => parkedIn(zone, dice)));
const oneOf = (names: readonly string[]) =>
  standing((dice) => {
    const vehicle = vehicleOf(names[Math.floor(again(dice, 5) * names.length)] as string);
    return { vehicle, colour: colourOf(vehicle, again(dice, 7)) };
  });

/** A boat at a pier: the same one that `play/nearby.ts` says somebody can take. */
const MOORED: Prop = {
  solids: (s, dice, rich) => {
    const vehicle = vehicleOf(mooredBy(again(dice, 5)));
    const colour = colourOf(vehicle, again(dice, 7));
    drawVehicle(s, vehicle, { colour, dice, plain: !rich, moored: true });
  },
};

/** One that follows from what is there: see `map/moorings.ts`. */
export function drawMooring(s: Solids, { name, x, y, dx, dy, dice }: Mooring) {
  const vehicle = vehicleOf(name);
  // Those that others sail have a picture of their own.
  if (drawOffRound(s.at(x, y, dx, dy), name, dice, 0, true)) return;
  const colour = colourOf(vehicle, again(dice, 7));
  drawVehicle(s.at(x, y, dx, dy), vehicle, { colour, dice, moored: true });
}

/** Somebody who stands on the pavement, as fits the zone. */
export function standingIn(zone: ZoneName, dice: number): Look | null {
  const seed = Math.floor(dice * 1e9);
  const kind = kindFor(zone, 14, 0, seed);
  // Who belongs to a group or goes fast does not stand here alone.
  return kind && kind.group === 1 && !kind.runs ? lookOf(kind, seed) : null;
}
const FOLK_IN = ZONES.map(
  (zone): Prop => ({
    solids: (s, dice) => {
      const look = standingIn(zone, dice);
      if (look) figure(s, look, { steps: 0, pace: 0, clock: dice * 9, state: "stand" });
    },
  }),
);
const LEISURE = ZONES.indexOf("leisure-coast");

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
};

/** What a street thing looks like, in the order of `THINGS`. */
export function thingProp(kind: number, zone: number, dice: number): Prop {
  const { setting } = THINGS[kind] as ThingKind;
  if (setting === "parked-cars") return CARS_IN[zone] as Prop;
  if (setting === "people") return FOLK_IN[zone] as Prop;
  if (setting === "street-trees" && zone === LEISURE && dice < 0.8) return PALM;
  return STREET[setting] as Prop;
}

/** What a thing with its own place looks like, by its name in `SPOT`. */
export const SPOT_PROPS: Record<SpotName, Prop> = {
  ...HARBOUR,
  ...CITY,
  ...FUNFAIR,
  ...SHOPS,
  ...ROOFS,
  ...LANDMARKS,
  ...PLACES,
  ...NATURE,
  ...QUAYS,
  lamp: LAMP,
  bench: BENCH,
  tree: STREET_TREE,
  /** In rows in an orchard, some of them in blossom. */
  fruittree: {
    solids: trunk(2.8, 0.4),
    sprites: [
      flat("tree", 5.2, 5.2, {
        height: 3,
        vary: 0.15,
        shadow: true,
        colours: [
          [232, 250, 200],
          [255, 240, 180],
          [255, 214, 214],
        ],
      }),
    ],
  },
  bush: BUSH,
  person: FOLK_IN[ZONES.indexOf("parks")] as Prop,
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
    // The water that jumps and the rings on it move: those are in `draw/life.ts`.
    solids: (s) => {
      const [stone, light]: Colour[] = [
        [178, 168, 176],
        [214, 206, 208],
      ] as Colour[] as [Colour, Colour];
      s.round(0, 0, 5.1, [0, 0.18], stone);
      s.round(0, 0, 4.75, [0.18, 0.62], light);
      s.round(0, 0, 4.25, [0.62, 0.64], [44, 92, 150]);
      s.round(0, 0, 3.1, [0.64, 0.65], [58, 116, 176]);
      s.round(0, 0, 1.15, [0.65, 1.05], stone);
      s.round(0, 0, 0.62, [1.05, 1.7], light);
      s.round(0, 0, 1.75, [1.7, 1.95], light);
      s.round(0, 0, 1.45, [1.95, 1.97], [92, 160, 208]);
      s.round(0, 0, 0.3, [1.97, 2.7], stone);
      s.round(0, 0, 0.7, [2.7, 2.86], light);
      // Four blocks to sit on.
      for (const [a, b] of [
        [3.55, 3.55],
        [-3.55, 3.55],
        [3.55, -3.55],
        [-3.55, -3.55],
      ] as const) {
        s.round(a, b, 0.62, [0, 0.85], stone);
        s.round(a, b, 0.44, [0.85, 1.3], [96, 150, 86]);
      }
    },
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
  truck: oneOf(TRUCKS),
  car: CARS_IN[ZONES.indexOf("suburbs")] as Prop,
  tractor: oneOf(["clodhopper"]),
  bus: oneOf(["citybus"]),
  schoolbus: oneOf(["cheesewagon"]),
  ambulance: oneOf(["ambulance"]),
  fueltruck: oneOf(["wingfeeder"]),
  petroltruck: oneOf(["slosher"]),
  golfcart: oneOf(["fairway-robbery"]),
  dearcar: oneOf(DEAR),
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
  /** The mast of a tower crane. Its arm turns: see `works.ts`. */
  crane: {
    big: true,
    solids: (s) => {
      s.box([-2.6, 2.6], [-2.6, 2.6], [0, 1], CONCRETE);
      s.box([-0.9, 0.9], [-0.9, 0.9], [1, 47], YELLOW, PATTERN.lattice);
      s.box([-0.6, 0.6], [-0.6, 0.6], [48, 54], YELLOW, PATTERN.lattice);
      s.box([-0.35, 0.35], [-0.35, 0.35], [54, 54.7], BEACON, PATTERN.light);
    },
  },
  /** All of it moves: see `works.ts`. */
  digger: {},
  pipes: { sprites: [flat("pipes", 6, 2.6, { height: 0.9 })] },
  cone: { sprites: [flat("cone", 0.9, 0.9, { height: 0.7 })] },
  vent: { sprites: [flat("vent", 2, 1.2, { height: 0.05 })], glow: [200, 200, 230, 50, 5, 0] },

  /** A harbour crane. It faces the sea, with its arm out over the ship. What hangs on it: see `works.ts`. */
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
  boat: MOORED,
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
  // On the green of a golf course: a stick with a cloth, and the hole it stands in. Twice as big as a real one, or nobody sees it.
  golfflag: {
    solids: (s) => {
      s.round(0, 0, 0.32, [0, 0.05], [24, 26, 24]);
      s.box([-0.07, 0.07], [-0.07, 0.07], [0, 3.2], PAPER);
      // It leans in the wind, or you would only see its edge from above.
      s.beam([0.07, 0, 2.7], [1.9, 0.5, 2.5], 0.3, RED, PATTERN.plain, 0.9);
    },
  },
  // On a street, and on the avenue, which is twice as wide. The bars move: see `draw/guardpost.ts`.
  guardpost: guardpost(6.3),
  widepost: guardpost(12.6),
  // Concrete, with yellow stripes: people walk between two of them, and a car stays where it is.
  carstop: {
    solids: (s) => {
      s.box([-0.8, 0.8], [-0.4, 0.4], [0, 0.5], [150, 150, 158]);
      s.box([-0.72, 0.72], [-0.26, 0.26], [0.5, 0.86], [172, 172, 180]);
      for (const a of [-0.54, 0, 0.54]) {
        s.box([a - 0.12, a + 0.12], [-0.27, 0.27], [0.86, 0.88], [250, 206, 60]);
      }
    },
  },
  teemarker: {
    solids: (s) => {
      for (const a of [-2.2, 2.2]) s.round(a, 0, 0.26, [0, 0.42], RED);
    },
  },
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
