/**
 * Jobs for the whole group. In the first scene two of them begin every one of them after each other, so it is there how each begins and
 * what the crew sees of it, and bring a car of the last one to the press. In the second they do the one with the cash van, from the
 * van to the pay.
 */
import type { JobId } from "../door";
import type { Scene, Stage } from "../kit";
import { QUIET } from "./ways";

/** Everybody says yes, and then it begins. */
function begins(on: Stage, id: JobId) {
  const { jobs } = on.town;
  for (const n of [1, 0]) on.sure(`player ${n} is in ${id}`, jobs.join(on.guest(n), id));
  on.sure(`${id} goes on`, jobs.now?.phase === "on");
}
const markOf = (on: Stage, what: string) => {
  const mark = on.me(1).job?.marks.find(([own]) => own === what);
  if (!mark) throw new Error(`There is no ${what} on the map`);
  return { x: mark[1], y: mark[2] };
};

export const JOBS: Scene = {
  name: "indoors/jobs",
  players: 2,
  world: QUIET,
  play(on, { JOB_IDS }) {
    const { town } = on;
    const { jobs } = town;
    // Without the police there is nothing to film.
    on.room.live.police = "normal";
    on.run(0.1);
    const last: JobId = "compact-cars";
    for (const id of [...JOB_IDS.filter((o) => o !== last), last]) {
      begins(on, id);
      on.run(0.6);
      on.sure(`the guest sees where to go for ${id}`, (on.me(1).job?.marks.length ?? 0) > 0);
      if (id !== last) jobs.stop();
    }
    const cars = town.loose.filter((c) => jobs.keeps(c));
    const [one] = cars;
    if (!one) return on.sure("a car of the gang", false);
    on.put(1, one.x - Math.sin(one.dir) * 1.6, one.y + Math.cos(one.dir) * 1.6);
    on.until("the car is on their page", 2, () => on.me(1).loose.length === cars.length);
    on.does(1, `Steal ${one.vehicle.label}`);
    on.until("the guest at the wheel", 1, () => on.guest(1).hero.car !== null);
    // They stand in a row, so it can be the one beside it.
    const { car } = on.guest(1).hero;
    if (!car) return;
    const at = (x: number, y: number) => {
      const own = on.me(1).hero.car;
      for (const c of [own, car]) if (c) Object.assign(c, { x, y, vx: 0, vy: 0, spin: 0 });
    };
    // Off the lot: that wakes the gang. And then in the press.
    at(car.x + 45, car.y);
    on.until("the gang knows", 2, () => jobs.now?.got === 1);
    const { x, y } = markOf(on, "drop");
    at(x, y);
    on.run(0.4);
    const { money } = on.guest(1);
    on.sure("somebody who buys it", on.me(1).sell());
    on.until("a car that is brought", 1, () => jobs.now?.brought === 1);
    on.sure("they are paid", on.guest(1).money > money);
    // The rest burns: then nothing is left to do.
    for (const c of cars) c.damage = 100;
    on.until("the end of it", 2, () => jobs.now?.phase === "over");
    on.run(0.3);
  },
};

export const CASHVAN: Scene = {
  name: "indoors/cashvan",
  players: 2,
  world: QUIET,
  play(on) {
    const { town } = on;
    const { jobs } = town;
    // On a day with a quota, and they did another one already: then it pays less.
    Object.assign(jobs, { quota: 6250, done: ["snow-day"] });
    begins(on, "slow-money");
    const van = town.loose.find((c) => jobs.has(c));
    if (!van) return on.sure("a cash van", false);
    /** Both of them right behind it, side by side. */
    const behind = () => {
      const [cos, sin] = [Math.cos(van.dir), Math.sin(van.dir)];
      const back = van.long / 2 + 0.8;
      for (const [n, side] of [-0.45, 0.45].entries()) {
        on.put(n, van.x - cos * back - sin * side, van.y - sin * back + cos * side);
      }
    };
    // Without an engine it brakes, and its guards get out once it stands.
    van.damage = 50;
    for (let k = 0; k < 40 && jobs.now?.step !== "open"; k++) on.run(0.1, behind);
    on.run(0.4, behind);
    const guards = town.flow.people.walkers.filter((w) => w.hired);
    on.sure("a van that stands, with guards", jobs.now?.step === "open" && guards.length > 0);
    for (const w of guards) w.hurt = true;
    for (const n of [0, 1]) on.wish(n, { help: true });
    for (let k = 0; k < 60 && jobs.now?.step === "open"; k++) on.run(0.1, behind);
    for (const n of [0, 1]) on.wish(n);
    on.run(0.2, behind);
    on.does(1, "Take a sack");
    on.run(0.4, behind);
    on.sure("a sack on their back", on.me(1).job?.carries === true);
    // On the road behind it.
    const [cos, sin] = [Math.cos(van.dir), Math.sin(van.dir)];
    const own = on.car("merrow", van.x - cos * 12, van.y - sin * 12, van.dir);
    on.put(1, own.x - sin * (own.wide / 2 + 0.6), own.y + cos * (own.wide / 2 + 0.6));
    on.until("a car to put it in", 2, () => on.me(1).job?.into === own.vehicle.label);
    on.does(1, `Put it in the ${own.vehicle.label}`);
    on.until("a sack in the car", 1, () => on.me(1).job?.loaded === 1);
    on.does(1, `Steal ${own.vehicle.label}`);
    on.until("the guest at the wheel", 1, () => on.guest(1).hero.car === own);
    const [money, { x, y }] = [on.guest(1).money, markOf(on, "drop")];
    for (const c of [on.me(1).hero.car, own]) {
      if (c) Object.assign(c, { x, y, vx: 0, vy: 0, spin: 0 });
    }
    on.until("a sack that is brought", 3, () => jobs.now?.brought === 1);
    on.sure("they are paid", on.guest(1).money > money);
    on.run(0.3);
  },
};
