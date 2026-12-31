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
import type { City } from "../map/types";
import type { Deal } from "../play/garage";
import type { Loose } from "../play/loose";
import type { Town } from "../play/town";
import type { World } from "../play/world";
import type { Unit } from "../shops/unit";
import type { UpId } from "../shops/upids";
import type { Body, Flow } from "../traffic/flow";
import type { Walker } from "../traffic/people";
import type { Visitor } from "./city";
import type { PageSystems } from "./pagesystems";
import type { PlayerLook, TownEvent } from "./wire/events";
import type { Near, NearReader, NearWriter } from "./wire/near";
import type { Report } from "./wire/report";

/**
 * The owner's device, as a feature sees it: the town with its rules, who plays, and the questions that a report asks before anybody
 * believes it. `LiveCity` is one. The rest of that is for the runtime.
 */
export interface Host {
  /** `events` goes to every page. `catchUp`: a car moves on by itself for as long as the news about it took. */
  readonly town: Town & {
    readonly events: TownEvent[];
    catchUp(car: Loose, seconds: number): void;
  };
  readonly flow: Flow;
  readonly city: City;
  readonly guests: ReadonlyMap<string, Visitor>;
  /** Seconds on the clock of the city, and how many ticks it runs. */
  readonly time: number;
  readonly ticks: number;

  // What somebody means. Null: there is no such thing, or not close to them.
  /** The loose car with this name. What is still parked or in the traffic comes loose. */
  find(v: Visitor, ref: string): Loose | null;
  body(name: string): Body | undefined;
  walker(v: Visitor, id: number): Walker | null;
  shopBy(at: { x: number; y: number }, shop: number): Unit | null;

  // Whether it can be true.
  armOf(v: Visitor): number;
  reachOf(v: Visitor): number;
  isInReach(v: Visitor, o: Visitor): boolean;
  isOut(v: Visitor, x: number, y: number): boolean;
  denOf(v: Visitor): Unit | null;

  // What a report does outside of the town. The rules of the round look at these lists after the step.
  /** All they have on them lies there now, in a bag. */
  empty(v: Visitor, at: { x: number; y: number }, lost: boolean): void;
  readonly robbed: { by: Visitor; key: string; most: boolean }[];
  readonly wishes: { by: string; id: UpId; step: number }[];
  readonly deals: { by: string; place: number; deal: Deal }[];
  readonly bought: number[];
  readonly tellers: string[];
  readonly dressed: ((id: string, looks: Omit<PlayerLook, "name">) => void) | null;
}

/** The page of a player, as a feature sees it: the town that this page shows, and the line to the owner's device. `Mirror` is one. */
export type PageHost = Town & {
  /** Those of the town, but as a page has them: with what it sends instead of doing, and what it knows. See `pagesystems.ts`. */
  readonly systems: PageSystems;
  /** Who plays on it. Null: they are not in the city yet. */
  readonly me: World | null;
  /** Gives the number of the report. */
  send(r: Report): number;
  /** What a car is called on the owner's device. */
  refTo(car: Loose): string;
  /** The number of the last report about money. News from before the town had that one is old. */
  paid: number;
};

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
