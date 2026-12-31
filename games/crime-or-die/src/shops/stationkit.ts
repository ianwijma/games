/**
 * What the signs on the drawing of a police station stand for, what it looks like, and what you find in its racks. At the end how more
 * people get the same work.
 */
import type { Job, Kit, Sign } from "./civicplan";
import type { Goods, ShopKind } from "./kind";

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
  r: { thing: "copier" },
  p: { thing: "plant" },
  N: { thing: "longtable", along: true },
  y: { thing: "kennel", along: true },
  X: { thing: "hoops", look: "v" },
  j: { thing: "bikes", along: true },
  $: { thing: "safe", every: 1 },
  R: { thing: "targets", every: 1 },
  Y: { thing: "rangebooth", look: ">", every: 1 },
};
/** In a cell it is of steel, and it is all there is. */
const CELL = { w: { thing: "steeltoilet" } } as const;

const free = (name: string, does: Goods["does"]): Goods => ({ name, does, price: 0 });
export const STATION: Kit = {
  kind: KIND,
  signs: SIGNS,
  // "Stand here" before the custody desk, and the places of the cars.
  lines: { before: "H", beside: "v" },
  // Whoever was caught wakes up in a cell (row 321).
  beds: { wake: "b", mend: "", desks: "" },
  inRoom: {
    "Press room": { n: { look: ">" }, l: { look: "<" } },
    Laboratory: { h: { thing: "dryer" } },
    Doctor: { w: { thing: "sink" } },
    Evidence: { k: { thing: "worktop" } },
    "Strong room": { k: { thing: "worktop" } },
    "Kit room": { K: { thing: "wallrail" }, k: { thing: "worktop" } },
    "Special unit": { k: { thing: "worktop" } },
    Armoury: { k: { thing: "ammoisle" } },
    "Incident room": { n: { look: "v" } },
    "Cell 1": CELL,
    "Cell 2": CELL,
    "Cell 3": CELL,
    "Cell 4": CELL,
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
        free("Confiscated fireworks", "fireworks"),
        free("Bullets", "bullets"),
        free("A rubber duck", "bag"),
      ],
    },
    // In the small one everything lies in one room: one key, one problem.
    "Strong room": {
      signs: "SK",
      slogan: "One key, one problem",
      goods: [
        free("Pistol", "pistol"),
        free("Shotgun", "shotgun"),
        free("Molotovs", "molotov"),
        free("Bullets", "bullets"),
        free("Vest", "vest"),
      ],
    },
    "Special unit": {
      signs: "K",
      slogan: "Knock first",
      goods: [
        free("Submachine gun", "smg"),
        free("Grenades", "grenade"),
        free("Bullets", "bullets"),
        free("Vest", "vest"),
      ],
    },
    "Kit room": {
      signs: "K",
      slogan: "One size fits nobody",
      goods: [free("Vest", "vest"), free("A radio", "bag")],
    },
    "Lost property": {
      signs: "S",
      slogan: "Is it yours? It is now",
      goods: [free("An umbrella", "bag"), free("One glove", "bag"), free("A tuba", "bag")],
    },
  },
};
/** The same work at several places. */
export const each = (
  spots: readonly (readonly [number, number])[],
  job: (l: number, c: number) => Job,
) => spots.map(([line, column]) => job(line, column));
