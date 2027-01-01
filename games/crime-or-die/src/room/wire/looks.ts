/** How a car and a person look, in as few bytes as they need. The order of the lists in here is part of the wire. */
import { FLEET, TRAILERS, type TrailerName } from "../../drive/vehicles";
import { ALLEY_FOLK, CREW, FOLK, YARD_FOLK } from "../../people/folk";
import type { Head, Item, Kind, Look } from "../../people/look";
import type { Reader, Writer } from "../bytes";
import type { Dressed } from "./events";
import type { CarLook } from "./near";

const FLEET_AT = new Map(FLEET.map((v, i) => [v.name, i]));
export const TRAILER_NAMES = Object.keys(TRAILERS) as TrailerName[];
const KINDS: Kind[] = [
  ...FOLK,
  ...Object.values(ALLEY_FOLK),
  ...Object.values(YARD_FOLK),
  ...Object.values(CREW),
];
const HEADS: Head[] = [
  ...(["hair", "long", "bun", "bald", "cap", "sunhat", "hardhat", "beanie"] as const),
  ...(["chef", "helmet", "party", "band", "hood", "drivercap"] as const),
  ...(["firehelmet", "patrolcap", "fbicap", "armyhelmet", "medichelmet", "ghillie"] as const),
];

export function carLook(w: Writer, l: CarLook) {
  w.u8(l.vehicle);
  w.colour(l.colour);
  w.u8(l.dice * 255);
  w.u8(l.trailer ? TRAILER_NAMES.indexOf(l.trailer) + 1 : 0);
}
export function readCarLook(r: Reader): CarLook {
  const [vehicle, colour, dice, t] = [r.u8(), r.colour(), r.u8() / 255, r.u8()];
  return {
    vehicle: FLEET[vehicle] ? vehicle : 0,
    colour,
    dice,
    trailer: TRAILER_NAMES[t - 1] ?? null,
  };
}
const kindAt = new Map(KINDS.map((k, i) => [k, i]));
export function folkLook(w: Writer, l: Look, hangs: boolean) {
  w.u8(kindAt.get(l.kind) ?? 0);
  for (const c of [l.skin, l.hair, l.top, l.legs, l.thing]) w.colour(c);
  w.u8(HEADS.indexOf(l.head) | (hangs ? 128 : 0) | (l.item !== l.kind.item ? 64 : 0));
  w.u8(l.size * 200);
  w.u8(l.dice * 255);
  if (l.item !== l.kind.item) w.u8(ITEMS.indexOf(l.item));
}
/** Everything somebody can carry, as the kinds of people have it. */
const ITEMS: Item[] = [...new Set<Item>(["none", "camera", ...KINDS.map((k) => k.item)])];
export function readFolkLook(r: Reader): { look: Look; hangs: boolean } {
  const kind = KINDS[r.u8()] ?? (KINDS[0] as Kind);
  const [skin, hair, top, legs, thing] = [
    r.colour(),
    r.colour(),
    r.colour(),
    r.colour(),
    r.colour(),
  ];
  const bits = r.u8();
  const [size, dice] = [r.u8() / 200, r.u8() / 255];
  const item = (bits & 64) > 0 ? (ITEMS[r.u8()] ?? "none") : kind.item;
  const look = {
    kind,
    skin,
    hair,
    top,
    legs,
    thing,
    size,
    dice,
    item,
    head: HEADS[bits & 31] ?? "hair",
  };
  return { look, hangs: (bits & 128) > 0 };
}

export const fleetAt = (name: string): number => FLEET_AT.get(name) ?? 0;
export const dressedAs = ({ kind, ...look }: Look): Dressed => ({ kind: kind.name, look });
/** And back again. Null: this page knows nobody like that. */
export function lookFrom({ kind, look }: Dressed): Look | null {
  const own = KINDS.find((k) => k.name === kind);
  return own ? { ...look, kind: own } : null;
}
