/**
 * Says how to get somewhere by tram, bus, metro and elevated train (rows 281 to 283): where to walk, what to get on and
 * where to get off. It plans with the real timetable, and then watches what they do: `look`, a few times a second.
 * Whoever does something else gets another plan from where they are. The walks go by `play/guide.ts`.
 */
import { titleOf } from "../../map/board";
import {
  type Journey,
  type Leg,
  leavingAt,
  type Place,
  type Ride,
  type Walk,
} from "../../map/journey";
import type { TransitLine, TransitStop } from "../../map/types";
import type { Goal, News } from "../../play/goal";
import { follow, type Guide } from "../../play/guide";
import type { World } from "../../play/world";
import type { Sailing } from "../../traffic/ferries";
import { getOn, type Travel } from "./rules";

/** The one thing to do now. */
export type Step =
  /** To a stop. The guide knows how far it is. */
  | { do: "walk"; to: string; exit?: string | undefined }
  /**
   * They are at the stop. `towards`: what it says on the front. `seconds`: until it comes, 0 when it stands there.
   * `over`: not here, but on the other side of the road or on another platform.
   */
  | { do: "wait"; ride: Ride; towards: string; seconds: number; over: boolean }
  /** They are beside a tram stop. You wait for a tram on its platform, mostly in the middle of the road. */
  | { do: "platform"; ride: Ride; towards: string }
  /** On board. `stops`: how many until they get off. 0: this one. */
  | { do: "ride"; ride: Ride; stops: number }
  /** At the landing of the ferry. `seconds`: until it leaves when it is `here`, and until it comes in otherwise. */
  | { do: "board"; ride: Ride; here: boolean; seconds: number }
  /** On its deck. `seconds`: until it is there, 0 when it is. */
  | { do: "sail"; ride: Ride; seconds: number }
  /** On board of something that does not go there. */
  | { do: "off"; at: string }
  /** The last bit, to where they want to be. */
  | { do: "last" }
  | { do: "nothing" };

/** Metres from the middle of a stop that still count as there, and metres on foot in a second. */
const [AT, WALK] = [60, 4];
/** Seconds between two plans, and what another plan has to win before it changes its mind. */
const [AGAIN, BETTER] = [8, 25];
/** Metres a friend moves before it is another trip. In the same area the last walk takes care of it. */
const MOVED = 450;

type Knows = Pick<
  World,
  "hero" | "friends" | "travels" | "flow" | "time" | "board" | "choices" | "town" | "job" | "ferry"
>;
type Aboard = Extract<Travel, { kind: "ride" }>;
interface Spot {
  x: number;
  y: number;
}
const apart = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y);
const isFerry = (leg: Leg) => leg.kind === "ride" && leg.system === "ferry";

export class Transit {
  goal: Goal | null = null;
  journey: Journey | null = null;
  /** Which part of the journey they are at. */
  at = 0;
  step: Step = { do: "nothing" };
  /** Why it stopped by itself. */
  news: News | null = null;
  /** Where the goal was when this was planned, and when that was. */
  private planned: Spot | null = null;
  private since = Number.NEGATIVE_INFINITY;
  /** Where the guide leads them now, and whether they got there. */
  private lead: { x: number; y: number; there: boolean } | null = null;
  /** The next stop of what they are in, when it had to think of something else from there. */
  private from = "";

  constructor(
    private readonly world: Knows,
    private readonly guide: Guide,
  ) {}

  go(goal: Goal) {
    this.stop();
    this.goal = { ...goal };
  }
  /** Also ends where the guide leads them, for this or for anything else. */
  stop() {
    [this.goal, this.journey, this.news, this.planned, this.lead] = [null, null, null, null, null];
    [this.at, this.step, this.from] = [0, { do: "nothing" }, ""];
    this.since = Number.NEGATIVE_INFINITY;
    this.guide.stop();
  }
  private end(why: News["why"]) {
    const name = this.goal?.name ?? "";
    this.stop();
    this.news = { name, why };
  }

