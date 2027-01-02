import { expect, test } from "vitest";
import { defaults } from "../map/settings";
import { openLevel } from "./level";
import { testCity } from "./testcity";

/**
 * The city of `testcity.ts`, saved with version 1 of the format on 2026-12-24. People have files like
 * this one, so it has to open for ever, to the same city. When this test fails, the reader has to learn
 * something: do not make the text again. A new version of the format gets a text of its own.
 *
 * Its lists of names are not those of the game: they have only what this city uses, in another order.
 */
const VERSION_1 = `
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`;

test("a level of version 1 opens to the same city for ever", async () => {
  const bytes = Uint8Array.from(atob(VERSION_1.replace(/\s/g, "")), (c) => c.charCodeAt(0));
  const { city, settings, names, ...about } = await openLevel(bytes);
  const maker = { generator: 9, release: null };
  expect(about).toEqual({ name: "Vesper Island", maker, code: "HBS6DD" });
  // There was no railway yet, so the file does not say how often a train comes.
  const all = testCity();
  const then = all.islands.map(({ transit, ...island }) => {
    const { train: _, ...every } = transit.every;
    return { ...island, transit: { ...transit, every } };
  });
  // The code belongs to the numbers in the file, and those are of other lists.
  expect(city).toEqual({ ...all, islands: then, code: "HBS6DD" });
  expect(names.design).toEqual(["bungalow", "tower"]);
  const { seed, "island-count": islands, "road-bend": bend } = settings;
  expect([seed, islands, bend]).toEqual(["by hand", 2, defaults()["road-bend"]]);
});
