/** What the screen of a room says when somebody sold a car that was wanted, or emptied a till: everybody hears of it. */
import { moneyText } from "../../designer/moneytext";
import { labelOf } from "../../play/wanted";
import type { BoardPart } from "../boardpart";

/** A car of the list of today. */
export const wish: BoardPart = {
  id: "wish",
  says: {
    wish({ by, name: model, much }, { page, name }) {
      const key = `wish ${model} ${page.now.toFixed(0)}`;
      const about = `${moneyText(much)}. Somebody is very happy`;
      return { key, title: `${name(by)} sold a wanted ${labelOf(model)}`, about };
    },
  },
};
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
