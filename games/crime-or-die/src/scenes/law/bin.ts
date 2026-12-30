/**
 * Two in a bin. Nobody saw the guest climb in, so the police walk past and give up. Then they see the owner do the same, and pull
 * them out.
 */
import type { Scene } from "../kit";
import { between, QUIET } from "./street";

const IN = "Hide in the bin";

export const BIN: Scene = {
  name: "law/bin",
  players: 2,
  world: QUIET,
  from(city, { binsOf }) {
    const [first] = binsOf(city);
    if (!first) throw new Error("No bin in this city");
    return first;
  },
  play(on, { accuse, actionsOf, binsOf, chases, fileOn, isAtBin, policed, squad }) {
    policed(on.room);
    // The first one that somebody can get at.
    const free = binsOf(on.city).find((b) => {
      on.put(1, b.x, b.y);
      on.run(0.1);
      return isAtBin(on.me(1));
    });
    on.sure("a bin with room before it", free !== undefined);
    const { x, y } = on.me(1).hero;
    on.put(0, x + 3, y);
    on.run(0.1);
    on.sure("not from three metres away", !actionsOf(on.me(0)).some((a) => a.label === IN));
    on.put(0, x, y);
    on.run(0.3);
    accuse(on.town, on.guest(1), 1);
    on.run(0.3);
    on.does(1, IN);
    on.run(1.7);
    const file = fileOn(on.town, on.guest(1));
    on.sure("nobody knows where they are", file.bin === "hides" && file.circle !== null);
    // They search for twenty seconds. The first sixteen are all the same.
    file.hidden += 16;
    const unit = squad(on.town, "patrol", ["officer", "officer"], [x + 7, y, 0]);
    chases(on.town, unit, on.guest(1), true);
    on.until("they gave up", 5, () => on.me(1).heat === 0);
    on.does(1, "Climb out of the bin");
    on.run(0.1);
    on.sure("they stand where they climbed in", between(on.me(1).hero, { x, y }) < 0.6);
    on.put(1, x + 40, y);

    accuse(on.town, on.guest(0), 1);
    chases(on.town, unit, on.guest(0));
    on.run(0.2);
    on.does(0, IN);
    on.until("they saw that", 1, () => fileOn(on.town, on.guest(0)).bin === "found");
    on.until("pulled out of it", 9, () => !on.me(0).binned);
    on.run(0.5);
  },
};
