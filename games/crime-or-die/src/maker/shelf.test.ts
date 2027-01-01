import { describe, expect, test } from "vitest";
import { mapPart, sameMap } from "../level/mapparts";
import { fromQuery, toQuery } from "../map/link";
import { PRESETS, type Preset } from "../map/presets";
import { defaults } from "../map/settings";
import { freeName, fromFile, isTaken, presetSettings, toFile } from "./shelf";

const mine: Preset[] = [{ name: "My town", settings: mapPart({ ...defaults(), "hub-size": 3 }) }];

describe("own presets", () => {
  test("a file holds every map setting and comes back the same", () => {
    const file = toFile(mine[0] as Preset);
    expect(file.name).toBe("crime-or-die-my-town.json");
    const back = fromFile(file.text);
    expect(back?.name).toBe("My town");
    expect(back?.settings).toEqual((mine[0] as Preset).settings);
  });

  test("a built-in preset can be exported too", () => {
    for (const p of PRESETS) {
      const back = fromFile(toFile({ name: p.name, settings: presetSettings(p) }).text);
      expect(back && sameMap(back.settings, presetSettings(p)), p.name).toBe(true);
    }
  });

  test("other files are refused", () => {
    for (const text of [
      "",
      "{",
      "[]",
      "null",
      "12",
      '{"name":"x"}',
      '{"kind":"crime-or-die-preset"}',
    ]) {
      expect(fromFile(text), text).toBeNull();
    }
  });

  test("odd values in a file are corrected and unknown ones dropped", () => {
    const back = fromFile(
      JSON.stringify({
        kind: "crime-or-die-preset",
        name: `  a \n ${"b".repeat(90)}`,
        settings: { "hub-size": 1e9, "island-count": "x", nonsense: 1, "show-names": false },
      }),
    );
    expect(back?.name).toHaveLength(40);
    expect(back?.settings["hub-size"]).toBe(60);
    expect(back?.settings["island-count"]).toBe(defaults()["island-count"]);
    expect(back?.settings).not.toHaveProperty("nonsense");
    expect(back?.settings).not.toHaveProperty("show-names");
  });

  test("a name is never used twice, whatever the capitals", () => {
    expect(isTaken("dusk city", mine)).toBe(true);
    expect(isTaken("MY TOWN", mine)).toBe(true);
    expect(freeName("New", mine)).toBe("New");
    expect(freeName("my town", mine)).toBe("my town 2");
    expect(freeName("Dusk City", [...mine, { name: "Dusk City 2", settings: {} }])).toBe(
      "Dusk City 3",
    );
  });
});

describe("what a link remembers besides the settings", () => {
  test("the preset it started from and the code of the map", () => {
    const query = toQuery(defaults(), { preset: "My town & co", code: "3C49T2" });
    const back = fromQuery(query);
    expect(back.preset).toBe("My town & co");
    expect(back.code).toBe("3C49T2");
    expect(back.settings).toEqual(defaults());
    expect(fromQuery("").code).toBeNull();
  });
});
