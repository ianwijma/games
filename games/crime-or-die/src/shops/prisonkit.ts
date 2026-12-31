/** What the signs on the drawing of the prison stand for, what it looks like, and what you find in its racks. */
import type { Kit, Sign } from "./civicplan";
import type { Goods, ShopKind } from "./kind";

const KIND: ShopKind = {
  id: "prison",
  name: "Prison",
  slogan: "",
  sign: "PRISON",
  colours: [
    [62, 66, 80],
    [255, 214, 120],
  ],
  wide: [74, 84],
  deep: [58, 66],
  zones: {},
  floor: { colour: [150, 150, 156], pattern: "tiles" },
  wall: [122, 124, 134],
  tones: [
    [104, 116, 138],
    [130, 122, 104],
    [180, 170, 150],
    [150, 78, 62],
  ],
  light: [1, 1, 1.04],
  back: [0, 0],
  till: "back",
  staffRoom: 0,
  staff: [0, 0],
  guests: [0, 0],
  things: [],
  goods: [],
};

const SIGNS: Record<string, Sign> = {
  // A cell: all of it is bolted to the floor.
  b: { thing: "cellbed", along: true },
  w: { thing: "steeltoilet" },
  j: { thing: "celltable" },
  // The day rooms.
  O: { thing: "cafe" },
  C: { thing: "sofa", look: "v" },
  "*": { thing: "pool", look: "v" },
  q: { thing: "tvwall", slim: 0.6 },
  a: { thing: "barberchair", look: "^" },
  h: { thing: "shower" },
  // Work, food and learning.
  i: { thing: "platepress", look: "v" },
  k: { thing: "worktop", along: true, every: 2, flat: true },
  S: { thing: "parcels", along: true, every: 2, flat: true },
  "%": { thing: "rollcage", every: 1, flat: true },
  c: { thing: "coldwall", every: 3 },
  Y: { thing: "hospitalstove", look: "v" },
  N: { thing: "longtable", along: true },
  W: { thing: "bigwasher", look: "v" },
  I: { thing: "ironer", look: "v" },
  R: { thing: "books", slim: 0.6, every: 2 },
  n: { thing: "chairs", look: "^", slim: 0.5 },
  l: { thing: "lectern", look: "v" },
  E: { thing: "altar", look: "^" },
  // The yard.
  X: { thing: "hoops", look: "v" },
  g: { thing: "gymbench", along: true },
  p: { thing: "plant", every: 1, flat: true },
  u: { thing: "cuffbench", slim: 0.6 },
  // Those who keep the keys.
  H: { thing: "custodydesk", look: "v" },
  f: { thing: "fingerprinter" },
  P: { thing: "heightwall", slim: 0.5 },
  o: { thing: "workdesk", look: "v", flat: true },
  s: { thing: "console", look: "v", flat: true },
  U: { thing: "screenwall", slim: 0.6 },
  K: { thing: "gunwall", slim: 0.6, every: 2 },
  M: { thing: "cabinets", along: true },
  t: { thing: "lockers", slim: 0.6, every: 2 },
  A: { thing: "hospitalbed", ends: true, tone: 0 },
  // Only in the lodge.
  1: { thing: "coffee" },
  2: { thing: "plant" },
};
/** Its desk stands at a wall in the front, so who works there sits behind it. */
const OFFICE = { o: { look: "^" } } as const;

const free = (name: string, does: Goods["does"]): Goods => ({ name, does, price: 0 });
export const PRISON_KIT: Kit = {
  kind: KIND,
  signs: SIGNS,
  // Whoever was shot down at heat 5 or 6 wakes up in one of its cells (row 541).
  beds: { wake: "b", mend: "", desks: "" },
  inRoom: {
    "Wing office A": OFFICE,
    "Wing office B": OFFICE,
    "Segregation post": OFFICE,
    Chapel: { n: { look: "v" } },
    Pharmacy: { S: { thing: "pills", slim: 0.6 } },
    "Treatment room": { A: { thing: "bed", ends: false } },
  },
  // As in a station: nobody stops you, and you take as much as you can carry (row 312).
  racks: {
    Armoury: {
      signs: "K",
      slogan: "For when talking did not help",
      goods: [
        free("Shotgun", "shotgun"),
        free("Submachine gun", "smg"),
        free("Bullets", "bullets"),
        free("Vest", "vest"),
      ],
    },
    "Property store": {
      signs: "S",
      slogan: "You get it back in nine years",
      goods: [
        free("Pistol", "pistol"),
        free("Bullets", "bullets"),
        free("Somebody's lucky socks", "bag"),
        free("A cake with a file in it", "bag"),
      ],
    },
    "Tool cage": {
      signs: "S",
      slogan: "Count them before you leave",
      goods: [free("A spoon, a bit worn", "bag"), free("A very small shovel", "bag")],
    },
    "Clothes store": {
      signs: "S",
      slogan: "Orange, or orange",
      goods: [free("An orange suit", "bag"), free("Slippers in size 51", "bag")],
    },
  },
};
