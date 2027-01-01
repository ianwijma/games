/**
 * The day, the quota and a save. In the first scene a day begins, they look at the jobs on the table, somebody brings the quota to a
 * bank, and they load the game again in the middle of that day. In the second they feed the pig and go on to the night, buy a car and
 * something for themselves, and wake up on the next day.
 */
import type { JobId } from "../door";
import type { Scene } from "../kit";
import { Round } from "../round";
import { first, QUIET, stands } from "./ways";

const dollars = (much: number) => `$${much.toLocaleString("en")}`;

export const DAY: Scene = {
  name: "indoors/day",
  players: 2,
  world: QUIET,
  from: (city, { homesOf }) => first("home", homesOf(city)),
  play(on, door) {
    const round = new Round(on, door, "quota");
    const { run } = round;
    on.run(0.1);
    round.begins(1);
    on.run(0.4);
    // The jobs of today lie on a table in there. Nobody begins one from the other side of the room.
    const job = (id: JobId, what: "join" | "leave") => ({ type: "job", id, what }) as const;
    const [one, two, three] = ["swing-shift", "compact-cars", "reality-check"] as const;
    round.refuses("a job far from the table", 1, job(one, "join"));
    round.goes(1, 19.9, 10.8);
    const jobs = door.jobsOf(on.room.live.town);
    const pays: number[] = [];
    for (const id of [one, two]) {
      for (const n of [1, 0]) round.asks(n, job(id, "join"));
      on.run(0.2);
      on.sure(`${id} goes on`, jobs.now?.id === id && jobs.now.phase === "on");
      pays.push(jobs.now?.pay ?? 0);
      for (const n of [1, 0]) round.asks(n, job(id, "leave"));
    }
    round.refuses("a third job on one day", 1, job(three, "join"));
    on.sure("both of them had something to pay", Math.min(...pays) > 0);
    on.run(0.4);
    on.sure("the clock waits for them", run.until === 0);
    // The first one who goes out starts it.
    round.goesOut(0);
    on.until("the clock of the day runs", 1, () => run.until > 0);
    const bank = first("bank", door.banksOf(on.city));
    const till = first("teller", door.roomOf(bank).tills);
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
    const isBox = (d: { from: string; what: string }) => d.from !== "" && d.what !== "bullets";
    const find = first("box to pick up", supplies.all, isBox);
    on.run(0.2);
    on.put(0, find.x, find.y);
    on.until("something that they picked up", 1, () => supplies.away().length === 1);
    const { home } = on.room.live;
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
    on.until("the town knows that they are in there", 1, () => on.guest(1).shop !== 0);
    // While the police want them no teller takes it.
    on.me(1).town.suspects(on.me(1), 1);
    on.until("the police want them", 1, () => on.me(1).heat > 0);
    on.sure("they are told why", on.me(1).unwanted === "wary");
    on.sure("the teller does not take it", !on.me(1).deposit());
    on.run(0.2);
    on.sure("so they still have it", on.guest(1).money === run.quota && run.banked === 0);
    on.town.police.forgives(on.guest(1));
    on.until("nobody wants them any more", 1, () => on.me(1).heat === 0);
    on.does(1, `Bank ${dollars(run.quota)}`);
    on.until("the quota", 1, () => run.banked >= run.quota);
    // Also what was in the box.
    const { money } = on.guest(0);
    round.loads();
    on.run(0.5);
    on.sure("the same day after a load", round.run.day === 1 && round.run.phase === "day");
    on.sure("with their cash", money >= 90 && on.guest(0).money === money);
    on.sure("with what is in the bank", round.run.wallet === run.quota);
    on.sure("in the same car", on.guest(0).hero.car?.id === own.id);
    const { loose, stands: city, supplies: found } = on.town;
    const hasBox = loose.some((c) => c.id === lorry.id && c.trailer?.kind === "box");
    on.sure("the lorry has its trailer", hasBox);
    on.sure("the bag lies there", found.bags.length === 1);
    on.sure("the lamp is broken", city.taken.has(lamp.key));
    // They have enough, and do not want to wait for the evening.
    for (const n of [0, 1]) round.asks(n, { type: "ready", on: true });
    on.until("the night", 1, () => round.run.phase === "night");
    on.sure("what they had on them is lost", round.run.report?.rows[0]?.lost === money);
    on.run(0.3);
    on.sure("everybody is in the safehouse", on.guest(1).shop !== 0);
  },
};

export const NIGHT: Scene = {
  name: "indoors/night",
  players: 2,
  world: QUIET,
  from: (city, { homesOf }) => first("home", homesOf(city)),
  play(on, door) {
    const round = new Round(on, door, "quota");
    const { run } = round;
    on.run(0.1);
    round.begins(0);
    // A short day: all they need goes into the pig, and then nobody wants to wait for the evening.
    const much = 9000;
    on.guest(1).earned(much);
    round.goes(1, 18, 2.6);
    on.until("the guest has the cash", 1, () => on.me(1).score >= much);
    on.does(1, `Bank ${dollars(much)}`);
    on.run(1.1);
    on.sure("the quota", run.banked === much);
    round.goesOut(0);
    on.until("the clock of the day runs", 1, () => run.until > 0);
    for (const n of [0, 1]) round.asks(n, { type: "ready", on: true });
    on.until("the night", 1, () => run.phase === "night");
    on.sure("a report of that day", run.report?.banked === much && run.sums.length === 2);
    on.run(0.4);
    // A car for the first place in the garage, out of the wallet of the team.
    round.goes(0, 5, 4);
    round.goes(1, 32.8, 11.6);
    on.run(1.2);
    const cars = on.me(0).offer()?.goods ?? [];
    const car = cars.findIndex((g) => g.name.includes("Mulligan"));
    on.sure("the owner buys a car", on.me(0).buy(car));
    const goods = on.me(1).offer()?.goods ?? [];
    for (const id of ["vest", "cars"]) {
      const k = goods.findIndex((g) => g.up?.id === id);
      on.sure(`the guest buys ${id}`, on.me(1).buy(k));
    }
    on.until("a car in the garage", 1, () => round.head.garage[0]?.stands === "in");
    on.sure("something for everybody, and for one of them", run.ups.cars === 1);
    on.until("the vest is theirs", 1, () => on.me(1).ups.vest === 1);
    on.sure("the wallet pays", run.wallet < much - 2500);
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