  /** What they have to do now. `now` in seconds. Call it after `look` of the guide. */
  look(now: number) {
    const { goal, world } = this;
    const { travels, hero } = world;
    if (!goal || !travels) return;
    const over = follow(goal, world);
    if (over) return this.end(over);
    if (travels.now?.kind === "ride") return this.aboard(travels.now, now);
    const ferry = travels.now ? null : world.ferry();
    if (ferry && this.sails(ferry, now)) return;
    this.from = "";
    const leg = this.journey?.legs[this.at];
    if (leg?.kind === "ride") {
      // They got off. Where they should, or somewhere else.
      if (this.isAt(leg)) this.at++;
      else this.journey = null;
      this.lead = null;
    }
    if (!this.journey || this.hasMoved(now)) this.plan(hero, now);
    else if (now - this.since > AGAIN) this.think(now);
    this.walk(goal);
  }

  /** The friend they go to is somewhere else by now. */
  private hasMoved(now: number): boolean {
    const { goal, planned, since } = this;
    return Boolean(goal && planned && now - since > AGAIN && apart(goal, planned) > MOVED);
  }
  private lineOf({ island, line }: Ride): TransitLine | undefined {
    return this.world.flow.city.islands[island]?.transit.lines[line];
  }
  private stopOf(island: number, stop: number): TransitStop | undefined {
    return this.world.flow.city.islands[island]?.transit.stops[stop];
  }
  /** Whether they are at the stop where this ride ends. */
  private isAt({ to }: Ride): boolean {
    const { travels, hero } = this.world;
    const { now } = travels ?? {};
    if (now?.kind === "station") return now.island === to.island && now.stop === to.stop;
    const stop = this.stopOf(to.island, to.stop);
    return apart(hero, to) < AT || (stop !== undefined && apart(hero, stop) < AT);
  }

  /** The closest spot from where a trip can begin or end: not at sea, or on a bridge. */
  private onLand(spot: Spot): Spot {
    const { flow, travels } = this.world;
    if (!travels || travels.trips.islandAt(spot.x, spot.y) >= 0) return spot;
    let [best, least] = [spot, Infinity];
    for (const { transit } of flow.city.islands) {
      for (const s of transit.stops) {
        const far = apart(s, spot);
        if (far < least) [best, least] = [{ x: s.x, y: s.y }, far];
      }
    }
    return best;
  }
  private best(from: Spot, time: number): Journey | null {
    const { goal, world } = this;
    if (!goal || !world.travels) return null;
    return world.travels.trips.plan(this.onLand(from), this.onLand(goal), time);
  }
  private take(journey: Journey | null, now: number) {
    const { goal } = this;
    [this.journey, this.at, this.lead, this.since] = [journey, 0, null, now];
    this.planned = goal && { x: goal.x, y: goal.y };
  }
  private plan(from: Spot, now: number) {
    if (now - this.since < 1) return;
    this.take(this.best(from, this.world.time), now);
  }
  /** Is there something better by now? They may have found a car, or missed the last tram for a while. */
  private think(now: number) {
    const { journey, at, guide, world } = this;
    this.since = now;
    const walk = journey?.legs[at];
    if (!journey || walk?.kind !== "walk" || !journey.legs[at + 1]) return;
    // Who stands at the stop waits for it. The plan counts on the way to the platform as well, so in the last seconds
    // before it comes it would look like they miss it.
    if (this.step.do === "wait") return;
    const other = this.best(world.hero, world.time);
    if (!other) return;
    // What is left of the walk, with the stairs at the end of it.
    const seconds = guide.metres / WALK + Math.max(0, walk.seconds - walk.metres / WALK);
    const legs = [{ ...walk, seconds }, ...journey.legs.slice(at + 1)];
    const left = leavingAt({ legs, onFoot: null }, world.time).seconds;
    if (other.seconds + BETTER < left) this.take(other, now);
  }

  // --- On the street and in stations ---

