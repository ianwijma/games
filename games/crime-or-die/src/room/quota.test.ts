/** The days on the whole runtime: how one begins, and the cash that counts in it. How one ends, and the night: `quota-night.test.ts`. */
import { describe, expect, test, vi } from "vitest";
import { cardsOf } from "../features/jobs/rules-list";
import type { Asked } from "../features/jobs/types";
import { homesOf } from "../play/homes";
import { hourAt } from "./clock";
import { tidyConfig } from "./config";
import { game } from "./game";
import {
  begun,
  type Handle,
  idOf,
  inDen,
  must,
  open,
  pose,
  runOf,
  says,
  votes,
  wakes,
} from "./testtable";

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

  test("whoever leaves in the middle of a day leaves their cash behind", async () => {
    const { t, city } = await begun(2);
    const id = idOf(t, 1);
    must(city().guests.get(id)).money = 800;
    must(t.sessions[1]).leave();
    await t.advance(500);
    expect(city().gone.get(id)?.money).toBe(0);
  });
});
