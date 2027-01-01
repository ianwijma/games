/**
 * In a casino or an arcade: on a stool at a table or a machine, what they see from behind the dealer, and how they are thrown out. The
 * games themselves are in `casino/`. No screen.
 */
import { levelAt } from "../../casino/house";
import { besideStool, type Place, placesOf } from "../../casino/seats";
import type { TableView } from "../../casino/table";
import { STEP } from "../../drive/car";
import type { Friend } from "../../people/health";
import type { Indoors } from "../../play/indoors";
import { Part } from "../../play/part";
import type { Inside } from "../../shops/inside";
import { stuffKey } from "../../shops/pieces";
import type { Stand } from "../../shops/spots";
import { onMapOf } from "../../shops/units";
import type { Watched } from "./types";

/** How close to a stool to sit down, and seconds without any word from the machine before they get up again. */
const [STOOL, NOBODY] = [1.25, 3];
/** Metres per second with which somebody is thrown out of a casino, and for how many seconds they are told why. */
const [FLUNG, TOLD_WHY] = [7.5, 6];

export class Playing extends Part<Indoors> {
  /** The stool they sit on to play, and for how many seconds already. `idle`: how long nobody said that they sit there. */
  seat: { shop: Inside; place: Place; stool: number; t: number; idle: number } | null = null;
  /** Who sits where, and who is not welcome: see `casinos.ts`. On a page that one sends. */
  private get house() {
    return this.me.town.systems.casinos;
  }
  /** A free stool right beside them, and what they can play there. */
  gameHere(): { place: Place; stool: number } | null {
    const { inside, hero, town } = this.me;
    if (!inside || hero.down > 0) return null;
    if (this.me.seat || this.me.inBed || this.me.hoist || this.me.lifting) return null;
    const p = inside.toRoom(hero.x, hero.y);
    if (levelAt(inside.shopAt(p)) === null) return null;
    let [best, least] = [null as { place: Place; stool: number } | null, STOOL];
    for (const place of placesOf(inside.room)) {
      const { thing } = place;
      if (Math.abs(thing.a0 - p.a) > 6 || Math.abs(thing.b0 - p.b) > 6) continue;
      if (town.stands.taken.has(stuffKey(inside.unit, inside.unit, thing))) continue;
      for (const [stool, at] of place.stools.entries()) {
        const far = Math.hypot(at.a - p.a, at.b - p.b);
        if (far >= least) continue;
        const [x, y] = inside.toMap(at.a, at.b);
        const taken = (f: Friend) => f.shop === inside.id && Math.hypot(f.x - x, f.y - y) < 0.5;
        if (!this.me.friends.some(taken)) [best, least] = [{ place, stool }, far];
      }
    }
    return best;
  }
  /** Sits down there. */
  play(): boolean {
    const { inside } = this.me;
    const game = this.gameHere();
    if (!inside || !game) return false;
    this.me.seat = { shop: inside, ...game, t: 0, idle: 0 };
    const at = game.place.stools[game.stool] as Stand;
    this.house.sit(this.me.self, inside.unit, game.place.n, game.stool);
    inside.clear(at);
    this.playing();
    return true;
  }
  /** How it stands at their machine or their table. */
  get table(): TableView | null {
    return this.me.seat ? this.house.view(this.me.self) : null;
  }
  /** A bet, a pull, another card: what the numbers mean says the game. */
  bet(what: number, much: number): boolean {
    if (!this.me.seat || much > this.me.score) return false;
    this.house.ask(this.me.self, what, much);
    return true;
  }
  /** The two dice, out of their hand: throw `n` of this table. */
  throwDice(n: number, hand: readonly number[]) {
    if (this.me.seat) this.house.throws(this.me.self, n, hand);
  }
  /** On their feet again, beside the stool. */
  getUpFromTable(): boolean {
    const { seat, hero } = this.me;
    if (!seat) return false;
    const { shop, place, stool } = seat;
    this.leaveTable();
    const p = shop.push(besideStool(place.stools[stool] as Stand), 0.3);
    [hero.x, hero.y] = shop.toMap(p.a, p.b);
    return true;
  }
  /** They do not play any more, wherever they are now. */
  leaveTable() {
    if (!this.me.seat) return;
    this.me.seat = null;
    this.house.stand(this.me.self);
  }
  /** What they see of who works in here, and of a hidden card when they stand behind the dealer. */
  get watched(): Watched | null {
    return this.me.inside ? this.house.watched(this.me.self) : null;
  }
  /** They cough, so the table knows which card is hidden. */
  cough(): boolean {
    const { watched } = this.me;
    if (!watched || (watched.card ?? -1) < 0 || watched.told) return false;
    this.house.cough(this.me.self);
    this.me.town.flash("shout", this.me.hero.x, this.me.hero.y);
    return true;
  }
  /** When they were thrown out last. */
  private flung = Number.NEGATIVE_INFINITY;
  /** They were just thrown out for cheating. */
  get evicted(): boolean {
    return this.me.town.now - this.flung < TOLD_WHY;
  }
  /** Whoever cheated too much lands on the street, before the door they came in through. And until then they are stared at. */
  keepsOut() {
    const { inside } = this.me;
    if (!inside) return;
    if (this.house.barred(this.me.self).includes(inside.id)) {
      const { unit } = inside;
      this.leaveTable();
      const [x, y] = onMapOf(unit, inside.room.door, -1.2);
      this.me.send({ x, y, dx: unit.uy, dy: -unit.ux });
      this.flung = this.me.town.now;
      this.me.flies(unit.uy * FLUNG, -unit.ux * FLUNG);
      return;
    }
    const { nerves = 0, blind = false } = this.me.watched ?? {};
    inside.stares(blind ? 0 : nerves, inside.toRoom(this.me.hero.x, this.me.hero.y));
  }
  /** Friends who play get their stool for themselves, on every page. */
  makesRoom() {
    const { inside } = this.me;
    if (!inside) return;
    for (const f of this.me.friends) {
      if ((f.state !== "plays" && f.state !== "bets") || f.shop !== inside.id) continue;
      const { a, b } = inside.toRoom(f.x, f.y);
      const [stool] = placesOf(inside.room)
        .flatMap((p) => p.stools)
        .filter((s) => Math.hypot(s.a - a, s.b - b) < 0.4);
      if (stool) inside.clear(stool);
    }
  }
  /** One step on the stool. Walking does not get them up, or a key they steer with would (feedback 343). */
  playing() {
    const { seat, hero } = this.me;
    if (!seat) return;
    const { shop, place, stool } = seat;
    this.me.inside = shop;
    const at = place.stools[stool] as Stand;
    [hero.x, hero.y] = shop.toMap(at.a, at.b);
    [hero.dx, hero.dy] = shop.wayOnMap(at.da, at.db);
    hero.v = 0;
    seat.t += STEP;
    // Somebody else was quicker, or the machine is broken now.
    seat.idle = this.me.table ? 0 : seat.idle + STEP;
    const gone = this.me.town.stands.taken.has(stuffKey(shop.unit, shop.unit, place.thing));
    if (gone || seat.idle > NOBODY) this.me.getUpFromTable();
  }
}
