/** A boat race with friends: over the wire, with the town on the device of the owner. */
import { expect, test, vi } from "vitest";
import { speedOf } from "../../drive/car";
import { vehicleOf } from "../../drive/vehicles";
import { makeCity } from "../../map/generate";
import { withQuays } from "../../map/quays";
import { defaults } from "../../map/settings";
import type { City } from "../../map/types";
import type { Loose } from "../../play/loose";
import { quotaOf } from "../../play/quota";
import { tidyConfig } from "../../room/config";
import { type Page, TestRoom } from "../../room/testroom";
import { begun, open as table } from "../../room/testtable";
import { courseOf } from "./rules-course";
import type { Course } from "./types";

vi.setConfig({ testTimeout: 90_000, hookTimeout: 60_000 });
const settings = {
  ...defaults(),
  ...{ traffic: 0, walkers: 0, "time-of-day": 14, "day-length": 0, weather: "clear" },
};
const city: City = withQuays(makeCity(settings));
const { start, dx, dy } = courseOf(city) as Course;

/** Everybody in a tunnel boat, side by side in the ring. */
function open(players: number) {
  const room = new TestRoom(city, settings, players);
  const pages = room.pages as Page[];
  room.run(1);
  pages.forEach((p, n) => {
    const v = room.live.guests.get(p.id);
    if (!v) throw new Error(`${p.id} is not here`);
    const b = (n - (players - 1) / 2) * 6;
    const [x, y] = [start.x - dy * b, start.y + dx * b];
    const { town } = room.live;
    const car = town.free(vehicleOf("tunnel-vision"), [200, 60, 50], 0.3, x, y, Math.atan2(dy, dx));
    Object.assign(car, { driven: false, h: -1.1 });
    for (const hero of [v.hero, p.me.hero]) Object.assign(hero, { x, y, h: 0, v: 0, z: 0 });
  });
  room.run(1.2);
  for (const p of pages) p.me.getIn();
  room.run(0.8);
  return { room, pages, at: (n: number) => (pages[n] as Page).me };
}

test("one asks, the other sees that and joins, and then it counts down for both", () => {
  const { room, at } = open(2);
  expect(at(0).hero.car?.vehicle.name).toBe("tunnel-vision");
  expect(at(0).canRace).toBe(true);
  at(0).enters();
  room.run(0.6);
  expect(at(0).race).toMatchObject({ phase: "asks", mine: true, by: "p0", of: 1 });
  expect(at(1).race).toMatchObject({ phase: "asks", mine: false, by: "p0" });
  expect(at(1).race?.time).toBeGreaterThan(12);
  at(1).enters();
  room.run(0.6);
  for (const k of [0, 1]) {
    // With two who play, three boats of the game come along.
    expect(at(k).race).toMatchObject({ phase: "counts", mine: true, of: 5 });
    const foes = at(k).race?.foes ?? [];
    expect(foes).toHaveLength(4);
    expect(foes.every((id) => at(k).town.numbered(id) !== null)).toBe(true);
  }
  // And off they go, at the same moment.
  for (const p of room.pages) p.wish = { push: 1, toward: Math.atan2(dy, dx) };
  room.run(1.5);
  expect(speedOf(at(0).hero.car as Loose)).toBeLessThan(1);
  room.run(4);
  for (const k of [0, 1]) {
    expect(at(k).race?.phase).toBe("on");
    expect(speedOf(at(k).hero.car as Loose)).toBeGreaterThan(15);
    expect(at(k).race?.time).toBeGreaterThan(1);
  }
});

test("a number that is no wish does nothing", () => {
  const { room } = open(1);
  const asks = vi.spyOn(room.live.town.systems.races, "asks");
  const says = (what: number) => {
    asks.mockClear();
    const [page] = room.pages as [Page];
    page.mirror.send(["race", what]);
    room.run(0.3);
    return asks.mock.calls.map(([, wish]) => wish);
  };
  expect(says(3)).toEqual(["stop"]);
  expect(says(4)).toEqual([]);
  expect(says(255)).toEqual([]);
});

