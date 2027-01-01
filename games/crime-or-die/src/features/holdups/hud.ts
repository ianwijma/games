/** What the screen of a room says when somebody emptied a till: everybody hears of it. */
import { moneyText } from "../../designer/moneytext";
import type { BoardPart } from "../../room/boardpart";

/** The till of a shop. */
export const till: BoardPart = {
  id: "till",
  says: {
    till({ by, name: shop, much }, { page, name }) {
      const key = `till ${shop} ${page.now.toFixed(0)}`;
      const about = "It is closed for today";
      return { key, title: `${name(by)} took ${moneyText(much)} from ${shop}`, about };
    },
  },
};
