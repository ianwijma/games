/** Before the worker goes on with a saved world, it opens the kept file of that city: a lot quicker than to make it again. */
import { IS_EXACT } from "../map/release";
import { isBag } from "./checks";
import { isOld, keptLevel, makeReady } from "./levels";

/** So long it may take to open the file, ms. That is a tenth of a second on a PC, and making the city more than one. */
export const PATIENCE = 4000;

/** The code of the city of the save in a message of the runtime. Null: that has to be made anyway. */
function codeIn(message: unknown): string | null {
  if (!isBag(message) || message.t !== "load" || !isBag(message.world)) return null;
  const { save } = message.world;
  if (!isBag(save) || !isBag(save.head)) return null;
  const { map, code } = save.head;
  if (typeof map !== "string" || typeof code !== "string" || code === "") return null;
  return isOld(map) ? null : code;
}

/**
 * Null: this message has nothing to wait for. In a preview that is so for every message: after another push the kept file can be another city
 * than every page makes now, and then nobody gets in. `exact` is for the tests.
 */
export function keptCityOf(message: unknown, exact = IS_EXACT): Promise<void> | null {
  const code = exact ? codeIn(message) : null;
  if (code === null) return null;
  const opens = async () => {
    const bytes = await keptLevel(code);
    if (bytes) await makeReady(bytes);
  };
  // A browser can let the storage wait for another tab, and say nothing. Then the city is made, as without a file.
  const late = new Promise<void>((goOn) => setTimeout(goOn, PATIENCE));
  return Promise.race([opens(), late]);
}
