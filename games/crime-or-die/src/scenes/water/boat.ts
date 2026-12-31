/**
 * Boats and how they lie: a guest takes one from its pier with the owner of the room on board, jumps over to one that sails its
 * round, ties it up, and walks onto a yacht. The owner takes the wheel that is free then, and drops the anchor.
 */
import type { Scene } from "../kit";
import { CALM, far, harbourOf, jumps, least, own } from "./hands";

export const BOAT: Scene = {
  name: "water/boat",
  players: 2,
  world: CALM,
  from: harbourOf,
  play(on, { speedOf, waterOf }) {
    const { moored, rounds, taken, wet } = waterOf(on.town);
    const berth = on
      .me(1)
      .boats(20)
      .find((b) => b.label === "Splashback");
    if (!berth) throw new Error("No Splashback in this harbour");
    for (const n of [0, 1]) on.put(n, berth.x, berth.y);
    on.run(0.3);
    on.does(1, "Steal Splashback");
    on.run(0.4);
    on.sure("it does not lie at its pier any more", taken.has(berth.key));
    on.does(0, "Ride along in Splashback");
    on.run(0.3);
    const boat = own(on, 1);
    // Off, and into whatever lies behind it.
    on.wish(1, { gas: 1, turn: 0.6 });
    on.run(1.2);

    // One that sails its round comes by.
    const time = () => on.town.flow.time;
    const near = (reach: number) =>
      rounds.at(time(), berth.x - reach, berth.y - reach, berth.x + reach, berth.y + reach);
    const { id } = least(
      near(400).filter((r) => r.boat && r.boat !== "boxship"),
      (r) => far(r, berth),
    );
    const other = near(600).find((r) => r.id === id);
    if (!other) throw new Error("It sailed away");
    const off = 4;
    const beside = { x: other.x - other.dy * off, y: other.y + other.dx * off };
    on.wish(1);
    jumps(on, 1, beside, Math.atan2(other.dy, other.dx), other.v);
    on.run(0.1);
    const over = on.me(1).alongside();
    on.does(1, `Jump over to the ${over?.label}`);
    on.run(0.5);
    on.sure("it left its round", rounds.taken.has(id) && on.guest(1).hero.car !== null);
    on.does(0, "Take the wheel");
    on.wish(0, { gas: 1, turn: -1 });
    on.wish(1, { gas: 1, turn: 1 });
    on.run(1.5);
    on.sure("both sail", speedOf(own(on, 0)) > 2 && speedOf(own(on, 1)) > 2);

    // The owner stops where they are, and the guest at the pier.
    on.wish(0);
    on.wish(1);
    jumps(on, 0, own(on, 0), own(on, 0).dir);
    const pier = moored.find((k) => k.key === berth.key);
    if (!pier) throw new Error("There is no such boat");
    jumps(on, 1, pier, Math.atan2(pier.dy, pier.dx));
    on.run(0.2);
    on.does(0, "Drop the anchor");
    on.does(1, "Tie the boat up");
    on.run(0.5);
    on.sure("one on a rope and one tied up", (on.guest(0).hero.car?.moor?.rope ?? 0) > 0);
    on.does(1, "Get out");
    // The wind pulls the owner as far as the rope goes, until they sail on: then it comes up by itself.
    on.run(0.8);
    on.wish(0, { gas: 1 });

    // A yacht with a deck to walk on lies at its pier until somebody steps on it.
    const yacht = least(
      moored.filter((k) => k.name === "tax-haven"),
      (k) => far(k, berth),
    );
    const step = on.me(1).boatAt(yacht.key);
    if (!step) throw new Error("Nobody can get on that yacht");
    on.put(1, step.x, step.y);
    on.run(0.4);
    on.does(1, "Walk onto the Tax Haven");
    on.run(0.6);
    on.sure("on deck", on.guest(1).hero.h > 2);
    on.sure("the owner sails again", boat.moor === null && wet(boat.x, boat.y));
  },
};
