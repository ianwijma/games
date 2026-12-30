/**
 * Docks and cranes: a guest lifts a container off a pile with a tower crane and drops it on a car, while the owner of the room lifts a
 * car with a forklift. Then the guest sells a boat at the dock.
 */
import type { Machine } from "../door";
import type { Scene, Stage } from "../kit";
import { boatAt, CALM, far, least, type Spot, takes, wayTo } from "./hands";

/** Metres from a crane: ahead of it, and to its side. */
const beside = (m: Machine, a: number, b: number): Spot => ({
  x: m.x + a * m.dx - b * m.dy,
  y: m.y + a * m.dy + b * m.dx,
});
/** Swings the hook to a spot. */
function swings(on: Stage, n: number, to: Spot, near: number) {
  const hook = () => on.me(n).focus();
  for (let k = 0; k < 80 && far(hook(), to) > near; k++) {
    on.wish(n, { toward: wayTo(hook(), to), push: Math.min(1, far(hook(), to) / 3) });
    on.run(0.05);
  }
  on.wish(n);
  on.sure("the hook is there", far(hook(), to) <= near);
}

export const CRANE: Scene = {
  name: "water/crane",
  players: 2,
  world: CALM,
  play(on, { speedOf, waterOf }) {
    const { taken, works } = waterOf(on.town);
    const { stands } = on.town;
    // A tower crane beside a pile, with its hook close to that already.
    const all = works.machines
      .filter((m) => m.what === "crane" && m.floor >= -1)
      .flatMap((crane) => {
        const hook = works.hookOf(crane, on.room.live.time + 0.5);
        const at = beside(crane, hook.out * Math.cos(hook.turn), hook.out * Math.sin(hook.turn));
        return stands
          .kerbsNear(crane.x, crane.y)
          .filter((k) => (k.box ?? 0) >= 2 && far(k, crane) > 8 && far(k, crane) < 32)
          .map((pile) => ({ crane, pile, takes: far(pile, at) / 6 + hook.high / 6 }));
      });
    const { crane, pile } = least(all, (o) => o.takes);
    const foot = beside(crane, 0, 3.4);
    on.put(1, foot.x, foot.y);
    // The owner has a forklift, with a car across before it.
    const yard = beside(crane, -14, 10);
    const fork = on.car("prongs", yard.x, yard.y);
    const load = on.car("tamsin", yard.x + 3.6, yard.y, Math.PI / 2);
    on.put(0, yard.x, yard.y + 1.6);
    on.run(0.4);
    on.does(1, "Work the tower crane");
    on.does(0, `Steal ${fork.vehicle.label}`);
    swings(on, 1, pile, 0.5);
    on.wish(0, { special: true });
    on.wish(1, { hand: true });
    on.until("a container on the hook", 6, () => on.me(1).machines.holds !== null);
    on.wish(0, { gas: -1, turn: 1 });
    on.wish(1);
    on.run(1.2);
    on.sure("the pile is lower for everybody", taken.has(pile.key));
    on.sure("the forklift has the car", on.town.isHeld(load) && load.h > 0.3);

    // From up there on another car.
    const box = on.town.loose.find((c) => c !== load && on.town.isHeld(c));
    if (!box) throw new Error("Nothing hangs in the town");
    const side = beside(crane, (pile.x - crane.x) * crane.dx + (pile.y - crane.y) * crane.dy, 0);
    swings(on, 1, { x: (pile.x * 3 + side.x) / 4, y: (pile.y * 3 + side.y) / 4 }, 0.8);
    // Until it hangs still, in the town too.
    on.run(0.6);
    const under = on.car("merrow", box.x, box.y);
    on.wish(0, { special: true });
    on.wish(1, { special: true });
    on.run(0.1);
    on.wish(0);
    on.wish(1);
    on.until("it fell on that car", 2, () => under.damage > 0);
    on.does(1, "Climb down");
    on.run(0.3);

    // Not before this: the first question works out where all buyers are.
    const dock = least(
      waterOf(on.town).buyers.filter((b) => b.what === "dock"),
      (b) => far(b, crane),
    );
    const boat = boatAt(on, "splashback", dock, Math.atan2(dock.dy, dock.dx));
    takes(on, 1, boat);
    on.sure("it lies still", speedOf(boat) < 1);
    const price = on.me(1).sale()?.label ?? "nothing";
    on.does(1, price);
    on.run(0.5);
    on.sure("paid, and on the pier", on.guest(1).money > 0 && on.guest(1).hero.car === null);
  },
};