  private walk(goal: Goal) {
    const { journey, at, guide } = this;
    const walk = journey?.legs[at];
    if (walk?.kind !== "walk") {
      guide.stop();
      this.step = { do: "nothing" };
      return;
    }
    const ride = journey?.legs[at + 1];
    if (ride?.kind !== "ride") {
      this.step = { do: "last" };
      // A friend who moves is followed to where they are.
      if (this.leadTo(goal) && goal.friend === undefined) this.end("there");
      return;
    }
    const here = this.waiting(walk, ride);
    if (here) {
      guide.stop();
      this.step = here;
      return;
    }
    const { to } = walk;
    if (ride.system === "ferry") {
      const there = this.leadTo({ name: to.name, x: to.x, y: to.y });
      const { flow, time } = this.world;
      const own = flow.ferries.called(to.name);
      const { here, seconds } = own?.line.next(own.end, time) ?? { here: false, seconds: 0 };
      this.step = there ? { do: "board", ride, here, seconds } : { do: "walk", to: to.name };
      return;
    }
    const [towards, seconds] = [this.frontOf(ride), this.waitFor(ride)];
    const line = this.lineOf(ride);
    const spot = line?.system === "tram" ? this.platformOf(ride, line, towards) : null;
    const there = this.leadTo({ name: to.name, x: spot?.x ?? to.x, y: spot?.y ?? to.y });
    if (spot && there) {
      this.step = { do: "platform", ride, towards };
      return;
    }
    // At the stairs of a station: down, or up, and there it goes on.
    this.step = there
      ? { do: "wait", ride, towards, seconds, over: false }
      : { do: "walk", to: to.name, exit: to.exit };
  }
  /** Where to stand for that tram. It never changes, so it is only looked up once for every ride. */
  private platformOf(ride: Ride, line: TransitLine, towards: string): Spot | null {
    if (this.platform?.ride !== ride) {
      const { travels, time } = this.world;
      const { island, stop } = ride.from;
      const spot = travels?.tramSpot(island, stop, titleOf(line), towards, time) ?? null;
      this.platform = { ride, spot };
    }
    return this.platform.spot;
  }
  private platform: { ride: Ride; spot: Spot | null } | null = null;
  /** Lets the guide lead them somewhere. True once they are there, until they walk away from it. */
  private leadTo(to: Goal): boolean {
    const { guide, lead, world } = this;
    const same = lead && (to.friend !== undefined || apart(lead, to) < 1);
    if (same && lead.there) {
      if (apart(world.hero, lead) < AT) return true;
    } else if (same) {
      if (guide.news?.why === "there") lead.there = true;
      if (guide.goal || lead.there) return lead.there;
    }
    guide.go(to);
    this.lead = { x: to.x, y: to.y, there: false };
    return false;
  }
  /** What to say to who stands at the right stop. Null when they are not there yet. */
  private waiting(walk: Walk, ride: Ride): Step | null {
    const { world } = this;
    const { now } = world.travels ?? {};
    const line = this.lineOf(ride);
    if (!line) return null;
    const { island, stop, name } = walk.to;
    const inside = now?.kind === "station";
    const towards = this.frontOf(ride);
    // It stands before them. Not every side of the road where a bus stops has a board.
    const label = getOn(titleOf(line), towards);
    if (world.choices().some((c) => c.label === label)) {
      return { do: "wait", ride, towards, seconds: 0, over: false };
    }
    const board = world.board();
    if (!board) return null;
    if (inside ? now.island !== island || now.stop !== stop : board.name !== name) return null;
    const own = board.list.filter((d) => d.title === titleOf(line));
    const right = own.find((d) => d.towards === towards);
    // At another stop with the same name, such as that of the metro below this one.
    if (!inside && own.length === 0) return null;
    return { do: "wait", ride, towards, seconds: right?.in ?? this.waitFor(ride), over: !right };
  }
  /** What it says on the front where they get on. Over the water that is the island it goes to. */
  private frontOf(ride: Ride): string {
    const { to } = this.lineOf(ride) ?? {};
    return to !== undefined && ride.to.island !== ride.island ? to : ride.towards;
  }
  /** Seconds until the next one that they can still catch, by the timetable. */
  private waitFor(ride: Ride): number {
    return (leavingAt({ legs: [ride], onFoot: null }, this.world.time).legs[0] as Ride).wait;
  }

  // --- On board ---

