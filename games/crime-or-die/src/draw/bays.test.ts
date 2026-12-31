/** Car parks stay on their own plot, and everything else is painted as the map has it. */
import { expect, test, vi } from "vitest";
import { Finder } from "../map/finder";
import { makeCity } from "../map/generate";
import { PRESETS } from "../map/presets";
import { defaults } from "../map/settings";
import { FIELD_STRIDE, PARKING, SPORT } from "../map/types";
import { fieldsOf } from "./bays";

vi.setConfig({ testTimeout: 60_000 });

const listOf = (fields: Float32Array) =>
  Array.from({ length: fields.length / FIELD_STRIDE }, (_, k) => [
    ...fields.subarray(k * FIELD_STRIDE, (k + 1) * FIELD_STRIDE),
  ]) as [number, number, number, number, number, number, number][];

/**
 * Square metres of car parks that lie on a street, and of car parks in all. Not those along the shore and in the
 * harbour: those are on no block at all.
 */
function onStreet(fields: Float32Array, finder: Finder) {
  let [out, all] = [0, 0];
  for (const [x, y, ux, uy, wide, deep, sport] of listOf(fields)) {
    if (sport !== SPORT.parking || !finder.blockAt(x, y)) continue;
    for (let a = -wide / 2 + 0.5; a < wide / 2; a++) {
      for (let b = -deep / 2 + 0.5; b < deep / 2; b++) {
        all++;
        if (!finder.blockAt(x + a * ux - b * uy, y + a * uy + b * ux)) out++;
      }
    }
  }
  return { out, all };
}

test("no bay lies on a street, and nearly all of them are still there", () => {
  let [before, after, all, left] = [0, 0, 0, 0];
  for (const preset of [undefined, ...PRESETS.slice(1, 4)]) {
    const city = makeCity({ ...defaults(), ...preset?.settings });
    const finder = new Finder(city);
    for (const island of city.islands) {
      const [was, is] = [onStreet(island.fields, finder), onStreet(fieldsOf(island), finder)];
      [before, after, all, left] = [before + was.out, after + is.out, all + was.all, left + is.all];
    }
  }
  // It really happened, or this test shows nothing.
  expect(before).toBeGreaterThan(300);
  expect(after).toBeLessThan(before * 0.02);
  expect(left / all).toBeGreaterThan(0.85);
});

test("whole rows stay as they are, and a cut one still has bays of the same size", () => {
  const { islands } = makeCity(defaults());
  let cut = 0;
  for (const island of islands) {
    const [was, is] = [listOf(island.fields), listOf(fieldsOf(island))];
    const other = (list: typeof was) => list.filter((f) => f[6] !== SPORT.parking);
    expect(other(is)).toEqual(other(was));
    const known = new Set(was.map((f) => f.join()));
    for (const f of is) {
      if (known.has(f.join())) continue;
      cut++;
      const bays = f[4] / PARKING.wide;
      expect(bays).toBeCloseTo(Math.round(bays), 3);
      expect([PARKING.place, PARKING.row].some((d) => Math.abs(d - f[5]) < 0.001)).toBe(true);
    }
  }
  expect(cut).toBeGreaterThan(0);
});
