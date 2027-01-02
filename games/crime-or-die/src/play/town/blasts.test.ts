/**
 * Shots and explosions, on the town alone: how far one reaches, what it does to shops, the street, the traffic and people, and who gets the
 * blame. All of that is made by hand and stands right before or right behind the point where it begins to count. What it does to loose cars,
 * and a car that burns: `blasts-cars.test.ts`.
 */
import { expect, test, vi } from "vitest";
import { vehicleOf } from "../../drive/vehicles";
import type { Body } from "../../traffic/body";
import { type Bang, BOOM } from "../bang";
import type { Guest } from "../guest";
import type { Loose } from "../loose";
import { CHAIN } from "./rubble";
import { AT, away, BANG, BOAT, blastTown, guest, MERROW, near6, SHIP, TURNS } from "./testblasts";

vi.setConfig({ testTimeout: 60_000 });

const { OTHER, start } = blastTown();

// --- A shot ---

test("a shot: the police and the shops hear who it was, and everybody runs from it", () => {
  const { town, me, bares, crime, loud, alarm } = start();
  town.bang(3, 4, me);
  expect(crime.mock.calls).toEqual([[me, "shots", 3, 4]]);
  expect(loud.mock.calls).toEqual([[me, 0, 3, 4]]);
  expect(alarm.mock.calls).toEqual([[3, 4, 26, 3.4, "shot", me]]);
  expect(town.lastBang).toEqual({ x: 3, y: 4, at: 50 });
  expect(bares).not.toHaveBeenCalled();
});

test("out of a shop whoever shoots shows themselves, and of a shot by nobody only the noise is left", () => {
  const { town, bares, crime, loud, alarm } = start();
  const inside = guest({ shop: 7 });
  town.bang(3, 4, inside);
  expect(bares.mock.calls).toEqual([[inside]]);
  // On the street of the shop, and not in there.
  expect(loud).toHaveBeenLastCalledWith(inside, 0, 3, 4);
  for (const spy of [bares, crime, loud, alarm]) spy.mockClear();
  town.now = 60;
  town.bang(5, 6);
  expect([bares.mock.calls, loud.mock.calls]).toEqual([[], []]);
  expect(crime.mock.calls).toEqual([[null, "shots", 5, 6]]);
  expect(alarm.mock.calls).toEqual([[5, 6, 26, 3.4, "shot", null]]);
});

test("a whole burst is one fright, but the police count every shot of it", () => {
  const { town, me, crime, loud, alarm } = start();
  const at = (now: number) => {
    town.now = now;
    town.bang(now, 4, me);
    return alarm.mock.calls.length;
  };
  // Those that scare nobody do not make the next one wait.
  expect([at(50), at(50.24), at(50.26), at(50.4), at(50.52)]).toEqual([1, 1, 2, 2, 3]);
  expect([crime.mock.calls.length, loud.mock.calls.length]).toEqual([5, 5]);
  at(50.6);
  expect(alarm).toHaveBeenCalledTimes(3);
  expect(town.lastBang).toEqual({ x: 50.6, y: 4, at: 50.6 });
  // Exactly a quarter of a second later is another one.
  expect([at(60), at(60.25)]).toEqual([4, 5]);
  // Whoever could call the police still stands there when they hear of it: only then everybody runs.
  const [calls, runs] = [crime, alarm].map((s) => s.mock.invocationCallOrder.at(-1) as number);
  expect(calls).toBeLessThan(runs as number);
});

// --- Between the walls of a shop ---

test("a rocket in a shop: everybody in there feels it, and nobody else", () => {
  const { town, show } = start();
  const [street, mate, by] = [guest(), guest({ shop: 7 }), guest({ shop: 7 })];
  town.guests.splice(0, 9, street, mate, by);
  const tears = vi.spyOn(town, "tears").mockImplementation(() => {});
  town.boom(3, 4, 0.5, 7, by);
  expect(show.mock.calls).toEqual([[{ kind: "blast", x: 3, y: 4, h: 0.5, size: BOOM }]]);
  expect(street.blasted).not.toHaveBeenCalled();
  for (const g of [mate, by]) {
    expect(vi.mocked(g.blasted).mock.calls).toEqual([[3, 4, BOOM, null, 7]]);
  }
  // Only the page of who did it knows who stands there.
  expect(vi.mocked(by.quake).mock.calls).toEqual([[3, 4, BOOM]]);
  expect(mate.quake).not.toHaveBeenCalled();
  expect(tears.mock.calls).toEqual([[3, 4, 0.5, 7, BOOM, by]]);
});

