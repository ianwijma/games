/**
 * What every device knows of a round, and what somebody can ask of it: only types. The game itself is `game.ts`.
 *
 * They are apart because what a feature brings for a round knows them, and `game.ts` loads those features: see `roundpart.ts`.
 */
import type { Wanted } from "../features/dealers/types";
import type { HitList } from "../features/hitlist/types";
import type { Asked, JobBoard, JobId } from "../features/jobs/types";
import type { Carry } from "../people/arms";
import type { Garage } from "../play/garage";
import type { Strength } from "../play/law";
import type { Run } from "../play/run";
import type { Breaks } from "../shops/pieces";
import type { PathNews } from "./pathnews";
import type { Took } from "./saved";
import type { Mood, PlayerLook, Whereabouts } from "./wire/events";

/**
 * What features keep in the head, each under a name of its own. A new one is a line here, and a part in the list of `roundparts.ts`: the
 * compiler says there which one has none.
 */
export interface HeadParts {
  /** The job that some of them do together. A save only keeps which ones there were: after a reload nobody is in one. */
  jobs: JobBoard;
  /** The cars that the team bought. Who roams free has them together too (rows 400 and 401). */
  garage: Garage;
  /** The cars that somebody wants today (row 135). */
  wanted: Wanted;
  /** Three jobs of today for everybody, by player (row 50). Also of who left, so coming back does not give you others. */
  hits: Record<string, HitList>;
}

/** What every device knows, and what the relay keeps: small, because it goes out four times a second. */
export interface Head extends Mood, Whereabouts, HeadParts {
  /** Friendly fire: what players do to each other hurts. */
  friendly: boolean;
  /** Minutes that the room waits for an owner whose connection is gone (rows 52 and 84). One of `WAITS`. */
  wait: number;
  /** How strong the police are. It belongs to the world, so a saved game keeps it (row 323). */
  police: Strength;
  /** How many bullets everybody can carry. It belongs to the world too (row 336). */
  ammo: Carry;
  /** What of a building a car can go through. The same (row 375). */
  breaks: Breaks;
  /** The days and the quota. Null: they roam free. A saved game keeps its mode (row 290). */
  run: Run | null;
  /** The release this world came from, when that was another one: the screen says so once. Not in a save. */
  madeIn?: string;
  players: Record<string, PlayerLook & { money: number }>;
}
/**
 * The small things that are gone, as this device knows them. It begins as a new list when this device was
 * away, or when the owner's device went on from a save.
 */
export interface Gone {
  list: readonly Took[];
  /** Everything that was gone when this list began is in it. */
  whole: boolean;
  /** What changed on the lands beside the city, close to this player: see `pathnews.ts`. A new list when what was known before does not count. */
  paths: readonly PathNews[];
}
/**
 * - friendly: the owner puts friendly fire on or off during the round (row 48).
 * - wait: the owner says how many minutes the others wait when their connection is gone (row 52).
 * - ready: somebody wants to end the day, or is ready for the next one (rows 84 and 113). Or takes that back.
 * - go: the owner begins the next day without who is not ready (row 84).
 * - pick: at which safehouse somebody wants the day to begin (row 55).
 * - job: what somebody wants with this job of the group, see `ASKED`.
 */
export type Action =
  | { type: "friendly" | "ready"; on: boolean }
  | { type: "job"; id: JobId; what: Asked }
  | { type: "go" }
  | { type: "wait"; minutes: number }
  | { type: "pick"; place: number };
