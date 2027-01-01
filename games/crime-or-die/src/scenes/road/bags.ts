/**
 * Cash bags: a guest drops their bag out of a car and a friend picks it up, the guest takes the cash of the friend who lies there,
 * and leaves all of it behind when nobody helps them.
 */
import { EMPTY, PLAIN, type Scene } from "../kit";
import { cannot, must, quietRoad, takes } from "./moves";

export const BAGS: Scene = {
  name: "road/bags",
  players: 2,
  world: { ...PLAIN, ...EMPTY },
  from: quietRoad,
  play(on, door) {
    const { bagsIn, bagsSeen } = door;
    const { x, y } = on.spot;
    const [me, friend] = [on.me(1), on.me(0)];
    const moneyOf = (n: number) => on.guest(n).money;
    const [theirs, own] = [moneyOf(0), moneyOf(1)];
    on.sure("both have cash", theirs > 0 && own > 0);

    // It falls on the other side of the door, and everybody sees it.
    const car = on.car("merrow", x + 4, y);
    takes(on, 1, car);
    on.does(1, "Drop your bag");
    on.run(0.3);
    on.sure("the guest has nothing left", moneyOf(1) === 0 && me.score === 0);
    const bag = must("bag on the street", bagsIn(on.town)[0]);
    on.sure("a bag with all of it", bag.much === own);
    on.sure(
      "both pages have it",
      [me, friend].every((w) => bagsSeen(w.town).length === 1),
    );
    // A few steps away nobody can reach it.
    on.put(0, bag.x - 2.6, bag.y);
    on.run(0.2);
    cannot(on, door, 0, "Pick up the bag");
    on.put(0, bag.x - 0.6, bag.y);
    on.run(0.3);
    on.does(0, "Pick up the bag");
    on.run(0.3);
    on.sure("the friend has it now", moneyOf(0) === theirs + own && bagsIn(on.town).length === 0);

    // Who lies there can lose it again: it falls between the two.
    on.does(1, "Get out");
    on.put(1, bag.x + 0.4, bag.y);
    on.run(0.2);
    // Not of somebody who is on their feet.
    cannot(on, door, 1, "Take p0's cash");
    friend.hurt(200, "street");
    on.run(0.4);
    on.does(1, "Take p0's cash");
    on.run(0.4);
    on.sure("the friend has nothing", moneyOf(0) === 0 && on.guest(0).tally.lost === theirs + own);
    on.does(1, "Pick up the bag");
    on.run(0.3);
    on.sure("all of it is the guest's", moneyOf(1) === theirs + own);

    // On foot it falls right before their feet.
    on.does(1, "Drop your bag");
    on.run(0.3);
    on.sure("it lies there again", bagsIn(on.town).length === 1);
    on.does(1, "Pick up the bag");
    on.run(0.3);

    // The guest gives up, and wakes up without it. The bag waits there, also in a save.
    me.hurt(200, "fall");
    on.run(0.3);
    on.sure("the guest gives up", me.giveUp());
    on.run(0.5);
    const { cash } = on.room.save();
    on.sure("the save has the bag", cash.length === 1 && cash[0]?.much === theirs + own);
    on.sure("and the guest has nothing", moneyOf(1) === 0);
  },
};
