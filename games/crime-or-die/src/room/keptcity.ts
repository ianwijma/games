/** Before the worker begins a world, it opens the kept file of that city: a lot quicker than to make it. */
import { fromQuery } from "../map/link";
import { BUILD } from "../map/release";
import type { Settings } from "../map/settings";
import { isBag } from "./checks";
import { newSettings } from "./config";
import { keptCity, putReady } from "./levels";

/**
 * Of which settings `create` in `game.ts` is going to make a city for this message of the runtime. Null: it makes none, or nobody can say. A
 * mistake in here only costs time: `create` takes no city of other settings.
 */
function settingsIn(message: unknown): Settings | null {
  if (!isBag(message)) return null;
  const { t, config, world } = message;
  if (t === "start") return newSettings(config, Number(message.seed));
  if (t !== "load" || !isBag(world)) return null;
  const { seed, save } = world;
  if (save === null) return newSettings(config, Number(seed));
  if (!isBag(save) || !isBag(save.head) || typeof save.head.map !== "string") return null;
  return fromQuery(save.head.map).settings;
}

/** Null: this message has nothing to wait for. `build` is for the tests. */
export function keptCityOf(message: unknown, build = BUILD): Promise<void> | null {
  const settings = build === null ? null : settingsIn(message);
  if (!settings) return null;
  return keptCity(settings, build).then((level) => {
    if (level) putReady(settings, level.city);
  });
}
