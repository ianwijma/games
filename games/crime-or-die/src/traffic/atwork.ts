/** What is at work in the harbour, on building sites and in the quarry. `works.ts` says where it is. */

export type MachineName =
  | "crane"
  | "gantry"
  | "digger"
  | "conveyor"
  | "bucketwheel"
  | "goliath"
  | "gate"
  /** The yard crane that takes boxes from the tractors. The map does not know it. */
  | "strider";
export interface Machine {
  /** That of its spot, `spot:island:number`, so what is broken is gone here too. */
  key: string;
  what: MachineName;
  x: number;
  y: number;
  dx: number;
  dy: number;
  /** How deep it stands, in a quarry. */
  floor: number;
  /** The same dice as its picture has. */
  dice: number;
  /** Seconds its clock runs behind, for the cranes of the harbour. That of a tower crane, a digger and a bucket wheel runs ahead. */
  phase: number;
  /** For a harbour crane: it brings boxes from the ship, takes them there, or works alone. */
  job: "import" | "export" | "alone";
  /** Which tractors it works with, by the seed of their round. */
  seed: number;
  /** It has a grab for coal and ore, instead of a frame for boxes. */
  grab: boolean;
}
/** Where the hook of a crane is, and what hangs on it. */
export interface Hook {
  /** The way its arm looks, from 0 to a whole turn. Only for a tower crane. */
  turn: number;
  /** Metres out along the arm, and metres up. */
  out: number;
  high: number;
  /** The dice of what it carries, or null. */
  load: number | null;
}

export type CrewName =
  | "lasher"
  | "docker"
  | "checker"
  | "foreman"
  | "welder"
  | "builder"
  | "sweeper"
  | "guard";
export interface CrewMember {
  id: number;
  who: CrewName;
  x: number;
  y: number;
  dx: number;
  dy: number;
  floor: number;
  /** Only there by day. */
  day: boolean;
}

/** One vehicle that goes round, at one moment. */
export interface Hauler {
  id: string;
  vehicle: string;
  x: number;
  y: number;
  dx: number;
  dy: number;
  v: number;
  dice: number;
  /** What it pulls: where that is, and the dice of the box on it. */
  trailer: { x: number; y: number; dx: number; dy: number; load: number | null } | null;
  /** What it carries itself: a pallet on the forks. */
  load: boolean;
  h: number;
}
