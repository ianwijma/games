/**
 * For tests: a casino on paper. One room with only the machines and tables that a test puts there, guests with money, and a town that knows
 * nothing else. No city, so a whole evening takes a few milliseconds, and everybody stands exactly where a test wants them.
 */
import { bendAt } from "../../casino/baccarat";
import { timed } from "../../casino/dome";
import type { GameName } from "../../casino/games";
import { dealersOf, type Place, placesOf } from "../../casino/seats";
import type { TableView } from "../../casino/table";
import { handOf } from "../../casino/wheel";
import { STEP } from "../../drive/car";
import { hashText, type Rng } from "../../map/num";
import type { Drop } from "../../play/drop";
import type { Guest } from "../../play/guest";
import type { Town } from "../../play/town";
import { shopId } from "../../shops/company";
import type { ThingName } from "../../shops/kind";
import { SHOP_KINDS } from "../../shops/kinds";
import { stuffKey } from "../../shops/pieces";
import type { Room } from "../../shops/room";
import type { Placed, Turn } from "../../shops/spots";
import type { Unit } from "../../shops/unit";
import { onMapOf } from "../../shops/units";
import { Casinos } from "./rules";

/** One of each kind of house: from a back room to a grand casino, and where nobody watches you: a bright and a dark arcade, and a bar. */
export const HOUSES = {
  ...{ backroom: "foldsons", slothall: "lemons", casino: "fulllouse", grand: "embezzagio" },
  ...{ arcade: "tickettolie", dark: "tokeneffort", bar: "pints" },
} as const;
export type HouseName = keyof typeof HOUSES;
/** The number of its front door. */
export const DOOR = 500_000;
/** Metres from one thing to the next, and how big each is. */
const [APART, WIDE, DEEP] = [20, 2, 1] as const;
/** How a hand throws two dice: from where, how far aside, how fast, the seed, and how many milliseconds it takes. */
export const THROW = [0, 6, 7, 0.1, 240, 77632, 800] as const;

const kindOf = (id: string) => {
  const kind = SHOP_KINDS.find((k) => k.id === id);
  if (!kind) throw new Error(`There is no shop like ${id}`);
  return kind;
};
const unitOf = (key: string, id: string, more: Partial<Unit> = {}) =>
  ({
    ...{ key, kind: kindOf(id), title: { name: id, sign: id }, seed: 1, face: "front" },
    ...{ x: 0, y: 0, ux: 1, uy: 0, wide: 400, deep: 60, ...more },
  }) as unknown as Unit;

/** The dollars that somebody could put down there, as far as their page says it. */
function sumsOf(view: TableView): number[] {
  const {
    chips = [],
    prices = [],
    price,
    first,
    again,
  } = view as {
    chips?: readonly number[];
    prices?: readonly number[];
    price?: number;
    first?: unknown;
    again?: unknown;
  };
  const steps = typeof first === "number" ? [1, 2, 4, 8].map((k) => k * first) : [];
  const same = typeof again === "number" ? [again] : [];
  return [0, ...chips, ...prices, ...steps, ...same, ...(price === undefined ? [] : [price])];
}
/**
 * Something that somebody asks for at any game, by chance: often what a page asks for, and sometimes what makes no sense at all, because
 * whoever sends it can send anything. It knows no game by its name, so it can play a new one too.
 */
export function anything(view: TableView, rng: Rng): [what: number, much: number] {
  const sums = sumsOf(view);
  const much = sums[rng.int(sums.length)] ?? 0;
  const { bend } = view as { bend?: { id: number } | null };
  // Where a dome counts its dice, half of the taps are for those that lie there now.
  const now = "opened" in view ? timed(0, view) : 0;
  const all = [
    // The first field of a table, a card for the machine or chips for the cards, and that they are ready.
    ...[() => 10, () => 10, () => 0, () => 1, () => 1, () => 2],
    ...[() => rng.int(9), () => rng.int(9), () => 10 + rng.int(13), () => 40 + rng.int(32)],
    // At the race everything has a 7 at its end, and for points they come two digits at a time.
    ...[() => 7 + 8 * rng.int(15), () => 100 + rng.int(100), () => rng.int(256)],
    ...(bend ? [() => bendAt(bend.id, 0), () => bendAt(bend.id, 0)] : []),
    ...(now > 0 ? [() => now + rng.int(9), () => now + 40 + rng.int(30)] : []),
  ];
  const what = all[rng.int(all.length)] as () => number;
  return [what(), much];
}

/** Somebody with so much in their pocket. `carries`: they can use what they find. */
export class PaperGuest {
  readonly hero = { x: 0, y: 0, h: 0, down: 0 };
  shop = DOOR;
  carries = true;
  readonly found: Drop[] = [];
  /** All that came in, and whether it counts as earned by them. And all that went out. */
  readonly earns: [much: number, found: boolean][] = [];
  readonly spent: number[] = [];
  constructor(
    readonly id: string,
    public cash: number,
  ) {}
  earned(much: number, found = false) {
    this.earns.push([much, found]);
    this.cash += much;
  }
  spends(much: number) {
    this.spent.push(much);
    this.cash -= much;
  }
  takes(drop: Drop): boolean {
    if (this.carries) this.found.push(drop);
    return this.carries;
  }
  /** The same one, as the town sees them. */
  get self(): Guest {
    return this as unknown as Guest;
  }
}

/** How such a house is, when a test does not take the usual one. */
export interface How {
  /** It is a shop in a mall. */
  mall?: boolean;
  /** Which way all that stands there looks. */
  turn?: Turn;
  /** What the dice of the town begin with. */
  secret?: number;
  /** Metres from the middle of one thing to the next. */
  apart?: number;
}