test("a smaller one comes with stars, and without friendly fire it only hurts who did it", () => {
  const { town, show } = start();
  const [mate, by] = [guest({ shop: 7 }), guest({ shop: 7 })];
  town.guests.splice(0, 9, mate, by);
  town.friendlyFire = false;
  const tears = vi.spyOn(town, "tears").mockImplementation(() => {});
  town.boom(3, 4, 0.5, 7, by, 6.9);
  const seen = { x: 3, y: 4, h: 0.5, size: 6.9 };
  expect(show.mock.calls).toEqual([[{ kind: "blast", ...seen }], [{ kind: "party", ...seen }]]);
  expect(mate.blasted).not.toHaveBeenCalled();
  expect(vi.mocked(by.blasted).mock.calls).toEqual([[3, 4, 6.9, null, 7]]);
  expect(vi.mocked(by.quake).mock.calls).toEqual([[3, 4, 6.9]]);
  // Nobody did it: then it hurts everybody.
  town.boom(3, 4, 0.5, 7, null);
  expect(mate.blasted).toHaveBeenCalledTimes(1);
  expect(tears).toHaveBeenLastCalledWith(3, 4, 0.5, 7, BOOM, null);
});

test("what that does to the shop: the glass flies, and then what stands there breaks", () => {
  const { town, me, shatters, wrecks } = start();
  town.tears(3, 4, 0.5, 7, 6, me);
  expect(shatters.mock.calls).toEqual([[3, 4, 7, 6, me]]);
  expect(wrecks.mock.calls).toEqual([[3, 4, 0.5, 7, 6, me]]);
  const [glass, walls] = [shatters, wrecks].map((s) => s.mock.invocationCallOrder[0] as number);
  expect(glass).toBeLessThan(walls as number);
  town.tears(3, 4, 0.5, 7, 6, null);
  expect([shatters.mock.lastCall?.[4], wrecks.mock.lastCall?.[5]]).toEqual([null, null]);
});

// --- An explosion on the street: who sees and feels it ---

test("everybody sees how big it is, and what exploded or whose rocket it was", () => {
  const { town, me, make, show } = start();
  const car = make(MERROW);
  const seen = { kind: "blast", ...AT, h: 0.4, size: 8 };
  for (const [by, what, says] of [
    [me, car, [seen, car, undefined]],
    [me, null, [seen, undefined, me]],
    [null, null, [seen, undefined, undefined]],
  ] as const) {
    show.mockClear();
    town.burst({ ...AT, h: 0.4 }, BANG, by, what);
    expect(show.mock.calls).toEqual([says]);
  }
});

test("without friendly fire a rocket only hurts who shot it, and a car that explodes hurts everybody", () => {
  const { town, me, other, make } = start();
  town.guests.splice(0, 9, other, me);
  const car = make(MERROW);
  const felt = (by: Guest | null, what: Loose | null) => {
    for (const g of [other, me]) vi.mocked(g.blasted).mockClear();
    town.burst(AT, BANG, by, what);
    return [other, me].map((g) => vi.mocked(g.blasted).mock.calls);
  };
  const [rocket, wreck] = [[[AT.x, AT.y, 8, null, 0, 0]], [[AT.x, AT.y, 8, car, 0, 0]]];
  expect(felt(me, null)).toEqual([rocket, rocket]);
  town.friendlyFire = false;
  expect(felt(me, null)).toEqual([[], rocket]);
  expect(felt(null, null)).toEqual([rocket, rocket]);
  expect(felt(me, car)).toEqual([wreck, wreck]);
  // The rules of the players do not count for the army.
  expect(felt(guest({ police: true }), null)).toEqual([rocket, rocket]);
});

