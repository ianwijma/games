/** What a world is made with: it gives the same map again, also from a save, whatever somebody put in it. */
import { describe, expect, test } from "vitest";
import { mapPart, sameMap } from "../level/mapparts";
import { fromQuery, toQuery } from "../map/link";
import { defaults } from "../map/settings";
import {
  type Config,
  CUSTOM,
  chosenFor,
  MAPS,
  mapAtStart,
  newSettings,
  settingsOf,
  tidyConfig,
} from "./config";
import { cityName } from "./levels";

const config = (more: Partial<Config> = {}): Config => tidyConfig({ seed: "dusk-4821", ...more });
const settings = (c: Config) => settingsOf(c, () => 7);
/** As a save keeps it: a link with what is not the usual value. */
const saved = (c: Config) => fromQuery(toQuery(settings(c), { changedOnly: true })).settings;

describe("the map of a world", () => {
  test("every preset is found again from a save, with its seed, in both modes", () => {
    for (const { name } of MAPS) {
      for (const mode of ["roam", "quota"] as const) {
        const made = config({ map: name, mode, minutes: 5 });
        expect(chosenFor(saved(made)), `${name}, ${mode}`).toEqual({
          map: name,
          custom: "",
          seed: "dusk-4821",
        });
      }
    }
  });

  test("a map of your own is found again as Custom, and is the same map", () => {
    const own = { ...defaults(), "island-count": 2, "hub-size": 3 };
    const made = config({ map: CUSTOM, custom: toQuery(own, { changedOnly: true }) });
    expect(made.map).toBe(CUSTOM);
    expect(settings(made)["island-count"]).toBe(2);
    const again = config(chosenFor(saved(made)));
    expect(again.map).toBe(CUSTOM);
    expect(sameMap(mapPart(settings(again)), mapPart(settings(made)))).toBe(true);
  });

  test("a page knows at Start which city comes: the one that the owner's device makes", () => {
    for (const { name } of MAPS) {
      for (const mode of ["roam", "quota"] as const) {
        const made = config({ map: name, mode, minutes: 5 });
        // What that device sends once it has the city: `linkOf` in `game.ts`.
        const sent = toQuery(newSettings(made, 41), { changedOnly: true });
        expect(mapAtStart(made), name).toBe(sent);
        // And it is the city that the lobby showed, so its file is that of this one.
        const lobby = mapPart(settings(made));
        expect(cityName(fromQuery(sent).settings), name).toBe(cityName(lobby));
      }
    }
    // A map of your own too.
    const own = config({ map: CUSTOM, custom: toQuery({ ...defaults(), "hub-size": 3 }) });
    expect(mapAtStart(own)).toBe(toQuery(newSettings(own, 41), { changedOnly: true }));
    // Without a seed only the owner's device knows it, and a page without a config waits for that too.
    expect(mapAtStart({ map: "Old town", seed: "" })).toBeNull();
    expect(mapAtStart(null)).toBeNull();
  });

  test("of a saved world only when the lobby shows the very city that it opens in", () => {
    const goesOn = "Quota, day 4";
    expect(mapAtStart(config({ goesOn }))).toBe(mapAtStart(config()));
    expect(mapAtStart(config({ random: true }))).not.toBeNull();
    expect(mapAtStart(config({ goesOn, random: true }))).toBeNull();
    expect(mapAtStart(config({ goesOn, madeIn: "0.8.0 or older" }))).toBeNull();
  });

  test("the seed is the one of the world, not one inside a link", () => {
    const custom = toQuery({ ...defaults(), "hub-size": 3, seed: "other" }, { changedOnly: true });
    expect(settings(config({ map: CUSTOM, custom })).seed).toBe("dusk-4821");
    expect(settings(tidyConfig({})).seed).toBe("city-7");
  });

  test("how long a day lasts changes the clock and never the city", () => {
    const [short, long] = ([5, 30] as const).map((minutes) =>
      settings(config({ mode: "quota", minutes })),
    );
    expect(short?.["day-length"]).toBe(8);
    expect(long?.["day-length"]).toBe(48);
    expect(sameMap(short ?? {}, long ?? {})).toBe(true);
  });

  test("anything odd becomes the usual: a missing link, an endless one, an unknown map", () => {
    const usual = MAPS[0]?.name;
    expect(tidyConfig({ map: CUSTOM }).map).toBe(usual);
    expect(tidyConfig({ map: CUSTOM, custom: 5 }).map).toBe(usual);
    expect(tidyConfig({ map: CUSTOM, custom: "x".repeat(20_000) }).map).toBe(usual);
    expect(tidyConfig({ map: "Atlantis", custom: "?hub-size=3" })).toMatchObject({
      map: usual,
      custom: "",
    });
    expect(tidyConfig({}).breaks).toBe("walls");
    expect([tidyConfig({ breaks: "doors" }).breaks, config({ breaks: "nothing" }).breaks]).toEqual([
      ...["walls", "nothing"],
    ]);
    // Junk in a link gives a map too: setting by setting the usual one.
    const junk = settings(config({ map: CUSTOM, custom: "?hub-size=banana&nothing=1" }));
    expect(junk["hub-size"]).toBe(defaults()["hub-size"]);
  });
});
