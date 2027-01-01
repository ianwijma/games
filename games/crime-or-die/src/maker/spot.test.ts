import { expect, test } from "vitest";
import { readSpot, spotText } from "./spot";

const now = { x: 1, y: 2, height: 90 };

test("a spot goes to text and back", () => {
  const spot = { x: 300, y: -200, height: 180 };
  expect(spotText({ x: 299.6, y: -200.2, height: 180.4 })).toBe("300, -200, 180");
  expect(readSpot(spotText(spot), now)).toEqual(spot);
});

test("two numbers keep the height, and spaces are fine too", () => {
  expect(readSpot("300 -200", now)).toEqual({ x: 300, y: -200, height: 90 });
  expect(readSpot(" 12.5 ,7, 0 ", now)).toEqual({ x: 12.5, y: 7, height: 90 });
});

test("a whole link works, anything else does not", () => {
  const link = "https://x.test/map/?seed=a-1&view-x=300&view-y=-200&view-height=180";
  expect(readSpot(link, now)).toEqual({ x: 300, y: -200, height: 180 });
  expect(readSpot("https://x.test/map/?view-x=0&view-y=0&view-height=0", now)).toBeNull();
  for (const text of ["", "here", "5", "1 2 3 4"]) expect(readSpot(text, now), text).toBeNull();
});
