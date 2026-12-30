/** A game that wants no weapons in shops puts one switch off (row 280). Then nothing works there any more. */
import { expect, test, vi } from "vitest";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import { type Page, TestRoom } from "./testroom";

vi.mock("../people/arms", async (load) => ({
  ...(await load<typeof import("../people/arms")>()),
  ARMS_INSIDE: false,
}));
vi.setConfig({ testTimeout: 60_000 });

test("with the switch off nobody hits anybody in a shop, and on the street they still do", () => {
  const settings = { ...defaults(), traffic: 0, walkers: 1, "day-length": 0, weather: "clear" };
  const city: City = makeCity(settings);
  const room = new TestRoom(city, settings, 1);
  const [page] = room.pages as [Page];
  room.run(1);
  expect(page.me.fight.ready).toBe(true);
  page.me.visit("guns");
  room.run(1.2);
  const shop = [...page.me.shops.values()].find((s) => s.unit.kind.id === "guns");
  if (!shop) throw new Error("The shop is not ready");
  const { pay } = shop.room.tills[0] ?? {};
  const [x, y] = shop.toMap(pay?.a ?? 0, pay?.b ?? 0);
  page.me.inside = shop;
  Object.assign(page.me.hero, { x, y, v: 0 });
  room.run(0.4);
  expect(page.me.shop).toBe(shop.id);
  expect(page.me.fight.ready).toBe(false);
  // Nor does the town believe a page that says otherwise.
  const money = room.live.guests.get("p0")?.money;
  const blow = { vx: 3, vy: 0, hurts: true, burns: false };
  page.mirror.brawl(shop, 0, 100, blow, page.me);
  room.run(0.4);
  expect(room.live.guests.get("p0")?.money).toBe(money);
});
