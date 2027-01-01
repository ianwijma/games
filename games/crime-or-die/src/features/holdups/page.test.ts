/** A hold-up on a page: what it sends instead of doing it, and what the screen of everybody says when a till is empty. */
import { expect, test } from "vitest";
import { withQuays } from "../../map/quays";
import type { NewsNow } from "../../room/boardpart";
import { HERE, pierCity, quiet } from "../../room/testnear";
import { Page } from "../../room/testroom";
import { packNear } from "../../room/wire";
import { till } from "./hud";

test("a page sends which till it is and which part of it they have, and does nothing of that itself", () => {
  const page = new Page("ann", withQuays(pierCity(HERE.x + 20, HERE.y)));
  page.hears(100, 100, packNear(quiet({})).text, "", []);
  const { mirror, me } = page;
  const { holdups } = mirror.systems;
  const shop = { key: "0:12" } as never;
  holdups.holdsUp(me, shop, -1);
  holdups.letsTillGo(me, 0);
  holdups.holdsUp(me, shop, 3);
  holdups.letsTillGo(me, 0.456);
  // Nobody has more than all of it.
  holdups.letsTillGo(me, 1.2);
  expect(mirror.controls([60, 40]).r).toEqual([
    ["holdup", 4175962616, -1],
    ["till", 0],
    ["holdup", 4175962616, 3],
    ["till", 46],
    ["till", 100],
  ]);
  expect([...mirror.stands.taken]).toEqual([]);
});

test("the screen says who it was, and again for another till or in another second", () => {
  const says = (now: number, by: string, shop: string) =>
    till.says?.till?.({ k: "till", by, name: shop, much: 420 }, {
      ...{ page: { now }, name: (id: string) => (id === "ann" ? "You" : "Bo") },
    } as unknown as NewsNow);
  expect(says(50.4, "ann", "Crumbs")).toEqual({
    ...{
      key: "till Crumbs 50",
      title: "You took $420 from Crumbs",
      about: "It is closed for today",
    },
  });
  expect(says(51, "bo", "Dough")).toMatchObject({
    ...{ key: "till Dough 51", title: "Bo took $420 from Dough" },
  });
});
