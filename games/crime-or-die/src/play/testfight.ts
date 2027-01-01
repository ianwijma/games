/**
 * Somebody who fights, on the street of paper of `testshells.ts`, in a shop on a floor plan, or in a station: for tests in which everybody stands
 * exactly where it just counts.
 *
 * **It is a `World` of the game,** with only the fields that a fight looks at: what they say of themselves, such as in which shop they are and
 * whether that is a safehouse, is worked out by the game. So is the way of a bullet, from the street into a shop and out of it. What the town is
 * asked, and what they ask of themselves (`hurt`, `cracks`, `booms`), goes in the one list of that street. And what the town does back at once
 * happens here too: who had enough flies or lies there, and what broke is gone, a window as well.
 */
import { HANDS_OFF, STEP } from "../drive/car";
import { ARMS, type ArmId, NONE, numberOfArm } from "../people/arms";
import { type Friend, Health } from "../people/health";
import type { Cart } from "../shops/carts";
import type { Company } from "../shops/company";
import type { Inside } from "../shops/inside";
import type { Person } from "../shops/person";
import type { Piece } from "../shops/pieces";
import { type Plan, paperShop } from "../shops/testinside";
import type { Walker } from "../traffic/walker";
import { paddingOf } from "./army";
import { Fight } from "./fight";
import type { Kerb, Wall } from "./kerb";
import type { Loose } from "./loose";
import type { Stop } from "./shots";
import type { Patch } from "./slick";
import { SYSTEM_CLASSES } from "./systems";
import { paperStreet } from "./testshells";
import type { Wish } from "./wish";
import { World } from "./world";

/** A weapon in every pocket, with so many bullets in each. */
export const ALL = (many = 20) => ARMS.map((a) => (a.gun ? many : 0));
/** Nothing but these, and the fists and the bat that everybody has. */
export const only = (own: Partial<Record<ArmId, number>>) =>
  ARMS.map(({ id }) => own[id] ?? (id === "fists" || id === "bat" ? 0 : NONE));