  /**
   * On the deck of the ferry. Nobody pressed anything to get on, and as long as it lies there they can walk off again. False: it is
   * not in the plan, and they are not at sea yet.
   */
  private sails({ n, at: lies, to, left }: Sailing, now: number): boolean {
    const { world } = this;
    const { ferries } = world.flow;
    const line = ferries.lineOf(n);
    if (this.hasMoved(now)) this.journey = null;
    const { journey, at } = this;
    const k = journey?.legs.findIndex((l, i) => i >= at && isFerry(l)) ?? -1;
    const ride = journey?.legs[k];
    // Where the plan gets off, when it is with a ship of this line.
    const goes = ride?.kind === "ride" ? ferries.called(ride.to.name) : null;
    const goal = goes?.line === line ? goes.end : null;
    if (ride?.kind === "ride" && goal !== null && (lies ?? to) === goal) {
      // There, or on its way there.
      this.on(k, ride, lies === null ? left : 0);
      return true;
    }
    if (ride?.kind === "ride" && lies !== null && to === goal) {
      this.on(k, ride, left + line.takes);
      return true;
    }
    if (lies !== null) return false;
    // It takes them to the other side whatever they want: what is best from there?
    const end = line.ends[to];
    this.guide.stop();
    this.lead = null;
    if (end && (this.from !== end.name || !journey)) {
      this.from = end.name;
      this.take(this.best(end, world.time + left), now);
    }
    this.step = { do: "off", at: end?.name ?? "" };
    return true;
  }
  private on(k: number, ride: Ride, seconds: number) {
    this.guide.stop();
    [this.at, this.lead] = [k, null];
    this.step = { do: "sail", ride, seconds };
  }

  private aboard(on: Aboard, now: number) {
    const { guide, world } = this;
    guide.stop();
    this.lead = null;
    const ahead = world.travels?.ahead(world.time) ?? [];
    if (this.hasMoved(now)) this.journey = null;
    if (this.staysOn(on, ahead)) return;
    // Another one than planned, or past the stop. It cannot turn round, so: what is best from the next stop (row 282)?
    const next = ahead[0];
    const stop = next && this.named(on.line, next.name);
    if (next && stop && (this.from !== next.name || !this.journey)) {
      this.from = next.name;
      this.take(this.best(stop, world.time + next.seconds), now);
      // From there it can be best to stay in this one.
      const [, ride] = this.journey?.legs ?? [];
      if (ride?.kind === "ride" && this.lineOf(ride) === on.line) {
        const k = ahead.findIndex((s) => s.name === ride.to.name);
        // Counted from the next stop, and they are one before it.
        if (k > 0 && k <= ride.stops) {
          this.at = 1;
          this.step = { do: "ride", ride: { ...ride, stops: ride.stops + 1 }, stops: k + 1 };
          (this.journey as Journey).legs[1] = this.step.ride;
          return;
        }
      }
    }
    this.step = { do: "off", at: next?.name ?? "" };
  }
  /** Whether what they are in is part of the plan. Then it says how far they still go. */
  private staysOn(on: Aboard, ahead: readonly { name: string }[]): boolean {
    const { journey, at, world } = this;
    const k = journey?.legs.findIndex((l, i) => i >= at && l.kind === "ride") ?? -1;
    const ride = journey?.legs[k];
    if (ride?.kind !== "ride" || this.lineOf(ride) !== on.line) return false;
    // At the end of its line it calls at the same stop twice: when it comes in, and when it goes back.
    const again = ahead[0]?.name === ride.from.name ? 1 : 0;
    const stops = Math.max(0, ahead.findIndex((s) => s.name === ride.to.name) + 1 - again);
    const stop = this.stopOf(ride.to.island, ride.to.stop);
    // While it stands there that stop is not ahead of them any more.
    const now = at === k && stop !== undefined && apart(world.hero, stop) < AT;
    // More stops than planned: it goes the other way.
    if (!now && (stops === 0 || stops > ride.stops)) return false;
    this.at = k;
    this.step = { do: "ride", ride, stops: now ? 0 : stops };
    return true;
  }
  /** The stop of a line with this name. */
  private named(line: TransitLine, name: string): TransitStop | undefined {
    for (const { transit } of this.world.flow.city.islands) {
      if (!transit.lines.includes(line)) continue;
      return line.stops.map((n) => transit.stops[n]).find((s) => s?.name === name);
    }
    return undefined;
  }
}
