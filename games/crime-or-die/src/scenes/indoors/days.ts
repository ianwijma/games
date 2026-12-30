/**
 * The day, the quota and a save. In the first scene a day begins, somebody brings the quota to a bank, and they load the game again in
 * the middle of that day. In the second they are in the safehouse at night, buy a car and something for themselves there, and go on to
 * the next day.
 */
import type { Scene } from "../kit";
import { Round } from "./round";
import { first, QUIET, stands } from "./ways";

export const DAY: Scene = {
  name: "indoors/day",
  players: 2,
  world: QUIET,
  from: (city, { homesOf }) => first("home", homesOf(city)),
  play(on, door) {
    const round = new Round(on, door);
    const { run } = round;
    on.run(0.1);
    round.begins(1);
    on.run(1.2);
    on.sure("the clock waits for them", run.until === 0);
    // The first one who goes out starts it.
    const { home } = on.room.live;
    on.me(0).inside = null;
    on.put(0, home.x, home.y);
    on.until("the clock of the day runs", 1, () => run.until > 0);
    const bank = first("bank", door.banksOf(on.city));
    const [till] = door.roomOf(bank).tills;
    if (!till) return on.sure("a teller", false);
    on.me(1).inside = null;
    on.put(1, ...door.bankDoor(bank));
    on.guest(1).earned(run.quota);
    // Meanwhile the owner leaves something of everything behind, for the save: a bag, a lamp that broke, something that they
    // picked up, a lorry with its trailer, and the car they sit in.
    on.guest(0).earned(40);
    on.run(0.2);
    on.does(0, "Drop your bag");
    const lamp = first("lamp", on.me(0).near.kerbs, (k) => k.what === "loose");
    on.me(0).town.smash(lamp, 4, 0);
    on.me(0).hurt(30, "fall");
    const { supplies } = on.town;
    const find = first(
      "box to pick up",
      supplies.all,
      (d) => d.from !== "" && d.what !== "bullets",
    );
    on.run(0.2);
    on.put(0, find.x, find.y);
    on.until("something that they picked up", 1, () => supplies.away().length === 1);
    const lorry = on.car("goliard", home.x + 30, home.y);
    on.town.hangs(lorry, "box");
    const own = on.car("merrow", home.x, home.y);
    own.damage = 20;
    on.put(0, own.x, own.y + own.wide / 2 + 0.6);
    on.run(0.3);
    on.does(0, `Steal ${own.vehicle.label}`);
    on.guest(0).earned(90);
    on.until("the bank is furnished", 1, () => on.me(1).shops.has(bank.key));
    stands(on, door, 1, bank, till.pay);
    on.until("the guest has the cash", 1, () => on.me(1).score >= run.quota);
    on.run(0.1);
    on.does(1, `Bank $${run.quota.toLocaleString("en")}`);
    on.until("the quota", 1, () => run.banked >= run.quota);
    // Also what was in the box.
    const { money } = on.guest(0);
    round.loads();
    on.run(0.5);
    on.sure("the same day after a load", round.run.day === 1 && round.run.phase === "day");
    on.sure("with their cash", money >= 90 && on.guest(0).money === money);
    on.sure("with what is in the bank", round.run.wallet === run.quota);
    on.sure("in the same car", on.guest(0).hero.car?.id === own.id);
    on.sure(
      "the lorry has its trailer",
      on.town.loose.some((c) => c.trailer?.kind === "box"),
    );
    on.sure("the bag lies there", on.town.supplies.bags.length === 1);
    on.sure("the lamp is broken", on.town.stands.taken.has(lamp.key));
    // They have enough, and do not want to wait for the evening.
    for (const n of [0, 1]) round.asks(n, { type: "ready", on: true });
    on.until("the night", 1, () => round.run.phase === "night");
    on.sure("what they had on them is lost", round.run.report?.rows[0]?.lost === money);
    on.run(0.4);
    on.sure("everybody is in the safehouse", on.guest(1).shop !== 0);
  },
};

export const NIGHT: Scene = {
  name: "indoors/night",
  players: 2,
  world: QUIET,
  from: (city, { homesOf }) => first("home", homesOf(city)),
  play(on, door) {
    const round = new Round(on, door);
    const { run } = round;
    // They did it, and earned a lot.
    Object.assign(run, { phase: "night", banked: 9000, total: 9000, wallet: 9000 });
    on.run(0.8);
    // A car for the first place in the garage, out of the wallet of the team.
    round.goes(0, 5, 4);
    round.goes(1, 32.8, 11.6);
    on.run(1.2);
    const car =
      on
        .me(0)
        .offer()
        ?.goods.findIndex((g) => g.name.includes("Mulligan")) ?? -1;
    on.sure("the owner buys a car", on.me(0).buy(car));
    const goods = on.me(1).offer()?.goods ?? [];
    for (const id of ["vest", "cars"]) {
      const k = goods.findIndex((g) => g.up?.id === id);
      on.sure(`the guest buys ${id}`, on.me(1).buy(k));
    }
    on.until("a car in the garage", 1, () => round.head.garage[0]?.stands === "in");
    on.sure("something for everybody, and for one of them", run.ups.cars === 1);
    on.until("the vest is theirs", 1, () => on.me(1).ups.vest === 1);
    on.sure("the wallet pays", run.wallet < 9000 - 2500);
    // Whoever stands there is ready, and then it is the next day.
    round.goes(0, 26, 6.4);
    round.goes(1, 28, 6.4);
    on.until("everybody is ready", 1, () => run.yes.length === 2);
    on.until("the next day", 4, () => run.phase === "wait" && run.day === 2);
    round.begins(0);
    on.until("their own car waits outside", 1, () => on.room.live.ownCar(0) !== null);
    round.loads();
    on.run(0.5);
    on.sure("their car is there after a load", on.room.live.ownCar(0) !== null);
    const { home } = on.room.live;
    const { hero } = on.guest(1);
    on.sure("they begin there", Math.hypot(hero.x - home.x, hero.y - home.y) < 60);
  },
};
