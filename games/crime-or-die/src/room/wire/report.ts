/** What a player did to the town, as their own device says it. */
import type { Rgb } from "../../drive/vehicles";
import { DEALS, PLACES, STOCK } from "../../play/garage";
import { MOST_HEAT } from "../../play/law";
import { ENDS } from "../../play/lives";
import { STEPS, UPS } from "../../play/upgrades";
import { HASTES } from "../../shops/comings";
import { byte, FAR, FAST, flag, isRgb, num, part, word } from "./checks";

/** A car at the moment it hits something. */
type Moving = [x: number, y: number, dir: number, vx: number, vy: number, spin: number];
/**
 * What a player did to the town.
 * - in, out: gets into a car, or is out of it again. `wild`: it drives on without them.
 * - along, off: sits down beside whoever drives it, or is out of there again.
 * - hit: their car runs into this one.
 * - pull: it comes loose, without a blow of their car.
 * - run: their car runs somebody over. push: something else knocks somebody over.
 * - smash, cart, panel: a small thing, a food cart or a piece of fence breaks. glass: a pane of a shop window, or another
 *   piece of a building or of what stands in it.
 * - gone: their car sank. drop, hook: a trailer comes off, or on. sell: to who buys stolen cars.
 * - better: in a safehouse they want the next step of an upgrade. The owner's device says whether they get it.
 * - pay: they bought something. spend: in a safehouse, with the money of the team. lose: the police took it. bank: all they
 *   have on them goes to the bank, at a teller. mend: the garage made their car whole. look: other clothes or hair.
 * - bag: all they have on them lies there now, in a bag. `lost`: they did not choose to. grab: they pick up this one. rob:
 *   what this player has on them falls beside them.
 * - help: they helped this player up.
 * - punch: a blow that does not knock somebody over by itself, dent: one on a car, strike: on another player. seat: bullets go
 *   through a car, and hit whoever sits there.
 * - launch: a rocket or a bottle left their hands. torch, light, scald, kindle: fire on somebody, a tree, another player, a
 *   spot in the shop they are in or shoot into.
 * - inside: a blow, a bullet or fire on somebody in the shop they are in, by their number there.
 * - yield: they do not want to wait until the patrol car is at the station. wanted: an officer in the station they are in
 *   saw what they did, so the police want them this much. caught: and got hold of them. paint: another colour for their car.
 * - sit: they sit down on this stool of a machine or a table, in this shop. rise: they get up. bet: what they want there, and
 *   for how many dollars. dice: they let go of them. cough: from behind the dealer they tell the table which card is hidden.
 * - job: they do something for the job of the group, by its number in `DOES`, or hold on to it for as long as `on`.
 * - gate: they open the big door of the warehouse with this number.
 * - holdup: they point a gun at whoever stands behind the till of this shop. till: and let go of it again.
 * - door: they broke open the door of this room, on this floor of a hotel. search: and went through the room.
 */
