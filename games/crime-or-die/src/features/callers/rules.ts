/**
 * Between the street and the shops (feedback 342): people on the pavement walk into one and come out of it again, and when
 * something bad happens in there they run out, and one of them calls the police. Who is in a shop now follows from the clock:
 * see `shops/visits.ts`. In a room only the town of the owner lets people walk in and out. The pages tell who ran out, because
 * only they know where everybody in there stands. No screen.
 */
import { hash, hashText, unit } from "../../map/num";
import type { Look } from "../../people/look";
import type { Guest } from "../../play/guest";
import type { Town } from "../../play/town";
import { type Caller, isOnStreet, type Leaver } from "../../shops/comings";
import { isHall, shopId } from "../../shops/company";
import { Inside } from "../../shops/inside";
import type { Unit } from "../../shops/unit";
import { onMapOf } from "../../shops/units";
import { busyAt, isPlain, lookAt, nextAt, type Visit, visitAt } from "../../shops/visits";
import type { Walker } from "../../traffic/walker";

/** Metres from somebody who plays to a door that people walk in and out of. Further off nobody sees it. */
const REACH = 34;
/** Seconds between two looks round, and before a visit begins in which somebody who walks by turns to the door for it. */
const [EVERY, SOON, LATEST] = [0.6, 2, 9];
/** The same for who comes from where nobody sees them, and which part of all visits those are. */
const [FAR_SOON, FAR_LATEST, FROM_FAR] = [15, 50, 0.65];
/** How early or late they may be. */
const SLACK = 4;
/** Seconds after a visit in which they come out of a shop that nobody looks into, at the earliest and the latest. */
const [OUT_FROM, OUT_TO] = [4, 14];
/** Metres before a door where they come out and go in: outside of what belongs to the shop. */
const STEP_OUT = 1.6;
/** Seconds that a shop is empty after everybody ran out, and that things of a while ago are remembered. */
const [EMPTY, KEPT] = [90, 400];
/** Which part of its customers has to run out for that. */
const DRY = 0.4;
/** So long somebody with a gun is the one it was about, and the metres from a door in which that counts on the street. */
const [BLAME, AROUND] = [25, 70];
/** The most people that run out of one shop in a row, and shops that are remembered with everybody in them. */
const [MOST_OUT, MOST_CASTS] = [60, 40];

interface Shot {
  by: Guest;
  shop: number;
  x: number;
  y: number;
  at: number;
}
/** What just happened in a shop: since when, how many ran out, and whether somebody calls. */
interface Panic {
  at: number;
  many: number;
  told: boolean;
  /** So many ran that the shop counts as empty. */
  dry: boolean;
}

export class Callers {
  /** What everybody who came in from the street looks like, by shop and then by their place in there. */
  private readonly looks = new Map<number, Map<number, Caller>>();
  /** Until when nobody is in a shop, because everybody ran out. */
  private readonly empty = new Map<number, number>();
  /** Who is on their way in or came out already, by shop, place and visit, and when that was. */
  private readonly done = new Map<string, number>();
  private readonly panics = new Map<number, Panic>();
  /** Shops that some page lets live. Those tell who leaves. */
  private readonly watched = new Map<number, number>();
  private readonly casts = new Map<number, Inside>();
  private readonly shots: Shot[] = [];
  private next = Number.NEGATIVE_INFINITY;
  private turn = 0;
  constructor(protected readonly town: Town) {}

  // --- What every page remembers ---

  /** Somebody came in from the street there. */
  met(shop: number, caller: Caller) {
    const own = this.looks.get(shop) ?? new Map<number, Caller>();
    own.set(caller.slot, caller);
    this.looks.set(shop, own);
  }
  /** Everybody ran out of there. */
  fled(shop: number) {
    const { now } = this.town;
    for (const [id, until] of this.empty) if (until < now) this.empty.delete(id);
    this.empty.set(shop, now + EMPTY);
  }
  /** Another day begins, and with it the clock. */
  forgets() {
    this.looks.clear();
    this.empty.clear();
  }
  /** Somebody is about to see this shop: who came in from the street looks the same in there. */
  opens(place: Inside) {
    const own = this.looks.get(place.id) ?? new Map<number, Caller>();
    this.looks.set(place.id, own);
    place.comings.callers = own;
    if (this.isEmpty(place.id)) place.comings.empties();
  }
  private isEmpty(shop: number): boolean {
    const left = (this.empty.get(shop) ?? Number.NEGATIVE_INFINITY) - this.town.now;
    return left > 0 && left <= EMPTY;
  }

  // --- Who did it ---

  /** Somebody who plays shoots, in this shop or on the street. */
  loud(by: Guest, shop: number, x: number, y: number) {
    const { now } = this.town;
    const { shots } = this;
    while (shots[0] && shots[0].at < now - BLAME) shots.shift();
    const old = shots.findIndex((s) => s.by === by);
    if (old >= 0) shots.splice(old, 1);
    shots.push({ by, shop, x, y, at: now });
  }
  /** The last one who shot in there, or before its door. */
  private culprit(shop: number, x: number, y: number): Guest | null {
    const { now } = this.town;
    const own = this.shots.filter((s) => {
      if (s.at < now - BLAME) return false;
      return s.shop === shop || (s.shop === 0 && Math.hypot(s.x - x, s.y - y) < AROUND);
    });
    return own[own.length - 1]?.by ?? null;
  }

