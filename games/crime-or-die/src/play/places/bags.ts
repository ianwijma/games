/** Every bag with cash that lies somewhere, the closest first: those they dropped themselves, and those of the others. */
import type { PlacePart } from "../placepart";
import { bagName, farText } from "../placewords";
import type { World } from "../world";

type Bag = World["town"]["bags"][number];

const bags = (mine: boolean): PlacePart<Bag> => ({
  list({ town, hero }) {
    const places = town.systems.finds.marks
      .filter((b) => b.mine === mine)
      .map((b) => ({ ...b, far: Math.hypot(b.x - hero.x, b.y - hero.y) }))
      .sort((a, b) => a.far - b.far)
      .map(({ id, much, far }) => ({ id: `bag-${id}`, name: bagName(much), sort: farText(far) }));
    return { name: mine ? "Your bags" : "Bags of the others", places };
  },
  own: {
    begins: ["bag-"],
    find: (me, id) =>
      me.town.systems.finds.marks.find((b) => b.mine === mine && `bag-${b.id}` === id),
    spot: (_, bag) => ({ x: bag.x, y: bag.y, bag: bag.id }),
    visit: (me, bag) => me.visitPavement(bag.x, bag.y),
  },
});
export const [ownBags, otherBags] = [bags(true), bags(false)];
