/** The game on the whole runtime: lobby, relay, and everybody who comes and goes. */
import { createRealtimeTable } from "@games/realtime/testing";
import { describe, expect, test, vi } from "vitest";
import { makeCity } from "../map/generate";
import { fromQuery } from "../map/link";
import { homesOf } from "../play/homes";
import { hourAt } from "./clock";
import { tidyConfig } from "./config";
import { game } from "./game";
import type { Action, Gone } from "./head";
import { type Handle, idOf, must, open, pose, says, type Table, tracked } from "./testtable";
import { parseControls, type Report, readNear, readSeats } from "./wire";

vi.setConfig({ testTimeout: 60_000 });

describe("the runtime", () => {
  test("everybody gets the map, its code, and what is close to them", async () => {
    const { t, city } = await open(3);
    // A new round begins between nine and ten in the morning. A world that has a clock already keeps that one, and so does the head.
    expect(Math.floor(hourAt(city().settings, city().time))).toBe(9);
    for (let i = 0; i < 3; i++) {
      const head = must(t.game(i)).game;
      expect(head.map).toContain("seed=h");
      expect(head.code).toBe(city().city.code);
      const h = must(t.sessions[i]).attach() as Handle;
      await t.advance(300);
      const { near } = h.frame();
      expect(near.length).toBeGreaterThan(1);
      const read = readNear(near[0]?.d as string);
      const guest = must(city().guests.get(idOf(t, i)));
      expect(Math.hypot(read.x - guest.hero.x, read.y - guest.hero.y)).toBeLessThan(0.1);
      expect(read.money).toBe(250);
      h.detach();
    }
  });

  test("without a seed everybody still makes the city that the owner's worker made", async () => {
    const maps = new Set<string>();
    for (const players of [1, 2]) {
      const { own, city } = tracked();
      const t = (await createRealtimeTable(own, { players, seed: players })) as Table;
      const config = tidyConfig({ map: "One island" });
      await t.run(must(t.sessions[0]).configure(config));
      await t.start();
      await t.advance(400);
      const head = must(t.game(players - 1)).game;
      maps.add(head.map);
      expect(head.code).toBe(city().city.code);
      // As a page makes it: from the settings in the head.
      expect(makeCity(fromQuery(head.map).settings).code).toBe(head.code);
    }
    expect(maps.size, "another city every time").toBe(2);
  });

  test("where a guest walks and what they pay reaches the owner, once", async () => {
    const { t, city } = await open(2);
    const { x, y } = must(city().guests.get(idOf(t, 1))).hero;
    const h = must(t.sessions[0]).attach() as Handle;
    // The same report in every message, until the town says that it has it.
    t.setControls(1, says(pose(x + 2, y), 1, [["pay", 40]]));
    await t.advance(600);
    const seats = readSeats(must(h.frame().latest).snapshot.p);
    expect(seats[1]?.x).toBeCloseTo(x + 2, 1);
    expect(must(city().guests.get(idOf(t, 1))).money).toBe(210);
    expect(must(t.hostGame()).game.players[idOf(t, 1)]?.money).toBe(210);
  });

  test("who comes in later hears what is gone already", async () => {
    const { t, city } = await open(1);
    const { x, y } = city().home;
    for (let k = 0; k < 300; k++) city().town.stands.take(`thing:${k}`, x, y);
    await t.advance(300);
    const j = await t.addPlayer("Dana");
    await t.advance(300);
    expect(must(t.sessions[0]).letIn(idOf(t, j))).toBe(true);
    await t.advance(4000);
    const cache = must(t.sessions[j]).area?.get() as Gone;
    const known = new Set(cache.list.map(([name]) => name));
    expect(cache.whole).toBe(true);
    for (const [name] of city().log) expect(known.has(name), name).toBe(true);
    expect(must(t.game(j)).game.players[idOf(t, j)]?.name).toBe("Dana");
  });

  test("who roams free says where they come in, also who joins later, and not after a reload", async () => {
    const { t, city } = await open(2);
    const live = city();
    const asks = (i: number) => readNear(must(live.message(idOf(t, i)))).asks;
    expect([asks(0), asks(1)]).toEqual([true, true]);
    // Until then nobody sees them.
    expect(live.seen(idOf(t, 1))).toBeNull();
    const [spot] = homesOf(live.city);
    const { x, y } = must(spot);
    t.setControls(1, says(pose(x, y)));
    await t.advance(300);
    expect([asks(0), asks(1)]).toEqual([true, false]);
    expect(live.seen(idOf(t, 1))?.x).toBeCloseTo(x, 1);
    // Whoever left for real comes in again. Their page takes them there, so they are in no car.
    const bo = idOf(t, 1);
    live.leave(bo);
    expect(live.join(bo).asks).toBe(true);
    // The owner's page reloads: everybody is where they were.
    const world = must(game.world);
    const data = JSON.parse(JSON.stringify(world.toSave(must(t.hostGame()).game, live)));
    const saved = (mode: "recover" | "continue") => {
      const back = world.fromSave(data, {} as never);
      const { state } = must(world.rejoin)(back, must(t.hostGame()).game, { mode } as never);
      const own = world.create({ config: tidyConfig({}), seed: 5, save: state.world });
      // As the first tick of a round does.
      own.asks = true;
      return own.join(bo).asks;
    };
    expect(saved("recover")).toBe(false);
    expect(saved("continue"), "another Start").toBe(true);
  });

  test("what does not stand there cannot be broken", async () => {
    const { t, city } = await open(2);
    const { x, y } = must(city().guests.get(idOf(t, 1))).hero;
    const before = city().log.length;
    const made: Report[] = ["smash", "cart", "panel"].map(
      (kind, k) => [kind, `made:up:${k}`, 1, 1] as Report,
    );
    t.setControls(1, says(pose(x, y), 1, made));
    await t.advance(500);
    expect(must(city().guests.get(idOf(t, 1))).done).toBe(3);
    const names = city().log.map(([name]) => name);
    expect(names.slice(before).filter((n) => n.includes("made:up"))).toEqual([]);
  });

  test("who comes in while nothing is gone hears that too", async () => {
    const { t } = await open(2);
    await t.advance(1500);
    for (const i of [0, 1]) {
      const cache = must(t.sessions[i]).area?.get() as Gone;
      expect(cache.whole, `player ${i}`).toBe(true);
    }
  });

  test("the owner is away for a moment: the city waits, and goes on as it was", async () => {
    const { t, city } = await open(2);
    const before = city();
    await t.disconnect(0);
    await t.advance(1000);
    const { time } = before;
    await t.advance(5000);
    expect(before.time).toBe(time);
    expect(t.hostIndex()).toBe(-1);
    await t.reconnect(0);
    await t.advance(1500);
    expect(t.hostIndex()).toBe(0);
    expect(city()).toBe(before);
    expect(before.time).toBeGreaterThan(time);
    expect(before.time).toBeLessThan(time + 3);
  });

  test("only the owner puts friendly fire off, and everybody hears it", async () => {
    const { t, city } = await open(2);
    const [ann, bo] = [0, 1].map((i) => must(t.sessions[i]).attach() as Handle);
    expect(city().town.friendlyFire).toBe(true);
    const answer = await t.run(must(bo).act({ type: "friendly", on: false }));
    expect(answer.outcome).toBe("refused");
    await t.advance(300);
    expect(city().town.friendlyFire).toBe(true);
    await t.run(must(ann).act({ type: "friendly", on: false }));
    await t.advance(500);
    expect(city().town.friendlyFire).toBe(false);
    for (const i of [0, 1]) expect(must(t.game(i)).game.friendly, `player ${i}`).toBe(false);
  });

  test("the owner says how long the others wait for them, and the save knows it (row 52)", async () => {
    const { t } = await open(2);
    const [ann, bo] = [0, 1].map((i) => must(t.sessions[i]).attach() as Handle);
    const waits = () => [0, 1].map((i) => must(t.game(i)).game.wait);
    expect(waits()).toEqual([3, 3]);
    expect((await t.run(must(bo).act({ type: "wait", minutes: 10 }))).outcome).toBe("refused");
    await t.run(must(ann).act({ type: "wait", minutes: 10 }));
    await t.advance(500);
    expect(waits()).toEqual([10, 10]);
    const { ownerWaitMs } = game;
    expect(ownerWaitMs?.(must(game.defaultConfig), must(t.game(0)).game)).toBe(600_000);
    // In the lobby nobody said anything yet.
    expect(ownerWaitMs?.(must(game.defaultConfig), null)).toBe(180_000);
    // Any other number of minutes is not one of the choices.
    const odd = { type: "wait", minutes: 7 } as Action;
    expect((await t.run(must(ann).act(odd))).outcome).not.toBe("applied");
    // And putting friendly fire off changes nothing about it.
    await t.run(must(ann).act({ type: "friendly", on: false }));
    await t.advance(500);
    expect(waits()).toEqual([10, 10]);
  });

  test("the head stays small, also with eight players", async () => {
    const { t } = await open(8);
    await t.advance(1000);
    expect(JSON.stringify(t.savedGame()).length).toBeLessThan(6000);
  });
});

describe("what a page says", () => {
  test("is dropped when anything about it is wrong", () => {
    const good = says(pose(1, 2), 1, [
      ["pay", 5],
      ["in", "c:4"],
    ]);
    expect(parseControls(JSON.parse(JSON.stringify(good)))).toEqual(good);
    for (const bad of [
      null,
      "hello",
      { ...good, p: { ...good.p, x: Number.NaN } },
      { ...good, p: { ...good.p, x: 1e9 } },
      { ...good, p: { ...good.p, state: "ghost" } },
      { ...good, w: { ref: "c:1" } },
      { ...good, city: 1.5 },
      { ...good, city: "2" },
      { ...good, n: 0 },
      { ...good, see: [1] },
      { ...good, r: [["pay", -5]] },
      { ...good, r: [["pay", 5, 6]] },
      { ...good, r: [["toString"]] },
      { ...good, r: Array.from({ length: 61 }, () => ["drop"]) },
    ]) {
      expect(parseControls(bad)).toBeNull();
    }
  });
});
