/**
 * For tests of what a page reports and what the owner's device does with it: two players out at sea in a small city that was made by hand,
 * with some cars and somebody on the street. Every number is another one, so two that change places show.
 */
import { vi } from "vitest";
import { type Rgb, vehicleOf } from "../drive/vehicles";
import { withQuays } from "../map/quays";
import { defaults } from "../map/settings";
import { numberOfArm } from "../people/arms";
import { FOLK } from "../people/folk";
import type { Kind } from "../people/look";
import type { Kerb } from "../play/kerb";
import type { Loose } from "../play/loose";
import type { Cart } from "../shops/carts";
import type { Unit } from "../shops/unit";
import { Body, type Service } from "../traffic/body";
import { Walker } from "../traffic/walker";
import { LiveCity } from "./city";
import { folkLook, pierCity } from "./testnear";
import { Page } from "./testroom";
import type { Visitor } from "./visitor";
import { type Controls, type Pose, packSeats, parseControls, type Report } from "./wire";

export const SETTINGS = {
  ...{ ...defaults(), traffic: 0, walkers: 0 },
  ...{ "day-length": 0, weather: "clear" },
};
export const SEA = { x: 3000, y: 2000 };
export const city = withQuays(pierCity(SEA.x + 30, SEA.y));
export const RED: Rgb = [200, 60, 50];

export function must<T>(v: T | null | undefined): T {
  if (v === null || v === undefined) throw new Error("missing");
  return v;
}
export const near = (dx: number, dy: number) => ({ x: SEA.x + dx, y: SEA.y + dy });

/** The number of "0:12", see `lists.test.ts`. */
export const SHOP = 4175962616;
export const unit = {
  ...{ key: "0:12", ...near(-5, -5), ux: 1, uy: 0, wide: 10, deep: 10, seed: 1, face: "front" },
  title: { name: "Guns" },
} as unknown as Unit;
export const thing = (key: string, more: Partial<Kerb> = {}): Kerb => ({
  ...{ key, ...near(2, 1), dx: 1, dy: 0, dice: 0.5, zone: "downtown", what: "loose", h: 0 },
  ...more,
});
export const LAMP = thing("thing:22");
export const TREE = thing("thing:23", { what: "tree" });
export const CRATE = thing("thing:24");
export const BOAT = thing("thing:28", { what: "car" });
export const CART = { key: "cart:25", ...near(3, 1), dx: 1, dy: 0, seed: 1, vendor: {} } as Cart;
export const FENCE = { key: "fence:26", ...near(4, 1), kind: { name: "boards" } };

/** What the owner's device does with what comes in, and where it finds the safehouse of somebody. Private there. */
export interface Inner {
  hear(v: Visitor, r: Report): void;
  take(v: Visitor, c: Controls): void;
  denOf(v: Visitor): Unit | null;
}
export const inner = (live: LiveCity) => live as unknown as Inner;

/** The town with some cars and somebody on the street, and the page of Ann that just heard of all that. */
export function open() {
  const live = new LiveCity(city, SETTINGS, 100);
  const { town, flow } = live;
  live.seats = ["ann", "bo"];
  const [ann, bo] = [live.join("ann"), live.join("bo")];
  Object.assign(ann.hero, SEA);
  Object.assign(bo.hero, near(6, 0));
  // Numbers 1 to 4.
  for (const [name, dx, dy] of [
    ...([["cab", 8, 8] as const, ["merrow", 20, 8] as const] as const),
    ...([["splashback", 8, 20] as const, ["goliard", -20, 9] as const] as const),
  ]) {
    town.free(vehicleOf(name), RED, 0.5, SEA.x + dx, SEA.y + dy, 1).driven = false;
  }
  const own = (id: number) => must(town.loose.find((c) => c.id === id));
  // Bo drives the second one.
  bo.hero.car = own(2);
  town.leaveAgain({ id: 5, kind: "box", ...near(-20, 30), dir: 0 });
  const look = folkLook(FOLK[0] as Kind);
  const walker = new Walker(5, look, null as never, 0, null, 0, null as never);
  Object.assign(walker, near(3, -2));
  flow.people.walkers.push(walker);
  const tram = new Body(-3001, "tram", 20, 2.4, 0.5);
  Object.assign(tram, { ...near(-9, 0), service: { id: 2 } as Service, leg: 0 });
  flow.bodies.push(tram);

  const page = new Page("ann", city);
  page.hears(100, 100, must(live.message("ann")), packSeats([null, null]), []);
  page.flow.advance(100, { x0: SEA.x - 60, y0: SEA.y - 40, x1: SEA.x + 60, y1: SEA.y + 40 });
  town.events.length = 0;
  // They have everything there is, and Bo cannot get up.
  ann.gear = ann.gear.map(() => 9);
  town.friendlyFire = true;
  const pose = { ...SEA, h: 0, z: 0, dir: 0, v: 0, state: "walk", shop: 0 };
  ann.pose = { ...pose, health: 100, armour: 0, left: 0, arm: numberOfArm("smg") } as Pose;
  bo.pose = { ...ann.pose, ...near(1, 0), state: "down" };
  Object.assign(bo.hero, near(1, 0));
  Object.assign(ann.near, { kerbs: [LAMP, TREE, CRATE], carts: [CART], panels: [FENCE] });
  vi.spyOn(town.stands, "unitOf").mockReturnValue(unit);
  vi.spyOn(town.stands, "unitsNear").mockReturnValue([unit]);
  vi.spyOn(inner(live), "denOf").mockReturnValue(unit);

  const { mirror, me } = page;
  const car = (id: number) => must(mirror.numbered(id));
  const says = () => mirror.controls([60, 40]);
  /** As it comes in there: text that was checked. */
  const comes = () => must(parseControls(JSON.parse(JSON.stringify(says()))));
  return { live, town, ann, bo, own, page, mirror, me, car, says, comes, walker, tram };
}
export type Both = ReturnType<typeof open>;

/** What a call was about, by name: cars, people and things are other objects on every device. */
export function named({ town, walker, tram, ann, bo }: Both, v: unknown): unknown {
  if (v === ann || v === bo) return (v as Visitor).id;
  if (v === walker) return "walker";
  if (v === tram) return "tram";
  if (town.loose.includes(v as Loose)) return `c:${(v as Loose).id}`;
  if (v !== null && typeof v === "object" && "key" in v) return v.key;
  return v;
}
