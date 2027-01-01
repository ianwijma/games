import { expect, test } from "vitest";
import { hashText } from "../map/num";
import pins from "./drives.json";
import { DRIVES } from "./vehicles/drives";

/**
 * Nobody notices a tank of 41 tons in a game that plays on. Who changes how something drives on purpose writes its new code down here, and
 * the name says what else changed.
 */
test("everything drives as it did: a code for all numbers of each", () => {
  const codes = Object.entries(DRIVES).map(([name, drive]) => [
    name,
    hashText(JSON.stringify(Object.entries(drive))),
  ]);
  expect(Object.fromEntries(codes)).toEqual(pins);
});
