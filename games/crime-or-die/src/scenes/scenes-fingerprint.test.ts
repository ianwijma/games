/** The kit of the scenes: nothing that changes in the town or on a page stays hidden from a fingerprint. See `scenes.test.ts`. */
import { describe, expect, test, vi } from "vitest";
import { compare, fieldsOf } from "./compare";
import * as door from "./door";
import { EXAMPLE } from "./example";
import { play, Stage } from "./kit";
import { Line, printOf, together, unused } from "./print";
import { Round } from "./round";
import { heardBy, read, WALK } from "./testscenes";

vi.setConfig({ testTimeout: 60_000 });

describe("a fingerprint", () => {
  /** A street with traffic, a wreck that burns, and somebody the police look for. */
  function busy() {
    const on = new Stage({ ...EXAMPLE, players: 1, warm: true }, door);
    on.room.live.police = "normal";
    const wreck = on.car("mulligan", on.spot.x + 20, on.spot.y);
    Object.assign(wreck, { damage: 100, fuse: 0.05 });
    on.town.police.accuse(on.guest(0), 2);
    on.run(1);
    return on;
  }
  const look = (on: Stage) => printOf(on.room, 0, new Map());

  test("has all that the town and the pages hold, to the last bit, and changes nothing itself", () => {
    const on = busy();
    const { live } = on.room;
    const { town } = live;
    const before = look(on);
    expect([...fieldsOf(before, look(on))]).toEqual([]);
    // Neither the save nor a message has any of these, or not all of it.
    const hidden: [field: string, of: object | undefined][] = [
      ["town.fires.0.left", town.systems.fire.all[0]],
      ["town.things.cars.0.idle", town.loose[0]],
      ["town.things.walkers.3.rests", town.flow.people.walkers[3]],
      ["sees.p0.things.cars.0.spin", on.me(0).town.loose[0]],
      ["town.grip", town],
      ["town.flow.hour", town.flow],
      ["town.sea.size", town.sea],
      ["town.police.thrown", town.police],
      ["town.police.beats.turn", town.police.beats],
      ["town.casinos.secret", town.systems.casinos],
      ["town.callers.turn", town.systems.callers],
      ["guests.p0.idle", on.guest(0)],
      ["host.ticks", live],
      ["players.p0.fight.rests", on.me(0).fight],
      // It moved to a system of the page, and has its old name: see `MOVED` in `shape.ts`.
      ["sees.p0.doubts", on.page(0).mirror.systems.docks],
      ["pages.p0.played", on.page(0)],
    ];
    for (const [field, of] of hidden) {
      const [own, name] = [of as Record<string, number>, field.split(".").at(-1) as string];
      const was = own[name] as number;
      expect(was, field).toBeTypeOf("number");
      own[name] = was + 1e-9;
      expect([...fieldsOf(before, look(on))].map((f) => f.field)).toEqual([field]);
      own[name] = was;
    }
    expect([...fieldsOf(before, look(on))]).toEqual([]);
  });

  /** What they hold today has its old name there, by `MOVED`. So a piece itself only shows when somebody adds something to it. */
  test("has whatever somebody adds to a piece of a page", () => {
    const on = busy();
    const { mirror } = on.page(0);
    const isPiece = (v: unknown): v is Record<string, unknown> =>
      typeof v === "object" && v !== null && "page" in v && v.page === mirror;
    const pieces = Object.entries(mirror).filter(([, v]) => isPiece(v));
    // In `room/mirror/`. One that becomes a system of the page goes out of this list.
    expect(pieces.map(([name]) => name).sort()).toEqual(["street", "traffic"]);
    const before = look(on);
    for (const [name, piece] of pieces) {
      piece.added = 1;
      const seen = [...fieldsOf(before, look(on))].map((f) => f.field);
      expect(seen, name).toEqual([expect.stringMatching(`^sees\\.p0\\.${name}\\b`)]);
      Reflect.deleteProperty(piece, "added");
    }
    expect([...fieldsOf(before, look(on))]).toEqual([]);
  });

  /** The finds were a piece of a page. With their old name from before, `MOVED` shows all of the system, and not only what it has today. */
  test("has whatever somebody adds to a system that has its old name there", () => {
    const on = busy();
    const before = look(on);
    for (const [{ systems }, field] of [
      [on.town, "town"],
      [on.page(0).mirror, "sees.p0"],
    ] as const) {
      const own = systems.finds as unknown as Record<string, unknown>;
      own.added = 1;
      const seen = [...fieldsOf(before, look(on))].map((f) => f.field);
      expect(seen).toEqual([`${field}.supplies.added`]);
      Reflect.deleteProperty(own, "added");
    }
    expect([...fieldsOf(before, look(on))]).toEqual([]);
  });

  test("has whatever somebody adds to a system that keeps nothing today", () => {
    const on = busy();
    const before = look(on);
    const page = on.page(0).mirror;
    for (const [systems, field] of [
      [on.town.systems, "town"],
      [page.systems, "sees.p0"],
    ] as const) {
      for (const name of ["docks", "helicopters"] as const) {
        const own = systems[name] as unknown as Record<string, unknown>;
        own.added = 1;
        const seen = [...fieldsOf(before, look(on))].map((f) => f.field);
        expect(seen, name).toEqual([expect.stringMatching(new RegExp(`^${field}\\.systems\\b`))]);
        Reflect.deleteProperty(own, "added");
      }
    }
    expect([...fieldsOf(before, look(on))]).toEqual([]);
  });

  test("has nothing of the lands as long as nobody cut anything there, and all of it from the first cut on", () => {
    const on = busy();
    const { mirror } = on.page(0);
    const bare = look(on);
    const { town, sees, guests } = bare as unknown as Record<string, Record<string, object>>;
    for (const of of [town, sees?.p0, guests?.p0]) {
      expect(of).toBeDefined();
      expect(of).not.toHaveProperty("paths");
      expect(of).not.toHaveProperty("news");
    }
    const inner = (o: object) => o as unknown as Record<string, unknown>;
    /** What is new in the fingerprint after that, and it has to be all in this place. */
    const shows = (field: string, does: () => void) => {
      const before = look(on);
      does();
      const seen = [...fieldsOf(before, look(on))].map((f) => f.field);
      expect(seen.length, field).toBeGreaterThan(0);
      for (const one of seen) expect(one.startsWith(field), `${one} in ${field}`).toBe(true);
    };
    // A field that somebody adds later, while nothing is cut.
    for (const [field, of] of [
      ["town.paths", on.town.paths],
      ["sees.p0.paths", mirror.paths],
      ["sees.p0.news", inner(mirror).news as object],
    ] as const) {
      shows(field, () => Object.assign(of, { added: 1 }));
      Reflect.deleteProperty(of, "added");
    }
    expect([...fieldsOf(bare, look(on))]).toEqual([]);
    // That a player was told, also when it was nothing. Then a cut of the host, one more in the same piece, and one on a page.
    shows("guests.p0.paths", () => Object.assign(on.guest(0), { paths: new Map() }));
    shows("town.paths", () => on.town.paths.grow("somewhere", 0, 0, [7]));
    shows("town.paths", () => on.town.paths.grow("somewhere", 0, 0, [8]));
    const news = [{ land: "somewhere", i: 0, j: 0, dots: [7], lost: [] }];
    shows("sees.p0", () => mirror.missed({ list: [], whole: false, paths: news }));
    // And that there was something before the night.
    shows("town.paths", () => on.town.paths.clear());
    expect(look(on).town).toHaveProperty("paths.clears", 1);
  });

  test("and to the army, that has nothing but the police", () => {
    const on = busy();
    const before = look(on);
    for (const [town, field] of [
      [on.town, "town"],
      [on.page(0).mirror, "sees.p0"],
    ] as const) {
      const army = town.police.army as unknown as Record<string, unknown>;
      expect(Object.keys(army)).toEqual(["police"]);
      army.added = 1;
      const seen = [...fieldsOf(before, look(on))].map((f) => f.field);
      expect(seen).toEqual([expect.stringMatching(new RegExp(`^${field}\\.police\\.army\\b`))]);
      Reflect.deleteProperty(army, "added");
    }
    expect([...fieldsOf(before, look(on))]).toEqual([]);
  });

  test("is also taken at the very end, when something happens after the last whole second", () => {
    const own = play({
      ...WALK,
      players: 2,
      play(on) {
        new Round(on, door, "roam");
        on.run(1);
        // They hear of everything again when their connection is back, and no time passes after that.
        on.room.lose(on.page(1), 1);
      },
    });
    const all = read(own);
    expect(all.map((p) => p.step)).toEqual([60, 120, 180, 180]);
    expect(heardBy("p1", all[3]).deliveries).toMatchObject([{ step: 180 }]);
    // Without it nobody would see that this message is another one.
    const last = (own.prints[3] as string).replace(/"moment":/, '"moment":1');
    const other = { ...own, prints: [...own.prints.slice(0, -1), last] };
    expect(compare(own, other)).toMatchObject({
      ...{ says: "differs", second: 3 },
      first: { field: "hears.p1.deliveries.0.moment" },
    });
  });

  test("knows in which message something came, and when", () => {
    const event = { k: "fled", shop: 1, x: 2, y: 3 } as const;
    const travels = (first: number, second: number, inFirst: boolean) => {
      const line = new Line();
      line.hears([first, 5, 6], null, "", inFirst ? [event] : []);
      line.hears([second, 5.1, 6.1], null, "", inFirst ? [] : [event]);
      return line.take().hears;
    };
    const one = travels(1, 2, true);
    expect([...fieldsOf(one, travels(1, 2, true))]).toEqual([]);
    expect([...fieldsOf(one, travels(1, 2, false))].map((f) => f.field)).toEqual([
      "deliveries.0.events.0",
      "deliveries.1.events.0",
    ]);
    expect([...fieldsOf(one, travels(1, 3, true))]).toHaveLength(1);
  });

  test("has what broke in a shop and its people did not notice yet, whoever looked at it", () => {
    const on = busy();
    const me = on.me(0);
    const { stands } = me.town;
    const [shop] = me.shops.values();
    if (!shop) throw new Error("No shop at the spot");
    // From now on whatever breaks is news in there.
    shop.news();
    const before = look(on);
    const changed = () => [...fieldsOf(before, look(on))].map((f) => [f.field, f.is]);
    // Whether somebody drove into it before decides if they call the police now.
    const { broken } = me.holes as unknown as { broken: WeakSet<object> };
    broken.add(shop);
    expect(changed()).toEqual([[`players.p0.broken.inside ${shop.unit.key}`, true]]);
    broken.delete(shop);

    const [piece] = stands.roomIn(shop.unit).pieces;
    if (!piece) throw new Error("Nothing in there can break");
    stands.taken.add(piece.key);
    const now = look(on);
    const news = { field: expect.stringMatching(/^players\.p0\.shops\.\d+\.1\.news\.0$/) };
    const all = [...fieldsOf(before, now)];
    expect(all).toContainEqual({ ...news, was: undefined, is: `@piece ${piece.key}` });
    // Somebody looks at the floor. That sorts out what is broken, but nobody in there heard of it.
    expect(shop.scorched).toEqual([]);
    expect([...fieldsOf(now, look(on))]).toEqual([]);
    expect(shop.news()).toEqual([piece]);
    expect([...fieldsOf(now, look(on))]).toMatchObject([news]);
  });

  test("has how far they are with a station, and every way out of it in their order", () => {
    const on = new Stage({ ...WALK, warm: false }, door);
    const me = on.me(0);
    const [found] = on.city.islands.flatMap(({ transit }, n) =>
      transit.stations.map((s) => ({ island: n, s })),
    );
    if (!found || !me.travels) throw new Error("No station in this city");
    const { island, s } = found;
    const walk = me.travels.walkOf(island, s.stop);
    const floor = s.floors.findIndex((f) => f.kind === "platform");
    const { x, y, at } = walk.onPlatform(s, floor, s.x, s.y);
    Object.assign(me.hero, { x, y });
    me.travels.now = { kind: "station", island, stop: s.stop, walk, at };
    interface Seen {
      ready: boolean;
      exits: { spot: number; way: string }[];
      plan: { done: number; spots: number; ready: boolean };
      people: object[];
    }
    const hall = () => {
      const players = look(on).players as unknown as Record<string, { halls: Seen[] }>;
      return players.p0?.halls[0];
    };
    on.run(0.1);
    const first = hall();
    expect(first).toMatchObject({ ready: false, exits: [], plan: { ready: false }, people: [] });
    on.run(0.1);
    expect(hall()?.plan.done).toBeGreaterThan(first?.plan.done ?? 0);
    on.until("all of it known", 6, () => hall()?.ready === true);
    expect(hall()?.exits.length).toBeGreaterThan(1);
    expect(hall()?.people.length).toBeGreaterThan(0);

    const before = look(on);
    const changed = () => [...fieldsOf(before, look(on))].map((f) => f.field);
    type Inner = { exits: { way: Int32Array }[]; plan: { spots: { next: number[] }[] } };
    const { exits, plan } = me.halls[0] as unknown as Inner;
    // One spot from where they go another way.
    const [out] = exits;
    if (!out) throw new Error("No way out");
    const was = out.way[5] as number;
    out.way[5] = was + 1;
    expect(changed()).toEqual(["players.p0.halls.0.exits.0.way"]);
    out.way[5] = was;
    // The same exits, in another order.
    exits.reverse();
    expect(changed()).toContain("players.p0.halls.0.exits.0.spot");
    exits.reverse();
    plan.spots[9]?.next.reverse();
    expect(changed()).toEqual(["players.p0.halls.0.plan.ways"]);
  });

  test("has what only looks like a memo: when a lorry can come, the ramps, the decks and the roads", () => {
    const on = busy();
    const { town } = on;
    const { flow } = town;
    const before = look(on);
    const changed = () => [...fieldsOf(before, look(on))].map((f) => f.field);
    const inner = (o: object) => o as unknown as Record<string, unknown[]>;
    const { yards } = flow.freight as unknown as { yards: Map<string, { next: number }> };
    yards.set("a gate", { next: 7 });
    expect(changed()).toEqual(["town.flow.freight.busy.a gate"]);
    yards.delete("a gate");
    for (const [field, of, name] of [
      ["town.flow.near.0", flow, "near"],
      ["town.flow.people.near.0", flow.people, "near"],
    ] as const) {
      const list = inner(of)[name] as unknown[];
      list.reverse();
      expect(changed()).toContain(field);
      list.reverse();
    }
    const { ramps } = town.floors;
    town.floors.ramps = [
      ...ramps,
      { x: 1, y: 2, dx: 1, dy: 0, a0: 0, a1: 1, z0: 0, z1: 1 } as never,
    ];
    expect(changed()).toEqual([`town.floors.ramps.${ramps.length}`]);
    town.floors.ramps = ramps;
    const { floating } = town.stands;
    town.stands.floating = [...floating, { x: 1 } as never];
    expect(changed()).toEqual([`town.stands.floating.${floating.length}`]);
    town.stands.floating = floating;
    expect(changed()).toEqual([]);
    // With a hole in a pier it counts who asked already where the docks and the water are, and before that it does not.
    const { holes } = town.ground.planks;
    expect(changed()).toEqual([]);
    holes.set("pier:0:1", {} as never);
    expect(changed().sort()).toEqual([
      ...["host.aims.water", "town.ground.holes.0", "town.piers", "town.police.cutters.sailing"],
    ]);
    holes.clear();
    expect(changed()).toEqual([]);
  });

  test("does not hide one of two things that have the same name", () => {
    expect(together({ a: 1 }, { b: 2 })).toEqual({ a: 1, b: 2 });
    expect(() => together({ cars: [] }, { cars: 2 })).toThrow("two things that are called cars");
  });

  test("is the same when somebody asks for something sooner, so a memo is filled already", () => {
    const on = busy();
    const met = vi.spyOn(door.SHAPE, "without");
    const before = look(on);
    const all = new Set(met.mock.calls.map(([o]) => o));
    met.mockRestore();
    let asked = 0;
    for (const o of all) {
      for (let p = Object.getPrototypeOf(o); p !== null; p = Object.getPrototypeOf(p)) {
        if (p === Object.prototype) break;
        for (const [name, own] of Object.entries(Object.getOwnPropertyDescriptors(p))) {
          // The end of a car that only a page shows is nowhere: it has no road.
          if (!own.get || name === "end") continue;
          own.get.call(o);
          asked++;
        }
      }
    }
    expect(asked).toBeGreaterThan(500);
    for (const { sea } of [on.town, on.me(0).town]) expect(sea.shelter.at(9, 9)).toBeGreaterThan(0);
    expect([...fieldsOf(before, look(on))]).toEqual([]);
  });

  test("has what moved in the code under its old name, and a rule that finds nothing is reported", () => {
    const on = busy();
    const rules = door.MOVED.town as Record<string, string>;
    const SECRET = "systems.casinos.secret";
    const town = { [SECRET]: "hush", "gone.long": "x" };
    const own = { town, guest: {}, host: {}, player: {} };
    rules[SECRET] = "hush";
    const print = look(on) as Record<string, Record<string, Record<string, unknown>>>;
    delete rules[SECRET];
    for (const town of [print.town, print.sees?.p0]) {
      expect(town).toHaveProperty("hush", 0);
      expect(town?.casinos).not.toHaveProperty("secret");
    }
    expect(unused(own)).toEqual(["town: gone.long"]);
    // Also not over something that the door works out, that is left out, or that only the fingerprint has.
    for (const to of ["piers", "piers.extra", "trains.extra", "police.extra", "things.extra"]) {
      rules[SECRET] = to;
      expect(() => look(on), to).toThrow(/is taken by something else|two things that are called/);
      delete rules[SECRET];
    }
    expect(() => look(on)).not.toThrow();
  });
});
