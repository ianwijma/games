/** What the police and the FBI drive, without the list of it. That list: `play/policecars.test.ts`. Which one comes when: `play/policelists.test.ts`. */
import { expect, test } from "vitest";
import { FLEET } from "../../drive/vehicles";
import { ofPolice } from "../../play/policecars";
import { isOurs } from "./rules-cars";

test("the police know their own cars without the list of them, and that one says the same of everything that drives", () => {
  const ours = FLEET.map(({ name }) => name).filter(isOurs);
  expect(ours.sort()).toEqual([
    ...["patrol", "patrol-boat", "patrol-fbi", "patrol-riot", "patrol-van"],
  ]);
  for (const name of [...FLEET.map((v) => v.name), undefined, "", "constructor"]) {
    expect(isOurs(name), name).toBe(ofPolice(name));
  }
});
