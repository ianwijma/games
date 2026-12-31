/**
 * What goes between a player's page and the town on the owner's device. See
 * docs/crime-or-die/into-the-game.md, "Rules of the wire".
 *
 * Up, 30 times a second: where a player is, the car they drive, and what they did (`Controls`).
 * Down: where all players are (`Snapshot`), what is close to one of them (`Near`), and what happened
 * (`TownEvent`). Everything that comes in is checked before anybody uses it: see `wire/controls.ts`.
 *
 * Its parts are in `wire/`, and everybody but those takes them from here.
 */
import { FLEET } from "../drive/vehicles";
import { noLaw } from "../play/law";
import type { RaceSight } from "../play/races";
import { unpackOwn } from "../play/upgrades";
import { PARTS } from "./parts";
import { packAfloat, readAfloat } from "./wire/afloat";
import {
  packBarred,
  packTable,
  packWatched,
  readBarred,
  readTable,
  readWatched,
} from "./wire/casino";
import { packCranes, readCranes } from "./wire/cranes";
import { packBags, packDrops, readBags, readDrops } from "./wire/finds";
import { packJob, packLocked, readJob, readLocked } from "./wire/job";
import { type Near, NearReader, NearWriter, type Packed } from "./wire/near";

export { isGear } from "./wire/checks";
export {
  type Controls,
  MOST_REPORTS,
  NEUTRAL,
  packControls,
  parseControls,
  type Rig,
  type Wheels,
} from "./wire/controls";
export type { Dressed, Mood, PlayerLook, TownEvent, Whereabouts } from "./wire/events";
export { dressedAs, fleetAt, lookFrom } from "./wire/looks";
export {
  type CarLook,
  type FolkState,
  type Near,
  type NearBody,
  type NearCar,
  type NearCrane,
  type NearOil,
  type NearRaft,
  NearReader,
  type NearTrailer,
  type NearWalker,
  NearWriter,
  type Packed,
} from "./wire/near";
export {
  POSES,
  type Pose,
  type PoseState,
  packSeats,
  readSeats,
  type Seen,
  type Snapshot,
  soundOfCar,
  soundsOf,
} from "./wire/pose";
export { MOST_LINES, type Report } from "./wire/report";

// --- Down: what is close to one player ---

/** Everything that drives, by number. */
export { FLEET };
/** A message is never longer than this, before it becomes text: the closest things come first. */
export const NEAR_MOST = 2_100;
function packRace(w: NearWriter, near: Pick<Near, "race">) {
  w.string(near.race ? JSON.stringify(near.race) : "");
}
/** The pieces that are still in here, by name. In which order they go: `parts.ts`. */
const PACKS = {
  ...{ table: packTable, job: packJob, race: packRace },
  ...{ locked: packLocked, barred: packBarred, watched: packWatched, afloat: packAfloat },
  ...{ cranes: packCranes, drops: packDrops, bags: packBags },
};
export type Pieces = typeof PACKS;
/** All of them in the order of the list. Once, because everybody gets 15 messages a second. */
const PACKING = PARTS.map((part) => ("today" in part ? PACKS[part.today] : part.pack.bind(part)));
export function packNear(near: Near, most = NEAR_MOST): Packed {
  const w = new NearWriter(most);
  for (const pack of PACKING) pack(w, near);
  w.packed.text = w.text();
  return w.packed;
}
/** Whether a count that starts again at 0 after 255 is newer than another one. */
export const isNewer = (a: number, b: number): boolean => {
  const more = (a - b) & 255;
  return more > 0 && more < 128;
};
function readRace(r: NearReader, near: Pick<Near, "race">) {
  const races = r.string();
  near.race = races ? (JSON.parse(races) as RaceSight) : null;
}
const READS = {
  ...{ table: readTable, job: readJob, race: readRace },
  ...{ locked: readLocked, barred: readBarred, watched: readWatched, afloat: readAfloat },
  ...{ cranes: readCranes, drops: readDrops, bags: readBags },
} satisfies { [P in keyof Pieces]: (r: NearReader, near: Parameters<Pieces[P]>[1]) => void };
const READING = PARTS.map((part) => ("today" in part ? READS[part.today] : part.read.bind(part)));
/** Throws when the message is cut off. */
export function readNear(text: string): Near {
  const r = new NearReader(text);
  const near = { ...UNREAD };
  for (const read of READING) read(r, near);
  return near;
}
/** Every name of a message, so none is made while it is read: that is what takes time. */
const UNREAD: Near = {
  ...{ ack: 0, money: 0, health: 0, armour: 0, helped: 0, asks: false, gear: [] },
  ...{ ups: unpackOwn(0), law: noLaw(), jails: 0, table: null, watched: null, barred: [] },
  ...{ job: null, race: null, locked: 0, car: 0, along: 0, load: 0, x: 0, y: 0 },
  ...{ bodies: [], walkers: [], cars: [], trailers: [], rafts: null, oil: [] },
  ...{ fires: [], jets: [], pools: [], hoses: [], cranes: [], missing: [], drops: [] },
  ...{ strips: [], closed: [], bags: [], air: null },
};
// A piece that forgets one of its names leaves it like this. All messages have these together, so nobody may write in them.
for (const one of Object.values(UNREAD)) Object.freeze(one);
