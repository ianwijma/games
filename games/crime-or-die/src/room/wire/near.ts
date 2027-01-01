/** What is close to one player, as the town tells it 15 times a second, and what writes and reads such a message. */
import type { TableView } from "../../casino/table";
import type { Turned } from "../../drive/heft";
import type { Rgb, TrailerName } from "../../drive/vehicles";
import type { Watched } from "../../features/casino/types";
import type { HoseLine } from "../../features/fire/types";
import type { Flying } from "../../features/helicopters/types";
import type { JobSight } from "../../features/jobs/types";
import type { Mouth, Strip } from "../../features/police/types";
import type { RaceSight } from "../../features/races/types";
import type { Gear } from "../../people/arms";
import type { Look } from "../../people/look";
import type { BagMark, Drop } from "../../play/drop";
import type { Law } from "../../play/law";
import type { Pool } from "../../play/shells";
import type { Patch } from "../../play/slick";
import type { OwnSteps } from "../../play/upgrades";
import type { State } from "../../traffic/walker";
import { Reader, Writer } from "../bytes";

export type FolkState = State | "kneel";

export interface CarLook {
  vehicle: number;
  colour: Rgb;
  dice: number;
  trailer: TrailerName | null;
}
/** Something in the traffic. `line`: a tram or bus of the timetable, which keeps to its own way. */
export interface NearBody {
  id: number;
  x: number;
  y: number;
  h: number;
  dir: number;
  /** For a lorry with a trailer: where the trailer looks. */
  tail: number;
  v: number;
  braking: boolean;
  siren: boolean;
  line: { service: number; number: number; leg: number; at: number } | null;
  look: CarLook | null;
}
export interface NearWalker {
  id: number;
  x: number;
  y: number;
  z: number;
  low: number;
  dir: number;
  v: number;
  state: FolkState;
  /** They stay down. For who fights: another one than before means another blow. */
  hurt: boolean;
  burns: boolean;
  look: { look: Look; hangs: boolean } | null;
}
/** How a boat is held: not at all, tied up, or at anchor. */
export const HELD = [null, "tie", "anchor"] as const;
type Held = (typeof HELD)[number];
export interface NearCar {
  id: number;
  x: number;
  y: number;
  h: number;
  dir: number;
  vx: number;
  vy: number;
  spin: number;
  damage: number;
  /** How often it got better, up to 255 and then from 0 again. */
  mends: number;
  /** How it is turned in space: on its roof, or in the air. Null: it stands straight. */
  tilt: Turned | null;
  braking: boolean;
  /** It burns, and explodes in a moment. */
  fuse: boolean;
  doused: boolean;
  /** In the hands of somebody else, such as a buyer. */
  held: boolean;
  /** It drove over spikes. */
  flat: boolean;
  /** Its nitro burns. */
  burst: boolean;
  /** Whoever drives it turned its lamps off. */
  dim: boolean;
  /** How far its turret or its arm is turned. Null: it has none, or it hangs still. */
  arm: number | null;
  /** That turret holds still, because a shell comes. */
  locks: boolean;
  /** How many stolen supplies lie on it. */
  load: number;
  /** An officer sits in it, and whether its lights are on. */
  police: "off" | "on" | null;
  /** Which player drives it, or null. */
  driver: number | null;
  /** How many players sit in it beside the driver. Only told when somebody drives it. */
  along: number;
  trailer: { x: number; y: number; dir: number } | null;
  /** `was`: what it came from, as a number, so who hit it knows it again. */
  look: (CarLook & { was: number; aboard: number; mates: number; moor: Held }) | null;
}
export interface NearTrailer {
  id: number;
  kind: TrailerName;
  x: number;
  y: number;
  dir: number;
}
/** A part of a pier that floats: see `features/rafts/rules-raft.ts`. */
export interface NearRaft {
  id: number;
  x: number;
  y: number;
  dir: number;
  vx: number;
  vy: number;
  spin: number;
  /** What it is made of, only told when that is new: another stamp for everything it ever was, and the names of its pieces. */
  look: { stamp: number; keys: string[] } | null;
}
/** Oil on the sea: see `play/slick.ts`. It only comes when something about it is new, and again every few seconds. */
export type NearOil = Pick<Patch, "id" | "x" | "y" | "wide" | "old" | "lit" | "burns">;
/** A crane that somebody works by hand. */
export interface NearCrane {
  key: string;
  /** It is the player who hears this. */
  mine: boolean;
  turn: number;
  out: number;
  high: number;
}
export interface Near {
  /** The last report of this player that the town handled. */
  ack: number;
  money: number;
  /** How they were when the town last heard. Only a page that just came in needs it. */
  health: number;
  armour: number;
  /** How often somebody helped them up, up to 255 and then from 0 again. */
  helped: number;
  /** Who roams free still has to say at which safehouse they come in. */
  asks: boolean;
  /** What they had to hit and shoot with. Also only for a page that just came in. */
  gear: Gear;
  /** What they had made better about themselves. */
  ups: OwnSteps;
  /** What they know about the police, and how often they were brought to a station, up to 255 and then from 0 again. */
  law: Law;
  jails: number;
  /**
   * The car the town has them in, or 0: at the wheel, or beside who drives. And what the town has on their
   * hook or their forks.
   */
  car: number;
  along: number;
  load: number;
  x: number;
  y: number;
  bodies: NearBody[];
  walkers: NearWalker[];
  cars: NearCar[];
  trailers: NearTrailer[];
  /** They go so slowly that not every message says where they are. Null: this one does not. */
  rafts: NearRaft[] | null;
  oil: NearOil[];
  /** Trees that burn, and water on its way. */
  fires: { x: number; y: number; h: number; left: number; water: number }[];
  jets: { x: number; y: number; tx: number; ty: number }[];
  cranes: NearCrane[];
  /** Buses somebody drove off with, so their timetable does not count. */
  missing: { service: number; number: number }[];
  /** What lies on the street to pick up. */
  drops: Pick<Drop, "id" | "what" | "x" | "y" | "h">[];
  /** Fire on the street, or in the shop they are in. `mine`: the player who hears this threw it. */
  pools: (Pick<Pool, "x" | "y" | "h" | "left" | "wide" | "behind" | "out"> & { mine: boolean })[];
  /** Hoses of firefighters in a building, as far as they lie on the floor this player looks at. */
  hoses: readonly HoseLine[];
  /** Spikes on the road, and the bridges that are closed, wherever those are. */
  strips: Strip[];
  closed: Mouth[];
  /** All bags with cash, wherever they lie: for the maps and for Navigate. `mine`: of the player who hears this. */
  bags: readonly BagMark[];
  /** The police helicopter, when it is close enough to see or hear. */
  air: Flying | null;
  /** How it stands at the machine or the table they play at. */
  table: TableView | null;
  /** In a casino: what they see of who works there, and the shops they were thrown out of. */
  watched: Watched | null;
  barred: readonly number[];
  /** What they see of the job they are in, and the car that is locked because of it, or 0. */
  job: JobSight | null;
  locked: number;
  /** What they see of the boat race they are in, or that a friend asks them for. */
  race: RaceSight | null;
}
/** Metres to the unit on the wire: 2 centimetres, so 655 metres away still fits. */
const UNIT = 50;

