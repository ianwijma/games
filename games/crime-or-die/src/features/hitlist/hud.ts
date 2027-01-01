/** Their own hit list on the screen of a room: the line at the top, and what it says about a job. Of that of somebody else it says nothing. */
import type { BoardPart } from "../../room/boardpart";
import type { LinePart } from "../../room/linepart";
import { HitLine } from "./hud-line";
import { newsOf } from "./rules";
import "./hud.css";

/** What they are in the middle of. */
export const HITS: LinePart = { id: "hit list", Line: HitLine };

export const hits: BoardPart = {
  id: "hits",
  says: {
    hit({ to, hit, what }, { page }) {
      const news = to === page.me ? newsOf(hit, what) : null;
      return news && { key: `hit ${hit.kind} ${what} ${page.now.toFixed(0)}`, ...news };
    },
  },
};