export type Report =
  | ["in", string]
  | ["out", ...Moving, h: number, damage: number, wild: boolean]
  | ["along", string]
  | ["off"]
  /** Their own car, when that was on the clock of the city, and the other one as they saw it then. */
  | ["hit", string, ...Moving, when: number, ...Moving]
  /** What their car did to the speed of one that another player drives, since the last time. */
  | ["ram", string, dvx: number, dvy: number, dspin: number, hard: number]
  | ["pull", string]
  | ["shove", string, vx: number, vy: number]
  /** Ran into a tram, and what that did to it. */
  | ["batter", string, much: number]
  | ["run", number, vx: number, vy: number, blow: boolean | null]
  | ["push", number, vx: number, vy: number, soft: boolean]
  | ["smash" | "cart" | "panel", string, vx: number, vy: number]
  | ["kindle", x: number, y: number]
  | ["glass", string, x: number, y: number, vx: number, vy: number]
  /** On a land beside the city they cut what grows there, so many metres wide. */
  | ["path", x: number, y: number, wide: number]
  | ["drop"]
  | ["hook", number]
  | ["sell"]
  | ["pay" | "spend" | "lose", number]
  /** They want this step of an upgrade, by its place in `UPS`. */
  | ["better", up: number, step: number]
  /** They want something with a place in the garage, by its place in `DEALS`. `stock`: which car, for who buys. */
  | ["garage", place: number, deal: number, stock: number]
  | ["bank"]
  | ["bag", x: number, y: number, lost: boolean]
  | ["grab", number]
  | ["mend", string]
  /** They pull this container open, that floats beside their boat. */
  | ["unbox", string]
  /** They step on this boat, that lay at its pier: it stays tied up there. */
  | ["boards", string]
  | ["look", top: Rgb | null, hair: Rgb | null, legs: Rgb | null]
  | ["help" | "rob", string]
  | ["punch", number, much: number, vx: number, vy: number, hurts: boolean]
  | ["dent" | "strike", string, much: number, vx: number, vy: number]
  /** Three numbers for every bullet that goes through it: see `Line` in `play/seats.ts`. */
  | ["seat", string, lines: number[]]
  | ["launch", arm: number, x: number, y: number, h: number, dir: number, far: number]
  | ["torch", number, dx: number, dy: number]
  | ["light", string]
  | ["scald", string, much: number]
  | ["yield" | "caught"]
  | ["wanted", heat: number]
  /** Bullets that went into the police helicopter. */
  | ["air", much: number]
  | ["paint", string, Rgb]
  | ["sit", shop: number, place: number, stool: number]
  | ["rise" | "cough"]
  | ["job", what: number, on: boolean]
  /** What they want with a boat race, by its number in `RACE_ASKS`. */
  | ["race", what: number]
  /** A boat that they let go (-1), tied up (0), or left there at an anchor with so many metres of rope. */
  | ["moor", string, rope: number, x: number, y: number]
  | ["gate", shop: number]
  | ["door", shop: number, room: number, kicked: boolean]
  | ["search", shop: number, room: number]
  /** They put this thing out of a yard on that truck. */
  | ["stock", thing: string, car: string]
  /** `stall`: which shop of that floor of a mall, or -1. */
  | ["holdup", shop: number, stall: number]
  /** They let go of the till. Of a hundred: how much of it is in their bag. */
  | ["till", part: number]
  /** Their car landed, after so many tenths of a second in the air. */
  | ["jump", tenths: number]
  | ["bet", what: number, much: number]
  /** They threw the dice at their table, or swung the wheel: which time it is, and how. See `handOf` in `casino/dice.ts` and `wheel.ts`. */
  | ["dice", n: number, hand: readonly number[]]
  | [
      ...["inside", shop: number, n: number, much: number],
      /** `who`: what kind of person that is, because only the pages know who is in there. See `CREW`. */
      ...[vx: number, vy: number, hurts: boolean, burns: boolean, who: string],
    ]
  /** Somebody went out of a door of this shop, as this page saw it: see `Leaver`. */
  | ["leaves", shop: number, door: number, who: number, trip: number, haste: number]
  /** This life is over, by its place in `ENDS`. */
  | ["end", how: number]
  /** They opened the app with what they did in all their lives. */
  | ["stats"];
/** The most bullets of one shot that can go through the same car. */
export const MOST_LINES = 12;
/** Metres: nothing cuts wider than that, a bulldozer neither. */
const WIDEST = 12;

