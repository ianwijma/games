/**
 * The people who have a job for the whole group (feedback 220, row 402). They stand somewhere in the city, another spot every
 * day, and always where it fits: the one with the cash van waits before a bank. Every device works out the same ones. No screen.
 */
import type { Rgb } from "../drive/vehicles";
import { diceOf } from "../map/code";
import { hash, hashText } from "../map/num";
import type { City } from "../map/types";
import { FOLK, lookOf } from "../people/folk";
import type { Head, Item, Kind, Look } from "../people/look";
import { bankDoor, banksOf } from "../shops/bank";
import { civicDoor, civicsOf } from "../shops/civic";
import type { Unit } from "../shops/unit";
import { beforeGate, warehousesOf } from "../shops/warehouse";
import type { Works } from "../traffic/works";
import { chopsOf } from "./chops";
import type { JobId } from "./jobs";

/** Where somebody likes to stand. */
type Haunt = "bank" | "police" | "hospital" | "chop" | "gate";
interface Who {
  name: string;
  /** What they say when you come to them: at most two short sentences. */
  says: string;
  at: Haunt;
  /** What it says in the app, before how far it is. */
  where: string;
  top: Rgb;
  head: Head;
  item: Item;
}
export const GIVERS: Readonly<Record<JobId, Who>> = {
  "slow-money": {
    ...{ name: "Penny Loafer", at: "bank", where: "by a bank" },
    says: "That van does thirty. My grandmother does forty.",
    ...{ top: [230, 190, 76], head: "bun", item: "bags" },
  },
  "snow-day": {
    ...{ name: "Cole Frost", at: "police", where: "by a police station" },
    says: "Nobody looks for me here. It is washing powder, honest.",
    ...{ top: [238, 238, 244], head: "beanie", item: "none" },
  },
  "reality-check": {
    ...{ name: "Kit Bashley", at: "hospital", where: "by a hospital" },
    says: "I need a star. Somebody who falls well.",
    ...{ top: [190, 62, 60], head: "sunhat", item: "camera" },
  },
  "compact-cars": {
    ...{ name: "Rusty Nayle", at: "chop", where: "by a chop shop" },
    says: "Next door has lovely cars. I have a very hungry press.",
    ...{ top: [222, 122, 52], head: "cap", item: "none" },
  },
  "ship-happens": {
    ...{ name: "Ann Kerr", at: "gate", where: "by a warehouse" },
    says: "There is a ship, and nobody to pay for it. Can you park?",
    ...{ top: [48, 58, 96], head: "hood", item: "cup" },
  },
  "swing-shift": {
    ...{ name: "Bill O'Lading", at: "gate", where: "by a warehouse" },
    says: "Shoes. One box out of four hundred. I lost the list.",
    ...{ top: [62, 132, 120], head: "cap", item: "none" },
  },
};

export interface Giver extends Who {
  id: JobId;
  x: number;
  y: number;
  /** Which way they look: away from the wall. */
  dx: number;
  dy: number;
  look: Look;
}
/** Metres from them that is close enough to talk. */
export const TALKS = 2.6;
/** How far from where the day begins they like to be, in metres. Not right at the door, and not on the other side of the map. */
const [LEAST, MOST] = [90, 900] as const;
/** Metres beside the door they stand at, and between two of them at least. */
const [BESIDE, APART] = [4.5, 40] as const;

interface Spot {
  x: number;
  y: number;
}
/** A spot before a wall, and the way out of that wall. */
interface Door extends Spot {
  dx: number;
  dy: number;
}
const outOf = (u: Unit, [x, y]: readonly [number, number]): Door => ({ x, y, dx: u.uy, dy: -u.ux });

const known = new WeakMap<City, Record<Haunt, Door[]>>();
function haunts(city: City, works: Works): Record<Haunt, Door[]> {
  let own = known.get(city);
  if (!own) {
    const civics = (what: "police" | "hospital") =>
      civicsOf(city)
        .filter((u) => u.mall?.civic?.site.what === what)
        .map((u) => outOf(u, civicDoor(u)));
    own = {
      bank: banksOf(city).map((u) => outOf(u, bankDoor(u))),
      police: civics("police"),
      hospital: civics("hospital"),
      chop: chopsOf(city, works)
        .filter((c) => c.front !== "den")
        .map(({ x, y, dx, dy }) => ({ x, y, dx: -dx, dy: -dy })),
      gate: warehousesOf(city).map((u) => outOf(u, beforeGate(u, 2))),
    };
    known.set(city, own);
  }
  return own;
}

/** What they need to know about the city and the day. */
export interface Today {
  /** Which day it is. Null: they roam free. */
  day: number | null;
  /** Where the team began it. */
  home: Spot;
  jobs: readonly JobId[];
}
/** `onFoot`: the closest spot on a pavement. */
export function giversOf(
  city: City,
  works: Works,
  onFoot: (x: number, y: number) => Spot,
  { day, home, jobs }: Today,
): Giver[] {
  const all = haunts(city, works);
  const seed = diceOf(city);
  const out: Giver[] = [];
  const plain = FOLK.find((k) => k.name === "walker") as Kind;
  for (const id of jobs) {
    const who = GIVERS[id];
    const own = hash(seed, hashText(id), day ?? 0, 731);
    const far = (s: Spot) => Math.hypot(s.x - home.x, s.y - home.y);
    /** The best first: those at a good distance in a mixed order, and then the others, the closest first. */
    const rank = (d: Door, k: number) => {
      const f = far(d);
      return f >= LEAST && f <= MOST ? (hash(own, k, 0, 732) % 1000) / 1000 : 1 + f / 100;
    };
    const list = all[who.at]
      .map((door, k) => ({ door, rank: rank(door, k) }))
      .sort((a, b) => a.rank - b.rank);
    // In a city without any such place they wait around the corner from where everybody begins.
    const turn = (own % 628) / 100;
    const corner = {
      ...{ x: home.x + Math.cos(turn) * 120, y: home.y + Math.sin(turn) * 120 },
      ...{ dx: -Math.cos(turn), dy: -Math.sin(turn) },
    };
    for (const { x, y, dx, dy } of [...list.map((o) => o.door), corner]) {
      const side = own % 2 === 0 ? BESIDE : -BESIDE;
      const at = onFoot(x - dy * side, y + dx * side);
      if (out.some((o) => Math.hypot(o.x - at.x, o.y - at.y) < APART)) continue;
      const look = { ...lookOf(plain, own), top: who.top, head: who.head, item: who.item };
      out.push({ ...who, id, ...at, dx, dy, look });
      break;
    }
  }
  return out;
}
