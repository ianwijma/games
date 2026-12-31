/**
 * When somebody can empty a till, and what stops it. A guest with a gun begins in two shops, and each time something is in the way
 * before the till is empty: whoever stands there falls, or the gun is away. A friend is on a floor of a mall, where the hands of others
 * go up when that happens beside them.
 */
import type { City, Unit } from "../door";
import { ifs, says } from "../ifs";
import type { Door, Scene } from "../kit";
import { first, QUIET, stands } from "./ways";

/** Seconds until a till is empty with nobody to help, and after that until somebody says that this shop is closed. */
const [ALONE, KNOWS] = [8, 6];
/** The number of what everybody has to hit with: that frightens nobody behind a till. */
const TO_HIT = 1;

const shopsWith = (city: City, { freeShops, hasTill, roomOf }: Door): Unit[] =>
  freeShops(city, 24).filter((u) => hasTill(u, u) && roomOf(u).tills.length > 0);

export const TILLS: Scene = {
  name: "indoors/tills",
  players: 2,
  world: QUIET,
  from: (city, door) => door.outside(first("shop with a till", shopsWith(city, door)), 2.5),
  play(on, door) {
    const { hasTill, isShut, onMapOf, roomOf } = door;
    const [me, friend] = [on.me(1), on.me(0)];
    const [shop, second] = shopsWith(on.city, door);
    if (!shop || !second) throw new Error("No two shops with a till");
    // One floor of a mall with a shop that has a till. The friend waits before the door until it is furnished.
    const ownOf = (u: Unit): number => {
      const { halls, tills } = roomOf(u);
      const has = (s: { unit: Unit }) =>
        hasTill(u, s.unit) && tills.some((t) => t.of?.key === s.unit.key);
      return halls?.stalls.findIndex(has) ?? -1;
    };
    const floor = first("floor with a till", friend.malls, (u) => ownOf(u) >= 0);
    on.put(0, ...onMapOf(floor, floor.wide / 2, -3));
    const pay = first("till", roomOf(shop).tills).pay;
    const inside = stands(on, door, 1, shop, pay);
    on.run(0.4);
    const till = () => me.tillHere()?.till.key ?? null;
    says(on, "not without a gun", [till(), me.holdup, me.busyAtTill], [null, null, false]);
    me.fight.give("pistol");
    on.run(0.2);
    says(on, "with one", till(), shop.key);
    const { hero, vitals } = me;
    const { kind } = inside.unit;
    ifs(on, till, [
      ["while they lie there", hero, { down: 0.5 }, null],
      ["when they are down", vitals, { condition: "down" }, null],
      ["when the police have them", me, { arrested: true }, null],
      ["with only something to hit with", me.fight, { armed: TO_HIT }, null],
      ["far from the till", hero, { x: hero.x + shop.ux * 9, y: hero.y + shop.uy * 9 }, null],
      ["on the street", me, { inside: null }, null],
      ["with nobody behind it", inside, { clerkAt: () => null }, null],
      ["where nothing is sold", inside.unit, { kind: { ...kind, goods: [] } }, null],
    ]);

    // Alone it takes eight seconds, and they stand still for it with their face to whoever fills the bag.
    on.wish(1, { help: true, push: 1, toward: 0 });
    on.run(1);
    const part = () => me.holdup?.part ?? -1;
    on.sure(`an eighth of it: ${part()}`, Math.abs(part() - 1 / ALONE) < 0.02);
    says(on, "they stand still and are busy", [hero.v, me.busyAtTill], [0, true]);
    const clerk = me.holdup?.clerk;
    if (!clerk) throw new Error("Nobody behind the till");
    const [cx, cy] = inside.toMap(clerk.a, clerk.b);
    const looks = Math.atan2(hero.dy, hero.dx) - Math.atan2(cy - hero.y, cx - hero.x);
    on.sure("they look at them", Math.abs(Math.sin(looks)) < 0.05 && Math.cos(looks) > 0);
    // Somebody who lies on the ground there does not help, and nobody who is somewhere else.
    const before = part();
    on.run(1);
    on.sure("the friend is no help from outside", Math.abs(part() - before - 1 / ALONE) < 0.02);
    inside.floor(inside.people.indexOf(clerk), 0, 0, false, false);
    on.run(1 / 60);
    says(on, "nobody fills it any more", me.holdup, null);
    on.wish(1);
    on.run(0.4);
    on.sure("they got a part of it", on.guest(1).money > 250 && on.guest(1).money < 600);
    on.sure("it is closed", isShut(on.town.stands.taken, shop, shop));
    says(on, "and there is nothing to get", till(), null);
    says(on, "they know why", me.busyAtTill, true);
    on.run(KNOWS - 1);
    says(on, "for a while", me.busyAtTill, true);
    on.run(1);
    says(on, "and not for ever", me.busyAtTill, false);

    // In the next shop they put the gun away, and after that they are not in there any more.
    const theirs = stands(on, door, 1, second, first("till", roomOf(second).tills).pay);
    on.run(0.4);
    on.wish(1, { help: true });
    on.run(0.5);
    says(on, "they begin there", me.holdup?.till.key, second.key);
    on.sure("they put the gun away", me.fight.take(TO_HIT));
    on.run(1 / 60);
    says(on, "without the gun it stops", me.holdup, null);
    on.wish(1);
    on.run(0.2);

    // Hands go up beside somebody whose friend does it, at that till and at no other.
    const up = (where: typeof theirs) => where.people.filter((p) => (p.up ?? 0) > 0).length;
    on.run(1);
    says(on, "nobody has their hands up", up(theirs), 0);
    me.seesHoldup(theirs.id + 1, -1);
    says(on, "not for another shop", up(theirs), 0);
    me.seesHoldup(theirs.id, -1);
    says(on, "for this one", up(theirs), 1);
    const [hall, own] = [roomOf(floor), ownOf(floor)];
    const theirKey = hall.halls?.stalls[own]?.unit.key;
    const there = first("till of that shop", hall.tills, (t) => t.of?.key === theirKey);
    const mall = stands(on, door, 0, floor, there.pay);
    on.run(0.4);
    friend.seesHoldup(mall.id, own);
    says(on, "one of the mall", up(mall), 1);
    const [one] = mall.people.filter((p) => (p.up ?? 0) > 0);
    on.sure("behind that till", one !== undefined && one === mall.clerkAt(there.pay));
    on.run(0.5);
  },
};