const at = (v: unknown) => num(v, FAR);
const speed = (v: unknown) => num(v, FAST);
const turn = (v: unknown) => num(v, 10_000);
const MOVING = [at, at, turn, speed, speed, (v: unknown) => num(v, 60)];
const handle = (v: unknown) => num(v, 65535) && Number.isInteger(v) && v >= 0;
const money = (v: unknown) => num(v, 1e7) && Number.isInteger(v) && v >= 0;
const paint = (v: unknown) => v === null || isRgb(v);
const text = (v: unknown) => word(v);
/** What every kind of report looks like after its name. */
const SHAPES: Record<Report[0], readonly ((v: unknown) => boolean)[]> = {
  in: [text],
  out: [...MOVING, (v) => num(v, 200), (v) => num(v, 100) && v >= 0, flag],
  along: [text],
  off: [],
  hit: [text, ...MOVING, (v) => num(v, 1e9), ...MOVING],
  ram: [text, speed, speed, (v) => num(v, 40), speed],
  pull: [text],
  shove: [text, speed, speed],
  batter: [text, (v) => num(v, 100) && v >= 0],
  run: [handle, speed, speed, (v) => v === null || flag(v)],
  push: [handle, speed, speed, flag],
  smash: [text, speed, speed],
  cart: [text, speed, speed],
  panel: [text, speed, speed],
  drop: [],
  hook: [handle],
  sell: [],
  pay: [money],
  spend: [money],
  better: [
    (v) => handle(v) && UPS[v as number] !== undefined,
    (v) => handle(v) && Number(v) <= STEPS,
  ],
  garage: [
    (v) => handle(v) && Number(v) < PLACES,
    (v) => handle(v) && DEALS[v as number] !== undefined,
    (v) => handle(v) && STOCK[v as number] !== undefined,
  ],
  lose: [money],
  bank: [],
  bag: [at, at, flag],
  grab: [handle],
  rob: [(v) => word(v, 80)],
  glass: [
    (v) => word(v) && /^(?:glass|front|wall|stuff|bite):[\w:-]+$/.test(v),
    ...[at, at, speed, speed],
  ],
  path: [at, at, (v) => num(v, WIDEST) && v >= 0],
  mend: [text],
  unbox: [text],
  boards: [text],
  look: [paint, paint, paint],
  help: [(v) => word(v, 80)],
  punch: [handle, part, speed, speed, flag],
  dent: [text, part, speed, speed],
  seat: [
    text,
    (v) =>
      Array.isArray(v) &&
      v.length % 3 === 0 &&
      v.length <= MOST_LINES * 3 &&
      v.every((n) => num(n, 200)),
  ],
  strike: [(v) => word(v, 80), part, speed, speed],
  launch: [byte, at, at, (v) => num(v, 200), turn, part],
  torch: [handle, speed, speed],
  light: [text],
  kindle: [at, at],
  scald: [(v) => word(v, 80), part],
  yield: [],
  caught: [],
  wanted: [(v) => num(v, MOST_HEAT) && Number.isInteger(v) && v >= 1],
  air: [part],
  paint: [text, isRgb],
  sit: [(v) => num(v, 0xffffffff), handle, byte],
  rise: [],
  cough: [],
  job: [byte, flag],
  race: [byte],
  moor: [word, (v) => num(v, 100), (v) => num(v, FAR), (v) => num(v, FAR)],
  gate: [(v) => num(v, 0xffffffff)],
  door: [(v) => num(v, 0xffffffff), handle, flag],
  search: [(v) => num(v, 0xffffffff), handle],
  stock: [text, text],
  holdup: [(v) => num(v, 0xffffffff), (v) => num(v, 500) && Number.isInteger(v) && Number(v) >= -1],
  till: [part],
  jump: [part],
  bet: [byte, money],
  // Whether anybody can throw like that is for the table to say.
  dice: [
    (v) => num(v, 1e9) && Number.isInteger(v) && v >= 1,
    (v) => Array.isArray(v) && v.length <= 7 && v.every((n) => num(n, 2 ** 31)),
  ],
  inside: [(v) => num(v, 0xffffffff), handle, part, speed, speed, flag, flag, text],
  leaves: [
    ...[(v: unknown) => num(v, 0xffffffff), (v: unknown) => handle(v) && Number(v) < 64],
    ...[(v: unknown) => num(v, 500) && Number.isInteger(v)],
    ...[(v: unknown) => num(v, 1e7) && Number.isInteger(v)],
    (v) => handle(v) && HASTES[v as number] !== undefined,
  ],
  end: [(v) => handle(v) && ENDS[v as number] !== undefined],
  stats: [],
};
export function isReport(v: unknown): v is Report {
  if (!Array.isArray(v) || !word(v[0]) || !Object.hasOwn(SHAPES, v[0])) return false;
  const shape = SHAPES[v[0] as Report[0]];
  return v.length === shape.length + 1 && shape.every((fits, i) => fits(v[i + 1]));
}
