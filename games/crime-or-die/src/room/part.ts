/**
 * What a feature may ask on the network, and what it adds to the message that every player gets 15 times a second: only types. The
 * features themselves are in the list in `parts.ts`.
 *
 * - **A part takes only types** from `city.ts`, `mirror.ts`, `wire.ts` and this file. Those load the list, so a value would close a
 *   circle, and the guard is red. All that a part needs comes in as an argument.
 * - **What a player does** goes up as a `Report`. That is no part: every report has one name and one handler, in `hear` of `city.ts`.
 *   The handler gets the `Host`.
 * - **What only happens once** is a `TownEvent`. That is no part either.
 */
import type { Town } from "../play/town";
import type { LiveCity, Visitor } from "./city";
import type { Mirror } from "./mirror";
import type { Near, NearReader, NearWriter } from "./wire";

/**
 * The owner's device, as a feature sees it: the town with its rules, who plays, and the questions that a report asks before anybody
 * believes it. The rest of `LiveCity` is for the runtime.
 */
export type Host = Pick<
  LiveCity,
  // What there is, and its two clocks: that of the city, and how many ticks it runs.
  | ("town" | "flow" | "city" | "guests" | "time" | "ticks")
  // What somebody means: the loose car with this name, something in the traffic, somebody on the street, a shop close by.
  | ("find" | "body" | "walker" | "shopBy")
  // Whether it can be true: how far they reach, out of a window or not, and in which safehouse they are.
  | ("armOf" | "reachOf" | "isInReach" | "isOut" | "denOf")
  // What a report does outside of the town: a bag with all they had, and what the rules of the round look at after the step.
  | ("empty" | "robbed" | "wishes" | "deals" | "bought" | "tellers" | "dressed")
>;

/**
 * The page of a player, as a feature sees it: the town that this page shows, who plays on it, and the line to the owner's device.
 * `send` gives the number of the report. News from before the town had that one is old: for money that number goes in `paid`.
 */
export type PageHost = Town & Pick<Mirror, "me" | "flow" | "send" | "refTo" | "paid">;

/**
 * One stretch of the message: its bytes, and the same ones back. `K`: what it is about, by its names in `Near`. A page that somebody
 * still has open reads those bytes too, so they never change.
 */
export interface Packs<K extends keyof Near = never> {
  pack(w: NearWriter, near: Pick<Near, K>): void;
  /** Fills in all of its names. */
  read(r: NearReader, near: Pick<Near, K>): void;
}

/**
 * All that one feature adds to the message. What `near` fills in travels through `pack` and `read`, and comes out at `hear`.
 *
 * Whoever needs more than these arguments adds one at the end. That changes no part that is there.
 */
export interface WirePart<K extends keyof Near = never> extends Packs<K> {
  /** On the owner's device: fills in what this player has to know now. It only looks. */
  near(host: Host, v: Visitor, near: Pick<Near, K>): void;
  /** On the page: what it does with that. */
  hear(page: PageHost, near: Pick<Near, K>): void;
}
