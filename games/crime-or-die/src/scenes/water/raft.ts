/**
 * Beaches and rafts: a guest sails through a wooden pier. What is loose from the land then floats away with the owner of the room on it,
 * and the boats that were tied to it float too. After that the guest drives over a beach, through a net and against a boat that lies
 * there. Meanwhile oil burns below another pier until that breaks as well.
 */
import type { Flotsam, Plank } from "../door";
import type { Scene } from "../kit";
import {
  boatAt,
  CALM,
  far,
  harbourOf,
  jumps,
  least,
  type Spot,
  swims,
  takes,
  wayTo,
} from "./hands";

export const RAFT: Scene = {
  name: "water/raft",
  players: 2,
  world: CALM,
  from: harbourOf,
  play(on, { baysOf, findsIn, flotsamOf, withQuays, waterOf }) {
    const { oil, planks, rafts, taken, wet } = waterOf(on.town);
    const before = (p: Plank, side: number, d: number): Spot => ({
      x: p.x - p.dy * side * d,
      y: p.y + p.dx * side * d,
    });
    /** What floats away when this one breaks. */
    const loose = (p: Plank): readonly Plank[] => {
      planks.tell(p.key, true);
      const parts = planks.loosenedBy(p);
      planks.tell(p.key, false);
      return parts.length === 1 ? (parts[0] ?? []) : [];
    };
    // A piece with room for a boat on one side, that carries a big enough part of the pier.
    const around = planks.near(on.spot.x, on.spot.y, 90).filter((p) => !planks.isAshore(p));
    const spots = around
      .filter((p) => p.joins.length > 1 && loose(p).length > 4)
      .flatMap((p) => [1, -1].map((side) => ({ p, side })))
      .filter(({ p, side }) =>
        [3, 5, 7, 9].every((d) => wet(before(p, side, d).x, before(p, side, d).y)),
      );
    const { p, side } = least(spots, (o) => far(o.p, on.spot));
    const part = loose(p);
    const end = part.at(-1) as Plank;
    // The fire is below other ones, further on. How long each of them holds differs, so there are a few.
    const others: Plank[] = [];
    for (const o of around) {
      const isClose =
        [p, ...part].some((q) => far(o, q) < 14) || others.some((q) => far(o, q) < 14);
      if (!isClose && others.length < 4) others.push(o);
    }
    for (const o of others) oil.spill(o.x, o.y, 7, { lit: 1, old: 20 });

    const from = before(p, side, 9);
    takes(on, 1, boatAt(on, "splashback", from, wayTo(from, p)));
    on.put(0, end.x, end.y);
    on.run(0.2);
    jumps(on, 1, from, wayTo(from, p), 18);
    on.wish(1, { gas: 1 });
    on.until("a part of the pier floats", 2, () => rafts.all.length > 0);
    on.sure("the owner stands on it", rafts.under(on.guest(0).hero.x, on.guest(0).hero.y) !== null);
    // Something lies on it as well.
    const near = part.at(-2) as Plank;
    findsIn(on.town).drop("bullets", { x: near.x, y: near.y, h: 0 });
    on.run(1.5);
    // The wind takes a minute for what a push does now.
    for (const raft of rafts.all) Object.assign(raft, { vx: 0.9, vy: 0.6 });
    on.run(1.5);
    on.sure("they go along", far(on.guest(0).hero, end) > 0.4 && !on.guest(0).hero.swims);

    // On the beach where the fishing boats lie.
    const city = withQuays(on.city);
    const things = baysOf(city)
      .filter((b) => b.kind === "boats")
      .flatMap((b) => flotsamOf(city, b));
    const hulls = things.filter((f) => f.what === "hull");
    const gap = (net: Flotsam) => Math.min(...hulls.map((h) => far(h, net)));
    const net = least(
      things.filter((f) => f.what === "net"),
      gap,
    );
    const hull = least(hulls, (h) => far(h, net));
    const [nx, ny] = [-net.dy, net.dx];
    const start = { x: net.x - nx * 7, y: net.y - ny * 7 };
    on.wish(1);
    const car = on.car("merrow", start.x, start.y, Math.atan2(ny, nx));
    on.put(1, start.x, start.y);
    on.me(1).hero.car = null;
    on.run(0.4);
    on.does(1, `Steal ${car.vehicle.label}`);
    on.run(0.2);
    jumps(on, 1, start, Math.atan2(ny, nx), 11);
    on.wish(1, { gas: 1 });
    on.until("through the net", 2, () => taken.has(net.key));
    const way = wayTo(car, hull);
    jumps(on, 1, { x: hull.x - Math.cos(way) * 7, y: hull.y - Math.sin(way) * 7 }, way, 11);
    on.until("against the boat", 2, () => car.damage > 0);
    on.wish(1, { gas: -1, turn: 1 });

    // Back in the harbour the owner is in the water beside it, and swims after it until they can climb on again.
    const raft = rafts.of(end.key);
    if (!raft) throw new Error("It is gone");
    const middle = () => {
      const [x, y] = raft.toMap(end.x, end.y);
      return { x, y };
    };
    const { hero } = on.me(0);
    const open = [0, 1, 2, 3].map((k) => {
      const { x, y } = middle();
      const way = raft.dir + Math.atan2(end.dy, end.dx) + (k * Math.PI) / 2;
      return { x: x + Math.cos(way) * 4, y: y + Math.sin(way) * 4 };
    });
    swims(on, 0, open.find((o) => wet(o.x, o.y) && !rafts.under(o.x, o.y)) ?? middle());
    on.run(0.2);
    on.sure("the owner swims", on.guest(0).hero.swims === true);
    on.until("the owner is on it again", 4, () => {
      on.wish(0, { toward: wayTo(hero, middle()), push: 1 });
      const { x, y, swims: isWet } = on.guest(0).hero;
      return !isWet && rafts.under(x, y) === raft;
    });
    on.wish(0);
    const burned = others.flatMap((o) => planks.near(o.x, o.y, 6));
    // No piece holds for less than nine seconds.
    on.until("the fire broke the other pier", 7, () => burned.some((o) => taken.has(o.key)));
    on.run(0.3);
  },
};