test("who hears it runs, further off when it is big, and the police hear who it was", () => {
  const { town, me, alarm, crime } = start();
  for (const [pushes, far] of [
    [8, 26],
    [10.8, 26],
    [20, 48],
  ] as const) {
    town.burst(AT, { ...BANG, pushes }, me, null);
    expect(alarm).toHaveBeenLastCalledWith(AT.x, AT.y, near6(far), 3.4);
  }
  expect(crime.mock.calls).toEqual([1, 2, 3].map(() => [me, "blast", AT.x, AT.y]));
  // Here everybody runs first, so who runs does not call the police.
  const [runs, calls] = [alarm, crime].map((s) => s.mock.invocationCallOrder[0] as number);
  expect(runs).toBeLessThan(calls as number);
});

test("it pays for the car that exploded by its model, and a rocket by itself, when it pays at all", () => {
  const { town, me, make, harms } = start();
  const car = make(MERROW);
  town.burst(AT, BANG, me, car);
  expect(harms).not.toHaveBeenCalled();
  town.burst(AT, { ...BANG, pays: 1 }, me, car);
  town.burst(AT, { ...BANG, pays: 350 }, null, null);
  expect(harms.mock.calls).toEqual([
    [me, { what: "wreck:merrow", much: 1 }, AT.x, AT.y],
    [null, { what: "blast", much: 350 }, AT.x, AT.y],
  ]);
});

test("only who did it gets the blame for all of it, and when nobody did, nobody does. Never who had that car before", () => {
  const all = start();
  const { town, me, flow, make, walks, hit, owns } = all;
  hit.mockReturnValue(true);
  owns.mockReturnValue(true);
  const car = make(MERROW, 0, 0.6, { by: OTHER });
  const [ship, next] = [make(SHIP, 1, 0.6, { by: OTHER }), make(MERROW, 2, 0.6, { by: OTHER })];
  walks(2);
  for (const what of [car, null]) {
    for (const by of [me, null]) {
      vi.clearAllMocks();
      flow.bodies = [tram(1)];
      town.chains.clear();
      Object.assign(next, { damage: 0, by: OTHER });
      town.burst(AT, { ...BANG, pays: 350 }, by, what);
      const { derail, holed, oil, provoked, fells, shatters, wrecks, lights, crime, harms } = all;
      expect({
        ...{ tram: derail.mock.calls[0]?.[1], ship: holed.mock.calls[0]?.[4] },
        ...{ oil: oil.mock.calls[0]?.[3], police: provoked.mock.calls[0]?.[0] },
        ...{ person: fells.mock.calls[0]?.[0], glass: shatters.mock.calls[0]?.[4] },
        ...{ walls: wrecks.mock.calls[0]?.[5], fire: lights.mock.calls[0]?.[4] },
        ...{ crime: crime.mock.calls[0]?.[0], money: harms.mock.calls[0]?.[0] },
        ...{ next: next.by, chains: [...town.chains.keys()] },
      }).toEqual({
        ...{ tram: by, ship: by, oil: by, police: by, person: by, glass: by, walls: by },
        ...{ fire: by, crime: by, money: by, next: by ?? OTHER, chains: by ? [by] : [] },
      });
      // One bang is told once, however many cars there are. Only the police get angry for each of theirs.
      for (const spy of [derail, holed, oil, fells, shatters, wrecks, lights, crime, harms]) {
        expect(spy).toHaveBeenCalledTimes(1);
      }
      expect(provoked).toHaveBeenCalledTimes(what === car ? 1 : 2);
      // What is gone itself still is of whoever had it.
      expect([car.by, ship.by]).toEqual([what === car || by === null ? OTHER : by, OTHER]);
      Object.assign(car, { by: OTHER });
    }
  }
});

