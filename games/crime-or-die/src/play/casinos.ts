/**
 * Who plays at which machine or table, in every casino of a town. In a room only the town on the owner's device has a
 * real one of these: pages say what they want, and hear how it stands. So nobody can say themselves what they won. It also
 * knows who cheats, and what the people who work there saw of that. See docs/crime-or-die/casino.md. No screen.
 */
import { BaccaratGame } from "../casino/baccarat";
import type { Way as BaccaratWay } from "../casino/baccaratview";
import { Blackjack } from "../casino/blackjack";
import { BoardGame, LATE } from "../casino/board";
import { Bonk } from "../casino/bonk";
import { Brakes, machineOf } from "../casino/brakes";
import { Cans } from "../casino/cans";
import { Claw, type ClawName } from "../casino/claw";
import { Crooks } from "../casino/crooks";
import type { Way } from "../casino/crooksview";
import { DiceGame, type Way as DiceWay } from "../casino/dice";
import type { DomeWay } from "../casino/dome";
import { Liar } from "../casino/domeliar";
import { OpenUp } from "../casino/domeopen";
import { Streak } from "../casino/domestreak";
import { Eyes, type Watched } from "../casino/eyes";
import type { Game as AnyGame } from "../casino/game";
import type { GameName } from "../casino/games";
import { FREE, House, type Level, levelAt, levelOf, type Stakes } from "../casino/house";
import { Poker } from "../casino/poker";
import { prizeOf } from "../casino/prizes";
import { Pusher, WORTH } from "../casino/pusher";
import { dealersOf, type Place, placesOf } from "../casino/seats";
import { Slots } from "../casino/slots";
import type { TableView } from "../casino/table";
import { WheelTable, type WheelWay } from "../casino/wheel";
import { FiveColours } from "../casino/wheelcolours";
import { StayOn } from "../casino/wheelstay";
import { STEP } from "../drive/car";
import { hashText, Rng } from "../map/num";
import { isHall } from "../shops/company";
import { stallAt } from "../shops/mall";
import { stuffKey } from "../shops/pieces";
import type { Placed } from "../shops/spots";
import type { Unit } from "../shops/unit";
import { inUnit, onMapOf } from "../shops/units";
import type { Guest } from "./guest";
import type { Day } from "./theday";
import type { Town } from "./town";

/** One of all of them. */
type Game = AnyGame<TableView>;
/** In these arcades nobody asks who filled the machines. */
const DARK = "joystickup confess tokeneffort evidencecrane".split(" ");
/** What falls out of the machines of an arcade. */
const bagOf = ({ kind }: Unit) => (DARK.includes(kind.id) ? "shady" : "bright");
/** What is in a claw machine: that depends on the machine, and on the arcade. */
function clawOf(shop: Unit, { thing }: Placed): ClawName {
  if (thing === "giantclaw") return "giant";
  return thing === "evidence" ? "evidence" : bagOf(shop);
}
/** The way to play with two dice there: a real cloth where people come for it, and in a back room only your nerves. */
export const diceIn = (shop: Pick<Unit, "kind" | "mall">): DiceWay =>
  (levelOf(shop) ?? 0) >= 1 ? "number" : "jump";
/** The way to play with three dice under a dome there, from a back room to a grand casino. */
export const domeIn = (shop: Pick<Unit, "kind" | "mall">): DomeWay =>
  (["liar", "streak", "open", "open"] as const)[levelOf(shop) ?? 0];
const DOMES = { liar: Liar, streak: Streak, open: OpenUp } as const;
/** And with cards that you bend open: in a real casino slowly and for a price, and where nobody asks you are the bank yourself. */
export const baccaratIn = (shop: Pick<Unit, "kind" | "mall">): BaccaratWay =>
  (levelOf(shop) ?? 0) >= 2 ? "squeeze" : "bank";
/** And at the money wheel: in a real casino you stay on for more, and elsewhere you bet on a colour. */
export const wheelIn = (shop: Pick<Unit, "kind" | "mall">): WheelWay =>
  (levelOf(shop) ?? 0) >= 2 ? "stay" : "colours";
