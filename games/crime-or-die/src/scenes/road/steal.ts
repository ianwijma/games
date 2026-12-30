/**
 * Stealing: a friend stops a car in the traffic, a guest pulls the driver out of it, the friend rides along, the guest jumps out at
 * speed and the friend takes the wheel. Then the guest takes a car that is parked.
 */
import type { Scene } from "../kit";
import { cannot, wheelOf } from "./moves";

export const STEAL: Scene = {
  name: "road/steal",
  players: 2,
  play(on, door) {
    const { speedOf } = door;
    const me = on.me(1);
    const { spot, room } = on;
    // Taking a car is a crime, and who saw it says so.
    room.live.police = "normal";
    for (const { mirror } of room.pages) mirror.strength = "normal";
    const far = (o: { x: number; y: number }) => Math.hypot(o.x - spot.x, o.y - spot.y);
    const [body] = me.flow.bodies
      .filter((b) => b.vehicle && b.service === undefined && !b.trailer && b.v > 4)
      .filter((b) => b.vehicle?.family !== "bike" && b.vehicle?.family !== "emergency")
      .sort((a, b) => far(a) - far(b));
    on.sure("a car that drives close by", body !== undefined);
    if (!body?.vehicle) return;
    const { label, wide, long } = body.vehicle;
    // It brakes for who stands on the road.
    const ahead = long / 2 + 12;
    on.put(0, body.x + body.dx * ahead, body.y + body.dy * ahead);
    on.until("a car that waits for them", 4, () => body.v < 0.5);
    const off = wide / 2 + 0.6;
    on.put(1, body.x + body.dy * off, body.y - body.dx * off);
    on.does(1, `Steal ${label}`);
    on.run(0.4);
    const car = wheelOf(on, 1);
    const real = on.guest(1).hero.car;
    on.sure("the driver is out of it", real !== null && !real.driven);
    on.put(0, car.x - Math.sin(car.dir) * off, car.y + Math.cos(car.dir) * off);
    on.run(0.2);
    on.does(0, `Ride along in ${label}`);
    on.run(0.2);
    // Only once nobody drives it any more.
    cannot(on, door, 0, "Take the wheel");
    on.wish(1, { gas: 1, turn: 0.4 });
    on.run(0.8);
    on.wish(1, { gas: 1, turn: -0.4 });
    on.until("a car that is fast enough to jump out of", 3, () => speedOf(car) > 7);
    on.does(1, "Jump out");
    on.wish(1);
    on.run(0.3);
    on.sure("the guest rolls over the street", me.hero.down > 0);
    on.does(0, "Take the wheel");
    on.wish(0, { brake: 1 });
    on.run(0.8);
    on.sure("the friend drives now", on.guest(0).hero.car === real);
    on.wish(0);
    // Back on their feet, beside one that is parked.
    on.until("the guest is up again", 3, () => me.hero.down <= 0 && me.hero.z <= 0);
    const parked = me.near.kerbs.find((k) => k.what === "car" && !me.taken.has(k.key));
    on.sure("a parked car close by", parked !== undefined);
    if (!parked) return;
    on.put(1, parked.x + parked.dy * 1.6, parked.y - parked.dx * 1.6);
    on.run(0.2);
    on.does(1, `Steal ${me.within()?.label}`);
    on.run(0.1);
    on.sure("they sit in it", me.hero.car?.x === parked.x && me.hero.car.y === parked.y);
    on.wish(1, { gas: 1, hand: true, turn: 1 });
    on.run(1);
    on.sure("it is gone from the kerb for everybody", on.town.stands.taken.has(parked.key));
  },
};
