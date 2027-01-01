/** Helping a friend up, on paper: what a page sends, and when somebody gets up by the number that comes down. For two pages side by side. */
import { expect, test } from "vitest";
import { Mirror } from "../../room/mirror";
import type { PageHost } from "../../room/part";
import { FirstAidOnPage } from "./page";

/** A page, and what it did: the reports that it sent, and how often who plays there got up. */
function page(isIn = true) {
  const did: unknown[] = [];
  const me = { getUp: () => did.push("up") };
  const town = { me: isIn ? me : null, send: (r: unknown) => did.push(r) };
  return { aid: new FirstAidOnPage(town as unknown as PageHost), town, me, did };
}

test("each page says whom it helped, every time", () => {
  const [one, two] = [page(), page()];
  one.aid.helpUp("bo");
  one.aid.helpUp("al");
  two.aid.helpUp("bo");
  expect([one.did, two.did]).toEqual([
    [
      ["help", "bo"],
      ["help", "al"],
    ],
    [["help", "bo"]],
  ]);
});

test("they get up by another number, once, and not by the first one or the same", () => {
  const [one, two] = [page(), page()];
  one.aid.knows(3);
  two.aid.knows(254);
  one.aid.hears(3);
  expect([one.did, two.did]).toEqual([[], []]);
  one.aid.hears(4);
  one.aid.hears(4);
  expect([one.did, two.did]).toEqual([["up"], []]);
  // After 255 it begins at 0 again, and that is another number too.
  for (const n of [254, 255, 0, 0]) two.aid.hears(n);
  expect([one.did, two.did]).toEqual([["up"], ["up", "up"]]);
  // After a break: what happened in it is no news any more.
  one.aid.knows(9);
  one.aid.hears(9);
  expect(one.did).toEqual(["up"]);
});

test("who was caught and helped up in one message is caught: nobody gets out of a cell by it", () => {
  const { aid, did, me } = page();
  const jailed = { ...me, jailed: () => did.push("jailed") };
  /** The page itself, with only what it looks at for that. */
  const mirror = Object.create(Mirror.prototype) as Mirror;
  Object.assign(mirror, {
    ...{ me: jailed, systems: { health: aid }, jails: 0, reports: [], first: 1, paid: 0 },
    renumber: () => did.push("renumber"),
  });
  const near = { ack: 0, money: 7, car: 0, along: 0 };
  mirror.hearsPlayer({ ...near, helped: 1, jails: 1 });
  expect(did).toEqual(["jailed", "up", "renumber"]);
  mirror.hearsPlayer({ ...near, helped: 2, jails: 1 });
  expect(did.slice(3)).toEqual(["up", "renumber"]);
  mirror.hearsPlayer({ ...near, helped: 2, jails: 1 });
  expect(did.slice(5)).toEqual(["renumber"]);
});

test("a page that begins at 0 knows of nothing, and without a player in the city nobody gets up", () => {
  const { aid, did, town, me } = page(false);
  aid.hears(0);
  aid.hears(1);
  town.me = me;
  // That one is over: who comes in later does not get up by it.
  aid.hears(1);
  expect(did).toEqual([]);
  aid.hears(2);
  expect(did).toEqual(["up"]);
});
