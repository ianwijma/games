/**
 * Saves that people have, and that still have to open: `oldsave.json`, written by hand by an agent. A save has almost everything by
 * name, so a word in it that is called something else from now on breaks it as well. When this goes red, the reader has to learn
 * something: do not change the save.
 *
 * Their city is a small one made by hand, that comes from a level file. So another map maker changes nothing here. Of a city from another
 * release nothing is read but its players, so most tests here say that this one made it.
 */
import { beforeAll, describe, expect, test } from "vitest";
import { KINDS } from "../features/hitlist/types";
import { packLevel } from "../level/index";
import { fromQuery, MAKER, toQuery } from "../map/link";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import { CARRIES } from "../people/arms";
import { aimOf } from "../play/aimed";
import { badgeOf, STANDS } from "../play/garage";
import { STRENGTHS } from "../play/law";
import { COUNTS } from "../play/lives";
import { DIFFICULTIES, GROWTHS, LENGTHS } from "../play/quota";
import { PHASES } from "../play/run";
import { wishOf } from "../play/wished";
import { BREAKS } from "../shops/pieces";
import { OWN, SHARED } from "../shops/upids";
import { WAITS } from "./acts/rules";
import { MODES } from "./config";
import { game, lobbyOf } from "./game";
import type { Head } from "./head";
import { makeReady } from "./levels";
import oldsave from "./oldsave.json";
import type { SavedWorld } from "./saved";
import { pierCity } from "./testnear";

type Save = { head: Record<string, unknown>; world: Record<string, unknown> };

function must<T>(v: T | null | undefined): T {
  if (v === null || v === undefined) throw new Error("missing");
  return v;
}
const world = must(game.world);

let city: City;
beforeAll(async () => {
  city = pierCity(3100, 2100);
  const about = { name: "Crime or Die", settings: defaults() };
  await makeReady((await packLevel(city, about)) as Uint8Array<ArrayBuffer>);
});
/** As it comes out of the browser. The code of the city is that of the file it came with. */
function stored(name: "whole" | "first"): Save {
  const { head, world: own } = structuredClone(oldsave[name]) as Save;
  const map = toQuery(fromQuery(String(head.map)).settings, { changedOnly: true });
  return { head: { ...head, map, code: city.code }, world: own };
}
const open = (save: Save) => world.fromSave(save as never, {} as never);
/** The owner's page was loaded again, and the round goes on where it was. */
function goesOn(save: Save) {
  const { head, ...saved } = open(save);
  const { state } = must(world.rejoin)({ head, ...saved }, head, { mode: "recover" } as never);
  const live = world.create({ config: game.defaultConfig, seed: 5, save: state.world });
  return { live, head: state.head };
}