/** A packed message, and how many of each list were in it: the furthest do not always fit. */
export interface Packed {
  text: string;
  cars: number;
  bodies: number;
  walkers: number;
  rafts: number;
  oil: number;
}
/** A message while it is made, with what its pieces share: where this player is, and how much still fits. */
export class NearWriter extends Writer {
  /** Everything close to this player is measured from here. */
  x = 0;
  y = 0;
  readonly packed: Packed = { text: "", cars: 0, bodies: 0, walkers: 0, rafts: 0, oil: 0 };
  constructor(readonly most: number) {
    super();
  }
  spot(x: number, y: number) {
    this.i16((x - this.x) * UNIT);
    this.i16((y - this.y) * UNIT);
  }
  /** As many as fit below `upTo` bytes. */
  list<T>(all: readonly T[], upTo: number, write: (one: T) => void): number {
    const count = this.length;
    this.u16(0);
    let n = 0;
    for (const one of all) {
      const before = this.length;
      write(one);
      if (this.length > upTo) {
        this.back(before);
        break;
      }
      n++;
    }
    this.patch16(count, n);
    return n;
  }
}

/** A message while it is read. The same pieces in the same order, and each fills in what it is about. */
export class NearReader extends Reader {
  /** Where this player is. Everything close to them is measured from here. */
  x = 0;
  y = 0;
  spot(): [number, number] {
    return [this.x + this.i16() / UNIT, this.y + this.i16() / UNIT];
  }
  list<T>(read: () => T): T[] {
    return Array.from({ length: this.u16() }, read);
  }
}

/**
 * One stretch of the message: its bytes, and the same ones back. `K`: what it is about, by its names in `Near`. A page that somebody
 * still has open reads those bytes too, so they never change.
 */
export interface Packs<K extends keyof Near = never> {
  pack(w: NearWriter, near: Pick<Near, K>): void;
  /** Fills in all of its names. */
  read(r: NearReader, near: Pick<Near, K>): void;
}
