import { createKept, type Kept } from "@games/react/solo";
import { hasTool, id, isOpen, MOST, newProgress, type Progress, TOOLS } from "./game";

/** One game per browser: your stars, and where you were. */
export const SAVE_KEY = `games:${id}`;
/** Another number, and older games start over. */
const VERSION = 1;
const kept = createKept(SAVE_KEY, VERSION);

/** What was kept, as far as it can be read. What is broken begins again, and the rest stays. */
export function readSave(from: Pick<Kept, "read"> = kept): Progress {
  const progress = newProgress();
  const { stars, shelf, tool } = (from.read() ?? {}) as Partial<Progress>;
  if (Array.isArray(stars)) {
    progress.stars = progress.stars.map((_, i) => {
      const own = stars[i];
      return Number.isInteger(own) ? Math.max(0, Math.min(MOST, own as number)) : 0;
    });
  }
  if (Number.isInteger(shelf) && isOpen(progress, shelf as number)) {
    progress.shelf = shelf as number;
  }
  // Only what you have.
  const own = TOOLS.find((t) => t.id === tool);
  if (own && hasTool(progress, own)) progress.tool = own.id;
  return progress;
}
export const writeSave = (progress: Progress, to: Pick<Kept, "write"> = kept) => to.write(progress);