/** Every kind of house has its own way to race. In a real casino you jump over, and where nobody asks you throw bananas. */
export function wayIn(shop: Pick<Unit, "kind" | "mall">): Way {
  const level = levelOf(shop);
  if (level === null) return DARK.includes(shop.kind.id) ? "tricks" : "jump";
  return level >= 2 ? "jump" : "tricks";
}
const GAMES: Record<GameName, (house: House, rng: Rng, shop: Unit, thing: Placed) => Game> = {
  claw: (_, rng, shop, thing) => new Claw(clawOf(shop, thing), rng),
  pusher: (house, rng, shop) => {
    const big = DARK.includes(shop.kind.id) ? "darkfull" : "full";
    if (levelOf(shop) === null) {
      return new Pusher({ machine: "coins", price: WORTH, big, house: null }, rng);
    }
    return new Pusher({ machine: "chips", price: house.push, big, house }, rng);
  },
  cans: (_, rng, shop, { thing }) =>
    new Cans(thing === "gunbooth" ? "gunbooth" : "lightgun", bagOf(shop), rng),
  bonk: (_, rng, shop) => new Bonk(bagOf(shop), rng),
  brakes: (_, rng, __, { thing }) => new Brakes(machineOf(thing), rng),
  slots: (house, rng, shop) => new Slots(house, rng, levelAt(shop) ?? 0),
  blackjack: (house, rng) => new Blackjack(house, rng),
  roulette: (house, rng) => new BoardGame(house, rng),
  moneywheel: (house, rng, shop) =>
    wheelIn(shop) === "colours"
      ? new FiveColours(house, rng)
      : new StayOn(house, rng, levelOf(shop) === 3 ? "grand" : "casino"),
  dice: (house, rng, shop) => new DOMES[domeIn(shop)](house, rng),
  baccarat: (house, rng, shop) => new BaccaratGame(baccaratIn(shop), house, rng),
  craps: (house, rng, shop) => new DiceGame(diceIn(shop), house, rng),
  race: (house, rng, shop) => new Crooks(wayIn(shop), house, rng),
  poker: (house, rng, shop) => new Poker(house, rng, levelOf(shop) ?? 0),
};
/** Metres to a stool from which somebody can sit down on it. A bit more than on their page: that can be ahead. */
const REACH = 6;
/** Seconds that a door stays shut for who was thrown out, when no new day comes to forget it. */
const BANNED = 900;
/** Metres from where a dealer stands, within which somebody sees what they see. */
const BEHIND = 1.15;
/** Where they sit: in which shop or on which floor, at which thing in it, and on which stool. */
export interface Sits {
  unit: Unit;
  place: Place;
  stool: number;
}
interface Seated extends Sits {
  /** The casino itself: in a mall it is one of many shops on a floor. */
  shop: Unit;
  house: House;
  game: Game;
  /** Won minus lost since they sat down. */
  sum: number;
  /** What came out last they could not carry: somebody bought it from them. */
  sold: boolean;
  /** Where that is on the map, for the money that flies up. */
  x: number;
  y: number;
}
/** Somebody in a casino, on their feet or not, and behind which table they stand. */
interface Visit {
  unit: Unit;
  shop: Unit;
  behind: Place | null;
}
interface Ban {
  who: string;
  /** The casino, and the number of the door that stays shut: 0 for one in a mall. */
  shop: string;
  door: number;
  until: number;
}
const nameOf = (who: Guest): string => who.id ?? "";

export class Casinos {
  /** What a day asks for: the chips and the safes follow from it. */
  stakes: Stakes = FREE;
  /**
   * What all the dice in here begin with. The seed of a city can be typed by anybody, and this can not: whoever runs a room
   * throws it, or somebody could work out what comes next. 0: nobody threw it yet.
   */
  secret = 0;
  private readonly houses = new Map<string, House>();
  private readonly games = new Map<string, Game>();
  private readonly seated = new Map<Guest, Seated>();
  constructor(private readonly town: Town) {}

  /** Every city and every day has luck of its own. And what they can lose follows from the day, when there are any. */
  today({ quota, alone, throws }: Day) {
    if (this.secret === 0) this.secret = 1 + throws(0x7ffffffe);
    if (quota !== null) this.stakes = { all: quota, each: alone, free: false };
  }

