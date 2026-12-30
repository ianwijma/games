/**
 * Snow: the job Snow Day, in the snow. A guest drives the van of the bakery over a street with snow on it, opens the big door of the
 * warehouse from inside with a friend while the guards wake up, loads sacks and brings them to the launderette, where both are paid.
 */
import { EMPTY, PLAIN, type Scene } from "../kit";
import { goes, quietRoad, wheelOf } from "./moves";

export const SNOW: Scene = {
  name: "road/snow",
  players: 2,
  world: { ...PLAIN, ...EMPTY, weather: "snow" },
  from: quietRoad,
  play(on, { depotOf, inUnit, onMapOf, speedOf, stepOf, takesJob }) {
    const { town } = on;
    const [me, friend] = [on.me(1), on.me(0)];
    for (const n of [0, 1])
      on.sure("they are in the crew", takesJob(town, on.guest(n), "snow-day"));
    on.run(0.4);
    const markOf = (what: string) => me.job?.marks.find(([k]) => k === what);
    const [, hx, hy] = markOf("place") ?? ["", 0, 0];
    const { hall, depot } = depotOf(on.city, hx, hy);
    const real = town.loose.find((c) => c.vehicle.name === "breadbox");
    on.sure("the van of the bakery waits", real !== undefined && markOf("goal") !== undefined);
    if (!real) return;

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
    for (let k = 0; k < 28 && stepOf(town) !== "load"; k++) on.run(0.2, there);
    for (const n of [0, 1]) on.wish(n);
    on.sure("the big door is open", stepOf(town) === "load");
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
    const money = [0, 1].map((n) => on.guest(n).money);
    goes(wheelOf(on, 1), dx, dy, 0);
    on.until("both are paid", 3, () => [0, 1].every((n) => on.guest(n).money > (money[n] ?? 0)));
  },
};
