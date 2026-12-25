/** What the signs on the drawing of a police station stand for, what it looks like, and what you find in its racks. */
import type { Kit, Sign } from "./civic";
import type { Goods, ShopKind } from "./kinds";

const KIND: ShopKind = {
  id: "station",
  name: "Police station",
  slogan: "",
  sign: "POLICE",
  colours: [
    [30, 50, 112],
    [196, 220, 255],
  ],
  wide: [24, 70],
  deep: [18, 60],
  zones: {},
  floor: { colour: [156, 158, 170], pattern: "tiles" },
  wall: [104, 114, 146],
  tones: [
    [58, 96, 164],
    [92, 122, 92],
    [214, 198, 160],
    [150, 70, 60],
  ],
  light: [0.98, 1.02, 1.08],
  back: [0, 0],
  till: "back",
  staffRoom: 0,
  staff: [0, 0],
  guests: [0, 0],
  things: [],
  goods: [],
};

const SIGNS: Record<string, Sign> = {
  o: { thing: "workdesk", look: "v", flat: true },
  i: { thing: "workdesk", look: "^", flat: true },
  s: { thing: "console", look: "v", flat: true },
  c: { thing: "chairs", look: "^", slim: 0.5, flat: true },
  n: { thing: "chairs", look: "^", slim: 0.5 },
  C: { thing: "sofa" },
  O: { thing: "cafe" },
  l: { thing: "lectern", look: "v" },
  a: { thing: "coffee" },
  q: { thing: "traybar" },
  t: { thing: "lockers", slim: 0.6, every: 2 },
  S: { thing: "evidencerack", along: true },
  K: { thing: "gunwall", slim: 0.6, every: 2 },
  M: { thing: "cabinets", along: true },
  U: { thing: "screenwall", slim: 0.6 },
  E: { thing: "caseboard", slim: 0.6 },
  W: { thing: "wantedboard", slim: 0.6 },
  F: { thing: "presswall", slim: 0.6 },
  g: { thing: "gymbench", along: true },
  v: { thing: "parked", along: true },
  b: { thing: "cellbed", along: true },
  w: { thing: "toilet" },
  u: { thing: "cuffbench", slim: 0.6 },
  H: { thing: "custodydesk", look: "^" },
  f: { thing: "fingerprinter" },
  P: { thing: "heightwall", slim: 0.5 },
  I: { thing: "steeltable", along: true },
  h: { thing: "shower" },
  k: { thing: "labbench" },
  A: { thing: "bed" },
  j: { thing: "copier" },
  p: { thing: "plant" },
};
/** In a cell it is of steel, and it is all there is. */
const CELL = { w: { thing: "steeltoilet" } } as const;

const free = (name: string, does: Goods["does"]): Goods => ({ name, does, price: 0 });
export const STATION: Kit = {
  kind: KIND,
  signs: SIGNS,
  inRoom: {
    "Press room": { n: { look: ">" }, l: { look: "<" } },
    Laboratory: { h: { thing: "dryer" } },
    Doctor: { w: { thing: "sink" } },
    Evidence: { k: { thing: "worktop" } },
    "Cell 1": CELL,
    "Cell 2": CELL,
    "Cell 3": CELL,
    "Group cell": CELL,
  },
  // Nobody stops you yet, and you take as much as you can carry (row 312).
  racks: {
    Armoury: {
      signs: "K",
      slogan: "Please sign for it",
      goods: [
        free("Pistol", "pistol"),
        free("Shotgun", "shotgun"),
        free("Submachine gun", "smg"),
        free("Bullets", "bullets"),
        free("Vest", "vest"),
      ],
    },
    Evidence: {
      signs: "S",
      slogan: "It was here yesterday",
      goods: [
        free("Grenades", "grenade"),
        free("Molotovs", "molotov"),
        free("Flamethrower", "flamer"),
        free("Bullets", "bullets"),
        free("A rubber duck", "bag"),
      ],
    },
  },
};