  houseOf(shop: Unit, level: Level): House {
    const own = this.houses.get(shop.key) ?? new House(level, this.stakes);
    this.houses.set(shop.key, own);
    return own;
  }
  private gameOf({ unit, place }: Pick<Sits, "unit" | "place">, shop: Unit, house: House): Game {
    const key = `${unit.key}#${place.n}`;
    const old = this.games.get(key);
    if (old) return old;
    // Every table has dice of its own, so nobody changes the luck of somebody else.
    const rng = new Rng(this.secret, hashText(key), 71);
    const own = GAMES[place.game](house, rng, shop, place.thing);
    this.games.set(key, own);
    return own;
  }

  /** Whether they play somewhere. */
  has(by: Guest): boolean {
    return this.seated.has(by);
  }
  /** Whether somebody sits there. */
  taken(unit: Unit, place: number, stool: number, but: Guest | null = null): boolean {
    for (const [who, s] of this.seated) {
      if (who !== but && s.unit.key === unit.key && s.place.n === place && s.stool === stool) {
        return true;
      }
    }
    return false;
  }
  /** Somebody sits down. False: they cannot, because it is taken or this is nothing to play at. */
  sit(by: Guest, unit: Unit, n: number, stool: number): boolean {
    const { stands } = this.town;
    const { room } = stands.roomIn(unit);
    const place = placesOf(room).find((p) => p.n === n);
    const at = place?.stools[stool];
    if (!place || !at || this.taken(unit, n, stool, by)) return false;
    // In a mall it is one of many shops on a floor.
    const shop = stallAt(room, at) ?? unit;
    const level = levelAt(shop);
    if (level === null || stands.taken.has(stuffKey(unit, unit, place.thing))) return false;
    if (this.bans.some((b) => b.who === nameOf(by) && b.shop === shop.key)) return false;
    const [x, y] = onMapOf(unit, at.a, at.b);
    if (Math.hypot(x - by.hero.x, y - by.hero.y) > REACH) return false;
    this.stand(by);
    const house = this.houseOf(shop, level);
    const game = this.gameOf({ unit, place }, shop, house);
    game.sit(stool, nameOf(by));
    this.seated.set(by, { unit, place, stool, shop, house, game, sum: 0, sold: false, x, y });
    return true;
  }
  /** They get up. What still turned for them they get now. */
  stand(by: Guest) {
    const s = this.seated.get(by);
    if (!s) return;
    this.seated.delete(by);
    const much = s.game.leave(s.stool);
    if (much > 0) by.earned(much, true);
  }
  /** A bet, a pull, another card. */
  ask(by: Guest, what: number, much: number) {
    const s = this.seated.get(by);
    if (!s || by.cash === undefined) return;
    const costs = s.game.ask(s.stool, what, much, Math.floor(by.cash));
    s.sum -= costs;
    // Less than nothing when they take their chips back.
    if (costs !== 0) by.spends?.(costs);
    const kinds = [BoardGame, DiceGame, OpenUp, BaccaratGame, WheelTable];
    const bets = kinds.some((kind) => s.game instanceof kind);
    // One chip too many, or their own bet back off a wheel that stands on red.
    const cheats = what === LATE && bets && costs !== 0;
    if (cheats && this.eyesOf(s.shop).does(nameOf(by), "late")) this.throwOut(by, s.unit, s.shop);
  }
  /** They let go of the dice, or of the wheel. */
  throws(by: Guest, n: number, hand: readonly number[]) {
    const s = this.seated.get(by);
    s?.game.throws?.(s.stool, n, hand);
  }
  step() {
    for (const e of this.eyes.values()) e.step(STEP);
    this.bans = this.bans.filter((b) => b.until > this.town.now);
    for (const who of this.town.guests) this.looksAt(who);
    if (this.seated.size === 0) return;
    for (const { game, shop } of this.seated.values()) {
      if ("blind" in game) game.blind = this.eyes.get(shop.key)?.blind ?? false;
    }
    for (const game of new Set([...this.seated.values()].map((s) => s.game))) {
      for (const { seat, much, prize } of game.step(STEP)) {
        for (const [who, s] of this.seated) {
          if (s.game !== game || s.stool !== seat) continue;
          this.pays(who, s, much + (prize === undefined ? 0 : this.handsOver(who, s, prize)));
        }
      }
      // Once it lies open, everybody knows it.
      if ((game.secret ?? null) === null) this.coughs.delete(game);
    }
  }
  private pays(who: Guest, s: Seated, much: number) {
    if (much <= 0) return;
    s.sum += much;
    who.earned(much, true);
    this.town.wins(who, much, s);
  }
  /** Something fell out of a machine. What they can use is theirs, and the rest somebody buys: for how many dollars. */
  private handsOver(who: Guest, s: Seated, prize: number): number {
    const { find, pays } = prizeOf(prize);
    const at = { x: s.x, y: s.y, h: who.hero.h, shop: who.shop };
    s.sold = !find || !who.takes({ id: 0, what: find, much: 0, from: "", ...at });
    s.game.became?.(s.stool, prize, s.sold);
    return s.sold ? pays : 0;
  }
  /** How it stands for who sits there. Null: they do not play. */
  view(by: Guest): TableView | null {
    const s = this.seated.get(by);
    if (!s) return null;
    const mates = [...this.seated].flatMap(([who, o]): [number, string][] =>
      who !== by && o.game === s.game ? [[o.stool, nameOf(who)]] : [],
    );
    const hint = this.coughs.get(s.game);
    const more = { ...(hint && { hint }), ...(s.sold && { sold: true }) };
    return { ...s.game.view(s.stool), sum: s.sum, mates, ...more };
  }
  /** What is theirs and still turns, for a save. */
  owed(by: Guest): number {
    const s = this.seated.get(by);
    return s?.game.owed(s.stool) ?? 0;
  }

