/**
 * Two in a bin. Nobody saw the guest climb in: an officer runs to that very spot, looks around there, goes back to the car, and then
 * they give up. They do see the owner climb in, and pull them out.
 */
import type { Scene } from "../kit";
import { between, QUIET, towards } from "./street";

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
  play(on, door) {
    const { accuse, actionsOf, binsOf, chases, crewOf, fileOn, isAtBin } = door;
    door.policed(on.room);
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
    // Out of the way of who searches.
    on.put(0, x + 25, y);
    accuse(on.town, on.guest(1), 1);
    on.run(0.3);
    on.does(1, IN);
    on.run(0.1);
    // From its open side. Whoever stands still behind it arrests them without a look: see issue #280.
    const car = door.openSpot(on.town, { x, y }, 8, towards(on.me(1).hero, { x, y }));
    const unit = door.squad(on.town, "patrol", ["officer", "officer"], [car.x, car.y, 0]);
    chases(on.town, unit, on.guest(1), true);
    const file = fileOn(on.town, on.guest(1));
    const crew = () => crewOf(unit).flatMap(({ w }) => w ?? []);
    const far = () => crew().map((w) => between(w, { x, y }));
    on.until("one is where they climbed in", 3, () => far().some((d) => d < 2));
    const [searcher] = crew().filter((w) => between(w, { x, y }) < 2);
    // Not only past it: they stand still at one spot after another.
    on.until("looks around there", 3, () => searcher?.v === 0);
    on.until("and goes on to the next spot", 3, () => (searcher?.v ?? 0) > 3);
    on.until("a circle where they search", 1, () => file.circle !== null);
    on.sure("nobody knows where they are", file.bin === "hides" && !file.seen);

    // For sixteen seconds they look on foot, and after twenty nobody does. What is in between is all the same.
    on.sure("they are at the beginning of that", file.hidden < 4);
    file.hidden += 12.5;
    on.run(0.1);
    on.sure("still on foot", crew().length === 2 && file.hidden < 16);
    on.until("back to their car", 4, () => crew().length < 2);
    on.sure("not before it is time", file.hidden > 16);
    file.hidden += Math.max(0, 19 - file.hidden);
    on.run(0.1);
    on.sure("still wanted", on.me(1).heat === 1);
    on.until("they gave up", 2, () => on.me(1).heat === 0);
    on.sure("in the bin until the end", on.me(1).binned);
    on.does(1, "Climb out of the bin");
    on.run(0.1);
    on.sure("they stand where they climbed in", between(on.me(1).hero, { x, y }) < 0.6);

    on.put(1, x + 40, y);
    on.put(0, x, y);
    on.run(0.2);
    accuse(on.town, on.guest(0), 1);
    chases(on.town, unit, on.guest(0), true);
    on.run(0.2);
    on.does(0, IN);
    on.until("they saw that", 1, () => fileOn(on.town, on.guest(0)).bin === "found");
    on.until("pulled out of it", 9, () => !on.me(0).binned);
    on.run(0.3);
  },
};