test("for a while what explodes after it is theirs too, and nobody's bang leaves no such row", () => {
  const { town, me } = start();
  town.burst(AT, BANG, null, null);
  expect(town.chains.size).toBe(0);
  town.burst(AT, BANG, me, null);
  expect([...town.chains]).toEqual([[me, 50 + CHAIN]]);
  // Every bang makes it longer.
  town.now = 51;
  town.burst(AT, BANG, me, null);
  expect([...town.chains]).toEqual([[me, 51 + CHAIN]]);
});

test("the shops round it: glass, what stands there and then fire. From a bridge only what is as high breaks", () => {
  const { town, me, make, shatters, wrecks, lights } = start();
  const car = make(MERROW);
  const tries = (h: number, what: Loose | null) => {
    for (const spy of [shatters, wrecks, lights]) spy.mockClear();
    town.burst({ ...AT, h }, BANG, me, what);
    expect(wrecks.mock.calls).toEqual([[AT.x, AT.y, h, 0, 8, me]]);
    const low = shatters.mock.calls.length > 0;
    expect(shatters.mock.calls).toEqual(low ? [[AT.x, AT.y, 0, 8, me, what !== null]] : []);
    expect(lights.mock.calls).toEqual(low ? [[AT.x, AT.y, h, 4, me]] : []);
    return low;
  };
  expect([-1.6, -1.5, 0, 1.5, 1.6].map((h) => tries(h, null))).toEqual([
    ...[false, true, true, true, false],
  ]);
  expect(tries(0, car)).toBe(true);
  const [glass, walls, fire] = [shatters, wrecks, lights].map(
    (s) => s.mock.invocationCallOrder[0] as number,
  ) as [number, number, number];
  expect([glass < walls, walls < fire]).toEqual([true, true]);
});

test("it lights oil on the water, also from the deck of a ship, and a small one a bit further than it wrecks", () => {
  const { town, me, oil } = start();
  const tries = (h: number, wrecks = 4) => {
    oil.mockClear();
    town.burst({ ...AT, h }, { ...BANG, wrecks }, me, null);
    return oil.mock.calls;
  };
  const lit = [[AT.x, AT.y, 4, me]];
  expect([-9, -8.9, 8.9, 9].map((h) => tries(h))).toEqual([[], lit, lit, []]);
  expect(tries(0, 1)).toEqual([[AT.x, AT.y, 1.5, me]]);
});

// --- What stands on the street ---

test("parked cars come loose, as far as it pushes", () => {
  const { town, stands, unpark, roundOf } = start();
  stands(8.01, { what: "car" });
  const [last, first] = [stands(8, { what: "car" }), stands(2, { what: "car" })];
  town.burst(AT, BANG, null, null);
  expect(unpark.mock.calls).toEqual([[last], [first]]);
  expect(roundOf.mock.calls).toEqual([[AT.x, AT.y, 8]]);
});

test("a tree burns when it is close, up to a third further than it wrecks", () => {
  const { town, stands, kindle, unpark, takes } = start();
  stands(5.21, { what: "tree" });
  const tree = stands(5.19, { what: "tree" });
  town.burst(AT, BANG, null, null);
  expect(kindle.mock.calls).toEqual([[tree, null]]);
  expect([unpark.mock.calls, takes.mock.calls]).toEqual([[], []]);
});

test("what stands loose is gone, a lamp falls away from the bang, and a block stays", () => {
  for (const dir of TURNS) {
    const { town, stands, kindle, unpark, takes, show } = start();
    stands(3, { what: "block", pole: true });
    stands(8.01, { what: "loose", pole: true });
    const bin = stands(3, { what: "loose" }, dir);
    const lamp = stands(7.9, { what: "loose", pole: true }, dir);
    town.burst(AT, BANG, null, null);
    expect(takes.mock.calls).toEqual([bin, lamp].map((k) => [k.key, k.x, k.y]));
    const falls = { vx: near6(Math.cos(dir)), vy: near6(Math.sin(dir)) };
    const { x, y } = lamp;
    expect(show.mock.calls.slice(1)).toEqual([[{ kind: "topple", x, y, h: 0.2, ...falls }]]);
    expect([kindle.mock.calls, unpark.mock.calls]).toEqual([[], []]);
  }
});

