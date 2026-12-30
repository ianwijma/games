/** What somebody hears of the trains round them: beside the cutting, on the tracks, and in a station. */
import { describe, expect, test, vi } from "vitest";
import { parkedIn } from "../drive/parked";
import { pointAt } from "../map/along";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import type { City, TransitLine } from "../map/types";
import { World } from "../play/world";
import { weatherAt } from "../sky/weather";
import { Flow } from "../traffic/flow";
import { Rides } from "../traffic/rides";
import { Hums } from "./hums";
import type { Keeps, Speaker } from "./mixer";

vi.setConfig({ testTimeout: 60_000 });
const city: City = makeCity(defaults());
const rides = Rides.of(city);
const line = city.islands[0]?.transit.lines.find((l) => l.system === "train") as TransitLine;
/** Far from every station, down in the cutting: how many metres along the line. */
const SPOT = 500;
const NOON = { hour: 14, weather: weatherAt("clear", 0, 0), flash: 0 };

/** Somebody beside the line, so many metres from its middle, for a round of the trains. */
function listen(off: number, h: number, seconds = 200) {
  const flow = new Flow(city);
  Object.assign(flow, { cars: 0, walkers: 0, hour: 14 });
  const world = new World(flow, 0, 0, parkedIn, undefined, rides);
  let now: ReadonlyMap<string, Keeps> = new Map();
  const speaker: Speaker = {
    play: () => {},
    keep: (all) => {
      now = new Map(all);
    },
  };
  const hums = new Hums(speaker, () => 0.4);
  const [x, y, dx, dy] = pointAt(line.path, SPOT);
  Object.assign(world.hero, { x: x - dy * off, y: y + dx * off, h });
  let [loudest, horns, blown, silent] = [0, 0, false, 0];
  /** How many metres away the train was when it first blew its horn. */
  let warned = 0;
  for (let t = 0; t < seconds; t += 0.1) {
    world.time = t;
    hums.listen(world, NOON, 0.1);
    const train = now.get("train");
    loudest = Math.max(loudest, train?.loud ?? 0);
    if (!train) silent++;
    const horn = now.has("train:horn");
    if (horn && !blown) {
      horns++;
      const it = world.travels?.drivesBy(world.hero, 400, t);
      warned ||= Math.hypot((it?.x ?? 0) - world.hero.x, (it?.y ?? 0) - world.hero.y);
    }
    blown = horn;
  }
  return { loudest, horns, warned, silent: silent / (seconds / 0.1) };
}

describe("trains", () => {
  test("you hear one drive by, louder the closer you stand, and most of the time there is none", () => {
    const [close, far] = [listen(26, 0), listen(90, 0)];
    expect(close.loudest).toBeGreaterThan(0.4);
    expect(far.loudest).toBeGreaterThan(0.05);
    expect(far.loudest).toBeLessThan(close.loudest * 0.6);
    expect(close.silent).toBeGreaterThan(0.6);
    expect(listen(200, 0).loudest).toBe(0);
  });

  test("it blows its horn for who stands on its track, in time to get away, and for nobody else", () => {
    const { horns, warned } = listen(line.rails[2 + 3 * 45] ?? 2.1, -5);
    expect(horns).toBeGreaterThan(0);
    expect(warned).toBeGreaterThan(50);
    // Beside the tracks, and on the street above them.
    expect(listen(12, -5).horns).toBe(0);
    expect(listen(2.1, 0).horns).toBe(0);
  });
});
