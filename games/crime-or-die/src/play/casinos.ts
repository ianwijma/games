/**
 * Who plays at which machine or table, and the purse of every casino. In a room only the town on the owner's device has a
 * real one of these: pages say what they want, and hear how it stands. So nobody can say themselves what they won. See
 * docs/crime-or-die/casino.md. No screen.
 */
import { Blackjack } from "../casino/blackjack";
import { BoardGame } from "../casino/board";
import { FREE, House, type Level, levelOf, type Stakes } from "../casino/house";
import { Poker } from "../casino/poker";
import { type GameName, type Place, placesOf } from "../casino/seats";
import { Slots } from "../casino/slots";
import type { Game, TableView } from "../casino/table";
import { STEP } from "../drive/car";
import { hashText, Rng } from "../map/index";
import { stallAt } from "../shops/mall";
import { stuffKey } from "../shops/pieces";
import { onMapOf, type Unit } from "../shops/units";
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
/** Where they sit: in which shop or on which floor, at which thing in it, and on which stool. */
export interface Sits {
  unit: Unit;
  place: Place;
  stool: number;
}
interface Seated extends Sits {
  house: House;
  game: Game;
  /** Won minus lost since they sat down. */
  sum: number;
  /** Where that is on the map, for the money that flies up. */
  x: number;
  y: number;
}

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
  private gameOf({ unit, place }: Sits, house: House): Game {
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
    const [x, y] = onMapOf(unit, at.a, at.b);
    if (Math.hypot(x - by.hero.x, y - by.hero.y) > REACH) return false;
    this.stand(by);
    const sits: Sits = { unit, place, stool };
    const house = this.houseOf(shop, level);
    const game = this.gameOf(sits, house);
    game.sit(stool);
    this.seated.set(by, { ...sits, house, game, sum: 0, x, y });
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
  }
  step() {
    for (const h of this.houses.values()) h.step(STEP);
    if (this.seated.size === 0) return;
    for (const game of new Set([...this.seated.values()].map((s) => s.game))) {
      for (const { seat, much } of game.step(STEP)) {
        for (const [who, s] of this.seated) {
          if (s.game !== game || s.stool !== seat) continue;
          s.sum += much;
          who.earned(much, true);
          this.town.wins(who, much, s);
        }
      }
    }
  }
  /** How it stands for who sits there. Null: they do not play. */
  view(by: Guest): TableView | null {
    const s = this.seated.get(by);
    if (!s) return null;
    const mates = [...this.seated].flatMap(([who, o]): [number, string][] =>
      who !== by && o.game === s.game ? [[o.stool, who.id ?? ""]] : [],
    );
    return { ...s.game.view(s.stool), purse: Math.floor(s.house.purse), sum: s.sum, mates };
  }
  /** What is theirs and still turns, for a save. */
  owed(by: Guest): number {
    const s = this.seated.get(by);
    return s?.game.owed(s.stool) ?? 0;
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