test("a lamp right on the spot falls to no side, and where nobody looks nothing stands", () => {
  const { town, stands, show, roundOf } = start();
  stands(0, { what: "loose", pole: true });
  town.burst(AT, BANG, null, null);
  expect(show.mock.lastCall?.[0]).toMatchObject({ kind: "topple", vx: 0, vy: 0 });
  show.mockClear();
  roundOf.mockReturnValue(null);
  town.burst(AT, BANG, null, null);
  expect(show).toHaveBeenCalledTimes(1);
});

// --- The traffic ---

const drivesBy = (far: number, more: object = {}) => {
  const b = { kind: "car", vehicle: vehicleOf(MERROW), h: 0, ...away(far), ...more };
  return b as unknown as Body;
};

test("the traffic comes loose before it reaches the end of the push, and only what is about as high", () => {
  const { town, flow, outOfTraffic, derail } = start();
  const tries = (b: Body, h = 0) => {
    // Behind each of them comes one that always goes: nobody ends the list.
    const next = drivesBy(1, { h });
    flow.bodies = [b, next];
    outOfTraffic.mockClear();
    // Whoever comes loose is out of the list at once.
    outOfTraffic.mockImplementation((o) => {
      flow.bodies.splice(flow.bodies.indexOf(o), 1);
      return null;
    });
    town.burst({ ...AT, h }, BANG, null, null);
    expect(outOfTraffic.mock.lastCall).toEqual([next]);
    return outOfTraffic.mock.calls.length === 2;
  };
  expect([7.99, 8].map((far) => tries(drivesBy(far)))).toEqual([true, false]);
  expect([-4.1, -4, 4, 4.1].map((h) => tries(drivesBy(2, { h: h + 6 }), 6))).toEqual([
    ...[false, true, true, false],
  ]);
  expect(tries(drivesBy(2, { vehicle: undefined }))).toBe(false);
  expect(derail).not.toHaveBeenCalled();
});

/** A tram of thirty metres along the map. The bang is so far from its side, and so far from its middle. */
const tram = (aside: number, along = 0) => {
  const at = { x: AT.x + along, y: AT.y + 1.2 + aside };
  const locate = (s: number, out: object) => Object.assign(out, { x: at.x + s, y: at.y });
  return drivesBy(0, { ...at, kind: "tram", long: 30, wide: 2.4, s: 0, v: 0, locate });
};

test("a tram only leaves its rails when the fire is right beside one of its cars, or when it is a big one", () => {
  const { town, me, flow, outOfTraffic, derail } = start();
  const tries = (b: Body, bang: Bang = BANG) => {
    const next = drivesBy(1);
    flow.bodies = [b, next];
    for (const spy of [derail, outOfTraffic]) spy.mockClear();
    town.burst(AT, bang, me, null);
    expect(outOfTraffic.mock.calls).toEqual([[next]]);
    expect(derail.mock.calls).toEqual(derail.mock.calls.length > 0 ? [[b, me]] : []);
    return derail.mock.calls.length > 0;
  };
  expect([3.99, 4.01].map((far) => tries(tram(far)))).toEqual([true, false]);
  // Only the first or the last of its three cars is that close.
  expect([-18, 18].map((along) => tries(tram(3, along)))).toEqual([true, true]);
  expect([-19.1, 19.1].map((along) => tries(tram(3, along)))).toEqual([false, false]);
  const big = { ...BANG, pushes: 10, spreads: true };
  expect([7.99, 8.01].map((far) => tries(tram(far), big))).toEqual([true, false]);
});

test("what was parked or drove by flies along with the rest: it comes loose first", () => {
  const { town, flow, stands, make, unpark, outOfTraffic } = start();
  const out: Loose[] = [];
  const comes = () => {
    const car = make(MERROW, 2);
    out.push(car);
    return car;
  };
  unpark.mockImplementation(comes);
  outOfTraffic.mockImplementation(comes);
  stands(2, { what: "car" });
  flow.bodies = [drivesBy(2)];
  town.burst(AT, BANG, null, null);
  expect(out.map((c) => c.damage)).toEqual([100, 100]);
});

