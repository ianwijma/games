/** What the screen of a room says when somebody sold a car that was wanted: everybody hears of it. */
import { moneyText } from "../../designer/moneytext";
import { labelOf } from "../../play/models";
import type { BoardPart } from "../../room/boardpart";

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
