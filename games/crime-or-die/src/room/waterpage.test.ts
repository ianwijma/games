/**
 * Piers and boats with others: what a guest's page works out by itself, what it leaves to the owner's device, and what that device tells
 * everybody. A page is a town that replaces some of these methods, so each test here is red when one of the town itself runs in its place.
 */
import { afterEach, expect, test, vi } from "vitest";
import { HANDS_OFF, STEP } from "../drive/car";
import { drifts } from "../drive/drift";
import type { Loose } from "../play/loose";
import type { Plank } from "../traffic/planks";
import type { Rounder } from "../traffic/rounds";
import { type Both, must, near, open } from "./testreports";

afterEach(() => {
  vi.restoreAllMocks();
});

const GAS = { ...HANDS_OFF, gas: 1 };
/** Ann steers the motorboat, on her page and on the owner's device. */
function aboard() {
  const both = open();
  const { me, ann, car, own, mirror } = both;
  me.hero.car = car(3);
  ann.hero.car = own(3);
  const { planks } = mirror.ground;
  /** The pieces of the pier in the sea: four of them, 30 metres from her. */
  const pier = [...planks.all].sort((p, q) => p.x - q.x);
  expect(pier).toHaveLength(4);
  return { ...both, boat: car(3), pier, planks };
}
/** What the page has to say about piers. */
const panels = ({ comes }: Pick<Both, "comes">) => comes().r.filter(([what]) => what === "panel");
const at = ({ x, y, dir, vx, vy, spin }: Loose) => ({ x, y, dir, vx, vy, spin });

test("a guest sails through a pier: their page breaks it and says so, and what comes loose it leaves to the owner", () => {
  const both = aboard();
  const { mirror, boat, pier, planks } = both;
  const loosened = vi.spyOn(planks, "loosenedBy").mockReturnValue([[must(pier[3])]]);
  Object.assign(boat, { ...near(36, -4.6), dir: Math.PI / 2, vx: 0, vy: 16, spin: 0 });
  mirror.systems.boats.sails(boat, GAS);
  const gone = pier.filter((p) => mirror.stands.taken.has(p.key));
  expect(gone.length).toBeGreaterThan(0);
  const half = expect.any(Number);
  expect(panels(both).map((r) => r[1])).toEqual(gone.map((p) => p.key).sort(byTurn(both)));
  expect(panels(both)[0]).toEqual(["panel", expect.any(String), half, 8]);
  expect([loosened.mock.calls, mirror.systems.rafts.all]).toEqual([[], []]);
});
/** In the order in which they were taken. */
function byTurn({ mirror }: Both) {
  const all = [...mirror.stands.taken];
  return (a: string, b: string) => all.indexOf(a) - all.indexOf(b);
}

test("a piece breaks off a raft on the page of a guest: into which parts that falls apart, the owner says", () => {
  const both = aboard();
  const { mirror, me, pier } = both;
  const [first, middle, last] = pier as [Plank, Plank, Plank];
  for (const p of [first, middle, last]) mirror.stands.take(p.key, p.x, p.y);
  const raft = mirror.systems.rafts.launch([first, middle, last]);
  const loses = vi.spyOn(mirror.systems.rafts, "loses");
  mirror.systems.rafts.splinter(middle, 3, 4, me);
  expect(panels(both)).toEqual([["panel", middle.key, 3, 4]]);
  expect(mirror.systems.rafts.all).toEqual([raft]);
  expect([...raft.planks.values()]).toEqual([first, last]);
  expect(loses).not.toHaveBeenCalled();
  // It is gone now, so there is nothing more to say.
  mirror.systems.rafts.splinter(middle, 3, 4, me);
  expect(panels(both)).toHaveLength(1);
});

test("a guest runs into a boat on its round: their page asks for it, and does not know who is in it", () => {
  const { mirror, boat, comes } = aboard();
  const { x, y } = near(8, 20);
  Object.assign(boat, { x, y, dir: 0, vx: 0, vy: 0, spin: 0 });
  const round = { id: "1:2", x: x + 6.5, y: y + 0.4, dx: -1, dy: 0, v: 6, dice: 0.5 };
  const comesBy = { ...round, tractor: null, boat: "speedboat" } as Rounder;
  vi.spyOn(mirror, "floaters").mockReturnValue([comesBy]);
  mirror.systems.boats.sails(boat, GAS);
  // First that it is a real boat now, and then that they hit it.
  expect(comes().r.map(([what, about]) => [what, about])).toEqual([
    ["pull", "field:1:2"],
    ["hit", "field:1:2"],
  ]);
  const loose = must(mirror.loose.at(-1));
  expect([loose.from, loose.aboard]).toEqual(["field:1:2", []]);
});

test("a boat that a guest left goes with the wind on their page, past what hangs on a hook of somebody else", () => {
  const { mirror, boat } = aboard();
  const next = mirror.free(boat.vehicle, boat.colour, 0.5, boat.x + 2, boat.y + 1, 0);
  const goes = (held: boolean) => {
    Object.assign(boat, { ...near(8, 20), dir: 0, vx: 3, vy: 0, spin: 0, moor: null });
    Object.assign(next, { ...near(10, 21), dir: 0, vx: 0, vy: 0, spin: 0, moor: null });
    vi.spyOn(mirror, "isHeld").mockReturnValue(held);
    mirror.systems.boats.drifts(boat);
    return at(next);
  };
  expect(goes(true)).toEqual({ ...near(10, 21), dir: 0, vx: 0, vy: 0, spin: 0 });
  expect(goes(false).vx).toBeGreaterThan(0);
  // Nobody else pushed it, so it is where the wind takes it.
  mirror.loose.splice(mirror.loose.indexOf(next), 1);
  const same = { ...boat };
  drifts(same, mirror.sea.windAt(boat.x, boat.y, 0.4), STEP, null);
  mirror.systems.boats.drifts(boat);
  expect(at(boat)).toEqual(at(same));
});

test("on the owner's device every page hears of a boat that comes loose with its pier, and of one that is tied up", () => {
  const { town, ann, own } = open();
  const boat = own(3);
  town.changed.length = 0;
  town.moors(ann, boat, { x: boat.x, y: boat.y, rope: 0 });
  expect([town.changed, town.systems.boats.moored.get(ann)]).toEqual([[3], boat]);
  const pier = [...town.ground.planks.all].sort((p, q) => p.x - q.x) as [Plank, Plank, Plank];
  const [, hit, end] = pier;
  // Its stern lies along the last pieces of the pier, and its bow out at sea.
  Object.assign(boat, { x: end.x + 5, y: end.y - 3.2, dir: 0 });
  vi.spyOn(town.ground.planks, "loosenedBy").mockReturnValue([pier.slice(2)]);
  vi.spyOn(town.systems.rafts, "isSturdy").mockReturnValue(false);
  town.changed.length = 0;
  town.systems.rafts.splinter(hit, 0, 0, null);
  expect([town.changed, boat.moor, town.systems.boats.moored.size]).toEqual([[3], null, 0]);
});
