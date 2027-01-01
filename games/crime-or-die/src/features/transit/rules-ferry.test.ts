/**
 * The sign of the ferry, on paper: at all landings of two lines and on board, for two who want to go to opposite sides. The second line begins
 * on the second island: so its first landing lies where the first line has its second. In a real city: `ferrytrip.test.ts`.
 */
import { expect, test } from "vitest";
import { APRON } from "../../map/quays/ferries";
import { type Ferries, type FerryLine, LIVERY } from "../../traffic/ferries";
import { ferrySign, landingAt } from "./rules-ferry";
import { momentOf, NAMES, OTHER_PIERS, PIERS, paperFerry, planner, spotAt } from "./testtransit";

const paper = paperFerry();
const { line, other } = paper;
const { ferries } = planner(paper).flow;
const islands = NAMES.map((name) => ({ name }));
/** Every landing: of which line, which end of it, and on which island that is. */
const LANDINGS = [
  { own: line, end: 0, island: 0 },
  { own: line, end: 1, island: 1 },
  { own: other, end: 0, island: 1 },
  { own: other, end: 1, island: 0 },
] as const;
type At = (typeof LANDINGS)[number];

/** A spot by a landing: so many metres out to sea, and to the side. */
const by = ({ own, end, island }: At, out: number, aside = 0) => {
  const [along, left] = (own === line ? PIERS : OTHER_PIERS)[end];
  const way = island === 0 ? 1 : -1;
  const [x, y] = spotAt(along + out * way, left + aside * way);
  return { x, y };
};
const sign = (at: At, now: number, out = -5) => ferrySign(ferries, islands, now, by(at, out), null);
/** What stands on every sign of it. `to`: the island where it goes. */
const about = (to: number) =>
  ({ title: "Ferry", system: "ferry", colour: LIVERY, towards: NAMES[to] }) as const;

test("it stands on the concrete of a landing, and on the way to it", () => {
  for (const one of LANDINGS) {
    const at = (out: number, aside = 0) => {
      const { x, y } = by(one, out, aside);
      const found = landingAt(ferries, x, y);
      return found && [found.line === one.own, found.end];
    };
    const here = [true, one.end];
    expect([at(1.9), at(2.1)]).toEqual([here, null]);
    expect([at(-5, 35.9), at(-5, 36.1)]).toEqual([here, null]);
    expect([at(-5, -35.9), at(-5, -36.1)]).toEqual([here, null]);
    // As deep as the concrete, and 45 metres of road.
    expect([at(-APRON - 44.9), at(-APRON - 45.1)]).toEqual([here, null]);
    expect(sign(one, 30, -APRON - 45.1)).toBeNull();
  }
});

test("when it comes, when it leaves, and how often, each side about its own", () => {
  for (const one of LANDINGS) {
    const { own, end, island } = one;
    const comes = momentOf((t) => !own.next(end, t).here && own.next(end, t).seconds > 20, 300);
    const soon = own.next(end, comes);
    const every = Math.round(own.every / 60);
    const to = about(1 - island);
    expect(sign(one, comes)).toEqual({
      name: `${NAMES[island]} ${own === line ? "landing" : "quay"}`,
      list: [{ ...to, in: soon.seconds, after: soon.after, via: [`Sails every ${every} min`] }],
    });
    const lies = momentOf((t) => own.next(end, t).here, comes);
    const now = own.next(end, lies);
    expect(sign(one, lies)?.list).toEqual([
      { ...to, in: 0, after: now.after, via: [`Leaves in ${Math.ceil(now.seconds)} s`] },
    ]);
  }
});

test("on board it says where it goes: when it leaves, and when it is there", () => {
  for (const { own, end, island } of LANDINGS) {
    // Wherever they stand.
    const spot = { x: 0, y: 0 };
    const at = (t: number) => own.at(own.first, t);
    const lies = momentOf((t) => at(t).at === end, 300);
    const on = at(lies);
    const to = about(1 - island);
    const there = on.left + own.takes;
    expect(ferrySign(ferries, islands, lies, spot, on)).toEqual({
      name: "On board",
      list: [{ ...to, in: there, after: there, via: [`Leaves in ${Math.ceil(on.left)} s`] }],
    });
    const sea = momentOf((t) => at(t).at === null, lies);
    const sails = at(sea);
    expect(ferrySign(ferries, islands, sea, spot, sails)?.list).toEqual([
      { ...to, in: sails.left, after: sails.left, via: [] },
    ]);
  }
});

test("one that is missing is missed, and when all are gone nothing comes", () => {
  const some = (missing: number, every = 75) => {
    const own = Object.create(line, { missing: { value: missing }, every: { value: every } });
    const all = { lines: [own] as FerryLine[], lineOf: () => own } as unknown as Ferries;
    const now = momentOf((t) => !line.next(0, t).here, 300);
    const [first] = LANDINGS;
    return ferrySign(all, islands, now, by(first, -5), null)?.list.map((d) => d.via);
  };
  expect(some(0)).toEqual([["Sails every 75 s"]]);
  expect([some(0, 89.4), some(0, 90), some(0, 0.2)]).toEqual([
    ...[[["Sails every 90 s"]], [["Sails every 2 min"]], [["Sails every 1 s"]]],
  ]);
  expect(some(1)).toEqual([[`1 of ${line.many} ferries missing`]]);
  expect([some(line.many), some(line.many + 1)]).toEqual([[], []]);
});
