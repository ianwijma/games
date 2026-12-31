/** What the screen of a room says about a job on their own list. Of that of somebody else it says nothing. */
import { newsOf } from "../../play/hitlist";
import type { BoardPart } from "../boardpart";

export const hits: BoardPart = {
  id: "hits",
  says: {
    hit({ to, hit, what }, { page }) {
      const news = to === page.me ? newsOf(hit, what) : null;
      return news && { key: `hit ${hit.kind} ${what} ${page.now.toFixed(0)}`, ...news };
    },
  },
};
