/** Before the worker loads a city of an older map maker, it opens the file of that city. */
import { isBag } from "./checks";
import { isOld, keptLevel, openOld, putOld } from "./levels";

/** The map of the save in a message of the runtime, when it is one that has to come from a file. */
function mapIn(message: unknown): { code: string } | null {
  if (!isBag(message) || message.t !== "load" || !isBag(message.world)) return null;
  const { save } = message.world;
  if (!isBag(save) || !isBag(save.head)) return null;
  const { map, code } = save.head;
  return typeof map === "string" && typeof code === "string" && isOld(map) ? { code } : null;
}

/** Null: this message has nothing to wait for. */
export function oldCityOf(message: unknown): Promise<void> | null {
  const own = mapIn(message);
  if (!own) return null;
  return (async () => {
    const bytes = await keptLevel(own.code);
    // Not there: then `takeOld` says why the city does not open.
    if (bytes) putOld(await openOld(bytes));
  })();
}