export function paperFighter() {
  const on = paperStreet();
  const { town, named, tells, told } = on;
  /** The walls of the building that they are in, as the street knows them. Of a shot that goes far also those of a house on its way. */
  const outside: Wall[] = [];
  /** How many windows break when they ask for that. And the oil that is the closest to a flame. */
  const gives = { panes: 0, oil: null as { off: number; patch: Patch } | null };
  const own = { carry: "normal", now: 100 };
  const asked = ["strike", "scald", "shootsInto", "kindles", "bang", "splash"];
  Object.assign(town, own, Object.fromEntries(asked.map((name) => [name, tells(name)])));
  // Out of the list, because it is a feature with a folder of its own. What it does up there: `features/shells/rules.test.ts`.
  const shells = new SYSTEM_CLASSES.shells(town);
  const { shoots } = shells;
  Object.assign(town.systems, { shells });
  Object.assign(shells, {
    shoots(...all: Parameters<typeof shoots>) {
      tells("launch")(...all);
      shoots.apply(shells, all);
    },
  });
  /** It is not there any more, also for who walks along that list now. */
  const gone = <T>(list: readonly T[], is: (one: T) => boolean) => {
    const at = list.findIndex(is);
    if (at >= 0) (list as T[]).splice(at, 1);
  };
  const taken = new Set<string>();
  /** How much somebody had already, on the street and in a shop. */
  const bruises = new Map<object, number>();
  const hadEnough = (who: object, much: number) => {
    const all = (bruises.get(who) ?? 0) + much;
    // From then on it counts from nothing again.
    bruises.set(who, all >= 100 ? 0 : all);
    return all >= 100;
  };
  Object.assign(town, {
    punch(w: Walker, much: number, ...all: unknown[]) {
      tells("punch")(w, much, ...all);
      if (hadEnough(w, much * paddingOf(w.kind.name))) w.state = "fly";
    },
    brawl(place: Company, n: number, much: number, ...all: unknown[]) {
      tells("brawl")(place, n, much, ...all);
      const p = place.people[n];
      if (p && hadEnough(p, much)) p.down = 5;
    },
    smash(k: Kerb, ...all: unknown[]) {
      tells("smash")(k, ...all);
      for (const { near } of town.guests) gone(near.kerbs, (one) => one === k);
    },
    trample(cart: Cart, ...all: unknown[]) {
      tells("trample")(cart, ...all);
      for (const { near } of town.guests) gone(near.carts, (one) => one === cart);
    },
    tearDown(key: string, ...all: unknown[]) {
      tells("tearDown")(key, ...all);
      taken.add(key);
      for (const { near } of town.guests) gone(near.panels, (one) => one.key === key);
    },
  });
  Object.assign(town, {
    mess: Object.fromEntries(
      ["noise", "ping", "ignite", "flinch"].map((name) => [name, tells(name)]),
    ),
  });
  Object.assign(town.systems, {
    ragdolls: { because: tells("because") },
    callers: { loud: tells("loud") },
  });
  Object.assign(town.systems.oil, {
    closest(x: number, y: number) {
      tells("oil?")(x, y);
      return gives.oil;
    },
  });
  const pieces = new Map<unknown, readonly Piece[]>();
  Object.assign(town.stands, {
    taken,
    roomIn: (unit: unknown) => ({ pieces: pieces.get(unit) ?? [] }),
    wallsOf: () => outside,
  });
  Object.assign(town.flow, { finder: { housesIn: () => [{}] } });

  /** Somebody who plays, with fists. */
  const fighter = (name: string, x = 0, y = 0) => {
    const me = named(name, Object.create(World.prototype) as World);
    const hero = { x, y, h: 0, z: 0, dx: 1, dy: 0, v: 0, down: 0, swims: false };
    Object.assign(me, {
      ...{ town, near: on.nearby(), hero: { ...hero, car: null, rides: null }, friends: [] },
      ...{ vitals: new Health(), travels: null, inside: null, shops: new Map(), shake: 0 },
      ...{ holes: { hole: null }, lifts: { between: null }, helping: { tending: null } },
      ...{ hideout: { bin: null }, climbs: { climbPart: null }, machines: { run: null } },
      care: { gown: null },
      ...{ booms: tells("booms"), offends: tells("offends") },
      ...{ hurt: tells("hurt"), throws: tells("throws"), knock: tells("knock") },
      foeIn: (place: unknown) => `foe in ${place === me.inside ? "their shop" : "another"}`,
      cracks(...all: number[]) {
        tells("cracks")(...all);
        // The windows of the shop they are in, or look into, really break. Those of a house on the street are up to the test.
        const [x = 0, y = 0, reach = 0, vx = 0, vy = 0] = all;
        return gives.panes + World.prototype.cracks.call(me, x, y, reach, vx, vy);
      },
    });
    Object.assign(me, { fight: new Fight(me) });
    town.guests.push(me);
    return me;
  };
  const me = fighter("me");
  const { fight } = me;

  return {
    ...on,
    ...{ me, fight, hero: me.hero, near: me.near as ReturnType<typeof on.nearby>, outside, gives },
    fighter,
    /** They have all weapons, this one in their hands, and waited long enough. */
    holds(id: ArmId, many = 20, who = me) {
      who.fight.wear(ALL(many));
      who.fight.take(numberOfArm(id));
      Object.assign(who.fight, { rests: 0 });
      return who.fight;
    },
    /** One step of theirs, and the clock of the town goes on. */
    step(wish: Partial<Wish> = {}, who = me) {
      town.now += STEP;
      who.fight.step({ ...HANDS_OFF, run: false, ...wish });
    },
    /** They sit in this car now, at the wheel or beside who has it. */
    sits(name: string, as: "car" | "rides" = "car", more: object = {}, who = me): Loose {
      const car = on.car(name, who.hero.x, who.hero.y, more);
      Object.assign(who.hero, { car: null, rides: null, [as]: car });
      return car;
    },
    /** Another player, on the page of this one. */
    friend(id: string, x: number, y: number, more: Partial<Friend> = {}, who = me): Friend {
      const f = named(id, { id, name: id, h: 0, shop: 0, state: "stand", x, y, ...more } as Friend);
      who.friends = [...who.friends, f];
      return f;
    },
    /**
     * A shop: they stand in it, so many metres along its front and into it. Or only `looks` into it from the street. It is that of
     * `testinside.ts`, so it stands at a slant.
     */
    shop(plan: Plan = {}, { a = 30, b = 6, looks = false } = {}, who = me): Inside {
      const inside = named("shop", paperShop({ taken, ...plan }));
      who.shops.set("shop", inside);
      for (const what of ["panic", "stagger", "floor"] as const) {
        Object.assign(inside, { [what]: tells(what) });
      }
      pieces.set(inside.unit, inside.pieces);
      inside.people.forEach((p, k) => {
        named(`person ${k}`, p);
      });
      const [x, y] = inside.toMap(a, b);
      if (looks) Object.assign(who.holes, { hole: inside });
      else {
        who.inside = inside;
        Object.assign(who.hero, { x, y });
      }
      return inside;
    },
    /** A station, 500 metres further on. What stops a shot in there is up to the test. */
    station(people: Partial<Person>[] = [], stop: Partial<Stop> = {}, who = me) {
      const own = {
        ...{ id: 12, people, hosts: () => false, heightOf: () => -6, panic: tells("panic") },
        toMap: (a: number, b: number) => [500 + a, b],
        toRoom: (x: number, y: number) => ({ a: x - 500, b: y }),
        trace(from: object, reach: number) {
          tells("trace")(from, reach);
          return { far: reach, ...stop };
        },
      };
      const hall = named("station", own);
      Object.assign(who, { travels: { hall, now: null, nudge: tells("nudge") } });
      Object.assign(who.hero, { x: 500, y: 0, h: -6 });
      return hall;
    },
    told,
  };
}
export type PaperFighter = ReturnType<typeof paperFighter>;
