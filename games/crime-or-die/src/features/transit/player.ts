/**
 * Public transport, as somebody who travels has it: walking in a station, the stations close by with their people, a train on the tracks,
 * and what the signs say. The trips themselves: `rules.ts`, and what the phone plans: `rules-plan.ts`. No screen.
 */
import { STEP } from "../../drive/car";
import type { City } from "../../map/types";
import { painOf } from "../../people/health";
import type { Concourse } from "../../play/concourse";
import { carOf } from "../../play/guest";
import type { Guide } from "../../play/guide";
import { APART } from "../../play/height";
import { Part } from "../../play/part";
import { isStanding, trainAt } from "../../play/tracks";
import type { Wish } from "../../play/world";
import { RUN, runs, WALK } from "../../play/world/pace";
import type { Vehicles } from "../../traffic/departures";
import type { Sailing } from "../../traffic/ferries";
import { Travels } from "./rules";
import { ferrySign } from "./rules-ferry";
import { Transit as Plan } from "./rules-plan";
import type { Board, Choice } from "./types";

/** Where somebody is when they travel, and what they can do there. Null: in this city nothing drives. */
export type Travelling = Travels | null;

export class Transit extends Part {
  /**
   * Their trips in this city. Once, when they come into it: the people who walk in its stations belong to this one. `below`: metres that the
   * ground lies below the street somewhere, as in the cutting of the railway.
   */
  starts(
    city: City,
    vehicles: Vehicles | null,
    below: (x: number, y: number) => number,
  ): Travelling {
    return vehicles && new Travels(city, vehicles, below);
  }
  /** What the phone says to get somewhere, over the streets by this guide. Whoever asks keeps it: each time it is another one. */
  plans(guide: Guide): Plan {
    return new Plan(this.me, guide);
  }
  travel(wish: Wish): boolean {
    const { travels, hero } = this.me;
    if (!travels?.now) return false;
    const [ax, ay, push] = this.me.towards(wish);
    const v = push * (runs(wish) ? RUN : WALK);
    if (push > 0) this.me.goes = [ax, ay];
    hero.steps += v * STEP;
    const goes = travels.step(hero, { ax, ay, v }, STEP, this.me.time);
    const { hit } = travels;
    if (hit) this.me.fling(hit.ux, hit.uy, hit.v, hit.side);
    // Away over the tracks they are still down in the cutting.
    const deep = hero.h < -APART ? this.me.flow.hollows.at(hero.x, hero.y) : null;
    if (!travels.now) hero.h = deep?.z ?? 0;
    this.rises();
    const { hall } = this.me;
    if (hall && v > 0) {
      const { a, b } = hall.shoulder(hero.x, hero.y, hero.h);
      travels.nudge(hero, a, b);
      this.rises();
    }
    return goes;
  }
  /** Whether this city has one. */
  get railway(): boolean {
    const { islands } = this.me.flow.city;
    return islands.some(({ transit }) => transit.lines.some((l) => l.system === "train"));
  }
  /** On the tracks of the railway outside of a station: a train does not brake for anybody. */
  onTracks() {
    const { hero, town, time } = this.me;
    if (!town.trains || this.me.travels?.now || this.me.inside || hero.rides) return;
    if (Math.abs(hero.h) < 0.3 || hero.swims) return;
    if (hero.car) {
      const hard = town.rammed(hero.car);
      if (hard === 0) return;
      this.me.bumped(hard);
      this.me.shake = Math.max(this.me.shake, Math.min(1, hard / 14));
      this.me.hurt(painOf("crash", hard), "crash");
      return;
    }
    const train = hero.down > 0 ? null : trainAt(town.trains, hero.x, hero.y, hero.h, time);
    if (!train) return;
    if (isStanding(train)) {
      // One that stands there is a wall.
      const [dx, dy] = this.me.goes;
      [hero.x, hero.y, hero.v] = [hero.x - dx * 0.12, hero.y - dy * 0.12, 0];
      return;
    }
    const v = Math.hypot(train.vx, train.vy);
    const [ux, uy] = [train.vx / v, train.vy / v];
    // To the side they were going.
    const side = this.me.goes[1] * ux - this.me.goes[0] * uy;
    this.me.fling(ux, uy, v, side);
  }
  /** In a station: how high the floor under their feet lies above the street, or how deep below it. */
  rises() {
    const high = this.me.inside ? null : this.me.travels?.high;
    if (high) this.me.hero.h = high(this.me.hero.x, this.me.hero.y);
  }
  /**
   * The stations close by, with their people. You see those of the elevated train from the street too. Those of the metro
   * are only made ready, for when somebody walks down.
   */
  halls: readonly Concourse[] = [];
  private turns = 0;
  crowds(sent: boolean) {
    const { travels, hero } = this.me;
    if (!travels) return;
    if (sent || this.turns++ % 20 === 0) {
      const reach = travels.now ? 45 : 22;
      this.halls = this.me.inside ? [] : travels.hallsNear(hero.x, hero.y, reach);
    }
    const under = Boolean(travels.now);
    for (const hall of this.halls) {
      if (hall.ready && hall.deep && !under) continue;
      const here = hall === this.me.hall ? { a: hero.x, b: hero.y, h: hero.h } : null;
      hall.step(STEP, here, this.me.time, this.me.flow.hour);
    }
  }
  /** What the sign says at the stop, the stairs or the platform they stand at. */
  board(): Board | null {
    const { hero, travels } = this.me;
    if (this.me.inside) return null;
    // Who drives there wants to know when it leaves too.
    const sign = travels?.now ? null : this.ferryBoard();
    return sign ?? (carOf(hero) ? null : (travels?.board(hero, this.me.time) ?? null));
  }
  private ferryBoard(): Board | null {
    const { flow, time } = this.me;
    if (flow.ferries.many === 0) return null;
    return ferrySign(flow.ferries, flow.city.islands, time, this.me.hero, this.ferry());
  }
  /** The ferry they are on, by themselves or in a car. */
  ferry(): Sailing | null {
    const { hero, town } = this.me;
    return town.systems.ships.ferryUnder(carOf(hero) ?? hero);
  }
  /** Where the ferry leaves, for the maps and for "Go to". `to`: the island it goes to. */
  get landings(): { n: number; to: string; x: number; y: number }[] {
    const { ferries, city } = this.me.flow;
    const all = ferries.lines.flatMap(({ ends }) => {
      return ends.map(({ x, y }, e) => ({ x, y, island: ends[1 - e]?.island ?? -1 }));
    });
    return all.map(({ x, y, island }, n) => ({ n, to: city.islands[island]?.name ?? "", x, y }));
  }
  /** Get on, get off, go down to the platform and up again. */
  choices(): Choice[] {
    const { hero, travels } = this.me;
    if (!travels || carOf(hero) || this.me.inside || hero.down > 0 || hero.swims) return [];
    return travels.choices(hero, this.me.time);
  }
}
