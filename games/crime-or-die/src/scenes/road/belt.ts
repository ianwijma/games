/**
 * A seatbelt and a helmet: when somebody can put one on, and what it does. A guest puts their seatbelt on, with a friend beside them who
 * has none. Then the friend takes a bike and a helmet, and falls until it flies off. The last fall of each says what threw them.
 */
import { ifs, says, when } from "../ifs";
import { EMPTY, PLAIN, type Scene } from "../kit";
import { doorOf, quietRoad, takes } from "./moves";

export const BELT: Scene = {
  name: "road/belt",
  players: 2,
  world: { ...PLAIN, ...EMPTY },
  from: quietRoad,
  play(on) {
    const [me, friend] = [on.me(1), on.me(0)];
    const { x, y } = on.spot;
    const wears = () => me.canWear();
    says(on, "nothing on foot", [wears(), me.wear(), me.belted], [null, false, false]);

    const car = on.car("merrow", x + 6, y);
    on.run(0.3);
    const own = takes(on, 1, car);
    const { x: dx, y: dy } = doorOf(car, -car.wide - 0.6);
    on.put(0, dx, dy);
    on.run(0.4);
    on.does(0, "Ride along in Merrow");
    on.run(0.2);
    says(on, "none for who rides along", [friend.canWear(), friend.wear()], [null, false]);
    says(on, "a seatbelt", wears(), { what: "belt", on: false });
    ifs(on, wears, [
      ["while they lie there", me.hero, { down: 0.5 }, null],
      ["while they fly", me.hero, { z: 0.7 }, null],
      ["when they are down", me.vitals, { condition: "down" }, null],
      ["in a car in the water", own, { sunk: 0.2 }, null],
    ]);
    on.does(1, "Put your seatbelt on");
    says(on, "it is on", [me.belted, wears()], [true, { what: "belt", on: true }]);
    on.run(0.2);
    on.does(1, "Take your seatbelt off");
    says(on, "it is off", [me.belted, wears()], [false, { what: "belt", on: false }]);
    says(on, "it says that they did", me.wear(), true);
    on.sure("they get out", me.leave() && friend.leave());
    says(on, "and it is off", [me.belted, wears()], [false, null]);
    on.run(0.3);

    const bike = on.car("gravelgrin", x + 18, y);
    on.run(0.2);
    takes(on, 0, bike);
    const helmet = () => friend.canWear();
    says(on, "a helmet", helmet(), { what: "helmet", on: false });
    on.does(0, "Put a helmet on");
    says(on, "it is on", [friend.helmet, helmet()], [true, { what: "helmet", on: true }]);
    on.sure("off the bike", friend.leave());
    on.run(0.3);
    says(on, "it stays on", helmet(), { what: "helmet", on: true });
    ifs(on, helmet, [
      ["while they ride along", friend.hero, { rides: own }, null],
      ["while they lie there", friend.hero, { down: 0.5 }, null],
    ]);

    /** Both fall alike, side by side, further on where nothing stands in their way. */
    const [fx, fy] = [x + 28, y - 1];
    const fall = () => {
      for (const n of [0, 1]) {
        on.put(n, fx, fy + n * 2);
        Object.assign(on.me(n).hero, { vx: 14, vy: 0, z: 1.2, vz: 2, down: 1.4 });
        on.me(n).vitals.health = 100;
      }
      on.run(1.2);
      return [friend, me].map((who) => 100 - who.vitals.health) as [number, number];
    };
    const [soft, hard] = fall();
    on.sure(`it hurts less: ${soft} and ${hard}`, soft > 1 && Math.abs(soft / hard - 0.4) < 0.05);
    for (let k = 0; k < 8 && friend.helmet; k++) fall();
    says(on, "it flew off", [friend.helmet, friend.helmetsLost, me.helmetsLost], [false, 1, 0]);
    // The other way to get rid of it.
    on.until("back on their feet", 3, () => friend.hero.down <= 0 && friend.hero.z <= 0);
    friend.helmet = true;
    on.does(0, "Take your helmet off");
    says(on, "off again", [friend.helmet, helmet()], [false, null]);

    // What threw them is why it hurts to come down, but not for ever.
    const why = () => {
      for (const who of [friend, me]) who.vitals.health = 100;
      me.throws("crash");
      on.run(3.2);
      friend.throws("crash");
      for (const n of [0, 1]) {
        on.put(n, fx, fy + n * 2);
        Object.assign(on.me(n).hero, { vx: 14, vy: 0, z: 1.2, vz: 2, down: 1.4 });
        on.me(n).vitals.health = 1;
      }
      on.until("that was the last bit for both", 2, () => friend.helpless && me.helpless);
      return [friend.how, me.how];
    };
    says(on, "why", why(), ["crash", "fall"]);
    says(on, "nothing for who is down", when(friend.hero, { down: 0 }, helmet), null);
    on.run(0.3);
  },
};
