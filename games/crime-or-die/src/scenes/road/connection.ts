/**
 * When a connection breaks. In the first scene a guest who drives is gone for a moment and still sits at the wheel, and then for so long
 * that the friend beside them drives on. In the second one the owner of the room is away: the city waits, and what a guest did
 * meanwhile counts after that. In the third one a guest loads the page again, once at the wheel and once beside who drives, and in the
 * last one while they are down.
 *
 * The whole game runs round all of them: only that knows that whoever is away has nothing new to say.
 */
import type { Loose } from "../door";
import { type Door, EMPTY, PLAIN, type Scene, type Stage } from "../kit";
import { Round } from "../round";
import { cannot, doorOf, must, quietRoad, takes, wheelOf } from "./moves";

/** What everybody begins with, what the guest pays for something, and what is left of their vest. */
const [POCKET, PRICE, VEST] = [250, 40, 40] as const;

/** Lamps and signs round a player, that they can break. */
const breakable = (on: Stage, n: number) =>
  on.me(n).near.kerbs.filter((k) => k.what === "loose" && !on.me(n).taken.has(k.key));
/** Somebody breaks the first of those, on their own page. */
function breaks(on: Stage, n: number): string {
  const lamp = must("lamp to break", breakable(on, n)[0]);
  on.me(n).town.smash(lamp, 4, 0);
  return lamp.key;
}
/** In the town. Breaking a lamp brings a few dollars, so it is not exactly the price. */
function hasPaidOnce(on: Stage): boolean {
  const less = POCKET - on.guest(1).money;
  return less > PRICE / 2 && less <= PRICE;
}
const isGone = (on: Stage, { goneIn }: Door, key: string) => goneIn(on.town).has(key);
/** Somebody gets in beside who drives this car. */
function joins(on: Stage, n: number, car: Loose) {
  const { x, y } = doorOf(car, -car.wide - 0.6);
  on.put(n, x, y);
  on.run(0.3);
  on.does(n, `Ride along in ${car.vehicle.label}`);
  on.until("they sit beside who drives", 1, () => on.guest(n).hero.rides === car);
}

export const LOST: Scene = {
  name: "road/lost",
  players: 2,
  from: quietRoad,
  play(on, door) {
    new Round(on, door, "roam");
    const { x, y } = on.spot;
    const car = on.car("merrow", x + 6, y);
    const own = takes(on, 1, car);
    joins(on, 0, car);
    on.wish(1, { gas: 1 });
    on.run(0.5);
    let lamp = "";
    on.room.lose(on.page(1), 0.8, () => {
      // Not within a second: they can be back at any moment.
      cannot(on, door, 0, "Take the wheel");
      on.me(1).town.pay(PRICE);
      lamp = breaks(on, 1);
      on.sure("the town did not hear of it", on.guest(1).money === POCKET);
    });
    on.until("what they broke is broken for everybody", 1, () => isGone(on, door, lamp));
    on.run(0.3);
    on.sure("they paid once", hasPaidOnce(on));
    on.sure("they still drive", wheelOf(on, 1) === own && on.guest(1).hero.car === car);

    // Now it takes longer.
    let from = 0;
    on.room.lose(on.page(1), 3, () => {
      on.sure("the car stands still", door.speedOf(car) === 0);
      from = car.x;
      on.does(0, "Take the wheel");
      lamp = breaks(on, 0);
      on.wish(0, { gas: 0.4 });
    });
    on.wish(1);
    on.until("the guest is out of the car", 1, () => on.me(1).hero.car === null);
    on.sure("the friend drives it", on.guest(0).hero.car === car && on.guest(1).hero.car === null);
    on.sure("the guest knows what broke meanwhile", on.me(1).taken.has(lamp));
    on.run(0.6);
    on.sure("it drove on without them", car.x > from + 3 && on.me(1).hero.car === null);
  },
};

export const WAITS: Scene = {
  name: "road/waits",
  players: 2,
  from: quietRoad,
  play(on, door) {
    new Round(on, door, "roam");
    const { live } = on.room;
    const car = on.car("merrow", on.spot.x + 6, on.spot.y);
    const beside = doorOf(car);
    on.put(1, beside.x, beside.y);
    on.wish(0, { toward: Math.PI, push: 0.8 });
    on.run(0.6);
    const { time } = live;
    const { x } = on.guest(0).hero;
    let lamp = "";
    door.ownerAway(on.room, 1.6, () => {
      on.does(1, `Steal ${car.vehicle.label}`);
      on.me(1).town.pay(PRICE);
      lamp = breaks(on, 1);
    });
    // Nobody took over, and nothing of that got there.
    on.sure("the city waited", on.room.live === live && live.time === time);
    on.sure("the owner did too", on.guest(0).hero.x === x);
    const { hero, money } = on.guest(1);
    on.sure("nobody drives in the town", hero.car === null && money === POCKET);
    on.sure("nothing broke there", !isGone(on, door, lamp));
    on.until("the guest drives there too", 1, () => on.guest(1).hero.car === car);
    on.wish(1, { gas: 1 });
    on.run(1);
    on.sure("it goes on from there", live.time > time + 1 && live.time < time + 2.5);
    on.sure("the owner walks on", on.guest(0).hero.x < x - 1);
    on.sure("it broke", isGone(on, door, lamp));
    on.sure("the guest paid once", hasPaidOnce(on));
    on.sure("and drives off", door.speedOf(wheelOf(on, 1)) > 3);
  },
};

