/** Ragdolls in a room: every page has its own, but they lie on the same spot, and the blood fits what happened. */
import { beforeEach, describe, expect, test, vi } from "vitest";
import { inBox } from "../../drive/car";
import { vehicleOf } from "../../drive/vehicles";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import type { City } from "../../map/types";
import { FOLK, lookOf } from "../../people/folk";
import type { Kind } from "../../people/look";
import type { Mess } from "../../play/mess";
import { testSpot } from "../../play/testspot";
import { type Page, TestRoom } from "../../room/testroom";
import type { Walker } from "../../traffic/walker";
import { MOST_AWAKE } from "./rules";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const settings = {
  ...defaults(),
  ...{ traffic: 0, walkers: 1, "time-of-day": 14, "day-length": 0, weather: "clear" },
};
const city: City = makeCity(settings);
const HERE = testSpot(city);
let room: TestRoom;
let pages: Page[];
const at = (n: number) => (pages[n] as Page).me;
/** The one walker of a test, as page `n` sees them. */
const seenBy = (n: number, w: Walker) => {
  const far = (o: Walker) => Math.hypot(o.x - w.x, o.y - w.y);
  return [...at(n).flow.people.walkers].sort((a, b) => far(a) - far(b))[0] as Walker;
};

beforeEach(() => {
  room = new TestRoom(city, settings, 2);
  pages = room.pages as Page[];
  for (const v of room.live.guests.values()) Object.assign(v.hero, { x: HERE.x, y: HERE.y });
  room.run(1);
  put(0, 0, 3);
  put(1, -3, 5);
  room.run(0.5);
});
function put(n: number, x: number, y: number) {
  const still = { h: 0, z: 0, vz: 0, vx: 0, vy: 0, down: 0, v: 0, dx: 1, dy: 0 };
  Object.assign(at(n).hero, { x: HERE.x + x, y: HERE.y + y, ...still });
}
let ids = 700;
function bystander(x: number, y: number): Walker {
  const kind = FOLK.find((k) => k.name === "walker") as Kind;
  const w = room.live.flow.people.join(x, y, lookOf(kind, 7919), ids++);
  if (!w) throw new Error("No room for anybody here");
  Object.assign(w, { state: "stand", left: 60, x, y });
  return w;
}
/** All the blood on a page, in square metres. */
const blood = ({ stains }: Mess) => stains.reduce((sum, s) => sum + s.long * s.wide, 0);

