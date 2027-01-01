/**
 * One boat that two people want in the same moment: at a pier, on its round, and by jumping over from their own. Over the wire, so for a
 * moment both have it on their page. The device of the owner says who was first, and there is only ever one of that boat.
 */
import { beforeEach, expect, test, vi } from "vitest";
import { vehicleOf } from "../../drive/vehicles";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import type { Loose } from "../../play/loose";
import { type Page, TestRoom } from "../../room/testroom";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });
const settings = {
  ...defaults(),
  ...{ traffic: 0, walkers: 0, "time-of-day": 14, "day-length": 0, weather: "clear" },
};
const city = makeCity(settings);
type Spot = { x: number; y: number };
let room: TestRoom;
/** The first one has the room on their own device. What the second one does comes in there 0.05 seconds later. */
const at = (n: number) => (room.pages[n] as Page).me;
const inTown = (n: number) => {
  const v = room.live.guests.get(`p${n}`);
  if (!v) throw new Error(`p${n} is not here`);
  return v.hero;
};
/** Puts them somewhere, on their page and in the town. */
const put = (n: number, { x, y }: Spot, more: object = {}) => {
  for (const hero of [at(n).hero, inTown(n)]) Object.assign(hero, { x, y, h: 0, v: 0, z: 0 }, more);
};
/** Who has a wheel, in the town and on their own page. */
const wheels = () => ({
  town: [0, 1].map((n) => inTown(n).car !== null),
  pages: [0, 1].map((n) => at(n).hero.car !== null),
});
/** All that were once the one with this name. */
const named = (from: string) => room.live.town.loose.filter((c) => c.from === from);
/** How many boats each of them sees where that one is. */
const seen = ({ x, y }: Loose) =>
  [0, 1].map((n) => at(n).loose.filter((c) => Math.hypot(c.x - x, c.y - y) < 2).length);

beforeEach(() => {
  room = new TestRoom(city, settings, 2);
  room.run(1);
});

/** Both beside a boat that lies at its pier. */
function besideOne() {
  const { stands, ground } = at(0).town;
  const berth = at(0)
    .boats(200)
    .find(({ key }) => {
      const k = stands.moored.find((o) => o.key === key);
      return k && ground.wet(k.x, k.y);
    });
  if (!berth) throw new Error("no boat");
  for (const n of [0, 1]) put(n, berth);
  room.run(1);
  for (const n of [0, 1]) expect(at(n).within()?.label).toBe(berth.label);
  return berth;
}
/** The one who was too late finds out, and swims. Nobody is thrown out of the town, and there is no second boat. */
function goesTo(winner: 0 | 1, from: string) {
  const [boat, ...more] = named(from) as [Loose, ...Loose[]];
  expect(more).toEqual([]);
  const own = [0, 1].map((n) => n === winner);
  expect(wheels()).toEqual({ town: own, pages: own });
  expect(inTown(winner).car === boat).toBe(true);
  expect(seen(boat)).toEqual([1, 1]);
  const late = winner === 0 ? 1 : 0;
  expect([at(late).hero.rides, at(late).hero.swims]).toEqual([null, true]);
  return boat;
}

test("at a pier: for a moment both have it, and then only the one on the device of the owner", () => {
  const { key } = besideOne();
  at(1).use();
  at(0).use();
  expect(wheels()).toEqual({ town: [false, false], pages: [true, true] });
  room.run(0.05);
  expect(wheels()).toEqual({ town: [true, false], pages: [true, true] });
  room.run(1);
  goesTo(0, key);
});

test("at a pier: who is far away has it, when what they did came in first", () => {
  const { key } = besideOne();
  at(1).use();
  room.run(0.1);
  expect(wheels()).toEqual({ town: [false, true], pages: [false, true] });
  // On this page it still lies at its pier, with nobody in it.
  expect(at(0).within()).toMatchObject({ along: false });
  at(0).use();
  room.run(1);
  goesTo(1, key);
});

