/**
 * For tests of what the owner's device tells one player: two of them far out at sea, away from a small city that was made by hand. Nothing
 * of the map comes into a message there, and no time passes unless a test says so. All there is to hear of is put there by the test.
 */
import { type Rgb, vehicleOf } from "../drive/vehicles";
import { testCity } from "../level/testcity";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import { FOLK } from "../people/folk";
import type { Kind } from "../people/look";
import type { Loose } from "../play/loose";
import { Body, type Service } from "../traffic/body";
import { Planks } from "../traffic/planks";
import { Walker } from "../traffic/walker";
import { LiveCity } from "./city";
import { folkLook } from "./testnear";
import { type Pose, readNear } from "./wire";

const SETTINGS = { ...defaults(), traffic: 0, walkers: 0, "day-length": 0, weather: "clear" };
/** Where Ann is. */
export const SEA = { x: 3000, y: 2000 };
const RED: Rgb = [200, 60, 50];

function must<T>(v: T | null | undefined): T {
  if (v === null || v === undefined) throw new Error("missing");
  return v;
}
/** Ann out at sea, and Bo five metres from there. */
export function openSea() {
  const live = new LiveCity(testCity(), SETTINGS, 100);
  live.seats = ["ann", "bo"];
  const [ann, bo] = live.seats.map((id) => live.join(id));
  Object.assign(must(ann).hero, SEA);
  Object.assign(must(bo).hero, { x: SEA.x + 5, y: SEA.y });
  const text = (id = "ann") => must(live.message(id));
  return { live, ann: must(ann), bo: must(bo), text, hears: (id?: string) => readNear(text(id)) };
}
export type Sea = ReturnType<typeof openSea>;

/** Something in the traffic, so many metres to the east. `service`: it is a bus of that line. */
export function drives({ live }: Sea, dx: number, service?: number): Body {
  const b = new Body(9000 + dx, service === undefined ? "car" : "bus", 4.4, 1.8, 0.25);
  Object.assign(b, { x: SEA.x + dx, y: SEA.y + 1, dx: 0, dy: 1, v: 8 });
  b.vehicle = vehicleOf(service === undefined ? "merrow" : "citybus");
  if (service !== undefined) b.service = { id: service } as Service;
  live.flow.bodies.push(b);
  return b;
}
export function walks({ live }: Sea, dx: number): Walker {
  const look = folkLook(FOLK[0] as Kind);
  const w = new Walker(dx, look, null as never, 0, null, 0, null as never);
  Object.assign(w, { x: SEA.x + dx, y: SEA.y - 2, v: 1.5 });
  live.flow.people.walkers.push(w);
  return w;
}
export function stands({ live }: Sea, name: string, dx: number, more: Partial<Loose> = {}): Loose {
  const car = live.town.free(vehicleOf(name), RED, 0.5, SEA.x + dx, SEA.y + 3, 1, "thing:1");
  return Object.assign(car, more);
}
/** Two pieces of a pier, that float. When it is longer there are more. */
export function floats({ live }: Sea, long = 6) {
  const x = [0, long, long, 0].map((v) => SEA.x + 10 + v);
  const y = [0, 0, 3, 3].map((v) => SEA.y + v);
  const empty = { islands: [] } as unknown as City;
  const deck = { x, y, tag: [0, 0, 0, 0] };
  return live.town.systems.rafts.launch([...new Planks(empty, () => true, [["1:7", deck]]).all]);
}

/** How somebody is there, as their own page says. */
export const pose = (more: Partial<Pose> = {}): Pose => ({
  ...{ ...SEA, h: 0, z: 0, dir: 0.5, v: 0, state: "walk", shop: 0, burns: false, sprays: false },
  ...{ helmet: false, health: 80, armour: 20, left: 0, arm: 0, blows: 0, sound: 0 },
  ...more,
});