// --- People ---

test("whoever still sat in it comes out to all sides, seven at most, and nobody stays behind", () => {
  for (const dir of TURNS) {
    const { town, make, join } = start();
    const looks = Array.from({ length: 9 }, (_, k) => ({ n: k }) as never);
    const car = make(MERROW, 3, dir, { aboard: [...looks] });
    town.burst(AT, BANG, null, car);
    expect(car.aboard).toEqual([]);
    expect(join.mock.calls).toEqual(
      looks.slice(0, 7).map((look, k) => {
        const turn = dir + 1.2 + (k * 6.28) / 7;
        return [near6(car.x + Math.cos(turn) * 1.4), near6(car.y + Math.sin(turn) * 1.4), look];
      }),
    );
    // With two of them the second one goes to the other side.
    join.mockClear();
    car.aboard = looks.slice(0, 2);
    town.burst(AT, BANG, null, car);
    expect(join.mock.calls[1]?.[0]).toBeCloseTo(car.x + Math.cos(dir + 1.2 + 3.14) * 1.4, 9);
  }
});

test("a rocket lets nobody out of a car that it hits", () => {
  const { town, make, join } = start();
  const car = make(MERROW, 2, 0.6, { aboard: [{} as never] });
  town.burst(AT, BANG, null, null);
  expect([join.mock.calls.length, car.aboard.length]).toEqual([0, 1]);
});

test("people fly away from it, burn when they do, and each counts for who did it", () => {
  for (const dir of TURNS) {
    const { town, me, walks, hit, ignite, fells } = start();
    // One is just too far away, one lies there already, one is not hurt and one does not get up again.
    const all = [walks(8), walks(7.99, dir), walks(3, dir), walks(4, dir)] as const;
    const [far, lies, up, down] = all;
    hit.mockImplementation((w) => {
      if (w === lies) return false;
      Object.assign(w, { state: "fly", hurt: w === down });
      return true;
    });
    town.burst(AT, BANG, me, null);
    const push = [near6(Math.cos(dir) * 16), near6(Math.sin(dir) * 16)];
    expect(hit.mock.calls).toEqual([lies, up, down].map((w) => [w, ...push]));
    expect(hit.mock.calls.some(([w]) => w === far)).toBe(false);
    expect(ignite.mock.calls).toEqual([up, down].map((w) => [w, 5.5]));
    expect(fells.mock.calls).toEqual([
      [me, up.x, up.y, undefined],
      [me, down.x, down.y, "clerk"],
    ]);
  }
});

test("who flies already burns too, but does not count again", () => {
  const { town, walks, ignite, fells } = start();
  const w = walks(3, 0, { state: "fly" });
  town.burst(AT, BANG, null, null);
  expect(ignite.mock.calls).toEqual([[w, 5.5]]);
  expect(fells).not.toHaveBeenCalled();
});

test("whoever just came out of the car is hit too", () => {
  const { town, make, walks, join, hit } = start();
  const car = make(MERROW, 0, 0.6, { aboard: [{} as never] });
  join.mockImplementation((x, y) => Object.assign(walks(0), { x, y }));
  town.burst(AT, BANG, null, car);
  expect(hit).toHaveBeenCalledTimes(1);
});

test("what the army shoots leaves soldiers alone, and what a player shoots does not", () => {
  const { town, me, walks, make, hit } = start();
  const soldier = walks(2, 0, { kind: { name: "soldier" } });
  const clerk = walks(3);
  const army = guest({ police: true });
  const hits = (by: Guest, car: Loose | null) => {
    hit.mockClear();
    town.burst(AT, BANG, by, car);
    return hit.mock.calls.map(([w]) => w);
  };
  expect(hits(army, null)).toEqual([clerk]);
  expect(hits(me, null)).toEqual([soldier, clerk]);
  expect(hits(army, make(MERROW, 9))).toEqual([soldier, clerk]);
});