test("on its round: it comes off that once", () => {
  const { x, y } = besideOne();
  const { flow, ground } = room.live.town;
  const isOpen = (r: Spot & { dx: number; dy: number }) =>
    [5, 9, 14].every((d) => ground.wet(r.x - r.dy * d, r.y + r.dx * d));
  const tug = flow.rounds
    .at(flow.time, x - 4000, y - 4000, x + 4000, y + 4000)
    .find((r) => r.boat === "tug" && isOpen(r));
  if (!tug) throw new Error("no tug");
  /** Both swim along, right beside it. */
  const swim = () => {
    const page = at(0).town.flow;
    const near = page.rounds.at(page.time, tug.x - 300, tug.y - 300, tug.x + 300, tug.y + 300);
    const r = near.find((o) => o.id === tug.id) ?? tug;
    for (const n of [0, 1]) {
      const d = 3.4 + n * 0.4;
      put(n, { x: r.x - r.dy * d, y: r.y + r.dx * d }, { swims: true });
    }
  };
  for (let k = 0; k < 20; k++) {
    swim();
    room.run(0.05);
  }
  swim();
  for (const n of [1, 0]) {
    expect(at(n).within()?.label).toBe("Pushover");
    at(n).use();
  }
  room.run(1);
  const boat = goesTo(0, `field:${tug.id}`);
  // Its skipper is gone, and nobody sees it sail its round any more.
  expect([boat.aboard, boat.driven]).toEqual([[], false]);
  for (const town of [room.live.town, at(0).town, at(1).town]) {
    expect(town.flow.rounds.taken.has(tug.id)).toBe(true);
  }
});

test("by jumping over: both let go of their own, and one of them lands in the water", () => {
  const { x, y } = besideOne();
  const { town } = room.live;
  const RING = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => (k / 8) * Math.PI * 2);
  const isOpen = (cx: number, cy: number) =>
    [0, 15, 30].every((r) =>
      RING.every((w) => town.ground.wet(cx + Math.cos(w) * r, cy + Math.sin(w) * r)),
    );
  const spots = Array.from({ length: 60 }, (_, k) => 60 + k * 40).flatMap((far) =>
    RING.map((w) => ({ x: x + Math.cos(w) * far, y: y + Math.sin(w) * far })),
  );
  const sea = spots.find((s) => isOpen(s.x, s.y));
  if (!sea) throw new Error("no open water");
  /** Three side by side: the one in the middle is nobody's. */
  const [first, second, middle] = [-3.6, 3.6, 0].map((off, n) => {
    const spot = [sea.x + off, sea.y, Math.PI / 2] as const;
    const car = town.free(vehicleOf("splashback"), [9, 9, 9], 0.4, ...spot, `test:${n}`);
    return Object.assign(car, { driven: false, h: -1.1 });
  }) as [Loose, Loose, Loose];
  for (const n of [0, 1]) put(n, { x: sea.x + (n ? 9 : -9), y: sea.y }, { swims: true });
  room.run(0.5);
  const seenAs = (n: number, car: Loose) => {
    const own = at(n).loose.find((c) => Math.hypot(c.x - car.x, c.y - car.y) < 1);
    if (!own) throw new Error("they do not see it");
    return own;
  };
  at(0).drives(seenAs(0, first));
  at(1).drives(seenAs(1, second));
  room.run(0.3);
  expect([inTown(0).car === first, inTown(1).car === second]).toEqual([true, true]);
  for (const n of [1, 0]) {
    expect(at(n).alongside()?.get()).toBe(seenAs(n, middle));
    expect(at(n).jumpsOver()).toBe(true);
  }
  expect(wheels().pages).toEqual([false, false]);
  room.run(1);
  expect(goesTo(0, "test:2")).toBe(middle);
  // What they left is there still, and nobody has the wheel of it.
  for (const car of [first, second]) {
    expect([town.loose.includes(car), town.driverOf(car)]).toEqual([true, null]);
  }
});