describe("a save with everything in it", () => {
  test("is read as it was written", () => {
    const save = stored("whole");
    const { head, world: own } = open(save);
    expect((own as unknown as { world: SavedWorld }).world).toEqual(save.world);

    const old = save.head as unknown as Head;
    const garage = old.garage.map((o) => {
      // Where it stands the town says again.
      const { at: _, ...rest } = o ?? { at: 0 };
      return o && rest;
    });
    const hits = must(old.hits.p1).hits.map((h) => {
      // What they had with them is back where it was.
      return h.state === "done" ? h : { ...h, state: "open", until: 0 };
    });
    expect(head).toEqual({
      ...{ ...old, garage, hits: { p1: { nr: 3, hits } } },
      // The city says these again, and what somebody said about the next day is asked again.
      ...{ since: 0, home: null, run: { ...old.run, picks: {} } },
      // The job that went on is over, and can be done again.
      jobs: { now: null, done: ["slow-money", "ship-happens"], won: [], rests: null },
    });
  });

  test("goes on as the same town", () => {
    const { live, head } = goesOn(stored("whole"));
    const { town, flow } = live;
    expect(live.city.code).toBe(city.code);
    expect(live.time).toBe(13456.5);
    expect(head.players.p1).toMatchObject({ name: "Ann", money: 777 });

    // One model is not in the game any more. The others keep their numbers, and new ones come after those.
    expect(town.loose.map((c) => [c.id, c.vehicle.name, c.from])).toEqual([
      [9, "thrumm", "own:0"],
      [14, "goliard", ""],
      [15, "cab", "thing:12"],
    ]);
    expect(live.ownCar(0)?.id).toBe(9);
    const [own, lorry, wreck] = town.loose;
    expect(own).toMatchObject({ damage: 12.5, mends: 3, dir: 1.25, colour: [40, 44, 60] });
    expect(own?.fuse).toBe(Number.POSITIVE_INFINITY);
    expect(lorry?.trailer?.kind).toBe("livestock");
    expect(wreck).toMatchObject({ damage: 100, fuse: -4, doused: true });
    expect(town.trailers.map((t) => [t.id, t.kind, t.dice])).toEqual([[21, "tank", 0.3]]);
    expect(town.systems.rafts.all.map((r) => [...r.planks.keys()])).toEqual([
      ["pier:0:0:0:0", "pier:0:0:1:0"],
    ]);
    expect(town.systems.finds.bags.map((b) => [b.much, b.whose])).toEqual([
      [450, "p1"],
      [80, undefined],
    ]);
    // What is gone, each kind on a list of its own.
    for (const name of ["thing:12", "0:1:front:0"]) {
      expect(town.stands.taken.has(name), name).toBe(true);
    }
    expect([...flow.rounds.taken]).toEqual(["some:tractor"]);
    expect(flow.works.taken.get("spot:0:3")).toBe(13000);
    // The traffic has no clock before the first step.
    flow.now = live.time;
    expect(flow.away()).toEqual([[-2001, 99999]]);
    expect(flow.stolen()).toEqual([{ service: 2, number: 0 }]);

    // Both sit where they sat, with all they had.
    const [ann, bo] = [live.join("p1"), live.join("p2")];
    expect([ann.hero.car?.id, bo.hero.rides?.id]).toEqual([9, 9]);
    expect(ann).toMatchObject({ money: 777, health: 61.5, armour: 30, asks: false });
    expect(ann.gear).toEqual([0, 0, 48, -1, 12, 3, -1, -1, -1, -1, -1, -1, -1, -1, 5, -1, 2]);
    expect(ann.ups).toEqual({ body: 1, vest: 2, aid: 3, bag: 1 });
    expect(ann.stats.past.map((l) => l.how)).toEqual(["drown", "other"]);
  });

  test("is written the same again", () => {
    const save = stored("whole");
    const { live, head } = goesOn(save);
    live.flow.now = live.time;
    const again = world.toSave(head, live) as unknown as Save;
    const { cars, rafts, traffic, ...others } = save.world as unknown as SavedWorld;
    expect(again.world).toEqual({
      ...others,
      cars: cars.filter((c) => c.id !== 16),
      // Only what is still a part of a pier here, and only who still has to stay away.
      rafts: rafts.map((r) => ({ ...r, keys: r.keys.slice(0, 2) })),
      traffic: traffic.slice(1),
    });
    expect(Object.keys(again.head).sort()).toEqual(Object.keys(save.head).sort());
    expect(open(again).head).toEqual({ ...head, map: again.head.map });
  });

  test("as it really is, of a map maker of before, it opens in the city of now, with everybody in it", () => {
    const save = structuredClone(oldsave.whole) as Save;
    const before = open(structuredClone(save)).head;
    const { live, head } = goesOn(save);
    // What that map maker did not have stays away, and from now on it is a world of this release.
    expect(fromQuery(head.map)).toMatchObject({
      maker: MAKER,
      settings: { seed: "pin-2026", "island-count": 2, railway: false, "prison-island": false },
    });
    expect(live.city.code).not.toBe(city.code);
    expect([live.time, live.fresh]).toEqual([13456.5, true]);
    // The day goes on, with what is in the bank and what was bought.
    const { phase, day, since, until, quota, banked, total, wallet, ups } = must(before.run);
    expect(head.run).toMatchObject({
      ...{ phase, day, since, until, quota, banked, total, wallet, ups },
    });
    expect(head.garage.map((own) => own?.name)).toEqual(before.garage.map((own) => own?.name));
    // Nothing of the streets: no cars, no bags and nothing that is gone.
    expect([live.town.loose, live.town.systems.finds.bags, live.log]).toEqual([[], [], []]);
    expect(live.town.stands.taken.size).toBe(0);
    const ann = live.join("p1");
    expect(ann).toMatchObject({ money: 777, health: 100, armour: 30 });
    expect(ann.gear.slice(0, 6)).toEqual([0, 0, 48, -1, 12, 3]);
    expect(ann.ups).toEqual({ body: 1, vest: 2, aid: 3, bag: 1 });
    expect(Math.hypot(ann.hero.x - live.home.x, ann.hero.y - live.home.y)).toBeLessThan(12);
  });

  test("shows in the lobby what it is", () => {
    expect(lobbyOf(stored("whole"))).toMatchObject({
      ...{ name: "Quota, day 3", mode: "quota", random: true, friendly: false, police: "high" },
      ...{ ammo: "unlimited", breaks: "windows" },
      ...{ difficulty: "hard", growth: "stack", minutes: 20 },
    });
  });
});

