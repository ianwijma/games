/** The game on the whole runtime: where who roams free comes in, what the owner does and says, and what a page may say. See `runtime.test.ts`. */
import type { RealtimeSessionOptions } from "@games/realtime";
import { createRealtimeTable } from "@games/realtime/testing";
import { describe, expect, test, vi } from "vitest";
import { landsOf } from "../map/lands";
import { homesOf } from "../play/homes";
import { WILD, wildMaker } from "../play/testwild";
import { tidyConfig } from "./config";
import { game } from "./game";
import type { Action, Gone } from "./head";
import { Page } from "./testroom";
import { type Handle, idOf, must, open, pose, says, type Table, tracked } from "./testtable";
import { parseControls, readNear } from "./wire";

vi.setConfig({ testTimeout: 60_000 });

describe("the runtime", () => {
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

  test("the owner's page reloads: no save has cut paths, so those are gone for everybody, and a friend hears that", async () => {
    const { own, city } = tracked();
    let options: Partial<RealtimeSessionOptions> = {};
    const sessionOptions = (i: number) => (i === 0 ? options : {});
    const t = (await createRealtimeTable(own, { players: 2, sessionOptions })) as Table;
    await t.run(must(t.sessions[0]).configure(tidyConfig({ map: "One island", seed: "h" })));
    await t.start();
    await t.advance(400);
    const { x, y } = WILD.middle;
    const before = city();
    landsOf(before.city).join(WILD, wildMaker);
    for (const i of [0, 1]) t.setControls(i, says(pose(x + i, y)));
    await t.advance(500);
    for (let d = 0; d < 60; d++) before.town.paths.cut(x + d, y, 3);
    await t.advance(1000);
    const { mirror } = new Page(idOf(t, 1), before.city);
    /** Whether the friend walks there as through open forest, on their own page. */
    const isOpen = () => {
      mirror.missed(must(t.sessions[1]).area?.get() as Gone);
      return mirror.ground.at(x + 30, y).most === undefined;
    };
    expect(isOpen()).toBe(true);

    const taken = await t.run(must(t.sessions[0]).capture({ pause: false, kind: "linkLost" }));
    const envelope = must(taken).toEnvelope({
      ...{ worldId: "one", name: "One", createdAt: 1, savedAt: 2, revision: 1 },
    });
    options = { restore: { load: () => Promise.resolve({ status: "save", envelope }) } };
    await t.reload(0);
    await t.settle();
    await t.advance(1500);
    const after = city();
    expect(after).not.toBe(before);
    landsOf(after.city).join(WILD, wildMaker);
    await t.advance(1500);
    expect(t.hostIndex()).toBe(0);
    expect(must(after.guests.get(idOf(t, 1))).hero.x).toBeCloseTo(x + 1, 1);
    expect(after.town.ground.at(x + 30, y).most).toBe(2);
    expect(isOpen()).toBe(false);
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