  // --- Out ---

  /** Where `by` plays somebody went out of a door of this shop. A page tells the town. */
  sees(by: Guest, place: Inside, who: Leaver) {
    this.leaves(by, place.unit, who);
  }
  /** Somebody went out of a door of this shop, as the page of `by` saw it. */
  leaves(by: Guest, unit: Unit, { who, trip, door, haste }: Leaver) {
    const { flow, now } = this.town;
    const id = shopId(hashText(unit.key));
    this.watched.set(id, now);
    const cast = this.castOf(unit);
    const own = cast.comings.doors[door];
    const p = who >= 0 ? cast.people.find((q) => q.place?.slot === who) : cast.people[-1 - who];
    if (!own || !p || !isOnStreet(cast.room)) return;
    // Pages do not agree on the second, but they do on who it is.
    if (p.place && Math.abs(trip - this.visitOf(unit, who, p.place.sits !== null).trip) > 1) return;
    if (!this.isFirst(`${id}:${who}:${trip}`)) return;
    const look = p.place ? this.lookOf(unit, id, who, trip) : (p.duty?.crew.look(trip) ?? p.look);
    // In a world without people on the street nobody would ever go home.
    if (flow.walkers <= 0) return;
    const [x, y] = onMapOf(unit, own.a + own.da * STEP_OUT, own.b + own.db * STEP_OUT);
    if (haste === "walks") {
      flow.people.join(x, y, look, undefined, 40);
      return;
    }
    const due = cast.people.filter(({ place }) => {
      return place && this.visitOf(unit, place.slot, place.sits !== null).here;
    });
    this.runs(by, id, look, x, y, haste === "calls", due.length);
  }
  /** `due`: how many customers there are in that shop, by the clock. */
  private runs(
    by: Guest,
    shop: number,
    look: Look,
    x: number,
    y: number,
    calls: boolean,
    due: number,
  ) {
    const { flow, now, police } = this.town;
    let panic = this.panics.get(shop);
    const who = this.culprit(shop, x, y) ?? by;
    const { hero } = who;
    if (!panic || panic.at < now - EMPTY) {
      panic = { at: now, many: 0, told: false, dry: false };
      this.panics.set(shop, panic);
    }
    panic.many++;
    // Not everybody runs (decision 560). But once a good part did, it is empty for who comes along later.
    if (!panic.dry && panic.many >= Math.max(2, due * DRY)) {
      panic.dry = true;
      this.fled(shop);
      this.town.runsDry(shop, hero.x, hero.y);
    }
    if (panic.many > MOST_OUT) return;
    // Away from who shoots on the street. From who does that in there it is all the same, so half of them go each way.
    const outside = who.shop !== shop && Math.hypot(hero.x - x, hero.y - y) < AROUND;
    const way = panic.many % 2 === 0 ? 1 : -1;
    const [c, s] = [Math.cos(look.dice * 6.28) * way, Math.sin(look.dice * 6.28) * way];
    const [dx, dy] = outside ? [x - hero.x, y - hero.y] : [c, s];
    // Who calls gets their breath back first.
    const first = calls && !panic.told;
    const w = flow.people.bursts(x, y, look, dx, dy, first ? 0.6 : 1.5 + look.dice * 4);
    if (w && first) panic.told = police.ranOut(who, w, x, y);
  }

  // --- In and out by the clock, near somebody who plays ---