test("a race pays a part of the quota. For who roams free that is what a first day asks of so many", async () => {
  const roams = await table(2);
  const first = quotaOf(1, 2, tidyConfig({}));
  expect(roams.city().town.systems.races.base).toBe(first);
  // For them there is no night, so no race is ever stopped.
  const never = vi.spyOn(roams.city().town.systems.races, "stop");
  await roams.t.advance(200);
  expect(never).not.toHaveBeenCalled();
  const days = await begun(2);
  const { run } = days.head();
  if (!run) throw new Error("no days here");
  run.quota = first + 1250;
  const { races } = days.city().town.systems;
  const stops = vi.spyOn(races, "stop");
  await days.t.advance(100);
  expect(races.base).toBe(first + 1250);
  // By day no race is stopped, and at night there is none.
  expect(stops).not.toHaveBeenCalled();
  run.phase = "night";
  await days.t.advance(100);
  expect(stops).toHaveBeenCalled();
});

test("while they vote where the day begins there is no race either", async () => {
  const votes = await table(1, { mode: "quota" });
  const stops = vi.spyOn(votes.city().town.systems.races, "stop");
  await votes.t.advance(100);
  expect(votes.head().run?.phase).toBe("wait");
  expect(stops).toHaveBeenCalled();
});

test("the town hears of the day right before its step. So what was won in the last one of a day still counts", async () => {
  const days = await begun(1);
  const { run } = days.head();
  if (!run) throw new Error("no days here");
  const live = days.city();
  const { town } = live;
  /** Every word once for as long as it is the same: a tick has more than one step. */
  const said: string[] = [];
  const says = (word: string) => {
    if (said.at(-1) !== word) said.push(word);
  };
  const { races } = town.systems;
  vi.spyOn(races, "stop").mockImplementation(() => says("no race"));
  const step = town.step.bind(town);
  vi.spyOn(town, "step").mockImplementation(() => {
    says(`a step by ${run.phase} for ${races.base}`);
    step();
  });
  run.quota = 8000;
  await days.t.advance(200);
  // The quota is brought in, and then the clock of the day runs out by itself.
  [run.banked, run.until] = [run.quota, live.time + 0.3];
  // Never more than one tick at a time. In the one that ends the day the races still go on: only the next one stops them.
  for (let ms = 0; ms < 600 && run.phase === "day"; ms += 10) await days.t.advance(10);
  expect(run.phase).toBe("night");
  expect(said).toEqual(["a step by day for 8000"]);
  await days.t.advance(200);
  expect(said.slice(0, 5)).toEqual([
    "a step by day for 8000",
    ...["no race", "a step by night for 8000"],
    ...["no race", "a step by night for 8000"],
  ]);
});

test("the best time of everybody goes along into the next day, and nothing else", () => {
  const { room } = open(1);
  const { town } = room.live;
  town.systems.races.best.set("p0|bobber", 61.5);
  room.dawn();
  expect(room.live.town).not.toBe(town);
  // What they won and which medals were paid belongs to one day, so these are other races.
  expect(room.live.town.systems.races).not.toBe(town.systems.races);
  expect([...room.live.town.systems.races.best]).toEqual([["p0|bobber", 61.5]]);
});

test("nobody joins: after fifteen seconds it begins without them. And whoever sails off is out", () => {
  const { room, at } = open(2);
  at(0).enters();
  room.run(14);
  expect(at(0).race?.phase).toBe("asks");
  room.run(2.5);
  expect(at(0).race).toMatchObject({ phase: "counts", mine: true, of: 5 });
  expect(at(1).race).toBeNull();
  room.run(3);
  expect(at(0).asksRace("stop")).toBe(true);
  room.run(0.6);
  expect(at(0).race).toBeNull();
});
