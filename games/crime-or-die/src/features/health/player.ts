/**
 * What happens to them from the moment that they are down until they are outside again. Four parts of a player:
 *
 * - `Helping`: they help a friend up who cannot get up alone.
 * - `Fallen`: they lie there themselves, and give up.
 * - `Waking`: a friend helped them, they wake up in a hospital, a cell or the prison, or another day begins.
 * - `Care`: the bed in there, being patched up, the gown or the suit, and the way outside.
 *
 * What hurts them: `play/world/harm.ts`. How much they have left: `people/health.ts`. Who works and lies in a hospital: `shops/`. No screen.
 */
import { STEP } from "../../drive/car";
import { BESIDE, type Friend, FULL, HELP_WINDOW, PATCH_TIME } from "../../people/health";
import { carOf } from "../../play/guest";
import { APART } from "../../play/height";
import type { Indoors } from "../../play/indoors";
import type { Past } from "../../play/lives";
import { Part } from "../../play/part";
import { aidOf } from "../../play/upgrades";
import type { Wish } from "../../play/wish";
import { civicDoor } from "../../shops/civic";
import { levelsOf, roomOf } from "../../shops/floors";
import type { Inside } from "../../shops/inside";
import type { Bed } from "../../shops/roomparts";
import type { Unit } from "../../shops/unit";

/** Who goes down with this much heat wakes up in the prison (row 541). */
const SENTENCED = 5;
/** Seconds after which somebody who woke up can get out of bed, so a thumb that is still down does not do that. */
const DROWSY = 0.8;
/** How close to a bed or a desk of a hospital they have to be, in metres. */
const CARE = 1.1;

/** Helping up a friend who cannot get up alone: who that is, and kneeling there until it is done. */
export class Helping extends Part {
  /** Whom they help up now, and for how many seconds already. */
  tending: { id: string; t: number } | null = null;

  /** The friend beside them who cannot get up alone. */
  patient(): Friend | null {
    const { hero, vitals, shop, machines } = this.me;
    if (carOf(hero) || hero.down > 0 || hero.z > 0 || hero.swims || machines.run) return null;
    if (vitals.condition !== "up" || this.me.aboard || this.me.inBed || this.me.seat) return null;
    let [best, least] = [null as Friend | null, BESIDE];
    for (const f of this.me.friends) {
      if (f.state !== "down" || f.shop !== shop || Math.abs(f.h - hero.h) > APART) continue;
      const far = Math.hypot(f.x - hero.x, f.y - hero.y);
      if (far < least) [best, least] = [f, far];
    }
    return best;
  }
  /** Seconds they need for that. */
  get aids(): number {
    return aidOf(this.me.ups.aid);
  }
  /** Kneels beside a friend, until they can get up. */
  tend(wish: Wish): boolean {
    const patient = wish.help ? this.me.patient() : null;
    if (!patient) {
      this.me.tending = null;
      return false;
    }
    const { hero } = this.me;
    if (this.me.tending?.id !== patient.id) this.me.tending = { id: patient.id, t: 0 };
    const [dx, dy] = [patient.x - hero.x, patient.y - hero.y];
    const far = Math.hypot(dx, dy);
    hero.v = 0;
    if (far > 0.1) [hero.dx, hero.dy] = [dx / far, dy / far];
    this.me.tending.t += STEP;
    if (this.me.tending.t < this.me.aids) return true;
    this.me.town.systems.health.helpUp(patient.id);
    this.me.tending = null;
    return true;
  }
}

/**
 * At zero they lie there, and when nobody can come or they do not want to wait they give up. What they had on them is remembered for the
 * bill.
 */
