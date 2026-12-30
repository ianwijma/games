/**
 * Driving and crashing: head-on into the lorry of a friend with a seatbelt on, a trailer that is dropped and picked up again, over a
 * ramp on a bike, and with a pickup into somebody on foot and a car that stands there.
 */
import { PLAIN, type Scene } from "../kit";
import { cannot, goes, quietRoad, takes, wheelOf } from "./moves";

const { PI } = Math;

export const CRASH: Scene = {
  name: "road/crash",
  players: 2,
  // People, but no traffic: that would drive into it at another moment for every small change. `road/steal` has traffic.
  world: { ...PLAIN, traffic: 0 },
  from: quietRoad,
  play(on, door) {
    const { FOLK, lookOf, speedOf } = door;
    const { x, y } = on.spot;
    const { town } = on;
    const me = on.me(1);
    const small = on.car("merrow", x + 8, y);
    const big = on.car("goliard", x + 24, y, PI);
    town.hangs(big, "box");
    const bike = on.car("gravelgrin", x - 6, y + 3);
    // Both get in at the same time.
    on.put(0, big.x, y + big.wide / 2 + 0.6);
    on.put(1, small.x, y - small.wide / 2 - 0.6);
    on.run(0.3);
    on.does(0, `Steal ${big.vehicle.label}`);
    on.does(1, `Steal ${small.vehicle.label}`);
    on.run(0.2);
    on.does(1, "Put your seatbelt on");
    goes(wheelOf(on, 1), small.x, y + 0.3, 0, 11);
    goes(wheelOf(on, 0), big.x, y, PI, 3);
    on.wish(0, { gas: 1 });
    // Nobody leaves a trailer behind while they drive: there is no button for it, and it does not come off.
    on.run(0.1);
    cannot(on, door, 0, "Drop the trailer");
    on.sure("the trailer stays on", !on.me(0).drop());
    on.until("the two hit each other", 2, () => small.damage > 10);
    on.wish(0, { hand: true });
    on.run(0.3);
    on.sure("the seatbelt holds", me.hero.car !== null);
    on.sure("the guest feels it", me.vitals.health < 100);
    on.sure("it is no wreck", small.damage < 100);
    on.does(1, speedOf(wheelOf(on, 1)) > 4 ? "Jump out" : "Get out");
    on.run(0.1);
    town.remove(small);

    // The friend leaves the trailer behind and is a bit further at once: whoever stands still has it hooked on again (issue 271).
    const lorry = wheelOf(on, 0);
    goes(lorry, lorry.x, lorry.y, lorry.dir);
    on.run(0.1);
    on.does(0, "Drop the trailer");
    const [c, s] = [Math.cos(lorry.dir), Math.sin(lorry.dir)];
    goes(lorry, lorry.x + c * 4, lorry.y + s * 4, lorry.dir);
    on.until("a trailer on its own", 1, () => town.trailers.length === 1 && big.trailer === null);
    const ramp = on.car("ramptruck", x + 40, y + 3);
    on.until("the guest is on their feet", 3, () => me.hero.down <= 0 && me.hero.z <= 0);
    const own = takes(on, 1, bike);
    // Backwards onto it, while the guest rides over the ramp.
    on.wish(0, { brake: 1 });
    on.does(1, "Put a helmet on");
    goes(own, ramp.x - ramp.long / 2 - 4, ramp.y, 0, 14);
    on.until("the bike flies", 2, () => own.h > 1.5);
    on.until("and it lands", 3, () => own.h < 0.1);
    on.until("the lorry has its trailer back", 2, () => big.trailer !== null);
    on.wish(0);

    // Over somebody who walks there, and into a car that stands there.
    const pickup = on.car("mulligan", x - 8, y);
    if (me.hero.car) on.does(1, speedOf(me.hero.car) > 4 ? "Jump out" : "Get out");
    on.until("the guest is on their feet again", 3, () => me.hero.down <= 0 && me.hero.z <= 0);
    const truck = takes(on, 1, pickup);
    const [kind] = FOLK;
    const walker = kind && town.flow.people.join(x + 3, y, lookOf(kind, 5));
    if (!walker) throw new Error("Nobody walks here");
    const stands = on.car("tamsin", x + 11, y + 1, 0.5);
    goes(truck, x - 8, y, 0, 14);
    on.wish(1, { gas: 1 });
    on.until("a dent in both", 2, () => stands.damage > 0 && pickup.damage > 0);
    on.sure("somebody lies there", walker.state === "fly" || walker.state === "lie");
    on.wish(1, { hand: true });
    on.run(0.4);
  },
};