describe("ragdolls in a room", () => {
  test("whoever is hit is one on both pages, on the spot of the town, and gets up again", () => {
    const w = bystander(HERE.x, HERE.y);
    room.run(0.5);
    const [mine, other] = [seenBy(0, w), seenBy(1, w)];
    // Soft enough to get up by themselves.
    at(0).town.runDown(mine, 4, 0, null, false);
    room.run(0.4);
    expect(at(0).town.systems.ragdolls.of(mine)).not.toBeNull();
    expect(at(1).town.systems.ragdolls.of(other)).not.toBeNull();
    room.run(1.4);
    expect(w.state).toBe("lie");
    for (const [n, o] of [
      [0, mine],
      [1, other],
    ] as const) {
      const doll = at(n).town.systems.ragdolls.of(o);
      expect(Math.hypot((doll?.x ?? 99) - w.x, (doll?.y ?? 99) - w.y), `page ${n}`).toBeLessThan(1);
      expect(doll?.z).toBeLessThan(0.7);
    }
    room.run(6);
    expect(w.state).not.toBe("lie");
    expect(at(0).town.systems.ragdolls.all.size).toBe(0);
    expect(at(1).town.systems.ragdolls.all.size).toBe(0);
  });

  test("the owner's device has no bodies to work out", () => {
    const w = bystander(HERE.x, HERE.y);
    room.run(0.5);
    room.live.town.runDown(w, 9, 0, null);
    room.run(0.5);
    expect(room.live.town.systems.ragdolls.all.size).toBe(0);
  });

  test("a fast car costs more blood than a fall", () => {
    const much = [3.5, 14].map((v) => {
      for (const n of [0, 1]) at(n).mess.stains.length = 0;
      const w = bystander(HERE.x, HERE.y);
      room.run(0.5);
      at(0).town.runDown(seenBy(0, w), v, 0, null, false);
      room.run(4);
      const spilled = blood(at(0).mess);
      room.live.flow.people.leave(w);
      room.run(0.5);
      return spilled;
    }) as [number, number];
    expect(much[0]).toBeGreaterThan(0.01);
    expect(much[0]).toBeLessThan(0.7);
    expect(much[1]).toBeGreaterThan(much[0] * 2.5);
  });

  test("a wall stops them in the town too, and only there blood runs down it", () => {
    const { near } = at(0);
    const wall = near.walls
      .filter((b) => b.h === undefined && b.long > 6 && b.wide > 6)
      .flatMap((b) => {
        const [c, s] = [Math.cos(b.dir), Math.sin(b.dir)];
        const sides = [
          [c, s, b.long],
          [-c, -s, b.long],
          [-s, c, b.wide],
          [s, -c, b.wide],
        ] as const;
        return sides.map(([nx, ny, size]) => ({
          ...{ b, nx, ny },
          ...{ x: b.x + nx * (size / 2 + 3), y: b.y + ny * (size / 2 + 3) },
        }));
      })
      .find(({ x, y, nx, ny }) => {
        // Three metres of nothing before it.
        if (at(0).garages.at(x, y)) return false;
        const free = (d: number) => !near.walls.some((o) => inBox(o, x - nx * d, y - ny * d, 0.5));
        const clear = near.kerbs.every((k) => Math.hypot(k.x - x, k.y - y) > 5);
        return clear && [0, 1, 2].every(free);
      });
    if (!wall) throw new Error("No free wall here");
    const { b, nx, ny, x, y } = wall;
    put(0, x + nx * 5 - HERE.x, y + ny * 5 - HERE.y);
    put(1, x + nx * 7 - HERE.x, y + ny * 7 - HERE.y);
    room.run(1);
    const w = bystander(x, y);
    room.run(0.5);
    at(0).town.runDown(seenBy(0, w), -nx * 14, -ny * 14, null);
    room.run(3);
    expect(inBox(b, w.x, w.y, 0), "in the wall").toBe(false);
    expect((w.x - x) * nx + (w.y - y) * ny, "on the same side").toBeLessThan(1);
    expect(Math.hypot(w.x - x, w.y - y)).toBeLessThan(4.5);
    for (const n of [0, 1]) {
      const { stains } = at(n).mess;
      expect(
        stains.some((s) => s.wall !== undefined),
        `page ${n}`,
      ).toBe(true);
    }
  });

  test("a punch shakes who stays on their feet, for half a second", () => {
    const w = bystander(HERE.x, HERE.y);
    room.run(0.5);
    const mine = seenBy(0, w);
    at(0).town.punch(mine, 34, 3.1, 0, at(0), false);
    room.run(0.1);
    const doll = at(0).town.systems.ragdolls.of(mine);
    expect(doll?.mode).toBe("flinch");
    expect(doll?.z).toBeGreaterThan(0.8);
    room.run(0.9);
    expect(at(0).town.systems.ragdolls.of(mine)).toBeNull();
  });

  test("a crowd that is blown over never costs more than the most that may move", () => {
    const all = Array.from({ length: 50 }, (_, k) =>
      bystander(HERE.x + (k % 10) * 0.8 - 4, HERE.y + Math.floor(k / 10) * 0.8 - 2),
    );
    room.run(0.6);
    for (const w of all) room.live.town.runDown(w, 5, 3, null);
    let most = 0;
    for (let k = 0; k < 20; k++) {
      room.run(0.1);
      most = Math.max(most, at(0).town.systems.ragdolls.awake);
    }
    expect(most).toBeGreaterThan(MOST_AWAKE / 2);
    expect(most).toBeLessThanOrEqual(MOST_AWAKE);
  });

  test("a heap lies still within seconds and stays exactly like that, until something explodes", () => {
    const all = Array.from({ length: 8 }, (_, k) =>
      bystander(HERE.x + Math.cos(k * 2.4) * 1.4, HERE.y + Math.sin(k * 2.4) * 1.4),
    );
    room.run(0.5);
    for (const w of all) {
      // For good: nobody gets up, so nothing else moves them.
      room.live.flow.people.hit(w, (HERE.x - w.x) * 2, (HERE.y - w.y) * 2, false, true);
    }
    room.run(9);
    const { ragdolls: dolls } = at(0).town.systems;
    const heap = [...dolls.all.values()].map((b) => b.doll);
    expect(heap.length).toBeGreaterThan(5);
    expect(dolls.awake).toBe(0);
    const lay = heap.map((d) => [...d.p]);
    room.run(3);
    expect(heap.map((d) => [...d.p])).toEqual(lay);
    at(0).town.show({ kind: "blast", x: HERE.x + 1.5, y: HERE.y, h: 0, size: 8 });
    room.run(0.3);
    expect(dolls.awake).toBeGreaterThan(5);
    expect(Math.max(...heap.map((d) => d.z))).toBeGreaterThan(0.6);
    room.run(9);
    expect(dolls.awake).toBe(0);
    for (const d of heap) expect(d.z).toBeLessThan(1);
  });

  test("a car that drives over somebody drags them along, and never shoots them up", () => {
    // It only went wrong one time in three.
    for (let k = 0; k < 8; k++) {
      const w = bystander(HERE.x, HERE.y);
      room.run(0.4);
      at(0).town.runDown(seenBy(0, w), 2.2, 0, null, true);
      room.run(1.2);
      const mine = seenBy(0, w);
      const doll = at(0).town.systems.ragdolls.of(mine);
      if (!doll) throw new Error("No ragdoll");
      const car = at(0).town.free(vehicleOf("merrow"), [90, 90, 90], 0.4, w.x - 9, w.y + 0.2, 0);
      let top = 0;
      for (let t = 0; t < 80; t++) {
        Object.assign(car, { vx: 11, vy: 0 });
        at(0).town.systems.ragdolls.moves();
        car.x += 11 / 60;
        top = Math.max(top, doll.z - doll.floor.z);
      }
      expect(top, `time ${k}`).toBeLessThan(1);
      at(0).town.loose.length = 0;
      room.live.flow.people.leave(w);
      room.run(0.3);
    }
  });

  test("a player who is thrown over is one for themselves and for the other", () => {
    at(0).knock(8, 0);
    room.run(0.5);
    expect(at(0).town.systems.ragdolls.of(at(0).hero)?.mode).toBe("limp");
    const friend = at(1).friends[0];
    expect(friend && at(1).town.systems.ragdolls.of(friend)?.mode).toBe("limp");
    room.run(5);
    expect(at(0).town.systems.ragdolls.all.size).toBe(0);
    expect(at(1).town.systems.ragdolls.all.size).toBe(0);
  });
});
