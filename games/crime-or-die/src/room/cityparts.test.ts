/** What the owner's device keeps for features besides the town: each in a field of the city with its own name, and there after a night too. */
import { expect, test } from "vitest";
import { testCity } from "../level/testcity";
import { defaults } from "../map/settings";
import { LiveCity } from "./city";
import { CITY_PARTS } from "./cityparts";

test("the city makes one of each, and a night makes no other ones", () => {
  const settings = { ...defaults(), traffic: 0, walkers: 0 };
  const live = new LiveCity(testCity(), settings, 100);
  const names = Object.keys(CITY_PARTS) as (keyof typeof CITY_PARTS)[];
  // It is there before anybody asks for it: made with the city, and not at the first question.
  for (const name of names) {
    expect(Object.getOwnPropertyDescriptor(live, name)?.value, name).toBeInstanceOf(
      CITY_PARTS[name],
    );
  }
  const before = names.map((name) => live[name]);
  const { town } = live;
  live.dawn();
  expect(live.town).not.toBe(town);
  for (const [n, name] of names.entries()) expect(live[name], name).toBe(before[n]);
});
