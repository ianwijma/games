/** What a drawing of a public building is made of: its floors, its signs, and who goes round in it. */
import type { Item } from "../people/folk";
import type { Hours, Pose } from "./duty";
import type { JobName } from "./jobs";
import type { Goods, ShopKind, ThingName } from "./kind";
import type { Plan } from "./plan";

/** A direction on a drawing. */
export type Way = "^" | "v" | "<" | ">";
/** A stop of a round on the drawing: line and column, which way they look, what they do and for how many seconds. */
export type StopMark = readonly [
  line: number,
  column: number,
  way: Way,
  pose: Pose,
  secs: number,
  item?: Item,
];
export interface Job {
  who: JobName;
  stops: readonly StopMark[];
  /** The hours they are there. Always, when it is left out. */
  when?: readonly Hours[];
  /** Seconds of a round in which every stop has its own second: see `Round`. */
  clock?: number;
  item?: Item;
  pace?: number;
  /** Where they come from when their hours begin: a spot of the drawing, too. The stairs, when it is left out. */
  from?: "front" | readonly [line: number, column: number];
  /** Whoever walks in on them gets a long look first, hands in the air (row 319). */
  stares?: true;
}
/** What a room is for, as the colour of its floor. */
export type Zone =
  | ("public" | "police" | "prison" | "tiled" | "soft" | "dark" | "yard")
  | ("ward" | "surgery" | "cold" | "warm");
export type RoomMark = readonly [line: number, column: number, name: string, zone: Zone];
/** A line on the floor to follow, so many metres wide, from spot to spot on the drawing. */
export type LaneMark = readonly [
  colour: "red" | "green" | "blue",
  wide: number,
  ...spots: (readonly [line: number, column: number])[],
];
export interface FloorPlan {
  plan: Plan;
  rooms: readonly RoomMark[];
  jobs: readonly Job[];
  lanes?: readonly LaneMark[];
  /** Under the ground. */
  below?: boolean;
}

/** What a sign of the drawing stands for. */
export interface Sign {
  thing: ThingName;
  /** Which way its front looks. Without it, away from the wall it stands against. */
  look?: Way;
  /** Metres deep, when that is less than its place: then it stands at its back. */
  slim?: number;
  /** Every line is one of its own. */
  flat?: boolean;
  /** A long one is made of pieces of about so many signs. */
  every?: number;
  /** Looks the same from the front and the back, and its right end is always at the right of the drawing. */
  along?: boolean;
  /** Its back is one of its short ends: the head of a bed. */
  ends?: boolean;
  /** One colour out of those of the building. */
  tone?: number;
}
/** Everything that belongs to one kind of building. */
export interface Kit {
  kind: ShopKind;
  signs: Readonly<Record<string, Sign>>;
  /** Signs with a yellow line on the floor before them, and those with a white one on both sides. */
  lines?: { before?: string; beside?: string };
  /** Where a player can lie: in a bed to wake up in, or in one to be patched up in, and the desks that send you there. */
  beds?: { wake: string; mend: string; desks: string };
  /** Where a sign means something a bit different, by the name of the room. */
  inRoom: Readonly<Record<string, Readonly<Record<string, Partial<Sign>>>>>;
  /** What you can take from the things with these signs, by the name of the room. */
  racks: Readonly<Record<string, { signs: string; slogan: string; goods: Goods[] }>>;
}

export interface CivicPlan {
  id: string;
  what: "police" | "hospital" | "prison";
  /** Which building it is drawn for: see `map/designs.ts`. */
  design: string;
  name: string;
  slogan: string;
  sign: string;
  /**
   * How it stretches. Left out: it is drawn whole for its building, a space is outside, and every sign gets smaller or
   * bigger by the same.
   */
  stretch?: Stretch;
  /**
   * For one that is drawn whole: which columns are left out on every floor when its building is too narrow for all of it.
   * What is in there is gone, with who works there.
   */
  narrow?: readonly Strip[];
  /**
   * And which lines when it is not deep enough. That is not the same on every floor, but the stairs and the lift have to
   * stay above each other.
   */
  shallow?: readonly (readonly Strip[])[];
  /**
   * Its porch, when that is not on the drawing: it is put under it then. What is left of a building that is bigger lies dark,
   * behind it and on both sides.
   */
  porch?: Porch;
  kit: Kit;
  /**
   * Every flight of stairs: a line of the drawing it lies on, and the floor it goes up from. `column`: where it begins, when
   * the others on that line go somewhere else.
   */
  stairs: readonly { line: number; column?: number; from: number }[];
  /** The ground floor, those above it, and then what lies below it. */
  floors: readonly FloorPlan[];
}
/** The first and the last line or column of it. */
export type Strip = readonly [from: number, to: number];
/** From the left to the right, and how deep, in shares of the building: as in `map/designs.ts`. */
export interface Porch {
  x0: number;
  x1: number;
  deep: number;
}
export interface Stretch {
  /** The least and the most signs it can be wide and deep, without the porch. */
  wide: readonly [number, number];
  deep: readonly [number, number];
  /** Only this many lines from the back may change, and the front door is in the middle of this column. */
  behind: number;
  middle: number;
}
