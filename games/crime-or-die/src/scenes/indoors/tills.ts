/**
 * When somebody can empty a till, and what stops it. A guest with a gun begins in four shops, and each time something is in the way
 * before the till is empty: whoever stands there falls, the gun is away, they are somewhere else, or they fall themselves. A friend is
 * on a floor of a mall, where the hands of others go up when that happens beside them, and lies on the ground in the third shop.
 */
import type { City, Unit } from "../door";
import { holding, ifs, leavesNothing, says } from "../ifs";
import type { Door, Scene } from "../kit";
import { first, QUIET, stands } from "./ways";

/** Seconds until a till is empty with nobody to help, and after that until somebody says that this shop is closed. */
const [ALONE, KNOWS] = [8, 6];
/** The number of what everybody has to hit with: that frightens nobody behind a till. */
const TO_HIT = 1;
/** The number of a shop that no mall has. */
const NOWHERE = 999;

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
    const [shop, second, third, fourth] = shopsWith(on.city, door);
    if (!shop || !second || !third || !fourth) throw new Error("No four shops with a till");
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
    const before = part();
    on.run(1);
    on.sure("the friend is no help from outside", Math.abs(part() - before - 1 / ALONE) < 0.02);
    // They get up again at once, and that is enough.
    inside.lay(inside.people.indexOf(clerk), 0.5);
    on.run(1 / 60);
    on.sure("nobody fills it any more", me.holdup === null);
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

    // In the next shop they put the gun away.
    const gun = me.fight.armed;
    const theirs = stands(on, door, 1, second, first("till", roomOf(second).tills).pay);
    on.run(0.4);
    on.wish(1, { help: true });
    on.run(0.5);
    says(on, "they begin there", me.holdup?.till.key, second.key);
    on.sure("they put the gun away", me.fight.take(TO_HIT));
    on.run(1 / 60);
    on.sure("without the gun it stops", me.holdup === null);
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
    // A shop of the mall that is not there, and a till with nobody behind it.
    friend.seesHoldup(mall.id, NOWHERE);
    leavesNothing(on, () =>
      holding(mall, { clerkAt: () => null }, () => friend.seesHoldup(mall.id, own)),
    );
    says(on, "nobody there has to do anything", up(mall), 0);
    friend.seesHoldup(mall.id, own);
    says(on, "one of the mall", up(mall), 1);
    const [one] = mall.people.filter((p) => (p.up ?? 0) > 0);
    on.sure("behind that till", one !== undefined && one === mall.clerkAt(there.pay));
    on.run(0.5);

    // In the third the friend is there too, but on the ground: that is no help. So far away that the button does not help them up. Then
    // they are out, with the button still down.
    const place = first("till", roomOf(third).tills).pay;
    stands(on, door, 0, third, { a: place.a, b: place.b - 6 });
    stands(on, door, 1, third, place);
    friend.hurt(1000, "fall");
    const seen = () => me.friends.find((f) => f.shop === me.inside?.id)?.state;
    on.until("they see the friend on the ground", 2, () => seen() === "down");
    on.sure("the gun again", me.fight.take(gun));
    on.wish(1, { help: true });
    on.run(1);
    on.sure(`no faster than alone: ${part()}`, Math.abs(part() - 1 / ALONE) < 0.02);
    on.put(1, ...onMapOf(fourth, fourth.wide / 2, -4));
    me.inside = null;
    on.run(0.4);
    says(on, "it stops when they are gone", [me.inside === null, me.holdup === null], [true, true]);

    // And in the fourth they fall themselves: then nobody asks for the till any more, but it stops all the same.
    stands(on, door, 1, fourth, first("till", roomOf(fourth).tills).pay);
    on.run(0.6);
    says(on, "they begin once more", me.holdup?.till.key, fourth.key);
    hero.down = 0.5;
    on.run(1 / 60);
    on.sure("who lies on the ground empties nothing", me.holdup === null);
    on.run(0.5);
  },
};
