/**
 * Snow: the job Snow Day, in the snow. A guest asks for it at the table in the safehouse, drives the van of the bakery over a street
 * with snow on it, opens the big door of the warehouse from inside with a friend while the guards wake up, loads sacks and brings them
 * to the launderette, where both are paid for each of them.
 */
import { EMPTY, PLAIN, type Scene } from "../kit";
import { goes, must, quietRoad, wheelOf } from "./moves";

export const SNOW: Scene = {
  name: "road/snow",
  players: 2,
  world: { ...PLAIN, ...EMPTY, weather: "snow" },
  from: quietRoad,
  play(on, { asksJob, beforeBoard, densOf, depotOf, inUnit, jobIn, onMapOf, speedOf }) {
    const { town, room } = on;
    const [me, friend] = [on.me(1), on.me(0)];
    const step = () => jobIn(town)?.step;

    // Not from the street. Whoever begins it has to be at the table, and a friend can say yes from anywhere.
    on.sure("nobody gets it on the street", asksJob(room.live, "p1", "snow-day") !== null);
    on.sure("so there is no job", jobIn(town) === null);
    const den = must("safehouse", densOf(on.city)[0]);
    me.comeHome(den, 1, false);
    on.run(0.2);
    const [tx, ty] = beforeBoard(den);
    on.put(1, tx, ty);
    let reads = false;
    // What the screen does then is in `room/game.tsx`.
    me.talk = (at) => {
      reads = at === "board";
    };
    on.run(0.3);
    on.does(1, "Look at the jobs");
    me.talk = null;
    on.sure("they read what lies there", reads);
    for (const who of ["p1", "p0"]) {
      on.sure(`${who} is in the crew`, asksJob(room.live, who, "snow-day") === null);
    }
    me.arrive(on.spot.x, on.spot.y);
    on.run(0.3);
    const markOf = (what: string) => me.job?.marks.find(([k]) => k === what);
    const [, hx, hy] = markOf("place") ?? ["", 0, 0];
    const { hall, depot } = depotOf(on.city, hx, hy);
    const real = must(
      "van of the bakery",
      town.loose.find((c) => c.vehicle.name === "breadbox"),
    );
    on.sure("the crew sees where the van waits", markOf("goal") !== undefined);

    // On the snow the van slides through the bend.
    const side = real.wide / 2 + 0.6;
    on.put(1, real.x + Math.sin(real.dir) * side, real.y - Math.cos(real.dir) * side);
    on.run(0.4);
    on.does(1, "Steal Breadbox");
    on.until("the crew has the van", 1, () => markOf("goal") === undefined);
    const van = wheelOf(on, 1);
    goes(van, on.spot.x, on.spot.y, 0, 14);
    on.wish(1, { gas: 1, turn: 0.6 });
    on.run(0.5);
    on.wish(1, { brake: 1 });
    on.run(0.5);
    on.wish(1);
    on.sure("it cannot stop at once", speedOf(van) > 4);

    // Before the big door, and in at the chain. Who stood guard by day is down, the others come out of the office.
    const { bay, chain, gate } = depot;
    const mid = (gate.a0 + gate.a1) / 2;
    const inward = Math.atan2(hall.ux, -hall.uy);
    const before = onMapOf(hall, mid, -7);
    goes(van, before[0], before[1], inward);
    on.run(0.3);
    on.does(1, "Get out");
    const stands = (n: number, a: number, b: number) => {
      const [x, y] = onMapOf(hall, a, b);
      on.put(n, x, y);
      const own = on.me(n);
      own.inside = own.shops.get(hall.key) ?? null;
    };
    const there = () => {
      stands(1, chain.a - 0.4, chain.b);
      stands(0, chain.a + 0.4, chain.b);
      for (const w of [me, friend]) w.vitals.health = 100;
    };
    for (const w of town.flow.people.walkers) if (w.hired) w.hurt = true;
    on.run(0.3, there);
    for (const n of [0, 1]) on.wish(n, { help: true });
    for (let k = 0; k < 28 && step() !== "load"; k++) on.run(0.2, there);
    for (const n of [0, 1]) on.wish(n);
    on.sure("the big door is open", step() === "load");
    on.sure(
      "somebody new guards it",
      town.flow.people.walkers.some((w) => w.hired && !w.hurt),
    );

    // In with the van, and a sack for each of them.
    for (const w of town.flow.people.walkers) if (w.hired) w.hurt = true;
    const [vx, vy] = onMapOf(hall, (bay.a0 + bay.a1) / 2, (bay.b0 + bay.b1) / 2);
    Object.assign(real, { x: vx, y: vy, dir: inward, vx: 0, vy: 0, spin: 0 });
    const [px, py] = me.job?.piles[0] ?? [0, 0];
    const pile = inUnit(hall, px, py);
    stands(1, pile.a, pile.b - 0.8);
    stands(0, pile.a, pile.b + 0.8);
    on.run(0.3);
    for (const n of [0, 1]) on.does(n, "Take a sack");
    on.run(0.2);
    on.sure("they carry it", me.hauls && friend.hauls);
    const van0 = inUnit(hall, vx, vy);
    stands(1, van0.a - real.wide / 2 - 0.6, van0.b);
    stands(0, van0.a + real.wide / 2 + 0.6, van0.b);
    on.run(0.3);
    for (const n of [0, 1]) on.does(n, "Put it in the Breadbox");
    on.run(0.2);
    on.sure("two sacks in the van", me.job?.loaded === 2);

    // To the launderette. There it takes a moment for each sack.
    const [, dx, dy] = markOf("drop") ?? ["", 0, 0];
    on.does(1, "Steal Breadbox");
    on.run(0.1);
    const money = () => [0, 1].map((n) => on.guest(n).money);
    let had = money();
    goes(wheelOf(on, 1), dx, dy, 0);
    for (const many of [1, 2]) {
      on.until(`sack ${many} is there`, 3, () => jobIn(town)?.brought === many);
      const has = money();
      on.sure(
        "both are paid for it",
        has.every((m, n) => m > (had[n] ?? 0)),
      );
      had = has;
    }
    on.sure("the van is empty", me.job?.loaded === 0 || jobIn(town)?.got === 0);
  },
};