describe("one of the first saves", () => {
  test("gets what it does not know yet", () => {
    const { live, head } = goesOn(stored("first"));
    expect(head).toMatchObject({
      ...{ friendly: true, wait: 3, police: "normal", ammo: "normal", breaks: "walls" },
      ...{ later: 0, sky: null, run: null, dice: null, garage: [null, null, null], hits: {} },
      players: { p1: { name: "Ann", money: 300, top: null, hair: null, legs: null } },
    });
    const ann = live.join("p1");
    expect(ann).toMatchObject({ money: 300, health: 100, armour: 0 });
    expect(ann.gear.slice(0, 4)).toEqual([0, 0, -1, -1]);
    expect(ann.stats).toMatchObject({ lives: 0, past: [] });
    expect([live.time, live.town.loose, live.town.systems.rafts.all]).toEqual([9100, [], []]);
  });
});

describe("the words of a save", () => {
  test("are called the same", () => {
    expect([game.id, game.version]).toEqual(["crime-or-die", 2]);
    expect(MODES).toEqual(["roam", "quota"]);
    expect(PHASES).toEqual(["wait", "day", "night", "over"]);
    expect([DIFFICULTIES, GROWTHS]).toEqual([
      ["easy", "normal", "hard"],
      ["step", "stack"],
    ]);
    expect([LENGTHS, WAITS]).toEqual([
      [5, 10, 15, 20, 30],
      [1, 3, 5, 10],
    ]);
    expect(STRENGTHS).toEqual(["off", "low", "normal", "high"]);
    expect(CARRIES).toEqual(["low", "normal", "high", "unlimited"]);
    expect(BREAKS).toEqual(["walls", "windows", "nothing"]);
    expect(STANDS).toEqual(["in", "out", "wreck"]);
    expect(KINDS).toEqual(["wreck", "parcel", "boat", "store", "escape", "supply"]);
    expect(COUNTS).toEqual(["people", "police", "fbi", "army", "bullets", "damage"]);
    expect([OWN, SHARED]).toEqual([
      ["body", "vest", "aid", "bag"],
      ["cars", "jobs", "damage"],
    ]);
  });

  test("a car of the team, one that is wanted and one on a list", () => {
    // A page only gets a hash of these, and works out the rest by itself.
    expect([badgeOf(2), wishOf(4), aimOf(23)]).toEqual(["own:2", "wanted:4", "hit:23"]);
  });
});
