/** Somebody was at the bank: the words for that, on the screen of a room. */
import { moneyText } from "../../designer/moneytext";
import type { BoardPart } from "../../room/boardpart";

/** Who roams free has none. */
export const bank: BoardPart = {
  id: "bank",
  says: {
    banked({ by, much }, { run, name }) {
      if (!run) return null;
      const rest = run.quota - run.banked;
      const about = rest > 0 ? `${moneyText(rest)} to go` : "The quota is there";
      const key = `bank ${run.day} ${run.total} ${by}`;
      return { key, title: `${name(by)} brought ${moneyText(much)} to the bank`, about };
    },
  },
};