export const RELOADS: Scene = {
  name: "road/reloads",
  players: 2,
  from: quietRoad,
  play(on, door) {
    new Round(on, door, "roam");
    const { x, y } = on.spot;
    const car = on.car("merrow", x + 6, y);
    door.arm(on.me(1), "pistol");
    on.me(1).hurt(30, "fall");
    on.me(1).vitals.armour = VEST;
    on.me(1).town.pay(PRICE);
    const lamp = breaks(on, 1);
    takes(on, 1, car);
    joins(on, 0, car);
    const { done, health, armour, gear } = on.guest(1);
    on.sure("they are hurt, with a vest on", health < 100 && health > 0 && armour === VEST);
    const old = on.page(1);
    // This never leaves the old page.
    old.me.town.pay(PRICE);
    door.guestReloads(on.room, 1, 0.8);
    on.sure("a page that knows nothing yet", on.page(1) !== old && on.page(1).world === null);
    on.until("they are in the city again", 1, () => on.page(1).world !== null);
    const me = on.me(1);
    on.sure("as they were", Math.abs(me.vitals.health - health) <= 1);
    on.sure("with their vest", me.vitals.armour === VEST);
    on.sure("with their gun", String(me.fight.gear) === String(gear));
    on.sure("and their cash", hasPaidOnce(on) && me.score === on.guest(1).money);
    on.sure("what broke before is broken", me.taken.has(lamp));
    // Until then it was only a moment, so nobody takes their place.
    cannot(on, door, 0, "Take the wheel");
    on.until("they sit in their car again", 4, () => me.hero.car !== null);
    on.sure("in the town they never left it", on.guest(1).hero.car === car);
    on.wish(1, { gas: 1 });
    on.run(0.5);
    on.wish(1, { hand: true });
    on.until("it stands still", 3, () => door.speedOf(wheelOf(on, 1)) < 0.5);
    on.does(1, "Get out");
    on.wish(1);
    on.until("the town hears the new page", 1, () => on.guest(1).hero.car === null);
    on.sure("and counts on", on.guest(1).done > done);

    // The same beside who drives.
    on.until("the friend sees that too", 1, () => on.me(0).canTakeWheel());
    on.does(0, "Take the wheel");
    on.run(0.3);
    joins(on, 1, car);
    door.guestReloads(on.room, 1, 0.6);
    on.until("they sit beside the friend again", 5, () => on.page(1).world?.hero.rides != null);
    on.sure("in the town too", on.guest(1).hero.rides === car && on.guest(0).hero.car === car);
  },
};

export const LIES: Scene = {
  name: "road/lies",
  players: 2,
  world: { ...PLAIN, ...EMPTY },
  from: quietRoad,
  play(on, door) {
    new Round(on, door, "roam");
    const down = () => on.guest(1).pose?.state === "down";
    on.me(1).hurt(200, "fall");
    on.until("the guest lies there", 3, down);
    on.put(0, on.me(1).hero.x + 1, on.me(1).hero.y);
    on.wish(0, { help: true });
    on.until("a friend helped them up", door.HELP_TIME + 1, () => on.guest(1).helped === 1);
    on.wish(0);
    on.until("they stand again", 1, () => on.me(1).vitals.condition === "up");
    on.me(1).hurt(200, "fall");
    on.until("they lie there again", 3, down);
    // And at the beginning of this round they were in a cell once: these two are what is left of that.
    on.guest(1).jails = 1;
    on.guest(1).tally.arrests = 1;
    door.guestReloads(on.room, 1, 0.6);
    on.until("they are in the city again", 1, () => on.page(1).world !== null);
    // What happened to them before is no news for a page that is new.
    const me = on.me(1);
    on.run(0.5);
    on.sure("nobody helped them up a second time", me.vitals.condition === "down" && down());
    on.sure("and nobody arrests them for it again", !me.arrested);
    on.sure("they still have their cash", me.score === POCKET);
  },
};
