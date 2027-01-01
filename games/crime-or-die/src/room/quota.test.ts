/** The days on the whole runtime: how one begins and ends, and the night after it. */
import { describe, expect, test, vi } from "vitest";
import { vehicleOf } from "../drive/vehicles";
import { cardsOf } from "../features/jobs/rules-list";
import type { Asked } from "../features/jobs/types";
import { makeCity } from "../map/generate";
import { fromQuery } from "../map/link";
import { homesOf } from "../play/homes";
import type { Run } from "../play/run";
import { noOwn, UPS } from "../play/upgrades";
import { seedOf, tomorrow } from "./cities";
import { hourAt } from "./clock";
import { tidyConfig } from "./config";
import { game } from "./game";
import type { Gone } from "./head";
import {
  begun,
  type Handle,
  idOf,
  inDen,
  looseIn,
  must,
  open,
  pose,
  runOf,
  says,
  votes,
  wakes,
} from "./testtable";
import type { Report } from "./wire";

vi.setConfig({ testTimeout: 60_000 });

describe("the days and the quota", () => {
  test("the day begins when the first one goes out of the safehouse, for everybody (P102)", async () => {
    const { t, city } = await wakes(2, { minutes: 5 });
    const live = city();
    const clock = () => hourAt(live.settings, live.time, must(t.game(1)).game.later);
    expect(runOf(t, 1)).toMatchObject({ phase: "day", day: 1, until: 0 });
    // A minute of shopping would be three hours of a day this short.
    await t.advance(60_000);
    expect(runOf(t, 1)).toMatchObject({ phase: "day", until: 0, line: [] });
    expect(clock()).toBeGreaterThan(7.9);
    expect(clock()).toBeLessThan(8.3);
    // At the table in there they can already pick a job.
    const { code, police } = must(t.game(1)).game;
    const id = must(cardsOf(code, 1, police !== "off")[0]);
    t.setControls(1, says(inDen(live.city, 19.9, 10.8)));
    await t.advance(300);
    const h = must(t.sessions[1]).attach() as Handle;
    const asks = async (what: Asked) => (await t.run(h.act({ type: "job", id, what }))).outcome;
    expect(await asks("join")).toBe("accepted");
    expect(await asks("leave")).toBe("accepted");
    expect(runOf(t, 0).until).toBe(0);
    // Only one of them goes, and the clock runs for both.
    t.setControls(0, says(pose(live.home.x, live.home.y)));
    await t.advance(800);
    for (const i of [0, 1]) {
      const left = runOf(t, i).until - live.time;
      expect(left).toBeGreaterThan(297);
      expect(left).toBeLessThan(300);
    }
    expect(clock()).toBeCloseTo(8, 0);
    // Back in, the day goes on.
    t.setControls(0, says(inDen(live.city)));
    await t.advance(3000);
    expect(runOf(t, 0).until - live.time).toBeLessThan(297);
  });

  test("the team says where the day begins, and everybody wakes up there", async () => {
    const { t, city } = await open(2, { mode: "quota" });
    const live = city();
    const homes = homesOf(live.city);
    expect(homes.length).toBeGreaterThan(1);
    const { x, y } = live.home;
    for (const i of [0, 1]) t.setControls(i, says(pose(x + i, y)));
    await t.advance(400);
    // Everybody can see the city, so the clock of the vote runs.
    const { until } = runOf(t, 1);
    expect(until - live.time).toBeGreaterThan(14);
    const h = must(t.sessions[1]).attach() as Handle;
    expect((await t.run(h.act({ type: "pick", place: homes.length }))).outcome).toBe("refused");
    // As many for both, so the owner's vote counts.
    await votes(t, [1, 0]);
    expect(runOf(t, 1)).toMatchObject({ phase: "day", day: 1, place: 1 });
    const spot = must(homes[1]);
    expect(Math.hypot(live.home.x - spot.x, live.home.y - spot.y)).toBeLessThan(90);
    expect(Math.hypot(live.home.x - x, live.home.y - y)).toBeGreaterThan(100);
    // The pages wake up there by themselves: they know the place, and that the day began.
    expect(must(t.game(1)).game.home).toEqual(live.home);
    // After a load too, for whoever comes in later.
    const world = must(game.world);
    const data = JSON.parse(JSON.stringify(world.toSave(must(t.hostGame()).game, live)));
    const { world: save } = world.fromSave(data, {} as never);
    const again = world.create({ config: tidyConfig({}), seed: 5, save });
    expect(again.home).toEqual(live.home);
  });

  test("who roams free has none, and begins with something in their pocket", async () => {
    const { t, city } = await open(1);
    expect(must(t.game(0)).game.run).toBeNull();
    expect(must(city().guests.get(idOf(t, 0))).money).toBe(250);
    const meta = must(game.world).meta(must(t.hostGame()).game);
    expect(meta).toMatchObject({ day: 0, mode: "Free roam", money: 250 });
  });

  test("the first day begins in the morning, with nothing, and every page knows the quota", async () => {
    const { t, city } = await begun(2);
    for (const i of [0, 1]) {
      expect(runOf(t, i)).toMatchObject({ phase: "day", day: 1, quota: 6250, banked: 0 });
    }
    expect(must(city().guests.get(idOf(t, 0))).money).toBe(0);
    const { later } = must(t.game(1)).game;
    const { settings, time } = city();
    expect(hourAt(settings, time, later)).toBeCloseTo(8, 1);
    // A day is 15 hours, also in a preset where the clock stands still or runs slower.
    expect(hourAt(settings, runOf(t).until, later)).toBeCloseTo(23, 1);
  });

  test("cash counts once somebody brought it to a teller, and only in a bank", async () => {
    const { t, city } = await begun(2);
    const live = city();
    const guest = must(live.guests.get(idOf(t, 1)));
    guest.money = 1500;
    const { x, y } = live.home;
    t.setControls(1, says(pose(x, y), 1, [["bank"]]));
    await t.advance(400);
    expect(guest.money, "on the street").toBe(1500);
    const vault = must(live.city.islands[0]?.places.find((p) => p.kind === "bank"));
    const inside = pose(vault.x, vault.y, { shop: 77, state: "inside" });
    t.setControls(1, says(inside, 2));
    await t.advance(200);
    t.setControls(1, says(inside, 2, [["bank"], ["bank"]]));
    await t.advance(600);
    expect(guest.money).toBe(0);
    for (const i of [0, 1]) expect(runOf(t, i)).toMatchObject({ banked: 1500, wallet: 1500 });
    expect(guest.tally).toMatchObject({ banked: 1500, haul: 1500 });
  });

  test("once the quota is there, standing on NEXT DAY ends the day too (P108)", async () => {
    const { t, city, head } = await begun(2);
    const live = city();
    const [ann, bo] = [idOf(t, 0), idOf(t, 1)];
    // Before that it means nothing, however long they stand there.
    for (const i of [0, 1]) t.setControls(i, says(inDen(live.city, 26 + i)));
    await t.advance(6000);
    expect(runOf(t, 1)).toMatchObject({ phase: "day", yes: [] });
    Object.assign(must(head().run), { banked: 9000, total: 9000 });
    t.setControls(1, says(inDen(live.city, 10, 14)));
    await t.advance(1500);
    expect(runOf(t, 1).yes).toEqual([]);
    await t.advance(3000);
    expect(runOf(t, 1)).toMatchObject({ phase: "day", yes: [ann] });
    // Whoever walks away again takes it back.
    t.setControls(0, says(inDen(live.city, 10, 13)));
    await t.advance(600);
    expect(runOf(t, 1).yes).toEqual([]);
    t.setControls(0, says(inDen(live.city)));
    // The other one says it on the phone, and does not have to be there.
    const b = must(t.sessions[1]).attach() as Handle;
    await t.run(b.act({ type: "ready", on: true }));
    await t.advance(1000);
    expect(runOf(t, 1)).toMatchObject({ phase: "day", yes: [bo] });
    await t.advance(3500);
    expect(runOf(t, 1)).toMatchObject({ phase: "night", day: 1 });
  });

  test("after a night everything is whole again, and everybody is back at the beginning", async () => {
    const { t, city, head } = await begun(2);
    const live = city();
    const before = live.town;
    const [ann, bo] = [idOf(t, 0), idOf(t, 1)];
    const { x, y } = live.home;
    live.town.stands.take("thing:1", x, y);
    const car = live.town.free(vehicleOf("merrow"), [1, 2, 3], 0.5, x + 9, y, 0);
    live.town.board(must(live.guests.get(bo)), car);
    must(live.guests.get(bo)).hero.car = car;
    must(live.guests.get(bo)).money = 90;
    await t.advance(300);
    // The team has enough, and does not want to wait for the evening.
    Object.assign(must(head().run), { banked: 9000, total: 9000 });
    const [a, b] = [0, 1].map((i) => must(t.sessions[i]).attach() as Handle);
    await t.run(must(a).act({ type: "ready", on: true }));
    await t.run(must(b).act({ type: "ready", on: true }));
    await t.advance(400);
    expect(runOf(t, 1)).toMatchObject({ phase: "night", day: 1, yes: [] });
    expect(must(runOf(t, 1).report).rows.map((r) => r.lost)).toEqual([0, 90]);
    expect((await t.run(must(b).act({ type: "go" }))).outcome).toBe("refused");
    // Nobody is ready by saying so: they have to walk there, and stay for a moment.
    expect((await t.run(must(b).act({ type: "ready", on: true }))).outcome).toBe("refused");
    t.setControls(0, says(inDen(live.city)));
    t.setControls(1, says(inDen(live.city, 20, 12)));
    await t.advance(5000);
    expect(runOf(t, 1)).toMatchObject({ phase: "night", yes: [ann], until: 0 });
    t.setControls(1, says(inDen(live.city)));
    await t.advance(1000);
    expect(runOf(t, 1)).toMatchObject({ phase: "night", yes: [ann, bo] });
    expect(runOf(t, 1).until - live.time).toBeGreaterThan(1);
    // The guns there are paid with what the team has.
    Object.assign(must(head().run), { wallet: 6500 });
    // So are the upgrades. Whoever taps twice does not get two of them.
    const buys = [
      ["spend", 3500],
      ["better", UPS.indexOf("vest"), 1],
      ["better", UPS.indexOf("cars"), 1],
      ["better", UPS.indexOf("cars"), 1],
    ] as Report[];
    t.setControls(1, says(inDen(live.city), 1, buys));
    // A car they already had stands inside for the night, and one is a wreck.
    const van = { name: "packhorse", colour: [9, 9, 9] as [number, number, number] };
    const [whole, wreck] = [
      { ...van, stands: "in" },
      { ...van, stands: "wreck" },
    ] as const;
    head().garage = [whole, wreck, null];
    await t.advance(400);
    expect(runOf(t, 0)).toMatchObject({ wallet: 500, total: 9000, ups: { cars: 1, jobs: 0 } });
    await t.advance(3000);
    // First they look at the city again.
    expect(runOf(t, 1)).toMatchObject({ phase: "wait", day: 2, quota: 7500, place: 0 });
    const h = must(t.sessions[1]).attach() as Handle;
    h.frame();
    await votes(t, [0, 0]);
    await t.advance(400);
    expect(runOf(t, 1)).toMatchObject({ phase: "day", day: 2, quota: 7500, total: 9000 });
    expect(live.town).not.toBe(before);
    // Cars of the team and wanted cars took the place of parked ones. Everybody hears that those are gone.
    const { since } = must(t.game(1)).game;
    const told = h.frame().events.flatMap(({ event: e, tick }) => {
      return e.k === "took" && tick >= since ? e.keys.filter((_, i) => i % 3 === 0) : [];
    });
    h.detach();
    expect(live.log.length).toBeGreaterThan(3);
    expect(told).toEqual(live.log.map(([name]) => name));
    // Only the car of the team stands there, close to where they begin. Not the wreck.
    expect(looseIn(live).map((c) => c.from)).toEqual(["own:0"]);
    const own = must(live.ownCar(0));
    expect(Math.hypot(own.x - live.home.x, own.y - live.home.y)).toBeLessThan(60);
    const { garage } = must(t.game(1)).game;
    expect(garage.map((o) => o?.stands)).toEqual(["out", "wreck", undefined]);
    expect(garage[0]?.at).toEqual([Math.round(own.x), Math.round(own.y)]);
    expect(live.town.stands.taken.has("thing:1")).toBe(false);
    for (const id of [ann, bo]) {
      expect(must(live.guests.get(id))).toMatchObject({ money: 0, health: 100 });
      expect(must(live.guests.get(id)).hero.car).toBeNull();
    }
    // What they bought stays, also in the new town.
    expect(must(live.guests.get(ann)).ups).toEqual(noOwn());
    expect(must(live.guests.get(bo)).ups).toEqual({ ...noOwn(), vest: 1 });
    expect(live.town.systems.dealers.better).toBe(1);
    // The pages hear that nothing is gone any more.
    const cache = must(t.sessions[1]).area?.get() as Gone;
    expect(cache.whole).toBe(true);
    expect(cache.list.map(([name]) => name)).not.toContain("thing:1");
  });

  test("with Random they wake up in another city, that is made while they look at the report", async () => {
    const { t, city, head } = await begun(2, { random: true });
    const live = city();
    const { code } = live.city;
    expect(must(t.game(1)).game).toMatchObject({ code, dice: { seed: "h", nr: 1 } });
    const bo = idOf(t, 1);
    Object.assign(must(head().run), { banked: 9000, total: 9000 });
    const [a, b] = [0, 1].map((i) => must(t.sessions[i]).attach() as Handle);
    await t.run(must(a).act({ type: "ready", on: true }));
    await t.run(must(b).act({ type: "ready", on: true }));
    await t.advance(3000);
    const next = seedOf({ seed: "h", nr: 2 });
    for (const i of [0, 1]) {
      const { game: own } = must(t.game(i));
      expect(own.run).toMatchObject({ phase: "night", day: 1 });
      expect(own.dice).toEqual({ seed: "h", nr: 2 });
      expect(own.code).not.toBe(code);
      expect(own.home).toEqual(live.home);
      // As a page makes it.
      const { settings } = fromQuery(own.map);
      expect(settings.seed).toBe(next);
      expect(makeCity(settings).code).toBe(own.code);
    }
    expect(live.city.code).toBe(must(t.game(1)).game.code);
    // Their pages still say where they were in the city of yesterday. Here that is somewhere else.
    const { hero } = must(live.guests.get(bo));
    expect(Math.hypot(hero.x - live.home.x, hero.y - live.home.y)).toBeLessThan(8);
    for (const i of [0, 1]) t.setControls(i, { ...says(pose(hero.x + 2, hero.y)), city: 2 });
    await t.advance(400);
    expect(must(must(live.guests.get(bo)).pose).x).toBeCloseTo(hero.x, 1);
    for (const i of [0, 1]) t.setControls(i, { ...says(inDen(live.city)), city: 2 });
    await t.advance(4000);
    await votes(t, [1, 1]);
    expect(runOf(t, 1)).toMatchObject({ phase: "day", day: 2, total: 9000, place: 1 });
    const spot = must(homesOf(live.city)[1]);
    expect(Math.hypot(live.home.x - spot.x, live.home.y - spot.y)).toBeLessThan(90);
    expect(live.city.code, "the city of today stays").toBe(must(t.game(1)).game.code);
    expect(hourAt(live.settings, live.time, must(t.game(1)).game.later)).toBeCloseTo(8, 0);
  });

  test("nobody is ready before the next city is there", async () => {
    const dice = { seed: "h", nr: 1 };
    const night = { phase: "night", day: 1 } as Run;
    expect(tomorrow({ dice, run: night })).toEqual({ seed: "h", nr: 2 });
    // It is there, it is still day, or this world has only one city.
    expect(tomorrow({ dice: { ...dice, nr: 2 }, run: night })).toBeNull();
    expect(tomorrow({ dice, run: { ...night, phase: "day" } })).toBeNull();
    expect(tomorrow({ dice: null, run: night })).toBeNull();
    expect(tomorrow({ dice, run: null })).toBeNull();
    const { t, head } = await begun(1, { random: true });
    Object.assign(must(head().run), { phase: "night", since: 0 });
    const h = must(t.sessions[0]).attach() as Handle;
    expect((await t.run(h.act({ type: "ready", on: true }))).outcome).toBe("refused");
    expect((await t.run(h.act({ type: "go" }))).outcome).toBe("refused");
  });

  test("without the quota it ends, and there is no next day", async () => {
    const { t, city, head } = await begun(1);
    must(head().run).until = city().time + 0.5;
    await t.advance(1500);
    expect(runOf(t)).toMatchObject({ phase: "over", day: 1 });
    const h = must(t.sessions[0]).attach() as Handle;
    expect((await t.run(h.act({ type: "ready", on: true }))).outcome).toBe("refused");
    expect((await t.run(h.act({ type: "go" }))).outcome).toBe("refused");
  });

  test("whoever leaves in the middle of a day leaves their cash behind", async () => {
    const { t, city } = await begun(2);
    const id = idOf(t, 1);
    must(city().guests.get(id)).money = 800;
    must(t.sessions[1]).leave();
    await t.advance(500);
    expect(city().gone.get(id)?.money).toBe(0);
  });
});