  step() {
    const { town } = this;
    const { flow, now, guests } = town;
    if (now < this.next || flow.walkers <= 0) return;
    this.next = now + EVERY;
    for (const [key, at] of this.done) if (at < now - KEPT) this.done.delete(key);
    const g = guests[this.turn++ % Math.max(1, guests.length)];
    if (!g || isHall(g.shop) || Math.abs(g.hero.h) > 3) return;
    for (const u of town.stands.unitsNear(g.hero.x, g.hero.y, REACH)) {
      if (u.mall?.den) continue;
      const id = shopId(hashText(u.key));
      // One at a time: to furnish a shop takes a moment.
      const known = this.casts.has(id);
      const cast = this.castOf(u);
      if (!known) return;
      if (this.isEmpty(id) || !isOnStreet(cast.room)) continue;
      for (const { place } of cast.people) {
        if (!place) continue;
        const sits = place.sits !== null;
        if (this.comesIn(u, id, place.slot, sits, cast)) return;
        if (this.comesOut(u, id, place.slot, sits, cast)) return;
      }
    }
  }
  /** Somebody is on their way for the next visit to this place: they come from far, or walk by and turn to the door. */
  private comesIn(u: Unit, id: number, slot: number, sits: boolean, cast: Inside): boolean {
    const { flow } = this.town;
    const { time, people } = flow;
    const v = nextAt(u.seed, slot, time, busyAt(u.kind, flow.hour), sits);
    const wait = v.since - time;
    const soon = wait > SOON && wait < LATEST;
    const far = wait > FAR_SOON && wait < FAR_LATEST;
    const key = `in:${id}:${slot}:${v.trip}`;
    if (!v.comes || !(soon || far) || this.done.has(key)) return false;
    const due = lookAt(u.seed, slot, v.trip);
    const n = Math.floor(due.dice * 97) % cast.comings.doors.length;
    const door = cast.comings.doors[n];
    if (!door) return false;
    const [x, y] = onMapOf(u, door.a + door.da * STEP_OUT, door.b + door.db * STEP_OUT);
    // Another throw than the dice of how they look: that says how fast they walk already.
    if (far && unit(hash(u.seed, 75, slot, v.trip)) > FROM_FAR) return false;
    if (!this.isOpen(id, n, x, y)) return false;
    const w = far ? people.comes(x, y, due, wait) : this.passerBy(x, y, wait);
    if (!w) return false;
    this.isFirst(key);
    const { look } = w;
    people.sends(w, x, y, () => {
      const caller = { slot, trip: v.trip, look };
      this.met(id, caller);
      this.town.welcomes(id, caller, n);
    });
    return true;
  }
  private readonly free = new Map<string, boolean>();
  /** Whether nothing but open ground lies between the pavement and that door. */
  private isOpen(id: number, door: number, x: number, y: number): boolean {
    const key = `${id}:${door}`;
    let own = this.free.get(key);
    if (own === undefined) {
      const { flow, police } = this.town;
      const from = flow.people.turnOff(x, y);
      own = from !== null && police.clear(from, { x, y });
      if (this.free.size > 400) this.free.clear();
      this.free.set(key, own);
    }
    return own;
  }
  /** Who walks by and can be in that door about then. */
  private passerBy(x: number, y: number, wait: number): Walker | null {
    const { people } = this.town.flow;
    let [best, least] = [null as Walker | null, SLACK];
    for (const w of people.walkers) {
      if (Math.abs(w.x - x) > 25 || Math.abs(w.y - y) > 25 || !isFree(w)) continue;
      const takes = people.reaches(w, x, y);
      const off = takes === null ? least : Math.abs(takes - wait);
      if (off < least) [best, least] = [w, off];
    }
    return best;
  }
  /** Somebody whose visit is over comes out, when no page has that shop open and tells so itself. */
  private comesOut(u: Unit, id: number, slot: number, sits: boolean, cast: Inside): boolean {
    const { town } = this;
    if ((this.watched.get(id) ?? Number.NEGATIVE_INFINITY) > town.now - EMPTY) return false;
    if (town.guests.some((g) => g.shop === id)) return false;
    const v = this.visitOf(u, slot, sits);
    const over = town.flow.time - v.until;
    if (!v.comes || over < OUT_FROM || over > OUT_TO) return false;
    if (!this.isFirst(`${id}:${slot}:${v.trip}`)) return false;
    const door = cast.comings.doors[slot % cast.comings.doors.length];
    if (!door) return false;
    const [x, y] = onMapOf(u, door.a + door.da * STEP_OUT, door.b + door.db * STEP_OUT);
    town.flow.people.join(x, y, this.lookOf(u, id, slot, v.trip), undefined, 40);
    return true;
  }

  private visitOf({ seed, kind }: Unit, slot: number, sits: boolean): Visit {
    const { time, hour } = this.town.flow;
    return visitAt(seed, slot, time, busyAt(kind, hour), sits);
  }
  private lookOf({ seed }: Unit, id: number, slot: number, trip: number): Look {
    const own = this.looks.get(id)?.get(slot);
    return own?.trip === trip ? own.look : lookAt(seed, slot, trip);
  }
  /** Whether this did not happen yet. From now on it did. */
  private isFirst(key: string): boolean {
    if (this.done.has(key)) return false;
    this.done.set(key, this.town.now);
    return true;
  }
  /** Everybody who can be in there. Only to know who they are, because nobody lets them walk here. */
  private castOf(u: Unit): Inside {
    const id = shopId(hashText(u.key));
    let own = this.casts.get(id);
    if (!own) {
      if (this.casts.size >= MOST_CASTS) {
        const [oldest] = this.casts.keys();
        if (oldest !== undefined) this.casts.delete(oldest);
      }
      own = new Inside(u, this.town.stands.roomIn(u).room, this.town.stands.taken);
      this.casts.set(id, own);
    }
    return own;
  }
}

/** What somebody may carry into a shop. */
const CARRIES = new Set(["none", "bags", "cup", "phone", "backpack", "case"]);
/** Whether somebody on the street has time to look round in a shop. */
function isFree(w: Walker): boolean {
  if (w.state !== "walk" || w.leader || w.errand || w.home || w.foe) return false;
  if (w.hurt || w.duty || w.hangs || w.phoning) return false;
  const { group, runs, name } = w.kind;
  return group === 1 && !runs && (isPlain(name) || CARRIES.has(w.look.item));
}
