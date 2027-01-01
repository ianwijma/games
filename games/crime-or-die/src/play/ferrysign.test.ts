/** The sign of the ferry, on paper: at both of its landings and on board, for two who want to go to opposite sides. In a real city: `ferrytrip.test.ts`. */
import { expect, test } from "vitest";
import { APRON } from "../map/quays/ferries";
import { type Ferries, LIVERY } from "../traffic/ferries";
import { ferrySign, landingAt } from "./ferrysign";
import { momentOf, NAMES, PIERS, paperFerry, spotAt } from "./testtransit";

const { line } = paperFerry();
const ferries = { lines: [line], many: line.many, lineOf: () => line } as unknown as Ferries;
const islands = NAMES.map((name) => ({ name }));
/** A spot by a landing: so many metres out to sea, and to the side. */
const by = (end: 0 | 1, out: number, aside = 0) => {
  const [along, left] = PIERS[end];
  const way = end === 0 ? 1 : -1;
  const [x, y] = spotAt(along + out * way, left + aside * way);
  return { x, y };
};
const sign = (end: 0 | 1, now: number, out = -5) =>
  ferrySign(ferries, islands, now, by(end, out), null);

test("it stands on the concrete of a landing, and on the way to it", () => {
  const at = (end: 0 | 1, out: number, aside = 0) => {
    const { x, y } = by(end, out, aside);
    return landingAt(ferries, x, y)?.end ?? null;
  };
  for (const end of [0, 1] as const) {
    expect([at(end, 1.9), at(end, 2.1)], `${end}`).toEqual([end, null]);
    expect([at(end, -5, 35.9), at(end, -5, 36.1)]).toEqual([end, null]);
    expect([at(end, -5, -35.9), at(end, -5, -36.1)]).toEqual([end, null]);
    // As deep as the concrete, and 45 metres of road.
    expect([at(end, -APRON - 44.9), at(end, -APRON - 45.1)]).toEqual([end, null]);
    expect(sign(end, 30, -APRON - 45.1)).toBeNull();
  }
});

test("when it comes, when it leaves, and how often, each side about its own", () => {
  for (const end of [0, 1] as const) {
    const about = { title: "Ferry", system: "ferry", colour: LIVERY, towards: NAMES[1 - end] };
    const comes = momentOf((t) => !line.next(end, t).here && line.next(end, t).seconds > 20, 300);
    const soon = line.next(end, comes);
    const every = Math.round(line.every / 60);
    expect(sign(end, comes)).toEqual({
      name: `${NAMES[end]} landing`,
      list: [{ ...about, in: soon.seconds, after: soon.after, via: [`Sails every ${every} min`] }],
    });
    const lies = momentOf((t) => line.next(end, t).here, comes);
    const own = line.next(end, lies);
    expect(sign(end, lies)?.list).toEqual([
      { ...about, in: 0, after: own.after, via: [`Leaves in ${Math.ceil(own.seconds)} s`] },
    ]);
  }
});

test("on board it says where it goes: when it leaves, and when it is there", () => {
  const lies = momentOf((t) => line.at(0, t).at === 1, 300);
  const on = line.at(0, lies);
  // Wherever they stand.
  const spot = { x: 0, y: 0 };
  const about = { title: "Ferry", system: "ferry", colour: LIVERY, towards: NAMES[0] };
  const there = on.left + line.takes;
  expect(ferrySign(ferries, islands, lies, spot, on)).toEqual({
    name: "On board",
    list: [{ ...about, in: there, after: there, via: [`Leaves in ${Math.ceil(on.left)} s`] }],
  });
  const sea = momentOf((t) => line.at(0, t).at === null, lies);
  const sails = line.at(0, sea);
  expect(ferrySign(ferries, islands, sea, spot, sails)?.list).toEqual([
    { ...about, in: sails.left, after: sails.left, via: [] },
  ]);
});

test("one that is missing is missed, and when all are gone nothing comes", () => {
  const some = (missing: number, every = 75) => {
    const own = Object.create(line, { missing: { value: missing }, every: { value: every } });
    const all = { lines: [own], lineOf: () => own } as unknown as Ferries;
    const now = momentOf((t) => !line.next(0, t).here, 300);
    return ferrySign(all, islands, now, by(0, -5), null)?.list.map((d) => d.via);
  };
  expect(some(0)).toEqual([["Sails every 75 s"]]);
  expect([some(0, 89.4), some(0, 90), some(0, 0.2)]).toEqual([
    ...[[["Sails every 90 s"]], [["Sails every 2 min"]], [["Sails every 1 s"]]],
  ]);
  expect(some(1)).toEqual([[`1 of ${line.many} ferries missing`]]);
  expect([some(line.many), some(line.many + 1)]).toEqual([[], []]);
});