export class Fallen extends Part {
  /** What they had on them when they went to the hospital. */
  lost = 0;
  /** The bill of the life that just ended. Null: nobody sent one. */
  bill: Past | null = null;
  /** At zero they lie down, wherever they are. */
  collapse() {
    const { hero, vitals } = this.me;
    const car = carOf(hero);
    if (car && !this.me.getOut()) {
      Object.assign(hero, { car: null, rides: null, x: car.x, y: car.y, h: car.h });
    }
    this.me.machines.stop();
    [this.me.climbs.climbing, this.me.climbs.above, this.me.tending, this.me.inBed] = [
      null,
      0,
      null,
      null,
    ];
    Object.assign(hero, { v: 0, down: Math.max(hero.down, 1) });
    vitals.drop();
    // In the water, under a train, or without anybody else in the city, no help can come.
    const wet = !this.me.away && this.me.ground(hero.x, hero.y, hero.h < -APART, hero.h).water;
    const lost = wet || this.me.aboard || this.me.travels?.onRails === true;
    if (this.me.friends.length === 0 || lost) this.me.giveUp();
  }
  /**
   * They do not wait for help. All their cash stays there in a bag (row 342), and a moment later they are in the hospital. In
   * the back of a patrol car they do not wait for that either.
   */
  giveUp(): boolean {
    if (this.me.law.cuffs && !this.me.givesIn) {
      this.me.givesIn = true;
      this.me.town.systems.desk.yields();
      return true;
    }
    if (this.me.vitals.condition !== "down") return false;
    this.me.vitals.leave();
    this.me.sentenced = this.me.heat >= SENTENCED && this.me.cells !== undefined;
    const { x, y } = this.me.hero;
    this.me.lost = this.me.score;
    if (this.me.score > 0) this.me.town.systems.finds.leaveBag(this.me, this.me.score, x, y, true);
    this.me.score = 0;
    this.me.bill = null;
    this.me.town.ends(this.me.how);
    return true;
  }
}

/** What time does to them, and getting up again, wherever that is. */
export class Waking extends Part {
  /** A friend helped them up. */
  getUp() {
    if (this.me.vitals.condition !== "down") return;
    this.me.vitals.rise();
    Object.assign(this.me.hero, { down: 0, vx: 0, vy: 0 });
    this.me.mess.fires.delete(this.me.hero);
  }
  /** What time does to them: they burn, it gets better, or nobody came. */
  recover() {
    const { vitals, hero } = this.me;
    // Who goes down by that is down for all that comes after it in this step.
    if (vitals.condition === "up") this.me.harm.burns();
    else if (!this.me.arrested) hero.down = Math.max(hero.down, 0.5);
    // Everybody else left. Who just came in does not know yet who is here.
    const alone = this.me.friends.length === 0 && vitals.left < HELP_WINDOW - 2;
    if (vitals.condition === "down" && alone) this.me.giveUp();
    const gone = vitals.condition === "gone";
    if (!vitals.step(STEP)) return;
    if (gone) this.wake();
    else this.me.giveUp();
  }
  /** They went down with so much heat that they wake up in the prison (row 541). Stays true until they do. */
  sentenced = false;
  /** The prison with its cells, when this city has one that did not burn down. */
  get cells(): Unit | undefined {
    return this.me.prisons.find(
      (u) => u.mall?.civic?.site.id === "prison" && !this.me.town.stands.isScorched(u.house),
    );
  }
  /**
   * In a bed of the closest hospital that is open (row 307): on an island without one they wake up before the door of the
   * closest. Or in a cell of the closest station that is open, on whatever island that is (row 321). Or in the prison.
   */
  private wake() {
    const { hero, arrested } = this.me;
    const cells = this.sentenced ? this.cells : undefined;
    this.me.helmet = false;
    // They are not after who they had already, nor after who was that badly hurt.
    this.me.town.police.forgives(this.me);
    const what = arrested ? "police" : "hospital";
    const far = (p: { x: number; y: number }) => Math.hypot(p.x - hero.x, p.y - hero.y);
    const [near] = this.me.flow.city.islands
      .flatMap((i, island) =>
        i.places.flatMap((p) => (p.kind === what ? [{ x: p.x, y: p.y, island }] : [])),
      )
      .sort((a, b) => far(a) - far(b));
    // Not in one that burns, or that burnt down.
    const whole = (u: Unit) => !this.me.town.stands.isScorched(u.house);
    const open = arrested ? this.me.stations : this.me.hospitals;
    const own = open.find((u) => u.house.island === near?.island && whole(u));
    // The police drive on until there is a station with a cell.
    const ward = cells ?? own ?? (arrested ? open.find(whole) : undefined);
    const { x, y } = ward ?? near ?? hero;
    this.wakeAt(x, y);
    if (ward) this.me.wakeIn(ward);
    this.me.woke++;
  }
  /** How often they woke up after an ambulance or the police took them: for who shows it. */
  woke = 0;
  /**
   * On their feet on the pavement there, as good as new, out of whatever they were in. Also out of the hands of the police: when the day
   * ended on the way to a cell, they could not take a step in the morning (issue 666).
   */
  private wakeAt(x: number, y: number) {
    const { hero, mess } = this.me;
    [this.me.arrested, this.sentenced] = [false, false];
    const still = { down: 0, h: 0, z: 0, vz: 0, vx: 0, vy: 0, swims: false, flails: false };
    this.me.send({ ...this.me.town.ground.pavement(x, y), ...still, rides: null });
    mess.fires.delete(hero);
    mess.gotUp(hero);
    this.me.vitals.wake();
    this.me.style.sober = 0;
  }
  /** Another day begins, in a city that is whole again. What they wear, their armour and their weapons they keep. */
  dawn(x: number, y: number) {
    const { machines } = this.me;
    machines.stop();
    machines.holds = null;
    [this.me.climbs.climbing, this.me.climbs.above, this.me.tending, this.me.last] = [
      null,
      0,
      null,
      null,
    ];
    this.me.shut = null;
    this.me.style.sober = 0;
    this.me.shops.clear();
    this.me.arrive(x, y);
    this.me.score = 0;
  }
  /** They come into the city there, with all they had. */
  arrive(x: number, y: number) {
    const { armour } = this.me.vitals;
    this.wakeAt(x, y);
    this.me.vitals.armour = armour;
  }
}

