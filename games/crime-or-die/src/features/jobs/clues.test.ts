/** "Swing Shift" in a room: everybody has clues of their own, and sees what the other one lifts and drives away with. */
import { beforeAll, describe, expect, test, vi } from "vitest";
import { loadOf } from "../../drive/vehicles";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import type { City } from "../../map/types";
import type { Loose } from "../../play/loose";
import { type Page, TestRoom } from "../../room/testroom";
import type { SwingShift } from "./rules-swing";
import { freeGround, sideFor } from "./rules-yards";

vi.setConfig({ testTimeout: 90_000, hookTimeout: 60_000 });
const settings = {
  ...{ ...defaults(), traffic: 0, walkers: 0 },
  ...{ "time-of-day": 14, "day-length": 0, weather: "clear" },
};
const city: City = makeCity(settings);

let room: TestRoom;
let [a, b, c]: Page[] = [];
let job: SwingShift;
const still = { h: 0, z: 0, vz: 0, vx: 0, vy: 0, down: 0, v: 0 };
const visitor = (p: Page) => {
  const v = room.live.guests.get(p.id);
  if (!v) throw new Error(`${p.id} is not here`);
  return v;
};
/** Puts somebody down somewhere, on their page and in the town, as good as new. */
function put(p: Page, x: number, y: number) {
  for (const who of [p.me, visitor(p)]) Object.assign(who.hero, { x, y, ...still });
  p.me.vitals.health = 100;
}
const same = (p: Page, car: Loose): Loose => {
  const own = p.mirror.numbered(car.id);
  if (!own) throw new Error(`${p.id} does not know number ${car.id}`);
  return own;
};
const kinds = (p: Page) => (p.me.job?.marks ?? []).map(([what]) => what);
/** Free ground before the long side of the first container, and which way that is. */
function faces(far: number) {
  const { at } = job.prizes[0] as SwingShift["prizes"][number];
  const way = sideFor(at, freeGround(city, room.live.flow.works));
  if (way === 0) throw new Error("No room beside it");
  const dir = Math.atan2(-at.dx * way, at.dy * way);
  return { x: at.x - at.dy * far * way, y: at.y + at.dx * far * way, dir };
}

describe("Swing Shift in a room", () => {
  beforeAll(() => {
    room = new TestRoom(city, settings, 3, 0.06);
    [a, b, c] = room.pages;
    room.live.town.police.strength = "off";
    room.run(1);
    const { jobs } = room.live.town.systems;
    for (const p of [a, b] as Page[]) expect(jobs.join(visitor(p), "swing-shift")).toBe(true);
    expect(jobs.go(visitor(a as Page))).toBe(true);
    // biome-ignore lint/complexity/useLiteralKeys: only a test looks into it
    job = jobs["run"] as SwingShift;
    // The guards look the other way in here.
    for (const w of room.live.flow.people.walkers) if (w.hired) w.hurt = true;
    room.run(0.5);
  });

  test("each of them has other clues, and who is not in it has none", () => {
    const [one, two] = [a?.me.job?.clues ?? [], b?.me.job?.clues ?? []];
    expect([one.length, two.length]).toEqual([2, 2]);
    expect(new Set([...one, ...two].map(([what]) => what)).size).toBe(4);
    expect(c?.me.job).toBeNull();
  });

  test("one knocks and hears it, and both see where it is", () => {
    const [me, other] = [a, b] as [Page, Page];
    const spot = faces(2.1);
    room.run(1.2, () => put(me, spot.x, spot.y));
    expect(me.me.job).toMatchObject({ can: "work", work: "knock on this one" });
    me.wish = { help: true };
    room.run(2, () => put(me, spot.x, spot.y));
    me.wish = {};
    expect(me.me.job?.said).toBe(0);
    expect(other.me.job?.said).toBeNull();
    for (const p of [me, other]) expect(kinds(p)).toContain("prize");
  });

  test("one lifts it on to the lorry, and on every page the lorry has a container behind it", () => {
    const [me, other] = [a, b] as [Page, Page];
    const rig = (what: "lifter" | "lorry") => job.rigs.find((r) => r.what === what)?.car as Loose;
    const [grab, truck] = [rig("lifter"), rig("lorry")];
    const spot = faces(grab.long / 2 + 2.6);
    Object.assign(grab, { ...spot, vx: 0, vy: 0 });
    const beside = { x: spot.x + Math.sin(spot.dir) * 2.8, y: spot.y - Math.cos(spot.dir) * 2.8 };
    room.run(1, () => put(me, beside.x, beside.y));
    const look = faces(9);
    put(other, look.x + 6, look.y + 6);
    room.run(0.6);
    expect(me.me.use()).toBe(true);
    room.run(0.8);
    expect(me.me.hero.car).toBe(same(me, grab));
    expect(me.me.special()).toBe("Lift");
    me.wish = { special: true };
    room.run(0.1);
    me.wish = {};
    room.run(1.6);
    const box = me.me.machines.holds as Loose;
    expect(box?.vehicle.name).toBe("steelbox1");
    const [held] = room.live.town.loose.filter((o) => room.live.town.isHeld(o));
    expect(same(me, held as Loose)).toBe(box);
    const gone = same(other, held as Loose);
    expect(gone.h).toBeGreaterThan(0.8);

    // The lorry comes to them instead of the other way round.
    const own = same(me, grab);
    const far = own.long / 2 + 1.5;
    const [cos, sin] = [Math.cos(own.dir), Math.sin(own.dir)];
    const tail = { x: own.x + cos * far, y: own.y + sin * far, dir: own.dir + Math.PI / 2 };
    // From the middle of a trailer to that of its lorry.
    const [tx, ty] = [Math.cos(tail.dir), Math.sin(tail.dir)];
    Object.assign(truck, { x: tail.x + tx * 6.7, y: tail.y + ty * 6.7, dir: tail.dir });
    Object.assign(truck, { vx: 0, vy: 0, damage: 0 });
    room.live.town.hangs(truck, "low");
    Object.assign(truck.trailer as object, tail);
    room.run(0.8);
    expect(same(other, truck).trailer?.kind).toBe("low");
    me.wish = { special: true };
    room.run(0.1);
    me.wish = {};
    room.run(1.5);
    expect(me.me.machines.holds).toBeNull();
    expect(job.got).toBe(1);
    for (const p of [me, other]) {
      expect(same(p, truck).trailer?.kind, p.id).toBe("container");
      expect(loadOf(same(p, truck).dice), p.id).toEqual(loadOf(truck.dice));
      // It is on the trailer now, and not a box of its own any more.
      expect(p.me.loose, p.id).not.toContain(p.id === me.id ? box : gone);
    }
  });
});