test("high in the air it also reaches what stands on the street below it: only the traffic and the shops do not notice", () => {
  const { town, make, walks, stands, unpark, kindle, hit } = start();
  const [parked, tree] = [stands(2, { what: "car" }), stands(2, { what: "tree" })];
  const car = make(MERROW, 2);
  const [below, inside] = [walks(2, 0, { low: 0 }), walks(2, 0, { low: 0, indoors: { id: 7 } })];
  town.burst({ ...AT, h: 6 }, BANG, null, null);
  expect([unpark.mock.calls, kindle.mock.calls]).toEqual([[[parked]], [[tree, null]]]);
  expect([car.damage, hit.mock.calls.map(([w]) => w)]).toEqual([100, [below, inside]]);
});

test("the deck of a bridge stops every bang, for everybody and everything, from both sides (issue 476)", () => {
  const { town, flow, me, make, walks, stands, ...does } = start();
  const over = vi.spyOn(flow.decks, "over").mockReturnValue({} as never);
  const huge: Bang = { wrecks: 20, pushes: 40, spreads: true, pays: 0 };
  /** All of it, at that height. What floats is always below. */
  const all = (h: number) => {
    Object.assign(me.hero, { h });
    const bus = { kind: "car", vehicle: vehicleOf(MERROW), h, ...away(3) } as unknown as Body;
    flow.bodies = [bus];
    const car = make(MERROW, 3, 0.6, { h });
    return { bus, car, who: walks(3, 0, { low: h }), parked: stands(3, { what: "car", h }) };
  };
  const [above, below] = [all(0), all(-4)];
  flow.bodies = [above.bus, below.bus];
  const [boat, ship] = [make(BOAT, 3, 0.6, { h: -3 }), make(SHIP, 3, 0.6, { h: -3 })];
  const moored = stands(3, { what: "car", h: -1.1 });
  for (const bang of [BANG, huge]) {
    for (const [h, hits, water] of [
      [0, above, []],
      [-4, below, [boat]],
    ] as const) {
      const { unpark, outOfTraffic, hit, holed: hole, oil } = does;
      for (const s of [unpark, outOfTraffic, hit, hole, oil]) s.mockClear();
      for (const c of [above.car, below.car, boat]) c.damage = 0;
      town.burst({ ...AT, h }, bang, null, null);
      const what = `${h}, ${bang.pushes}`;
      expect(outOfTraffic.mock.calls, what).toEqual([[hits.bus]]);
      const people = hit.mock.calls.map(([w]) => w);
      expect(people, what).toEqual([hits.who]);
      const loose = [above.car, below.car, boat].filter((c) => c.damage > 0);
      expect(loose, what).toEqual([hits.car, ...water]);
      const kerbs = water.length > 0 ? [hits.parked, moored] : [hits.parked];
      expect(unpark.mock.calls.flat(), what).toEqual(kerbs);
      const holed = hole.mock.calls.map(([c]) => c);
      expect(holed, what).toEqual(water.length > 0 ? [ship] : []);
      expect(oil, what).toHaveBeenCalledTimes(water.length);
      // Where it went off: whoever plays looks for themselves whether they are on the other side.
      expect(vi.mocked(me.blasted).mock.lastCall?.slice(3), what).toEqual([null, 0, h]);
    }
  }
  // A boat right beside a bridge lies below it too, and everybody hears that height. Far from any bridge it is where it is.
  const beside = vi.spyOn(flow.decks, "beside");
  for (const [isBeside, h] of [
    [true, -3],
    [false, -1.1],
  ] as const) {
    beside.mockReturnValue(isBeside);
    town.burst({ ...AT, h: -1.1 }, BANG, null, make(BOAT, 0, 0.6, { h: -1.1 }));
    expect(does.show.mock.lastCall?.[0]).toMatchObject({ kind: "blast", h });
    expect(vi.mocked(me.blasted).mock.lastCall?.[5]).toBe(h);
  }
  // Without a bridge a big one in a drain reaches the street beside it, as before.
  over.mockReturnValue(null);
  for (const c of [above.car, below.car]) c.damage = 0;
  town.burst({ ...AT, h: -4 }, huge, null, null);
  expect([above.car, below.car].every((c) => c.damage > 0)).toBe(true);
});
