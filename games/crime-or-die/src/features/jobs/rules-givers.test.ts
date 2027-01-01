/** The people who have a job for the whole group: everybody finds the same ones, on foot and not at the end of the world (row 402). */
import { describe, expect, test, vi } from "vitest";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import type { City } from "../../map/types";
import { Ground } from "../../play/ground";
import { homesOf } from "../../room/homes";
import { Flow } from "../../traffic/flow";
import { GIVERS, giversOf } from "./rules-givers";
import { JOB_IDS, jobsOf } from "./rules-list";
import type { Giver } from "./types";

vi.setConfig({ testTimeout: 120_000 });
const NONE = { done: [], rests: null };
const cities = ["jobs-1", "jobs-2", "jobs-3"].map((seed) => makeCity({ ...defaults(), seed }));

function peopleOf(city: City) {
  const flow = new Flow(city);
  const ground = new Ground(flow);
  const all = (day: number | null, place = 0): Giver[] => {
    const home = homesOf(city)[place] as { x: number; y: number };
    const { jobs } = jobsOf(city.code, day, true, NONE);
    return giversOf(city, flow.works, (x, y) => ground.pavement(x, y), { day, home, jobs });
  };
  return { flow, all };
}

describe("who has a job", () => {
  test("there is one for every job of the day, on a free spot, apart from each other", () => {
    for (const city of cities) {
      const { flow, all } = peopleOf(city);
      for (const day of [null, 1, 2, 7]) {
        const people = all(day);
        expect(people.map((g) => g.id)).toEqual(jobsOf(city.code, day, true, NONE).jobs);
        for (const g of people) {
          expect(flow.works.isClear(g.x, g.y, 0.2), `${g.name} on day ${day}`).toBe(true);
          expect(Math.hypot(g.dx, g.dy)).toBeCloseTo(1, 3);
          for (const o of people) {
            if (o !== g) expect(Math.hypot(o.x - g.x, o.y - g.y)).toBeGreaterThan(30);
          }
        }
      }
    }
  });

  test("most of them are in walking or driving distance of where the day begins", () => {
    const far = cities.flatMap((city) => {
      const { all } = peopleOf(city);
      return homesOf(city).flatMap((home, place) =>
        [1, 2, 3].flatMap((day) =>
          all(day, place).map((g) => Math.hypot(g.x - home.x, g.y - home.y)),
        ),
      );
    });
    // Not every island has a hospital, or a police station that is open.
    expect(far.filter((d) => d < 1000).length / far.length).toBeGreaterThan(0.6);
    expect(Math.min(...far)).toBeGreaterThan(40);
  });

  test("every device finds the same ones, and another day they stand somewhere else", () => {
    const [city] = cities as [City];
    const [one, two] = [peopleOf(city), peopleOf(city)];
    expect(two.all(3)).toEqual(one.all(3));
    const spot = (g: Giver | undefined) => g && `${g.x.toFixed(0)} ${g.y.toFixed(0)}`;
    const same = one.all(null).map(({ id }) => {
      const days = [1, 2, 3, 4, 5, 6].flatMap((d) => one.all(d).filter((g) => g.id === id));
      return new Set(days.map(spot)).size;
    });
    expect(Math.max(...same)).toBeGreaterThan(1);
  });

  test("say something short, and have a name of their own", () => {
    expect(new Set(JOB_IDS.map((id) => GIVERS[id].name)).size).toBe(JOB_IDS.length);
    for (const id of JOB_IDS) expect(GIVERS[id].says.length, id).toBeLessThan(70);
  });
});

test("a job that was done today is over, and after the last one nobody has any", () => {
  const { jobs } = jobsOf("ABCDEF", 3, true, NONE);
  const [first, second] = jobs as [(typeof jobs)[number], (typeof jobs)[number]];
  expect(jobsOf("ABCDEF", 3, true, { done: [first], rests: null }).open).not.toContain(first);
  expect(jobsOf("ABCDEF", 3, true, { done: [first, second], rests: null }).open).toEqual([]);
  // Who roams free finds them all back.
  const roams = jobsOf("ABCDEF", null, true, { done: [first], rests: first });
  expect(roams.open).toHaveLength(JOB_IDS.length);
});