/** In a hospital or a cell: the bed they lie in, how they get better, and how they get out again. */
export class Care extends Part<Indoors> {
  /**
   * The bed they lie in, and for how many seconds already. `mends`: how much health they had when somebody began to patch
   * them up. Null: they only woke up there.
   */
  inBed: { shop: Inside; bed: Bed; t: number; mends: number | null } | null = null;
  /** They wear the gown of a hospital or the orange suit of a cell, until they are outside again (rows 308 and 321). */
  gown: "gown" | "suit" | null = null;

  /** They are hurt, and stand at a bed that is free or at the desk where you ask for one. */
  canBePatched(shop: Inside): boolean {
    const { care } = shop.room.halls ?? {};
    if (!care || this.me.vitals.health > FULL - 1) return false;
    const p = shop.toRoom(this.me.hero.x, this.me.hero.y);
    const desk = care.desks.some((r) => {
      const [a, b] = [Math.max(r.a0, Math.min(r.a1, p.a)), Math.max(r.b0, Math.min(r.b1, p.b))];
      return Math.hypot(p.a - a, p.b - b) < CARE;
    });
    // A bed is two metres long, so its middle is further away than its side.
    return desk || care.beds.some((b) => b.mends && Math.hypot(p.a - b.a, p.b - b.b) < CARE + 0.5);
  }
  /**
   * Into a bed of this hospital that no friend lies in. Who is patched up takes the closest, and who was brought in wakes up
   * in any of them. False: there is none.
   */
  lieDown(shop: Inside, mends: boolean): boolean {
    const { hero, vitals } = this.me;
    const free = (shop.room.halls?.care?.beds ?? []).filter((b) => {
      const [x, y] = shop.toMap(b.a, b.b);
      const taken = (f: Friend) => f.shop === shop.id && Math.hypot(f.x - x, f.y - y) < 1;
      if (!(mends ? b.mends : b.wakes) || this.me.friends.some(taken)) return false;
      // Nor where somebody lies who is there all day.
      return mends || !shop.people.some((q) => Math.hypot(q.a - b.a, q.b - b.b) < 1);
    });
    const p = shop.toRoom(hero.x, hero.y);
    const far = (b: Bed) => Math.hypot(b.a - p.a, b.b - p.b);
    const roll = Math.sin(this.me.town.now * 37.1) * 0.5 + 0.5;
    const bed = mends
      ? free.sort((s, t) => far(s) - far(t))[0]
      : free[Math.floor(roll * free.length * 0.999)];
    const what = shop.unit.mall?.civic?.site.what;
    const jail = what === "police" || what === "prison";
    if (!bed) {
      // A full cell: then they stand in there, beside somebody else's bed.
      const [other] = shop.room.halls?.care?.beds.filter((b) => b.wakes) ?? [];
      if (!jail || !other) return false;
      [this.me.inside, this.me.gown] = [shop, "suit"];
      [hero.x, hero.y] = shop.toMap(other.outs[0].a, other.outs[0].b);
      return true;
    }
    this.me.inBed = { shop, bed, t: 0, mends: mends ? vitals.health : null };
    if (!mends) this.me.gown = jail ? "suit" : "gown";
    this.me.rest([0, 0, 0]);
    return true;
  }
  /**
   * One step in bed. Who woke up there gets up when they want to walk, and who is patched up when that is done. `wish`:
   * which way they push on the map, and how hard.
   */
  rest([dx, dy, push]: readonly [dx: number, dy: number, push: number]) {
    const { inBed: on, hero, vitals } = this.me;
    if (!on) return;
    const { shop, bed } = on;
    this.me.inside = shop;
    [hero.x, hero.y] = shop.toMap(bed.a, bed.b);
    [hero.dx, hero.dy] = shop.wayOnMap(bed.da, bed.db);
    hero.v = 0;
    on.t += STEP;
    if (on.mends === null) {
      if (on.t > DROWSY && push > 0.3) this.me.getOutOfBed(dx, dy);
      return;
    }
    // A bit better every moment, and as good as new at the end.
    const part = Math.min(1, on.t / PATCH_TIME);
    vitals.health = on.mends + (FULL - on.mends) * part;
    if (part === 1) this.me.getOutOfBed();
  }
  /**
   * On their feet beside it, on the side they want to go to: over there on the map. Who does not wait until they are patched
   * up is only a bit better.
   */
  getOutOfBed(dx = 0, dy = 0): boolean {
    const { inBed: on, hero } = this.me;
    if (!on) return false;
    const { x, y } = hero;
    const over = ([px, py]: [number, number]) => (px - x) * dx + (py - y) * dy;
    const [best] = on.bed.outs
      .map(({ a, b }) => on.shop.toMap(a, b))
      .sort((p, q) => over(q) - over(p));
    if (best) [hero.x, hero.y] = best;
    this.me.inBed = null;
    return true;
  }
  /** Out of the front door at once, in their own clothes (row 307). */
  discharge(): boolean {
    const unit = this.me.gown ? this.me.inside?.unit : null;
    if (!unit) return false;
    // Out of the prison is out of the lodge in its wall. From there they walk to the ferry.
    const isPrison = unit.mall?.civic?.site.id === "prison";
    const gate = this.me.prisons.find((u) => u.mall?.civic?.site.id === "prison-gate");
    const by = (isPrison && gate) || unit;
    const [x, y] = civicDoor(by);
    this.me.send({ x, y, dx: by.uy, dy: -by.ux });
    this.me.gown = null;
    return true;
  }
  /** They were brought in, and wake up in there: on the floor that has beds for it. False: all of them are taken. */
  wakeIn(ward: Unit): boolean {
    const { mall } = ward;
    const floors = mall ? levelsOf(mall) : [ward];
    const unit = floors.find((u) => roomOf(u).halls?.care?.beds.some((b) => b.wakes));
    return unit ? this.lieDown(this.me.shops.get(unit.key) ?? this.me.furnish(unit), false) : false;
  }
}