  // --- Cheating, and what the people who work there see of it: see `casino/eyes.ts` ---

  private readonly eyes = new Map<string, Eyes>();
  /** Everybody who is in a casino now. */
  private readonly visits = new Map<Guest, Visit>();
  /** At which table somebody told which card is hidden. */
  private readonly coughs = new Map<Game, [who: string, card: number]>();
  private bans: Ban[] = [];
  private eyesOf(shop: Unit): Eyes {
    const own = this.eyes.get(shop.key) ?? new Eyes();
    this.eyes.set(shop.key, own);
    return own;
  }
  /** The shop or the floor somebody is in. */
  private roomOf({ shop: door, hero }: Guest): Unit | null {
    if (!door || isHall(door)) return null;
    return this.town.stands.unitOf(door, hero.x, hero.y) ?? null;
  }
  /** The casino somebody is in, and behind which table they stand. */
  private visitOf(who: Guest): Visit | null {
    const { hero } = who;
    const { stands } = this.town;
    const unit = this.roomOf(who);
    if (!unit) return null;
    const { room } = stands.roomIn(unit);
    const at = inUnit(unit, hero.x, hero.y);
    const shop = stallAt(room, at) ?? unit;
    if (levelOf(shop) === null) return null;
    if (this.seated.has(who) || hero.down > 0) return { unit, shop, behind: null };
    const far = (p: { a: number; b: number }) => Math.hypot(p.a - at.a, p.b - at.b);
    const [behind] = dealersOf(room)
      .filter((d) => far(d) < BEHIND && !stands.taken.has(stuffKey(unit, unit, d.place.thing)))
      .sort((p, q) => far(p) - far(q));
    return { unit, shop, behind: behind?.place ?? null };
  }
  /** One step of somebody in a casino, as those who work there see it. */
  private looksAt(who: Guest) {
    // Most of them are on the street, and that costs nothing.
    const visit = who.shop ? this.visitOf(who) : null;
    if (!visit) {
      this.visits.delete(who);
      return;
    }
    this.visits.set(who, visit);
    const { unit, shop, behind } = visit;
    if (!behind) return;
    const eyes = this.eyesOf(shop);
    const peeks = this.hidden(visit) !== null;
    const out = eyes.does(nameOf(who), "pit", STEP);
    if ((peeks && eyes.does(nameOf(who), "peek", STEP)) || out) this.throwOut(who, unit, shop);
  }
  /** The hidden card of the table they stand behind, as long as somebody plays there. */
  private hidden({ unit, behind }: Visit): { game: Game; card: number } | null {
    const game = behind && this.games.get(`${unit.key}#${behind.n}`);
    const card = game?.secret ?? null;
    if (!game || card === null) return null;
    return [...this.seated.values()].some((s) => s.game === game) ? { game, card } : null;
  }
  /** What this one sees in the casino they are in. Null: they are not in one. */
  watched(by: Guest): Watched | null {
    const visit = this.visits.get(by);
    if (!visit) return null;
    const eyes = this.eyes.get(visit.shop.key);
    const hidden = this.hidden(visit);
    const deals = visit.behind?.game === "blackjack";
    return {
      ...{ nerves: eyes?.nerves(nameOf(by)) ?? 0, blind: eyes?.blind ?? false },
      card: deals ? (hidden?.card ?? -1) : null,
      told: hidden !== null && this.coughs.has(hidden.game),
    };
  }
  /** Whoever stands behind the dealer tells the table which card is hidden. */
  cough(by: Guest) {
    const visit = this.visits.get(by);
    const hidden = visit && this.hidden(visit);
    if (!hidden || this.coughs.has(hidden.game)) return;
    const { unit, shop } = visit;
    this.coughs.set(hidden.game, [nameOf(by), hidden.card]);
    const eyes = this.eyesOf(shop);
    for (const [who, s] of [...this.seated]) {
      const heard = s.game === hidden.game && eyes.does(nameOf(who), "hears");
      if (heard) this.throwOut(who, s.unit, s.shop);
    }
    if (eyes.does(nameOf(by), "cough")) this.throwOut(by, unit, shop);
  }
  /** Somebody goes down in there, or it bangs, and everybody looks at that. */
  scene(by: Guest) {
    const visit = this.visitOf(by);
    if (visit) this.eyesOf(visit.shop).scene();
  }
  /** Out through the front door. What they had on a table stays there. */
  private throwOut(who: Guest, unit: Unit, shop: Unit) {
    const s = this.seated.get(who);
    if (s) {
      this.seated.delete(who);
      s.house.gets(s.game.leave(s.stool));
    }
    this.eyesOf(shop).forget(nameOf(who));
    const until = this.town.now + (this.stakes.free ? BANNED : Number.POSITIVE_INFINITY);
    const door = unit.mall ? 0 : who.shop;
    this.bans.push({ who: nameOf(who), shop: shop.key, door: door ?? 0, until });
  }
  /** Behind which doors they are not welcome any more. */
  barred(who: Guest): number[] {
    if (this.bans.length === 0) return [];
    return this.bans.flatMap((b) => (b.who === nameOf(who) && b.door > 0 ? [b.door] : []));
  }
  /** In other clothes nobody knows them any more (row 344). */
  forgets(who: Guest) {
    this.bans = this.bans.filter((b) => b.who !== nameOf(who));
    for (const e of this.eyes.values()) e.forget(nameOf(who));
  }
  /** Something with this name broke. A machine spits out what is in it: how many dollars that are. */
  broken(key: string, by: Guest): number {
    const unit = this.roomOf(by);
    if (!unit) return 0;
    const { room } = this.town.stands.roomIn(unit);
    const place = placesOf(room).find((p) => stuffKey(unit, unit, p.thing) === key);
    if (!place) return 0;
    const { thing } = place;
    const at = { a: (thing.a0 + thing.a1) / 2, b: (thing.b0 + thing.b1) / 2 };
    const shop = stallAt(room, at) ?? unit;
    const level = levelAt(shop);
    if (level === null) return 0;
    const house = this.houseOf(shop, level);
    if (place.game === "slots") return house.gives(house.spill);
    // Whoever plays at it does not have to: then nobody made it yet.
    const { worth = 0 } = this.gameOf({ unit, place }, shop, house);
    return worth;
  }
}
