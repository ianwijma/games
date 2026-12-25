/**
 * Who plays at which machine or table, and the purse of every casino. In a room only the town on the owner's device has a
 * real one of these: pages say what they want, and hear how it stands. So nobody can say themselves what they won. It also
 * knows who cheats, and what the people who work there saw of that. See docs/crime-or-die/casino.md. No screen.
 */
import { Blackjack } from "../casino/blackjack";
import { BoardGame, LATE } from "../casino/board";
import { Eyes, type Watched } from "../casino/eyes";
import { FREE, House, type Level, levelOf, type Stakes } from "../casino/house";
import { Poker } from "../casino/poker";
import { dealersOf, type GameName, type Place, placesOf } from "../casino/seats";
import { Slots } from "../casino/slots";
import type { Game, TableView } from "../casino/table";
import { STEP } from "../drive/car";
import { hashText, Rng } from "../map/index";
import { stallAt } from "../shops/mall";
import { stuffKey } from "../shops/pieces";
import { inUnit, onMapOf, type Unit } from "../shops/units";
import { isHall } from "./company";
import type { Guest, Town } from "./town";

const GAMES: Record<GameName, (house: House, rng: Rng) => Game> = {
  slots: (house, rng) => new Slots(house, rng),
  blackjack: (house, rng) => new Blackjack(house, rng),
  roulette: (house, rng) => new BoardGame("roulette", house, rng),
  moneywheel: (house, rng) => new BoardGame("moneywheel", house, rng),
  dice: (house, rng) => new BoardGame("dice", house, rng),
  baccarat: (house, rng) => new BoardGame("baccarat", house, rng),
  craps: (house, rng) => new BoardGame("craps", house, rng),
  race: (house, rng) => new BoardGame("race", house, rng),
  poker: (house, rng) => new Poker(house, rng),
};
/** Metres to a stool from which somebody can sit down on it. A bit more than on their page: that can be ahead. */
const REACH = 6;
/** Seconds that a door stays shut for who was thrown out, when no new day comes to forget it. */
const BANNED = 900;
/** So many of its biggest bets fall out of a slot machine that breaks. */
const SPILLS = 4;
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
  /** What a day asks for: the purses follow from it. */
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

  /** The purse of this one, as it is now. */
  houseOf(shop: Unit, level: Level): House {
    const old = this.houses.get(shop.key);
    if (old) return old;
    const own = new House(level, this.stakes, this.left.get(shop.key));
    this.houses.set(shop.key, own);
    this.left.delete(shop.key);
    return own;
  }
  /** Purses out of a save, until somebody plays there again. */
  private readonly left = new Map<string, number>();
  private gameOf({ unit, place }: Pick<Sits, "unit" | "place">, house: House): Game {
    const key = `${unit.key}#${place.n}`;
    const old = this.games.get(key);
    if (old) return old;
    // Every table has dice of its own, so nobody changes the luck of somebody else.
    const own = GAMES[place.game](house, new Rng(this.secret, hashText(key), 71));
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
    const level = levelOf(shop);
    if (level === null || stands.taken.has(stuffKey(unit, unit, place.thing))) return false;
    if (this.bans.some((b) => b.who === nameOf(by) && b.shop === shop.key)) return false;
    const [x, y] = onMapOf(unit, at.a, at.b);
    if (Math.hypot(x - by.hero.x, y - by.hero.y) > REACH) return false;
    this.stand(by);
    const house = this.houseOf(shop, level);
    const game = this.gameOf({ unit, place }, house);
    game.sit(stool);
    this.seated.set(by, { unit, place, stool, shop, house, game, sum: 0, x, y });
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
    const cheats = what === LATE && s.game instanceof BoardGame && costs > 0;
    if (cheats && this.eyesOf(s.shop).does(nameOf(by), "late")) this.throwOut(by, s.unit, s.shop);
  }
  step() {
    for (const h of this.houses.values()) h.step(STEP);
    for (const e of this.eyes.values()) e.step(STEP);
    this.bans = this.bans.filter((b) => b.until > this.town.now);
    for (const who of this.town.guests) this.looksAt(who);
    if (this.seated.size === 0) return;
    for (const { game, shop } of this.seated.values()) {
      if ("blind" in game) game.blind = this.eyes.get(shop.key)?.blind ?? false;
    }
    for (const game of new Set([...this.seated.values()].map((s) => s.game))) {
      for (const { seat, much } of game.step(STEP)) {
        for (const [who, s] of this.seated) {
          if (s.game !== game || s.stool !== seat) continue;
          s.sum += much;
          who.earned(much, true);
          this.town.wins(who, much, s);
        }
      }
      // Once it lies open, everybody knows it.
      if ((game.secret ?? null) === null) this.coughs.delete(game);
    }
  }
  /** How it stands for who sits there. Null: they do not play. */
  view(by: Guest): TableView | null {
    const s = this.seated.get(by);
    if (!s) return null;
    const mates = [...this.seated].flatMap(([who, o]): [number, string][] =>
      who !== by && o.game === s.game ? [[o.stool, nameOf(who)]] : [],
    );
    const hint = this.coughs.get(s.game);
    const purse = Math.floor(s.house.purse);
    return { ...s.game.view(s.stool), purse, sum: s.sum, mates, ...(hint && { hint }) };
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
  /** The casino somebody is in, and behind which table they stand. */
  private visitOf(who: Guest): Visit | null {
    const { shop: door, hero } = who;
    if (!door || isHall(door)) return null;
    const { stands } = this.town;
    const unit = stands.unitOf(door, hero.x, hero.y);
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
    if (!visit) return;
    const { unit, shop } = visit;
    if (this.eyesOf(shop).blind) return;
    if (this.eyesOf(shop).scene(nameOf(by))) this.throwOut(by, unit, shop);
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
  /** Something with this name broke. A slot machine spits out what is in it: how many dollars that are. */
  broken(key: string, by: Guest): number {
    const visit = this.visitOf(by);
    if (!visit) return 0;
    const { unit } = visit;
    const { room } = this.town.stands.roomIn(unit);
    const place = placesOf(room).find((p) => stuffKey(unit, unit, p.thing) === key);
    if (place?.game !== "slots") return 0;
    const { thing } = place;
    const at = { a: (thing.a0 + thing.a1) / 2, b: (thing.b0 + thing.b1) / 2 };
    const shop = stallAt(room, at) ?? unit;
    const level = levelOf(shop);
    if (level === null) return 0;
    const house = this.houseOf(shop, level);
    return house.gives((house.pulls.at(-1) ?? 0) * SPILLS);
  }

  // --- A save ---

  /** The purses that are not full, and nothing else: a pull that turns is money already. */
  purses(): [shop: string, purse: number][] {
    const used = [...this.houses].filter(([, h]) => !h.fresh);
    return [...this.left, ...used.map(([k, h]): [string, number] => [k, Math.floor(h.purse)])];
  }
  load(all: readonly (readonly [shop: string, purse: number])[]) {
    for (const [key, purse] of all) this.left.set(key, purse);
  }
}
