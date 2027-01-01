/**
 * What a feature may ask on the network, and what it adds to the message that every player gets 15 times a second: only types. The
 * features themselves are in the list in `parts.ts`.
 *
 * - **A part takes only types** from `visitor.ts`, `mirror.ts` and this file, and nothing from `wire.ts`: what it needs of the wire is in
 *   `wire/`. Those load the list, so a value would close a circle, and the guard is red. All that a part needs comes in as an argument.
 * - **Its bytes** are a `Packs`: that type is in `wire/near.ts`, beside the writer and the reader.
 * - **What a player does** goes up as a `Report`. That is no part: every report has one name and one handler, that gets the `Host`. What
 *   such a handler is: `handler.ts`.
 * - **What only happens once** is a `TownEvent`. That is no part either.
 */
import type { City } from "../map/types";
import type { Deal } from "../play/garage";
import type { Loose } from "../play/loose";
import type { Town } from "../play/town";
import type { Unit } from "../shops/unit";
import type { UpId } from "../shops/upids";
import type { Body } from "../traffic/body";
import type { Flow } from "../traffic/flow";
import type { Walker } from "../traffic/walker";
import type { Around } from "./around";
import type { PageSystems } from "./pagesystems";
import type { PageTown } from "./pagetown";
import type { Visitor } from "./visitor";
import type { PlayerLook, TownEvent } from "./wire/events";
import type { Near, Packs } from "./wire/near";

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

  // For what goes into a message.
  /** Who plays, in the order everybody counts them. */
  readonly seats: readonly string[];
  /** A number for something that moves, the same for as long as it is there. It gets one at the first question. */
  handleOf(o: object): number;
  /** The water out of the cars of players, in this tick. */
  readonly jets: Near["jets"];
  /** To work a spot out in, so nothing has to be made for that. It means nothing afterwards. */
  readonly spot: { x: number; y: number };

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
export type PageHost = PageTown &
  Itself & {
    /** Those of the town, but as a page has them: with what it sends instead of doing, and what it knows. See `pagesystems.ts`. */
    readonly systems: PageSystems;
  };
/**
 * What takes the news in on a page and is no system yet. **A feature that moves takes its own line out of here:** from then on its part says
 * `page.systems.races.hears(near.race)`.
 */
interface Itself {
  // The pieces in `mirror/`. Each gets its own news, and nothing else of the message.
  readonly gambling: {
    hears(table: Near["table"], ack: number): void;
    eyes: Near["watched"];
    shutFor: Near["barred"];
  };
  readonly finds: {
    hears(drops: Near["drops"], ack: number, hearing: Hearing): void;
    sacks: Near["bags"];
  };
  /** The hoses of the fire brigade, on the floor this player looks at. */
  lines: Near["hoses"];
  /** Buses somebody drove off with. */
  readonly flow: { absent: Near["missing"] };

  // The page itself: what moves on it, its reports, and who sits where. These stay. The first three are steps of its own: see `HEARS`.
  begins(near: Near): void;
  getsNumber(near: Near): void;
  sits(near: Near): void;
  hearsPlayer(near: Pick<Near, "ack" | "money" | "helped" | "jails" | "car" | "along">): void;
  readonly traffic: { hears(bodies: Near["bodies"], t: number): void };
  readonly street: { hears(walkers: Near["walkers"], t: number): void };
  hearsCars(cars: Near["cars"], t: number): void;
}

/** One message on a page, for as long as it is taken in: see `mirror/hearing.ts`. */
export interface Hearing {
  /** Seconds on the clock of the city when it left. */
  readonly t: number;
  /**
   * Where something is here that the message saw on the deck of a ship. How the ships lie is worked out once, at the first question, by the
   * numbers of the cars. So only a part behind `CARS` in the order of `HEARS` may ask.
   */
  onDeck<T extends { x: number; y: number; h?: number }>(o: T): T;
}

/**
 * All that one feature adds to the message. What `near` fills in travels through `pack` and `read`, and comes out at `hear`. Where it stands
 * in each of the three orders: `parts.ts`.
 *
 * `K`: what it is about, by its names in `Near`. `Also`: what it reads on the page that another part brought. Say it as seldom as you can:
 * those two features hang together from then on.
 *
 * Whoever needs more than these arguments adds one at the end. That changes no part that is there.
 */
export interface WirePart<K extends keyof Near = never, Also extends keyof Near = never>
  extends Packs<K>,
    TellPart<K, Also> {}
/**
 * The half of it that has no bytes: what is told, and what a page does with that. It is a part by itself when two features share a byte. Then
 * the bytes of both stand together in `wire/`, as a `Packs`, and each feature has one of these: the rafts and the oil, in `wire/afloat.ts`.
 */
export interface TellPart<K extends keyof Near = never, Also extends keyof Near = never> {
  /**
   * On the owner's device: fills in what this player has to know now, all of its names. `around` says what is close to them, and whether the
   * looks of something come along: see `around.ts`.
   *
   * It changes nothing in the town, but it is called once for each message and no more, because three things do count on:
   * - `host.handleOf` gives something its number at the first mention. Then the place in the order of `GATHERS` counts.
   * - `around.looks` takes one of the few places there are for looks.
   * - What a part keeps with the player for the next message, such as the turns of the rafts in `v.adrift`. That is of this player alone.
   */
  near(host: Host, v: Visitor, near: Pick<Near, K>, around: Around): void;
  /** On the page: what it does with that. Its place in the order of `HEARS` counts as soon as it looks at anything else of the page. */
  hear(page: PageHost, near: Readonly<Pick<Near, K | Also>>, hearing: Hearing): void;
}