export class PaperHouse {
  /** The room somebody walks into. In a mall that is a whole floor, and the casino one of the shops on it. */
  readonly unit: Unit;
  readonly shop: Unit;
  readonly room: Room;
  readonly casinos: Casinos;
  /** Whom the town saw win what, in its order. */
  readonly wins: [who: string, much: number][] = [];
  readonly taken = new Set<string>();
  readonly guests: PaperGuest[] = [];
  /** The number that the page of somebody in there has for it. `DOOR` is the same door. */
  readonly door: number;
  readonly town: Pick<Town, "now" | "stands">;

  /** `things`: what stands there, next to each other. */
  constructor(
    house: HouseName,
    things: readonly ThingName[],
    { mall = false, turn = 0, secret = 7919, apart = APART }: How = {},
  ) {
    const kind = HOUSES[house];
    this.shop = unitOf("0:1:0", kind);
    this.unit = mall ? unitOf("0:1:mall", kind, { mall: { level: 0 } as Unit["mall"] }) : this.shop;
    const placed = things.map((thing, k): Placed => {
      const [a, b] = [(k + 1) * apart, 30];
      const [w, d] = turn % 2 === 0 ? [WIDE, DEEP] : [DEEP, WIDE];
      const at = { a0: a - w / 2, a1: a + w / 2, b0: b - d / 2, b1: b + d / 2 };
      return { thing, turn, high: 1, dice: 0, tone: undefined, behind: false, ...at };
    });
    const rect = { a0: 0, a1: 400, b0: 0, b1: 60 };
    const halls = { stalls: [{ unit: this.shop, rect }] };
    this.room = { things: placed, ...(mall && { halls }) } as unknown as Room;
    this.door = shopId(hashText(this.unit.key));
    const { room, unit, guests, taken, wins, door: own } = this;
    const stands = {
      ...{ taken, roomIn: () => ({ room }) },
      unitOf: (door: number) => (door === DOOR || door === own ? unit : undefined),
    };
    const won = (who: PaperGuest, much: number) => void wins.push([who.id, much]);
    this.town = { now: 0, guests, stands, wins: won } as unknown as Town;
    this.casinos = new Casinos(this.town as Town);
    this.casinos.secret = secret;
  }

  /** Somebody comes in, and stands where there is nothing. */
  comes(id: string, cash = 100_000): PaperGuest {
    const own = new PaperGuest(id, cash);
    this.guests.push(own);
    this.walks(own, { a: 5, b: 3 });
    return own;
  }
  walks(who: PaperGuest, at: { a: number; b: number }) {
    [who.hero.x, who.hero.y] = onMapOf(this.unit, at.a, at.b);
  }
  /** The first one for this game, or the one after so many others. */
  placeOf(game: GameName, after = 0): Place {
    const place = placesOf(this.room).filter((p) => p.game === game)[after];
    if (!place) throw new Error(`There is no ${game}`);
    return place;
  }
  /** How the town calls what stands there, once it is broken. */
  keyOf = ({ thing }: Place): string => stuffKey(this.unit, this.unit, thing);

  /** They walk to that stool and sit down. */
  sits(who: PaperGuest, place: Place, stool = 0): boolean {
    const at = place.stools[stool];
    if (at) this.walks(who, at);
    return this.casinos.sit(who.self, this.unit, place.n, stool);
  }
  /** They walk to where the dealer of this table stands, and so many metres further. */
  peeks(who: PaperGuest, place: Place, aside = 0) {
    const at = dealersOf(this.room).find((d) => d.place.n === place.n);
    if (!at) throw new Error(`Nobody works at the ${place.game}`);
    this.walks(who, { a: at.a + aside, b: at.b });
  }
  /** What they want at their table. Gives what it cost them. */
  asks(who: PaperGuest, what: number, much = 0): number {
    const { cash } = who;
    this.casinos.ask(who.self, what, much);
    return cash - who.cash;
  }
  view<G extends GameName>(who: PaperGuest): Extract<TableView, { game: G }> {
    const view = this.casinos.view(who.self);
    if (!view) throw new Error(`${who.id} does not play`);
    return view as Extract<TableView, { game: G }>;
  }
  step() {
    this.town.now += STEP;
    this.casinos.step();
  }
  run(seconds: number) {
    for (let t = 0; t < seconds - 1e-9; t += STEP) this.step();
  }
  /** Until this is so. */
  until(what: string, is: () => boolean, most = 60) {
    for (let t = 0; t < most && !is(); t += STEP) this.step();
    if (!is()) throw new Error(`Never: ${what}`);
  }
  /** So many times one of them does something by chance, a third of a second after each other. `sees`: after each of those. */
  evening(all: readonly PaperGuest[], times: number, rng: Rng, sees: () => void = () => {}) {
    for (let k = 0; k < times; k++) {
      const who = all[rng.int(all.length)] as PaperGuest;
      const view = this.casinos.view(who.self);
      if (view) {
        this.asks(who, ...anything(view, rng));
        if ("hangs" in view) this.casinos.throws(who.self, view.n + 1, handOf(1.2, view.hangs));
        if ("thrown" in view) this.casinos.throws(who.self, view.thrown + 1, THROW);
      }
      this.run(1 / 3);
      sees();
    }
  }
  /** Something bangs in there, so everybody who works there looks at that. */
  scene(by: PaperGuest) {
    this.casinos.scene(by.self);
    this.step();
  }
}
