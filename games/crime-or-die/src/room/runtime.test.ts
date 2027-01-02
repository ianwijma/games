/** The game on the whole runtime: who comes in, and what they get of the city. What the owner does and says: `runtime-owner.test.ts`. */
import { createRealtimeTable } from "@games/realtime/testing";
import { describe, expect, test, vi } from "vitest";
import { makeCity } from "../map/generate";
import { landsOf } from "../map/lands";
import { fromQuery } from "../map/link";
import { WILD, way, wildMaker } from "../play/testwild";
import { hourAt } from "./clock";
import { tidyConfig } from "./config";
import type { Gone } from "./head";
import { type Handle, idOf, must, open, pose, says, type Table, tracked } from "./testtable";
import { type Report, readNear, readSeats } from "./wire";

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

  test("somebody cut 20 km of path on a land, and who comes in there gets those around them", async () => {
    const { t, city } = await open(1);
    const live = city();
    const { paths } = live.town;
    landsOf(live.city).join(WILD, wildMaker);
    for (const [x, y] of way(20_000)) paths.cut(x, y, 3);
    const j = await t.addPlayer("Dana");
    // They were there before, and the owner's device still knows where.
    const { x, y } = WILD.middle;
    live.gone.set(idOf(t, j), { ...live.keep(must(live.guests.get(idOf(t, 0)))), x, y });
    await t.advance(300);
    expect(must(t.sessions[0]).letIn(idOf(t, j))).toBe(true);
    await t.advance(1000);
    const cache = must(t.sessions[j]).area?.get() as Gone;
    const near = paths.near(x, y, 512);
    expect(near.length).toBeGreaterThan(5);
    const sorted = (dots: readonly number[]) => [...dots].sort((a, b) => a - b);
    expect(cache.paths.map(({ i, j, dots }) => ({ i, j, dots }))).toEqual(
      near.map(({ i, j, dots }) => ({ i, j, dots: sorted(dots) })),
    );
  });
});
